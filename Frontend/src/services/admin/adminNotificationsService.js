// صفحة admin-notifications.jsx (وجرس الإشعارات بالـ AdminTopbar) — NotificationController
// list: kind (نوع أو أكثر مفصولين بفاصلة)، unread=1، page (15 بالصفحة) — meta.unread_count
import { http } from '../http.js'

export const adminNotificationsService = {
    list: (params) => http.get('/admin/notifications', params),
    markRead: (id) => http.patch(`/admin/notifications/${id}/read`),
    markAllRead: () => http.patch('/admin/notifications/read-all'),
}
