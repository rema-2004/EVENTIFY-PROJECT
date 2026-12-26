import { motion } from 'framer-motion'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import AppPageHead from '../../components/app/AppPageHead'
import AdminSidebar, { AdminMobileHeader } from '../../components/admin/AdminSidebar'
import AdminTopbar from '../../components/admin/AdminTopbar'
import { useLanguage } from '../../hooks/useLanguage'
import { toast } from '../../utils/toast'
import { adminEventsService } from '../../services/admin/adminEventsService.js'
import { apiErrorMessage } from '../app/studentApi.js'
import '../../styles/admin/admin.css'

const STATUS_TABS = [
    { status: 'pending', en: 'Pending', ar: 'قيد المراجعة' },
    { status: 'approved', en: 'Approved', ar: 'مقبول' },
    { status: 'rejected', en: 'Rejected', ar: 'مرفوض' },
]

// حالات الباك: pending_review → قيد المراجعة، published/completed → مقبول، rejected → مرفوض (المسودات ما بتظهر للأدمن)
function toAdminStatus(status) {
    if (status === 'pending_review') return 'pending'
    if (status === 'published' || status === 'completed') return 'approved'
    if (status === 'rejected') return 'rejected'
    return null
}

// نوع الفعالية من الباك (type) → اسمه بالواجهة
const TYPE_LABELS = {
    event: { en: 'Event', ar: 'فعالية' },
    workshop: { en: 'Workshop', ar: 'ورشة عمل' },
    competition: { en: 'Competition', ar: 'مسابقة' },
    course: { en: 'Course', ar: 'دورة' },
}

function typeLabel(type, ar) {
    const label = TYPE_LABELS[type] || TYPE_LABELS.event
    return ar ? label.ar : label.en
}

function toEvent(row) {
    const created = row.created_at ? row.created_at.slice(0, 10) : ''
    const org = row.organization?.name
    return {
        id: row.id,
        slug: row.slug,
        title: row.title,
        type: row.type,
        category: row.type === 'competition' ? 'Competition' : 'Event',
        organizer: org || 'Event organizer',
        organizerAr: org || 'جهة منظمة',
        submitted: created ? `Submitted ${created}` : 'Awaiting review',
        submittedAr: created ? `تم التقديم بتاريخ ${created}` : 'بانتظار المراجعة',
        description: row.description || '',
        descriptionAr: row.description || '',
        status: toAdminStatus(row.status),
        rejectionReason: row.admin_notes || '',
        location: row.location || '',
        requirements: row.requirements || '',
        startDate: row.start_date || '',
        endDate: row.end_date || '',
        registrationStart: row.registration_start_date || '',
        registrationDeadline: row.registration_deadline || '',
        capacity: row.capacity ?? null,
        coverImage: row.cover_image || '',
        prize: row.prize || '',
        minTeamSize: row.min_team_size ?? null,
        maxTeamSize: row.max_team_size ?? null,
    }
}

function formatDate(value) {
    return value ? String(value).slice(0, 10) : ''
}

function formatTeamSize(min, max, ar) {
    if (min == null && max == null) return ''
    const range = min != null && max != null && min !== max ? `${min}–${max}` : `${min ?? max}`
    return ar ? `${range} أعضاء` : `${range} members`
}

export default function AdminEvents() {
    const { language } = useLanguage()
    const ar = language === 'ar'

    const [events, setEvents] = useState([])
    const [counts, setCounts] = useState(null)
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState(null)
    // Every event with a request in flight (two quick decisions must not
    // re-enable each other's buttons)
    const [busySlugs, setBusySlugs] = useState(() => new Set())
    const setBusy = (slug, on) => setBusySlugs((prev) => {
        const next = new Set(prev)
        if (on) next.add(slug); else next.delete(slug)
        return next
    })
    const [activeFilter, setActiveFilter] = useState('pending')
    const [search, setSearch] = useState('')
    // لو الأدمن اختار تبويب بإيده ما نغيّره تلقائياً
    const pickedTab = useRef(false)
    const [rejectModalOpen, setRejectModalOpen] = useState(false)
    const [selectedEvent, setSelectedEvent] = useState(null)
    const [rejectionReason, setRejectionReason] = useState('')
    const [viewingDetailsEvent, setViewingDetailsEvent] = useState(null)
    // الباك بيرجّع الفعاليات صفحات (15)، وبنجيب فقط تبويب واحد وصفحة صفحة
    const [page, setPage] = useState(1)
    const [lastPage, setLastPage] = useState(1)
    const [loadingMore, setLoadingMore] = useState(false)
    const requestId = useRef(0)

    // تبويب الواجهة → قيمة status عند الباك
    const apiStatus = (tab) => (tab === 'pending' ? 'pending_review' : tab)

    const loadEvents = useCallback(async (nextPage = 1) => {
        const myRequest = ++requestId.current
        try {
            const res = await adminEventsService.list({ status: apiStatus(activeFilter), page: nextPage })
            if (myRequest !== requestId.current) return
            const rows = (res?.data || []).map(toEvent).filter((e) => e.status)
            setEvents((prev) => (nextPage === 1 ? rows : [...prev, ...rows]))
            setPage(nextPage)
            setLastPage(res?.meta?.last_page || 1)
            const nextCounts = res?.meta?.counts
            if (nextCounts) setCounts(nextCounts)
            // أول تحميل: افتح على أول تبويب فيه فعاليات بدل تبويب فاضي
            if (!pickedTab.current && nextCounts) {
                pickedTab.current = true
                const first = ['pending', 'approved', 'rejected'].find((st) => (nextCounts[apiStatus(st)] ?? 0) > 0)
                if (first && first !== activeFilter) {
                    setActiveFilter(first)
                    return
                }
            }
            setLoadError(null)
        } catch (error) {
            if (myRequest !== requestId.current) return
            setLoadError(apiErrorMessage(error, ar))
        } finally {
            if (myRequest === requestId.current) {
                setLoading(false)
                setLoadingMore(false)
            }
        }
    }, [ar, activeFilter])

    // بيتنفذ أول مرة وعند تغيير التبويب
    useEffect(() => {
        setLoading(true)
        setEvents([])
        loadEvents(1)
    }, [loadEvents])

    const loadMore = () => {
        setLoadingMore(true)
        loadEvents(page + 1)
    }

    const handleOpenRejectModal = (event) => {
        setSelectedEvent(event)
        setRejectionReason('')
        setRejectModalOpen(true)
    }

    const handleCloseRejectModal = () => {
        setRejectModalOpen(false)
        setSelectedEvent(null)
        setRejectionReason('')
    }

    // Escape closes the top window: the reject dialog first, then the details window.
    useEffect(() => {
        if (!rejectModalOpen && !viewingDetailsEvent) return
        const onKey = (e) => {
            if (e.key !== 'Escape') return
            if (rejectModalOpen) handleCloseRejectModal()
            else setViewingDetailsEvent(null)
        }
        document.addEventListener('keydown', onKey)
        return () => document.removeEventListener('keydown', onKey)
    }, [rejectModalOpen, viewingDetailsEvent])

    const handleConfirmReject = () => {
        const reason = rejectionReason.trim()
        if (!selectedEvent) return
        if (reason.length < 5) {
            toast(ar ? 'سبب الرفض يجب أن يكون 5 أحرف على الأقل' : 'The rejection reason must be at least 5 characters', 'error')
            return
        }
        executeReject(selectedEvent, reason)
        handleCloseRejectModal()
    }

    const executeReject = async (eventItem, reason) => {
        setBusy(eventItem.slug, true)
        try {
            await adminEventsService.reject(eventItem.slug, { admin_notes: reason })
            toast(ar ? `تم رفض فعالية "${eventItem.title}"` : `Event "${eventItem.title}" rejected`, 'error')
            await loadEvents(1)
        } catch (error) {
            toast(apiErrorMessage(error, ar), 'error')
        } finally {
            setBusy(eventItem.slug, false)
        }
    }

    const handleApprove = async (eventItem) => {
        setBusy(eventItem.slug, true)
        try {
            await adminEventsService.approve(eventItem.slug)
            setEvents((prev) => prev.map((e) => (e.slug === eventItem.slug ? { ...e, status: 'approved' } : e)))
            setCounts((prev) => prev ? {
                ...prev,
                pending_review: Math.max(0, (prev.pending_review ?? 1) - 1),
                published: (prev.published ?? 0) + 1,
            } : prev)
            toast(ar ? `تمت الموافقة على فعالية "${eventItem.title}"` : `Event "${eventItem.title}" approved`, 'success')
            loadEvents(1)
        } catch (error) {
            toast(apiErrorMessage(error, ar), 'error')
        } finally {
            setBusy(eventItem.slug, false)
        }
    }

    // Tabs, counts and the visible list are all derived from state, so they
    // update by themselves after an approve/reject.
    const countFor = (status) => {
        if (counts) return counts[status === 'pending' ? 'pending_review' : status] ?? 0
        return events.filter((e) => e.status === status).length
    }
    // Search runs over the events already loaded for this tab (the API list has no search yet).
    const query = search.trim().toLowerCase()
    const visibleEvents = query
        ? events.filter((e) => [e.title, e.organizer, e.location].some((v) => String(v || '').toLowerCase().includes(query)))
        : events

    return (
        <>
            <AppPageHead title={ar ? 'مراجعة الفعاليات | EVENTIFY' : 'Review Events | EVENTIFY'} />
            <AdminMobileHeader />
            <div className="flex min-h-screen">
                <AdminSidebar />
                <main className="flex-1 w-full px-4 md:px-10 pt-6 pb-24 lg:pb-8">
                    <AdminTopbar title={{ en: 'Review Events', ar: 'مراجعة الفعاليات' }} />
                    <div className="flex flex-col md:flex-row gap-4 mb-6">
                    <div className="flex-1 relative">
                        <span className="material-symbols-outlined absolute start-4 top-1/2 -translate-y-1/2 text-outline">search</span>
                        <input
                            className="w-full ps-12 pe-4 py-3 rounded-2xl border border-outline-variant bg-surface-container-lowest focus:ring-2 focus:ring-primary focus:border-transparent transition-all outline-none text-body-md"
                            placeholder={ar ? 'ابحث باسم الفعالية أو الجهة المنظمة...' : 'Search by event or organizer...'}
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </div>
                    <div
                        className="flex flex-wrap gap-2"
                        role="tablist"
                        aria-label="Filter events by status"
                    >
                        {STATUS_TABS.map((tab) => {
                            const active = tab.status === activeFilter
                            return (
                                <button
                                    key={tab.status}
                                    type="button"
                                    className={`relative px-5 py-2 rounded-full font-label-md text-label-md transition-colors ${
                                        active
                                            ? 'text-on-primary'
                                            : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                                    }`}
                                    aria-pressed={active}
                                    onClick={() => { pickedTab.current = true; setActiveFilter(tab.status) }}
                                >
                                    {active && (
                                        <motion.span
                                            layoutId="admin-events-filter-pill"
                                            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                                            className="absolute inset-0 rounded-full bg-primary shadow-sm z-0"
                                        />
                                    )}
                                    <span className="relative z-10">{ar ? tab.ar : tab.en} <span>({countFor(tab.status)})</span></span>
                                </button>
                            )
                        })}
                    </div>
                    </div>
                    {/* id is a styling hook only (staggered entrance in admin.css) */}
                    <div className="space-y-4" id="events-list">
                        {visibleEvents.map((event, idx) => (
                            <div
                                key={event.id}
                                className="section-card row-animated transition-all duration-200"
                                style={{ '--stagger-idx': idx }}
                            >
                                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                                    <div className="event-content-body flex-1">
                                        <div className="flex items-center gap-2 mb-1">
                                            <span className="text-[10px] uppercase tracking-wider text-secondary font-bold">
                                                {typeLabel(event.type, ar)}
                                            </span>
                                            {event.status === 'pending' && (
                                                <span className="badge badge--pending" data-status-badge="">
                                                    <span className="material-symbols-outlined" style={{ fontSize: 14, verticalAlign: 'middle', marginInlineEnd: 4 }}>schedule</span>
                                                    {ar ? 'قيد المراجعة' : 'Pending'}
                                                </span>
                                            )}
                                            {event.status === 'approved' && (
                                                <span className="badge badge--approved" data-status-badge="">
                                                    <span className="material-symbols-outlined" style={{ fontSize: 14, verticalAlign: 'middle', marginInlineEnd: 4 }}>check_circle</span>
                                                    {ar ? 'مقبول' : 'Approved'}
                                                </span>
                                            )}
                                            {event.status === 'rejected' && (
                                                <span className="badge badge--rejected" data-status-badge="">
                                                    <span className="material-symbols-outlined" style={{ fontSize: 14, verticalAlign: 'middle', marginInlineEnd: 4 }}>cancel</span>
                                                    {ar ? 'مرفوض' : 'Rejected'}
                                                </span>
                                            )}
                                        </div>
                                        <h3 className="font-title-lg text-title-lg text-on-surface mt-1">
                                            {event.title}
                                        </h3>
                                        <p className="font-label-md text-label-md text-on-surface-variant mt-1">
                                            {ar ? `بواسطة ${event.organizerAr || event.organizer} · ${event.submittedAr || event.submitted}` : `By ${event.organizer} · ${event.submitted}`}
                                        </p>
                                        <p className="font-body-md text-body-md text-on-surface-variant mt-3 max-w-2xl">
                                            {ar ? (event.descriptionAr || event.description) : event.description}
                                        </p>
                                        {event.status === 'rejected' && event.rejectionReason && (
                                            <p className="mt-3 max-w-2xl text-sm rounded-xl px-3.5 py-2.5 bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300">
                                                <strong>{ar ? 'سبب الرفض: ' : 'Rejection reason: '}</strong>
                                                {event.rejectionReason}
                                            </p>
                                        )}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                                        <button
                                            type="button"
                                            onClick={() => setViewingDetailsEvent(event)}
                                            className="btn-secondary cursor-pointer"
                                        >
                                            {ar ? 'عرض التفاصيل' : 'View Details'}
                                        </button>
                                        {event.status === 'pending' ? (
                                            <>
                                                <button
                                                    type="button"
                                                    className="btn-success cursor-pointer"
                                                    disabled={busySlugs.has(event.slug)}
                                                    onClick={() => handleApprove(event)}
                                                >
                                                    <span
                                                        className={`material-symbols-outlined ${busySlugs.has(event.slug) ? 'animate-spin' : ''}`}
                                                        style={{ fontSize: 18 }}
                                                    >
                                                        {busySlugs.has(event.slug) ? 'progress_activity' : 'check'}
                                                    </span>
                                                    <span>
                                                        {busySlugs.has(event.slug)
                                                            ? (ar ? 'جارٍ القبول...' : 'Approving...')
                                                            : (ar ? 'قبول' : 'Approve')}
                                                    </span>
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn-danger-outline cursor-pointer"
                                                    disabled={busySlugs.has(event.slug)}
                                                    onClick={() => handleOpenRejectModal(event)}
                                                >
                                                    <span className="material-symbols-outlined" style={{ fontSize: 18 }}>close</span>
                                                    <span>{ar ? 'رفض' : 'Reject'}</span>
                                                </button>
                                            </>
                                        ) : event.status === 'approved' ? (
                                            <Link
                                                to={`/admin/events/${event.slug}/registrations`}
                                                state={{ title: event.title }}
                                                className="btn-secondary"
                                            >
                                                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>group</span>
                                                <span>{ar ? 'عرض المسجّلين' : 'View Registrations'}</span>
                                            </Link>
                                        ) : (
                                            <span className="text-xs text-on-surface-variant self-center font-medium px-3 py-1.5 rounded-lg bg-surface-container-low">
                                                {ar ? 'تم اتخاذ القرار' : 'Decision recorded'}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ))}
                        {loading && (
                            <div className="empty-state fade-in"><h3>{ar ? 'جارٍ التحميل...' : 'Loading...'}</h3></div>
                        )}
                        {!loading && loadError && (
                            <div className="empty-state fade-in">
                                <h3>{ar ? 'تعذّر تحميل الفعاليات' : 'Could not load events'}</h3>
                                <p>{loadError}</p>
                                <button type="button" className="btn-secondary cursor-pointer mt-3" onClick={() => { setLoading(true); loadEvents(1) }}>
                                    {ar ? 'إعادة المحاولة' : 'Retry'}
                                </button>
                            </div>
                        )}
                        {!loading && !loadError && visibleEvents.length === 0 && (
                            <div className="empty-state fade-in">
                                <span className="empty-state__icon">
                                    <span className="material-symbols-outlined" aria-hidden="true">
                                        event_busy
                                    </span>
                                </span>
                                <h3>{query ? (ar ? 'لا توجد نتائج' : 'No results') : (ar ? 'لا توجد فعاليات في هذه الحالة' : 'No events in this status')}</h3>
                                <p>{query ? (ar ? 'لا توجد فعاليات مطابقة للبحث.' : 'No events match your search.') : (ar ? 'لا توجد أي فعاليات مطابقة لهذا الفلتر حالياً.' : 'No events match this filter right now.')}</p>
                            </div>
                        )}
                        {!loading && !loadError && page < lastPage && (
                            <div className="flex justify-center pt-2">
                                <button type="button" className="btn-secondary cursor-pointer" onClick={loadMore} disabled={loadingMore}>
                                    {loadingMore ? (ar ? 'جارٍ التحميل...' : 'Loading...') : (ar ? 'تحميل المزيد' : 'Load more')}
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Rejection Reason Modal (Tailwind CSS) */}
                    {rejectModalOpen && (
                        <div
                            className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="reject-event-modal-title"
                            dir={ar ? 'rtl' : 'ltr'}
                            onClick={handleCloseRejectModal}
                        >
                            <div
                                className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-gray-100 dark:border-white/10 p-6 md:p-8 space-y-6 max-h-[calc(100dvh-2rem)] overflow-y-auto animate-in zoom-in-95 duration-200"
                                onClick={(e) => e.stopPropagation()}
                            >
                                {/* Modal Header */}
                                <div className="flex items-start justify-between gap-4">
                                    <div className="flex items-center gap-3">
                                        <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400 flex items-center justify-center flex-shrink-0 border border-red-100 dark:border-red-500/20">
                                            <span className="material-symbols-outlined text-2xl">report_problem</span>
                                        </div>
                                        <div>
                                            <h3 id="reject-event-modal-title" className="text-lg md:text-xl font-bold text-gray-900 dark:text-white">
                                                {ar ? 'سبب الرفض' : 'Rejection Reason'}
                                            </h3>
                                            <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                                                {ar ? 'الفعالية: ' : 'Event: '}
                                                <strong className="text-gray-800 dark:text-gray-200 font-semibold">{selectedEvent?.title}</strong>
                                            </p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={handleCloseRejectModal}
                                        className="text-gray-400 hover:text-gray-600 dark:hover:text-white p-1.5 rounded-xl hover:bg-gray-100 dark:hover:bg-[#23262c] transition-colors cursor-pointer"
                                        aria-label="Close modal"
                                    >
                                        <span className="material-symbols-outlined text-xl">close</span>
                                    </button>
                                </div>

                                {/* Modal Body: Required Textarea */}
                                <div className="space-y-2">
                                    <label htmlFor="event-rejection-reason" className="block text-sm font-semibold text-gray-700 dark:text-gray-300">
                                        {ar ? 'يرجى كتابة سبب رفض الفعالية' : 'Please provide a rejection reason'} <span className="text-red-500">*</span>
                                    </label>
                                    <textarea
                                        id="event-rejection-reason"
                                        rows={4}
                                        required
                                        value={rejectionReason}
                                        onChange={(e) => setRejectionReason(e.target.value)}
                                        maxLength={1000}
                                        placeholder={
                                            ar
                                                ? 'اكتب سبب الرفض بالتفصيل هنا (مثال: محتوى الفعالية غير مكتمل، الموعد يتعارض، الشروط غير مستوفاة)...'
                                                : 'Provide the reason for rejecting this event (e.g. incomplete agenda, missing prerequisites, policy non-compliance)...'
                                        }
                                        className="w-full p-3.5 text-sm bg-gray-50 border border-gray-200 dark:border-white/15 rounded-2xl focus:outline-none focus:border-red-500 focus:bg-white focus:ring-4 focus:ring-red-500/10 transition-all resize-none text-gray-800 dark:text-white"
                                        autoFocus
                                    />
                                    <div className="flex justify-between items-center text-xs text-gray-400 px-1">
                                        <span>{ar ? 'حقل إلزامي لتوثيق سبب القرار' : 'Required to document the rejection decision'}</span>
                                        <span>{rejectionReason.trim().length} / 1000 {ar ? 'حرف' : 'characters'}</span>
                                    </div>
                                </div>

                                {/* Modal Footer / Actions */}
                                <div className="flex items-center justify-end gap-3 pt-3 border-t border-gray-100 dark:border-white/10">
                                    <button
                                        type="button"
                                        onClick={handleCloseRejectModal}
                                        className="px-5 py-2.5 rounded-2xl text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 dark:text-white dark:bg-[#23262c] dark:hover:bg-[#2b2f36] transition-colors cursor-pointer"
                                    >
                                        {ar ? 'إلغاء' : 'Cancel'}
                                    </button>

                                    <button
                                        type="button"
                                        onClick={handleConfirmReject}
                                        disabled={rejectionReason.trim().length < 5}
                                        className={`flex items-center gap-2 px-6 py-2.5 rounded-2xl text-sm font-semibold transition-all cursor-pointer ${
                                            rejectionReason.trim().length < 5
                                                ? 'bg-red-200 dark:bg-red-500/30 text-white cursor-not-allowed opacity-60'
                                                : 'bg-red-600 hover:bg-red-700 text-white shadow-lg shadow-red-600/25 active:scale-95'
                                        }`}
                                    >
                                        <span className="material-symbols-outlined text-lg">check</span>
                                        {ar ? 'تأكيد الرفض' : 'Confirm Reject'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                    {/* Event Details Read-only Modal (Replaces full page review) */}
                    {viewingDetailsEvent && (
                        <div
                            className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="event-details-modal-title"
                            dir={ar ? 'rtl' : 'ltr'}
                            onClick={() => setViewingDetailsEvent(null)}
                        >
                            <div
                                className="w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-gray-100 dark:border-white/10 p-6 md:p-8 space-y-5 animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto"
                                onClick={(e) => e.stopPropagation()}
                            >
                                <div className="flex items-start justify-between gap-4 border-b border-gray-100 dark:border-white/10 pb-4">
                                    <div>
                                        <div className="flex items-center gap-2 mb-1.5">
                                            <span className="text-xs uppercase tracking-wider text-secondary font-bold">
                                                {typeLabel(viewingDetailsEvent.type, ar)}
                                            </span>
                                            {viewingDetailsEvent.status === 'pending' && (
                                                <span className="badge badge--pending">
                                                    {ar ? 'قيد المراجعة' : 'Pending'}
                                                </span>
                                            )}
                                            {viewingDetailsEvent.status === 'approved' && (
                                                <span className="badge badge--approved">
                                                    {ar ? 'مقبول' : 'Approved'}
                                                </span>
                                            )}
                                            {viewingDetailsEvent.status === 'rejected' && (
                                                <span className="badge badge--rejected">
                                                    {ar ? 'مرفوض' : 'Rejected'}
                                                </span>
                                            )}
                                        </div>
                                        <h3 id="event-details-modal-title" className="text-xl font-bold text-gray-900 dark:text-white">
                                            {viewingDetailsEvent.title}
                                        </h3>
                                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                                            {ar ? `بواسطة: ${viewingDetailsEvent.organizerAr || viewingDetailsEvent.organizer} · ${viewingDetailsEvent.submittedAr || viewingDetailsEvent.submitted}` : `By: ${viewingDetailsEvent.organizer} · ${viewingDetailsEvent.submitted}`}
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setViewingDetailsEvent(null)}
                                        className="text-gray-400 hover:text-gray-600 dark:hover:text-white p-1.5 rounded-xl hover:bg-gray-100 dark:hover:bg-[#23262c] transition-colors cursor-pointer"
                                        aria-label="Close modal"
                                    >
                                        <span className="material-symbols-outlined text-xl">close</span>
                                    </button>
                                </div>

                                <div className="space-y-4 text-sm">
                                    {viewingDetailsEvent.status === 'rejected' && viewingDetailsEvent.rejectionReason && (
                                        <div className="rounded-2xl px-4 py-3 bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300">
                                            <h4 className="text-xs font-semibold mb-1">{ar ? 'سبب الرفض' : 'Rejection reason'}</h4>
                                            <p className="leading-relaxed">{viewingDetailsEvent.rejectionReason}</p>
                                        </div>
                                    )}
                                    {viewingDetailsEvent.coverImage && (
                                        <img
                                            src={viewingDetailsEvent.coverImage}
                                            alt={viewingDetailsEvent.title}
                                            className="w-full h-44 object-cover rounded-2xl"
                                        />
                                    )}
                                    <div>
                                        <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-1">
                                            {ar ? 'الوصف' : 'Description'}
                                        </h4>
                                        <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
                                            {ar ? (viewingDetailsEvent.descriptionAr || viewingDetailsEvent.description) : viewingDetailsEvent.description}
                                        </p>
                                    </div>

                                    {viewingDetailsEvent.requirements && (
                                        <div>
                                            <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-1">
                                                {ar ? 'الشروط' : 'Requirements'}
                                            </h4>
                                            <p className="text-gray-700 dark:text-gray-300 leading-relaxed whitespace-pre-line">
                                                {viewingDetailsEvent.requirements}
                                            </p>
                                        </div>
                                    )}

                                    <div className="grid grid-cols-2 gap-3 pt-2">
                                        {[
                                            [ar ? 'الموقع' : 'Location', viewingDetailsEvent.location],
                                            [ar ? 'السعة' : 'Capacity', viewingDetailsEvent.capacity != null ? String(viewingDetailsEvent.capacity) : (ar ? 'غير محدودة' : 'Unlimited')],
                                            [ar ? 'تاريخ البداية' : 'Start date', formatDate(viewingDetailsEvent.startDate)],
                                            [ar ? 'تاريخ النهاية' : 'End date', formatDate(viewingDetailsEvent.endDate)],
                                            [ar ? 'بداية التسجيل' : 'Registration opens', formatDate(viewingDetailsEvent.registrationStart)],
                                            [ar ? 'آخر موعد للتسجيل' : 'Registration deadline', formatDate(viewingDetailsEvent.registrationDeadline)],
                                            ...(viewingDetailsEvent.category === 'Competition' ? [
                                                [ar ? 'الجائزة' : 'Prize', viewingDetailsEvent.prize],
                                                [ar ? 'حجم الفريق' : 'Team size', formatTeamSize(viewingDetailsEvent.minTeamSize, viewingDetailsEvent.maxTeamSize, ar)],
                                            ] : []),
                                        ].filter(([, value]) => value).map(([label, value]) => (
                                            <div key={label} className="rounded-xl bg-surface-container-low p-3.5">
                                                <p className="text-xs font-semibold text-on-surface-variant">{label}</p>
                                                <p className="font-semibold text-sm mt-0.5">{value}</p>
                                            </div>
                                        ))}
                                        <div className="rounded-xl bg-surface-container-low p-3.5">
                                            <p className="text-xs font-semibold text-on-surface-variant">{ar ? 'الجهة المنظمة' : 'Organizer'}</p>
                                            <p className="font-semibold text-sm mt-0.5">{ar ? (viewingDetailsEvent.organizerAr || viewingDetailsEvent.organizer) : viewingDetailsEvent.organizer}</p>
                                        </div>
                                        <div className="rounded-xl bg-surface-container-low p-3.5">
                                            <p className="text-xs font-semibold text-on-surface-variant">{ar ? 'حالة الفعالية' : 'Status'}</p>
                                            <p className="font-semibold text-sm mt-0.5">
                                                {viewingDetailsEvent.status === 'approved' ? (ar ? 'مقبول' : 'Approved') : viewingDetailsEvent.status === 'rejected' ? (ar ? 'مرفوض' : 'Rejected') : (ar ? 'قيد المراجعة' : 'Pending')}
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center justify-end pt-3 border-t border-gray-100 dark:border-white/10">
                                    <button
                                        type="button"
                                        onClick={() => setViewingDetailsEvent(null)}
                                        className="px-5 py-2 rounded-xl text-sm font-semibold bg-gray-100 hover:bg-gray-200 dark:bg-[#23262c] dark:hover:bg-[#2b2f36] text-gray-800 dark:text-white transition-colors cursor-pointer"
                                    >
                                        {ar ? 'إغلاق' : 'Close'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                </main>
            </div>
        </>
    )
}
