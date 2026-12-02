import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { clearSession } from '../../services/api.js'
import { notificationService, notifyUnreadChanged, NOTIFICATIONS_CHANGED_EVENT } from '../../services/notificationService'
import { useLanguage } from '../../hooks/useLanguage'
import { notificationText } from '../../utils/notificationText.js'
import { orgInitials, orgStatusLine, timeAgo } from './orgFormat'
import { orgNotifLook } from './orgNotifKinds'

// Shared pieces of the organization topbar (notifications bell + organization
// menu). The markup is the same one every /org page used to repeat by hand; the
// data now comes from the API (/org/notifications) and the logged-in account
// (/org/me via useAuth). The open/close behaviour stays in useOrgPageControls,
// which finds these elements by their ids.

/**
 * Bell button + dropdown with the organization's latest notifications.
 * `accent` reproduces the create-event page variant (orange accents, no footer).
 */
export function OrgNotifMenu({ ar = false, accent = false, limit = 3 }) {
    const [items, setItems] = useState([])
    const [unread, setUnread] = useState(0)
    const { language } = useLanguage()
    const isAr = ar || language === 'ar'

    const load = useCallback(() => {
        notificationService.list(undefined, { org: true })
            .then((res) => {
                setItems((res.data || []).slice(0, limit))
                setUnread(res.meta?.unread_count ?? 0)
            })
            .catch(() => { /* the bell simply stays empty */ })
    }, [limit])

    useEffect(() => {
        load()
        // /org/notifications marks items as read: refresh the bell too.
        window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, load)
        return () => window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, load)
    }, [load])

    const open = (n) => {
        if (n.is_read) return
        setItems((list) => list.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)))
        setUnread((c) => Math.max(0, c - 1))
        notificationService.markAsRead(n.id, { org: true }).catch(() => {})
    }

    const [markingAll, setMarkingAll] = useState(false)
    const markAll = async () => {
        if (markingAll || unread === 0) return
        setMarkingAll(true)
        try {
            await notificationService.markAllAsRead({ org: true })
            setItems((list) => list.map((x) => ({ ...x, is_read: true })))
            setUnread(0)
            notifyUnreadChanged()
        } catch { /* the bell keeps its state */ } finally {
            setMarkingAll(false)
        }
    }

    const unreadLabel = isAr ? `${unread} جديدة` : `${unread} unread`
    const color = accent ? '#FF4D2E' : 'var(--accent)'

    return (
        <div className="org-dropdown">
            <button
                className="icon-btn"
                id="org-notif-toggle"
                type="button"
                aria-label={isAr ? `الإشعارات (${unread} غير مقروءة)` : `Notifications (${unread} unread)`}
                aria-expanded="false"
            >
                <span className="material-symbols-outlined">notifications</span>
                {unread > 0 && (
                    <span
                        className="absolute -top-2 -end-2 min-w-[18px] h-[18px] px-1 rounded-full text-white text-[10px] font-bold leading-[18px] text-center"
                        style={{ background: '#FF4D2E', border: '2px solid var(--surface)', boxSizing: 'content-box' }}
                        aria-hidden="true"
                    >
                        {unread > 99 ? '99+' : unread}
                    </span>
                )}
            </button>
            <div
                className="org-dropdown__panel org-dropdown__panel--notif"
                id="org-notif-panel"
                hidden
                role="menu"
                aria-label={isAr ? 'الإشعارات' : 'Notifications'}
            >
                <div className="flex items-center justify-between px-3 py-2 border-b border-outline-variant/40 mb-1">
                    <span className="font-semibold text-xs text-on-surface">{isAr ? 'الإشعارات' : 'Notifications'}</span>
                    <span
                        className={accent
                            ? 'text-[11px] font-semibold text-[#FF4D2E] bg-[#FF4D2E]/10 px-2 py-0.5 rounded-full'
                            : 'text-[11px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full'}
                    >
                        {unreadLabel}
                    </span>
                </div>
                <div className="space-y-1">
                    {items.length === 0 && (
                        <p className="org-dropdown__meta px-3 py-2">{isAr ? 'لا توجد إشعارات' : 'No notifications yet'}</p>
                    )}
                    {items.map((n) => {
                        const v = orgNotifLook(n)
                        return (
                            <Link
                                key={n.id}
                                className="org-dropdown__item"
                                to={v.to}
                                onClick={() => open(n)}
                                style={n.is_read ? undefined : { background: 'rgba(255, 77, 46, 0.07)' }}
                            >
                                <span
                                    className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0"
                                    style={{ background: v.toneStyle.bg, color: v.toneStyle.color }}
                                >
                                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{v.icon}</span>
                                </span>
                                <span className="flex-1 min-w-0">
                                    <span className={`block text-xs leading-snug ${n.is_read ? '' : 'font-semibold'}`}>{notificationText(n, isAr)}</span>
                                    <span className="org-dropdown__meta">{timeAgo(n.created_at, isAr)}</span>
                                </span>
                            </Link>
                        )
                    })}
                </div>
                <div className="pt-2 mt-1 border-t border-outline-variant/40 flex items-center justify-between gap-2 px-1">
                    <button
                        type="button"
                        className="text-xs font-semibold py-1 hover:underline disabled:opacity-40 disabled:no-underline disabled:cursor-not-allowed"
                        style={{ color }}
                        disabled={unread === 0 || markingAll}
                        onClick={markAll}
                    >
                        {isAr ? 'تعليم الكل كمقروء' : 'Mark all as read'}
                    </button>
                    <Link to="/org/notifications" className="text-xs font-semibold hover:underline py-1" style={{ color }}>
                        {isAr ? 'عرض كل الإشعارات ←' : 'View all notifications →'}
                    </Link>
                </div>
            </div>
        </div>
    )
}

function Avatar({ account, className }) {
    if (account?.logo) {
        return (
            <span className={className} style={{ overflow: 'hidden' }}>
                <img src={account.logo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </span>
        )
    }
    return <span className={className} translate="no">{orgInitials(account?.name)}</span>
}

/**
 * Organization button + dropdown (profile, settings, sign out).
 * `accent` reproduces the create-event page variant (orange avatar, no sign-out row).
 */
export function OrgProfileMenu({ ar: arProp = false, accent = false }) {
    const { account } = useAuth()
    // Most pages render <OrgProfileMenu /> without `ar`: follow the site language.
    const { language } = useLanguage()
    const ar = arProp || language === 'ar'
    const name = account?.name || ''

    return (
        <div className="org-dropdown">
            <button
                className="dash-profile"
                id="org-profile-toggle"
                type="button"
                aria-label={ar ? 'قائمة المنظمة' : 'Organization menu'}
                aria-expanded="false"
                style={accent ? undefined : { cursor: 'pointer' }}
            >
                <Avatar account={account} className={accent ? 'dash-profile__avatar bg-[#FF4D2E] text-white' : 'dash-profile__avatar'} />
                {accent
                    ? <span className="font-semibold text-xs">{name}</span>
                    : <span style={{ fontSize: 13, fontWeight: 600 }}>{name}</span>}
                {accent
                    ? <span className="material-symbols-outlined text-[18px] text-on-surface-variant">expand_more</span>
                    : <span className="material-symbols-outlined" style={{ fontSize: 18, color: 'var(--text-muted)' }}>expand_more</span>}
            </button>
            <div
                className="org-dropdown__panel org-dropdown__panel--profile"
                id="org-profile-panel"
                hidden
                role="menu"
                aria-label={ar ? 'قائمة المنظمة' : 'Organization menu'}
            >
                <div className="px-3 py-2 border-b border-outline-variant/40 mb-1">
                    <p className="font-semibold text-xs text-on-surface">{name}</p>
                    <p className="text-[11px] text-on-surface-variant truncate">{orgStatusLine(account, ar)}</p>
                </div>
                <Link className="org-dropdown__item" to="/org/profile">
                    <span className="material-symbols-outlined text-[18px] text-on-surface-variant" aria-hidden="true">apartment</span>
                    <span>{ar ? 'ملف المنظمة' : 'Organization Profile'}</span>
                </Link>
                <Link className="org-dropdown__item" to="/org/settings">
                    <span className="material-symbols-outlined text-[18px] text-on-surface-variant" aria-hidden="true">settings</span>
                    <span>{ar ? 'الإعدادات' : 'Settings'}</span>
                </Link>
                {!accent && (
                    <>
                        <div className="my-1 border-t border-outline-variant/40" />
                        <Link className="org-dropdown__item text-error hover:bg-error/10" to="/auth/login" onClick={clearSession}>
                            <span className="material-symbols-outlined text-[18px] text-error" aria-hidden="true">logout</span>
                            <span className="text-error font-medium">{ar ? 'تسجيل الخروج' : 'Sign out'}</span>
                        </Link>
                    </>
                )}
            </div>
        </div>
    )
}
