<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\Organization;
use App\Models\User;
use App\Notifications\PlatformNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminNotificationTest extends TestCase
{
    use RefreshDatabase;

    private function admin(string $status = User::STATUS_ACTIVE): User
    {
        return User::factory()->create(['role' => User::ROLE_ADMIN, 'status' => $status]);
    }

    private function org(): Organization
    {
        return Organization::create([
            'name' => 'Review Org',
            'slug' => 'review-org',
            'email' => 'review@example.com',
            'password' => 'Password123',
            'status' => Organization::STATUS_APPROVED,
        ]);
    }

    private function event(Organization $org, string $status): Event
    {
        $title = 'Event ' . Str::random(6);

        return Event::create([
            'organization_id' => $org->id,
            'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(4)),
            'description' => 'A test event.',
            'type' => Event::TYPE_WORKSHOP,
            'status' => $status,
            'start_date' => now()->addDays(10),
            'end_date' => now()->addDays(11),
            'registration_start_date' => now()->addDay(),
            'registration_deadline' => now()->addDays(5),
            'location' => 'Amman',
            'capacity' => 50,
        ]);
    }

    /** What the edit form always sends when the event goes to review. */
    private const REVIEW_FIELDS = ['location' => 'Amman', 'capacity' => 50];

    private function kinds(User $user): array
    {
        return $user->notifications()->get()->map(fn ($n) => $n->data['kind'] ?? null)->all();
    }

    // -- The routes ------------------------------------------------

    public function test_an_admin_reads_and_marks_their_notifications(): void
    {
        $admin = $this->admin();
        PlatformNotification::send($admin, 'event_submitted_for_review', 'First', ['event_title' => 'A']);
        PlatformNotification::send($admin, 'organization_verification_submitted', 'Second');

        Sanctum::actingAs($admin);

        $list = $this->getJson('/api/v1/admin/notifications')->assertOk();
        $list->assertJsonPath('meta.total', 2)->assertJsonPath('meta.unread_count', 2);

        $id = $list->json('data.0.id');
        $this->patchJson("/api/v1/admin/notifications/{$id}/read")->assertOk()->assertJsonPath('data.is_read', true);
        $this->getJson('/api/v1/admin/notifications?unread=1')->assertOk()->assertJsonPath('meta.total', 1);

        $this->patchJson('/api/v1/admin/notifications/read-all')->assertOk();
        $this->getJson('/api/v1/admin/notifications')->assertOk()->assertJsonPath('meta.unread_count', 0);
    }

    public function test_the_admin_list_can_be_filtered_by_kind(): void
    {
        $admin = $this->admin();
        PlatformNotification::send($admin, 'event_submitted_for_review', 'One');
        PlatformNotification::send($admin, 'organization_verification_submitted', 'Two');

        Sanctum::actingAs($admin);

        $this->getJson('/api/v1/admin/notifications?kind=event_submitted_for_review')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.kind', 'event_submitted_for_review');
    }

    public function test_only_an_admin_can_use_the_admin_notification_routes(): void
    {
        $this->getJson('/api/v1/admin/notifications')->assertStatus(401);

        Sanctum::actingAs(User::factory()->create(['role' => User::ROLE_USER]));
        $this->getJson('/api/v1/admin/notifications')->assertStatus(403);
    }

    public function test_an_admin_cannot_mark_another_admins_notification(): void
    {
        $other = $this->admin();
        PlatformNotification::send($other, 'event_submitted_for_review', 'Private');
        $id = $other->notifications()->first()->id;

        Sanctum::actingAs($this->admin());
        $this->patchJson("/api/v1/admin/notifications/{$id}/read")->assertStatus(404);
    }

    // -- Who is told -----------------------------------------------

    public function test_only_active_admins_are_told(): void
    {
        $one = $this->admin();
        $two = $this->admin();
        $suspended = $this->admin(User::STATUS_SUSPENDED);
        $student = User::factory()->create(['role' => User::ROLE_USER]);

        PlatformNotification::sendToAdmins('event_submitted_for_review', 'Something waits');

        $this->assertSame(['event_submitted_for_review'], $this->kinds($one));
        $this->assertSame(['event_submitted_for_review'], $this->kinds($two));
        $this->assertSame([], $this->kinds($suspended));
        $this->assertSame([], $this->kinds($student));
    }

    // -- Events sent for review ------------------------------------

    public function test_sending_a_draft_for_review_tells_the_admins(): void
    {
        $admin = $this->admin();
        $org = $this->org();
        $draft = $this->event($org, Event::STATUS_DRAFT);

        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$draft->slug}", ['action' => 'submit'] + self::REVIEW_FIELDS)->assertOk();

        $this->assertSame(Event::STATUS_PENDING_REVIEW, $draft->fresh()->status);
        $this->assertSame(['event_submitted_for_review'], $this->kinds($admin));

        $note = $admin->notifications()->first()->data;
        $this->assertSame($draft->id, $note['event_id']);
        $this->assertSame('Review Org', $note['organization_name']);
        $this->assertFalse($note['is_resubmission']);
    }

    public function test_a_rejected_event_sent_again_tells_the_admins_it_is_a_resubmission(): void
    {
        $admin = $this->admin();
        $org = $this->org();
        $rejected = $this->event($org, Event::STATUS_REJECTED);

        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$rejected->slug}", ['description' => 'Fixed as asked.'] + self::REVIEW_FIELDS)->assertOk();

        $this->assertSame(Event::STATUS_PENDING_REVIEW, $rejected->fresh()->status);
        $this->assertTrue($admin->notifications()->first()->data['is_resubmission']);
    }

    public function test_saving_a_draft_or_editing_a_pending_event_tells_nobody(): void
    {
        $admin = $this->admin();
        $org = $this->org();
        $draft = $this->event($org, Event::STATUS_DRAFT);
        $pending = $this->event($org, Event::STATUS_PENDING_REVIEW);

        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$draft->slug}", ['action' => 'draft', 'title' => 'New draft title'])->assertOk();
        $this->patchJson("/api/v1/org/events/{$pending->slug}", ['description' => 'More details.'] + self::REVIEW_FIELDS)->assertOk();

        $this->assertSame([], $this->kinds($admin));
    }

    // -- Verification request --------------------------------------

    public function test_an_organization_sending_its_verification_request_tells_the_admins(): void
    {
        Storage::fake('local');
        $admin = $this->admin();

        $token = $this->postJson('/api/v1/org/register', [
            'name' => 'New Org',
            'email' => 'new-org@example.com',
            'password' => 'Password123',
            'password_confirmation' => 'Password123',
        ])->assertStatus(201)->json('data.token');

        $this->withHeader('Authorization', 'Bearer ' . $token)
            ->post('/api/v1/org/verification', [
                'type' => 'Company',
                'description' => 'We run tech events.',
                'website' => 'https://example.com',
                'city' => 'Amman',
                'country' => 'Jordan',
                'representative_name' => 'Sara Ahmad',
                'representative_title' => 'Manager',
                'representative_phone' => '+962790000000',
                'confirm_authority' => true,
                'confirm_accuracy' => true,
                'document' => UploadedFile::fake()->create('license.pdf', 100, 'application/pdf'),
            ], ['Accept' => 'application/json'])
            ->assertOk();

        $this->assertSame(['organization_verification_submitted'], $this->kinds($admin));

        $note = $admin->notifications()->first()->data;
        $this->assertSame('New Org', $note['organization_name']);
        $this->assertFalse($note['is_reapplication']);
    }
}