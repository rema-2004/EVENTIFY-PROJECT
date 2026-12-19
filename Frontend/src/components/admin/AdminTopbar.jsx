import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import LangToggleBtn from '../org/LangToggleBtn'
import { useAuth } from '../../hooks/useAuth'
import { useLanguage } from '../../hooks/useLanguage'
import { markAdminNotificationRead, useAdminNotifications } from './adminNotifications'

// Global admin header: page title (left) + notifications, language, theme
// and profile menu (right).
// `title` may be a plain string (kept as-is) or { en, ar } for a bilingual title.
export default function AdminTopbar({ title }) {
    // Signed-in admin from /me (AuthContext).
    const { account, logout } = useAuth()
    const navigate = useNavigate()
    const { language } = useLanguage()
    const ar = language === 'ar'
    // Bell: the shared admin notifications (also listed in full at /admin/notifications)
    const { items: notifItems, unreadCount, loaded: notifLoaded } = useAdminNotifications()
    const NOTIFICATIONS = notifItems.slice(0, 3)
    const pageTitle = typeof title === 'object' && title !== null ? (ar ? title.ar : title.en) : title
    const adminName = account?.name || (ar ? 'مدير المنصة' : 'Platform Admin')
    const adminInitials = adminName.split(/\s+/).map((w) => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase()
    const signOut = (e) => {
        e.preventDefault()
        logout()
        navigate('/auth/login', { replace: true })
    }
    // Which dropdown is open: 'notif', 'profile' or null.
    const [openMenu, setOpenMenu] = useState(null)
    const rightRef = useRef(null)

    // Close on a click outside the controls or on Escape, only while one is open.
    useEffect(() => {
        if (!openMenu) return
        const onClick = (e) => {
            if (!rightRef.current?.contains(e.target)) setOpenMenu(null)
        }
        const onKey = (e) => {
            if (e.key === 'Escape') setOpenMenu(null)
        }
        document.addEventListener('click', onClick)
        document.addEventListener('keydown', onKey)
        return () => {
            document.removeEventListener('click', onClick)
            document.removeEventListener('keydown', onKey)
        }
    }, [openMenu])

    // Clicking a link inside a dropdown closes it.
    const closeOnLink = (e) => {
        if (e.target.closest('a')) setOpenMenu(null)
    }
    const toggle = (menu) => setOpenMenu((current) => (current === menu ? null : menu))
    const notifOpen = openMenu === 'notif'
    const profileOpen = openMenu === 'profile'

    return (
        <div className="admin-topbar">
            <h1 className="admin-topbar__title">{pageTitle}</h1>
            <div className="admin-topbar__right" ref={rightRef}>
                <div className="org-dropdown">
                    <button
                        className="icon-btn"
                        type="button"
                        aria-label={ar ? `الإشعارات (${unreadCount} غير مقروءة)` : `Notifications (${unreadCount} unread)`}
                        aria-expanded={notifOpen}
                        onClick={() => toggle('notif')}
                    >
                        <span className="material-symbols-outlined">notifications</span>
                        {unreadCount > 0 && <span className="icon-btn__dot" />}
                    </button>
                    <div
                        className={`org-dropdown__panel org-dropdown__panel--notif ${notifOpen ? 'is-open' : ''}`}
                        hidden={!notifOpen}
                        role="menu"
                        onClick={closeOnLink}
                        aria-label={ar ? 'الإشعارات' : 'Notifications'}
                    >
                        <div className="flex items-center justify-between px-3 py-2 border-b border-outline-variant/40 mb-1">
                            <span className="font-semibold text-xs text-on-surface">
                                {ar ? 'الإشعارات' : 'Notifications'}
                            </span>
                            <span className="text-[11px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                                {ar ? `${unreadCount} غير مقروءة` : `${unreadCount} unread`}
                            </span>
                        </div>
                        <div className="space-y-1">
                            {NOTIFICATIONS.length === 0 && (
                                <p className="text-xs text-on-surface-variant text-center py-3">
                                    {!notifLoaded
                                        ? (ar ? 'جارٍ التحميل...' : 'Loading...')
                                        : (ar ? 'لا توجد إشعارات بعد.' : 'No notifications yet.')}
                                </p>
                            )}
                            {NOTIFICATIONS.map((n) => (
                                <Link key={n.id} className="org-dropdown__item" to={n.to} onClick={() => markAdminNotificationRead(n.id)}>
                                    <span
                                        className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0"
                                        style={{
                                            background: "var(--surface-2)",
                                            color: "var(--accent)"
                                        }}
                                    >
                                        <span
                                            className="material-symbols-outlined text-[18px]"
                                            aria-hidden="true"
                                        >
                                            {n.icon}
                                        </span>
                                    </span>
                                    <span className="flex-1 min-w-0">
                                        <span className={`block text-xs leading-snug ${n.isRead ? 'font-normal text-on-surface-variant' : 'font-medium'}`}>
                                            {ar ? n.text.ar : n.text.en}
                                        </span>
                                        <span className="org-dropdown__meta">{ar ? n.time.ar : n.time.en}</span>
                                    </span>
                                </Link>
                            ))}
                        </div>
                        <div className="pt-2 mt-1 border-t border-outline-variant/40">
                            <Link
                                to="/admin/notifications"
                                className="block text-center text-xs font-semibold text-primary hover:underline py-1"
                            >
                                {ar ? 'عرض كل الإشعارات ←' : 'View all notifications →'}
                            </Link>
                        </div>
                    </div>
                </div>
                <LangToggleBtn />
                <button
                    className="theme-toggle icon-btn"
                    type="button"
                    title={ar ? 'تبديل المظهر' : 'Switch theme'}
                    aria-label={ar ? 'تبديل المظهر' : 'Switch theme'}
                >
                    <span className="material-symbols-outlined icon-dark">dark_mode</span><span className="material-symbols-outlined icon-light">light_mode</span>
                </button>
                <div className="org-dropdown">
                    <button
                        className="dash-profile"
                        type="button"
                        aria-label={ar ? 'قائمة المدير' : 'Admin menu'}
                        aria-expanded={profileOpen}
                        onClick={() => toggle('profile')}
                        style={{ cursor: "pointer" }}
                    >
                        <span className="dash-profile__avatar">{adminInitials}</span>
                        <span style={{ fontSize: 13, fontWeight: 600 }}>
                            {adminName}
                        </span>
                        <span
                            className="material-symbols-outlined"
                            style={{ fontSize: 18, color: "var(--text-muted)" }}
                        >
                            expand_more
                        </span>
                    </button>
                    <div
                        className={`org-dropdown__panel org-dropdown__panel--profile ${profileOpen ? 'is-open' : ''}`}
                        hidden={!profileOpen}
                        role="menu"
                        onClick={closeOnLink}
                        aria-label={ar ? 'قائمة المدير' : 'Admin menu'}
                    >
                        <div className="px-3 py-2 border-b border-outline-variant/40 mb-1">
                            <p className="font-semibold text-xs text-on-surface">
                                {adminName}
                            </p>
                            <p className="text-[11px] text-on-surface-variant truncate">
                                {account?.email || (ar ? 'صلاحية كاملة' : 'Full access')}
                            </p>
                        </div>
                        <Link
                            className="org-dropdown__item text-error hover:bg-error/10"
                            to="/auth/login"
                            onClick={signOut}
                        >
                            <span
                                className="material-symbols-outlined text-[18px] text-error"
                                aria-hidden="true"
                            >
                                logout
                            </span>
                            <span className="text-error font-medium">{ar ? 'تسجيل الخروج' : 'Sign out'}</span>
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    )
}
