// Competition teams — TeamController, TeamMembershipController
// Events are addressed by their slug (Laravel route key), e.g. "demo-react-workshop".
import { http } from '../http.js'

export const teamService = {
    listForEvent: (eventSlug, params) => http.get(`/events/${eventSlug}/teams`, params),
    create: (eventSlug, data) => http.post(`/events/${eventSlug}/teams`, data),
    show: (teamId) => http.get(`/teams/${teamId}`),
    submit: (teamId) => http.post(`/teams/${teamId}/submit`),
    transferLeadership: (teamId, data) => http.patch(`/teams/${teamId}/leader`, data),

    join: (teamId, data) => http.post(`/teams/${teamId}/join`, data),
    cancelJoin: (teamId) => http.delete(`/teams/${teamId}/join`),
    joinRequests: (teamId) => http.get(`/teams/${teamId}/requests`),
    respondToRequest: (teamId, memberId, data) => http.patch(`/teams/${teamId}/requests/${memberId}`, data),
}
