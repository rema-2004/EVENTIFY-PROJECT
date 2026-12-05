<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class StudentMajorCityTest extends TestCase
{
    use RefreshDatabase;

    public function test_major_and_city_are_saved_and_shown_with_labels(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        $this->patchJson('/api/v1/profile', ['major' => 'it', 'city' => 'irbid'])
            ->assertOk()
            ->assertJsonPath('data.major', 'it')
            ->assertJsonPath('data.major_label', 'تكنولوجيا المعلومات والبرمجة')
            ->assertJsonPath('data.city', 'irbid')
            ->assertJsonPath('data.city_label', 'إربد');

        $this->assertSame('it', $user->fresh()->major);
        $this->assertSame('irbid', $user->fresh()->city);

        $this->getJson('/api/v1/me')
            ->assertOk()
            ->assertJsonPath('data.major', 'it')
            ->assertJsonPath('data.city', 'irbid');
    }

    public function test_existing_users_show_unspecified(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->getJson('/api/v1/me')
            ->assertOk()
            ->assertJsonPath('data.major', null)
            ->assertJsonPath('data.major_label', 'غير محدد')
            ->assertJsonPath('data.city', null)
            ->assertJsonPath('data.city_label', 'غير محدد');
    }

    public function test_values_outside_the_lists_are_refused(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->patchJson('/api/v1/profile', ['major' => 'astronomy'])->assertStatus(422);
        $this->patchJson('/api/v1/profile', ['city' => 'Paris'])->assertStatus(422);
    }

    public function test_major_and_city_can_be_cleared_and_are_kept_when_not_sent(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        $this->patchJson('/api/v1/profile', ['major' => 'design', 'city' => 'aqaba'])->assertOk();

        $this->patchJson('/api/v1/profile', ['headline' => 'Dev'])->assertOk();
        $this->assertSame('design', $user->fresh()->major);
        $this->assertSame('aqaba', $user->fresh()->city);

        $this->patchJson('/api/v1/profile', ['major' => null, 'city' => null])->assertOk();
        $this->assertNull($user->fresh()->major);
        $this->assertNull($user->fresh()->city);
    }
}