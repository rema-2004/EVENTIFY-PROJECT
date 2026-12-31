<?php

namespace Database\Seeders\Dataset;

use Carbon\Carbon;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * ~70 audit logs covering every TYPE_* and LOCATION_* constant.
 *
 * Written via DB::table('audit_logs')->insert() with all columns explicitly
 * (rather than AuditLog::record()) to avoid any signature drift between
 * project versions.
 *
 * No updated_at (UPDATED_AT = null on the model).
 */
class AuditLogSeeder extends Seeder
{
    private Carbon $now;
    private array $admins = [];
    private array $orgs = [];
    private array $students = [];
    private array $events = [];
    private int $seq = 0;

    public function run(): void
    {
        $this->now = now();

        $this->admins = DB::table('users')
            ->where('role', 'admin')
            ->where('status', 'active')
            ->orderBy('id')
            ->get(['id', 'name', 'email'])
            ->all();

        $this->orgs = DB::table('organizations')
            ->whereNull('deleted_at')
            ->orderBy('id')
            ->get(['id', 'name', 'status'])
            ->all();

        $this->students = DB::table('users')
            ->where('role', 'user')
            ->where('status', 'active')
            ->orderBy('id')
            ->limit(20)
            ->get(['id', 'name', 'email'])
            ->all();

        $this->events = DB::table('events')
            ->whereNull('deleted_at')
            ->orderBy('id')
            ->get(['id', 'title', 'status'])
            ->all();

        if (empty($this->admins) || empty($this->orgs) || empty($this->events)) {
            throw new \RuntimeException('AuditLogSeeder requires seeded admins, organizations, and events.');
        }

        $rows = [];

        $rows = array_merge($rows, $this->logins());
        $rows = array_merge($rows, $this->approvals());
        $rows = array_merge($rows, $this->rejections());
        $rows = array_merge($rows, $this->creates());
        $rows = array_merge($rows, $this->updates());
        $rows = array_merge($rows, $this->deletes());
        $rows = array_merge($rows, $this->verifications());
        $rows = array_merge($rows, $this->exports());
        $rows = array_merge($rows, $this->permissionChanges());

        foreach (array_chunk($rows, 100) as $chunk) {
            DB::table('audit_logs')->insert($chunk);
        }
    }

    // ─── LOGIN (~15) ─────────────────────────────────────────────
    private function logins(): array
    {
        $rows = [];
        $candidates = array_merge(
            array_slice($this->admins, 0, 2),
            array_slice($this->orgs, 0, 8),
            array_slice($this->students, 0, 5)
        );

        foreach ($candidates as $actor) {
            $this->seq++;
            $isAdmin = property_exists($actor, 'email') && $this->isAdmin($actor);
            $isStudent = property_exists($actor, 'email') && !$isAdmin;

            $rows[] = $this->row([
                'actor_type' => $isStudent ? 'App\\Models\\User' : ($isAdmin ? 'App\\Models\\User' : 'App\\Models\\Organization'),
                'actor_id' => (int) $actor->id,
                'actor_name' => $actor->name,
                'actor_role' => $isAdmin ? 'Platform Admin' : ($isStudent ? 'Participant' : 'Organization'),
                'type' => 'login',
                'action' => 'Successful login',
                'location' => $isAdmin ? 'Dashboard' : ($isStudent ? 'Dashboard' : 'Dashboard'),
                'status' => 'success',
                'is_sensitive' => 0,
                'details' => 'User signed in from a web browser.',
                'metadata' => ['method' => 'password'],
            ]);
        }

        // One failed login for the "warning" status demo.
        if (!empty($this->students[0])) {
            $this->seq++;
            $rows[] = $this->row([
                'actor_type' => 'App\\Models\\User',
                'actor_id' => (int) $this->students[0]->id,
                'actor_name' => $this->students[0]->name,
                'actor_role' => 'Participant',
                'type' => 'login',
                'action' => 'Failed login attempt',
                'location' => 'Dashboard',
                'status' => 'failed',
                'is_sensitive' => 0,
                'details' => 'Wrong password on first attempt, succeeded on retry.',
                'metadata' => ['method' => 'password', 'attempts' => 1],
            ]);
        }

        return $rows;
    }

    // ─── APPROVE (~10) ───────────────────────────────────────────
    private function approvals(): array
    {
        $rows = [];
        $admin = $this->admins[0];

        // Approve organizations (approved ones)
        $approvedOrgs = array_slice(array_filter($this->orgs, fn ($o) => $o->status === 'approved'), 0, 5);
        foreach ($approvedOrgs as $org) {
            $this->seq++;
            $rows[] = $this->row([
                'actor_type' => 'App\\Models\\User',
                'actor_id' => (int) $admin->id,
                'actor_name' => $admin->name,
                'actor_role' => 'Platform Admin',
                'type' => 'approve',
                'action' => 'Approved Organization',
                'location' => 'Organizations',
                'status' => 'success',
                'is_sensitive' => 0,
                'target_type' => 'App\\Models\\Organization',
                'target_id' => (int) $org->id,
                'target_label' => $org->name,
                'details' => "Organization **{$org->name}** approved and granted publishing access.",
            ]);
        }

        // Approve published events
        $publishedEvents = array_slice(array_filter($this->events, fn ($e) => $e->status === 'published'), 0, 5);
        foreach ($publishedEvents as $ev) {
            $this->seq++;
            $rows[] = $this->row([
                'actor_type' => 'App\\Models\\User',
                'actor_id' => (int) $admin->id,
                'actor_name' => $admin->name,
                'actor_role' => 'Platform Admin',
                'type' => 'approve',
                'action' => 'Published Event',
                'location' => 'Events',
                'status' => 'success',
                'is_sensitive' => 0,
                'target_type' => 'App\\Models\\Event',
                'target_id' => (int) $ev->id,
                'target_label' => $ev->title,
                'details' => "Event **{$ev->title}** moved to published state.",
            ]);
        }

        return $rows;
    }

    // ─── REJECT (~8) ─────────────────────────────────────────────
    private function rejections(): array
    {
        $rows = [];
        $admin = $this->admins[0];

        // Rejected orgs
        $rejectedOrgs = array_filter($this->orgs, fn ($o) => $o->status === 'rejected');
        foreach ($rejectedOrgs as $org) {
            $this->seq++;
            $rows[] = $this->row([
                'actor_type' => 'App\\Models\\User',
                'actor_id' => (int) $admin->id,
                'actor_name' => $admin->name,
                'actor_role' => 'Platform Admin',
                'type' => 'reject',
                'action' => 'Rejected Organization',
                'location' => 'Organizations',
                'status' => 'warning',
                'is_sensitive' => 0,
                'target_type' => 'App\\Models\\Organization',
                'target_id' => (int) $org->id,
                'target_label' => $org->name,
                'details' => "Organization **{$org->name}** rejected — documents need clarification.",
            ]);
        }

        // Rejected events
        $rejectedEvents = array_slice(array_filter($this->events, fn ($e) => $e->status === 'rejected'), 0, 4);
        foreach ($rejectedEvents as $ev) {
            $this->seq++;
            $rows[] = $this->row([
                'actor_type' => 'App\\Models\\User',
                'actor_id' => (int) $admin->id,
                'actor_name' => $admin->name,
                'actor_role' => 'Platform Admin',
                'type' => 'reject',
                'action' => 'Rejected Event',
                'location' => 'Events',
                'status' => 'warning',
                'is_sensitive' => 0,
                'target_type' => 'App\\Models\\Event',
                'target_id' => (int) $ev->id,
                'target_label' => $ev->title,
                'details' => "Event **{$ev->title}** rejected — additional information required.",
            ]);
        }

        return $rows;
    }

    // ─── CREATE (~10) ────────────────────────────────────────────
    private function creates(): array
    {
        $rows = [];
        $admin = $this->admins[0];

        // Org creates events (5)
        foreach (array_slice($this->events, 0, 5) as $ev) {
            $ownerOrg = $this->findEventOwner($ev->id);
            if (!$ownerOrg) {
                continue;
            }
            $this->seq++;
            $rows[] = $this->row([
                'actor_type' => 'App\\Models\\Organization',
                'actor_id' => (int) $ownerOrg->id,
                'actor_name' => $ownerOrg->name,
                'actor_role' => 'Organization',
                'type' => 'create',
                'action' => 'Created Event',
                'location' => 'Events',
                'status' => 'success',
                'is_sensitive' => 0,
                'target_type' => 'App\\Models\\Event',
                'target_id' => (int) $ev->id,
                'target_label' => $ev->title,
                'details' => "Created new event **{$ev->title}**.",
            ]);
        }

        // Admin creates (5)
        foreach (array_slice($this->events, 5, 5) as $ev) {
            $this->seq++;
            $rows[] = $this->row([
                'actor_type' => 'App\\Models\\User',
                'actor_id' => (int) $admin->id,
                'actor_name' => $admin->name,
                'actor_role' => 'Platform Admin',
                'type' => 'create',
                'action' => 'Created Platform Record',
                'location' => 'Dashboard',
                'status' => 'success',
                'is_sensitive' => 0,
                'target_type' => 'App\\Models\\Event',
                'target_id' => (int) $ev->id,
                'target_label' => $ev->title,
                'details' => "Administrative creation of a platform record for **{$ev->title}**.",
            ]);
        }

        return $rows;
    }

    // ─── UPDATE (~8) ─────────────────────────────────────────────
    private function updates(): array
    {
        $rows = [];
        $admin = $this->admins[0];

        foreach (array_slice($this->events, 10, 4) as $ev) {
            $ownerOrg = $this->findEventOwner($ev->id);
            if (!$ownerOrg) {
                continue;
            }
            $this->seq++;
            $rows[] = $this->row([
                'actor_type' => 'App\\Models\\Organization',
                'actor_id' => (int) $ownerOrg->id,
                'actor_name' => $ownerOrg->name,
                'actor_role' => 'Organization',
                'type' => 'update',
                'action' => 'Updated Event',
                'location' => 'Events',
                'status' => 'success',
                'is_sensitive' => 0,
                'target_type' => 'App\\Models\\Event',
                'target_id' => (int) $ev->id,
                'target_label' => $ev->title,
                'details' => "Updated date/capacity fields on **{$ev->title}**.",
            ]);
        }

        foreach (array_slice($this->students, 0, 4) as $student) {
            $this->seq++;
            $rows[] = $this->row([
                'actor_type' => 'App\\Models\\User',
                'actor_id' => (int) $student->id,
                'actor_name' => $student->name,
                'actor_role' => 'Participant',
                'type' => 'update',
                'action' => 'Updated Profile',
                'location' => 'Settings',
                'status' => 'success',
                'is_sensitive' => 0,
                'target_type' => 'App\\Models\\User',
                'target_id' => (int) $student->id,
                'target_label' => $student->name,
                'details' => 'Updated profile fields (headline / skills / city).',
            ]);
        }

        return $rows;
    }

    // ─── DELETE (~5) ─────────────────────────────────────────────
    private function deletes(): array
    {
        $rows = [];
        $admin = $this->admins[0];

        foreach (array_slice($this->events, 14, 3) as $ev) {
            $this->seq++;
            $rows[] = $this->row([
                'actor_type' => 'App\\Models\\User',
                'actor_id' => (int) $admin->id,
                'actor_name' => $admin->name,
                'actor_role' => 'Platform Admin',
                'type' => 'delete',
                'action' => 'Deleted Event',
                'location' => 'Events',
                'status' => 'success',
                'is_sensitive' => 1,
                'target_type' => 'App\\Models\\Event',
                'target_id' => (int) $ev->id,
                'target_label' => $ev->title,
                'details' => "Administrative deletion (soft) of **{$ev->title}**.",
            ]);
        }

        foreach (array_slice($this->students, 4, 2) as $student) {
            $this->seq++;
            $rows[] = $this->row([
                'actor_type' => 'App\\Models\\User',
                'actor_id' => (int) $admin->id,
                'actor_name' => $admin->name,
                'actor_role' => 'Platform Admin',
                'type' => 'delete',
                'action' => 'Deleted User Account',
                'location' => 'Users Management',
                'status' => 'success',
                'is_sensitive' => 1,
                'target_type' => 'App\\Models\\User',
                'target_id' => (int) $student->id,
                'target_label' => $student->name,
                'details' => 'Account removed as part of an administrative cleanup.',
            ]);
        }

        return $rows;
    }

    // ─── VERIFICATION (~4) ───────────────────────────────────────
    private function verifications(): array
    {
        $rows = [];
        $admin = $this->admins[0];

        foreach (array_slice($this->orgs, 0, 4) as $org) {
            $this->seq++;
            $rows[] = $this->row([
                'actor_type' => 'App\\Models\\User',
                'actor_id' => (int) $admin->id,
                'actor_name' => $admin->name,
                'actor_role' => 'Platform Admin',
                'type' => 'verification',
                'action' => 'Verified Organization Documents',
                'location' => 'Organizations',
                'status' => 'success',
                'is_sensitive' => 1,
                'target_type' => 'App\\Models\\Organization',
                'target_id' => (int) $org->id,
                'target_label' => $org->name,
                'details' => 'Reviewed license and authority confirmation documents.',
            ]);
        }

        return $rows;
    }

    // ─── EXPORT (~3) ─────────────────────────────────────────────
    private function exports(): array
    {
        $rows = [];
        $admin = $this->admins[0];

        $types = [
            ['Participants Report', 'Reports'],
            ['Events Summary Export', 'Reports'],
            ['Organizations Audit Export', 'Reports'],
        ];

        foreach ($types as [$name, $loc]) {
            $this->seq++;
            $rows[] = $this->row([
                'actor_type' => 'App\\Models\\User',
                'actor_id' => (int) $admin->id,
                'actor_name' => $admin->name,
                'actor_role' => 'Platform Admin',
                'type' => 'export',
                'action' => "Exported {$name}",
                'location' => $loc,
                'status' => 'success',
                'is_sensitive' => 1,
                'details' => "Generated {$name} in PDF format.",
                'metadata' => ['format' => 'pdf'],
            ]);
        }

        return $rows;
    }

    // ─── PERMISSION_CHANGE (~5) ──────────────────────────────────
    private function permissionChanges(): array
    {
        $rows = [];
        $admin = $this->admins[0];

        $actions = [
            ['Promoted User to Admin', 'Users Management'],
            ['Suspended Organization Account', 'Organizations'],
            ['Restored Organization Access', 'Organizations'],
            ['Changed User Role', 'Users Management'],
            ['Revoked API Access', 'Security'],
        ];

        foreach ($actions as [$action, $loc]) {
            $this->seq++;
            $target = $this->students[$this->seq % count($this->students)] ?? null;

            $rows[] = $this->row([
                'actor_type' => 'App\\Models\\User',
                'actor_id' => (int) $admin->id,
                'actor_name' => $admin->name,
                'actor_role' => 'Platform Admin',
                'type' => 'permission_change',
                'action' => $action,
                'location' => $loc,
                'status' => 'success',
                'is_sensitive' => 1,
                'target_type' => $target ? 'App\\Models\\User' : null,
                'target_id' => $target ? (int) $target->id : null,
                'target_label' => $target ? $target->name : null,
                'details' => "Administrative {$action}.",
            ]);
        }

        return $rows;
    }

    // ─── Helpers ────────────────────────────────────────────────
        private function row(array $data): array
    {
        $this->seq++;
        $createdAt = $this->now->copy()->subMinutes((($this->seq * 37) % 4320) + 5);

        $merged = array_merge([
            'actor_type' => null,
            'actor_id' => null,
            'actor_name' => null,
            'actor_role' => null,
            'type' => 'update',
            'action' => 'Action',
            'location' => 'Dashboard',
            'status' => 'success',
            'is_sensitive' => 0,
            'target_type' => null,
            'target_id' => null,
            'target_label' => null,
            'ip_address' => '127.0.0.1',
            'user_agent' => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) EVENTIFY/1.0',
            'details' => null,
            'metadata' => [],
            'created_at' => $createdAt,
        ], $data);

        if (is_array($merged['metadata'])) {
            $merged['metadata'] = json_encode($merged['metadata'], JSON_UNESCAPED_UNICODE);
        }

        return $merged;
    }

    private function isAdmin(object $user): bool
    {
        foreach ($this->admins as $admin) {
            if ((int) $admin->id === (int) $user->id) {
                return true;
            }
        }

        return false;
    }

    private function findEventOwner(int $eventId): ?object
    {
        static $cache = [];
        if (array_key_exists($eventId, $cache)) {
            return $cache[$eventId];
        }

        $orgId = DB::table('events')->where('id', $eventId)->value('organization_id');
        if (!$orgId) {
            return $cache[$eventId] = null;
        }

        foreach ($this->orgs as $org) {
            if ((int) $org->id === (int) $orgId) {
                return $cache[$eventId] = $org;
            }
        }

        return $cache[$eventId] = null;
    }
}