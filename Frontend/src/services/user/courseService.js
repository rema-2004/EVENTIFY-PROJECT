// Student courses, shown on the profile as certificates — CourseController
import { http } from '../http.js'

export const courseService = {
    list: (params) => http.get('/my/courses', params),                          // GET    /my/courses
    create: (data) => http.post('/my/courses', data),                           // POST   /my/courses (FormData when it carries "file")
    update: (courseId, data) => http.patch(`/my/courses/${courseId}`, data),    // PATCH  /my/courses/{id}
    remove: (courseId) => http.delete(`/my/courses/${courseId}`),               // DELETE /my/courses/{id}
}
