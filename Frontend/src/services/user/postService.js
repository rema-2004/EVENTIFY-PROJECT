// Organizations' posts as students read them — PostController, SavedPostController
import { http } from '../http.js'

export const postService = {
    // ?type=general|new_event|deadline_reminder|results &search= &organization={slug} &page= &per_page=
    list: (params) => http.get('/posts', params),
    show: (postId) => http.get(`/posts/${postId}`),
    forOrganization: (slug, params) => http.get(`/organizations/${encodeURIComponent(slug)}/posts`, params),

    save: (postId) => http.post(`/posts/${postId}/save`),
    unsave: (postId) => http.delete(`/posts/${postId}/save`),
    saved: (params) => http.get('/my/saved-posts', params),
}
