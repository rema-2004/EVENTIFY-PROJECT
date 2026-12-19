// صفحة admin-verify-organizations.jsx — OrganizationManagementController
import { http, downloadBlob } from '../http.js'

export const adminVerifyOrganizationsService = {
    list: (params) => http.get('/admin/organizations', params),
    show: (orgId) => http.get(`/admin/organizations/${orgId}`),
    downloadLicense: (orgId) => downloadBlob(`/admin/organizations/${orgId}/license`),
    approve: (orgId) => http.patch(`/admin/organizations/${orgId}/approve`),
    reject: (orgId, data) => http.patch(`/admin/organizations/${orgId}/reject`, data),
}
