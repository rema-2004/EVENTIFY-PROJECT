<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\AiKnowledgeDocument;
use App\Models\AiProviderConfig;
use App\Services\AiServiceClient;
use App\Traits\ApiResponse;
use Database\Seeders\AiSeedSeeder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Throwable;

class AiHubController extends Controller
{
    use ApiResponse;

    public function __construct(private readonly AiServiceClient $ai)
    {
    }

    private function ensureSeeded(): void
    {
        if (AiProviderConfig::query()->count() === 0) {
            (new AiSeedSeeder())->run();
        }
    }

    private function buildPublicState(): array
    {
        $this->ensureSeeded();
        $rows = AiProviderConfig::query()->orderBy('id')->get();
        $defaultRow = $rows->firstWhere('is_default', true) ?? $rows->firstWhere('enabled', true) ?? $rows->first();
        return [
            'providers' => $rows->map->toPublicArray()->values()->all(),
            'activeId' => $defaultRow?->provider_id ?? 'ollama',
        ];
    }

    /**
     * GET /api/v1/admin/ai-hub/providers
     */
    public function index(): JsonResponse
    {
        return $this->success($this->buildPublicState(), 'AI HUB providers retrieved');
    }

    /**
     * PUT /api/v1/admin/ai-hub/providers
     */
    public function save(Request $request): JsonResponse
    {
        $data = $request->validate([
            'activeId' => ['nullable', 'string', 'max:32'],
            'providers' => ['required', 'array', 'min:1'],
            'providers.*.id' => ['required', 'string', 'max:32'],
            'providers.*.on' => ['nullable', 'boolean'],
            'providers.*.key' => ['nullable', 'string', 'max:500'],
            'providers.*.clearKey' => ['nullable', 'boolean'],
            'providers.*.url' => ['nullable', 'string', 'max:255'],
            'providers.*.model' => ['nullable', 'string', 'max:120'],
            'providers.*.models' => ['nullable', 'array'],
        ]);

        $this->ensureSeeded();
        $activeId = $data['activeId'] ?? null;

        foreach ($data['providers'] as $incoming) {
            $row = AiProviderConfig::query()->where('provider_id', $incoming['id'])->first();
            if (!$row) {
                continue;
            }
            if (array_key_exists('on', $incoming)) {
                $row->enabled = (bool) $incoming['on'];
            }
            if (!empty($incoming['model'])) {
                $row->selected_model = trim((string) $incoming['model']);
            }
            if (!empty($incoming['models']) && is_array($incoming['models'])) {
                $row->available_models = array_values(array_unique(array_filter(array_map('strval', $incoming['models']))));
            }
            if ($row->is_local) {
                if (array_key_exists('url', $incoming)) {
                    $row->base_url = trim((string) ($incoming['url'] ?? 'http://localhost:11434'));
                }
            } elseif (!empty($incoming['clearKey'])) {
                $row->api_key = '';
            } elseif (array_key_exists('key', $incoming)) {
                $rawKey = trim((string) ($incoming['key'] ?? ''));
                if ($rawKey !== '' && !str_contains($rawKey, '•')) {
                    $row->api_key = $rawKey;
                }
            }
            $row->save();
        }

        if ($activeId) {
            AiProviderConfig::query()->update(['is_default' => false]);
            AiProviderConfig::query()->where('provider_id', $activeId)->update(['is_default' => true]);
        }

        // Sync full unmasked configs to Python ai-service best-effort
        try {
            $syncRows = AiProviderConfig::query()->get()->map(fn (AiProviderConfig $p) => [
                'id' => $p->provider_id,
                'on' => (bool) $p->enabled,
                'key' => $p->api_key,
                'url' => $p->base_url,
                'model' => $p->selected_model,
                'models' => $p->available_models,
            ])->all();
            $this->ai->pushProviders($syncRows, $activeId);
        } catch (Throwable) {
            // MySQL remains source of truth even if Python service is restarted
        }

        return $this->success($this->buildPublicState(), 'AI HUB settings saved');
    }

    /**
     * POST /api/v1/admin/ai-hub/providers/{providerId}/models
     * Fetches live LLM models from OpenAI, Google Gemini, or Ollama and stores them in MySQL.
     */
    public function syncModels(Request $request, string $providerId): JsonResponse
    {
        $this->ensureSeeded();
        $row = AiProviderConfig::query()->where('provider_id', $providerId)->first();
        if (!$row) {
            return $this->error("Unknown provider '{$providerId}'.", 404);
        }

        $submittedKey = trim((string) $request->input('key', ''));
        $submittedUrl = trim((string) $request->input('url', ''));
        $effectiveKey = ($submittedKey !== '' && !str_contains($submittedKey, '•')) ? $submittedKey : $row->api_key;
        $effectiveUrl = $submittedUrl !== '' ? $submittedUrl : $row->base_url;

        try {
            $res = $this->ai->syncModels($providerId, $effectiveKey, $effectiveUrl);
            if (!empty($res['models'])) {
                $row->available_models = $res['models'];
                if (!in_array($row->selected_model, $res['models'], true)) {
                    $row->selected_model = $res['models'][0];
                }
                $row->save();
            }
            return $this->success($res, 'Models synced');
        } catch (Throwable $e) {
            return $this->error($e->getMessage(), 400);
        }
    }

    /**
     * POST /api/v1/admin/ai-hub/test
     */
    public function testConnection(Request $request): JsonResponse
    {
        $data = $request->validate([
            'id' => ['required', 'string', 'max:32'],
            'key' => ['nullable', 'string', 'max:500'],
            'url' => ['nullable', 'string', 'max:255'],
        ]);

        $this->ensureSeeded();
        $row = AiProviderConfig::query()->where('provider_id', $data['id'])->first();
        if (!$row) {
            return $this->error("Unknown provider '{$data['id']}'.", 404);
        }

        $submittedKey = trim((string) ($data['key'] ?? ''));
        $effectiveKey = ($submittedKey !== '' && !str_contains($submittedKey, '•')) ? $submittedKey : $row->api_key;
        $effectiveUrl = trim((string) ($data['url'] ?? '')) ?: $row->base_url;

        try {
            $res = $this->ai->testProvider($data['id'], $effectiveKey, $effectiveUrl);
            if ($row->is_local) {
                $row->base_url = $effectiveUrl;
            } elseif ($effectiveKey !== '' && !str_contains($effectiveKey, '•')) {
                $row->api_key = $effectiveKey;
            }
            if (!empty($res['models'])) {
                $row->available_models = $res['models'];
                if (!in_array($row->selected_model, $res['models'], true)) {
                    $row->selected_model = $res['models'][0];
                }
            }
            $row->enabled = true;
            if (!$row->is_local) {
                AiProviderConfig::query()->where('id', '!=', $row->id)->update(['is_default' => false]);
                $row->is_default = true;
            }
            $row->save();
            try {
                $syncRows = AiProviderConfig::query()->get()->map(fn (AiProviderConfig $p) => [
                    'id' => $p->provider_id,
                    'on' => (bool) $p->enabled,
                    'key' => $p->api_key,
                    'url' => $p->base_url,
                    'model' => $p->selected_model,
                    'models' => $p->available_models,
                ])->all();
                $this->ai->pushProviders($syncRows, $row->is_default ? $row->provider_id : null);
            } catch (Throwable) {
                // ignore background sync error
            }
            return $this->success($res, 'Provider connection verified');
        } catch (Throwable $e) {
            return $this->error($e->getMessage(), 400);
        }
    }

    /**
     * RAG Knowledge Base CRUD (persisted in MySQL + indexed in ai-service).
     */
    public function listDocuments(): JsonResponse
    {
        $this->ensureSeeded();
        $docs = AiKnowledgeDocument::query()->orderByDesc('id')->get();
        return $this->success(['documents' => $docs], 'RAG documents retrieved');
    }

    public function uploadDocument(Request $request): JsonResponse
    {
        $request->validate([
            'file' => ['nullable', 'file', 'max:10240'],
            'title' => ['nullable', 'string', 'max:200'],
            'content' => ['nullable', 'string'],
            'category' => ['nullable', 'string', 'max:60'],
        ]);

        $category = trim((string) $request->input('category', 'uploaded'));
        $docKey = 'doc-' . Str::random(10);

        if ($request->hasFile('file')) {
            $file = $request->file('file');
            $title = trim((string) ($request->input('title') ?: $file->getClientOriginalName()));
            try {
                $res = $this->ai->uploadRagFile($file, $title, $category);
                $docKey = $res['document']['id'] ?? $docKey;
            } catch (Throwable) {
                // Keep MySQL record even if ai-service is offline
            }
            $doc = AiKnowledgeDocument::create([
                'doc_key' => $docKey,
                'title' => $title,
                'category' => $category,
                'source' => $file->getClientOriginalName(),
                'content' => '[Uploaded file: ' . $file->getClientOriginalName() . ']',
                'chunk_count' => 1,
            ]);
            return $this->success(['document' => $doc], 'Document indexed', 201);
        }

        $content = trim((string) $request->input('content', ''));
        $title = trim((string) $request->input('title', 'Untitled Document'));
        if ($content === '') {
            return $this->error('Either a file or text content is required.', 422);
        }

        try {
            $res = $this->ai->createRagDocument($title, $content, $category);
            $docKey = $res['document']['id'] ?? $docKey;
        } catch (Throwable) {
            // Keep MySQL record
        }

        $doc = AiKnowledgeDocument::create([
            'doc_key' => $docKey,
            'title' => $title,
            'category' => $category,
            'source' => 'manual',
            'content' => $content,
            'chunk_count' => 1,
        ]);

        return $this->success(['document' => $doc], 'Document created', 201);
    }

    public function deleteDocument(AiKnowledgeDocument $document): JsonResponse
    {
        try {
            $this->ai->deleteRagDocument($document->doc_key);
        } catch (Throwable) {
            // Ignore remote failure
        }
        $document->delete();
        return $this->success(null, 'Document deleted');
    }
}
