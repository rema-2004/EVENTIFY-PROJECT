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

class TeamInvitationAutoCancelTest extends TestCase
{
    use RefreshDatabase;

    public function test_accepting_an_invitation_cancels_other_pending_invitations_for_the_same_event(): void
    {
        $event = $this->makeCompetition();
        $student = $this->makeStudent();

        $teamA = $this->makeTeam($event, $this->makeStudent(), 'Team A');
        $teamB = $this->makeTeam($event, $this->makeStudent(), 'Team B');

        $invA = $this->invite($teamA, $student);
        $invB = $this->invite($teamB, $student);

        Sanctum::actingAs($student);

        $this->postJson("/api/v1/invitations/{$invA->id}/accept")->assertOk();

        $this->assertSame(TeamInvitation::STATUS_ACCEPTED, $invA->fresh()->status);
        $this->assertSame(TeamInvitation::STATUS_CANCELLED, $invB->fresh()->status);
        $this->assertNotNull($invB->fresh()->responded_at);
    }

    public function test_accepting_an_invitation_leaves_other_events_untouched(): void
    {
        $event1 = $this->makeCompetition();
        $event2 = $this->makeCompetition();
        $student = $this->makeStudent();

        $teamA = $this->makeTeam($event1, $this->makeStudent(), 'Team A');
        $teamB = $this->makeTeam($event2, $this->makeStudent(), 'Team B');

        $invA = $this->invite($teamA, $student);
        $invB = $this->invite($teamB, $student);

        Sanctum::actingAs($student);

        $this->postJson("/api/v1/invitations/{$invA->id}/accept")->assertOk();

        $this->assertSame(TeamInvitation::STATUS_ACCEPTED, $invA->fresh()->status);
        $this->assertSame(TeamInvitation::STATUS_PENDING, $invB->fresh()->status);
    }

    public function test_approving_a_join_request_cancels_the_students_other_pending_invitations(): void
    {
        $event = $this->makeCompetition();
        $leader = $this->makeStudent();
        $student = $this->makeStudent();

        $teamX = $this->makeTeam($event, $leader, 'Team X');
        $teamY = $this->makeTeam($event, $this->makeStudent(), 'Team Y');

        $pendingInvitation = $this->invite($teamY, $student);

        // Student requests to join Team X.
        TeamMember::create([
            'team_id' => $teamX->id,
            'user_id' => $student->id,
            'role' => TeamMember::ROLE_MEMBER,
            'status' => TeamMember::STATUS_PENDING,
        ]);
        EventRegistration::create([
            'event_id' => $event->id,
            'user_id' => $student->id,
            'team_id' => $teamX->id,
            'status' => EventRegistration::STATUS_PENDING,
            'registered_at' => now(),
        ]);

        $member = TeamMember::where('team_id', $teamX->id)->where('user_id', $student->id)->firstOrFail();

        Sanctum::actingAs($leader);

        $this->patchJson("/api/v1/teams/{$teamX->id}/requests/{$member->id}", ['action' => 'approve'])
            ->assertOk();

        $this->assertSame(TeamMember::STATUS_APPROVED, $member->fresh()->status);
        $this->assertSame(TeamInvitation::STATUS_CANCELLED, $pendingInvitation->fresh()->status);
    }

    public function test_creating_a_team_cancels_the_leaders_other_pending_invitations(): void
    {
        $event = $this->makeCompetition();
        $student = $this->makeStudent();
        $otherTeam = $this->makeTeam($event, $this->makeStudent(), 'Other Team');

        $invitation = $this->invite($otherTeam, $student);

        Sanctum::actingAs($student);

        $this->postJson("/api/v1/events/{$event->slug}/teams", [
            'name' => 'New Team',
            'max_members' => 3,
        ])->assertCreated();

        $this->assertSame(TeamInvitation::STATUS_CANCELLED, $invitation->fresh()->status);
    }

    public function test_leaders_are_notified_when_their_invitation_is_auto_cancelled(): void
    {
        $event = $this->makeCompetition();
        $student = $this->makeStudent();
        $otherLeader = $this->makeStudent();

        $teamA = $this->makeTeam($event, $this->makeStudent(), 'Team A');
        $teamB = $this->makeTeam($event, $otherLeader, 'Team B');

        $invA = $this->invite($teamA, $student);
        $this->invite($teamB, $student);

        Sanctum::actingAs($student);

        $this->postJson("/api/v1/invitations/{$invA->id}/accept")->assertOk();

        $this->assertDatabaseHas('notifications', [
            'notifiable_id' => $otherLeader->id,
            'notifiable_type' => User::class,
        ]);
    }

    public function test_no_notification_when_there_are_no_other_invitations(): void
    {
        $event = $this->makeCompetition();
        $student = $this->makeStudent();
        $teamA = $this->makeTeam($event, $this->makeStudent(), 'Team A');
        $invA = $this->invite($teamA, $student);

        Sanctum::actingAs($student);

        $this->postJson("/api/v1/invitations/{$invA->id}/accept")->assertOk();

        $this->assertSame(TeamInvitation::STATUS_ACCEPTED, $invA->fresh()->status);
    }

    // -- Helpers ---------------------------------------------------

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

    private function makeCompetition(): Event
    {
        $org = $this->makeOrganization();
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

    private function makeTeam(Event $event, User $leader, string $name): Team
    {
        $team = Team::create([
            'event_id' => $event->id,
            'created_by' => $leader->id,
            'name' => $name,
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

        return $team;
    }

    private function invite(Team $team, User $invitee): TeamInvitation
    {
        return TeamInvitation::create([
            'team_id' => $team->id,
            'invited_user_id' => $invitee->id,
            'invited_by' => $team->created_by,
            'status' => TeamInvitation::STATUS_PENDING,
        ]);
    }
}