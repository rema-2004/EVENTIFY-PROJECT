// صفحة admin-users.jsx — UserManagementController & OrganizationManagementController
// list: الطلاب والمنظمات مع بعض — role: student | organization، status، search، page (15 بالصفحة)
// التعليق والتفعيل والحذف يدعم الطلاب (/admin/users/{id}) والمنظمات (/admin/organizations/{id})
import { http } from '../http.js'

const base = (role) => (role === 'organization' ? '/admin/organizations' : '/admin/users')

export const adminUsersService = {
    list: (params) => http.get('/admin/users', params),
    suspend: (id, data, role) => http.patch(`${base(role)}/${id}/suspend`, data),
    activate: (id, role) => http.patch(`${base(role)}/${id}/activate`),
    remove: (id, data, role) => http.delete(`${base(role)}/${id}`, { body: data }),
}
