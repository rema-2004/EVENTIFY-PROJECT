<?php

namespace App\Services;

use App\Models\AdminReport;
use App\Models\AiMemory;
use App\Models\AiProviderConfig;
use App\Models\AuditLog;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\EventShare;
use App\Models\EventView;
use App\Models\Organization;
use App\Models\Post;
use App\Models\Report;
use App\Models\SavedPost;
use App\Models\Team;
use App\Models\TeamInvitation;
use App\Models\TeamMember;
use App\Models\User;
use App\Support\ProfileOptions;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class AiServiceClient
{
    private function baseUrl(): string
    {
        return rtrim((string) config('services.ai.url', 'http://127.0.0.1:8001'), '/');
    }

    private function http(int $timeout = 60): PendingRequest
    {
        $req = Http::baseUrl($this->baseUrl())->timeout($timeout)->acceptJson();
        $secret = (string) config('services.ai.secret', '');
        if ($secret !== '') {
            $req = $req->withHeaders(['X-AI-Secret' => $secret]);
        }
        return $req;
    }

    public function activeProviderOverride(?string $providerId = null): ?array
    {
        $query = AiProviderConfig::query()->where('enabled', true);
        if ($providerId) {
            $match = (clone $query)->where('provider_id', $providerId)->first();
            if ($match) {
                return $this->toOverride($match);
            }
        }

        $default = (clone $query)->where('is_default', true)->first();
        if ($default) {
            return $this->toOverride($default);
        }

        $first = $query->first();
        return $first ? $this->toOverride($first) : null;
    }

    private function toOverride(AiProviderConfig $config): array
    {
        return [
            'id' => $config->provider_id,
            'name' => $config->name,
            'on' => (bool) $config->enabled,
            'key' => $config->api_key,
            'url' => $config->base_url ?: 'http://localhost:11434',
            'model' => $config->selected_model,
            'local' => (bool) $config->is_local,
        ];
    }

    public function buildStudentContext(User $user): array
    {
        $user->loadMissing([
            'skills',
            'registrations.event:id,slug,title,type',
            'savedOpportunities.event:id,slug,title,type',
            'courses:id,user_id,title,provider,completed_at',
            'challengeSubmissions:id,user_id,title,link,description',
            'teamMemberships.team:id,event_id,name,status',
            'teamMemberships.team.event:id,slug,title',
        ]);

        $cvB64 = null;
        if ($user->cv_path && Storage::disk('local')->exists($user->cv_path)) {
            $raw = Storage::disk('local')->get($user->cv_path);
            if ($raw !== null && strlen($raw) <= 2 * 1024 * 1024) {
                $cvB64 = base64_encode($raw);
            }
        }

        $notifications = $user->notifications()
            ->latest()
            ->limit(20)
            ->get()
            ->map(fn ($n) => [
                'id' => $n->id,
                'type' => class_basename($n->type),
                'kind' => $n->data['kind'] ?? null,
                'message' => $n->data['message'] ?? '',
                'read' => !is_null($n->read_at),
                'data' => $n->data,
                'created_at' => optional($n->created_at)->toDateString(),
            ])
            ->all();

        $ledTeams = Team::query()
            ->where('created_by', $user->id)
            ->with([
                'event:id,slug,title',
                'approvedMembers.user:id,name',
                'pendingRequests.user:id,name,major',
                'pendingInvitations.invitee:id,name,email',
            ])
            ->latest('id')
            ->limit(15)
            ->get()
            ->map(fn (Team $t) => [
                'id' => $t->id,
                'name' => $t->name,
                'event_title' => $t->event?->title,
                'event_slug' => $t->event?->slug,
                'status' => $t->status,
                'submission_status' => $t->submission_status,
                'is_recruiting' => (bool) $t->is_recruiting,
                'vacancy_role' => $t->vacancy_role,
                'vacancy_skills' => $t->vacancy_skills ?? [],
                'max_members' => $t->max_members,
                'members' => $t->approvedMembers->map(fn (TeamMember $m) => $m->user?->name)->filter()->values()->all(),
                'join_requests' => $t->pendingRequests->map(fn (TeamMember $m) => [
                    'member_id' => $m->id,
                    'user_id' => $m->user_id,
                    'user_name' => $m->user?->name,
                    'major' => $m->user?->major,
                ])->values()->all(),
                'pending_invitations' => $t->pendingInvitations->map(fn (TeamInvitation $i) => [
                    'id' => $i->id,
                    'invitee_name' => $i->invitee?->name,
                    'invitee_email' => $i->invitee?->email,
                ])->values()->all(),
            ])
            ->values()
            ->all();

        $savedPosts = SavedPost::query()
            ->where('user_id', $user->id)
            ->whereHas('post')
            ->with(['post.organization:id,name', 'post.event:id,slug,title'])
            ->latest('id')
            ->limit(20)
            ->get()
            ->map(fn (SavedPost $sp) => [
                'post_id' => $sp->post_id,
                'title' => $sp->post?->title,
                'organization' => $sp->post?->organization?->name,
                'event_title' => $sp->post?->event?->title,
                'event_slug' => $sp->post?->event?->slug,
                'body' => Str::limit((string) ($sp->post?->body ?? ''), 200),
            ])
            ->filter(fn ($p) => filled($p['title']))
            ->values()
            ->all();

        $incomingInvitations = TeamInvitation::query()
            ->where('invited_user_id', $user->id)
            ->with(['team.event:id,slug,title', 'inviter:id,name'])
            ->latest('id')
            ->limit(15)
            ->get()
            ->map(fn (TeamInvitation $inv) => [
                'id' => $inv->id,
                'status' => $inv->status,
                'team_id' => $inv->team_id,
                'team_name' => $inv->team?->name,
                'event_title' => $inv->team?->event?->title,
                'event_slug' => $inv->team?->event?->slug,
                'inviter_name' => $inv->inviter?->name,
                'created_at' => optional($inv->created_at)->toDateString(),
            ])
            ->values()
            ->all();

        $outgoingInvitations = TeamInvitation::query()
            ->where('invited_by', $user->id)
            ->with(['team.event:id,slug,title', 'invitee:id,name'])
            ->latest('id')
            ->limit(15)
            ->get()
            ->map(fn (TeamInvitation $inv) => [
                'id' => $inv->id,
                'status' => $inv->status,
                'team_name' => $inv->team?->name,
                'event_title' => $inv->team?->event?->title,
                'invitee_name' => $inv->invitee?->name,
                'created_at' => optional($inv->created_at)->toDateString(),
            ])
            ->values()
            ->all();

        $adminOverview = null;
        if ($user->isAdmin()) {
            $pendingOrgs = Organization::query()
                ->where('status', Organization::STATUS_PENDING)
                ->latest('id')
                ->limit(10)
                ->get(['id', 'name', 'type', 'city', 'verification_submitted_at'])
                ->map(fn (Organization $o) => [
                    'name' => $o->name,
                    'type' => $o->type,
                    'city' => $o->city,
                    'docs_count' => $o->documents()->count(),
                ])
                ->all();

            $recentAudit = AuditLog::query()
                ->latest('id')
                ->limit(10)
                ->get(['action', 'type', 'location', 'actor_name', 'status', 'created_at'])
                ->map(fn (AuditLog $a) => [
                    'action' => $a->action,
                    'type' => $a->type,
                    'location' => $a->location,
                    'actor' => $a->actor_name,
                    'status' => $a->status,
                    'at' => optional($a->created_at)->toDateTimeString(),
                ])
                ->all();

            $recentReports = AdminReport::query()
                ->latest('id')
                ->limit(6)
                ->get(['name', 'type', 'format', 'created_by_name', 'created_at'])
                ->map(fn (AdminReport $r) => [
                    'name' => $r->name,
                    'type' => $r->type,
                    'format' => $r->format,
                    'by' => $r->created_by_name,
                    'at' => optional($r->created_at)->toDateString(),
                ])
                ->all();

            $adminOverview = [
                'counts' => [
                    'users_active' => User::where('status', User::STATUS_ACTIVE)->count(),
                    'organizations_approved' => Organization::where('status', Organization::STATUS_APPROVED)->count(),
                    'organizations_pending' => Organization::where('status', Organization::STATUS_PENDING)->count(),
                    'events_published' => Event::where('status', Event::STATUS_PUBLISHED)->count(),
                    'events_pending_review' => Event::where('status', Event::STATUS_PENDING_REVIEW)->count(),
                    'event_views_total' => EventView::count(),
                    'event_shares_total' => EventShare::count(),
                ],
                'pending_organizations' => $pendingOrgs,
                'recent_audit_logs' => $recentAudit,
                'recent_admin_reports' => $recentReports,
            ];
        }

        return [
            'id' => $user->id,
            'role' => $user->role,
            'name' => $user->name,
            'email' => $user->email,
            'phone' => $user->phone,
            'major' => $user->major,
            'major_label' => ProfileOptions::majorLabel($user->major),
            'headline' => $user->headline,
            'location' => $user->location,
            'city' => $user->city,
            'city_label' => ProfileOptions::cityLabel($user->city),
            'about' => $user->about,
            'open_to_opportunities' => (bool) ($user->open_to_opportunities ?? true),
            'profile_completion' => $user->role === User::ROLE_USER ? $user->profileCompletion() : null,
            'interests' => $user->interests ?? [],
            'experience' => $user->experience ?? [],
            'has_cv' => filled($user->cv_path),
            'cv_name' => $user->cv_original_name,
            'cv_file_b64' => $cvB64,
            'skills' => $user->skills->pluck('name')->values()->all(),
            'registrations' => $user->registrations->take(25)->map(fn ($r) => [
                'id' => $r->id,
                'status' => $r->status,
                'event_title' => $r->event?->title,
                'event_slug' => $r->event?->slug,
                'event_type' => $r->event?->type,
                'registered_at' => optional($r->registered_at)->toDateString(),
            ])->filter(fn ($r) => filled($r['event_title']))->values()->all(),
            'saved_opportunities' => $user->savedOpportunities->take(25)->map(fn ($s) => [
                'title' => $s->event?->title,
                'slug' => $s->event?->slug,
                'type' => $s->event?->type,
            ])->filter(fn ($s) => filled($s['title']))->values()->all(),
            'saved_posts' => $savedPosts,
            'team_invitations' => [
                'incoming' => $incomingInvitations,
                'outgoing' => $outgoingInvitations,
            ],
            'courses' => $user->courses->take(25)->map(fn ($c) => [
                'id' => $c->id,
                'title' => $c->title,
                'provider' => $c->provider,
                'completed_at' => optional($c->completed_at)->toDateString(),
            ])->values()->all(),
            'submissions' => $user->challengeSubmissions->take(20)->map(fn ($c) => [
                'id' => $c->id,
                'title' => $c->title,
                'link' => $c->link,
                'description' => Str::limit((string) $c->description, 400),
            ])->values()->all(),
            'teams' => $user->teamMemberships->take(15)->map(fn ($m) => [
                'team_id' => $m->team_id,
                'team_name' => $m->team?->name,
                'role' => $m->role,
                'status' => $m->status,
                'event_title' => $m->team?->event?->title,
                'event_slug' => $m->team?->event?->slug,
            ])->filter(fn ($t) => filled($t['team_name']))->values()->all(),
            'led_teams' => $ledTeams,
            'unread_notifications_count' => $user->unreadNotifications()->count(),
            'notifications' => $notifications,
            'admin_overview' => $adminOverview,
        ];
    }

    public function buildPlatformEventsContext(int $limit = 150): array
    {
        return Event::query()
            ->where('status', Event::STATUS_PUBLISHED)
            ->with(['organization:id,name,slug', 'competition:id,team_size,prize,participation_type'])
            ->withCount([
                'registrations as active_registrations_count' => fn ($q) => $q->whereIn('status', [
                    EventRegistration::STATUS_PENDING,
                    EventRegistration::STATUS_CONFIRMED,
                ]),
            ])
            ->orderByDesc('start_date')
            ->limit($limit)
            ->get(['id', 'organization_id', 'slug', 'title', 'type', 'location', 'description', 'requirements', 'start_date', 'end_date', 'registration_start_date', 'registration_deadline', 'capacity'])
            ->map(fn (Event $e) => [
                'id' => $e->id,
                'slug' => $e->slug,
                'title' => $e->title,
                'type' => $e->type,
                'location' => $e->location,
                'organization' => $e->organization?->name,
                'organization_slug' => $e->organization?->slug,
                'description' => Str::limit((string) $e->description, 800),
                'requirements' => Str::limit((string) $e->requirements, 500),
                'start_date' => optional($e->start_date)->toDateString(),
                'end_date' => optional($e->end_date)->toDateString(),
                'registration_start_date' => optional($e->registration_start_date)->toDateString(),
                'registration_deadline' => optional($e->registration_deadline)->toDateString(),
                'registration_status' => $e->registrationStatus(),
                'is_registration_open' => $e->isRegistrationOpen(),
                'display_status' => $e->displayStatus(),
                'is_full' => $e->isFull(),
                'capacity' => $e->capacity,
                'active_registrations_count' => $e->active_registrations_count,
                'prize' => $e->competition?->prize,
                'team_size' => $e->competition?->team_size,
                'participation_type' => $e->competition?->participation_type,
            ])
            ->all();
    }

    public function buildSiteContext(): array
    {
        $teams = Team::query()
            ->where('status', Team::STATUS_OPEN)
            ->with([
                'event:id,slug,title',
                'skills:id,name',
                'leader:id,name',
                'approvedMembers.user:id,name',
            ])
            ->withCount('approvedMembers')
            ->orderByDesc('is_recruiting')
            ->orderByDesc('id')
            ->limit(50)
            ->get()
            ->map(fn (Team $t) => [
                'id' => $t->id,
                'name' => $t->name,
                'leader_name' => $t->leader?->name,
                'members' => $t->approvedMembers->map(fn (TeamMember $m) => $m->user?->name)->filter()->values()->all(),
                'description' => Str::limit((string) $t->description, 250),
                'is_recruiting' => (bool) $t->is_recruiting,
                'submission_status' => $t->submission_status,
                'vacancy_role' => $t->vacancy_role,
                'vacancy_skills' => $t->vacancy_skills ?? [],
                'skills' => $t->skills->pluck('name')->values()->all(),
                'members_count' => $t->approved_members_count,
                'max_members' => $t->max_members,
                'event_title' => $t->event?->title,
                'event_slug' => $t->event?->slug,
            ])
            ->all();

        $organizations = Organization::query()
            ->where('status', Organization::STATUS_APPROVED)
            ->orderByDesc('id')
            ->limit(50)
            ->get(['id', 'name', 'slug', 'type', 'city', 'country', 'description', 'website'])
            ->map(fn (Organization $o) => [
                'name' => $o->name,
                'slug' => $o->slug,
                'type' => $o->type,
                'city' => $o->city,
                'country' => $o->country,
                'website' => $o->website,
                'description' => Str::limit((string) $o->description, 250),
            ])
            ->all();

        $posts = Post::query()
            ->whereHas('organization', fn ($q) => $q->where('status', Organization::STATUS_APPROVED))
            ->with(['organization:id,name,slug', 'event:id,slug,title'])
            ->latest()
            ->limit(30)
            ->get(['id', 'organization_id', 'event_id', 'type', 'title', 'body', 'created_at'])
            ->map(fn (Post $p) => [
                'id' => $p->id,
                'title' => $p->title,
                'type' => $p->type,
                'body' => Str::limit((string) $p->body, 400),
                'organization' => $p->organization?->name,
                'event_title' => $p->event?->title,
                'event_slug' => $p->event?->slug,
                'created_at' => optional($p->created_at)->toDateString(),
            ])
            ->all();

        return [
            'teams' => $teams,
            'organizations' => $organizations,
            'posts' => $posts,
        ];
    }

    public function buildLongTermMemories(User $user, int $limit = 30): array
    {
        return AiMemory::query()
            ->where('user_id', $user->id)
            ->orderByDesc('pinned')
            ->orderByDesc('id')
            ->limit($limit)
            ->get(['id', 'category', 'label', 'content', 'pinned'])
            ->toArray();
    }

    public function buildOrganizationMemories(Organization $org, int $limit = 30): array
    {
        return AiMemory::query()
            ->where('organization_id', $org->id)
            ->orderByDesc('pinned')
            ->orderByDesc('id')
            ->limit($limit)
            ->get(['id', 'category', 'label', 'content', 'pinned'])
            ->toArray();
    }

    public function buildOrganizationContext(Organization $org): array
    {
        $events = Event::query()
            ->where('organization_id', $org->id)
            ->withCount([
                'registrations',
                'registrations as pending_count' => fn ($q) => $q->where('status', EventRegistration::STATUS_PENDING),
                'registrations as confirmed_count' => fn ($q) => $q->where('status', EventRegistration::STATUS_CONFIRMED),
            ])
            ->latest('id')
            ->limit(25)
            ->get()
            ->map(function (Event $e) {
                return [
                    'slug' => $e->slug,
                    'title' => $e->title,
                    'type' => $e->type,
                    'status' => $e->status,
                    'registrations_count' => $e->registrations_count,
                    'pending_count' => $e->pending_count,
                    'confirmed_count' => $e->confirmed_count,
                    'views_count' => EventView::where('event_id', $e->id)->count(),
                    'shares_count' => EventShare::where('event_id', $e->id)->count(),
                ];
            })
            ->all();

        $reports = Report::query()
            ->where('organization_id', $org->id)
            ->latest('id')
            ->limit(8)
            ->get(['id', 'name', 'type', 'format', 'created_at'])
            ->map(fn (Report $r) => [
                'name' => $r->name,
                'type' => $r->type,
                'format' => $r->format,
                'at' => optional($r->created_at)->toDateString(),
            ])
            ->all();

        $eventIds = Event::where('organization_id', $org->id)->pluck('id');

        return [
            'id' => $org->id,
            'role' => 'organization',
            'name' => $org->name,
            'major' => $org->type,
            'headline' => $org->type,
            'city' => $org->city,
            'about' => Str::limit((string) $org->description, 400),
            'skills' => [],
            'registrations' => [],
            'saved_opportunities' => [],
            'saved_posts' => [],
            'org_overview' => [
                'organization' => [
                    'name' => $org->name,
                    'slug' => $org->slug,
                    'type' => $org->type,
                    'status' => $org->status,
                    'city' => $org->city,
                    'verified_at' => optional($org->verified_at)->toDateString(),
                ],
                'counts' => [
                    'events_total' => $eventIds->count(),
                    'events_published' => Event::where('organization_id', $org->id)->where('status', Event::STATUS_PUBLISHED)->count(),
                    'events_pending' => Event::where('organization_id', $org->id)->where('status', Event::STATUS_PENDING_REVIEW)->count(),
                    'registrations_total' => EventRegistration::whereIn('event_id', $eventIds)->count(),
                    'pending_registrations' => EventRegistration::whereIn('event_id', $eventIds)->where('status', EventRegistration::STATUS_PENDING)->count(),
                    'posts_total' => Post::where('organization_id', $org->id)->count(),
                    'views_total' => EventView::whereIn('event_id', $eventIds)->count(),
                    'shares_total' => EventShare::whereIn('event_id', $eventIds)->count(),
                ],
                'events' => $events,
                'reports' => $reports,
            ],
        ];
    }

    public function chat(array $payload, string $endpoint = '/api/agent/chat'): array
    {
        $res = $this->http(90)->post($endpoint, $payload);
        $res->throw();
        return $res->json();
    }

    /**
     * Stream SSE events from Python ai-service line-by-line without buffering the full reply.
     */
    public function streamChat(array $payload, callable $onEvent): void
    {
        $res = $this->http(95)
            ->withOptions(['stream' => true])
            ->post('/api/agent/chat/stream', $payload);
        $res->throw();

        $body = $res->toPsrResponse()->getBody();
        $buffer = '';
        while (!$body->eof()) {
            $chunk = $body->read(1024);
            if ($chunk === '') {
                continue;
            }
            $buffer .= $chunk;
            while (($pos = strpos($buffer, "\n\n")) !== false) {
                $frame = substr($buffer, 0, $pos);
                $buffer = substr($buffer, $pos + 2);
                foreach (explode("\n", $frame) as $line) {
                    if (str_starts_with($line, 'data: ')) {
                        $decoded = json_decode(substr($line, 6), true);
                        if (is_array($decoded)) {
                            $onEvent($decoded);
                        }
                    }
                }
            }
        }
    }

    public function transcribe(UploadedFile $file, string $language = 'ar'): array
    {
        $res = $this->http(45)
            ->attach('file', file_get_contents($file->getRealPath()), $file->getClientOriginalName())
            ->post('/api/voice/transcribe', ['language' => $language]);
        $res->throw();
        return $res->json();
    }

    public function analyzeCv(UploadedFile $file, array $existingProfile = [], string $language = 'ar'): array
    {
        $override = $this->activeProviderOverride();
        $res = $this->http(60)
            ->attach('file', file_get_contents($file->getRealPath()), $file->getClientOriginalName())
            ->post('/api/cv/analyze', [
                'language' => $language,
                'existing_profile' => json_encode($existingProfile, JSON_UNESCAPED_UNICODE),
                'provider_override' => $override ? json_encode($override, JSON_UNESCAPED_UNICODE) : '',
            ]);
        $res->throw();
        return $res->json();
    }

    public function completeProfileGaps(array $payload): array
    {
        $payload['provider_override'] = $payload['provider_override'] ?? $this->activeProviderOverride();
        $res = $this->http(45)->post('/api/cv/complete-gaps', $payload);
        $res->throw();
        return $res->json();
    }

    public function matchFeed(array $payload): array
    {
        $payload['provider_override'] = $payload['provider_override'] ?? $this->activeProviderOverride();
        $res = $this->http(35)->post('/api/match/feed', $payload);
        $res->throw();
        return $res->json();
    }

    public function pushProviders(array $providers, ?string $activeId = null): void
    {
        $this->http(10)->put('/api/ai-hub/providers', [
            'activeId' => $activeId,
            'providers' => $providers,
        ]);
    }

    public function syncModels(string $providerId, ?string $key = null, ?string $url = null): array
    {
        $res = $this->http(20)->post("/api/ai-hub/providers/{$providerId}/models", [
            'id' => $providerId,
            'key' => $key,
            'url' => $url,
        ]);
        if ($res->failed()) {
            throw new \RuntimeException($res->json('detail') ?: 'Failed to sync provider models.');
        }
        return $res->json();
    }

    public function testProvider(string $providerId, ?string $key = null, ?string $url = null): array
    {
        $res = $this->http(20)->post('/api/ai-hub/test', [
            'id' => $providerId,
            'key' => $key,
            'url' => $url,
        ]);
        if ($res->failed()) {
            throw new \RuntimeException($res->json('detail') ?: 'Provider connection failed.');
        }
        return $res->json();
    }

    public function uploadRagFile(UploadedFile $file, ?string $title = null, string $category = 'uploaded'): array
    {
        $res = $this->http(30)
            ->attach('file', file_get_contents($file->getRealPath()), $file->getClientOriginalName())
            ->post('/api/rag/upload', [
                'title' => $title ?? $file->getClientOriginalName(),
                'category' => $category,
            ]);
        $res->throw();
        return $res->json();
    }

    public function createRagDocument(string $title, string $content, string $category = 'general'): array
    {
        $res = $this->http(20)->post('/api/rag/documents', [
            'title' => $title,
            'content' => $content,
            'category' => $category,
        ]);
        $res->throw();
        return $res->json();
    }

    public function deleteRagDocument(string $docKey): void
    {
        $this->http(10)->delete("/api/rag/documents/{$docKey}");
    }
}
