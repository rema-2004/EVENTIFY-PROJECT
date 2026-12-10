<?php

namespace Tests\Feature;

use App\Models\Organization;
use App\Models\Post;
use App\Models\SavedPost;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SavedPostTest extends TestCase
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

    private function makePost(Organization $org, string $title = 'Hello'): Post
    {
        return Post::create(['organization_id' => $org->id, 'title' => $title, 'body' => 'World', 'type' => Post::TYPE_GENERAL]);
    }

    public function test_a_student_saves_and_unsaves_a_post(): void
    {
        $post = $this->makePost($this->org());
        $student = User::factory()->create();
        Sanctum::actingAs($student);

        $this->postJson("/api/v1/posts/{$post->id}/save")
            ->assertStatus(201)
            ->assertJsonPath('data.post.id', $post->id)
            ->assertJsonPath('data.post.is_saved', true);

        $this->assertDatabaseHas('saved_posts', ['user_id' => $student->id, 'post_id' => $post->id]);

        $this->deleteJson("/api/v1/posts/{$post->id}/save")->assertOk();
        $this->assertDatabaseMissing('saved_posts', ['user_id' => $student->id, 'post_id' => $post->id]);
    }

    public function test_saving_twice_or_removing_what_is_not_saved_is_refused(): void
    {
        $post = $this->makePost($this->org());
        Sanctum::actingAs(User::factory()->create());

        $this->deleteJson("/api/v1/posts/{$post->id}/save")->assertStatus(422);

        $this->postJson("/api/v1/posts/{$post->id}/save")->assertStatus(201);
        $this->postJson("/api/v1/posts/{$post->id}/save")->assertStatus(422);
        $this->assertSame(1, SavedPost::count());
    }

    public function test_a_post_of_an_organization_that_is_not_approved_cannot_be_saved(): void
    {
        $post = $this->makePost($this->org(Organization::STATUS_SUSPENDED));
        Sanctum::actingAs(User::factory()->create());

        $this->postJson("/api/v1/posts/{$post->id}/save")->assertStatus(404);
        $this->assertSame(0, SavedPost::count());
    }

    public function test_the_saved_list_is_mine_newest_saved_first_and_paginated(): void
    {
        $org = $this->org();
        $first = $this->makePost($org, 'First');
        $second = $this->makePost($org, 'Second');
        $other = $this->makePost($org, 'Not mine');
        $me = User::factory()->create();
        $someone = User::factory()->create();

        SavedPost::create(['user_id' => $me->id, 'post_id' => $first->id]);
        SavedPost::create(['user_id' => $me->id, 'post_id' => $second->id]);
        SavedPost::create(['user_id' => $someone->id, 'post_id' => $other->id]);

        Sanctum::actingAs($me);

        $response = $this->getJson('/api/v1/my/saved-posts')->assertOk()->assertJsonCount(2, 'data');
        $this->assertSame(['Second', 'First'], collect($response->json('data'))->pluck('post.title')->all());
        $this->assertTrue($response->json('data.0.post.is_saved'));
        $this->assertNotNull($response->json('data.0.saved_at'));
        $this->assertSame($org->name, $response->json('data.0.post.organization.name'));
        $this->assertArrayHasKey('meta', $response->json());
    }

    public function test_saved_posts_of_an_organization_that_stopped_being_approved_are_left_out(): void
    {
        $org = $this->org();
        $post = $this->makePost($org);
        $me = User::factory()->create();
        SavedPost::create(['user_id' => $me->id, 'post_id' => $post->id]);
        Sanctum::actingAs($me);

        $this->getJson('/api/v1/my/saved-posts')->assertJsonCount(1, 'data');

        $org->update(['status' => Organization::STATUS_SUSPENDED]);

        $this->getJson('/api/v1/my/saved-posts')->assertJsonCount(0, 'data');
    }

    public function test_the_feed_and_the_single_post_say_whether_i_saved_it(): void
    {
        $org = $this->org();
        $saved = $this->makePost($org, 'Saved one');
        $unsaved = $this->makePost($org, 'Unsaved one');
        $me = User::factory()->create();
        $someone = User::factory()->create();
        SavedPost::create(['user_id' => $me->id, 'post_id' => $saved->id]);
        SavedPost::create(['user_id' => $someone->id, 'post_id' => $unsaved->id]);

        Sanctum::actingAs($me);

        $flags = collect($this->getJson('/api/v1/posts')->json('data'))->pluck('is_saved', 'title')->all();
        $this->assertEquals(['Saved one' => true, 'Unsaved one' => false], $flags);

        $this->getJson("/api/v1/posts/{$saved->id}")->assertJsonPath('data.is_saved', true);
        $this->getJson("/api/v1/posts/{$unsaved->id}")->assertJsonPath('data.is_saved', false);
        $this->getJson("/api/v1/organizations/{$org->slug}/posts")->assertJsonPath('data.0.is_saved', fn ($v) => is_bool($v));
    }

    public function test_deleting_a_post_removes_it_from_everyones_saved_list(): void
    {
        $post = $this->makePost($this->org());
        $me = User::factory()->create();
        SavedPost::create(['user_id' => $me->id, 'post_id' => $post->id]);

        $post->delete();

        $this->assertSame(0, SavedPost::count());
    }

    public function test_guests_are_refused(): void
    {
        $post = $this->makePost($this->org());

        $this->postJson("/api/v1/posts/{$post->id}/save")->assertStatus(401);
        $this->deleteJson("/api/v1/posts/{$post->id}/save")->assertStatus(401);
        $this->getJson('/api/v1/my/saved-posts')->assertStatus(401);
    }
}