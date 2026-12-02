import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AppPageHead from '../../components/app/AppPageHead'
import { useOrgPageControls } from './useOrgPageControls.js'
import LangToggleBtn from '../../components/org/LangToggleBtn'
import '../../styles/org/sidebar.css'
import OrgSidebar, { OrgMobileHeader } from '../../components/org/OrgSidebar'
import { OrgNotifMenu, OrgProfileMenu } from '../../components/org/OrgTopbarMenus'
import '../../styles/admin/admin.css'
import '../../styles/org/org-dashboard.css'
import { useLanguage } from '../../hooks/useLanguage'
import { useNotificationFeed } from '../../hooks/useNotificationFeed.js'
import { notificationText } from '../../utils/notificationText.js'
import { timeAgo } from '../../components/org/orgFormat'
import { orgNotifLook, orgKindsOf } from '../../components/org/orgNotifKinds'
import { toast } from '../../utils/toast.js'

// The organization's notifications, filtered by the API (GET /org/notifications
// ?unread=1 / ?kind=…): opening a tab sends its one request. The only number
// the API gives is meta.unread_count, shown on the "unread" tab.
// What an organization acts on: teams waiting for its decision first, then
// changes to teams it already approved, then cancellations (freed seats).
const FILTERS = [
    { key: 'all', en: 'All', ar: 'الكل', params: {} },
    { key: 'unread', en: 'Unread', ar: 'غير المقروءة', params: { unread: true } },
    { key: 'review', en: 'Team requests', ar: 'طلبات الفرق', params: { kind: orgKindsOf('review') } },
    { key: 'changes', en: 'Team changes', ar: 'تغييرات الفرق', params: { kind: orgKindsOf('changes') } },
    { key: 'cancellations', en: 'Cancellations', ar: 'الإلغاءات', params: { kind: orgKindsOf('cancellations') } },
]

export default function OrgNotifications() {
    useOrgPageControls()
    const { isRtl: ar } = useLanguage()
    const navigate = useNavigate()
    const feed = useNotificationFeed({ org: true, filters: FILTERS })
    const [markingAll, setMarkingAll] = useState(false)
    const filter = feed.active
    const setFilter = feed.setActive
    const visible = feed.items
    const unread = feed.unreadCount
    const state = { loading: feed.loading, error: feed.error ? (feed.error.message || 'Could not load notifications.') : null }

    const open = (n) => {
        feed.markRead(n).catch(() => {})
        navigate(orgNotifLook(n).to)
    }

    const markAll = async () => {
        if (markingAll || unread === 0) return
        setMarkingAll(true)
        try {
            await feed.markAll()
        } catch (err) {
            toast(err?.message || (ar ? 'تعذّر تعليم الإشعارات كمقروءة' : 'Could not mark notifications as read'), 'error')
        } finally {
            setMarkingAll(false)
        }
    }

    return (
        <>
            <AppPageHead title={ar ? 'الإشعارات | EVENTIFY' : 'Notifications | EVENTIFY'} />
            <OrgMobileHeader />
            <div className="flex min-h-screen">
                <OrgSidebar />
                <main className="w-full flex-1 px-4 pt-6 pb-24 md:px-10 lg:pb-8" dir={ar ? 'rtl' : 'ltr'}>
                    <div className="org-topbar">
                        <h1 className="org-topbar__title">{ar ? 'الإشعارات' : 'Notifications'}</h1>
                        <div className="org-topbar__right">
                            <OrgNotifMenu ar={ar} />
                            <LangToggleBtn />
                            <button className="theme-toggle icon-btn" type="button" title={ar ? 'تبديل المظهر' : 'Switch theme'} aria-label={ar ? 'تبديل المظهر' : 'Switch theme'}>
                                <span className="material-symbols-outlined icon-dark">dark_mode</span><span className="material-symbols-outlined icon-light">light_mode</span>
                            </button>
                            <OrgProfileMenu />
                        </div>
                    </div>

                    <div className="org-page-header">
                        <div className="flex items-center gap-2 text-sm mb-2">
                            <Link className="text-on-surface-variant hover:text-primary transition-colors" to="/org/dashboard">{ar ? 'لوحة التحكم' : 'Dashboard'}</Link>
                            <span className="text-outline">/</span>
                            <span className="font-semibold text-on-surface">{ar ? 'الإشعارات' : 'Notifications'}</span>
                        </div>
                        <p className="text-on-surface-variant text-sm">
                            {ar
                                ? 'تحديثات الفرق والتسجيلات في فعالياتك. اضغط على أي إشعار لفتح متقدمي الفعالية.'
                                : 'Updates about the teams and registrations of your events. Open a notification to see that event’s applicants.'}
                        </p>
                    </div>

                    <div className="max-w-3xl">
                        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                            <div className="flex flex-wrap gap-2" role="group" aria-label={ar ? 'تصفية الإشعارات' : 'Filter notifications'}>
                                {FILTERS.map((f) => (
                                    <button
                                        key={f.key}
                                        type="button"
                                        aria-pressed={filter === f.key}
                                        onClick={() => setFilter(f.key)}
                                        className={`px-4 py-1.5 rounded-full text-sm font-semibold border transition-colors ${
                                            filter === f.key
                                                ? 'text-white border-transparent'
                                                : 'border-outline-variant text-on-surface-variant hover:border-[#FF4D2E] hover:text-[#FF4D2E]'
                                        }`}
                                        style={filter === f.key ? { background: '#FF4D2E' } : undefined}
                                    >
                                        {ar ? f.ar : f.en}{f.key === 'unread' && unread > 0 && <span className="opacity-80"> ({unread})</span>}
                                    </button>
                                ))}
                            </div>
                            <button
                                type="button"
                                onClick={markAll}
                                disabled={unread === 0 || markingAll}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#FF4D2E]/30 hover:bg-[#FF4D2E]/10 text-sm font-semibold whitespace-nowrap transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                                style={{ color: '#FF4D2E' }}
                            >
                                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">done_all</span>
                                {ar ? 'تعليم الكل كمقروء' : 'Mark all as read'}
                            </button>
                        </div>

                        {state.loading && (
                            <p className="text-on-surface-variant text-sm py-10 text-center">{ar ? 'جارٍ التحميل...' : 'Loading...'}</p>
                        )}
                        {state.error && (
                            <p className="text-error text-sm py-10 text-center" role="alert">{state.error}</p>
                        )}
                        {!state.loading && !state.error && visible.length === 0 && (
                            <div className="py-12 text-center rounded-xl border border-dashed border-outline-variant">
                                <span className="material-symbols-outlined text-4xl text-outline" aria-hidden="true">notifications_off</span>
                                <p className="text-on-surface-variant text-sm mt-2">
                                    {filter === 'all'
                                        ? (ar ? 'لا توجد إشعارات بعد.' : 'No notifications yet.')
                                        : (ar ? 'لا توجد إشعارات في هذا الفلتر.' : 'No notifications in this filter.')}
                                </p>
                            </div>
                        )}

                        <div className="flex flex-col gap-3">
                            {visible.map((n) => {
                                const look = orgNotifLook(n)
                                const isUnread = !n.is_read
                                return (
                                    <button
                                        key={n.id}
                                        type="button"
                                        onClick={() => open(n)}
                                        className={`w-full text-start flex gap-4 p-4 rounded-xl border transition-all hover:-translate-y-0.5 hover:shadow-md ${
                                            isUnread
                                                ? 'bg-[#FF4D2E]/[0.06] border-[#FF4D2E]/40 shadow-sm'
                                                : 'bg-surface-container-lowest border-outline-variant/50'
                                        }`}
                                    >
                                        <span
                                            className="w-11 h-11 rounded-full flex items-center justify-center shrink-0"
                                            style={{ background: look.toneStyle.bg, color: look.toneStyle.color }}
                                        >
                                            <span className="material-symbols-outlined" aria-hidden="true">{look.icon}</span>
                                        </span>
                                        <span className="flex-1 min-w-0">
                                            <span className="flex items-center justify-between gap-2 mb-1">
                                                {look.badge && (
                                                    <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: look.toneStyle.color }}>
                                                        {ar ? look.badge.ar : look.badge.en}
                                                    </span>
                                                )}
                                                <span className="flex items-center gap-2 text-xs text-on-surface-variant ms-auto">
                                                    {timeAgo(n.created_at, ar)}
                                                    {isUnread && (
                                                        <span className="w-2.5 h-2.5 rounded-full" style={{ background: '#FF4D2E' }}>
                                                            <span className="sr-only">{ar ? 'غير مقروء' : 'Unread'}</span>
                                                        </span>
                                                    )}
                                                </span>
                                            </span>
                                            <span className={`block text-sm text-on-surface ${isUnread ? 'font-semibold' : ''}`}>
                                                {notificationText(n, ar)}
                                            </span>
                                        </span>
                                    </button>
                                )
                            })}
                        </div>
                        {!state.loading && !state.error && feed.hasMore && (
                            <div className="flex justify-center mt-5">
                                <button
                                    type="button"
                                    onClick={() => feed.loadMore().catch(() => toast(ar ? 'تعذّر تحميل المزيد' : 'Could not load more', 'error'))}
                                    disabled={feed.loadingMore}
                                    className="px-5 py-2 rounded-full border border-outline-variant text-sm font-semibold text-on-surface-variant hover:border-[#FF4D2E] hover:text-[#FF4D2E] transition-colors disabled:opacity-50"
                                >
                                    {feed.loadingMore ? (ar ? 'جارٍ التحميل...' : 'Loading...') : (ar ? 'عرض المزيد' : 'Load more')}
                                </button>
                            </div>
                        )}
                    </div>
                </main>
            </div>
        </>
    )
}
