<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Organization;
use App\Models\Team;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Carbon\CarbonInterface;
use Tests\TestCase;

class OrgDashboardPendingCountsTest extends TestCase
{
    use RefreshDatabase;

    public function test_dashboard_pending_counts_ignore_unsubmitted_team_members(): void
    {
        $org = $this->makeOrganization();
        $event = $this->makeEvent($org, now()->addDays(5), now()->addDays(10));

        $individual = $this->makeStudent('Individual Pending');
        $draftMember = $this->makeStudent('Draft Team Member');
        $submittedMember = $this->makeStudent('Submitted Team Member');

        $this->makeRegistration($event, $individual);

        $draftTeam = $this->makeTeam($event, $draftMember, 'Draft Team', Team::SUBMISSION_DRAFT);
        $this->makeRegistration($event, $draftMember, $draftTeam);

        $submittedTeam = $this->makeTeam($event, $submittedMember, 'Submitted Team', Team::SUBMISSION_SUBMITTED);
        $this->makeRegistration($event, $submittedMember, $submittedTeam);

        Sanctum::actingAs($org, ['*'], 'organization');

        $response = $this->getJson('/api/v1/org/dashboard')->assertOk();

        // Individual + submitted team member only.
        $response->assertJsonPath('data.applicationStatus.pending', 2)
            ->assertJsonPath('data.applicationStatus.approved', 0)
            ->assertJsonPath('data.applicationStatus.rejected', 0);

        // The KPI cards read the same numbers.
        $response->assertJsonPath('data.kpis.1.label', 'Total Applicants')
            ->assertJsonPath('data.kpis.1.value', '2')
            ->assertJsonPath('data.kpis.2.label', 'Pending Review')
            ->assertJsonPath('data.kpis.2.value', '2');

        // Draft team member is not shown among recent applicants.
        $names = collect($response->json('data.recentApplicants'))->pluck('name')->all();

        $this->assertContains('Individual Pending', $names);
        $this->assertContains('Submitted Team Member', $names);
        $this->assertNotContains('Draft Team Member', $names);
    }

    public function test_dashboard_counts_submitted_team_members_as_applicants(): void
    {
        $org = $this->makeOrganization();
        $event = $this->makeEvent($org, now()->addDays(5), now()->addDays(10));

        $member = $this->makeStudent('Submitted Member');
        $team = $this->makeTeam($event, $member, 'Submitted Team', Team::SUBMISSION_SUBMITTED);

        $this->makeRegistration($event, $member, $team);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->getJson('/api/v1/org/dashboard')
            ->assertOk()
            ->assertJsonPath('data.applicationStatus.pending', 1)
            ->assertJsonPath('data.kpis.2.value', '1');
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

private function makeEvent(Organization $org, CarbonInterface $start, CarbonInterface $end): Event    {
        $title = 'Dashboard Event ' . Str::random(5);

        return Event::create([
            'organization_id' => $org->id,
            'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'A test event.',
            'type' => Event::TYPE_WORKSHOP,
            'status' => Event::STATUS_PUBLISHED,
            'start_date' => $start,
            'end_date' => $end,
        ]);
    }

    private function makeStudent(string $name): User
    {
        return User::factory()->create(['name' => $name, 'role' => User::ROLE_USER]);
    }

    private function makeTeam(Event $event, User $leader, string $name, string $submissionStatus): Team
    {
        return Team::create([
            'event_id' => $event->id,
            'created_by' => $leader->id,
            'name' => $name,
            'max_members' => 3,
            'status' => Team::STATUS_OPEN,
            'submission_status' => $submissionStatus,
            'is_recruiting' => false,
        ]);
    }

    private function makeRegistration(Event $event, User $student, ?Team $team = null): EventRegistration
    {
        return EventRegistration::create([
            'event_id' => $event->id,
            'user_id' => $student->id,
            'team_id' => $team?->id,
            'status' => EventRegistration::STATUS_PENDING,
            'registered_at' => now(),
        ]);
    }
}