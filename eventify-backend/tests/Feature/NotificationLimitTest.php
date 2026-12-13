<?php

namespace Tests\Feature;

use App\Models\Organization;
use App\Models\User;
use App\Notifications\PlatformNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\DatabaseNotification;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class NotificationLimitTest extends TestCase
{
    use RefreshDatabase;

    private const LIMIT = 70;

    public function test_the_limit_is_seventy(): void
    {
        $this->assertSame(70, PlatformNotification::MAX_PER_ACCOUNT);
    }

    public function test_nothing_is_deleted_below_the_limit(): void
    {
        $student = User::factory()->create();

        for ($i = 1; $i <= 5; $i++) {
            PlatformNotification::send($student, 'test_kind', "Message {$i}");
        }

        $this->assertSame(5, $this->countFor($student));
    }

    public function test_a_new_notification_pushes_out_the_oldest_one(): void
    {
        $student = User::factory()->create();
        $this->seedNotifications($student, self::LIMIT);

        PlatformNotification::send($student, 'newest_kind', 'The newest one');

        $this->assertSame(self::LIMIT, $this->countFor($student));
        $this->assertFalse($this->hasSeed($student, 1), 'the oldest was kept');
        $this->assertTrue($this->hasSeed($student, 2));
        $this->assertTrue($this->hasSeed($student, self::LIMIT));
        $this->assertSame(1, $this->kindCount($student, 'newest_kind'));
    }

    public function test_a_burst_of_notifications_stays_at_the_limit(): void
    {
        $student = User::factory()->create();

        for ($i = 1; $i <= self::LIMIT + 8; $i++) {
            PlatformNotification::send($student, 'burst_kind', "Message {$i}");
        }

        $this->assertSame(self::LIMIT, $this->countFor($student));
    }

    public function test_the_limit_is_per_account(): void
    {
        $full = User::factory()->create();
        $other = User::factory()->create();

        $this->seedNotifications($full, self::LIMIT);
        $this->seedNotifications($other, 3);

        PlatformNotification::send($full, 'newest_kind', 'For the full one');

        $this->assertSame(self::LIMIT, $this->countFor($full));
        $this->assertSame(3, $this->countFor($other));
    }

    public function test_it_works_for_organizations_and_admins_too(): void
    {
        $org = $this->makeOrganization();
        $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);

        $this->seedNotifications($org, self::LIMIT);
        $this->seedNotifications($admin, self::LIMIT);

        PlatformNotification::send($org, 'newest_kind', 'For the organization');
        PlatformNotification::send($admin, 'newest_kind', 'For the admin');

        foreach ([$org, $admin] as $account) {
            $this->assertSame(self::LIMIT, $this->countFor($account));
            $this->assertFalse($this->hasSeed($account, 1));
            $this->assertSame(1, $this->kindCount($account, 'newest_kind'));
        }
    }

    public function test_notifications_sent_to_all_admins_are_limited_for_each(): void
    {
        $first = User::factory()->create(['role' => User::ROLE_ADMIN]);
        $second = User::factory()->create(['role' => User::ROLE_ADMIN]);

        $this->seedNotifications($first, self::LIMIT);

        PlatformNotification::sendToAdmins('admin_kind', 'Something waits for review');

        $this->assertSame(self::LIMIT, $this->countFor($first));
        $this->assertFalse($this->hasSeed($first, 1));
        $this->assertSame(1, $this->countFor($second));
    }

    public function test_the_oldest_goes_first_even_when_it_was_never_read(): void
    {
        $student = User::factory()->create();
        $this->seedNotifications($student, self::LIMIT);

        // The oldest is unread; a newer one has been read.
        $student->notifications()->get()
            ->first(fn ($row) => ($row->data['n'] ?? null) === 5)
            ->markAsRead();

        PlatformNotification::send($student, 'newest_kind', 'The newest one');

        $this->assertFalse($this->hasSeed($student, 1));
        $this->assertTrue($this->hasSeed($student, 5));
    }

    public function test_the_notification_list_shows_the_newest_and_a_correct_unread_count(): void
    {
        $student = User::factory()->create();
        $this->seedNotifications($student, self::LIMIT);

        PlatformNotification::send($student, 'newest_kind', 'The newest one');

        Sanctum::actingAs($student);
        $response = $this->getJson('/api/v1/notifications')->assertOk();

        $response->assertJsonPath('meta.total', self::LIMIT)
            ->assertJsonPath('meta.unread_count', self::LIMIT);

        $response->assertJsonPath('data.0.kind', 'newest_kind');
    }

    public function test_a_failed_trim_never_breaks_the_action_that_sent_the_notification(): void
    {
        $student = User::factory()->create();

        // No error even for a missing account.
        PlatformNotification::send(null, 'any_kind', 'Nobody there');
        PlatformNotification::send($student, 'any_kind', 'Fine');

        $this->assertSame(1, $this->countFor($student));
    }

    /** n = 1 is the oldest, n = $count the newest, all unread. */
    private function seedNotifications(object $account, int $count): void
    {
        for ($n = 1; $n <= $count; $n++) {
            $at = now()->subMinutes($count - $n + 10);

            $account->notifications()->create([
                'id' => (string) Str::uuid(),
                'type' => PlatformNotification::class,
                'data' => ['kind' => 'seed_kind', 'message' => "Seed {$n}", 'n' => $n],
                'created_at' => $at,
                'updated_at' => $at,
            ]);
        }
    }

    private function hasSeed(object $account, int $n): bool
    {
        return $account->notifications()->get()->contains(fn ($row) => ($row->data['n'] ?? null) === $n);
    }

    private function countFor(object $account): int
    {
        return $account->notifications()->count();
    }

    private function kindCount(object $account, string $kind): int
    {
        return $account->notifications()->get()->filter(fn ($row) => ($row->data['kind'] ?? null) === $kind)->count();
    }

    private function makeOrganization(): Organization
    {
        return Organization::create([
            'name' => 'Org ' . Str::random(5),
            'slug' => 'org-' . Str::lower(Str::random(6)),
            'email' => Str::lower(Str::random(8)) . '@example.com',
            'password' => 'Password123',
            'status' => Organization::STATUS_APPROVED,
        ]);
    }
}