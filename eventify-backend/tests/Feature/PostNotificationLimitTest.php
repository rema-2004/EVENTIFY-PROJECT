<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\V1\Organization\PostController;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Organization;
use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\DatabaseNotification;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PostNotificationLimitTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_limit_is_two_notified_posts_a_day(): void
    {
        $this->assertSame(2, PostController::NOTIFIED_POSTS_PER_DAY);
    }

    public function test_only_the_first_two_posts_of_the_day_notify_students(): void
    {
        $org = $this->makeOrg();
        $student = $this->registeredStudent($org);

        Sanctum::actingAs($org, ['*'], 'organization');

        $ids = [];
        foreach (['One', 'Two', 'Three', 'Four'] as $title) {
            $ids[$title] = $this->postJson('/api/v1/org/posts', ['title' => $title, 'body' => 'Body'])
                ->assertStatus(201)
                ->json('data.id');
        }

        $this->assertEqualsCanonicalizing([$ids['One'], $ids['Two']], $this->notifiedPostIds($student));
    }

    public function test_posts_after_the_limit_are_still_published(): void
    {
        $org = $this->makeOrg();
        $this->registeredStudent($org);

        Sanctum::actingAs($org, ['*'], 'organization');

        foreach (['One', 'Two', 'Three'] as $title) {
            $this->postJson('/api/v1/org/posts', ['title' => $title, 'body' => 'Body'])->assertStatus(201);
        }

        $this->assertSame(3, Post::where('organization_id', $org->id)->count());
        $this->getJson('/api/v1/org/posts')->assertOk()->assertJsonCount(3, 'data');
    }

    public function test_deleting_posts_does_not_give_the_organization_more_notifications(): void
    {
        $org = $this->makeOrg();
        $student = $this->registeredStudent($org);

        Sanctum::actingAs($org, ['*'], 'organization');

        $first = $this->postJson('/api/v1/org/posts', ['title' => 'One', 'body' => 'Body'])->json('data.id');
        $second = $this->postJson('/api/v1/org/posts', ['title' => 'Two', 'body' => 'Body'])->json('data.id');

        $this->deleteJson("/api/v1/org/posts/{$first}")->assertOk();
        $this->deleteJson("/api/v1/org/posts/{$second}")->assertOk();

        $third = $this->postJson('/api/v1/org/posts', ['title' => 'Three', 'body' => 'Body'])->assertStatus(201)->json('data.id');

        $this->assertNotContains($third, $this->notifiedPostIds($student));
    }

    public function test_the_count_starts_again_the_next_day(): void
    {
        $org = $this->makeOrg();
        $student = $this->registeredStudent($org);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->postJson('/api/v1/org/posts', ['title' => 'One', 'body' => 'Body'])->assertStatus(201);
        $this->postJson('/api/v1/org/posts', ['title' => 'Two', 'body' => 'Body'])->assertStatus(201);

        // The two notifications were sent yesterday.
        DatabaseNotification::query()->update(['created_at' => now()->subDay()]);

        $next = $this->postJson('/api/v1/org/posts', ['title' => 'Next day', 'body' => 'Body'])->assertStatus(201)->json('data.id');

        $this->assertContains($next, $this->notifiedPostIds($student));
    }

    public function test_the_day_follows_amman_midnight(): void
    {
        $this->travelTo(Carbon::parse('2026-06-15 12:00:00', 'Asia/Amman'));

        $org = $this->makeOrg();
        $student = $this->registeredStudent($org);

        // One notified post just before midnight (yesterday) and one just after (today).
        $this->seedNotification($student, $org, 9001, Carbon::parse('2026-06-14 23:50:00', 'Asia/Amman'));
        $this->seedNotification($student, $org, 9002, Carbon::parse('2026-06-15 00:10:00', 'Asia/Amman'));

        Sanctum::actingAs($org, ['*'], 'organization');

        // Today has one notified post so far, so this one still notifies...
        $second = $this->postJson('/api/v1/org/posts', ['title' => 'Second today', 'body' => 'Body'])->assertStatus(201)->json('data.id');
        // ...and now the limit is reached.
        $third = $this->postJson('/api/v1/org/posts', ['title' => 'Third today', 'body' => 'Body'])->assertStatus(201)->json('data.id');

        $notified = $this->notifiedPostIds($student);
        $this->assertContains($second, $notified);
        $this->assertNotContains($third, $notified);
    }

    public function test_the_limit_is_per_organization(): void
    {
        $busy = $this->makeOrg();
        $quiet = $this->makeOrg();
        $student = $this->registeredStudent($busy);
        EventRegistration::create(['event_id' => $this->makeEvent($quiet)->id, 'user_id' => $student->id, 'status' => 'confirmed']);

        Sanctum::actingAs($busy, ['*'], 'organization');
        foreach (['One', 'Two', 'Three'] as $title) {
            $this->postJson('/api/v1/org/posts', ['title' => $title, 'body' => 'Body'])->assertStatus(201);
        }

        Sanctum::actingAs($quiet, ['*'], 'organization');
        $other = $this->postJson('/api/v1/org/posts', ['title' => 'Quiet org post', 'body' => 'Body'])->assertStatus(201)->json('data.id');

        $this->assertContains($other, $this->notifiedPostIds($student));
        $this->assertCount(3, $this->notifiedPostIds($student));
    }

    public function test_editing_a_post_never_notifies_and_never_counts(): void
    {
        $org = $this->makeOrg();
        $student = $this->registeredStudent($org);

        Sanctum::actingAs($org, ['*'], 'organization');

        $first = $this->postJson('/api/v1/org/posts', ['title' => 'One', 'body' => 'Body'])->json('data.id');

        $this->patchJson("/api/v1/org/posts/{$first}", ['title' => 'Edited one'])->assertOk();
        $this->patchJson("/api/v1/org/posts/{$first}", ['title' => 'Edited again'])->assertOk();

        // Only one post has notified so far, so the second still does.
        $second = $this->postJson('/api/v1/org/posts', ['title' => 'Two', 'body' => 'Body'])->json('data.id');

        $this->assertEqualsCanonicalizing([$first, $second], $this->notifiedPostIds($student));
    }

    public function test_the_response_of_a_post_over_the_limit_is_the_same(): void
    {
        $org = $this->makeOrg();
        $this->registeredStudent($org);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->postJson('/api/v1/org/posts', ['title' => 'One', 'body' => 'Body'])->assertStatus(201);
        $this->postJson('/api/v1/org/posts', ['title' => 'Two', 'body' => 'Body'])->assertStatus(201);

        $this->postJson('/api/v1/org/posts', ['title' => 'Three', 'body' => 'Body'])
            ->assertStatus(201)
            ->assertJsonPath('message', 'Post published')
            ->assertJsonPath('data.title', 'Three');
    }

    public function test_only_pending_and_confirmed_students_are_notified(): void
    {
        $org = $this->makeOrg();
        $event = $this->makeEvent($org);

        $students = [];
        foreach (['pending', 'confirmed', 'rejected', 'cancelled'] as $status) {
            $students[$status] = User::factory()->create();
            EventRegistration::create(['event_id' => $event->id, 'user_id' => $students[$status]->id, 'status' => $status]);
        }

        Sanctum::actingAs($org, ['*'], 'organization');

        $post = $this->postJson('/api/v1/org/posts', ['title' => 'Hello', 'body' => 'Body'])->assertStatus(201)->json('data.id');

        $this->assertContains($post, $this->notifiedPostIds($students['pending']));
        $this->assertContains($post, $this->notifiedPostIds($students['confirmed']));
        $this->assertSame([], $this->notifiedPostIds($students['rejected']));
        $this->assertSame([], $this->notifiedPostIds($students['cancelled']));
    }

    public function test_a_student_rejected_in_one_event_but_active_in_another_is_notified(): void
    {
        $org = $this->makeOrg();
        $student = User::factory()->create();

        EventRegistration::create(['event_id' => $this->makeEvent($org)->id, 'user_id' => $student->id, 'status' => 'rejected']);
        EventRegistration::create(['event_id' => $this->makeEvent($org)->id, 'user_id' => $student->id, 'status' => 'confirmed']);

        Sanctum::actingAs($org, ['*'], 'organization');

        $post = $this->postJson('/api/v1/org/posts', ['title' => 'Hello', 'body' => 'Body'])->assertStatus(201)->json('data.id');

        $this->assertSame([$post], $this->notifiedPostIds($student));
    }

    // ── Helpers ───────────────────────────────────────────────

    /** @return array<int, int> the ids of the posts this student was told about */
    private function notifiedPostIds(User $student): array
    {
        return $student->notifications()->get()
            ->filter(fn ($n) => ($n->data['kind'] ?? null) === 'new_post')
            ->map(fn ($n) => $n->data['post_id'])
            ->values()
            ->all();
    }

    private function seedNotification(User $student, Organization $org, int $postId, Carbon $at): void
    {
        $student->notifications()->create([
            'id' => (string) Str::uuid(),
            'type' => 'App\\Notifications\\PlatformNotification',
            'data' => [
                'kind' => 'new_post',
                'message' => 'Seeded',
                'post_id' => $postId,
                'organization_id' => $org->id,
            ],
            'created_at' => $at,
            'updated_at' => $at,
        ]);
    }

    private function registeredStudent(Organization $org): User
    {
        $student = User::factory()->create();

        EventRegistration::create(['event_id' => $this->makeEvent($org)->id, 'user_id' => $student->id, 'status' => 'confirmed']);

        return $student;
    }

    private function makeOrg(): Organization
    {
        return Organization::create([
            'name' => 'Org ' . Str::random(4),
            'slug' => 'org-' . Str::lower(Str::random(6)),
            'email' => Str::lower(Str::random(8)) . '@example.com',
            'password' => 'Password123',
            'status' => Organization::STATUS_APPROVED,
        ]);
    }

    private function makeEvent(Organization $org): Event
    {
        $title = 'Event ' . Str::random(5);

        return Event::create([
            'organization_id' => $org->id,
            'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'x',
            'type' => Event::TYPE_WORKSHOP,
            'status' => Event::STATUS_PUBLISHED,
            'location' => 'Amman',
            'registration_deadline' => now()->addDays(5),
            'start_date' => now()->addDays(10),
            'end_date' => now()->addDays(11),
        ]);
    }
}