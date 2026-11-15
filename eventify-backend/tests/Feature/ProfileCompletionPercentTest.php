<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ProfileCompletionPercentTest extends TestCase
{
    use RefreshDatabase;

    public function test_profile_completion_grows_as_the_parts_are_filled(): void
    {
        Storage::fake('public');
        Storage::fake('local');
        Sanctum::actingAs(User::factory()->create());

        // 6 of the 8 parts: headline, location, about, skills, interests, experience.
        $this->patchJson('/api/v1/profile', [
            'headline' => 'Computer Science Student',
            'location' => 'Amman, Jordan',
            'about' => 'I love building things.',
            'skills' => ['Laravel', 'React'],
            'interests' => ['AI', 'Web'],
            'experience' => [['title' => 'Intern', 'organization' => 'Acme', 'period' => '2025', 'description' => 'Worked on APIs']],
        ])->assertOk()->assertJsonPath('data.profile_completion', 75);

        // 7 of 8: the picture (87.5 rounds up to 88).
        $this->postJson('/api/v1/profile/avatar', ['image' => UploadedFile::fake()->image('me.jpg')])
            ->assertOk()
            ->assertJsonPath('data.profile_completion', 88);

        // The cover is not one of the 8 parts, so the number stays.
        $this->postJson('/api/v1/profile/cover', ['image' => UploadedFile::fake()->image('cover.jpg')])
            ->assertOk()
            ->assertJsonPath('data.profile_completion', 88);

        // 8 of 8: the CV.
        $this->postJson('/api/v1/profile/cv', ['cv' => UploadedFile::fake()->create('my-cv.pdf', 100, 'application/pdf')])
            ->assertOk()
            ->assertJsonPath('data.profile_completion', 100);

        // Removing the CV takes it back to 88.
        $this->deleteJson('/api/v1/profile/cv')
            ->assertOk()
            ->assertJsonPath('data.profile_completion', 88);
    }
}