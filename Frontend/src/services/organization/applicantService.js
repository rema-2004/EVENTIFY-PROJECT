// Organization applicants (individual registrations) — ApplicantController
import { http } from '../http.js'

export const applicantService = {
    listApplicants: (eventSlug, params) => http.get(`/org/events/${eventSlug}/registrations`, params),
    approveApplicant: (eventSlug, registrationId) =>
        http.patch(`/org/events/${eventSlug}/registrations/${registrationId}/approve`),
    rejectApplicant: (eventSlug, registrationId, data) =>
        http.patch(`/org/events/${eventSlug}/registrations/${registrationId}/reject`, data),
}
