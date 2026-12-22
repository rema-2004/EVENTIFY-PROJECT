<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Organization;
use App\Models\Team;
use App\Models\TeamInvitation;
use App\Models\TeamMember;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TeamLeaderCancellationTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_solo_leader_can_cancel_and_the_team_is_closed(): void
    {
        [$event, $leader] = $this->setupSoloLeader();

        Sanctum::actingAs($leader);

        $this->deleteJson("/api/v1/events/{$event->slug}/register")
            ->assertOk();

        // Registration is cancelled.
        $registration = EventRegistration::where('event_id', $event->id)
            ->where('user_id', $leader->id)
            ->firstOrFail();
        $this->assertSame(EventRegistration::STATUS_CANCELLED, $registration->status);

        // Membership is left.
        $membership = TeamMember::where('team_id', $registration->team_id)
            ->where('user_id', $leader->id)
            ->firstOrFail();
        $this->assertSame(TeamMember::STATUS_LEFT, $membership->status);
        $this->assertNotNull($membership->responded_at);

        // Team is closed and no longer recruiting.
        $team = Team::findOrFail($registration->team_id);
        $this->assertSame(Team::STATUS_CLOSED, $team->status);
        $this->assertFalse((bool) $team->is_recruiting);
    }

    public function test_a_leader_with_other_approved_members_still_cannot_cancel(): void
    {
        [$event, $leader, $team] = $this->setupLeaderWithApprovedMember();

        Sanctum::actingAs($leader);

        $this->deleteJson("/api/v1/events/{$event->slug}/register")
            ->assertStatus(422)
            ->assertJsonPath(
                'message',
                'You are the leader of your team and cannot cancel your registration. Transfer the leadership first.'
            );

        // Nothing changed.
        $this->assertSame(
            EventRegistration::STATUS_PENDING,
            EventRegistration::where('event_id', $event->id)->where('user_id', $leader->id)->value('status')
        );
        $this->assertSame(
            TeamMember::STATUS_APPROVED,
            TeamMember::where('team_id', $team->id)->where('user_id', $leader->id)->value('status')
        );
        $this->assertSame(Team::STATUS_OPEN, $team->fresh()->status);
    }

    public function test_solo_leader_cancellation_cleans_up_pending_invitations_and_join_requests(): void
    {
        [$event, $leader, $team] = $this->setupSoloLeader();

        $invitedUser = User::factory()->create(['role' => User::ROLE_USER]);
        $requester = User::factory()->create(['role' => User::ROLE_USER]);

        // Pending invitation.
        $invitation = TeamInvitation::create([
            'team_id' => $team->id,
            'invited_user_id' => $invitedUser->id,
            'invited_by' => $leader->id,
            'status' => TeamInvitation::STATUS_PENDING,
        ]);

        // Pending join request + its pending event registration.
        TeamMember::create([
            'team_id' => $team->id,
            'user_id' => $requester->id,
            'role' => TeamMember::ROLE_MEMBER,
            'status' => TeamMember::STATUS_PENDING,
        ]);
        EventRegistration::create([
            'event_id' => $event->id,
            'user_id' => $requester->id,
            'team_id' => $team->id,
            'status' => EventRegistration::STATUS_PENDING,
            'registered_at' => now(),
        ]);

        Sanctum::actingAs($leader);

        $this->deleteJson("/api/v1/events/{$event->slug}/register")->assertOk();

        $invitation->refresh();
        $this->assertSame(TeamInvitation::STATUS_CANCELLED, $invitation->status);
        $this->assertNotNull($invitation->responded_at);

        $requestMembership = TeamMember::where('team_id', $team->id)
            ->where('user_id', $requester->id)
            ->firstOrFail();
        $this->assertSame(TeamMember::STATUS_REJECTED, $requestMembership->status);
        $this->assertNotNull($requestMembership->responded_at);

        $requesterRegistration = EventRegistration::where('event_id', $event->id)
            ->where('user_id', $requester->id)
            ->firstOrFail();
        $this->assertSame(EventRegistration::STATUS_CANCELLED, $requesterRegistration->status);
    }

    public function test_a_leader_of_a_team_under_review_still_cannot_cancel(): void
    {
        $org = $this->makeOrganization();
        $event = $this->makeCompetition($org);
        $leader = $this->makeStudent();

        $team = Team::create([
            'event_id' => $event->id,
            'created_by' => $leader->id,
            'name' => 'Submitted Team',
            'max_members' => 3,
            'status' => Team::STATUS_OPEN,
            'submission_status' => Team::SUBMISSION_SUBMITTED,
            'submitted_at' => now(),
        ]);
        TeamMember::create([
            'team_id' => $team->id,
            'user_id' => $leader->id,
            'role' => TeamMember::ROLE_LEADER,
            'status' => TeamMember::STATUS_APPROVED,
        ]);
        EventRegistration::create([
            'event_id' => $event->id,
            'user_id' => $leader->id,
            'team_id' => $team->id,
            'status' => EventRegistration::STATUS_PENDING,
            'registered_at' => now(),
        ]);

        Sanctum::actingAs($leader);

        $this->deleteJson("/api/v1/events/{$event->slug}/register")
            ->assertStatus(422)
            ->assertJsonPath(
                'message',
                'Your team is under review. You cannot leave until the organization responds.'
            );

        // Nothing changed.
        $this->assertSame(
            EventRegistration::STATUS_PENDING,
            EventRegistration::where('event_id', $event->id)->where('user_id', $leader->id)->value('status')
        );
    }

    public function test_a_regular_member_can_still_cancel_and_the_team_stays_open(): void
    {
        [$event, $leader, $team] = $this->setupLeaderWithApprovedMember();

        $member = TeamMember::where('team_id', $team->id)
            ->where('user_id', '!=', $leader->id)
            ->firstOrFail()
            ->user;

        // The member also has a pending registration on the event.
        EventRegistration::create([
            'event_id' => $event->id,
            'user_id' => $member->id,
            'team_id' => $team->id,
            'status' => EventRegistration::STATUS_PENDING,
            'registered_at' => now(),
        ]);

        Sanctum::actingAs($member);

        $this->deleteJson("/api/v1/events/{$event->slug}/register")->assertOk();

        $this->assertSame(
            EventRegistration::STATUS_CANCELLED,
            EventRegistration::where('event_id', $event->id)->where('user_id', $member->id)->value('status')
        );
        $this->assertSame(
            TeamMember::STATUS_LEFT,
            TeamMember::where('team_id', $team->id)->where('user_id', $member->id)->value('status')
        );

        // The team is still open (the leader is still there).
        $this->assertSame(Team::STATUS_OPEN, $team->fresh()->status);
    }

    // -- Helpers ---------------------------------------------------

    /**
     * @return array{0: Event, 1: User, 2: Team}
     */
    private function setupSoloLeader(): array
    {
        $org = $this->makeOrganization();
        $event = $this->makeCompetition($org);
        $leader = $this->makeStudent();

        $team = Team::create([
            'event_id' => $event->id,
            'created_by' => $leader->id,
            'name' => 'Solo Leader Team',
            'max_members' => 3,
            'status' => Team::STATUS_OPEN,
            'submission_status' => Team::SUBMISSION_DRAFT,
            'is_recruiting' => true,
        ]);
        TeamMember::create([
            'team_id' => $team->id,
            'user_id' => $leader->id,
            'role' => TeamMember::ROLE_LEADER,
            'status' => TeamMember::STATUS_APPROVED,
        ]);
        EventRegistration::create([
            'event_id' => $event->id,
            'user_id' => $leader->id,
            'team_id' => $team->id,
            'status' => EventRegistration::STATUS_PENDING,
            'registered_at' => now(),
        ]);

        return [$event, $leader, $team];
    }

    /**
     * @return array{0: Event, 1: User, 2: Team}
     */
    private function setupLeaderWithApprovedMember(): array
    {
        $org = $this->makeOrganization();
        $event = $this->makeCompetition($org);
        $leader = $this->makeStudent();
        $member = $this->makeStudent();

        $team = Team::create([
            'event_id' => $event->id,
            'created_by' => $leader->id,
            'name' => 'Two-Person Team',
            'max_members' => 3,
            'status' => Team::STATUS_OPEN,
            'submission_status' => Team::SUBMISSION_DRAFT,
        ]);
        TeamMember::create([
            'team_id' => $team->id,
            'user_id' => $leader->id,
            'role' => TeamMember::ROLE_LEADER,
            'status' => TeamMember::STATUS_APPROVED,
        ]);
        TeamMember::create([
            'team_id' => $team->id,
            'user_id' => $member->id,
            'role' => TeamMember::ROLE_MEMBER,
            'status' => TeamMember::STATUS_APPROVED,
        ]);
        EventRegistration::create([
            'event_id' => $event->id,
            'user_id' => $leader->id,
            'team_id' => $team->id,
            'status' => EventRegistration::STATUS_PENDING,
            'registered_at' => now(),
        ]);

        return [$event, $leader, $team];
    }

    private function makeOrganization(): Organization
    {
        $name = 'Org ' . Str::random(5);

        return Organization::create([
            'name' => $name,
            'slug' => Str::slug($name) . '-' . Str::lower(Str::random(5)),
            'email' => Str::lower(Str::random(8)) . '@example.com',
            'password' => 'Password123',
            'type' => Organization::TYPE_COMPANY,
            'status' => Organization::STATUS_APPROVED,
            'verification_submitted_at' => now(),
        ]);
    }

    private function makeCompetition(Organization $org): Event
    {
        $title = 'Competition ' . Str::random(6);

        return Event::create([
            'organization_id' => $org->id,
            'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'A test competition.',
            'type' => Event::TYPE_COMPETITION,
            'status' => Event::STATUS_PUBLISHED,
            'start_date' => now()->addDays(7),
            'end_date' => now()->addDays(14),
        ]);
    }

    private function makeStudent(): User
    {
        return User::factory()->create(['role' => User::ROLE_USER]);
    }
}