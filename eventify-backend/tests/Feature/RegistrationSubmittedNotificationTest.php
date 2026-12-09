<?php

namespace Tests\Feature;

use App\Models\Competition;
use App\Models\Event;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class RegistrationSubmittedNotificationTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_student_is_notified_when_the_registration_is_submitted(): void
    {
        [$org, $event] = $this->event();
        $student = User::factory()->create();

        Sanctum::actingAs($student);
        $this->postJson("/api/v1/events/{$event->slug}/register")->assertStatus(201);

        $note = $this->ofKind($student, 'registration_submitted')->first();

        $this->assertNotNull($note);
        $this->assertSame($event->id, $note->data['event_id']);
        $this->assertSame($event->slug, $note->data['event_slug']);
        $this->assertSame($event->title, $note->data['event_title']);
        $this->assertSame($org->name, $note->data['organization_name']);
        $this->assertStringContainsString($event->title, $note->data['message']);
        $this->assertNull($note->read_at);
    }

    public function test_only_the_student_is_notified_not_the_organization(): void
    {
        [$org, $event] = $this->event();

        Sanctum::actingAs(User::factory()->create());
        $this->postJson("/api/v1/events/{$event->slug}/register")->assertStatus(201);

        $this->assertSame(0, $org->notifications()->count());
    }

    public function test_a_failed_registration_sends_no_notification(): void
    {
        [, $event] = $this->event();
        $student = User::factory()->create();

        Sanctum::actingAs($student);
        $this->postJson("/api/v1/events/{$event->slug}/register")->assertStatus(201);
        $this->postJson("/api/v1/events/{$event->slug}/register")->assertStatus(422);

        $this->assertSame(1, $this->ofKind($student, 'registration_submitted')->count());
    }

    public function test_registering_again_after_cancelling_notifies_again(): void
    {
        [, $event] = $this->event();
        $student = User::factory()->create();

        Sanctum::actingAs($student);
        $this->postJson("/api/v1/events/{$event->slug}/register")->assertStatus(201);
        $this->deleteJson("/api/v1/events/{$event->slug}/register")->assertOk();
        $this->postJson("/api/v1/events/{$event->slug}/register")->assertStatus(201);

        $this->assertSame(2, $this->ofKind($student, 'registration_submitted')->count());
    }

    public function test_the_notification_shows_up_in_the_students_notifications_list(): void
    {
        [, $event] = $this->event();
        $student = User::factory()->create();

        Sanctum::actingAs($student);
        $this->postJson("/api/v1/events/{$event->slug}/register")->assertStatus(201);

        $response = $this->getJson('/api/v1/notifications')->assertOk();

        $this->assertStringContainsString('registration_submitted', json_encode($response->json()));
    }

    // ── Helpers ───────────────────────────────────────────────

    private function event(): array
    {
        $org = Organization::create([
            'name' => 'Tech Org', 'slug' => 'org-' . Str::lower(Str::random(5)),
            'email' => Str::lower(Str::random(8)) . '@example.com',
            'password' => 'Password123', 'status' => Organization::STATUS_APPROVED,
        ]);
        $title = 'Hack ' . Str::random(5);
        $event = Event::create([
            'organization_id' => $org->id, 'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'x', 'type' => Event::TYPE_COMPETITION, 'status' => Event::STATUS_PUBLISHED,
        ]);
        Competition::create(['id' => $event->id, 'participation_type' => 'both', 'min_team_size' => 2, 'max_team_size' => 4]);

        return [$org, $event];
    }

    private function ofKind(object $notifiable, string $kind)
    {
        return $notifiable->notifications()->get()->filter(fn ($n) => ($n->data['kind'] ?? null) === $kind);
    }
}