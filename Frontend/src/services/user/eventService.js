// Opportunities (events) as the student uses them — EventController, EventRegistrationController,
// SavedOpportunityController, EventShareController
// Events are addressed by their slug (Laravel route key), e.g. "demo-react-workshop".
import { http } from '../http.js'

export const eventService = {
    // ── Browse ────────────────────────────────────────────────
    list: (params) => http.get('/events', params),                      // GET  /events?type=&search=&page=
    show: (eventSlug) => http.get(`/events/${eventSlug}`),              // GET  /events/{slug}

    // ── Register / withdraw ───────────────────────────────────
    register: (eventSlug, data) => http.post(`/events/${eventSlug}/register`, data),   // POST   /events/{slug}/register
    cancelRegistration: (eventSlug) => http.delete(`/events/${eventSlug}/register`),   // DELETE /events/{slug}/register
    myRegistrations: (params) => http.get('/my/registrations', params),               // GET    /my/registrations

    // ── Save for later ────────────────────────────────────────
    save: (eventSlug) => http.post(`/events/${eventSlug}/save`),         // POST   /events/{slug}/save
    unsave: (eventSlug) => http.delete(`/events/${eventSlug}/save`),     // DELETE /events/{slug}/save
    savedOpportunities: (params) => http.get('/my/saved-opportunities', params), // GET /my/saved-opportunities

    // ── Share ─────────────────────────────────────────────────
    // Counts one share (public route, 5 requests/minute). Answers { data: { shares_count } }.
    share: (eventSlug) => http.post(`/events/${eventSlug}/share`),       // POST /events/{slug}/share
}
