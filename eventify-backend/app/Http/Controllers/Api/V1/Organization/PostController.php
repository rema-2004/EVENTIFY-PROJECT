<?php

namespace App\Http\Controllers\Api\V1\Organization;

use App\Http\Controllers\Controller;
use App\Http\Requests\Organization\PostRequest;
use App\Http\Resources\PostResource;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Organization;
use App\Models\Post;
use App\Models\User;
use App\Notifications\PlatformNotification;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Notifications\DatabaseNotification;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;

/**
 * The organization's own posts. They go live as soon as they are saved
 * (no admin review) and only an approved organization may write them.
 */
class PostController extends Controller
{
    use ApiResponse;

    /**
     * An organization may publish as many posts as it likes, but only the
     * first posts of each day (Amman time) send a notification to students.
     */
    public const NOTIFIED_POSTS_PER_DAY = 2;

    /**
     * GET /api/v1/org/posts?type=results&search=hack
     * Only this organization's posts, newest first.
     */
    public function index(Request $request): JsonResponse
    {
        $posts = Post::where('organization_id', $this->organization()->id)
            ->filter($request->only(['type', 'search']))
            ->with('event.competition')
            ->latest()
            ->latest('id')
            ->paginate(15);

        $posts->through(fn (Post $post) => new PostResource($post));

        return $this->successWithPagination($posts, 'Your posts retrieved');
    }

    /**
     * GET /api/v1/org/posts/linkable-events?search=hack
     * The choices for "link to an event": this organization's published events.
     */
    public function linkableEvents(Request $request): JsonResponse
    {
        $events = Event::published()
            ->where('organization_id', $this->organization()->id)
            ->when(
                trim((string) $request->query('search', '')) !== '',
                fn ($q) => $q->where('title', 'like', '%' . addcslashes(trim((string) $request->query('search')), '%_\\') . '%')
            )
            ->latest()
            ->limit(20)
            ->get(['id', 'title', 'slug']);

        return $this->success($events, 'Events retrieved');
    }

    /** GET /api/v1/org/posts/{post} */
    public function show(Post $post): JsonResponse
    {
        if ($error = $this->ensureOwner($post)) {
            return $error;
        }

        return $this->success(new PostResource($post->load('event.competition')));
    }

    /**
     * POST /api/v1/org/posts   (JSON, or multipart when sending "image")
     */
    public function store(PostRequest $request): JsonResponse
    {
        $organization = $this->organization();

        if ($error = $this->ensureApproved($organization)) {
            return $error;
        }

        $data = $request->safe()->except('image');
        $data['organization_id'] = $organization->id;
        $data['type'] = $data['type'] ?? Post::TYPE_GENERAL;

        if ($request->hasFile('image')) {
            $data['image'] = $request->file('image')->store('post-images', 'public');
        }

        $post = Post::create($data);

        $this->notifyStudents($post, $organization);

        return $this->success(new PostResource($post->load('event.competition')), 'Post published', 201);
    }

    /**
     * PATCH /api/v1/org/posts/{post}   (JSON: only the fields that changed)
     * Send "event_id": null to remove the link. The image has its own routes.
     */
    public function update(PostRequest $request, Post $post): JsonResponse
    {
        if ($error = $this->ensureOwner($post)) {
            return $error;
        }

        if ($error = $this->ensureApproved($this->organization())) {
            return $error;
        }

        $post->update($request->safe()->except('image'));

        return $this->success(new PostResource($post->refresh()->load('event.competition')), 'Post updated');
    }

    /** DELETE /api/v1/org/posts/{post} */
    public function destroy(Post $post): JsonResponse
    {
        if ($error = $this->ensureOwner($post)) {
            return $error;
        }

        $this->deleteFile($post->image);
        $post->delete();

        return $this->success(null, 'Post deleted');
    }

    /** POST /api/v1/org/posts/{post}/image   (multipart, field "image") */
    public function uploadImage(Request $request, Post $post): JsonResponse
    {
        if ($error = $this->ensureOwner($post)) {
            return $error;
        }

        if ($error = $this->ensureApproved($this->organization())) {
            return $error;
        }

        $validator = Validator::make($request->all(), [
            'image' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ], [
            'image.required' => 'Please choose an image.',
            'image.image' => 'The file must be an image.',
            'image.mimes' => 'The image must be a JPG, PNG or WEBP file.',
            'image.max' => 'The image must not be larger than 5 MB.',
        ]);

        if ($validator->fails()) {
            return $this->validationError($validator->errors());
        }

        $old = $post->image;

        $post->update(['image' => $request->file('image')->store('post-images', 'public')]);

        $this->deleteFile($old);

        return $this->success(new PostResource($post->load('event.competition')), 'Image saved');
    }

    /** DELETE /api/v1/org/posts/{post}/image */
    public function deleteImage(Post $post): JsonResponse
    {
        if ($error = $this->ensureOwner($post)) {
            return $error;
        }

        $old = $post->image;

        $post->update(['image' => null]);

        $this->deleteFile($old);

        return $this->success(new PostResource($post->load('event.competition')), 'Image removed');
    }

    /**
     * Tells the students who are registered (pending or confirmed) for any
     * of this organization's events about the new post. Students whose
     * registration was rejected or cancelled are not told. Only active
     * student accounts are told.
     */
    private function notifyStudents(Post $post, Organization $organization): void
    {
        if ($this->dailyNotificationLimitReached($organization)) {
            return;
        }

        User::where('role', User::ROLE_USER)
            ->where('status', User::STATUS_ACTIVE)
            ->whereNull('deletion_scheduled_at')
            ->whereHas('registrations', fn ($q) => $q
                ->whereIn('status', [EventRegistration::STATUS_PENDING, EventRegistration::STATUS_CONFIRMED])
                ->whereHas('event', fn ($e) => $e->where('organization_id', $organization->id)))
            ->chunkById(200, function ($students) use ($post, $organization) {
                foreach ($students as $student) {
                    PlatformNotification::send(
                        $student,
                        'new_post',
                        "{$organization->name} published a new post: \"{$post->title}\"",
                        [
                            'post_id' => $post->id,
                            'organization_id' => $organization->id,
                            'organization_name' => $organization->name,
                            'organization_slug' => $organization->slug,
                            'post_title' => $post->title,
                        ],
                    );
                }
            });
    }

    /**
     * True when this organization has already notified students about
     * NOTIFIED_POSTS_PER_DAY different posts today. It counts the
     * notifications that were really sent, not the posts, because a post
     * can be deleted afterwards and the limit must not reset when it is.
     */
    private function dailyNotificationLimitReached(Organization $organization): bool
    {
        $notified = [];

        $today = DatabaseNotification::query()
            ->where('data->kind', 'new_post')
            ->where('data->organization_id', $organization->id)
            ->where('created_at', '>=', now()->startOfDay())
            ->select('data')
            ->cursor();

        foreach ($today as $notification) {
            $notified[$notification->data['post_id'] ?? 0] = true;

            if (count($notified) >= self::NOTIFIED_POSTS_PER_DAY) {
                return true;
            }
        }

        return false;
    }

    /** Someone else's post looks like a post that does not exist. */
    private function ensureOwner(Post $post): ?JsonResponse
    {
        if ($post->organization_id !== $this->organization()->id) {
            return $this->error('Post not found.', 404);
        }

        return null;
    }

    private function ensureApproved(Organization $organization): ?JsonResponse
    {
        if (! $organization->isApproved()) {
            return $this->error('Your organization must be approved by an admin before you can publish posts.', 403);
        }

        return null;
    }

    private function organization(): Organization
    {
        /** @var Organization $organization */
        $organization = Auth::guard('organization')->user();

        return $organization;
    }

    private function deleteFile(?string $path): void
    {
        if ($path && Storage::disk('public')->exists($path)) {
            Storage::disk('public')->delete($path);
        }
    }
}