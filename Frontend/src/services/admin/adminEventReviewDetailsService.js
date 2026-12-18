// صفحة admin-event-review-details.jsx — EventManagementController
// الراوت /admin/events/:eventId — الـ eventId هو الـ slug (مفتاح الفعالية بالباك)
import { http } from '../http.js'

export const adminEventReviewDetailsService = {
    show: (eventSlug) => http.get(`/admin/events/${eventSlug}`),
    approve: (eventSlug) => http.patch(`/admin/events/${eventSlug}/approve`),
    reject: (eventSlug, data) => http.patch(`/admin/events/${eventSlug}/reject`, data),
}
