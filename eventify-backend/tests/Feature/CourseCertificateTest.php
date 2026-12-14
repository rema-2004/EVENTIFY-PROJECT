<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\Organization;
use App\Models\User;
use App\Support\AccountDeletion;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CourseCertificateTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        // Certificates live on the private "local" disk.
        Storage::fake('local');
    }

    private function pdf(string $name = 'certificate.pdf', int $kb = 100): UploadedFile
    {
        return UploadedFile::fake()->create($name, $kb, 'application/pdf');
    }

    private function png(string $name = 'certificate.png', int $kb = 100): UploadedFile
    {
        return UploadedFile::fake()->create($name, $kb, 'image/png');
    }

    private function student(): User
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        return $user;
    }

    // ── Creating a course with the file ────────────────────────

    public function test_a_course_can_be_created_with_a_pdf_certificate(): void
    {
        $user = $this->student();

        $response = $this->post('/api/v1/my/courses', [
            'title' => 'Laravel Basics',
            'provider' => 'Udemy',
            'completed_at' => '2026-10-01',
            'certificate' => $this->pdf('laravel.pdf'),
        ], ['Accept' => 'application/json']);

        $response->assertStatus(201)
            ->assertJsonPath('data.title', 'Laravel Basics')
            ->assertJsonPath('data.has_certificate', true)
            ->assertJsonPath('data.certificate_name', 'laravel.pdf')
            ->assertJsonPath('data.certificate_type', 'pdf');

        $course = Course::where('user_id', $user->id)->firstOrFail();

        $this->assertNotNull($course->certificate_path);
        Storage::disk('local')->assertExists($course->certificate_path);
        $this->assertStringStartsWith('certificates/', $course->certificate_path);
    }

    public function test_a_course_can_be_created_with_an_image_certificate(): void
    {
        $this->student();

        $this->post('/api/v1/my/courses', [
            'title' => 'Design Basics',
            'certificate' => $this->png('design.png'),
        ], ['Accept' => 'application/json'])
            ->assertStatus(201)
            ->assertJsonPath('data.has_certificate', true)
            ->assertJsonPath('data.certificate_type', 'image');
    }

    public function test_a_course_without_a_certificate_still_works(): void
    {
        $this->student();

        $this->postJson('/api/v1/my/courses', ['title' => 'No file'])
            ->assertStatus(201)
            ->assertJsonPath('data.has_certificate', false)
            ->assertJsonPath('data.certificate_name', null)
            ->assertJsonPath('data.certificate_type', null)
            ->assertJsonMissingPath('data.certificate_url');
    }

    public function test_the_response_never_shows_the_stored_path(): void
    {
        $this->student();

        $response = $this->post('/api/v1/my/courses', [
            'title' => 'Laravel Basics',
            'certificate' => $this->pdf(),
        ], ['Accept' => 'application/json'])->assertStatus(201);

        $response->assertJsonMissingPath('data.certificate_path');
        $this->assertStringNotContainsString('certificates/', $response->getContent());
    }

    public function test_the_response_gives_the_url_to_download_the_file(): void
    {
        $this->student();

        $response = $this->post('/api/v1/my/courses', [
            'title' => 'Laravel Basics',
            'certificate' => $this->pdf(),
        ], ['Accept' => 'application/json'])->assertStatus(201);

        $id = $response->json('data.id');

        $this->assertStringEndsWith("/api/v1/my/courses/{$id}/certificate", $response->json('data.certificate_url'));
    }

    // ── File rules ─────────────────────────────────────────────

    public function test_a_certificate_of_another_type_is_refused(): void
    {
        $this->student();

        $this->post('/api/v1/my/courses', [
            'title' => 'Laravel Basics',
            'certificate' => UploadedFile::fake()->create('notes.txt', 10, 'text/plain'),
        ], ['Accept' => 'application/json'])
            ->assertStatus(422)
            ->assertJsonPath('success', false);

        $this->assertDatabaseCount('courses', 0);
    }

    public function test_a_script_disguised_as_a_certificate_is_refused(): void
    {
        $this->student();

        $this->post('/api/v1/my/courses', [
            'title' => 'Laravel Basics',
            'certificate' => UploadedFile::fake()->create('virus.php', 10, 'application/x-php'),
        ], ['Accept' => 'application/json'])
            ->assertStatus(422);
    }

    public function test_a_certificate_larger_than_2_mb_is_refused(): void
    {
        $this->student();

        $this->post('/api/v1/my/courses', [
            'title' => 'Laravel Basics',
            'certificate' => $this->pdf('big.pdf', 3000),
        ], ['Accept' => 'application/json'])
            ->assertStatus(422);

        $this->assertDatabaseCount('courses', 0);
    }

    public function test_a_certificate_of_exactly_2_mb_is_accepted(): void
    {
        $this->student();

        $this->post('/api/v1/my/courses', [
            'title' => 'Laravel Basics',
            'certificate' => $this->pdf('limit.pdf', 2048),
        ], ['Accept' => 'application/json'])
            ->assertStatus(201);
    }

    // ── Adding, replacing and removing on an existing course ───

    public function test_a_certificate_can_be_added_to_an_existing_course(): void
    {
        $user = $this->student();
        $course = Course::factory()->create(['user_id' => $user->id]);

        $this->post("/api/v1/my/courses/{$course->id}/certificate", [
            'certificate' => $this->pdf('late.pdf'),
        ], ['Accept' => 'application/json'])
            ->assertOk()
            ->assertJsonPath('data.has_certificate', true)
            ->assertJsonPath('data.certificate_name', 'late.pdf');

        Storage::disk('local')->assertExists($course->fresh()->certificate_path);
    }

    public function test_a_new_certificate_replaces_the_old_file(): void
    {
        $user = $this->student();
        $course = Course::factory()->create(['user_id' => $user->id]);

        $this->post("/api/v1/my/courses/{$course->id}/certificate", [
            'certificate' => $this->pdf('first.pdf'),
        ], ['Accept' => 'application/json'])->assertOk();

        $oldPath = $course->fresh()->certificate_path;

        $this->post("/api/v1/my/courses/{$course->id}/certificate", [
            'certificate' => $this->png('second.png'),
        ], ['Accept' => 'application/json'])
            ->assertOk()
            ->assertJsonPath('data.certificate_name', 'second.png')
            ->assertJsonPath('data.certificate_type', 'image');

        $newPath = $course->fresh()->certificate_path;

        $this->assertNotSame($oldPath, $newPath);
        Storage::disk('local')->assertMissing($oldPath);
        Storage::disk('local')->assertExists($newPath);
    }

    public function test_uploading_without_a_file_is_refused(): void
    {
        $user = $this->student();
        $course = Course::factory()->create(['user_id' => $user->id]);

        $this->postJson("/api/v1/my/courses/{$course->id}/certificate", [])
            ->assertStatus(422)
            ->assertJsonPath('success', false);
    }

    public function test_a_failed_replacement_keeps_the_old_file(): void
    {
        $user = $this->student();
        $course = Course::factory()->create(['user_id' => $user->id]);

        $this->post("/api/v1/my/courses/{$course->id}/certificate", [
            'certificate' => $this->pdf(),
        ], ['Accept' => 'application/json'])->assertOk();

        $path = $course->fresh()->certificate_path;

        $this->post("/api/v1/my/courses/{$course->id}/certificate", [
            'certificate' => UploadedFile::fake()->create('bad.txt', 10, 'text/plain'),
        ], ['Accept' => 'application/json'])->assertStatus(422);

        Storage::disk('local')->assertExists($path);
        $this->assertSame($path, $course->fresh()->certificate_path);
    }

    public function test_the_certificate_can_be_removed_and_the_course_stays(): void
    {
        $user = $this->student();
        $course = Course::factory()->create(['user_id' => $user->id]);

        $this->post("/api/v1/my/courses/{$course->id}/certificate", [
            'certificate' => $this->pdf(),
        ], ['Accept' => 'application/json'])->assertOk();

        $path = $course->fresh()->certificate_path;

        $this->deleteJson("/api/v1/my/courses/{$course->id}/certificate")
            ->assertOk()
            ->assertJsonPath('data.has_certificate', false);

        Storage::disk('local')->assertMissing($path);
        $this->assertDatabaseHas('courses', [
            'id' => $course->id,
            'certificate_path' => null,
            'certificate_original_name' => null,
            'certificate_mime' => null,
        ]);
    }

    // ── Download ───────────────────────────────────────────────

    public function test_the_owner_can_download_the_certificate(): void
    {
        $user = $this->student();
        $course = Course::factory()->create(['user_id' => $user->id]);

        $this->post("/api/v1/my/courses/{$course->id}/certificate", [
            'certificate' => $this->pdf('my-certificate.pdf'),
        ], ['Accept' => 'application/json'])->assertOk();

        $response = $this->get("/api/v1/my/courses/{$course->id}/certificate");

        $response->assertOk();
        $this->assertStringContainsString('my-certificate.pdf', $response->headers->get('content-disposition'));
        $this->assertSame('application/pdf', $response->headers->get('content-type'));
    }

    public function test_downloading_a_course_without_a_certificate_gives_404(): void
    {
        $user = $this->student();
        $course = Course::factory()->create(['user_id' => $user->id]);

        $this->getJson("/api/v1/my/courses/{$course->id}/certificate")
            ->assertStatus(404);
    }

    public function test_a_missing_file_on_the_disk_gives_404_not_a_crash(): void
    {
        $user = $this->student();
        $course = Course::factory()->create(['user_id' => $user->id]);

        $this->post("/api/v1/my/courses/{$course->id}/certificate", [
            'certificate' => $this->pdf(),
        ], ['Accept' => 'application/json'])->assertOk();

        Storage::disk('local')->delete($course->fresh()->certificate_path);

        $this->getJson("/api/v1/my/courses/{$course->id}/certificate")
            ->assertStatus(404);
    }

    // ── Privacy ────────────────────────────────────────────────

    public function test_another_student_cannot_upload_download_or_remove_the_certificate(): void
    {
        $owner = User::factory()->create();
        $course = Course::factory()->create(['user_id' => $owner->id]);

        Sanctum::actingAs($owner);
        $this->post("/api/v1/my/courses/{$course->id}/certificate", [
            'certificate' => $this->pdf(),
        ], ['Accept' => 'application/json'])->assertOk();

        $path = $course->fresh()->certificate_path;

        Sanctum::actingAs(User::factory()->create());

        $this->post("/api/v1/my/courses/{$course->id}/certificate", [
            'certificate' => $this->pdf('intruder.pdf'),
        ], ['Accept' => 'application/json'])->assertStatus(403);

        $this->getJson("/api/v1/my/courses/{$course->id}/certificate")->assertStatus(403);
        $this->deleteJson("/api/v1/my/courses/{$course->id}/certificate")->assertStatus(403);

        Storage::disk('local')->assertExists($path);
        $this->assertSame($path, $course->fresh()->certificate_path);
    }

    public function test_the_certificate_details_are_hidden_from_other_students(): void
    {
        $owner = User::factory()->create();
        $course = Course::factory()->create([
            'user_id' => $owner->id,
            'certificate_path' => 'certificates/secret.pdf',
            'certificate_original_name' => 'secret.pdf',
            'certificate_mime' => 'application/pdf',
        ]);

        // The owner sees it.
        Sanctum::actingAs($owner);
        $this->getJson('/api/v1/my/courses')
            ->assertOk()
            ->assertJsonPath('data.0.has_certificate', true);

        // The resource, shown to someone else, leaves the certificate out.
        Sanctum::actingAs(User::factory()->create());

        $request = \Illuminate\Http\Request::create('/');
        $request->setUserResolver(fn () => User::where('id', '!=', $owner->id)->first());

        $resolved = (new \App\Http\Resources\CourseResource($course))->response($request)->getData(true)['data'];

        $this->assertArrayNotHasKey('has_certificate', $resolved);
        $this->assertArrayNotHasKey('certificate_name', $resolved);
        $this->assertArrayNotHasKey('certificate_url', $resolved);
        $this->assertArrayNotHasKey('certificate_path', $resolved);
        $this->assertArrayHasKey('title', $resolved);
    }

    public function test_guests_cannot_reach_the_certificate_routes(): void
    {
        $course = Course::factory()->create();

        $this->postJson("/api/v1/my/courses/{$course->id}/certificate", [])->assertStatus(401);
        $this->getJson("/api/v1/my/courses/{$course->id}/certificate")->assertStatus(401);
        $this->deleteJson("/api/v1/my/courses/{$course->id}/certificate")->assertStatus(401);
    }

    public function test_an_organization_token_cannot_reach_the_certificate_routes(): void
    {
        $student = User::factory()->create();
        $course = Course::factory()->create(['user_id' => $student->id]);

        $organization = Organization::create([
            'name' => 'Test Organization',
            'slug' => 'test-organization',
            'email' => 'org@example.com',
            'password' => 'Password123',
            'status' => 'approved',
        ]);

        Sanctum::actingAs($organization);

        $this->post("/api/v1/my/courses/{$course->id}/certificate", [
            'certificate' => $this->pdf(),
        ], ['Accept' => 'application/json'])->assertStatus(403);

        $this->getJson("/api/v1/my/courses/{$course->id}/certificate")->assertStatus(403);
        $this->deleteJson("/api/v1/my/courses/{$course->id}/certificate")->assertStatus(403);
    }

    // ── The file goes when the course or the account goes ──────

    public function test_deleting_a_course_deletes_its_certificate_file(): void
    {
        $user = $this->student();
        $course = Course::factory()->create(['user_id' => $user->id]);

        $this->post("/api/v1/my/courses/{$course->id}/certificate", [
            'certificate' => $this->pdf(),
        ], ['Accept' => 'application/json'])->assertOk();

        $path = $course->fresh()->certificate_path;

        $this->deleteJson("/api/v1/my/courses/{$course->id}")->assertOk();

        Storage::disk('local')->assertMissing($path);
        $this->assertDatabaseMissing('courses', ['id' => $course->id]);
    }

    public function test_a_permanently_deleted_account_loses_its_certificates_and_courses(): void
    {
        $user = User::factory()->create();
        $other = User::factory()->create();

        Sanctum::actingAs($user);
        $this->post('/api/v1/my/courses', [
            'title' => 'Mine',
            'certificate' => $this->pdf('mine.pdf'),
        ], ['Accept' => 'application/json'])->assertStatus(201);

        Sanctum::actingAs($other);
        $this->post('/api/v1/my/courses', [
            'title' => 'Theirs',
            'certificate' => $this->pdf('theirs.pdf'),
        ], ['Accept' => 'application/json'])->assertStatus(201);

        $mine = Course::where('user_id', $user->id)->firstOrFail();
        $theirs = Course::where('user_id', $other->id)->firstOrFail();
        $minePath = $mine->certificate_path;
        $theirsPath = $theirs->certificate_path;

        AccountDeletion::purge($user->fresh());

        Storage::disk('local')->assertMissing($minePath);
        $this->assertDatabaseMissing('courses', ['id' => $mine->id]);

        // Nobody else is touched.
        Storage::disk('local')->assertExists($theirsPath);
        $this->assertDatabaseHas('courses', ['id' => $theirs->id]);
    }

    public function test_force_deleting_a_user_removes_the_certificate_files(): void
    {
        $user = User::factory()->create();

        Sanctum::actingAs($user);
        $this->post('/api/v1/my/courses', [
            'title' => 'Mine',
            'certificate' => $this->pdf(),
        ], ['Accept' => 'application/json'])->assertStatus(201);

        $path = Course::where('user_id', $user->id)->firstOrFail()->certificate_path;

        $user->forceDelete();

        Storage::disk('local')->assertMissing($path);
        $this->assertDatabaseCount('courses', 0);
    }
}