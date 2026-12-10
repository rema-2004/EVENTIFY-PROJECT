<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\PostResource;
use App\Models\Organization;
use App\Models\Post;
use App\Models\SavedPost;
use App\Traits\ApiResponse;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

/**
 * What signed-in students read: posts of approved organizations, newest
 * first. A post disappears from here if its organization stops being approved.
 */
class PostController extends Controller
{
    use ApiResponse;

    private const DEFAULT_PER_PAGE = 15;
    private const MAX_PER_PAGE = 50;

    /**
     * GET /api/v1/posts?type=results&search=hack&organization=acme&page=2&per_page=15
     */
    public function index(Request $request): JsonResponse
    {
        $query = $this->visible();

        if ($slug = $request->query('organization')) {
            $query->whereHas('organization', fn (Builder $org) => $org->where('slug', $slug));
        }

        return $this->paginated($query, $request);
    }

    /**
     * GET /api/v1/organizations/{slug}/posts?type=&search=&page=&per_page=
     * One organization's posts, for its public page.
     */
    public function forOrganization(Request $request, string $slug): JsonResponse
    {
        $organization = Organization::where('slug', $slug)
            ->where('status', Organization::STATUS_APPROVED)
            ->first();

        if (! $organization) {
            return $this->error('Organization not found.', 404);
        }

        return $this->paginated($this->visible()->where('organization_id', $organization->id), $request);
    }

    /** GET /api/v1/posts/{post} */
    public function show(Post $post): JsonResponse
    {
        $post->load(['organization', 'event.competition']);

        if (! $post->organization?->isApproved()) {
            return $this->error('Post not found.', 404);
        }

        $this->markSaved(collect([$post]));

        return $this->success(new PostResource($post));
    }

    private function visible(): Builder
    {
        return Post::query()
            ->whereHas('organization', fn (Builder $org) => $org->where('status', Organization::STATUS_APPROVED));
    }

    private function paginated(Builder $query, Request $request): JsonResponse
    {
        $perPage = min(max((int) $request->query('per_page', self::DEFAULT_PER_PAGE), 1), self::MAX_PER_PAGE);

        $posts = $query
            ->filter($request->only(['type', 'search']))
            ->with(['organization', 'event.competition'])
            ->latest()
            ->latest('id')
            ->paginate($perPage);

        $this->markSaved($posts->getCollection());

        $posts->through(fn (Post $post) => new PostResource($post));

        return $this->successWithPagination($posts, 'Posts retrieved');
    }

    /**
     * Adds "is_saved" to each post, with one query for the whole page.
     *
     * @param  \Illuminate\Support\Collection<int, Post>  $posts
     */
    private function markSaved($posts): void
    {
        $saved = SavedPost::where('user_id', Auth::id())
            ->whereIn('post_id', $posts->pluck('id'))
            ->pluck('post_id')
            ->flip();

        foreach ($posts as $post) {
            $post->setAttribute('is_saved', $saved->has($post->id));
        }
    }
}