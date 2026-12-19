// صفحة admin-users.jsx — UserManagementController
// list: الطلاب والمنظمات مع بعض — role: student | organization، status، search، page (15 بالصفحة)
// التعليق والتفعيل والحذف للطلاب فقط ({user} = رقم الطالب بجدول users)
import { http } from '../http.js'

export const adminUsersService = {
    list: (params) => http.get('/admin/users', params),
    suspend: (userId, data) => http.patch(`/admin/users/${userId}/suspend`, data),
    activate: (userId) => http.patch(`/admin/users/${userId}/activate`),
    remove: (userId, data) => http.delete(`/admin/users/${userId}`, { body: data }),
}
