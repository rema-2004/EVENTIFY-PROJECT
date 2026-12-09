// Organization events — Organization\EventController
// Events are addressed by their slug (Laravel route key), e.g. "demo-react-workshop".
import { http, toFormData } from '../http.js'

// Event payloads may carry cover_image (File) → send as multipart.
// toFormData drops null values, so a field cleared in the same save as a new cover
// would be ignored: send it as an empty string (Laravel turns '' back into null).
const eventBody = (data) => {
    if (data instanceof FormData || !(data?.cover_image instanceof File)) return data
    const form = toFormData(data)
    Object.entries(data).forEach(([key, value]) => {
        if (value === null) form.append(key, '')
    })
    return form
}

export const eventService = {
    listEvents: (params) => http.get('/org/events', params),
    showEvent: (eventSlug) => http.get(`/org/events/${eventSlug}`),
    createEvent: (data) => http.post('/org/events', eventBody(data)),
    updateEvent: (eventSlug, data) => http.patch(`/org/events/${eventSlug}`, eventBody(data)),
    deleteEvent: (eventSlug) => http.delete(`/org/events/${eventSlug}`),
    // Cancels a published event: PATCH /org/events/{slug}/cancel (no body).
    // (the backend route is requested — until it exists the call answers 404/405).
    cancelEvent: (eventSlug) => http.patch(`/org/events/${eventSlug}/cancel`),
}
