<?php

namespace App\Services;

use App\Models\AiMemory;
use App\Models\AiProviderConfig;
use App\Models\Event;
use App\Models\Organization;
use App\Models\Post;
use App\Models\Team;
use App\Models\User;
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
        return Http::baseUrl($this->baseUrl())->timeout($timeout)->acceptJson();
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
            'challengeSubmissions:id,user_id,title,description,tags',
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
            ->limit(5)
            ->get()
            ->map(fn ($n) => [
                'type' => class_basename($n->type),
                'read' => !is_null($n->read_at),
                'data' => $n->data,
                'created_at' => optional($n->created_at)->toDateString(),
            ])
            ->all();

        return [
            'id' => $user->id,
            'name' => $user->name,
            'major' => $user->major,
            'headline' => $user->headline,
            'city' => $user->city,
            'about' => $user->about,
            'interests' => $user->interests ?? [],
            'experience' => $user->experience ?? [],
            'has_cv' => filled($user->cv_path),
            'cv_name' => $user->cv_original_name,
            'cv_file_b64' => $cvB64,
            'skills' => $user->skills->pluck('name')->values()->all(),
            'registrations' => $user->registrations->take(10)->map(fn ($r) => [
                'status' => $r->status,
                'event_title' => $r->event?->title,
                'event_slug' => $r->event?->slug,
                'event_type' => $r->event?->type,
            ])->filter(fn ($r) => filled($r['event_title']))->values()->all(),
            'saved_opportunities' => $user->savedOpportunities->take(10)->map(fn ($s) => [
                'title' => $s->event?->title,
                'slug' => $s->event?->slug,
                'type' => $s->event?->type,
            ])->filter(fn ($s) => filled($s['title']))->values()->all(),
            'courses' => $user->courses->take(10)->map(fn ($c) => [
                'title' => $c->title,
                'provider' => $c->provider,
            ])->values()->all(),
            'submissions' => $user->challengeSubmissions->take(8)->map(fn ($c) => [
                'title' => $c->title,
                'description' => Str::limit((string) $c->description, 120),
            ])->values()->all(),
            'teams' => $user->teamMemberships->take(8)->map(fn ($m) => [
                'team_name' => $m->team?->name,
                'role' => $m->role,
                'status' => $m->status,
                'event_title' => $m->team?->event?->title,
                'event_slug' => $m->team?->event?->slug,
            ])->filter(fn ($t) => filled($t['team_name']))->values()->all(),
            'notifications' => $notifications,
        ];
    }

    public function buildPlatformEventsContext(int $limit = 25): array
    {
        return Event::query()
            ->where('status', Event::STATUS_PUBLISHED)
            ->with(['organization:id,name,slug', 'competition:id,team_size,prize,participation_type'])
            ->orderByDesc('start_date')
            ->limit($limit)
            ->get(['id', 'organization_id', 'slug', 'title', 'type', 'location', 'description', 'requirements', 'start_date', 'end_date', 'registration_deadline', 'capacity'])
            ->map(fn (Event $e) => [
                'id' => $e->id,
                'slug' => $e->slug,
                'title' => $e->title,
                'type' => $e->type,
                'location' => $e->location,
                'organization' => $e->organization?->name,
                'organization_slug' => $e->organization?->slug,
                'description' => Str::limit((string) $e->description, 220),
                'requirements' => Str::limit((string) $e->requirements, 160),
                'start_date' => optional($e->start_date)->toDateString(),
                'registration_deadline' => optional($e->registration_deadline)->toDateString(),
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
            ->with(['event:id,slug,title', 'skills:id,name', 'leader:id,name'])
            ->withCount('approvedMembers')
            ->orderByDesc('is_recruiting')
            ->orderByDesc('id')
            ->limit(15)
            ->get()
            ->map(fn (Team $t) => [
                'id' => $t->id,
                'name' => $t->name,
                'leader_name' => $t->leader?->name,
                'description' => Str::limit((string) $t->description, 140),
                'is_recruiting' => (bool) $t->is_recruiting,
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
            ->limit(15)
            ->get(['id', 'name', 'slug', 'type', 'city', 'country', 'description'])
            ->map(fn (Organization $o) => [
                'name' => $o->name,
                'slug' => $o->slug,
                'type' => $o->type,
                'city' => $o->city,
                'country' => $o->country,
                'description' => Str::limit((string) $o->description, 140),
            ])
            ->all();

        $posts = Post::query()
            ->whereHas('organization', fn ($q) => $q->where('status', Organization::STATUS_APPROVED))
            ->with(['organization:id,name,slug', 'event:id,slug,title'])
            ->latest()
            ->limit(10)
            ->get(['id', 'organization_id', 'event_id', 'type', 'title', 'body', 'created_at'])
            ->map(fn (Post $p) => [
                'title' => $p->title,
                'type' => $p->type,
                'body' => Str::limit((string) $p->body, 160),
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

    public function buildLongTermMemories(User $user, int $limit = 12): array
    {
        return AiMemory::query()
            ->where('user_id', $user->id)
            ->orderByDesc('pinned')
            ->orderByDesc('id')
            ->limit($limit)
            ->get(['id', 'category', 'label', 'content', 'pinned'])
            ->toArray();
    }

    public function chat(array $payload, string $endpoint = '/api/agent/chat'): array
    {
        $res = $this->http(90)->post($endpoint, $payload);
        $res->throw();
        return $res->json();
    }

    public function transcribe(UploadedFile $file, string $language = 'ar'): array
    {
        $res = $this->http(45)
            ->attach('file', file_get_contents($file->getRealPath()), $file->getClientOriginalName())
            ->post('/api/voice/transcribe', ['language' => $language]);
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
