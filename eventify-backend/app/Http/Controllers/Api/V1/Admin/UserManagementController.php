<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UserRestrictionRequest;
use App\Http\Resources\UserResource;
use App\Mail\AccountStatusMail;
use App\Models\AuditLog;
use App\Models\Organization;
use App\Models\User;
use App\Support\AccountRelease;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class UserManagementController extends Controller
{
    use ApiResponse;

    /**
     * GET /api/v1/admin/users
     * GET /api/v1/admin/users?role=organization&status=pending&search=sara
     *
     * One list of accounts: students and organizations together, newest
     * first (admin accounts are never listed, nor organizations that never
     * sent their verification request). Filters, all optional:
     * - role: student or organization (anything else = both)
     * - status: a student status (active, suspended, banned) or an
     *   organization status (pending, approved, rejected, suspended)
     * - search: part of the name or the email
     *
     * In the "all" tab (no role) students are always listed, and
     * organizations are included only when they are approved OR suspended:
     * these are the accounts the admin can act on here (suspend, activate,
     * delete). Organizations still pending verification or rejected live on
     * the organizations page instead.
     *
     * Every row is { id, name, email, role, status, joined_at }. A student
     * and an organization can share the same id, so the pair (role, id)
     * is what identifies a row.
     */
    public function index(Request $request): JsonResponse
    {
        $role = $request->query('role');

        // An unknown status value is ignored (same as other list filters).
        $status = $request->query('status');
        if (! in_array($status, [
            User::STATUS_ACTIVE,
            User::STATUS_SUSPENDED,
            User::STATUS_BANNED,
            Organization::STATUS_PENDING,
            Organization::STATUS_APPROVED,
            Organization::STATUS_SUSPENDED,
            Organization::STATUS_REJECTED,
        ], true)) {
            $status = null;
        }

        $search = trim((string) $request->query('search', ''));

        // The two kinds of account, with the same columns so they can be
        // put in one list.
        $students = User::query()
            ->where('role', User::ROLE_USER)
            ->select(['id', 'name', 'email', 'status', 'created_at'])
            ->selectRaw("'student' as account_role");

        // Only organizations that finished their registration count; one
        // that never sent its verification request is not listed.
        $organizations = Organization::query()
            ->registrationCompleted()
            ->select(['id', 'name', 'email', 'status', 'created_at'])
            ->selectRaw("'organization' as account_role");

        $parts = match ($role) {
            'student' => [$students],
            'organization' => [$organizations],
            // "All" tab: every student + approved and suspended
            // organizations. Pending/rejected organizations belong to the
            // organizations page and must not eat into the pagination here.
            // Suspended ones ARE included so the admin can re-activate them
            // from this tab instead of hunting for them elsewhere.
            default => [$students, $organizations->whereIn('status', [
                Organization::STATUS_APPROVED,
                Organization::STATUS_SUSPENDED,
            ])],
        };

        foreach ($parts as $part) {
            if ($status !== null) {
                $part->where('status', $status);
            }

            if ($search !== '') {
                $part->where(function ($q) use ($search) {
                    $q->where('name', 'like', "%{$search}%")
                        ->orWhere('email', 'like', "%{$search}%");
                });
            }
        }

        $union = array_shift($parts)->toBase();
        foreach ($parts as $part) {
            $union->unionAll($part->toBase());
        }

        $accounts = DB::query()
            ->fromSub($union, 'accounts')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->orderBy('account_role')
            ->paginate(15);

        $accounts->through(fn ($row) => [
            'id' => (int) $row->id,
            'name' => $row->name,
            'email' => $row->email,
            'role' => $row->account_role,
            'status' => $row->status,
            'joined_at' => Carbon::parse($row->created_at, config('app.timezone'))->toIso8601String(),
        ]);

        return $this->successWithPagination($accounts, 'Users retrieved');
    }

    /**
     * PATCH /api/v1/admin/users/{user}/suspend
     * Only an active account can be suspended. A reason is required.
     */
    public function suspend(UserRestrictionRequest $request, User $user): JsonResponse
    {
        if ($blocked = $this->ensureNotAdmin($user)) {
            return $blocked;
        }

        if (! $user->isActive()) {
            return $this->error('Only active accounts can be suspended.', 422);
        }

        $this->restrict($user, User::STATUS_SUSPENDED, 'Suspended User', $request->validated('reason'));

        return $this->success(new UserResource($user), 'User suspended successfully');
    }

    /**
     * PATCH /api/v1/admin/users/{user}/ban
     * An active or suspended account can be banned. A reason is required.
     */
    public function ban(UserRestrictionRequest $request, User $user): JsonResponse
    {
        if ($blocked = $this->ensureNotAdmin($user)) {
            return $blocked;
        }

        if ($user->status === User::STATUS_BANNED) {
            return $this->error('This account is already banned.', 422);
        }

        $this->restrict($user, User::STATUS_BANNED, 'Banned User', $request->validated('reason'));

        return $this->success(new UserResource($user), 'User banned successfully');
    }

    /**
     * PATCH /api/v1/admin/users/{user}/activate
     * Reactivates a suspended or banned account.
     */
    public function activate(User $user): JsonResponse
    {
        if ($blocked = $this->ensureNotAdmin($user)) {
            return $blocked;
        }

        if ($user->isActive()) {
            return $this->error('This account is already active.', 422);
        }

        $user->update(['status' => User::STATUS_ACTIVE]);

        AuditLog::record(
            type: AuditLog::TYPE_UPDATE,
            action: 'Activated User',
            location: AuditLog::LOCATION_USERS,
            actor: Auth::user(),
            target: $user,
            details: 'Account was reactivated by an admin.',
            metadata: ['status' => User::STATUS_ACTIVE],
        );

        $this->emailStatusChange($user, User::STATUS_ACTIVE);

        return $this->success(new UserResource($user), 'User activated successfully');
    }

    /**
     * DELETE /api/v1/admin/users/{user}
     * Body (optional): { "reason": "..." }
     *
     * Soft delete: the account disappears and can no longer log in, but
     * the row stays (history, and the email stays reserved). Before that:
     * - every session is signed out;
     * - active registrations in events that have not ended are cancelled
     *   (finished events keep their history);
     * - team seats are released. A team leader hands the team to the
     *   member who has been in it the longest; a team with nobody left
     *   stops recruiting and its pending requests are declined.
     */
    public function destroy(Request $request, User $user): JsonResponse
    {
        if ($blocked = $this->ensureNotAdmin($user)) {
            return $blocked;
        }

        $reason = $request->validate(['reason' => ['nullable', 'string', 'max:500']])['reason'] ?? null;

        $newLeaders = [];

        DB::transaction(function () use ($user, &$newLeaders) {
            $newLeaders = AccountRelease::release($user);

            $user->delete();
        });

        AccountRelease::notifyNewLeaders($newLeaders);

        AuditLog::record(
            type: AuditLog::TYPE_DELETE,
            action: 'Deleted User',
            location: AuditLog::LOCATION_USERS,
            actor: Auth::user(),
            target: $user,
            sensitive: true,
            details: $reason ?: 'Account was deleted by an admin.',
        );

        return $this->success(null, 'User deleted successfully');
    }

    /**
     * Changes the status AND signs the user out everywhere. The status is
     * only checked at login, so without deleting the tokens a suspended
     * student who is already logged in could keep using the API.
     */
    private function restrict(User $user, string $status, string $action, string $reason): void
    {
        DB::transaction(function () use ($user, $status) {
            $user->update(['status' => $status]);
            $user->tokens()->delete();
        });

        AuditLog::record(
            type: AuditLog::TYPE_UPDATE,
            action: $action,
            location: AuditLog::LOCATION_USERS,
            actor: Auth::user(),
            target: $user,
            sensitive: true,
            details: $reason,
            metadata: ['status' => $status],
        );

        $this->emailStatusChange($user, $status, $reason);
    }

    /**
     * Emails the student about the decision. A mail problem is only
     * logged: the suspension, ban or activation has already happened and
     * must not fail because of it.
     */
    private function emailStatusChange(User $user, string $status, ?string $reason = null): void
    {
        try {
            Mail::to($user->email)->send(new AccountStatusMail($user->name, $status, $reason));
        } catch (\Throwable $e) {
            Log::warning('Account status email failed', [
                'user_id' => $user->id,
                'status' => $status,
                'error' => $e->getMessage(),
            ]);
        }
    }

    /**
     * Admin accounts (including the one making the request) can't be
     * suspended, banned or activated through these routes.
     */
    private function ensureNotAdmin(User $user): ?JsonResponse
    {
        if ($user->isAdmin()) {
            return $this->error('Admin accounts cannot be changed from here.', 403);
        }

        return null;
    }
}