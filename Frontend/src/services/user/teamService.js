// Competition teams — TeamController, TeamMembershipController, TeamInvitationController
// Events are addressed by their slug (Laravel route key), e.g. "demo-react-workshop".
import { http } from '../http.js'

export const teamService = {
    // ── Team ──────────────────────────────────────────────────
    listForEvent: (eventSlug, params) => http.get(`/events/${eventSlug}/teams`, params), // GET  /events/{slug}/teams (teams looking for members)
    create: (eventSlug, data) => http.post(`/events/${eventSlug}/teams`, data),          // POST /events/{slug}/teams
    show: (teamId) => http.get(`/teams/${teamId}`),                                      // GET  /teams/{id}
    submit: (teamId) => http.post(`/teams/${teamId}/submit`),                            // POST /teams/{id}/submit (to the organization)
    transferLeadership: (teamId, data) => http.patch(`/teams/${teamId}/leader`, data),   // PATCH /teams/{id}/leader

    // ── Join requests (a student asks, the leader answers) ────
    join: (teamId, data) => http.post(`/teams/${teamId}/join`, data),                    // POST   /teams/{id}/join
    cancelJoin: (teamId) => http.delete(`/teams/${teamId}/join`),                        // DELETE /teams/{id}/join
    joinRequests: (teamId) => http.get(`/teams/${teamId}/requests`),                     // GET    /teams/{id}/requests
    respondToRequest: (teamId, memberId, data) => http.patch(`/teams/${teamId}/requests/${memberId}`, data), // PATCH /teams/{id}/requests/{member}

    // ── Looking for members ───────────────────────────────────
    // One published vacancy { role, skills[], description? } turns "looking for members" on;
    // removing it turns it off. setRecruiting is the plain on/off switch (no page uses it:
    // the vacancy covers both).
    setVacancy: (teamId, data) => http.put(`/teams/${teamId}/vacancy`, data),            // PUT    /teams/{id}/vacancy
    clearVacancy: (teamId) => http.delete(`/teams/${teamId}/vacancy`),                   // DELETE /teams/{id}/vacancy
    setRecruiting: (teamId, data) => http.patch(`/teams/${teamId}/recruiting`, data),    // PATCH  /teams/{id}/recruiting

    // ── Invitations: leader side ──────────────────────────────
    // Find students (?name= at least 2 letters, or ?email= exact), list, send, cancel.
    candidates: (teamId, params) => http.get(`/teams/${teamId}/candidates`, params),     // GET    /teams/{id}/candidates
    invitations: (teamId) => http.get(`/teams/${teamId}/invitations`),                   // GET    /teams/{id}/invitations
    invite: (teamId, data) => http.post(`/teams/${teamId}/invitations`, data),           // POST   /teams/{id}/invitations  { user_id } or { email }
    cancelInvitation: (teamId, invitationId) => http.delete(`/teams/${teamId}/invitations/${invitationId}`), // DELETE /teams/{id}/invitations/{inv}

    // ── Invitations: invited student side ─────────────────────
    myInvitations: () => http.get('/my/invitations'),                                    // GET  /my/invitations (pending, sent to me)
    acceptInvitation: (invitationId) => http.post(`/invitations/${invitationId}/accept`), // POST /invitations/{id}/accept
    rejectInvitation: (invitationId) => http.post(`/invitations/${invitationId}/reject`), // POST /invitations/{id}/reject
}
