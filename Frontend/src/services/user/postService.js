// Organizations' posts as students read them — PostController, SavedPostController
// The organization's own posts (write side) are in services/organization/postService.js
import { http } from '../http.js'

export const postService = {
    // ── Read ──────────────────────────────────────────────────
    // ?type=general|new_event|deadline_reminder|results &search= &organization={slug} &page= &per_page=
    list: (params) => http.get('/posts', params),                        // GET /posts
    show: (postId) => http.get(`/posts/${postId}`),                      // GET /posts/{id} (a shared post link)
    // One organization's posts. No page uses it: the posts page filters with list({ organization }).
    forOrganization: (slug, params) => http.get(`/organizations/${encodeURIComponent(slug)}/posts`, params), // GET /organizations/{slug}/posts

    // ── Save for later ────────────────────────────────────────
    save: (postId) => http.post(`/posts/${postId}/save`),                // POST   /posts/{id}/save
    unsave: (postId) => http.delete(`/posts/${postId}/save`),            // DELETE /posts/{id}/save
    saved: (params) => http.get('/my/saved-posts', params),              // GET    /my/saved-posts
}
