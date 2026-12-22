<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\RejectEventRequest;
use App\Http\Resources\EventResource;
use App\Mail\EventApprovedMail;
use App\Mail\EventRejectedMail;
use App\Models\AuditLog;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Team;
use App\Models\TeamMember;
use App\Notifications\PlatformNotification;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Throwable;

class EventManagementController extends Controller
{
    use ApiResponse;

    /** Statuses shown in the "approved" tab. */
    private const APPROVED_STATUSES = [Event::STATUS_PUBLISHED, Event::STATUS_COMPLETED];

    /**
     * GET /api/v1/admin/events
     * GET /api/v1/admin/events?status=pending_review|approved|rejected|all
     *
     * Lists events for admin review. Defaults to 'pending_review' since
     * that's the admin's main task. "approved" is the tab of events the
     * admin accepted (published, and completed ones that were published
     * before). A single raw status (e.g. published) still works.
     *
     * meta.counts holds the real numbers of the three tabs, whatever the
     * current filter is.
     */
    public function index(Request $request): JsonResponse
    {
        $query = Event::query()->with(['organization', 'competition']);

        $status = $request->query('status', Event::STATUS_PENDING_REVIEW);

        if ($status === 'approved') {
            $query->whereIn('status', self::APPROVED_STATUSES);
        } elseif ($status !== 'all') {
            $query->where('status', $status);
        }

        $events = $query->latest()->paginate(15);

        $events->through(fn (Event $event) => new EventResource($event));

        $payload = $this->successWithPagination($events, 'Events retrieved')->getData(true);
        $payload['meta']['counts'] = $this->tabCounts();

        return response()->json($payload);
    }

    /**
     * GET /api/v1/admin/events/{event}/registrations
     * ?status=all|confirmed|pending|rejected  &search=  &page=
     *
     * Who registered for an event: one row per individual and one row per
     * team. Teams are listed as a whole, with the leader's email and the
     * number of approved members, and take the team's own decision
     * (submitted = pending, approved = confirmed, rejected = rejected).
     * Cancelled registrations, closed teams and teams that were never
     * submitted are not part of the list or the cards.
     *
     * Team rows also carry leader_name and members (the approved roster,
     * with id, name, email and role) — the same people the organization
     * sees on its side.
     */
    public function registrations(Request $request, Event $event): JsonResponse
    {
        if (! in_array($event->status, self::APPROVED_STATUSES, true)) {
            return $this->error('Registrations are only available for published or completed events.', 404);
        }

        $request->validate([
            'status' => ['nullable', 'in:all,confirmed,pending,rejected'],
            'search' => ['nullable', 'string', 'max:100'],
        ]);

        $all = $this->registrationRows($event);

        $counts = DB::query()->fromSub($all, 'rows')
            ->selectRaw('status, count(*) as total')
            ->groupBy('status')
            ->pluck('total', 'status');

        $rows = DB::query()->fromSub($all, 'rows');

        $status = $request->query('status', 'all');
        if ($status !== 'all') {
            $rows->where('status', $status);
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $like = '%' . str_replace(['%', '_'], ['\\%', '\\_'], $search) . '%';
            $rows->where(fn ($q) => $q->where('name', 'like', $like)->orWhere('email', 'like', $like));
        }

        $page = $rows->orderByDesc('registered_at')->orderByDesc('id')->orderBy('type')->paginate(15);

        // Teams on this page: load the leader and the approved roster once
        // for the whole page (one query), so every team row can also show
        // who leads it and who is in it.
        $teamIds = [];
        foreach ($page->items() as $row) {
            if ($row->type === 'team') {
                $teamIds[] = (int) $row->id;
            }
        }

        $teams = $teamIds === []
            ? collect()
            : Team::query()
                ->whereIn('id', $teamIds)
                ->with(['leader', 'approvedMembers.user'])
                ->get()
                ->keyBy('id');

        $page->through(function ($row) use ($teams) {
            $isTeam = $row->type === 'team';

            $payload = [
                'id' => (int) $row->id,
                'type' => $row->type,
                'name' => $row->name,
                'email' => $row->email,
                'members_count' => $isTeam ? (int) $row->members_count : null,
                'status' => $row->status,
                'registered_at' => $row->registered_at
                    ? Carbon::parse($row->registered_at, 'UTC')->toIso8601String()
                    : null,
            ];

            if ($isTeam) {
                $team = $teams->get((int) $row->id);

                $payload['leader_name'] = $team?->leader?->name;

                $payload['members'] = $team
                    ? $team->approvedMembers->map(fn (TeamMember $m) => [
                        'id' => (int) $m->user->id,
                        'name' => $m->user->name,
                        'email' => $m->user->email,
                        'role' => $m->role,
                    ])->values()->all()
                    : [];
            }

            return $payload;
        });

        $payload = $this->successWithPagination($page, 'Registrations retrieved')->getData(true);
        $payload['meta']['summary'] = [
            'total' => (int) $counts->sum(),
            'confirmed' => (int) ($counts[EventRegistration::STATUS_CONFIRMED] ?? 0),
            'pending' => (int) ($counts[EventRegistration::STATUS_PENDING] ?? 0),
            'rejected' => (int) ($counts[EventRegistration::STATUS_REJECTED] ?? 0),
        ];

        return response()->json($payload);
    }

    /**
     * GET /api/v1/admin/events/{event}
     */
    public function show(Event $event): JsonResponse
    {
        $event->load(['organization', 'competition']);

        return $this->success(new EventResource($event));
    }

    /**
     * PATCH /api/v1/admin/events/{event}/approve
     *
     * Refuses to publish an event whose end date or registration deadline
     * has already passed: by the time it is approved nobody could register.
     */
    public function approve(Event $event): JsonResponse
    {
        if ($event->status !== Event::STATUS_PENDING_REVIEW) {
            return $this->error(
                "Only events pending review can be approved. Current status: {$event->status}.",
                422
            );
        }

        if ($event->end_date && $event->end_date->isPast()) {
            return $this->error('Cannot approve this event: it has already ended.', 422);
        }

        $closesAt = $event->registrationClosesAt();

        if ($closesAt && $closesAt->isPast()) {
            return $this->error('Cannot approve this event: its registration deadline has already passed.', 422);
        }

        $event->update([
            'status' => Event::STATUS_PUBLISHED,
            'admin_notes' => null, // clear any previous rejection note
        ]);

        AuditLog::record(
            type: AuditLog::TYPE_APPROVE,
            action: 'Approved Event',
            location: AuditLog::LOCATION_EVENTS,
            actor: Auth::user(),
            target: $event,
            details: 'Event was reviewed, approved and published.',
        );

        $this->notifyApproved($event);

        $event->load(['organization', 'competition']);

        return $this->success(new EventResource($event), 'Event approved and published successfully');
    }

    /**
     * PATCH /api/v1/admin/events/{event}/reject
     */
    public function reject(RejectEventRequest $request, Event $event): JsonResponse
    {
        if ($event->status !== Event::STATUS_PENDING_REVIEW) {
            return $this->error(
                "Only events pending review can be rejected. Current status: {$event->status}.",
                422
            );
        }

        $event->update([
            'status' => Event::STATUS_REJECTED,
            'admin_notes' => $request->validated('admin_notes'),
        ]);

        AuditLog::record(
            type: AuditLog::TYPE_REJECT,
            action: 'Rejected Event',
            location: AuditLog::LOCATION_EVENTS,
            actor: Auth::user(),
            target: $event,
            details: $request->validated('admin_notes'),
        );

        $this->notifyRejected($event, $request->validated('admin_notes'));

        $event->load(['organization', 'competition']);

        return $this->success(new EventResource($event), 'Event rejected');
    }

    /**
     * Real numbers of the three review tabs.
     *
     * @return array{pending_review: int, approved: int, rejected: int}
     */
    private function tabCounts(): array
    {
        $byStatus = Event::query()
            ->selectRaw('status, count(*) as total')
            ->groupBy('status')
            ->pluck('total', 'status');

        return [
            'pending_review' => (int) ($byStatus[Event::STATUS_PENDING_REVIEW] ?? 0),
            'approved' => (int) collect(self::APPROVED_STATUSES)->sum(fn ($s) => $byStatus[$s] ?? 0),
            'rejected' => (int) ($byStatus[Event::STATUS_REJECTED] ?? 0),
        ];
    }

    /**
     * Individuals and teams of one event as a single list of rows
     * (type, id, name, email, status, registered_at, members_count).
     */
    private function registrationRows(Event $event): \Illuminate\Database\Query\Builder
    {
        $individuals = DB::table('event_registrations as r')
            ->join('users as u', 'u.id', '=', 'r.user_id')
            ->where('r.event_id', $event->id)
            ->whereNull('r.team_id')
            ->where('r.status', '!=', EventRegistration::STATUS_CANCELLED)
            ->selectRaw("'individual' as type, r.id as id, u.name as name, u.email as email, r.status as status, r.registered_at as registered_at, 1 as members_count");

        $teams = DB::table('teams as t')
            ->join('users as u', 'u.id', '=', 't.created_by')
            ->where('t.event_id', $event->id)
            ->whereNull('t.deleted_at')
            ->where('t.status', Team::STATUS_OPEN)
            ->whereIn('t.submission_status', [
                Team::SUBMISSION_SUBMITTED,
                Team::SUBMISSION_APPROVED,
                Team::SUBMISSION_REJECTED,
            ])
            ->selectRaw(
                "'team' as type, t.id as id, t.name as name, u.email as email, "
                . "case t.submission_status when ? then ? when ? then ? else ? end as status, "
                . "coalesce(t.submitted_at, t.created_at) as registered_at, "
                . "(select count(*) from team_members tm where tm.team_id = t.id and tm.status = ?) as members_count",
                [
                    Team::SUBMISSION_APPROVED, EventRegistration::STATUS_CONFIRMED,
                    Team::SUBMISSION_REJECTED, EventRegistration::STATUS_REJECTED,
                    EventRegistration::STATUS_PENDING,
                    TeamMember::STATUS_APPROVED,
                ]
            );

        return $individuals->unionAll($teams);
    }

    /**
     * Tells the organization its event was approved (email + in-app
     * notification). The approval is already saved at this point, so a
     * failure here (bad SMTP settings, mail server down) must never undo
     * it or turn the admin's request into an error: it goes to the log.
     */
    private function notifyApproved(Event $event): void
    {
        $organization = $event->organization;

        if (! $organization) {
            return;
        }

        try {
            Mail::to($organization->email)->send(
                new EventApprovedMail($organization->name, $event->title)
            );
        } catch (Throwable $e) {
            report($e);
        }

        PlatformNotification::send(
            $organization,
            'event_approved',
            "Your event \"{$event->title}\" was approved and is now published.",
            PlatformNotification::context($event),
        );
    }

    /**
     * Tells the organization why its event was rejected (email +
     * in-app notification). Same rule as above: a failure is only logged.
     */
    private function notifyRejected(Event $event, string $reason): void
    {
        $organization = $event->organization;

        if (! $organization) {
            return;
        }

        try {
            Mail::to($organization->email)->send(
                new EventRejectedMail($organization->name, $event->title, $reason)
            );
        } catch (Throwable $e) {
            report($e);
        }

        PlatformNotification::send(
            $organization,
            'event_rejected',
            "Your event \"{$event->title}\" was not approved. Reason: {$reason}",
            PlatformNotification::context($event) + ['reason' => $reason],
        );
    }
}