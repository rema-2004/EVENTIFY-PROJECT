import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AppPageHead from '../../components/app/AppPageHead'
import AdminSidebar, { AdminMobileHeader } from '../../components/admin/AdminSidebar'
import AdminTopbar from '../../components/admin/AdminTopbar'
import { useLanguage } from '../../hooks/useLanguage'
import {
    KIND_GROUPS,
    markAdminNotificationRead,
    markAllAdminNotificationsRead,
    relativeTime,
    toAdminNotification,
    useAdminNotifications,
} from '../../components/admin/adminNotifications'
import { adminNotificationsService } from '../../services/admin/adminNotificationsService.js'
import { toast } from '../../utils/toast'
import { apiErrorMessage } from '../app/studentApi.js'
import '../../styles/admin/admin.css'

const FILTERS = [
    { key: 'all', en: 'All', ar: 'الكل' },
    { key: 'unread', en: 'Unread', ar: 'غير المقروءة' },
    { key: 'verification', en: 'Verification', ar: 'التحقق' },
    { key: 'events', en: 'Events', ar: 'الفعاليات' },]

// فلتر الصفحة → باراميترات الباك
const filterParams = (key) => {
    if (key === 'unread') return { unread: 1 }
    if (KIND_GROUPS[key]) return { kind: KIND_GROUPS[key].join(',') }
    return {}
}

export default function AdminNotifications() {
    const { isRtl: ar } = useLanguage()
    const navigate = useNavigate()
    // العدد من المخزن المشترك مع الجرس
    const { unreadCount } = useAdminNotifications()
    const [filter, setFilter] = useState('all')
    const [visible, setVisible] = useState([])
    const [page, setPage] = useState(1)
    const [lastPage, setLastPage] = useState(1)
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState(null)
    const [markingAll, setMarkingAll] = useState(false)
    const requestId = useRef(0)
    // "قبل 5 دقائق" بيتحدّث كل دقيقة والصفحة مفتوحة
    const [, setTick] = useState(0)
    useEffect(() => {
        const timer = setInterval(() => setTick((x) => x + 1), 60000)
        return () => clearInterval(timer)
    }, [])

    // الفلترة والصفحات من الباك (15 بالصفحة)؛ "عرض المزيد" بيضيف الصفحة اللي بعدها
    const loadPage = useCallback(async (nextPage) => {
        const myRequest = ++requestId.current
        setLoading(true)
        // فلتر جديد: إشعارات الفلتر القديم ما بتضل ظاهرة تحته
        if (nextPage === 1) setVisible([])
        try {
            const res = await adminNotificationsService.list({ ...filterParams(filter), page: nextPage })
            if (myRequest !== requestId.current) return
            const rows = (res?.data || []).map(toAdminNotification)
            setVisible((prev) => (nextPage === 1 ? rows : [...prev, ...rows.filter((r) => !prev.some((p) => p.id === r.id))]))
            setPage(nextPage)
            setLastPage(res?.meta?.last_page || 1)
            setLoadError(null)
        } catch (error) {
            if (myRequest !== requestId.current) return
            setLoadError(apiErrorMessage(error, ar))
        } finally {
            if (myRequest === requestId.current) setLoading(false)
        }
    }, [filter, ar])

    useEffect(() => { loadPage(1) }, [loadPage])

    const open = (n) => {
        if (!n.isRead) {
            // بيتعلّم مقروء بالخلفية وبنكمل للصفحة المرتبطة فوراً
            setVisible((prev) => prev.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)))
            markAdminNotificationRead(n.id)
        }
        navigate(n.to)
    }

    const markAll = async () => {
        setMarkingAll(true)
        const ok = await markAllAdminNotificationsRead()
        setMarkingAll(false)
        if (!ok) {
            toast(ar ? 'تعذّر تعليم الإشعارات كمقروءة' : 'Could not mark notifications as read', 'error')
            return
        }
        // بفلتر "غير المقروءة" القائمة بتفضى، بالباقي بتصير كلها مقروءة
        if (filter === 'unread') setVisible([])
        else setVisible((prev) => prev.map((x) => ({ ...x, isRead: true })))
    }

    return (
        <>
            <AppPageHead title={ar ? 'الإشعارات | EVENTIFY' : 'Notifications | EVENTIFY'} />
            <AdminMobileHeader />
            <div className="flex">
                <AdminSidebar />
                <main className="flex-1 w-full px-4 md:px-10 pt-6 pb-24 lg:pb-8">
                    <AdminTopbar title={{ en: 'Notifications', ar: 'الإشعارات' }} />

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
                                        {ar ? f.ar : f.en}{f.key === 'unread' && unreadCount > 0 && <span className="opacity-80"> ({unreadCount})</span>}
                                    </button>
                                ))}
                            </div>
                            <button
                                type="button"
                                onClick={markAll}
                                disabled={unreadCount === 0 || markingAll}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#FF4D2E]/30 hover:bg-[#FF4D2E]/10 text-sm font-semibold whitespace-nowrap transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                                style={{ color: '#FF4D2E' }}
                            >
                                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">done_all</span>
                                {ar ? 'تعليم الكل كمقروء' : 'Mark all as read'}
                            </button>
                        </div>

                        {loading && visible.length === 0 && (
                            <div className="py-12 text-center text-on-surface-variant text-sm">
                                {ar ? 'جارٍ التحميل...' : 'Loading...'}
                            </div>
                        )}

                        {!loading && loadError && visible.length === 0 && (
                            <div className="py-12 text-center rounded-xl border border-dashed border-outline-variant">
                                <p className="text-on-surface font-semibold">{ar ? 'تعذّر تحميل الإشعارات' : 'Could not load notifications'}</p>
                                <p className="text-on-surface-variant text-sm mt-1">{loadError}</p>
                                <button type="button" className="btn-secondary cursor-pointer mt-3" onClick={() => loadPage(1)}>
                                    {ar ? 'إعادة المحاولة' : 'Retry'}
                                </button>
                            </div>
                        )}

                        {!loading && !loadError && visible.length === 0 && (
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
                            {visible.map((n) => (
                                <button
                                    key={n.id}
                                    type="button"
                                    onClick={() => open(n)}
                                    className={`w-full text-start flex gap-4 p-4 rounded-xl border transition-all hover:-translate-y-0.5 hover:shadow-md ${
                                        n.isRead
                                            ? 'bg-surface-container-lowest border-outline-variant/50'
                                            : 'bg-[#FF4D2E]/[0.06] border-[#FF4D2E]/40 shadow-sm'
                                    }`}
                                >
                                    <span
                                        className="w-11 h-11 rounded-full flex items-center justify-center shrink-0"
                                        style={{ background: 'var(--surface-2)', color: 'var(--accent)' }}
                                    >
                                        <span className="material-symbols-outlined" aria-hidden="true">{n.icon}</span>
                                    </span>
                                    <span className="flex-1 min-w-0">
                                        <span className="flex items-center justify-end gap-2 mb-1 text-xs text-on-surface-variant">
                                            {(() => { const time = n.createdAt ? relativeTime(n.createdAt) : n.time; return ar ? time.ar : time.en })()}
                                            {!n.isRead && (
                                                <span className="w-2.5 h-2.5 rounded-full" style={{ background: '#FF4D2E' }}>
                                                    <span className="sr-only">{ar ? 'غير مقروء' : 'Unread'}</span>
                                                </span>
                                            )}
                                        </span>
                                        <span className={`block text-sm text-on-surface ${n.isRead ? '' : 'font-semibold'}`}>
                                            {ar ? n.text.ar : n.text.en}
                                        </span>
                                    </span>
                                </button>
                            ))}
                        </div>

                        {visible.length > 0 && page < lastPage && (
                            <div className="flex justify-center mt-5">
                                <button
                                    type="button"
                                    className="btn-secondary cursor-pointer"
                                    disabled={loading}
                                    onClick={() => loadPage(page + 1)}
                                >
                                    {loading ? (ar ? 'جارٍ التحميل...' : 'Loading...') : (ar ? 'عرض المزيد' : 'Show more')}
                                </button>
                            </div>
                        )}
                        {visible.length > 0 && loadError && !loading && (
                            <p className="text-center text-sm text-error mt-3">{loadError}</p>
                        )}
                    </div>
                </main>
            </div>
        </>
    )
}
