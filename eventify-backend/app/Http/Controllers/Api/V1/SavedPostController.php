<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\SavedPostResource;
use App\Models\Organization;
use App\Models\Post;
use App\Models\SavedPost;
use App\Traits\ApiResponse;
use App\Traits\ResolvesStudent;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;

/**
 * Saving posts, the same way events are saved. The saved posts are listed
 * apart from the saved events; both carry "saved_at" so the page can show
 * them together.
 */
class SavedPostController extends Controller
{
    use ApiResponse;
    use ResolvesStudent;

    /**
     * GET /api/v1/my/saved-posts
     * The student's saved posts, most recently saved first. A post whose
     * organization is no longer approved is left out.
     */
    public function index(): JsonResponse
    {
        $user = $this->student();

        if (! $user) {
            return $this->notStudent();
        }

        $saved = SavedPost::where('user_id', $user->id)
            ->whereHas('post.organization', fn (Builder $org) => $org->where('status', Organization::STATUS_APPROVED))
            ->with(['post.organization', 'post.event.competition'])
            ->latest('id')
            ->paginate(15);

        $saved->through(function (SavedPost $item) {
            $item->post->setAttribute('is_saved', true);

            return new SavedPostResource($item);
        });

        return $this->successWithPagination($saved, 'Your saved posts retrieved');
    }

    /** POST /api/v1/posts/{post}/save */
    public function store(Post $post): JsonResponse
    {
        $user = $this->student();

        if (! $user) {
            return $this->notStudent();
        }

        $post->load(['organization', 'event.competition']);

        // Same generic answer as the public post page.
        if (! $post->organization?->isApproved()) {
            return $this->error('Post not found.', 404);
        }

        $saved = SavedPost::firstOrCreate(['user_id' => $user->id, 'post_id' => $post->id]);

        if (! $saved->wasRecentlyCreated) {
            return $this->error('You have already saved this post.', 422);
        }

        $post->setAttribute('is_saved', true);

        return $this->success(new SavedPostResource($saved->setRelation('post', $post)), 'Post saved', 201);
    }

    /** DELETE /api/v1/posts/{post}/save */
    public function destroy(Post $post): JsonResponse
    {
        $user = $this->student();

        if (! $user) {
            return $this->notStudent();
        }

        $saved = SavedPost::where('user_id', $user->id)->where('post_id', $post->id)->first();

        if (! $saved) {
            return $this->error('This post is not in your saved list.', 422);
        }

        $saved->delete();

        return $this->success(null, 'Post removed from saved list');
    }

    private function notStudent(): JsonResponse
    {
        return $this->error('Only student accounts can save posts.', 403);
    }
}