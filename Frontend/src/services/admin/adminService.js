// Admin panel — OrganizationManagementController, EventManagementController,
// UserManagementController, AuditLogController
// Events are addressed by their slug (Laravel route key), e.g. "demo-react-workshop".
import { http, downloadBlob } from '../http.js'

export const adminService = {
    // Organizations
    listOrganizations: (params) => http.get('/admin/organizations', params),
    showOrganization: (orgId) => http.get(`/admin/organizations/${orgId}`),
    downloadOrganizationLicense: (orgId) => downloadBlob(`/admin/organizations/${orgId}/license`),
    approveOrganization: (orgId) => http.patch(`/admin/organizations/${orgId}/approve`),
    rejectOrganization: (orgId, data) => http.patch(`/admin/organizations/${orgId}/reject`, data),

    // Events
    listEvents: (params) => http.get('/admin/events', params),
    showEvent: (eventSlug) => http.get(`/admin/events/${eventSlug}`),
    approveEvent: (eventSlug) => http.patch(`/admin/events/${eventSlug}/approve`),
    rejectEvent: (eventSlug, data) => http.patch(`/admin/events/${eventSlug}/reject`, data),

    // Users
    listUsers: (params) => http.get('/admin/users', params),
    suspendUser: (userId, data) => http.patch(`/admin/users/${userId}/suspend`, data),
    banUser: (userId, data) => http.patch(`/admin/users/${userId}/ban`, data),
    activateUser: (userId) => http.patch(`/admin/users/${userId}/activate`),
    deleteUser: (userId, data) => http.delete(`/admin/users/${userId}`, { body: data }),

    // Audit log
    listAuditLogs: (params) => http.get('/admin/audit-logs', params),
    auditLogSummary: (params) => http.get('/admin/audit-logs/summary', params),
    exportAuditLogs: (params) => downloadBlob('/admin/audit-logs/export', params),
}
