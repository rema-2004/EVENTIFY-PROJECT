// Student challenge submissions — ChallengeSubmissionController
import { http } from '../http.js'

export const challengeService = {
    list: (params) => http.get('/my/challenge-submissions', params),
    create: (data) => http.post('/my/challenge-submissions', data),
    update: (submissionId, data) => http.patch(`/my/challenge-submissions/${submissionId}`, data),
    remove: (submissionId) => http.delete(`/my/challenge-submissions/${submissionId}`),
}
