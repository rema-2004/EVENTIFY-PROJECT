// صفحة admin-events.jsx — EventManagementController
// الفعالية بتنعنون بالـ slug (مفتاح الراوت بالباك)
import { http } from '../http.js'

export const adminEventsService = {
    list: (params) => http.get('/admin/events', params),
    approve: (eventSlug) => http.patch(`/admin/events/${eventSlug}/approve`),
    reject: (eventSlug, data) => http.patch(`/admin/events/${eventSlug}/reject`, data),
}
