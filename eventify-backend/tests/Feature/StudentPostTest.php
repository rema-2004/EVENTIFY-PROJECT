<?php

namespace Tests\Feature;

use App\Models\Competition;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Organization;
use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class StudentPostTest extends TestCase
{
    use RefreshDatabase;

    private function org(string $status = Organization::STATUS_APPROVED, array $extra = []): Organization
    {
        return Organization::create($extra + [
            'name' => 'Org ' . Str::random(4),
            'slug' => 'org-' . Str::lower(Str::random(6)),
            'email' => Str::lower(Str::random(8)) . '@example.com',
            'password' => 'Password123',
            'status' => $status,
        ]);
    }

    private function makePost(Organization $org, array $extra = []): Post
    {
        return Post::create($extra + ['organization_id' => $org->id, 'title' => 'Hello', 'body' => 'World', 'type' => Post::TYPE_GENERAL]);
    }

    private function makeEvent(Organization $org, bool $competition = false): Event
    {
        $title = 'Event ' . Str::random(5);
        $event = Event::create([
            'organization_id' => $org->id, 'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'x', 'type' => $competition ? Event::TYPE_COMPETITION : Event::TYPE_WORKSHOP,
            'status' => Event::STATUS_PUBLISHED, 'location' => 'Amman',
            'registration_deadline' => now()->addDays(5),
            'start_date' => now()->addDays(10), 'end_date' => now()->addDays(11),
        ]);

        if ($competition) {
            Competition::create(['id' => $event->id, 'participation_type' => 'both', 'min_team_size' => 2, 'max_team_size' => 4, 'prize' => '10,000 USD']);
        }

        return $event;
    }

    // ── Feed ──────────────────────────────────────────────────

    public function test_the_feed_shows_posts_of_approved_organizations_newest_first(): void
    {
        $a = $this->org();
        $b = $this->org();
        $old = $this->makePost($a, ['title' => 'Old']);
        $old->forceFill(['created_at' => now()->subDay()])->save();
        $this->makePost($b, ['title' => 'New']);

        Sanctum::actingAs(User::factory()->create());

        $response = $this->getJson('/api/v1/posts')->assertOk()->assertJsonCount(2, 'data');

        $this->assertSame(['New', 'Old'], collect($response->json('data'))->pluck('title')->all());
        $this->assertSame($b->name, $response->json('data.0.organization.name'));
        $this->assertTrue($response->json('data.0.organization.is_verified'));
        $this->assertArrayNotHasKey('email', $response->json('data.0.organization'));
    }

    public function test_posts_of_organizations_that_are_not_approved_are_hidden(): void
    {
        $this->makePost($this->org(Organization::STATUS_SUSPENDED), ['title' => 'Suspended org']);
        $this->makePost($this->org(Organization::STATUS_PENDING), ['title' => 'Pending org']);
        $visible = $this->makePost($this->org(), ['title' => 'Visible']);

        Sanctum::actingAs(User::factory()->create());

        $titles = collect($this->getJson('/api/v1/posts')->json('data'))->pluck('title')->all();
        $this->assertSame(['Visible'], $titles);

        $hidden = Post::where('title', 'Suspended org')->first();
        $this->getJson("/api/v1/posts/{$hidden->id}")->assertStatus(404);
        $this->getJson("/api/v1/posts/{$visible->id}")->assertOk();
    }

    public function test_the_feed_filters_by_type_search_and_organization(): void
    {
        $a = $this->org();
        $b = $this->org();
        $this->makePost($a, ['title' => 'Robotics results', 'type' => 'results']);
        $this->makePost($a, ['title' => 'Deadline soon', 'type' => 'deadline_reminder']);
        $this->makePost($b, ['title' => 'Other org post', 'body' => 'about robotics']);

        Sanctum::actingAs(User::factory()->create());

        $this->getJson('/api/v1/posts?type=results')->assertJsonCount(1, 'data')->assertJsonPath('data.0.title', 'Robotics results');
        $this->getJson('/api/v1/posts?search=robotics')->assertJsonCount(2, 'data');
        $this->getJson("/api/v1/posts?organization={$a->slug}")->assertJsonCount(2, 'data');
        $this->getJson('/api/v1/posts?type=nonsense')->assertJsonCount(3, 'data'); // an unknown type is ignored
    }

    public function test_the_feed_is_paginated_and_per_page_is_capped(): void
    {
        $org = $this->org();
        foreach (range(1, 20) as $i) {
            $this->makePost($org, ['title' => "Post {$i}"]);
        }

        Sanctum::actingAs(User::factory()->create());

        $first = $this->getJson('/api/v1/posts')->assertOk();
        $this->assertCount(15, $first->json('data'));

        $this->getJson('/api/v1/posts?page=2')->assertJsonCount(5, 'data');
        $this->getJson('/api/v1/posts?per_page=5')->assertJsonCount(5, 'data');
        $this->getJson('/api/v1/posts?per_page=9999')->assertJsonCount(20, 'data');
    }

    public function test_guests_are_refused(): void
    {
        $post = $this->makePost($this->org());

        $this->getJson('/api/v1/posts')->assertStatus(401);
        $this->getJson("/api/v1/posts/{$post->id}")->assertStatus(401);
    }

    // ── Linked event ──────────────────────────────────────────

    public function test_the_linked_event_carries_what_the_card_needs(): void
    {
        $org = $this->org();
        $event = $this->makeEvent($org, competition: true);
        $this->makePost($org, ['event_id' => $event->id, 'type' => 'new_event']);

        Sanctum::actingAs(User::factory()->create());

        $this->getJson('/api/v1/posts')
            ->assertOk()
            ->assertJsonPath('data.0.event.slug', $event->slug)
            ->assertJsonPath('data.0.event.title', $event->title)
            ->assertJsonPath('data.0.event.type', 'competition')
            ->assertJsonPath('data.0.event.prize', '10,000 USD')
            ->assertJsonStructure(['data' => [['event' => ['registration_deadline']]]]);
    }

    public function test_a_workshop_link_has_no_prize(): void
    {
        $org = $this->org();
        $this->makePost($org, ['event_id' => $this->makeEvent($org)->id]);

        Sanctum::actingAs(User::factory()->create());

        $this->getJson('/api/v1/posts')->assertJsonPath('data.0.event.prize', null);
    }

    // ── One organization ──────────────────────────────────────

    public function test_an_organizations_page_lists_only_its_posts_with_pagination(): void
    {
        $org = $this->org();
        $other = $this->org();
        foreach (range(1, 3) as $i) {
            $this->makePost($org, ['title' => "Mine {$i}"]);
        }
        $this->makePost($other, ['title' => 'Not mine']);

        Sanctum::actingAs(User::factory()->create());

        $this->getJson("/api/v1/organizations/{$org->slug}/posts")->assertOk()->assertJsonCount(3, 'data');
        $this->getJson("/api/v1/organizations/{$org->slug}/posts?per_page=2")->assertJsonCount(2, 'data');
        $this->getJson('/api/v1/organizations/no-such-org/posts')->assertStatus(404);

        $suspended = $this->org(Organization::STATUS_SUSPENDED);
        $this->getJson("/api/v1/organizations/{$suspended->slug}/posts")->assertStatus(404);
    }

    // ── Notification ──────────────────────────────────────────

    public function test_students_registered_for_the_organizations_events_are_told_about_a_new_post(): void
    {
        $org = $this->org();
        $event = $this->makeEvent($org);

        $registered = User::factory()->create();
        $cancelled = User::factory()->create();
        $stranger = User::factory()->create();
        $banned = User::factory()->create(['status' => User::STATUS_BANNED]);
        $otherOrgStudent = User::factory()->create();

        EventRegistration::create(['event_id' => $event->id, 'user_id' => $registered->id, 'status' => 'confirmed']);
        EventRegistration::create(['event_id' => $event->id, 'user_id' => $cancelled->id, 'status' => 'cancelled']);
        EventRegistration::create(['event_id' => $event->id, 'user_id' => $banned->id, 'status' => 'confirmed']);
        EventRegistration::create(['event_id' => $this->makeEvent($this->org())->id, 'user_id' => $otherOrgStudent->id, 'status' => 'confirmed']);

        Sanctum::actingAs($org, ['*'], 'organization');
        $postId = $this->postJson('/api/v1/org/posts', ['title' => 'Big news', 'body' => 'B'])->assertStatus(201)->json('data.id');

        $note = fn (User $u) => $u->notifications()->get()->first(fn ($n) => ($n->data['kind'] ?? null) === 'new_post');

        $this->assertNotNull($note($registered));
        $this->assertSame($postId, $note($registered)->data['post_id']);
        $this->assertSame($org->name, $note($registered)->data['organization_name']);
        $this->assertNull($note($cancelled));
        $this->assertNull($note($stranger));
        $this->assertNull($note($banned));
        $this->assertNull($note($otherOrgStudent));

        // Editing a post does not notify again.
        $this->patchJson("/api/v1/org/posts/{$postId}", ['title' => 'Edited'])->assertOk();
        $this->assertSame(1, $registered->notifications()->get()->filter(fn ($n) => ($n->data['kind'] ?? null) === 'new_post')->count());
    }
}