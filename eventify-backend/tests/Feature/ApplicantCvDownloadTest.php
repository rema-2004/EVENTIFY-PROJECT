<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ApplicantCvDownloadTest extends TestCase
{
    use RefreshDatabase;

    public function test_organization_can_download_the_cv_of_a_student_who_applied(): void
    {
        Storage::fake('local');
        Storage::disk('local')->put('cvs/sara-cv.pdf', 'PDF-CONTENT');

        $org = $this->makeOrganization();
        $event = $this->makeEvent($org);
        $student = User::factory()->create([
            'role' => User::ROLE_USER,
            'cv_path' => 'cvs/sara-cv.pdf',
            'cv_original_name' => 'sara-cv.pdf',
        ]);
        $this->register($event, $student);

        Sanctum::actingAs($org, ['*'], 'organization');

        $response = $this->get("/api/v1/org/events/{$event->slug}/applicants/{$student->id}/cv");

        $response->assertOk();
        $response->assertDownload('sara-cv.pdf');
    }

    public function test_another_organization_cannot_download_the_cv(): void
    {
        Storage::fake('local');
        Storage::disk('local')->put('cvs/sara-cv.pdf', 'PDF-CONTENT');

        $owner = $this->makeOrganization();
        $other = $this->makeOrganization();
        $event = $this->makeEvent($owner);
        $student = User::factory()->create([
            'role' => User::ROLE_USER,
            'cv_path' => 'cvs/sara-cv.pdf',
            'cv_original_name' => 'sara-cv.pdf',
        ]);
        $this->register($event, $student);

        Sanctum::actingAs($other, ['*'], 'organization');

        $this->getJson("/api/v1/org/events/{$event->slug}/applicants/{$student->id}/cv")
            ->assertForbidden();
    }

    public function test_student_who_did_not_apply_returns_404(): void
    {
        Storage::fake('local');
        Storage::disk('local')->put('cvs/sara-cv.pdf', 'PDF-CONTENT');

        $org = $this->makeOrganization();
        $event = $this->makeEvent($org);
        $student = User::factory()->create([
            'role' => User::ROLE_USER,
            'cv_path' => 'cvs/sara-cv.pdf',
            'cv_original_name' => 'sara-cv.pdf',
        ]);
        // No registration on this event.

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->getJson("/api/v1/org/events/{$event->slug}/applicants/{$student->id}/cv")
            ->assertNotFound();
    }

    public function test_applicant_without_a_cv_returns_404(): void
    {
        Storage::fake('local');

        $org = $this->makeOrganization();
        $event = $this->makeEvent($org);
        $student = User::factory()->create(['role' => User::ROLE_USER]);
        $this->register($event, $student);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->getJson("/api/v1/org/events/{$event->slug}/applicants/{$student->id}/cv")
            ->assertNotFound();
    }

    public function test_cv_file_missing_from_disk_returns_404(): void
    {
        Storage::fake('local');
        // cv_path is set, but the file is not actually on the disk.

        $org = $this->makeOrganization();
        $event = $this->makeEvent($org);
        $student = User::factory()->create([
            'role' => User::ROLE_USER,
            'cv_path' => 'cvs/missing.pdf',
            'cv_original_name' => 'missing.pdf',
        ]);
        $this->register($event, $student);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->getJson("/api/v1/org/events/{$event->slug}/applicants/{$student->id}/cv")
            ->assertNotFound();
    }

    public function test_authentication_is_required(): void
    {
        Storage::fake('local');

        $org = $this->makeOrganization();
        $event = $this->makeEvent($org);
        $student = User::factory()->create(['role' => User::ROLE_USER]);

        $this->getJson("/api/v1/org/events/{$event->slug}/applicants/{$student->id}/cv")
            ->assertUnauthorized();
    }

    public function test_a_student_token_cannot_use_the_organization_route(): void
    {
        Storage::fake('local');

        $org = $this->makeOrganization();
        $event = $this->makeEvent($org);
        $student = User::factory()->create(['role' => User::ROLE_USER]);
        $this->register($event, $student);

        Sanctum::actingAs($student); // default guard = sanctum (student)

        $this->getJson("/api/v1/org/events/{$event->slug}/applicants/{$student->id}/cv")
            ->assertUnauthorized();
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

    private function makeEvent(Organization $org): Event
    {
        $title = 'Event ' . Str::random(6);

        return Event::create([
            'organization_id' => $org->id,
            'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'A test event.',
            'type' => Event::TYPE_WORKSHOP,
            'status' => Event::STATUS_PUBLISHED,
        ]);
    }

    private function register(Event $event, User $student): EventRegistration
    {
        return EventRegistration::create([
            'event_id' => $event->id,
            'user_id' => $student->id,
            'status' => EventRegistration::STATUS_PENDING,
            'registered_at' => now(),
        ]);
    }
}