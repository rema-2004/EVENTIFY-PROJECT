// صفحة admin-audit-log.jsx — AuditLogController
// list: type، role، status، location، sensitive، from، to (YYYY-MM-DD بتوقيت عمّان)، search،
//       page، per_page (10/20/50/100)، sort (date/actor/action/type/status)، direction (asc/desc)
// summary: الأرقام الأربعة فوق (على كل السجل، ما بتتأثر بالفلاتر)
import { http, downloadBlob } from '../http.js'

export const adminAuditLogService = {
    list: (params) => http.get('/admin/audit-logs', params),
    summary: () => http.get('/admin/audit-logs/summary'),
    // export: نفس فلاتر القائمة بدون صفحات، ملف CSV (آخر 5000 عملية)
    exportCsv: (params) => downloadBlob('/admin/audit-logs/export', params),
}
