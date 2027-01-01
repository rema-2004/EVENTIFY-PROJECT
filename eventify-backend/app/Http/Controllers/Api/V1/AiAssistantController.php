<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Team\InviteMemberRequest;
use App\Http\Requests\Team\RespondToJoinRequest;
use App\Http\Requests\Team\SetRecruitingRequest;
use App\Http\Requests\Team\VacancyRequest;
use App\Http\Resources\PostResource;
use App\Http\Resources\UserResource;
use App\Models\AiConversation;
use App\Models\AiMemory;
use App\Models\AiMessage;
use App\Models\AuditLog;
use App\Models\ChallengeSubmission;
use App\Models\Course;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Organization;
use App\Models\Post;
use App\Models\SavedPost;
use App\Models\Skill;
use App\Models\Team;
use App\Models\TeamInvitation;
use App\Models\TeamMember;
use App\Models\User;
use App\Notifications\PlatformNotification;
use App\Services\AiServiceClient;
use App\Support\ProfileOptions;
use App\Traits\ApiResponse;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

class AiAssistantController extends Controller
{
    use ApiResponse;

    public function __construct(private readonly AiServiceClient $ai)
    {
    }

    private function actorColumn(mixed $actor): string
    {
        return $actor instanceof Organization ? 'organization_id' : 'user_id';
    }

    private function ownsRecord(mixed $actor, AiConversation|AiMemory $model): bool
    {
        $col = $this->actorColumn($actor);
        return (int) $model->{$col} === (int) $actor->id;
    }

    private function buildActorContext(mixed $actor): array
    {
        if ($actor instanceof Organization) {
            return $this->ai->buildOrganizationContext($actor);
        }
        return $this->ai->buildStudentContext($actor);
    }

    private function buildActorMemories(mixed $actor): array
    {
        if ($actor instanceof Organization) {
            return $this->ai->buildOrganizationMemories($actor);
        }
        return $this->ai->buildLongTermMemories($actor);
    }

    /**
     * GET /api/v1/ai/conversations (and /org/ai/conversations)
     */
    public function conversations(Request $request): JsonResponse
    {
        $actor = $request->user();
        $col = $this->actorColumn($actor);

        AiConversation::pruneInactive($col, (int) $actor->id);

        $chats = AiConversation::query()
            ->where($col, $actor->id)
            ->with('messages')
            ->orderByDesc('pinned')
            ->orderByDesc('last_message_at')
            ->orderByDesc('id')
            ->get()
            ->map(fn (AiConversation $c) => $this->formatConversation($c));

        return $this->success([
            'conversations' => $chats,
            'memories' => $this->buildActorMemories($actor),
        ], 'AI conversations retrieved');
    }

    public function togglePin(Request $request, AiConversation $conversation): JsonResponse
    {
        if (!$this->ownsRecord($request->user(), $conversation)) {
            return $this->error('Forbidden', 403);
        }
        $conversation->update(['pinned' => !$conversation->pinned]);
        return $this->success($this->formatConversation($conversation->load('messages')), 'Conversation pin updated');
    }

    public function deleteConversation(Request $request, AiConversation $conversation): JsonResponse
    {
        if (!$this->ownsRecord($request->user(), $conversation)) {
            return $this->error('Forbidden', 403);
        }
        AiConversation::deleteStoredImages([$conversation->id]);
        $conversation->delete();
        return $this->success(null, 'Conversation deleted');
    }

    public function clearConversations(Request $request): JsonResponse
    {
        $actor = $request->user();
        $col = $this->actorColumn($actor);
        $ids = AiConversation::query()->where($col, $actor->id)->pluck('id')->all();
        AiConversation::deleteStoredImages($ids);
        AiConversation::query()->where($col, $actor->id)->delete();
        return $this->success(null, 'All conversations cleared');
    }

    /**
     * GET /api/v1/ai/chat-images/{filename}
     */
    public function serveChatImage(string $filename)
    {
        if (!preg_match('/^[A-Za-z0-9\-]+\.(png|jpg|jpeg|webp|gif)$/i', $filename)) {
            abort(404);
        }
        $path = 'ai-chat/' . $filename;
        if (!Storage::disk('local')->exists($path)) {
            abort(404);
        }

        return Storage::disk('local')->response($path, $filename, [
            'Cache-Control' => 'private, max-age=604800',
        ]);
    }

    public function listMemories(Request $request): JsonResponse
    {
        return $this->success(['memories' => $this->buildActorMemories($request->user())], 'Memories retrieved');
    }

    public function storeMemory(Request $request): JsonResponse
    {
        $data = $request->validate([
            'content' => ['required', 'string', 'max:500'],
            'category' => ['nullable', 'string', 'max:40'],
            'label' => ['nullable', 'string', 'max:80'],
        ]);

        $actor = $request->user();
        $col = $this->actorColumn($actor);

        $memory = AiMemory::create([
            $col => $actor->id,
            'category' => $data['category'] ?? 'preference',
            'label' => $data['label'] ?? 'User Note',
            'content' => trim($data['content']),
            'pinned' => true,
        ]);

        return $this->success(['memory' => $memory], 'Memory saved', 201);
    }

    public function deleteMemory(Request $request, AiMemory $memory): JsonResponse
    {
        if (!$this->ownsRecord($request->user(), $memory)) {
            return $this->error('Forbidden', 403);
        }
        $memory->delete();
        return $this->success(null, 'Memory removed');
    }

    /**
     * POST /api/v1/translate — Cached batch translation for dynamic DB strings.
     */
    public function translate(Request $request): JsonResponse
    {
        $data = $request->validate([
            'target' => ['required', 'string', 'in:ar,en'],
            'texts' => ['required', 'array', 'max:80'],
            'texts.*' => ['nullable', 'string', 'max:2000'],
        ]);

        $target = $data['target'];
        $unique = collect($data['texts'])
            ->map(fn ($t) => trim((string) $t))
            ->filter(fn ($t) => $t !== '')
            ->unique()
            ->values();

        $translations = [];
        $missing = [];
        foreach ($unique as $text) {
            $cacheKey = 'tr:' . $target . ':' . sha1($text);
            $cached = Cache::get($cacheKey);
            if (is_string($cached) && $cached !== '') {
                $translations[$text] = $cached;
            } else {
                $missing[] = $text;
            }
        }

        if (!empty($missing)) {
            try {
                $remote = $this->ai->translateBatch($missing, $target);
                foreach ($missing as $src) {
                    $tr = trim((string) ($remote[$src] ?? ''));
                    if ($tr !== '') {
                        $translations[$src] = $tr;
                        // Only persist actual translations so a transient AI timeout never poisons cache with source text.
                        if ($tr !== $src) {
                            Cache::put('tr:' . $target . ':' . sha1($src), $tr, now()->addDays(30));
                        }
                    }
                }
            } catch (Throwable) {
                // Keep UI non-blocking if ai-service is temporarily down.
            }
        }

        return $this->success(['target' => $target, 'translations' => $translations], 'Translated');
    }

    /**
     * POST /api/v1/ai/chat
     */
    public function chat(Request $request): JsonResponse
    {
        return $this->handleTurn($request, '/api/agent/chat');
    }

    /**
     * POST /api/v1/ai/chat/stream — Live SSE token streaming proxied from ai-service.
     */
    public function chatStream(Request $request): StreamedResponse
    {
        if (function_exists('set_time_limit')) {
            @set_time_limit(120);
        }

        $prep = $this->prepareTurn($request);
        /** @var AiConversation $conversation */
        $conversation = $prep['conversation'];
        $actor = $prep['actor'];
        $language = $prep['language'];
        $payload = $prep['payload'];

        return response()->stream(function () use ($conversation, $actor, $language, $payload) {
            if (ob_get_level() > 0) {
                @ob_end_flush();
            }

            $emit = static function (array $event): void {
                echo 'data: ' . json_encode($event, JSON_UNESCAPED_UNICODE) . "\n\n";
                @flush();
            };

            $finalMeta = null;
            $collected = '';

            try {
                $this->ai->streamChat($payload, function (array $evt) use (&$finalMeta, &$collected, $emit) {
                    $type = $evt['type'] ?? '';
                    if ($type === 'delta') {
                        $piece = (string) ($evt['text'] ?? '');
                        if ($piece !== '') {
                            $collected .= $piece;
                            $emit(['type' => 'delta', 'text' => $piece]);
                        }
                    } elseif ($type === 'done') {
                        $finalMeta = $evt;
                    }
                });
            } catch (Throwable) {
                $finalMeta = [
                    'reply' => $language === 'ar'
                        ? 'تعذّر الاتصال بخدمة الذكاء الاصطناعي حالياً. تأكد من تشغيل خدمة البايثون (ai-service) على المنفذ 8001.'
                        : 'Could not reach the Python AI service right now. Make sure ai-service is running on port 8001.',
                    'mode' => 'laravel-fallback',
                    'provider_id' => null,
                    'model' => null,
                    'sources' => [],
                    'new_memories' => [],
                    'actions' => [],
                    'tools_used' => [],
                ];
                $emit(['type' => 'delta', 'text' => $finalMeta['reply']]);
            }

            $aiRes = $finalMeta ?? ['reply' => $collected];
            $saved = $this->persistAssistantTurn($conversation, $actor, $aiRes, $language);
            $emit([
                'type' => 'saved',
                'conversation' => $conversation ? $this->formatConversation($conversation->fresh('messages')) : null,
                'ai_message' => $saved['ai_message'],
                'reply' => $saved['reply'],
                'actions' => $saved['actions'],
                'memories' => $this->buildActorMemories($actor),
                'sources' => $aiRes['sources'] ?? [],
                'tools_used' => $aiRes['tools_used'] ?? [],
                'mode' => $aiRes['mode'] ?? null,
                'model' => $aiRes['model'] ?? null,
            ]);
        }, 200, [
            'Content-Type' => 'text/event-stream',
            'Cache-Control' => 'no-cache, no-transform',
            'X-Accel-Buffering' => 'no',
        ]);
    }

    /**
     * POST /api/v1/ai/voice/chat
     */
    public function voiceChat(Request $request): JsonResponse
    {
        return $this->handleTurn($request, '/api/voice/chat');
    }

    /**
     * POST /api/v1/ai/voice/transcribe
     */
    public function transcribe(Request $request): JsonResponse
    {
        if (function_exists('set_time_limit')) {
            @set_time_limit(90);
        }

        $request->validate([
            'file' => ['required', 'file', 'max:10240'],
            'language' => ['nullable', 'string', 'in:ar,en,auto'],
        ]);

        try {
            $res = $this->ai->transcribe(
                $request->file('file'),
                $request->input('language', 'ar')
            );
            return $this->success($res, 'Audio processed');
        } catch (Throwable) {
            return $this->error('Voice transcription service is unavailable.', 503);
        }
    }

    private function prepareTurn(Request $request): array
    {
        $data = $request->validate([
            'message' => ['required', 'string', 'max:4000'],
            'conversation_id' => ['nullable', 'integer'],
            'language' => ['nullable', 'string', 'in:ar,en,auto'],
            'provider_id' => ['nullable', 'string', 'max:32'],
            'reply_to' => ['nullable', 'array'],
            'event_scope' => ['nullable', 'array'],
            'ephemeral' => ['nullable', 'boolean'],
            'history' => ['nullable', 'array', 'max:20'],
            'image_b64' => ['nullable', 'string', 'max:15000000'],
            'image_mime' => ['nullable', 'string', 'in:image/png,image/jpeg,image/webp,image/gif'],
        ]);

        $actor = $request->user();
        $col = $this->actorColumn($actor);
        $language = $data['language'] ?? 'ar';
        $messageText = trim($data['message']);
        $ephemeral = !empty($data['ephemeral']) || !empty($data['event_scope']);

        $conversation = null;
        $userMessage = null;
        if ($ephemeral) {
            $shortTermHistory = collect($data['history'] ?? [])
                ->take(10)
                ->map(fn ($m) => [
                    'role' => (($m['role'] ?? 'user') === 'ai' || ($m['role'] ?? '') === 'assistant') ? 'assistant' : 'user',
                    'content' => Str::limit((string) ($m['content'] ?? ''), 1500),
                ])
                ->filter(fn ($m) => $m['content'] !== '')
                ->values()
                ->all();
        } else {
            if (!empty($data['conversation_id'])) {
                $conversation = AiConversation::query()
                    ->where($col, $actor->id)
                    ->find($data['conversation_id']);
            }

            if (!$conversation) {
                $conversation = AiConversation::create([
                    $col => $actor->id,
                    'title' => Str::limit(preg_replace('/\s+/', ' ', $messageText), 48, '…'),
                    'pinned' => false,
                    'last_message_at' => now(),
                ]);
            }

            $shortTermHistory = AiMessage::query()
                ->where('conversation_id', $conversation->id)
                ->orderByDesc('id')
                ->limit(14)
                ->get()
                ->reverse()
                ->values()
                ->map(fn (AiMessage $m) => [
                    'role' => $m->role === 'ai' ? 'assistant' : 'user',
                    'content' => $m->content,
                ])
                ->all();

            if (!empty($conversation->short_term_summary) && $conversation->messages()->count() > 14) {
                array_unshift($shortTermHistory, [
                    'role' => 'assistant',
                    'content' => '[Earlier conversation context]: ' . $conversation->short_term_summary,
                ]);
            }

            $imageRef = null;
            if (!empty($data['image_b64']) && strlen($data['image_b64']) <= 15000000) {
                $mime = $data['image_mime'] ?? 'image/png';
                $imageRef = $this->storeChatImageFile($data['image_b64'], $mime);
            }

            $userMessage = AiMessage::create([
                'conversation_id' => $conversation->id,
                'role' => 'user',
                'content' => $messageText,
                'reply_to' => $data['reply_to'] ?? null,
                'image_data' => $imageRef,
            ]);
        }

        $payload = [
            'message' => $messageText,
            'history' => $shortTermHistory,
            'long_term_memories' => $ephemeral ? [] : $this->buildActorMemories($actor),
            'student_context' => $this->buildActorContext($actor),
            'platform_events' => $this->ai->buildPlatformEventsContext(),
            'site_context' => $this->ai->buildSiteContext(),
            'event_scope' => $data['event_scope'] ?? null,
            'reply_to' => $data['reply_to'] ?? null,
            'image_b64' => $data['image_b64'] ?? null,
            'image_mime' => $data['image_mime'] ?? null,
            'language' => $language,
            'provider_id' => $data['provider_id'] ?? null,
            'provider_override' => $this->ai->activeProviderOverride($data['provider_id'] ?? null),
            'top_k' => 3,
        ];

        return [
            'actor' => $actor,
            'language' => $language,
            'message_text' => $messageText,
            'conversation' => $conversation,
            'user_message' => $userMessage,
            'payload' => $payload,
        ];
    }

    private function persistAssistantTurn(?AiConversation $conversation, mixed $actor, array $aiRes, string $language): array
    {
        $executedActions = ($actor instanceof User)
            ? $this->executeAgentActions($actor, $aiRes['actions'] ?? [], $language)
            : [];

        $finalReply = (string) ($aiRes['reply'] ?? '');
        if (!empty($executedActions)) {
            $statusLines = collect($executedActions)->map(fn (array $a) => $a['summary'])->filter()->implode("\n");
            $hasFailure = collect($executedActions)->contains(fn (array $a) => empty($a['ok']));
            $hasSuccess = collect($executedActions)->contains(fn (array $a) => !empty($a['ok']));
            if ($statusLines !== '') {
                if ($hasFailure && !$hasSuccess) {
                    $finalReply = $statusLines;
                } elseif ($hasFailure) {
                    $finalReply = $statusLines . "\n\n" . trim($finalReply);
                } else {
                    $finalReply = trim($finalReply) . "\n\n" . $statusLines;
                }
            }
        }

        if (!$conversation) {
            return ['ai_message' => null, 'reply' => $finalReply, 'actions' => $executedActions];
        }

        $aiMessage = AiMessage::create([
            'conversation_id' => $conversation->id,
            'role' => 'ai',
            'content' => $finalReply,
            'provider_id' => $aiRes['provider_id'] ?? null,
            'model' => $aiRes['model'] ?? null,
            'mode' => $aiRes['mode'] ?? null,
            'sources' => $aiRes['sources'] ?? [],
        ]);

        $col = $this->actorColumn($actor);
        foreach ($aiRes['new_memories'] ?? [] as $fact) {
            $factText = trim((string) ($fact['content'] ?? ''));
            if ($factText === '') {
                continue;
            }
            $category = (string) ($fact['category'] ?? 'general');
            $exists = AiMemory::query()
                ->where($col, $actor->id)
                ->where('content', $factText)
                ->exists();
            if (!$exists) {
                if (in_array($category, ['academic', 'identity'], true)) {
                    $existingCat = AiMemory::query()
                        ->where($col, $actor->id)
                        ->where('category', $category)
                        ->latest('id')
                        ->first();
                    if ($existingCat) {
                        $existingCat->update([
                            'label' => $fact['label'] ?? $existingCat->label,
                            'content' => $factText,
                        ]);
                        continue;
                    }
                }
                AiMemory::create([
                    $col => $actor->id,
                    'category' => $category,
                    'label' => $fact['label'] ?? 'Extracted',
                    'content' => $factText,
                    'pinned' => true,
                ]);
            }
        }

        $lastUser = $conversation->messages()->where('role', 'user')->latest('id')->first();
        $conversation->update([
            'last_message_at' => now(),
            'short_term_summary' => Str::limit((string) ($lastUser?->content ?? $finalReply), 120),
        ]);

        return ['ai_message' => $aiMessage, 'reply' => $finalReply, 'actions' => $executedActions];
    }

    private function handleTurn(Request $request, string $aiEndpoint): JsonResponse
    {
        if (function_exists('set_time_limit')) {
            @set_time_limit(120);
        }

        $prep = $this->prepareTurn($request);
        $actor = $prep['actor'];
        $language = $prep['language'];
        /** @var ?AiConversation $conversation */
        $conversation = $prep['conversation'];

        try {
            $aiRes = $this->ai->chat($prep['payload'], $aiEndpoint);
        } catch (Throwable) {
            $aiRes = [
                'reply' => $language === 'ar'
                    ? 'تعذّر الاتصال بخدمة الذكاء الاصطناعي حالياً. تأكد من تشغيل خدمة البايثون (ai-service) على المنفذ 8001.'
                    : 'Could not reach the Python AI service right now. Make sure ai-service is running on port 8001.',
                'mode' => 'laravel-fallback',
                'provider_id' => null,
                'model' => null,
                'sources' => [],
                'new_memories' => [],
                'actions' => [],
                'tools_used' => [],
            ];
        }

        $saved = $this->persistAssistantTurn($conversation, $actor, $aiRes, $language);

        return $this->success([
            'conversation' => $conversation ? $this->formatConversation($conversation->fresh('messages')) : null,
            'user_message' => $prep['user_message'],
            'ai_message' => $saved['ai_message'],
            'reply' => $saved['reply'],
            'mode' => $aiRes['mode'] ?? null,
            'provider_id' => $aiRes['provider_id'] ?? null,
            'model' => $aiRes['model'] ?? null,
            'sources' => $aiRes['sources'] ?? [],
            'tools_used' => $aiRes['tools_used'] ?? [],
            'actions' => $saved['actions'],
            'voice' => $aiRes['voice'] ?? null,
            'memories' => $this->buildActorMemories($actor),
        ], 'AI reply generated');
    }

    private function translateActionError(string $message, bool $ar, ?Event $event = null): string
    {
        if (!$ar) {
            return $message;
        }
        $opensAt = $event?->registration_start_date?->toDateString();
        return match (trim($message)) {
            'Registration has not started yet.' => $opensAt
                ? "لم يبدأ التسجيل في هذه الفعالية بعد (يفتح بتاريخ {$opensAt}). يمكنك حفظها للرجوع إليها لاحقاً."
                : 'لم يبدأ التسجيل في هذه الفعالية بعد. يمكنك حفظها في محفوظاتك للرجوع إليها لاحقاً.',
            'Registration is closed for this event.' => 'التسجيل مغلق حالياً لهذه الفعالية.',
            'This event is full.' => 'اكتملت المقاعد في هذه الفعالية.',
            'You are already registered for this event.' => 'أنت مسجل مسبقاً في هذه الفعالية.',
            'This competition requires a team.' => 'هذه المسابقة تتطلب التسجيل ضمن فريق.',
            'Your registration was rejected and you can no longer apply to this event.' => 'تم رفض تسجيلك السابق في هذه الفعالية ولا يمكن التقديم مجدداً.',
            default => $message,
        };
    }

    /**
     * Build and validate a FormRequest instance for domain controller reuse.
     */
    private function makeValidatedFormRequest(string $requestClass, array $data): Request
    {
        $formRequest = $requestClass::create('/api/v1/ai/action', 'POST', $data);
        $formRequest->setUserResolver(fn () => request()->user());
        $formRequest->setContainer(app());
        $formRequest->setRedirector(app('redirect'));
        $formRequest->validateResolved();

        return $formRequest;
    }

    /**
     * Resolve a user-provided key or Arabic/English label against ProfileOptions keys.
     */
    private function resolveProfileOptionKey(string $input, array $options, array $aliases = []): ?string
    {
        $clean = trim($input);
        if ($clean === '') {
            return null;
        }
        if (array_key_exists($clean, $options)) {
            return $clean;
        }
        $lower = mb_strtolower($clean);
        foreach ($options as $key => $label) {
            if (mb_strtolower((string) $key) === $lower || mb_strtolower((string) $label) === $lower) {
                return (string) $key;
            }
        }
        foreach ($aliases as $alias => $canonicalKey) {
            if (str_contains($lower, mb_strtolower((string) $alias))) {
                return (string) $canonicalKey;
            }
        }

        return null;
    }

    /**
     * Locate a team strictly led by the authenticated student by numeric ID or team name.
     */
    private function findLedTeam(User $user, string $target): ?Team
    {
        $clean = trim($target);
        if ($clean === '') {
            return null;
        }
        $cleanId = ltrim($clean, '#');
        $query = Team::where('created_by', $user->id);
        if (ctype_digit($cleanId)) {
            return $query->whereKey((int) $cleanId)->first();
        }

        return (clone $query)->whereRaw('LOWER(name) = ?', [mb_strtolower($clean)])->first()
            ?? $query->where('name', 'like', '%' . $clean . '%')->first();
    }

    /**
     * Execute validated platform actions requested by Rafeeq tools using existing domain logic.
     */
    private function executeAgentActions(User $user, array $actions, string $language): array
    {
        $ar = $language === 'ar';
        $results = [];

        foreach (array_slice($actions, 0, 10) as $act) {
            if (!is_array($act) || empty($act['type'])) {
                continue;
            }
            $type = (string) $act['type'];
            try {
                if ($type === 'save_event' || $type === 'unsave_event') {
                    $event = Event::where('slug', (string) ($act['event_slug'] ?? ''))->first();
                    if (!$event) {
                        continue;
                    }
                    $ctrl = app(SavedOpportunityController::class);
                    $resp = $type === 'save_event' ? $ctrl->store($event) : $ctrl->destroy($event);
                    $body = $resp->getData(true);
                    $ok = $resp->getStatusCode() < 400;
                    $results[] = [
                        'type' => $type,
                        'ok' => $ok,
                        'summary' => $ok
                            ? ($ar ? "✅ تم تنفيذ الحفظ في المنصة للفعالية **{$event->title}**." : "✅ Saved **{$event->title}** to your account.")
                            : "ℹ️ " . ($body['message'] ?? 'Action not applied.'),
                    ];
                } elseif ($type === 'save_post' || $type === 'unsave_post') {
                    $post = Post::find((int) ($act['post_id'] ?? 0));
                    if (!$post) {
                        continue;
                    }
                    $ctrl = app(SavedPostController::class);
                    $resp = $type === 'save_post' ? $ctrl->store($post) : $ctrl->destroy($post);
                    $body = $resp->getData(true);
                    $ok = $resp->getStatusCode() < 400;
                    $results[] = [
                        'type' => $type,
                        'ok' => $ok,
                        'summary' => $ok
                            ? ($ar ? "✅ تم حفظ المنشور **{$post->title}** في حسابك." : "✅ Saved post **{$post->title}**.")
                            : "ℹ️ " . ($body['message'] ?? 'Action not applied.'),
                    ];
                } elseif ($type === 'register_event') {
                    $event = Event::where('slug', (string) ($act['event_slug'] ?? ''))->first();
                    if (!$event) {
                        continue;
                    }
                    $resp = app(EventRegistrationController::class)->register($event);
                    $body = $resp->getData(true);
                    $ok = $resp->getStatusCode() < 400;
                    $results[] = [
                        'type' => $type,
                        'ok' => $ok,
                        'summary' => $ok
                            ? ($ar ? "✅ تم إرسال تسجيلك الفعلي في **{$event->title}** — يمكنك متابعته في [طلباتي](/app/my-applications)." : "✅ Registered you for **{$event->title}** — check [My Applications](/app/my-applications).")
                            : "⚠️ **{$event->title}:** " . $this->translateActionError((string) ($body['message'] ?? 'Registration could not be completed.'), $ar, $event),
                    ];
                } elseif ($type === 'cancel_registration') {
                    $event = Event::where('slug', (string) ($act['event_slug'] ?? ''))->first();
                    if (!$event) {
                        continue;
                    }
                    $resp = app(EventRegistrationController::class)->cancel($event);
                    $body = $resp->getData(true);
                    $ok = $resp->getStatusCode() < 400;
                    $results[] = [
                        'type' => $type,
                        'ok' => $ok,
                        'summary' => $ok
                            ? ($ar ? "✅ تم إلغاء تسجيلك في **{$event->title}**." : "✅ Cancelled registration for **{$event->title}**.")
                            : "⚠️ " . ($body['message'] ?? 'Cancellation could not be completed.'),
                    ];
                } elseif ($type === 'create_team') {
                    $event = Event::where('slug', (string) ($act['event_slug'] ?? ''))->with('competition')->first();
                    if (!$event || !$event->isPublished() || !$event->isCompetition()) {
                        continue;
                    }
                    $teamName = trim((string) ($act['team_name'] ?? ''));
                    $maxMembers = max(2, min(10, (int) ($act['max_members'] ?? 4)));
                    if ($event->registrationBlockedMessage() || $event->isFull() || EventRegistration::isBlockedFromEvent($event->id, $user->id)) {
                        $results[] = ['type' => $type, 'ok' => false, 'summary' => '⚠️ Registration or event capacity blocks team creation.'];
                        continue;
                    }
                    $hasActive = EventRegistration::where('event_id', $event->id)
                        ->where('user_id', $user->id)
                        ->whereIn('status', [EventRegistration::STATUS_PENDING, EventRegistration::STATUS_CONFIRMED])
                        ->exists();
                    if ($hasActive) {
                        $results[] = ['type' => $type, 'ok' => false, 'summary' => $ar ? '⚠️ أنت مسجل مسبقاً في هذه المسابقة.' : '⚠️ You already have an active registration for this competition.'];
                        continue;
                    }
                    if ($event->competition && !$event->competition->allowsTeamSize($maxMembers)) {
                        $results[] = ['type' => $type, 'ok' => false, 'summary' => $ar ? '⚠️ حجم الفريق لا يطابق حدود هذه المسابقة.' : '⚠️ Team size does not match competition limits.'];
                        continue;
                    }
                    if (Team::where('event_id', $event->id)->where('name', $teamName)->exists()) {
                        $results[] = ['type' => $type, 'ok' => false, 'summary' => $ar ? "⚠️ اسم الفريق **{$teamName}** مستخدم بالفعل في هذه المسابقة." : "⚠️ Team name **{$teamName}** already exists."];
                        continue;
                    }
                    DB::transaction(function () use ($event, $user, $teamName, $maxMembers, $act) {
                        $team = Team::create([
                            'event_id' => $event->id,
                            'created_by' => $user->id,
                            'name' => $teamName,
                            'description' => trim((string) ($act['description'] ?? '')) ?: null,
                            'max_members' => $maxMembers,
                            'is_recruiting' => true,
                            'status' => Team::STATUS_OPEN,
                            'submission_status' => Team::SUBMISSION_DRAFT,
                        ]);
                        TeamMember::create([
                            'team_id' => $team->id,
                            'user_id' => $user->id,
                            'role' => TeamMember::ROLE_LEADER,
                            'status' => TeamMember::STATUS_APPROVED,
                            'responded_at' => now(),
                        ]);
                        EventRegistration::updateOrCreate(
                            ['event_id' => $event->id, 'user_id' => $user->id],
                            ['team_id' => $team->id, 'status' => EventRegistration::STATUS_PENDING, 'registered_at' => now()]
                        );
                    });
                    TeamInvitation::cancelPendingForEvent($user, $event->id);
                    $results[] = [
                        'type' => $type,
                        'ok' => true,
                        'summary' => $ar
                            ? "✅ تم إنشاء فريق **{$teamName}** في مسابقة **{$event->title}** — أدره من [لوحة الفريق](/app/team-dashboard)."
                            : "✅ Created team **{$teamName}** for **{$event->title}** — manage it on [Team Dashboard](/app/team-dashboard).",
                    ];
                } elseif ($type === 'join_team') {
                    $team = Team::find((int) ($act['team_id'] ?? 0));
                    if (!$team) {
                        continue;
                    }
                    $resp = app(TeamMembershipController::class)->join($team);
                    $body = $resp->getData(true);
                    $ok = $resp->getStatusCode() < 400;
                    $results[] = [
                        'type' => $type,
                        'ok' => $ok,
                        'summary' => $ok
                            ? ($ar ? "✅ تم إرسال طلب انضمامك إلى فريق **{$team->name}**." : "✅ Join request sent to team **{$team->name}**.")
                            : "⚠️ " . ($body['message'] ?? 'Could not join team.'),
                    ];
                } elseif ($type === 'respond_invitation') {
                    $inv = TeamInvitation::find((int) ($act['invitation_id'] ?? 0));
                    if (!$inv) {
                        continue;
                    }
                    $accept = (bool) ($act['accept'] ?? true);
                    $ctrl = app(TeamInvitationController::class);
                    $resp = $accept ? $ctrl->accept($inv) : $ctrl->reject($inv);
                    $body = $resp->getData(true);
                    $ok = $resp->getStatusCode() < 400;
                    $results[] = [
                        'type' => $type,
                        'ok' => $ok,
                        'summary' => $ok
                            ? ($ar ? ($accept ? "✅ تم قبول دعوة الفريق بنجاح." : "✅ تم رفض دعوة الفريق.") : ($accept ? "✅ Team invitation accepted." : "✅ Team invitation declined."))
                            : "⚠️ " . ($body['message'] ?? 'Invitation action failed.'),
                    ];
                } elseif ($type === 'add_skills') {
                    $names = array_values(array_filter(array_map('trim', (array) ($act['skills'] ?? []))));
                    if (empty($names)) {
                        continue;
                    }
                    $ids = collect($names)->map(fn (string $n) => Skill::findOrCreateByName($n)->id)->unique()->values()->all();
                    $user->skills()->syncWithoutDetaching($ids);
                    $joined = implode('، ', $names);
                    $results[] = [
                        'type' => $type,
                        'ok' => true,
                        'summary' => $ar
                            ? "✅ تمت إضافة المهارات إلى ملفك الشخصي: **{$joined}** ([الملف الشخصي](/app/profile))."
                            : "✅ Added skills to your profile: **{$joined}** ([Profile](/app/profile)).",
                    ];
                } elseif ($type === 'remove_skills') {
                    $names = array_values(array_filter(array_map(fn ($v) => mb_strtolower(trim((string) $v)), (array) ($act['skills'] ?? []))));
                    if (empty($names)) {
                        continue;
                    }
                    $matchedSkills = $user->skills()
                        ->get()
                        ->filter(fn (Skill $sk) => in_array(mb_strtolower((string) $sk->name), $names, true));
                    if ($matchedSkills->isEmpty()) {
                        $results[] = [
                            'type' => $type,
                            'ok' => false,
                            'summary' => $ar ? "⚠️ لم يتم العثور على هذه المهارات في ملفك الشخصي." : "⚠️ None of those skills were found on your profile.",
                        ];
                        continue;
                    }
                    $user->skills()->detach($matchedSkills->pluck('id')->all());
                    $joined = $matchedSkills->pluck('name')->implode('، ');
                    $results[] = [
                        'type' => $type,
                        'ok' => true,
                        'summary' => $ar
                            ? "✅ تمت إزالة المهارات من ملفك الشخصي: **{$joined}** ([الملف الشخصي](/app/profile))."
                            : "✅ Removed skills from your profile: **{$joined}** ([Profile](/app/profile)).",
                    ];
                } elseif ($type === 'update_profile') {
                    $updates = [];
                    foreach (['name' => 150, 'headline' => 150, 'location' => 150, 'about' => 600] as $field => $limit) {
                        if (array_key_exists($field, $act) && trim((string) $act[$field]) !== '') {
                            $updates[$field] = Str::limit(trim((string) $act[$field]), $limit, '');
                        }
                    }
                    if (!empty($act['phone'])) {
                        $phone = trim((string) $act['phone']);
                        if (!preg_match('/^\+?[0-9]{8,15}$/', $phone)) {
                            $results[] = [
                                'type' => $type,
                                'ok' => false,
                                'summary' => $ar
                                    ? "⚠️ صيغة رقم الهاتف غير صالحة (يجب أن يكون 8 إلى 15 رقماً)."
                                    : "⚠️ Invalid phone format (must be 8-15 digits, optional leading +).",
                            ];
                            continue;
                        }
                        $updates['phone'] = $phone;
                    }
                    if (!empty($act['major'])) {
                        $majorKey = $this->resolveProfileOptionKey((string) $act['major'], ProfileOptions::MAJORS, [
                            'data' => 'data_ai', 'ai' => 'data_ai', 'ذكاء' => 'data_ai', 'بيانات' => 'data_ai',
                            'computer' => 'it', 'software' => 'it', 'cs' => 'it', 'برمج' => 'it', 'حاسوب' => 'it', 'تقنية المعلومات' => 'it',
                            'engineer' => 'engineering', 'هندس' => 'engineering',
                            'business' => 'business', 'management' => 'business', 'أعمال' => 'business', 'رياد' => 'business',
                            'design' => 'design', 'ui' => 'design', 'ux' => 'design', 'تصميم' => 'design',
                        ]);
                        $updates['major'] = $majorKey ?? 'other';
                    }
                    if (!empty($act['city'])) {
                        $cityKey = $this->resolveProfileOptionKey((string) $act['city'], ProfileOptions::CITIES, [
                            'amman' => 'amman', 'irbid' => 'irbid', 'zarqa' => 'zarqa', 'balqa' => 'balqa', 'salt' => 'balqa',
                            'madaba' => 'madaba', 'karak' => 'karak', 'tafilah' => 'tafilah', 'maan' => 'maan', "ma'an" => 'maan',
                            'aqaba' => 'aqaba', 'jerash' => 'jerash', 'ajloun' => 'ajloun', 'mafraq' => 'mafraq',
                        ]);
                        if ($cityKey === null) {
                            $results[] = [
                                'type' => $type,
                                'ok' => false,
                                'summary' => $ar
                                    ? "⚠️ المدينة غير معروفة ضمن المحافظات المعتمدة في المنصة."
                                    : "⚠️ City not recognized in platform options.",
                            ];
                            continue;
                        }
                        $updates['city'] = $cityKey;
                    }
                    if (array_key_exists('open_to_opportunities', $act) && $act['open_to_opportunities'] !== null) {
                        $updates['open_to_opportunities'] = (bool) $act['open_to_opportunities'];
                    }
                    if (array_key_exists('interests', $act) && is_array($act['interests'])) {
                        $updates['interests'] = collect($act['interests'])
                            ->map(fn ($v) => Str::limit(trim((string) $v), 60, ''))
                            ->filter()
                            ->unique()
                            ->take(20)
                            ->values()
                            ->all();
                    }
                    if (array_key_exists('experience', $act) && is_array($act['experience'])) {
                        $cleanExp = [];
                        foreach (array_slice($act['experience'], 0, 10) as $item) {
                            if (!is_array($item) || trim((string) ($item['title'] ?? '')) === '') {
                                continue;
                            }
                            $cleanExp[] = [
                                'title' => Str::limit(trim((string) $item['title']), 150, ''),
                                'organization' => ($org = trim((string) ($item['organization'] ?? ''))) !== '' ? Str::limit($org, 150, '') : null,
                                'period' => ($per = trim((string) ($item['period'] ?? ''))) !== '' ? Str::limit($per, 100, '') : null,
                                'description' => ($desc = trim((string) ($item['description'] ?? ''))) !== '' ? Str::limit($desc, 500, '') : null,
                            ];
                        }
                        $updates['experience'] = $cleanExp;
                    }
                    if (!empty($updates)) {
                        $user->update($updates);
                        $results[] = [
                            'type' => $type,
                            'ok' => true,
                            'summary' => $ar
                                ? "✅ تم تحديث بيانات ملفك الشخصي في [الملف الشخصي](/app/profile)."
                                : "✅ Updated your profile fields in [Profile](/app/profile).",
                        ];
                    }
                } elseif ($type === 'add_course') {
                    $title = trim((string) ($act['title'] ?? ''));
                    if ($title !== '') {
                        $user->courses()->create([
                            'title' => Str::limit($title, 160, ''),
                            'provider' => trim((string) ($act['provider'] ?? '')) ?: 'Self-study',
                        ]);
                        $results[] = [
                            'type' => $type,
                            'ok' => true,
                            'summary' => $ar
                                ? "✅ تمت إضافة الدورة **{$title}** إلى ملفك ([الملف الشخصي](/app/profile))."
                                : "✅ Added course **{$title}** to your profile ([Profile](/app/profile)).",
                        ];
                    }
                } elseif ($type === 'update_course' || $type === 'delete_course') {
                    $target = ltrim(trim((string) ($act['target'] ?? '')), '#');
                    if ($target === '') {
                        continue;
                    }
                    $course = ctype_digit($target)
                        ? $user->courses()->whereKey((int) $target)->first()
                        : ($user->courses()->whereRaw('LOWER(title) = ?', [mb_strtolower($target)])->first()
                            ?? $user->courses()->where('title', 'like', '%' . $target . '%')->first());
                    if (!$course) {
                        $results[] = [
                            'type' => $type,
                            'ok' => false,
                            'summary' => $ar ? "⚠️ لم يتم العثور على الدورة **{$target}** في ملفك." : "⚠️ Course **{$target}** not found in your profile.",
                        ];
                        continue;
                    }
                    if ($type === 'delete_course') {
                        $title = $course->title;
                        $course->delete();
                        $results[] = [
                            'type' => $type,
                            'ok' => true,
                            'summary' => $ar
                                ? "✅ تم حذف الدورة **{$title}** من ملفك ([الملف الشخصي](/app/profile))."
                                : "✅ Removed course **{$title}** from your profile ([Profile](/app/profile)).",
                        ];
                    } else {
                        $upd = [];
                        if (!empty($act['title'])) {
                            $upd['title'] = Str::limit(trim((string) $act['title']), 160, '');
                        }
                        if (!empty($act['provider'])) {
                            $upd['provider'] = Str::limit(trim((string) $act['provider']), 120, '');
                        }
                        if (!empty($upd)) {
                            $course->update($upd);
                            $results[] = [
                                'type' => $type,
                                'ok' => true,
                                'summary' => $ar
                                    ? "✅ تم تحديث الدورة **{$course->title}** في ملفك ([الملف الشخصي](/app/profile))."
                                    : "✅ Updated course **{$course->title}** ([Profile](/app/profile)).",
                            ];
                        }
                    }
                } elseif ($type === 'add_submission') {
                    $title = trim((string) ($act['title'] ?? ''));
                    if ($title === '') {
                        continue;
                    }
                    $link = trim((string) ($act['link'] ?? ''));
                    if ($link !== '' && !filter_var($link, FILTER_VALIDATE_URL)) {
                        $results[] = [
                            'type' => $type,
                            'ok' => false,
                            'summary' => $ar ? "⚠️ رابط المشروع غير صالح — يرجى تزويدي برابط يبدأ بـ http/https." : "⚠️ Invalid project URL — please provide a valid http/https link.",
                        ];
                        continue;
                    }
                    $user->challengeSubmissions()->create([
                        'title' => Str::limit($title, 160, ''),
                        'link' => $link !== '' ? Str::limit($link, 300, '') : null,
                        'description' => ($d = trim((string) ($act['description'] ?? ''))) !== '' ? Str::limit($d, 1000, '') : null,
                    ]);
                    $results[] = [
                        'type' => $type,
                        'ok' => true,
                        'summary' => $ar
                            ? "✅ تمت إضافة المشروع **{$title}** إلى ملفك ([الملف الشخصي](/app/profile))."
                            : "✅ Added challenge submission **{$title}** to your profile ([Profile](/app/profile)).",
                    ];
                } elseif ($type === 'update_submission' || $type === 'delete_submission') {
                    $target = ltrim(trim((string) ($act['target'] ?? '')), '#');
                    if ($target === '') {
                        continue;
                    }
                    $sub = ctype_digit($target)
                        ? $user->challengeSubmissions()->whereKey((int) $target)->first()
                        : ($user->challengeSubmissions()->whereRaw('LOWER(title) = ?', [mb_strtolower($target)])->first()
                            ?? $user->challengeSubmissions()->where('title', 'like', '%' . $target . '%')->first());
                    if (!$sub) {
                        $results[] = [
                            'type' => $type,
                            'ok' => false,
                            'summary' => $ar ? "⚠️ لم يتم العثور على المشروع **{$target}** في ملفك." : "⚠️ Project submission **{$target}** not found.",
                        ];
                        continue;
                    }
                    if ($type === 'delete_submission') {
                        $title = $sub->title;
                        $sub->delete();
                        $results[] = [
                            'type' => $type,
                            'ok' => true,
                            'summary' => $ar
                                ? "✅ تم حذف المشروع **{$title}** من ملفك ([الملف الشخصي](/app/profile))."
                                : "✅ Deleted challenge submission **{$title}** ([Profile](/app/profile)).",
                        ];
                    } else {
                        $upd = [];
                        if (!empty($act['title'])) {
                            $upd['title'] = Str::limit(trim((string) $act['title']), 160, '');
                        }
                        if (array_key_exists('link', $act) && trim((string) $act['link']) !== '') {
                            $link = trim((string) $act['link']);
                            if (!filter_var($link, FILTER_VALIDATE_URL)) {
                                $results[] = [
                                    'type' => $type,
                                    'ok' => false,
                                    'summary' => $ar ? "⚠️ رابط المشروع غير صالح." : "⚠️ Invalid project URL.",
                                ];
                                continue;
                            }
                            $upd['link'] = Str::limit($link, 300, '');
                        }
                        if (array_key_exists('description', $act) && trim((string) $act['description']) !== '') {
                            $upd['description'] = Str::limit(trim((string) $act['description']), 1000, '');
                        }
                        if (!empty($upd)) {
                            $sub->update($upd);
                            $results[] = [
                                'type' => $type,
                                'ok' => true,
                                'summary' => $ar
                                    ? "✅ تم تحديث المشروع **{$sub->title}** في ملفك ([الملف الشخصي](/app/profile))."
                                    : "✅ Updated challenge submission **{$sub->title}** ([Profile](/app/profile)).",
                            ];
                        }
                    }
                } elseif ($type === 'cancel_join_team') {
                    $target = ltrim(trim((string) ($act['target'] ?? '')), '#');
                    if ($target === '') {
                        continue;
                    }
                    $team = ctype_digit($target)
                        ? Team::find((int) $target)
                        : Team::whereHas('members', fn ($q) => $q->where('user_id', $user->id)->where('status', TeamMember::STATUS_PENDING))
                            ->where('name', 'like', '%' . $target . '%')
                            ->first();
                    if (!$team) {
                        $results[] = [
                            'type' => $type,
                            'ok' => false,
                            'summary' => $ar ? "⚠️ لم يتم العثور على طلب انضمام معلق للفريق **{$target}**." : "⚠️ No pending join request found for team **{$target}**.",
                        ];
                        continue;
                    }
                    $resp = app(TeamMembershipController::class)->cancelJoin($team);
                    $body = $resp->getData(true);
                    $ok = $resp->getStatusCode() < 400;
                    $results[] = [
                        'type' => $type,
                        'ok' => $ok,
                        'summary' => $ok
                            ? ($ar ? "✅ تم سحب طلب انضمامك من فريق **{$team->name}**." : "✅ Cancelled your join request for **{$team->name}**.")
                            : "⚠️ " . ($body['message'] ?? 'Could not cancel join request.'),
                    ];
                } elseif ($type === 'respond_join_request') {
                    $team = $this->findLedTeam($user, (string) ($act['team'] ?? ''));
                    if (!$team) {
                        $results[] = ['type' => $type, 'ok' => false, 'summary' => $ar ? "⚠️ لم يتم العثور على فريق تقوده بهذا الاسم." : "⚠️ Led team not found."];
                        continue;
                    }
                    $applicant = ltrim(trim((string) ($act['applicant'] ?? '')), '#');
                    $pendingQuery = $team->pendingRequests()->with('user');
                    $member = ctype_digit($applicant)
                        ? ((clone $pendingQuery)->whereKey((int) $applicant)->first()
                            ?? (clone $pendingQuery)->where('user_id', (int) $applicant)->first())
                        : $pendingQuery->whereHas('user', fn ($q) => $q->where('name', 'like', '%' . $applicant . '%')->orWhere('email', $applicant))->first();
                    if (!$member) {
                        $results[] = ['type' => $type, 'ok' => false, 'summary' => $ar ? "⚠️ لم يتم العثور على طلب انضمام معلق للمستخدم **{$applicant}**." : "⚠️ Pending join request from **{$applicant}** not found."];
                        continue;
                    }
                    $accept = (bool) ($act['accept'] ?? true);
                    $req = $this->makeValidatedFormRequest(RespondToJoinRequest::class, ['action' => $accept ? 'approve' : 'reject']);
                    $resp = app(TeamMembershipController::class)->respond($req, $team, $member);
                    $body = $resp->getData(true);
                    $ok = $resp->getStatusCode() < 400;
                    $studentName = $member->user?->name ?? $applicant;
                    $results[] = [
                        'type' => $type,
                        'ok' => $ok,
                        'summary' => $ok
                            ? ($ar
                                ? ($accept ? "✅ تم قبول **{$studentName}** في فريق **{$team->name}**." : "✅ تم رفض طلب انضمام **{$studentName}** إلى فريق **{$team->name}**.")
                                : ($accept ? "✅ Approved **{$studentName}** into **{$team->name}**." : "✅ Declined **{$studentName}**'s request for **{$team->name}**."))
                            : "⚠️ " . ($body['message'] ?? 'Could not respond to join request.'),
                    ];
                } elseif ($type === 'invite_to_team') {
                    $team = $this->findLedTeam($user, (string) ($act['team'] ?? ''));
                    if (!$team) {
                        $results[] = ['type' => $type, 'ok' => false, 'summary' => $ar ? "⚠️ لم يتم العثور على فريق تقوده بهذا الاسم." : "⚠️ Led team not found."];
                        continue;
                    }
                    $inviteeStr = trim((string) ($act['invitee'] ?? ''));
                    if ($inviteeStr === '') {
                        continue;
                    }
                    $payload = [];
                    if (filter_var($inviteeStr, FILTER_VALIDATE_EMAIL)) {
                        $payload['email'] = $inviteeStr;
                    } else {
                        $matches = User::query()
                            ->where('role', User::ROLE_USER)
                            ->where('status', User::STATUS_ACTIVE)
                            ->whereNull('deletion_scheduled_at')
                            ->where('name', 'like', '%' . $inviteeStr . '%')
                            ->limit(5)
                            ->get(['id', 'name', 'email']);
                        if ($matches->isEmpty()) {
                            $results[] = ['type' => $type, 'ok' => false, 'summary' => $ar ? "⚠️ لم يتم العثور على طالب متاح باسم **{$inviteeStr}**." : "⚠️ No available student found matching **{$inviteeStr}**."];
                            continue;
                        }
                        if ($matches->count() > 1) {
                            $exact = $matches->first(fn (User $u) => mb_strtolower($u->name) === mb_strtolower($inviteeStr));
                            if (!$exact) {
                                $list = $matches->map(fn (User $u) => "{$u->name} ({$u->email})")->implode('، ');
                                $results[] = [
                                    'type' => $type,
                                    'ok' => false,
                                    'summary' => $ar
                                        ? "⚠️ يوجد أكثر من طالب بهذا الاسم (**{$list}**). يرجى تزويدي بالبريد الإلكتروني للطالب المقصود."
                                        : "⚠️ Multiple students match **{$inviteeStr}** ({$list}). Please specify their email.",
                                ];
                                continue;
                            }
                            $payload['user_id'] = $exact->id;
                        } else {
                            $payload['user_id'] = $matches->first()->id;
                        }
                    }
                    $req = $this->makeValidatedFormRequest(InviteMemberRequest::class, $payload);
                    $resp = app(TeamInvitationController::class)->store($req, $team);
                    $body = $resp->getData(true);
                    $ok = $resp->getStatusCode() < 400;
                    $results[] = [
                        'type' => $type,
                        'ok' => $ok,
                        'summary' => $ok
                            ? ($ar ? "✅ تم إرسال دعوة الانضمام إلى **{$inviteeStr}** لفريق **{$team->name}** ([لوحة الفريق](/app/team-dashboard))." : "✅ Invitation sent to **{$inviteeStr}** for **{$team->name}** ([Team Dashboard](/app/team-dashboard)).")
                            : "⚠️ " . ($body['message'] ?? 'Invitation could not be sent.'),
                    ];
                } elseif ($type === 'cancel_invitation') {
                    $team = $this->findLedTeam($user, (string) ($act['team'] ?? ''));
                    if (!$team) {
                        $results[] = ['type' => $type, 'ok' => false, 'summary' => $ar ? "⚠️ لم يتم العثور على فريق تقوده بهذا الاسم." : "⚠️ Led team not found."];
                        continue;
                    }
                    $inviteeStr = ltrim(trim((string) ($act['invitee'] ?? '')), '#');
                    $invQuery = $team->pendingInvitations()->with('invitee');
                    $invitation = ctype_digit($inviteeStr)
                        ? (clone $invQuery)->whereKey((int) $inviteeStr)->first()
                        : $invQuery->whereHas('invitee', fn ($q) => $q->where('email', $inviteeStr)->orWhere('name', 'like', '%' . $inviteeStr . '%'))->first();
                    if (!$invitation) {
                        $results[] = ['type' => $type, 'ok' => false, 'summary' => $ar ? "⚠️ لم يتم العثور على دعوة معلقة لـ **{$inviteeStr}**." : "⚠️ Pending invitation for **{$inviteeStr}** not found."];
                        continue;
                    }
                    $invName = $invitation->invitee?->name ?? $inviteeStr;
                    $resp = app(TeamInvitationController::class)->cancel($team, $invitation);
                    $body = $resp->getData(true);
                    $ok = $resp->getStatusCode() < 400;
                    $results[] = [
                        'type' => $type,
                        'ok' => $ok,
                        'summary' => $ok
                            ? ($ar ? "✅ تم إلغاء دعوة **{$invName}** من فريق **{$team->name}**." : "✅ Cancelled invitation for **{$invName}** on **{$team->name}**.")
                            : "⚠️ " . ($body['message'] ?? 'Could not cancel invitation.'),
                    ];
                } elseif ($type === 'manage_team_vacancy') {
                    $team = $this->findLedTeam($user, (string) ($act['team'] ?? ''));
                    if (!$team) {
                        $results[] = ['type' => $type, 'ok' => false, 'summary' => $ar ? "⚠️ لم يتم العثور على فريق تقوده بهذا الاسم." : "⚠️ Led team not found."];
                        continue;
                    }
                    $ctrl = app(TeamController::class);
                    $isRecruiting = (bool) ($act['is_recruiting'] ?? true);
                    $role = trim((string) ($act['role'] ?? ''));
                    if (!$isRecruiting) {
                        $resp = $ctrl->clearVacancy($team);
                    } elseif ($role !== '') {
                        $req = $this->makeValidatedFormRequest(VacancyRequest::class, [
                            'role' => Str::limit($role, 100, ''),
                            'skills' => array_slice(array_values(array_filter(array_map('trim', (array) ($act['skills'] ?? [])))), 0, 10),
                            'description' => ($desc = trim((string) ($act['description'] ?? ''))) !== '' ? Str::limit($desc, 500, '') : null,
                        ]);
                        $resp = $ctrl->setVacancy($req, $team);
                    } else {
                        $req = $this->makeValidatedFormRequest(SetRecruitingRequest::class, ['is_recruiting' => true]);
                        $resp = $ctrl->setRecruiting($req, $team);
                    }
                    $body = $resp->getData(true);
                    $ok = $resp->getStatusCode() < 400;
                    $results[] = [
                        'type' => $type,
                        'ok' => $ok,
                        'summary' => $ok
                            ? ($ar ? "✅ تم تحديث حالة التجنيد والشاغر لفريق **{$team->name}** ([لوحة الفريق](/app/team-dashboard))." : "✅ Updated recruiting status for team **{$team->name}** ([Team Dashboard](/app/team-dashboard)).")
                            : "⚠️ " . ($body['message'] ?? 'Could not update team recruiting.'),
                    ];
                } elseif ($type === 'submit_team') {
                    $team = $this->findLedTeam($user, (string) ($act['team'] ?? ''));
                    if (!$team) {
                        $results[] = ['type' => $type, 'ok' => false, 'summary' => $ar ? "⚠️ لم يتم العثور على فريق تقوده بهذا الاسم." : "⚠️ Led team not found."];
                        continue;
                    }
                    $resp = app(TeamController::class)->submit($team);
                    $body = $resp->getData(true);
                    $ok = $resp->getStatusCode() < 400;
                    $results[] = [
                        'type' => $type,
                        'ok' => $ok,
                        'summary' => $ok
                            ? ($ar ? "✅ تم تقديم فريق **{$team->name}** للمنظمة بنجاح للمراجعة ([لوحة الفريق](/app/team-dashboard))." : "✅ Submitted team **{$team->name}** to the organization for review ([Team Dashboard](/app/team-dashboard)).")
                            : "⚠️ " . ($body['message'] ?? 'Team could not be submitted.'),
                    ];
                } elseif ($type === 'mark_notifications_read') {
                    $nid = trim((string) ($act['notification_id'] ?? 'all'));
                    if ($nid === '' || mb_strtolower($nid) === 'all') {
                        $count = $user->unreadNotifications()->count();
                        $user->unreadNotifications()->update(['read_at' => now()]);
                        $results[] = [
                            'type' => $type,
                            'ok' => true,
                            'summary' => $ar
                                ? "✅ تم تحديد جميع الإشعارات كمقروءة ({$count}) ([الإشعارات](/app/notifications))."
                                : "✅ Marked {$count} notification(s) as read ([Notifications](/app/notifications)).",
                        ];
                    } else {
                        $notif = $user->notifications()->whereKey($nid)->first();
                        if (!$notif) {
                            $results[] = ['type' => $type, 'ok' => false, 'summary' => $ar ? "⚠️ الإشعار غير موجود." : "⚠️ Notification not found."];
                            continue;
                        }
                        $notif->markAsRead();
                        $results[] = [
                            'type' => $type,
                            'ok' => true,
                            'summary' => $ar ? "✅ تم تعليم الإشعار كمقروء ([الإشعارات](/app/notifications))." : "✅ Notification marked as read ([Notifications](/app/notifications)).",
                        ];
                    }
                } elseif ($type === 'delete_memory') {
                    $target = ltrim(trim((string) ($act['target'] ?? '')), '#');
                    if ($target === '') {
                        continue;
                    }
                    $memQuery = AiMemory::where('user_id', $user->id);
                    $memory = ctype_digit($target)
                        ? (clone $memQuery)->whereKey((int) $target)->first()
                        : $memQuery->where('content', 'like', '%' . $target . '%')->latest('id')->first();
                    if (!$memory) {
                        $results[] = ['type' => $type, 'ok' => false, 'summary' => $ar ? "⚠️ لم يتم العثور على هذه المعلومة في الذاكرة المحفوظة." : "⚠️ Saved memory not found."];
                        continue;
                    }
                    $content = $memory->content;
                    $memory->delete();
                    $results[] = [
                        'type' => $type,
                        'ok' => true,
                        'summary' => $ar
                            ? "✅ تم حذف المعلومة من الذاكرة: **{$content}**."
                            : "✅ Deleted saved memory: **{$content}**.",
                    ];
                }
            } catch (HttpResponseException $hex) {
                $payload = json_decode((string) $hex->getResponse()->getContent(), true);
                $results[] = [
                    'type' => $type,
                    'ok' => false,
                    'summary' => "⚠️ " . ($payload['message'] ?? 'Validation rejected the action.'),
                ];
            } catch (Throwable $e) {
                $results[] = [
                    'type' => $type,
                    'ok' => false,
                    'summary' => "⚠️ " . $e->getMessage(),
                ];
            }
        }

        return $results;
    }

    /**
     * POST /api/v1/ai/cv/analyze
     * Analyze uploaded PDF/DOCX CV with Rafeeq AI, auto-fill profile fields into the database,
     * and return extracted profile + missing fields & Rafeeq follow-up questions.
     */
    public function analyzeCv(Request $request): JsonResponse
    {
        if (function_exists('set_time_limit')) {
            @set_time_limit(120);
        }

        $actor = $request->user();
        if (!($actor instanceof User)) {
            return $this->error('Only student accounts can analyze a CV.', 403);
        }

        $request->validate([
            'file' => ['required', 'file', 'mimes:pdf,doc,docx', 'max:10240'],
            'language' => ['nullable', 'string', 'in:ar,en'],
            'auto_apply' => ['nullable', 'boolean'],
        ]);

        $language = $request->input('language', 'ar');
        $autoApply = $request->boolean('auto_apply', true);
        $file = $request->file('file');

        $actor->loadMissing('skills');
        $existingProfile = [
            'name' => $actor->name,
            'email' => $actor->email,
            'phone' => $actor->phone,
            'headline' => $actor->headline,
            'major' => $actor->major,
            'city' => $actor->city,
            'location' => $actor->location,
            'about' => $actor->about,
            'skills' => $actor->skills->pluck('name')->values()->all(),
            'interests' => $actor->interests ?? [],
            'experience' => $actor->experience ?? [],
        ];

        $analysis = $this->ai->analyzeCv($file, $existingProfile, $language);
        $extracted = (array) ($analysis['extracted'] ?? []);

        if ($autoApply) {
            $oldCv = $actor->cv_path;
            $storedPath = $file->store('cvs', 'local');
            $actor->forceFill([
                'cv_path' => $storedPath,
                'cv_original_name' => $file->getClientOriginalName(),
            ])->save();
            if ($oldCv && $oldCv !== $storedPath) {
                Storage::disk('local')->delete($oldCv);
            }

            $this->applyExtractedProfileData($actor, $extracted, true);
        }

        return $this->success([
            ...$analysis,
            'cv_saved' => $autoApply,
            'user' => new UserResource($actor->fresh()->loadProfile()),
        ], 'CV analyzed successfully');
    }

    /**
     * POST /api/v1/ai/cv/complete-gaps
     * Interpret user's answer for missing CV/onboarding fields, save them into the profile, and ask next gap.
     */
    public function completeProfileGaps(Request $request): JsonResponse
    {
        if (function_exists('set_time_limit')) {
            @set_time_limit(90);
        }

        $actor = $request->user();
        if (!($actor instanceof User)) {
            return $this->error('Only student accounts can complete student profile gaps.', 403);
        }

        $data = $request->validate([
            'message' => ['required', 'string', 'max:2000'],
            'profile_draft' => ['nullable', 'array'],
            'missing_fields' => ['nullable', 'array'],
            'language' => ['nullable', 'string', 'in:ar,en'],
            'auto_apply' => ['nullable', 'boolean'],
        ]);

        $actor->loadMissing('skills');
        $draft = array_merge([
            'name' => $actor->name,
            'headline' => $actor->headline,
            'major' => $actor->major,
            'city' => $actor->city,
            'location' => $actor->location,
            'about' => $actor->about,
            'skills' => $actor->skills->pluck('name')->values()->all(),
            'interests' => $actor->interests ?? [],
        ], $data['profile_draft'] ?? []);

        $res = $this->ai->completeProfileGaps([
            'message' => trim($data['message']),
            'profile_draft' => $draft,
            'missing_fields' => $data['missing_fields'] ?? [],
            'language' => $data['language'] ?? 'ar',
        ]);

        $autoApply = $request->boolean('auto_apply', true);
        if ($autoApply && !empty($res['updated_fields']) && is_array($res['updated_fields'])) {
            $this->applyExtractedProfileData($actor, $res['updated_fields'], false);
        }

        return $this->success([
            ...$res,
            'user' => new UserResource($actor->fresh()->loadProfile()),
        ], 'Profile gap response processed');
    }

    /**
     * GET /api/v1/ai/match-feed?language=ar
     * Analyze authenticated student's profile & CV and compute domain/skill/semantic matches
     * for platform events and organization posts.
     */
    public function matchFeed(Request $request): JsonResponse
    {
        $actor = $request->user();
        if (!($actor instanceof User)) {
            return $this->error('Only student accounts have personalized field matching.', 403);
        }

        $language = $request->query('language', 'ar') === 'en' ? 'en' : 'ar';

        $postModels = Post::query()
            ->whereHas('organization', fn ($q) => $q->where('status', Organization::STATUS_APPROVED))
            ->with(['organization', 'event.competition'])
            ->latest()
            ->latest('id')
            ->limit(60)
            ->get();

        $savedPostIds = SavedPost::query()
            ->where('user_id', $actor->id)
            ->whereIn('post_id', $postModels->pluck('id'))
            ->pluck('post_id')
            ->flip();

        foreach ($postModels as $p) {
            $p->is_saved = $savedPostIds->has($p->id);
        }

        $actor->loadMissing('skills');
        $eventsStamp = Event::where('status', Event::STATUS_PUBLISHED)->max('updated_at');
        $postsStamp = $postModels->max('updated_at');
        $cacheKey = 'ai_match_feed:' . sha1(json_encode([
            $actor->id,
            $language,
            (string) $actor->updated_at,
            (string) $actor->cv_path,
            $actor->skills->pluck('name')->values()->all(),
            (string) $eventsStamp,
            Event::where('status', Event::STATUS_PUBLISHED)->count(),
            (string) $postsStamp,
            $postModels->count(),
        ]));

        $matched = Cache::remember($cacheKey, 300, function () use ($actor, $postModels, $language) {
            $studentContext = $this->ai->buildStudentContext($actor);
            $platformEvents = $this->ai->buildPlatformEventsContext(60);
            $postsPayload = $postModels->map(fn (Post $p) => [
                'id' => $p->id,
                'title' => $p->title,
                'type' => $p->type,
                'body' => Str::limit((string) $p->body, 700),
                'details' => Str::limit((string) ($p->details ?? ''), 400),
                'organization' => $p->organization?->name,
                'event_title' => $p->event?->title,
            ])->all();

            try {
                return $this->ai->matchFeed([
                    'student_context' => $studentContext,
                    'platform_events' => $platformEvents,
                    'posts' => $postsPayload,
                    'language' => $language,
                ]);
            } catch (Throwable) {
                return $this->fallbackMatchFeed($studentContext, $platformEvents, $postsPayload, $language);
            }
        });

        $postMetaById = collect($matched['posts'] ?? [])->keyBy('id');
        $enrichedPosts = $postModels->map(function (Post $post) use ($postMetaById, $request) {
            $base = (new PostResource($post))->resolve($request);
            $meta = $postMetaById->get($post->id) ?? [
                'match_score' => 50,
                'same_field' => false,
                'matched_skills' => [],
                'inferred_majors' => [],
                'inferred_field_label' => null,
                'match_reason' => null,
            ];
            return [
                ...$base,
                'match_score' => (int) ($meta['match_score'] ?? 50),
                'same_field' => (bool) ($meta['same_field'] ?? false),
                'matched_skills' => $meta['matched_skills'] ?? [],
                'inferred_majors' => $meta['inferred_majors'] ?? [],
                'inferred_field_label' => $meta['inferred_field_label'] ?? null,
                'match_reason' => $meta['match_reason'] ?? null,
            ];
        })->sortByDesc(fn ($item) => [($item['same_field'] ? 1 : 0), $item['match_score']])->values()->all();

        return $this->success([
            'profile_analysis' => $matched['profile_analysis'] ?? null,
            'events' => $matched['events'] ?? [],
            'posts' => $enrichedPosts,
            'semantic_enabled' => (bool) ($matched['semantic_enabled'] ?? false),
        ], 'Feed matched to student profile and CV');
    }

    private function fallbackMatchFeed(array $student, array $events, array $posts, string $lang): array
    {
        $cues = [
            'data_ai' => ['ai', 'machine learning', 'data science', 'deep learning', 'nlp', 'rag', 'ذكاء اصطناعي', 'بيانات'],
            'it' => ['hackathon', 'software', 'web', 'react', 'laravel', 'php', 'python', 'javascript', 'cyber', 'programming', 'برمجة', 'هاكاثون', 'تقني', 'تطوير'],
            'engineering' => ['robotics', 'iot', 'embedded', 'mechanical', 'electrical', 'engineering', 'هندسة', 'روبوتات'],
            'design' => ['ui/ux', 'figma', 'design', 'graphic', 'تصميم', 'تجربة المستخدم'],
            'business' => ['startup', 'business', 'marketing', 'finance', 'pitch', 'ريادة', 'تسويق', 'اعمال'],
        ];

        $infer = function (string $text) use ($cues): array {
            $low = mb_strtolower($text);
            $hits = [];
            foreach ($cues as $major => $terms) {
                $count = 0;
                foreach ($terms as $t) {
                    if (str_contains($low, $t)) {
                        $count++;
                    }
                }
                if ($count > 0) {
                    $hits[$major] = $count;
                }
            }
            arsort($hits);
            return array_slice(array_keys($hits), 0, 2);
        };

        $studentMajor = ($student['major'] ?? null) && $student['major'] !== 'other' ? $student['major'] : null;
        $skills = collect($student['skills'] ?? [])->filter()->values()->all();
        $studentText = implode(' ', [$student['headline'] ?? '', $student['about'] ?? '', implode(' ', $skills)]);
        $studentMajors = array_values(array_unique(array_filter([$studentMajor, ...$infer($studentText)])));

        $scoreOne = function (string $text) use ($studentMajors, $skills, $infer, $lang): array {
            $itemMajors = $infer($text);
            $same = !empty($studentMajors) && !empty(array_intersect($studentMajors, $itemMajors));
            $low = mb_strtolower($text);
            $matchedSkills = array_values(array_filter($skills, fn ($s) => str_contains($low, mb_strtolower((string) $s))));
            $score = $same ? min(96, 72 + count($matchedSkills) * 8) : min(68, 28 + count($matchedSkills) * 10);
            $reason = $same
                ? ($lang === 'ar' ? 'يتطابق مع تخصصك ومهاراتك في الملف الشخصي' : 'Aligned with your major and profile skills')
                : ($lang === 'ar' ? 'محتوى خارج تخصصك الرئيسي' : 'Outside your primary major');
            return [
                'match_score' => $score,
                'same_field' => $same,
                'matched_skills' => array_slice($matchedSkills, 0, 4),
                'inferred_majors' => $itemMajors,
                'inferred_field_label' => null,
                'match_reason' => $reason,
            ];
        };

        return [
            'profile_analysis' => [
                'primary_major' => $studentMajor ?? ($studentMajors[0] ?? null),
                'majors' => $studentMajors,
                'skills_count' => count($skills),
                'top_skills' => array_slice($skills, 0, 10),
                'cv_analyzed' => false,
                'has_signal' => !empty($studentMajors) || !empty($skills),
            ],
            'events' => collect($events)->map(fn ($e) => [
                'id' => $e['id'] ?? null,
                'slug' => $e['slug'] ?? null,
                ...$scoreOne(implode(' ', [$e['title'] ?? '', $e['description'] ?? '', $e['requirements'] ?? ''])),
            ])->all(),
            'posts' => collect($posts)->map(fn ($p) => [
                'id' => $p['id'] ?? null,
                ...$scoreOne(implode(' ', [$p['title'] ?? '', $p['body'] ?? '', $p['details'] ?? '', $p['event_title'] ?? ''])),
            ])->all(),
            'semantic_enabled' => false,
        ];
    }

    private function applyExtractedProfileData(User $user, array $fields, bool $onlyFillEmpty = true): void
    {
        DB::transaction(function () use ($user, $fields, $onlyFillEmpty) {
            $updates = [];

            if (!empty($fields['headline']) && (!$onlyFillEmpty || empty($user->headline))) {
                $updates['headline'] = Str::limit(trim((string) $fields['headline']), 150, '');
            }
            if (!empty($fields['location']) && (!$onlyFillEmpty || empty($user->location))) {
                $updates['location'] = Str::limit(trim((string) $fields['location']), 150, '');
            }
            if (!empty($fields['about']) && (!$onlyFillEmpty || empty($user->about))) {
                $updates['about'] = Str::limit(trim((string) $fields['about']), 600, '');
            }
            if (!empty($fields['major']) && array_key_exists((string) $fields['major'], ProfileOptions::MAJORS)) {
                if (!$onlyFillEmpty || empty($user->major)) {
                    $updates['major'] = (string) $fields['major'];
                }
            }
            if (!empty($fields['city']) && array_key_exists((string) $fields['city'], ProfileOptions::CITIES)) {
                if (!$onlyFillEmpty || empty($user->city)) {
                    $updates['city'] = (string) $fields['city'];
                }
            }
            if (!empty($fields['phone']) && (!$onlyFillEmpty || empty($user->phone))) {
                $normalizedPhone = User::normalizePhone((string) $fields['phone']) ?? trim((string) $fields['phone']);
                if (preg_match('/^\+?[0-9]{8,15}$/', $normalizedPhone)) {
                    $taken = User::where('phone', $normalizedPhone)->where('id', '!=', $user->id)->exists();
                    if (!$taken) {
                        $updates['phone'] = $normalizedPhone;
                    }
                }
            }
            if (!empty($fields['interests']) && is_array($fields['interests'])) {
                $mergedInterests = collect($onlyFillEmpty ? ($user->interests ?? []) : [])
                    ->merge($fields['interests'])
                    ->map(fn ($v) => Str::limit(trim((string) $v), 60, ''))
                    ->filter()
                    ->unique(fn ($v) => mb_strtolower($v))
                    ->take(20)
                    ->values()
                    ->all();
                if (!empty($mergedInterests)) {
                    $updates['interests'] = $mergedInterests;
                }
            }
            if (!empty($fields['experience']) && is_array($fields['experience']) && (!$onlyFillEmpty || empty($user->experience))) {
                $exps = collect($fields['experience'])
                    ->filter(fn ($e) => is_array($e) && trim((string) ($e['title'] ?? '')) !== '')
                    ->take(10)
                    ->map(fn ($e) => [
                        'title' => Str::limit(trim((string) $e['title']), 150, ''),
                        'organization' => Str::limit(trim((string) ($e['org'] ?? $e['organization'] ?? '')), 150, '') ?: null,
                        'period' => Str::limit(trim((string) ($e['period'] ?? '')), 100, '') ?: null,
                        'description' => Str::limit(trim((string) ($e['desc'] ?? $e['description'] ?? '')), 500, '') ?: null,
                    ])
                    ->values()
                    ->all();
                if (!empty($exps)) {
                    $updates['experience'] = $exps;
                }
            }

            if (!empty($updates)) {
                $user->forceFill($updates)->save();
            }

            if (!empty($fields['skills']) && is_array($fields['skills'])) {
                $skillIds = collect($fields['skills'])
                    ->map(fn ($s) => Str::limit(trim((string) $s), 100, ''))
                    ->filter()
                    ->take(30)
                    ->map(fn (string $name) => Skill::findOrCreateByName($name)->id)
                    ->unique()
                    ->values()
                    ->all();
                if (!empty($skillIds)) {
                    if ($onlyFillEmpty) {
                        $user->skills()->syncWithoutDetaching($skillIds);
                    } else {
                        $user->skills()->sync($skillIds);
                    }
                }
            }

            if (!empty($fields['courses']) && is_array($fields['courses'])) {
                $existingCourses = $user->courses()->pluck('title')->map(fn ($t) => mb_strtolower((string) $t))->all();
                foreach (array_slice($fields['courses'], 0, 8) as $c) {
                    $title = Str::limit(trim((string) ($c['title'] ?? '')), 160, '');
                    if ($title === '' || in_array(mb_strtolower($title), $existingCourses, true)) {
                        continue;
                    }
                    $existingCourses[] = mb_strtolower($title);
                    Course::create([
                        'user_id' => $user->id,
                        'title' => $title,
                        'provider' => Str::limit(trim((string) ($c['provider'] ?? '')), 120, '') ?: 'CV Extracted',
                    ]);
                }
            }

            if (!empty($fields['projects']) && is_array($fields['projects'])) {
                $existingProjects = $user->challengeSubmissions()->pluck('title')->map(fn ($t) => mb_strtolower((string) $t))->all();
                foreach (array_slice($fields['projects'], 0, 8) as $p) {
                    $title = Str::limit(trim((string) ($p['title'] ?? '')), 150, '');
                    if ($title === '' || in_array(mb_strtolower($title), $existingProjects, true)) {
                        continue;
                    }
                    $existingProjects[] = mb_strtolower($title);
                    $desc = collect([$p['context'] ?? '', $p['desc'] ?? ''])->filter()->implode(' — ');
                    ChallengeSubmission::create([
                        'user_id' => $user->id,
                        'title' => $title,
                        'description' => $desc ? Str::limit($desc, 1000, '') : null,
                    ]);
                }
            }
        });
    }

    private function storeChatImageFile(string $base64, string $mime): ?string
    {
        $binary = base64_decode($base64, true);
        if ($binary === false || $binary === '') {
            return null;
        }
        $extMap = [
            'image/png' => 'png',
            'image/jpeg' => 'jpg',
            'image/webp' => 'webp',
            'image/gif' => 'gif',
        ];
        $ext = $extMap[$mime] ?? 'png';
        $relativePath = 'ai-chat/' . Str::uuid()->toString() . '.' . $ext;
        Storage::disk('local')->put($relativePath, $binary);

        return 'storage:' . $relativePath;
    }

    private function resolveChatImageUrl(?string $imageData): ?string
    {
        if (!$imageData) {
            return null;
        }
        if (str_starts_with($imageData, 'storage:ai-chat/')) {
            $filename = basename(substr($imageData, strlen('storage:')));
            $req = request();
            $origin = $req ? $req->getSchemeAndHttpHost() : rtrim((string) config('app.url'), '/');

            return $origin . '/api/v1/ai/chat-images/' . $filename;
        }

        return $imageData;
    }

    private function formatConversation(AiConversation $c): array
    {
        $lastActivity = $c->last_message_at ?? $c->updated_at ?? $c->created_at ?? now();
        $expiresAtMs = $lastActivity->copy()->addDays(AiConversation::RETENTION_DAYS)->getTimestampMs();

        return [
            'id' => $c->id,
            'title' => $c->title,
            'pinned' => (bool) $c->pinned,
            'short_term_summary' => $c->short_term_summary,
            'updatedAt' => $lastActivity->getTimestampMs(),
            'expiresAt' => $expiresAtMs,
            'retentionDays' => AiConversation::RETENTION_DAYS,
            'messages' => $c->messages->map(fn (AiMessage $m) => [
                'id' => $m->id,
                'role' => $m->role,
                'text' => ['ar' => $m->content, 'en' => $m->content],
                'replyTo' => $m->reply_to,
                'imageUrl' => $this->resolveChatImageUrl($m->image_data),
                'provider_id' => $m->provider_id,
                'model' => $m->model,
                'mode' => $m->mode,
                'sources' => $m->sources ?? [],
            ])->values()->all(),
        ];
    }
}
