// صفحة admin-reports.jsx — ReportManagementController (التقارير مشتركة بين كل الأدمنز)
// list: search (الاسم)، type، sort (date/name/type)، direction، page، per_page — meta.summary للكرتين
// create: name، type، period_type، start_date/end_date (للمخصص)، format (pdf/excel) — بيرجع snapshot
// show: التقرير مع snapshot (الأرقام زي ما انحسبت وقت الإنشاء) — rename: الاسم بس
import { http } from '../http.js'

export const adminReportsService = {
    list: (params) => http.get('/admin/reports', params),
    show: (id) => http.get(`/admin/reports/${id}`),
    create: (data) => http.post('/admin/reports', data),
    rename: (id, name) => http.patch(`/admin/reports/${id}`, { name }),
    remove: (id) => http.delete(`/admin/reports/${id}`),
}
