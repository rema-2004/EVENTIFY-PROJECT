// Organization teams review — TeamReviewController
import { http } from '../http.js'

export const teamService = {
    listTeams: (eventSlug, params) => http.get(`/org/events/${eventSlug}/teams`, params),
    approveTeam: (eventSlug, teamId) => http.patch(`/org/events/${eventSlug}/teams/${teamId}/approve`),
    rejectTeam: (eventSlug, teamId, data) => http.patch(`/org/events/${eventSlug}/teams/${teamId}/reject`, data),
}
