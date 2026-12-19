// Student courses, shown on the profile as certificates — CourseController
import { http, fileForm, downloadBlob } from '../http.js'

export const courseService = {
    // ── Courses ───────────────────────────────────────────────
    list: (params) => http.get('/my/courses', params),                          // GET    /my/courses
    create: (data) => http.post('/my/courses', data),                           // POST   /my/courses (FormData when it carries "certificate")
    update: (courseId, data) => http.patch(`/my/courses/${courseId}`, data),    // PATCH  /my/courses/{id}
    remove: (courseId) => http.delete(`/my/courses/${courseId}`),               // DELETE /my/courses/{id}

    // ── Certificate file (field "certificate", private: only its owner, with the token) ──
    uploadCertificate: (courseId, file) =>
        http.post(`/my/courses/${courseId}/certificate`, fileForm('certificate', file)), // POST   /my/courses/{id}/certificate
    downloadCertificate: (courseId) => downloadBlob(`/my/courses/${courseId}/certificate`), // GET    /my/courses/{id}/certificate (file)
    deleteCertificate: (courseId) => http.delete(`/my/courses/${courseId}/certificate`),   // DELETE /my/courses/{id}/certificate
}
