// Student courses — CourseController
import { http } from '../http.js'

export const courseService = {
    list: (params) => http.get('/my/courses', params),
    create: (data) => http.post('/my/courses', data),
    update: (courseId, data) => http.patch(`/my/courses/${courseId}`, data),
    remove: (courseId) => http.delete(`/my/courses/${courseId}`),
}
