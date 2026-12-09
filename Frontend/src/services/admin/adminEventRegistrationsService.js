// صفحة admin-event-registrations.jsx — EventManagementController@registrations
// الفعالية بتنعنون بالـ slug (مفتاح الراوت بالباك)
import { http } from '../http.js'

export const adminEventRegistrationsService = {
    show: (eventSlug) => http.get(`/admin/events/${eventSlug}`),
    list: (eventSlug, params) => http.get(`/admin/events/${eventSlug}/registrations`, params),
}
