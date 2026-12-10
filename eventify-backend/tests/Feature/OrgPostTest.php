<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\Organization;
use App\Models\Post;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OrgPostTest extends TestCase
{
    use RefreshDatabase;

    private function org(string $status = Organization::STATUS_APPROVED): Organization
    {
        return Organization::create([
            'name' => 'Org ' . Str::random(4),
            'slug' => 'org-' . Str::lower(Str::random(6)),
            'email' => Str::lower(Str::random(8)) . '@example.com',
            'password' => 'Password123',
            'status' => $status,
        ]);
    }

    private function actAs(Organization $org): void
    {
        Sanctum::actingAs($org, ['*'], 'organization');
    }

    private function makeEvent(Organization $org, string $status = Event::STATUS_PUBLISHED, ?string $title = null): Event
    {
        $title ??= 'Event ' . Str::random(5);

        return Event::create([
            'organization_id' => $org->id, 'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'x', 'type' => Event::TYPE_WORKSHOP, 'status' => $status,
            'location' => 'Amman',
            'start_date' => now()->addDays(10), 'end_date' => now()->addDays(11),
        ]);
    }

    private function makePost(Organization $org, array $extra = []): Post
    {
        return Post::create($extra + [
            'organization_id' => $org->id, 'title' => 'Hello', 'body' => 'World', 'type' => Post::TYPE_GENERAL,
        ]);
    }

    // ── Create ────────────────────────────────────────────────

    public function test_an_approved_organization_publishes_a_post_and_the_type_defaults_to_general(): void
    {
        $org = $this->org();
        $this->actAs($org);

        $this->postJson('/api/v1/org/posts', ['title' => 'Big news', 'body' => 'Registration opens Monday.', 'details' => 'More info here.'])
            ->assertStatus(201)
            ->assertJsonPath('data.title', 'Big news')
            ->assertJsonPath('data.type', 'general')
            ->assertJsonPath('data.details', 'More info here.')
            ->assertJsonPath('data.event', null)
            ->assertJsonPath('data.image', null);

        $this->assertDatabaseHas('posts', ['organization_id' => $org->id, 'title' => 'Big news']);
    }

    public function test_every_type_is_accepted_and_unknown_ones_are_refused(): void
    {
        $this->actAs($this->org());

        foreach (['general', 'new_event', 'deadline_reminder', 'results'] as $type) {
            $this->postJson('/api/v1/org/posts', ['title' => 'T', 'body' => 'B', 'type' => $type])
                ->assertStatus(201)->assertJsonPath('data.type', $type);
        }

        $this->postJson('/api/v1/org/posts', ['title' => 'T', 'body' => 'B', 'type' => 'spam'])->assertStatus(422);
    }

    public function test_title_and_body_are_required(): void
    {
        $this->actAs($this->org());

        $this->postJson('/api/v1/org/posts', ['body' => 'B'])->assertStatus(422);
        $this->postJson('/api/v1/org/posts', ['title' => 'T'])->assertStatus(422);
        $this->postJson('/api/v1/org/posts', ['title' => str_repeat('a', 201), 'body' => 'B'])->assertStatus(422);
    }

    public function test_a_post_can_be_created_with_an_image(): void
    {
        Storage::fake('public');
        $this->actAs($this->org());

        $response = $this->post('/api/v1/org/posts', [
            'title' => 'With image', 'body' => 'B',
            'image' => UploadedFile::fake()->image('banner.png'),
        ], ['Accept' => 'application/json'])->assertStatus(201);

        $this->assertNotNull($response->json('data.image'));
        $this->assertCount(1, Storage::disk('public')->files('post-images'));
    }

    public function test_an_organization_that_is_not_approved_cannot_publish(): void
    {
        $this->actAs($this->org(Organization::STATUS_PENDING));

        $this->postJson('/api/v1/org/posts', ['title' => 'T', 'body' => 'B'])->assertStatus(403);
        $this->assertDatabaseCount('posts', 0);
    }

    public function test_guests_and_students_are_refused(): void
    {
        $this->getJson('/api/v1/org/posts')->assertStatus(401);
        $this->postJson('/api/v1/org/posts', ['title' => 'T', 'body' => 'B'])->assertStatus(401);
    }

    // ── Linking an event ──────────────────────────────────────

    public function test_a_post_can_link_one_of_the_organizations_published_events(): void
    {
        $org = $this->org();
        $event = $this->makeEvent($org);
        $this->actAs($org);

        $this->postJson('/api/v1/org/posts', ['title' => 'T', 'body' => 'B', 'type' => 'new_event', 'event_id' => $event->id])
            ->assertStatus(201)
            ->assertJsonPath('data.event.id', $event->id)
            ->assertJsonPath('data.event.slug', $event->slug)
            ->assertJsonPath('data.event.title', $event->title);
    }

    public function test_another_organizations_or_an_unpublished_event_cannot_be_linked(): void
    {
        $org = $this->org();
        $other = $this->org();
        $this->actAs($org);

        $this->postJson('/api/v1/org/posts', ['title' => 'T', 'body' => 'B', 'event_id' => $this->makeEvent($other)->id])->assertStatus(422);
        $this->postJson('/api/v1/org/posts', ['title' => 'T', 'body' => 'B', 'event_id' => $this->makeEvent($org, Event::STATUS_DRAFT)->id])->assertStatus(422);
        $this->postJson('/api/v1/org/posts', ['title' => 'T', 'body' => 'B', 'event_id' => $this->makeEvent($org, Event::STATUS_PENDING_REVIEW)->id])->assertStatus(422);
        $this->postJson('/api/v1/org/posts', ['title' => 'T', 'body' => 'B', 'event_id' => 99999])->assertStatus(422);
    }

    public function test_the_event_choices_are_the_organizations_published_events_with_search(): void
    {
        $org = $this->org();
        $mine = $this->makeEvent($org, Event::STATUS_PUBLISHED, 'Robotics Cup');
        $this->makeEvent($org, Event::STATUS_PUBLISHED, 'Poetry Night');
        $this->makeEvent($org, Event::STATUS_DRAFT, 'Robotics Draft');
        $this->makeEvent($this->org(), Event::STATUS_PUBLISHED, 'Robotics Other');
        $this->actAs($org);

        $this->getJson('/api/v1/org/posts/linkable-events')->assertOk()->assertJsonCount(2, 'data');

        $found = $this->getJson('/api/v1/org/posts/linkable-events?search=robot')->assertOk()->json('data');
        $this->assertSame([$mine->id], collect($found)->pluck('id')->all());
        $this->assertSame(['id', 'title', 'slug'], array_keys($found[0]));
    }

    public function test_a_linked_event_that_is_no_longer_published_shows_as_no_link(): void
    {
        $org = $this->org();
        $event = $this->makeEvent($org);
        $post = $this->makePost($org, ['event_id' => $event->id]);
        $this->actAs($org);

        $this->getJson("/api/v1/org/posts/{$post->id}")->assertJsonPath('data.event.id', $event->id);

        $event->update(['status' => Event::STATUS_REJECTED]);

        $this->getJson("/api/v1/org/posts/{$post->id}")->assertOk()->assertJsonPath('data.event', null);
    }

    // ── Edit ──────────────────────────────────────────────────

    public function test_a_post_can_be_edited_and_the_link_added_changed_and_removed(): void
    {
        $org = $this->org();
        $event = $this->makeEvent($org);
        $post = $this->makePost($org);
        $this->actAs($org);

        $this->patchJson("/api/v1/org/posts/{$post->id}", ['title' => 'New title', 'type' => 'results', 'event_id' => $event->id])
            ->assertOk()
            ->assertJsonPath('data.title', 'New title')
            ->assertJsonPath('data.body', 'World')
            ->assertJsonPath('data.type', 'results')
            ->assertJsonPath('data.event.id', $event->id);

        $this->patchJson("/api/v1/org/posts/{$post->id}", ['event_id' => null])
            ->assertOk()
            ->assertJsonPath('data.event', null)
            ->assertJsonPath('data.title', 'New title');
    }

    public function test_an_edit_cannot_blank_the_required_fields(): void
    {
        $org = $this->org();
        $post = $this->makePost($org);
        $this->actAs($org);

        $this->patchJson("/api/v1/org/posts/{$post->id}", ['title' => ''])->assertStatus(422);
        $this->patchJson("/api/v1/org/posts/{$post->id}", ['body' => ''])->assertStatus(422);
    }

    // ── Image ─────────────────────────────────────────────────

    public function test_the_image_can_be_replaced_and_removed(): void
    {
        Storage::fake('public');
        $org = $this->org();
        $post = $this->makePost($org);
        $this->actAs($org);

        $this->post("/api/v1/org/posts/{$post->id}/image", ['image' => UploadedFile::fake()->image('a.png')], ['Accept' => 'application/json'])->assertOk();
        $first = $post->fresh()->image;
        $this->assertTrue(Storage::disk('public')->exists($first));

        $this->post("/api/v1/org/posts/{$post->id}/image", ['image' => UploadedFile::fake()->image('b.jpg')], ['Accept' => 'application/json'])->assertOk();
        $this->assertFalse(Storage::disk('public')->exists($first));
        $this->assertCount(1, Storage::disk('public')->files('post-images'));

        $this->deleteJson("/api/v1/org/posts/{$post->id}/image")->assertOk()->assertJsonPath('data.image', null);
        $this->assertCount(0, Storage::disk('public')->files('post-images'));
    }

    public function test_the_image_must_be_a_picture(): void
    {
        $org = $this->org();
        $post = $this->makePost($org);
        $this->actAs($org);

        $this->post("/api/v1/org/posts/{$post->id}/image", ['image' => UploadedFile::fake()->create('doc.pdf', 10, 'application/pdf')], ['Accept' => 'application/json'])->assertStatus(422);
        $this->post("/api/v1/org/posts/{$post->id}/image", [], ['Accept' => 'application/json'])->assertStatus(422);
    }

    // ── Delete ────────────────────────────────────────────────

    public function test_deleting_a_post_removes_it_and_its_image(): void
    {
        Storage::fake('public');
        $org = $this->org();
        $post = $this->makePost($org);
        $this->actAs($org);

        $this->post("/api/v1/org/posts/{$post->id}/image", ['image' => UploadedFile::fake()->image('a.png')], ['Accept' => 'application/json'])->assertOk();

        $this->deleteJson("/api/v1/org/posts/{$post->id}")->assertOk();

        $this->assertDatabaseMissing('posts', ['id' => $post->id]);
        $this->assertCount(0, Storage::disk('public')->files('post-images'));
    }

    // ── Ownership and list ────────────────────────────────────

    public function test_an_organization_cannot_see_edit_or_delete_another_organizations_post(): void
    {
        $owner = $this->org();
        $post = $this->makePost($owner);
        $this->actAs($this->org());

        $this->getJson("/api/v1/org/posts/{$post->id}")->assertStatus(404);
        $this->patchJson("/api/v1/org/posts/{$post->id}", ['title' => 'Hacked'])->assertStatus(404);
        $this->deleteJson("/api/v1/org/posts/{$post->id}")->assertStatus(404);
        $this->postJson("/api/v1/org/posts/{$post->id}/image", [])->assertStatus(404);

        $this->assertSame('Hello', $post->fresh()->title);
    }

    public function test_the_list_has_only_my_posts_with_type_and_search_filters(): void
    {
        $org = $this->org();
        $this->makePost($org, ['title' => 'Robotics results', 'type' => 'results']);
        $this->makePost($org, ['title' => 'Deadline soon', 'type' => 'deadline_reminder']);
        $this->makePost($this->org(), ['title' => 'Not mine']);
        $this->actAs($org);

        $this->getJson('/api/v1/org/posts')->assertOk()->assertJsonCount(2, 'data');
        $this->getJson('/api/v1/org/posts?type=results')->assertJsonCount(1, 'data')->assertJsonPath('data.0.title', 'Robotics results');
        $this->getJson('/api/v1/org/posts?search=deadline')->assertJsonCount(1, 'data')->assertJsonPath('data.0.title', 'Deadline soon');
    }
}