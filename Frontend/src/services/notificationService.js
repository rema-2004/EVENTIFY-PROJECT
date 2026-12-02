// Notifications — NotificationController
// Pass { org: true } for the organization account, otherwise student/admin.
import { http } from './http.js'

const base = (org) => (org ? '/org/notifications' : '/notifications')

// Fired on window after notifications are marked as read, so the navbar's
// unread badge refreshes right away instead of on the next page change.
export const NOTIFICATIONS_CHANGED_EVENT = 'eventify:notifications-changed'
export const notifyUnreadChanged = () => window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT))

export const notificationService = {
    list: (params, { org = false } = {}) => http.get(base(org), params),
    markAsRead: (id, { org = false } = {}) => http.patch(`${base(org)}/${id}/read`),
    markAllAsRead: ({ org = false } = {}) => http.patch(`${base(org)}/read-all`),
}
