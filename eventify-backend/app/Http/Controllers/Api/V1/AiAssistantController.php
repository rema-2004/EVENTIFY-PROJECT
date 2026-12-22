<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AiConversation;
use App\Models\AiMemory;
use App\Models\AiMessage;
use App\Services\AiServiceClient;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Throwable;

class AiAssistantController extends Controller
{
    use ApiResponse;

    public function __construct(private readonly AiServiceClient $ai)
    {
    }

    /**
     * GET /api/v1/ai/conversations
     * Returns short-term conversation sessions (with messages) + long-term user memories.
     */
    public function conversations(Request $request): JsonResponse
    {
        $user = $request->user();
        $chats = AiConversation::query()
            ->where('user_id', $user->id)
            ->with('messages')
            ->orderByDesc('pinned')
            ->orderByDesc('last_message_at')
            ->orderByDesc('id')
            ->get()
            ->map(fn (AiConversation $c) => $this->formatConversation($c));

        $memories = AiMemory::query()
            ->where('user_id', $user->id)
            ->orderByDesc('pinned')
            ->orderByDesc('id')
            ->get(['id', 'category', 'label', 'content', 'pinned', 'created_at']);

        return $this->success([
            'conversations' => $chats,
            'memories' => $memories,
        ], 'AI conversations retrieved');
    }

    public function togglePin(Request $request, AiConversation $conversation): JsonResponse
    {
        if ($conversation->user_id !== $request->user()->id) {
            return $this->error('Forbidden', 403);
        }
        $conversation->update(['pinned' => !$conversation->pinned]);
        return $this->success($this->formatConversation($conversation->load('messages')), 'Conversation pin updated');
    }

    public function deleteConversation(Request $request, AiConversation $conversation): JsonResponse
    {
        if ($conversation->user_id !== $request->user()->id) {
            return $this->error('Forbidden', 403);
        }
        $conversation->delete();
        return $this->success(null, 'Conversation deleted');
    }

    public function clearConversations(Request $request): JsonResponse
    {
        AiConversation::query()->where('user_id', $request->user()->id)->delete();
        return $this->success(null, 'All conversations cleared');
    }

    /**
     * Long-term Memory CRUD endpoints (stored in MySQL ai_memories).
     */
    public function listMemories(Request $request): JsonResponse
    {
        $memories = AiMemory::query()
            ->where('user_id', $request->user()->id)
            ->orderByDesc('pinned')
            ->orderByDesc('id')
            ->get();

        return $this->success(['memories' => $memories], 'Memories retrieved');
    }

    public function storeMemory(Request $request): JsonResponse
    {
        $data = $request->validate([
            'content' => ['required', 'string', 'max:500'],
            'category' => ['nullable', 'string', 'max:40'],
            'label' => ['nullable', 'string', 'max:80'],
        ]);

        $memory = AiMemory::create([
            'user_id' => $request->user()->id,
            'category' => $data['category'] ?? 'preference',
            'label' => $data['label'] ?? 'User Note',
            'content' => trim($data['content']),
            'pinned' => true,
        ]);

        return $this->success(['memory' => $memory], 'Memory saved', 201);
    }

    public function deleteMemory(Request $request, AiMemory $memory): JsonResponse
    {
        if ($memory->user_id !== $request->user()->id) {
            return $this->error('Forbidden', 403);
        }
        $memory->delete();
        return $this->success(null, 'Memory removed');
    }

    /**
     * POST /api/v1/ai/chat — Text chat via LangChain Agent + RAG + MySQL Memory.
     */
    public function chat(Request $request): JsonResponse
    {
        return $this->handleTurn($request, '/api/agent/chat');
    }

    /**
     * POST /api/v1/ai/voice/chat — Spoken turn via Pipecat Voice Pipeline + LangChain Agent.
     */
    public function voiceChat(Request $request): JsonResponse
    {
        return $this->handleTurn($request, '/api/voice/chat');
    }

    /**
     * POST /api/v1/ai/voice/transcribe — Transcribe microphone audio via Python Pipecat/Whisper.
     */
    public function transcribe(Request $request): JsonResponse
    {
        $request->validate([
            'file' => ['required', 'file', 'max:10240'],
            'language' => ['nullable', 'string', 'in:ar,en'],
        ]);

        try {
            $res = $this->ai->transcribe(
                $request->file('file'),
                $request->input('language', 'ar')
            );
            return $this->success($res, 'Audio processed');
        } catch (Throwable $e) {
            return $this->error('Voice transcription service is unavailable.', 503);
        }
    }

    private function handleTurn(Request $request, string $aiEndpoint): JsonResponse
    {
        if (function_exists('set_time_limit')) {
            @set_time_limit(120);
        }

        $data = $request->validate([
            'message' => ['required', 'string', 'max:4000'],
            'conversation_id' => ['nullable', 'integer'],
            'language' => ['nullable', 'string', 'in:ar,en'],
            'provider_id' => ['nullable', 'string', 'max:32'],
            'reply_to' => ['nullable', 'array'],
        ]);

        $user = $request->user();
        $language = $data['language'] ?? 'ar';
        $messageText = trim($data['message']);

        $conversation = null;
        if (!empty($data['conversation_id'])) {
            $conversation = AiConversation::query()
                ->where('user_id', $user->id)
                ->find($data['conversation_id']);
        }

        if (!$conversation) {
            $conversation = AiConversation::create([
                'user_id' => $user->id,
                'title' => Str::limit(preg_replace('/\s+/', ' ', $messageText), 48, '…'),
                'pinned' => false,
                'last_message_at' => now(),
            ]);
        }

        // Short-term memory window from MySQL before appending current prompt
        $shortTermHistory = AiMessage::query()
            ->where('conversation_id', $conversation->id)
            ->orderByDesc('id')
            ->limit(10)
            ->get()
            ->reverse()
            ->values()
            ->map(fn (AiMessage $m) => [
                'role' => $m->role === 'ai' ? 'assistant' : 'user',
                'content' => $m->content,
            ])
            ->all();

        $userMessage = AiMessage::create([
            'conversation_id' => $conversation->id,
            'role' => 'user',
            'content' => $messageText,
            'reply_to' => $data['reply_to'] ?? null,
        ]);

        $longTermMemories = $this->ai->buildLongTermMemories($user);
        $providerOverride = $this->ai->activeProviderOverride($data['provider_id'] ?? null);

        try {
            $aiRes = $this->ai->chat([
                'message' => $messageText,
                'history' => $shortTermHistory,
                'long_term_memories' => $longTermMemories,
                'student_context' => $this->ai->buildStudentContext($user),
                'platform_events' => $this->ai->buildPlatformEventsContext(),
                'site_context' => $this->ai->buildSiteContext(),
                'reply_to' => $data['reply_to'] ?? null,
                'language' => $language,
                'provider_id' => $data['provider_id'] ?? null,
                'provider_override' => $providerOverride,
                'top_k' => 3,
            ], $aiEndpoint);
        } catch (Throwable $e) {
            $aiRes = [
                'reply' => $language === 'ar'
                    ? 'تعذّر الاتصال بخدمة الذكاء الاصطناعي حالياً. تأكد من تشغيل خدمة البايثون (ai-service) على المنفذ 8001.'
                    : 'Could not reach the Python AI service right now. Make sure ai-service is running on port 8001.',
                'mode' => 'laravel-fallback',
                'provider_id' => null,
                'model' => null,
                'sources' => [],
                'new_memories' => [],
                'tools_used' => [],
            ];
        }

        $aiMessage = AiMessage::create([
            'conversation_id' => $conversation->id,
            'role' => 'ai',
            'content' => (string) ($aiRes['reply'] ?? ''),
            'provider_id' => $aiRes['provider_id'] ?? null,
            'model' => $aiRes['model'] ?? null,
            'mode' => $aiRes['mode'] ?? null,
            'sources' => $aiRes['sources'] ?? [],
        ]);

        // Persist newly extracted long-term memory facts into MySQL (deduplicated)
        foreach ($aiRes['new_memories'] ?? [] as $fact) {
            $factText = trim((string) ($fact['content'] ?? ''));
            if ($factText === '') {
                continue;
            }
            $exists = AiMemory::query()
                ->where('user_id', $user->id)
                ->where('content', $factText)
                ->exists();
            if (!$exists) {
                AiMemory::create([
                    'user_id' => $user->id,
                    'category' => $fact['category'] ?? 'general',
                    'label' => $fact['label'] ?? 'Extracted',
                    'content' => $factText,
                    'pinned' => true,
                ]);
            }
        }

        $conversation->update([
            'last_message_at' => now(),
            'short_term_summary' => Str::limit($messageText, 120),
        ]);

        return $this->success([
            'conversation' => $this->formatConversation($conversation->fresh('messages')),
            'user_message' => $userMessage,
            'ai_message' => $aiMessage,
            'reply' => $aiMessage->content,
            'mode' => $aiRes['mode'] ?? null,
            'provider_id' => $aiRes['provider_id'] ?? null,
            'model' => $aiRes['model'] ?? null,
            'sources' => $aiRes['sources'] ?? [],
            'tools_used' => $aiRes['tools_used'] ?? [],
            'voice' => $aiRes['voice'] ?? null,
            'memories' => $this->ai->buildLongTermMemories($user),
        ], 'AI reply generated');
    }

    private function formatConversation(AiConversation $c): array
    {
        return [
            'id' => $c->id,
            'title' => $c->title,
            'pinned' => (bool) $c->pinned,
            'short_term_summary' => $c->short_term_summary,
            'updatedAt' => ($c->last_message_at ?? $c->updated_at)?->getTimestampMs() ?? now()->getTimestampMs(),
            'messages' => $c->messages->map(fn (AiMessage $m) => [
                'id' => $m->id,
                'role' => $m->role,
                'text' => ['ar' => $m->content, 'en' => $m->content],
                'replyTo' => $m->reply_to,
                'provider_id' => $m->provider_id,
                'model' => $m->model,
                'mode' => $m->mode,
                'sources' => $m->sources ?? [],
            ])->values()->all(),
        ];
    }
}
