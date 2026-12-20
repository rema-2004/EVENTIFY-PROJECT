// Organization applicants (individual registrations) — ApplicantController
import { http, downloadBlob } from '../http.js'

export const applicantService = {
    listApplicants: (eventSlug, params) => http.get(`/org/events/${eventSlug}/registrations`, params),
    approveApplicant: (eventSlug, registrationId) =>
        http.patch(`/org/events/${eventSlug}/registrations/${registrationId}/approve`),
    rejectApplicant: (eventSlug, registrationId, data) =>
        http.patch(`/org/events/${eventSlug}/registrations/${registrationId}/reject`, data),
    // Downloads the applicant's CV file (PDF or Word): GET /org/events/{event}/applicants/{user}/cv.
    downloadApplicantCv: (eventSlug, userId) =>
        downloadBlob(`/org/events/${eventSlug}/applicants/${userId}/cv`),
}
