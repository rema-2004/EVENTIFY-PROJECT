// Public events + student registration / saving — EventController,
// EventRegistrationController, SavedOpportunityController
// Events are addressed by their slug (Laravel route key), e.g. "demo-react-workshop".
import { http } from '../http.js'

export const eventService = {
    list: (params) => http.get('/events', params),
    show: (eventSlug) => http.get(`/events/${eventSlug}`),

    register: (eventSlug, data) => http.post(`/events/${eventSlug}/register`, data),
    cancelRegistration: (eventSlug) => http.delete(`/events/${eventSlug}/register`),
    myRegistrations: (params) => http.get('/my/registrations', params),

    save: (eventSlug) => http.post(`/events/${eventSlug}/save`),
    unsave: (eventSlug) => http.delete(`/events/${eventSlug}/save`),
    // Counts one share (public route, 5 requests/minute). Answers { data: { shares_count } }.
    share: (eventSlug) => http.post(`/events/${eventSlug}/share`),
    savedOpportunities: (params) => http.get('/my/saved-opportunities', params),
}
