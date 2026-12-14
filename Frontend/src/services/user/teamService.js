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

    // Looking for members: one published vacancy { role, skills[], description? }, or just on/off.
    setVacancy: (teamId, data) => http.put(`/teams/${teamId}/vacancy`, data),
    clearVacancy: (teamId) => http.delete(`/teams/${teamId}/vacancy`),
    setRecruiting: (teamId, data) => http.patch(`/teams/${teamId}/recruiting`, data),

    // Invitations — TeamInvitationController
    // Leader side: find students (?name= at least 2 letters, or ?email= exact), list, send, cancel.
    candidates: (teamId, params) => http.get(`/teams/${teamId}/candidates`, params),
    invitations: (teamId) => http.get(`/teams/${teamId}/invitations`),
    invite: (teamId, data) => http.post(`/teams/${teamId}/invitations`, data), // { user_id } or { email }
    cancelInvitation: (teamId, invitationId) => http.delete(`/teams/${teamId}/invitations/${invitationId}`),
    // Student side: pending invitations sent to me, accept / decline.
    myInvitations: () => http.get('/my/invitations'),
    acceptInvitation: (invitationId) => http.post(`/invitations/${invitationId}/accept`),
    rejectInvitation: (invitationId) => http.post(`/invitations/${invitationId}/reject`),
}
