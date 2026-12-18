import { useEffect, useSyncExternalStore } from 'react'
import { adminNotificationsService } from '../../services/admin/adminNotificationsService.js'

// إشعارات الأدمن من الباك. الجرس (AdminTopbar) وصفحة /admin/notifications
// بيشتركوا بنفس المخزن، فلما ينقرأ إشعار بمكان بيتحدّث بالثاني.

// أنواع الباك → فلتر الصفحة + الأيقونة + وين بيودّي
export const KIND_GROUPS = {
    verification: ['organization_verification_submitted'],
    events: ['event_submitted_for_review', 'event_review_reminder'],
}

const KIND_META = {
    organization_verification_submitted: { group: 'verification', icon: 'verified', to: '/admin/verify-organizations' },
    event_submitted_for_review: { group: 'events', icon: 'event_available', to: '/admin/events' },
    event_review_reminder: { group: 'events', icon: 'schedule', to: '/admin/events' },
}

const formatDay = (iso, ar) => {
    const date = new Date(iso)
    if (Number.isNaN(date.getTime())) return ''
    // The day in Amman, whatever the admin's browser timezone is
    return new Intl.DateTimeFormat(ar ? 'ar-u-nu-latn' : 'en', { day: 'numeric', month: 'long', timeZone: 'Asia/Amman' }).format(date)
}

// الجملة بتنبني من الحقول (مش من message الإنجليزي) عشان تطلع بالعربي
function buildText(n) {
    const d = n.data || {}
    const org = d.organization_name || ''
    const title = d.event_title || ''
    switch (n.kind) {
        case 'organization_verification_submitted':
            return d.is_reapplication
                ? { en: `${org} applied again for verification after a rejection`, ar: `${org} أعادت تقديم طلب التوثيق بعد الرفض` }
                : { en: `${org} sent its verification request`, ar: `${org} أرسلت طلب توثيق وبانتظار المراجعة` }
        case 'event_submitted_for_review':
            return d.is_resubmission
                ? { en: `${org} fixed and resubmitted "${title}" for review`, ar: `${org} عدّلت وأعادت إرسال «${title}» للمراجعة` }
                : { en: `${org} submitted "${title}" for review`, ar: `${org} أرسلت «${title}» للمراجعة` }
        case 'event_review_reminder': {
            const en = formatDay(d.registration_start_date, false)
            const ar = formatDay(d.registration_start_date, true)
            return {
                en: `"${title}" is still waiting for review${en ? ` and its registration opens on ${en}` : ''}`,
                ar: `«${title}» لسا بانتظار المراجعة${ar ? `، والتسجيل فيها بيفتح ${ar}` : ''}`,
            }
        }
        default:
            return { en: n.message || '', ar: n.message || '' }
    }
}

// "قبل 5 دقائق" / "5 minutes ago"
export function relativeTime(iso) {
    const date = new Date(iso)
    if (!iso || Number.isNaN(date.getTime())) return { en: '', ar: '' }
    const seconds = Math.round((date.getTime() - Date.now()) / 1000)
    const steps = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]]
    const [unit, size] = steps.find(([, s]) => Math.abs(seconds) >= s) || ['second', 1]
    const value = unit === 'second' ? 0 : Math.round(seconds / size)
    const fmt = (lang) => new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }).format(value, unit)
    return { en: fmt('en'), ar: fmt('ar-u-nu-latn') }
}

// الإشعار بيفتح الإشي نفسه: صفحة مراجعة الفعالية، أو نافذة المنظمة بصفحة التوثيق
function linkFor(n, meta) {
    const d = n.data || {}
    if (meta.group === 'events' && d.event_slug) return `/admin/events/${d.event_slug}`
    if (meta.group === 'verification' && d.organization_id) return `${meta.to}?org=${d.organization_id}`
    return meta.to
}

// شكل الإشعار اللي بيستخدمه الجرس والصفحة
export function toAdminNotification(n) {
    const meta = KIND_META[n.kind] || { group: 'other', icon: 'notifications', to: '/admin/notifications' }
    return {
        id: n.id,
        kind: meta.group,
        icon: meta.icon,
        // إشعار الفعالية بيفتح صفحة مراجعتها مباشرة (الـ slug جاي مع الإشعار)
        to: linkFor(n, meta),
        text: buildText(n),
        time: relativeTime(n.created_at),
        createdAt: n.created_at,
        isRead: Boolean(n.is_read),
    }
}

// آخر الإشعارات (للجرس) + عدد غير المقروءة
let snapshot = { items: [], unreadCount: 0, loaded: false }
const listeners = new Set()
let requestId = 0

function setSnapshot(next) {
    snapshot = { ...snapshot, ...next }
    listeners.forEach((fn) => fn())
}

// الجرس بيسأل الباك كل دقيقة (والتبويب ظاهر)، وكمان لما الأدمن يرجع للتبويب
const POLL_MS = 60000
let pollTimer = null
const onVisible = () => { if (document.visibilityState === 'visible') refreshAdminNotifications() }

function startPolling() {
    if (pollTimer) return
    pollTimer = setInterval(() => { if (document.visibilityState === 'visible') refreshAdminNotifications() }, POLL_MS)
    document.addEventListener('visibilitychange', onVisible)
}

function stopPolling() {
    clearInterval(pollTimer)
    pollTimer = null
    document.removeEventListener('visibilitychange', onVisible)
}

function subscribe(fn) {
    listeners.add(fn)
    startPolling()
    return () => {
        listeners.delete(fn)
        if (listeners.size === 0) stopPolling()
    }
}

export async function refreshAdminNotifications() {
    const myRequest = ++requestId
    try {
        const res = await adminNotificationsService.list({ page: 1 })
        if (myRequest !== requestId) return
        setSnapshot({
            items: (res?.data || []).map(toAdminNotification),
            unreadCount: res?.meta?.unread_count ?? 0,
            loaded: true,
        })
    } catch {
        // الجرس بيضل على آخر حالة؛ الصفحة بتبيّن الخطأ لحالها
        if (myRequest === requestId) setSnapshot({ loaded: true })
    }
}

export async function markAdminNotificationRead(id) {
    const target = snapshot.items.find((n) => n.id === id)
    if (target && !target.isRead) {
        setSnapshot({
            items: snapshot.items.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
            unreadCount: Math.max(0, snapshot.unreadCount - 1),
        })
    }
    let ok = true
    try {
        await adminNotificationsService.markRead(id)
    } catch {
        ok = false
    }
    // لو فشل، الرجوع للباك بيرجّع الحالة الصحيحة
    await refreshAdminNotifications()
    return ok
}

export async function markAllAdminNotificationsRead() {
    setSnapshot({ items: snapshot.items.map((n) => ({ ...n, isRead: true })), unreadCount: 0 })
    let ok = true
    try {
        await adminNotificationsService.markAllRead()
    } catch {
        ok = false
    }
    await refreshAdminNotifications()
    return ok
}

// [{ ...notification, isRead }] + عدد غير المقروءة. بيجيب من الباك أول ما ينفتح.
export function useAdminNotifications() {
    const state = useSyncExternalStore(subscribe, () => snapshot)
    useEffect(() => { refreshAdminNotifications() }, [])
    return state
}
