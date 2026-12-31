<?php

namespace Database\Seeders\Dataset;

use App\Models\Event;
use App\Models\Organization;
use App\Models\Team;
use App\Models\User;
use App\Notifications\PlatformNotification;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * ~45 notifications covering the main kinds.
 *
 * Uses PlatformNotification::send() and ::context() so the `data` JSON
 * matches what the frontend expects (kind/message/extra with event_id, team_id...).
 * send() swallows its own errors, so the seeder won't break if a single
 * notification fails for any reason.
 *
 * After seeding, ~30% of notifications are marked as read (read_at set)
 * so the "unread" badge and inbox UI have both states to render.
 */
class NotificationSeeder extends Seeder
{
    public function run(): void
    {
        $adminId = (int) (DB::table('users')->where('role', 'admin')->orderBy('id')->value('id') ?? 0);
        $admin = $adminId ? User::find($adminId) : null;

        $students = User::where('role', 'user')
            ->where('status', 'active')
            ->orderBy('id')
            ->limit(30)
            ->get();

        $orgs = Organization::whereNull('deleted_at')
            ->where('status', 'approved')
            ->orderBy('id')
            ->limit(15)
            ->get();

        if ($students->isEmpty() || $orgs->isEmpty()) {
            throw new \RuntimeException('NotificationSeeder requires seeded students and approved organizations.');
        }

        $this->notifyRegistrations($students);
        $this->notifyTeams($students);
        $this->notifyOrganizations($orgs);
        $this->notifyAdmin($admin);

        // Mark ~30% as read for UI variety.
        $total = DB::table('notifications')->count();
        if ($total > 0) {
            $readCount = (int) floor($total * 0.3);
            $ids = DB::table('notifications')->orderBy('id')->limit($readCount)->pluck('id')->all();
            if (!empty($ids)) {
                DB::table('notifications')->whereIn('id', $ids)->update(['read_at' => now()]);
            }
        }
    }

    private function notifyRegistrations($students): void
    {
        $regs = DB::table('event_registrations')
            ->join('events', 'events.id', '=', 'event_registrations.event_id')
            ->whereIn('event_registrations.status', ['confirmed', 'rejected', 'cancelled'])
            ->where('events.status', 'published')
            ->orderBy('event_registrations.id')
            ->limit(15)
            ->get(['event_registrations.user_id', 'event_registrations.status as reg_status',
                   'event_registrations.event_id', 'events.title as event_title'])
            ->all();

        foreach ($regs as $reg) {
            $user = User::find($reg->user_id);
            $event = Event::find($reg->event_id);
            if (!$user || !$event) {
                continue;
            }

            [$kind, $message] = match ($reg->reg_status) {
                'confirmed' => ['registration_approved', "تم قبول تسجيلك في فعالية **{$event->title}**."],
                'rejected'  => ['registration_rejected', "نعتذر، لم يتم قبول تسجيلك في فعالية **{$event->title}**."],
                'cancelled' => ['registration_cancelled', "تم إلغاء تسجيلك في فعالية **{$event->title}**."],
                default     => [null, null],
            };

            if ($kind === null) {
                continue;
            }

            PlatformNotification::send($user, $kind, $message, PlatformNotification::context($event));
        }
    }

    private function notifyTeams($students): void
    {
        $teams = Team::with('event')
            ->whereNull('deleted_at')
            ->orderBy('id')
            ->limit(13)
            ->get();

        foreach ($teams as $team) {
            if (!$team->event) {
                continue;
            }

            $leader = User::find($team->created_by);

            if ($leader) {
                if ($team->submission_status === 'approved') {
                    PlatformNotification::send(
                        $leader,
                        'team_approved',
                        "تمت الموافقة على فريقك **{$team->name}** في مسابقة **{$team->event->title}**.",
                        PlatformNotification::context($team->event, $team)
                    );
                } elseif ($team->submission_status === 'rejected') {
                    PlatformNotification::send(
                        $leader,
                        'team_rejected',
                        "نعتذر، تم رفض فريقك **{$team->name}** في مسابقة **{$team->event->title}**.",
                        PlatformNotification::context($team->event, $team)
                    );
                } elseif ($team->submission_status === 'submitted') {
                    PlatformNotification::send(
                        $leader,
                        'team_submitted',
                        "تم إرسال فريقك **{$team->name}** للمراجعة في مسابقة **{$team->event->title}**.",
                        PlatformNotification::context($team->event, $team)
                    );
                } elseif ($team->submission_status === 'draft' && $team->is_recruiting) {
                    PlatformNotification::send(
                        $leader,
                        'team_below_minimum',
                        "فريقك **{$team->name}** في مسابقة **{$team->event->title}** بحاجة لأعضاء إضافيين قبل الإرسال.",
                        PlatformNotification::context($team->event, $team)
                    );
                }
            }

            // Notify one team member that the team is approved.
            if ($team->submission_status === 'approved') {
                $memberIds = DB::table('team_members')
                    ->where('team_id', $team->id)
                    ->where('role', 'member')
                    ->where('status', 'approved')
                    ->limit(2)
                    ->pluck('user_id')
                    ->all();

                foreach ($memberIds as $mid) {
                    $member = User::find($mid);
                    if (!$member) {
                        continue;
                    }
                    PlatformNotification::send(
                        $member,
                        'team_member_joined',
                        "تم انضمامك رسمياً إلى فريق **{$team->name}** في مسابقة **{$team->event->title}**.",
                        PlatformNotification::context($team->event, $team)
                    );
                }
            }
        }
    }

    private function notifyOrganizations($orgs): void
    {
        foreach ($orgs as $org) {
            $events = DB::table('events')
                ->where('organization_id', $org->id)
                ->whereNull('deleted_at')
                ->orderBy('id')
                ->limit(3)
                ->get(['id', 'title', 'status'])
                ->all();

            foreach ($events as $ev) {
                $event = Event::find($ev->id);
                if (!$event) {
                    continue;
                }

                if ($ev->status === 'published') {
                    PlatformNotification::send(
                        $org,
                        'event_approved',
                        "تمت الموافقة على فعاليتك **{$ev->title}** ونشرها على المنصة.",
                        PlatformNotification::context($event)
                    );
                } elseif ($ev->status === 'rejected') {
                    PlatformNotification::send(
                        $org,
                        'event_rejected',
                        "تم رفض فعاليتك **{$ev->title}** من قِبل الإدارة.",
                        PlatformNotification::context($event)
                    );
                } elseif ($ev->status === 'pending_review') {
                    PlatformNotification::send(
                        $org,
                        'event_submitted_for_review',
                        "تم استلام فعاليتك **{$ev->title}** وهي الآن قيد المراجعة من قِبل الإدارة.",
                        PlatformNotification::context($event)
                    );
                }
            }

            // Org-level approval notification for ~half of orgs.
            if (crc32((string) $org->id) % 2 === 0) {
                PlatformNotification::send(
                    $org,
                    'organization_approved',
                    'تمت الموافقة على حساب المنظمة ومراجعة البيانات بنجاح.'
                );
            }
        }
    }

    private function notifyAdmin(?User $admin): void
    {
        if (!$admin) {
            return;
        }

        $pendingEvents = DB::table('events')
            ->where('status', 'pending_review')
            ->whereNull('deleted_at')
            ->orderBy('id')
            ->limit(4)
            ->get(['id', 'title'])
            ->all();

        foreach ($pendingEvents as $ev) {
            $event = Event::find($ev->id);
            if (!$event) {
                continue;
            }
            PlatformNotification::send(
                $admin,
                'event_submitted_for_review',
                "فعالية جديدة **{$ev->title}** بحاجة إلى مراجعة.",
                PlatformNotification::context($event)
            );
        }
    }
}