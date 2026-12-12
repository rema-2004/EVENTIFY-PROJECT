import { useSyncExternalStore } from 'react'

// Admin notifications: static until there's an admin notifications API.
// Shared by the bell dropdown (AdminTopbar) and the full page (/admin/notifications);
// read state is kept in localStorage so both stay in step.
export const ADMIN_NOTIFICATIONS = [
    { id: 'n1', kind: 'verification', to: '/admin/verify-organizations', icon: 'verified', text: { en: 'DesignHub Amman is awaiting verification', ar: 'DesignHub Amman بانتظار التحقق' }, time: { en: '1 hour ago', ar: 'قبل ساعة' } },
    { id: 'n4', kind: 'users', to: '/admin/users', icon: 'person_remove', text: { en: 'A student requested to delete their account (deleted after 14 days)', ar: 'طالب طلب حذف حسابه (يُحذف نهائياً بعد 14 يوماً)' }, time: { en: '3 hours ago', ar: 'قبل 3 ساعات' } },
    { id: 'n2', kind: 'security', to: '/admin/audit-log', icon: 'gpp_maybe', text: { en: 'Sensitive operation: account suspended by Sara Al-Khatib', ar: 'عملية حساسة: تم تعليق حساب بواسطة سارة الخطيب' }, time: { en: 'Yesterday', ar: 'أمس' } },
    { id: 'n3', kind: 'events', to: '/admin/events', icon: 'event_available', text: { en: 'A new event was submitted for review', ar: 'تم إرسال فعالية جديدة للمراجعة' }, time: { en: '2 days ago', ar: 'قبل يومين' } },
]

const KEY = 'eventify.admin.readNotifications'
const listeners = new Set()

function readIds() {
    try { return JSON.parse(localStorage.getItem(KEY) || '[]') } catch { return [] }
}

let snapshot = readIds()

function write(ids) {
    snapshot = ids
    try { localStorage.setItem(KEY, JSON.stringify(ids)) } catch { /* storage unavailable: keep in memory */ }
    listeners.forEach((fn) => fn())
}

function subscribe(fn) {
    listeners.add(fn)
    return () => listeners.delete(fn)
}

export function markAdminNotificationRead(id) {
    if (!snapshot.includes(id)) write([...snapshot, id])
}

export function markAllAdminNotificationsRead() {
    write(ADMIN_NOTIFICATIONS.map((n) => n.id))
}

// [{ ...notification, isRead }], plus the unread count.
export function useAdminNotifications() {
    const readList = useSyncExternalStore(subscribe, () => snapshot)
    const items = ADMIN_NOTIFICATIONS.map((n) => ({ ...n, isRead: readList.includes(n.id) }))
    return { items, unreadCount: items.filter((n) => !n.isRead).length }
}
