// The organization's own posts — Organization\PostController
// Posts go live as soon as they are saved (no admin review); only an approved organization may write.
import { fileForm, http } from '../http.js'

export const orgPostService = {
    // ?type=general|new_event|deadline_reminder|results &search= &page=  (15 per page, newest first)
    list: (params) => http.get('/org/posts', params),
    show: (postId) => http.get(`/org/posts/${postId}`),
    // "Link to event" choices: this organization's published events { id, title, slug } (20 at most)
    linkableEvents: (params) => http.get('/org/posts/linkable-events', params),

    // { type, title, body, details?, event_id? } as JSON, or FormData when it carries "image"
    create: (data) => http.post('/org/posts', data),
    // Only the fields that changed; event_id: null removes the link. The image has its own routes.
    update: (postId, data) => http.patch(`/org/posts/${postId}`, data),
    remove: (postId) => http.delete(`/org/posts/${postId}`),

    uploadImage: (postId, file) => http.post(`/org/posts/${postId}/image`, fileForm('image', file)),
    deleteImage: (postId) => http.delete(`/org/posts/${postId}/image`),
}
