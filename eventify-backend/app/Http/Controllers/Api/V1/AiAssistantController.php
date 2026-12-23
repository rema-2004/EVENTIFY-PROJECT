<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AiConversation;
use App\Models\AiMemory;
use App\Models\AiMessage;
use App\Models\AuditLog;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Organization;
use App\Models\Post;
use App\Models\Skill;
use App\Models\Team;
use App\Models\TeamInvitation;
use App\Models\TeamMember;
use App\Models\User;
use App\Notifications\PlatformNotification;
use App\Services\AiServiceClient;
use App\Traits\ApiResponse;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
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
        $conversation->delete();
        return $this->success(null, 'Conversation deleted');
    }

    public function clearConversations(Request $request): JsonResponse
    {
        $actor = $request->user();
        AiConversation::query()->where($this->actorColumn($actor), $actor->id)->delete();
        return $this->success(null, 'All conversations cleared');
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
            'image_b64' => ['nullable', 'string', 'max:5000000'],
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
                ->limit(10)
                ->get()
                ->reverse()
                ->values()
                ->map(fn (AiMessage $m) => [
                    'role' => $m->role === 'ai' ? 'assistant' : 'user',
                    'content' => $m->content,
                ])
                ->all();

            $imageDataUri = null;
            if (!empty($data['image_b64']) && strlen($data['image_b64']) <= 2000000) {
                $mime = $data['image_mime'] ?? 'image/png';
                $imageDataUri = "data:{$mime};base64,{$data['image_b64']}";
            }

            $userMessage = AiMessage::create([
                'conversation_id' => $conversation->id,
                'role' => 'user',
                'content' => $messageText,
                'reply_to' => $data['reply_to'] ?? null,
                'image_data' => $imageDataUri,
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
            if ($statusLines !== '') {
                $finalReply = trim($finalReply) . "\n\n" . $statusLines;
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
            $exists = AiMemory::query()
                ->where($col, $actor->id)
                ->where('content', $factText)
                ->exists();
            if (!$exists) {
                AiMemory::create([
                    $col => $actor->id,
                    'category' => $fact['category'] ?? 'general',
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

    /**
     * Execute validated platform actions requested by Rafeeq tools using existing domain logic.
     */
    private function executeAgentActions(User $user, array $actions, string $language): array
    {
        $ar = $language === 'ar';
        $results = [];

        foreach (array_slice($actions, 0, 5) as $act) {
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
                            : "⚠️ " . ($body['message'] ?? 'Registration could not be completed.'),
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
                } elseif ($type === 'update_profile') {
                    $allowed = array_intersect_key($act, array_flip(['major', 'headline', 'about', 'city']));
                    $clean = array_filter(array_map(fn ($v) => trim((string) $v), $allowed), fn ($v) => $v !== '');
                    if (!empty($clean)) {
                        $user->update($clean);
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
                'imageUrl' => $m->image_data,
                'provider_id' => $m->provider_id,
                'model' => $m->model,
                'mode' => $m->mode,
                'sources' => $m->sources ?? [],
            ])->values()->all(),
        ];
    }
}
