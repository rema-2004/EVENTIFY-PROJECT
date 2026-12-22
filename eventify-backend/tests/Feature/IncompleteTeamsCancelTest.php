<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Organization;
use App\Models\Team;
use App\Models\TeamInvitation;
use App\Models\TeamMember;
use App\Models\User;
use App\Support\IncompleteTeams;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class IncompleteTeamsCancelTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_draft_team_is_closed_when_registration_has_closed(): void
    {
        $event = $this->makeCompetition(true);
        $leader = $this->makeStudent();
        $team = $this->makeTeam($event, $leader, 'Draft Team', Team::SUBMISSION_DRAFT);

        $count = IncompleteTeams::cancelAll();

        $this->assertSame(1, $count);
        $team->refresh();
        $this->assertSame(Team::STATUS_CLOSED, $team->status);
        $this->assertFalse((bool) $team->is_recruiting);

        $this->assertSame(
            EventRegistration::STATUS_CANCELLED,
            EventRegistration::where('team_id', $team->id)->where('user_id', $leader->id)->value('status')
        );

        $this->assertDatabaseHas('notifications', [
            'notifiable_id' => $leader->id,
            'notifiable_type' => User::class,
        ]);
        $this->assertDatabaseHas('notifications', [
            'notifiable_id' => $event->organization_id,
            'notifiable_type' => Organization::class,
        ]);

        $raw = (string) DB::table('notifications')->where('notifiable_id', $leader->id)->value('data');
        $this->assertStringContainsString('never submitted', $raw);
    }

    public function test_a_submitted_team_never_reviewed_is_closed_when_registration_has_closed(): void
    {
        $event = $this->makeCompetition(true);
        $leader = $this->makeStudent();
        $team = $this->makeTeam($event, $leader, 'Submitted Team', Team::SUBMISSION_SUBMITTED);

        $count = IncompleteTeams::cancelAll();

        $this->assertSame(1, $count);
        $team->refresh();
        $this->assertSame(Team::STATUS_CLOSED, $team->status);

        $this->assertSame(
            EventRegistration::STATUS_CANCELLED,
            EventRegistration::where('team_id', $team->id)->where('user_id', $leader->id)->value('status')
        );

        $raw = (string) DB::table('notifications')->where('notifiable_id', $leader->id)->value('data');
        $this->assertStringContainsString('not reviewed', $raw);
    }

    public function test_an_approved_team_meeting_the_minimum_size_is_left_alone(): void
    {
        $event = $this->makeCompetition(true);
        $leader = $this->makeStudent();
        $team = $this->makeTeam($event, $leader, 'Healthy Team', Team::SUBMISSION_APPROVED);

        $count = IncompleteTeams::cancelAll();

        $this->assertSame(0, $count);
        $this->assertSame(Team::STATUS_OPEN, $team->fresh()->status);
        $this->assertSame(
            EventRegistration::STATUS_PENDING,
            EventRegistration::where('team_id', $team->id)->where('user_id', $leader->id)->value('status')
        );
    }

    public function test_nothing_changes_while_registration_is_still_open(): void
    {
        $event = $this->makeCompetition(false);
        $leader = $this->makeStudent();
        $team = $this->makeTeam($event, $leader, 'Draft Team', Team::SUBMISSION_DRAFT);

        $count = IncompleteTeams::cancelAll();

        $this->assertSame(0, $count);
        $this->assertSame(Team::STATUS_OPEN, $team->fresh()->status);
    }

    public function test_pending_invitations_are_cancelled_with_the_team(): void
    {
        $event = $this->makeCompetition(true);
        $leader = $this->makeStudent();
        $invitee = $this->makeStudent();
        $team = $this->makeTeam($event, $leader, 'Draft Team', Team::SUBMISSION_DRAFT);

        $invitation = TeamInvitation::create([
            'team_id' => $team->id,
            'invited_user_id' => $invitee->id,
            'invited_by' => $leader->id,
            'status' => TeamInvitation::STATUS_PENDING,
        ]);

        IncompleteTeams::cancelAll();

        $this->assertSame(TeamInvitation::STATUS_CANCELLED, $invitation->fresh()->status);
        $this->assertNotNull($invitation->fresh()->responded_at);
    }

    public function test_a_closed_team_can_no_longer_be_reviewed(): void
    {
        $event = $this->makeCompetition(true);
        $leader = $this->makeStudent();
        $team = $this->makeTeam($event, $leader, 'Cancelled Team', Team::SUBMISSION_SUBMITTED, Team::STATUS_CLOSED);

        Sanctum::actingAs($event->organization, ['*'], 'organization');

        $this->patchJson("/api/v1/org/events/{$event->slug}/teams/{$team->id}/approve")
            ->assertStatus(422)
            ->assertJsonPath('message', 'This team was cancelled and can no longer be reviewed.');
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

    private function makeCompetition(bool $registrationClosed): Event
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
            'start_date' => now()->addDays(5),
            'end_date' => now()->addDays(10),
            'registration_deadline' => $registrationClosed ? now()->subDay() : now()->addDays(2),
        ]);
    }

    private function makeStudent(): User
    {
        return User::factory()->create(['role' => User::ROLE_USER]);
    }

    private function makeTeam(Event $event, User $leader, string $name, string $submissionStatus, string $status = Team::STATUS_OPEN): Team
    {
        $team = Team::create([
            'event_id' => $event->id,
            'created_by' => $leader->id,
            'name' => $name,
            'max_members' => 3,
            'status' => $status,
            'submission_status' => $submissionStatus,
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

        return $team;
    }
}