// Student challenge submissions, shown on the profile as projects — ChallengeSubmissionController
import { http } from '../http.js'

export const challengeService = {
    list: (params) => http.get('/my/challenge-submissions', params),                                    // GET    /my/challenge-submissions
    create: (data) => http.post('/my/challenge-submissions', data),                                     // POST   /my/challenge-submissions
    update: (submissionId, data) => http.patch(`/my/challenge-submissions/${submissionId}`, data),      // PATCH  /my/challenge-submissions/{id}
    remove: (submissionId) => http.delete(`/my/challenge-submissions/${submissionId}`),                 // DELETE /my/challenge-submissions/{id}
}
