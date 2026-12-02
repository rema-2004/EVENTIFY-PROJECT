import { useState } from 'react'
import { Link } from 'react-router-dom'
import AppPageHead from '../../components/app/AppPageHead'
import AdminSidebar, { AdminMobileHeader } from '../../components/admin/AdminSidebar'
import AdminTopbar from '../../components/admin/AdminTopbar'
import { useLanguage } from '../../hooks/useLanguage'
import { toast } from '../../utils/toast'
import { loadAllOpportunities, getDisplayName, getDisplayMeta, formatMetaCategory, updateOpportunityStatus } from '../org/org-opportunities-data.js'
import '../../styles/admin/admin.css'

const STATUS_TABS = [
    { status: 'pending', en: 'Pending', ar: 'قيد المراجعة' },
    { status: 'approved', en: 'Approved', ar: 'مقبول' },
    { status: 'rejected', en: 'Rejected', ar: 'مرفوض' },
]

// فرص المنظمين الحقيقية (pending/rejected/live/upcoming/ended) تتجمّع هون بنفس تبويبات الأدمن الثلاثة:
// معتمدة (live/upcoming/ended) تدخل تحت "Approved" لأنها أصلاً اجتازت موافقة الأدمن.
function toAdminStatus(status) {
    if (status === 'rejected') return 'rejected'
    // 'draft' يُحسب كمعلّق هون كمان، اتساقاً مع isUnpublished بـorg-opportunities.jsx
    if (status === 'pending' || status === 'draft') return 'pending'
    return 'approved'
}

// يقرأ نفس بيانات صفحات المنظمة (localStorage) حتى قرار الأدمن ينعكس فوراً عند المنظم، والعكس.
function buildAdminEvents() {
    return loadAllOpportunities().map((opp) => ({
        id: opp.id,
        title: getDisplayName(opp, false),
        category: formatMetaCategory(opp.category, false),
        organizer: opp.organizer || 'Event organizer',
        organizerAr: opp.organizer || 'جهة منظمة',
        submitted: opp.createdAt ? `Submitted ${opp.createdAt.slice(0, 10)}` : 'Awaiting review',
        submittedAr: opp.createdAt ? `تم التقديم بتاريخ ${opp.createdAt.slice(0, 10)}` : 'بانتظار المراجعة',
        description: opp.descriptionEn || opp.description || getDisplayMeta(opp, false),
        descriptionAr: opp.descriptionAr || getDisplayMeta(opp, true),
        status: toAdminStatus(opp.status),
        rejectionReason: opp.rejectionReasonAr || opp.rejectionReason || '',
    }))
}

export default function AdminEvents() {
    const { language } = useLanguage()
    const ar = language === 'ar'

    const [events, setEvents] = useState(buildAdminEvents)
    const [activeFilter, setActiveFilter] = useState('pending')
    const [rejectModalOpen, setRejectModalOpen] = useState(false)
    const [selectedEvent, setSelectedEvent] = useState(null)
    const [rejectionReason, setRejectionReason] = useState('')
    const [viewingDetailsEvent, setViewingDetailsEvent] = useState(null)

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

    const handleConfirmReject = () => {
        if (!rejectionReason.trim() || !selectedEvent) return

        executeReject(selectedEvent.id, rejectionReason.trim())
        handleCloseRejectModal()
    }

    const executeReject = (eventId, reason) => {
        const eventItem = events.find((e) => e.id === eventId)
        // لا نترجم السبب تلقائياً: نحفظه بلغة الأدمن الحالية فقط، وإلا يظهر نص إنجليزي غير مترجم
        // داخل بطاقة "سبب الرفض" العربية عند المنظم (org-create-event.jsx تعتمد على rejectionReasonAr || rejectionReason)
        updateOpportunityStatus(eventId, ar
            ? { status: 'rejected', rejectionReasonAr: reason, rejectionReason: '' }
            : { status: 'rejected', rejectionReason: reason, rejectionReasonAr: '' })
        setEvents(buildAdminEvents())
        toast(ar ? `تم رفض فعالية "${eventItem?.title}"` : `Event "${eventItem?.title}" rejected`, 'error')
    }

    const handleApprove = (eventId) => {
        const eventItem = events.find((e) => e.id === eventId)
        // 'live' = الحالة المعتمدة الأساسية؛ upcoming/live/ended تُشتق منها تلقائياً حسب تواريخ الفعالية
        updateOpportunityStatus(eventId, { status: 'live' })
        setEvents(buildAdminEvents())
        toast(ar ? `تمت الموافقة على فعالية "${eventItem?.title}"` : `Event "${eventItem?.title}" approved`, 'success')
    }

    // Tabs, counts and the visible list are all derived from state, so they
    // update by themselves after an approve/reject.
    const countFor = (status) => events.filter((e) => e.status === status).length
    const visibleEvents = events.filter((e) => e.status === activeFilter)

    return (
        <>
            <AppPageHead title="Review Events | EVENTIFY" />
            <AdminMobileHeader />
            <div className="flex min-h-screen">
                <AdminSidebar />
                <main className="flex-1 w-full px-4 md:px-10 pt-6 pb-24 lg:pb-8">
                    <AdminTopbar title="Review Events" />
                    <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
                        <div>
                            <p className="text-on-surface-variant font-body-md mt-1">
                                Approve or reject events submitted by organizers before they go
                                live.
                            </p>
                        </div>
                    </div>
                    <div
                        className="flex flex-wrap gap-2 mb-6"
                        role="tablist"
                        aria-label="Filter events by status"
                    >
                        {STATUS_TABS.map((tab) => {
                            const active = tab.status === activeFilter
                            return (
                                <button
                                    key={tab.status}
                                    type="button"
                                    className={`px-5 py-2 rounded-full font-label-md text-label-md ${
                                        active
                                            ? 'bg-primary text-on-primary'
                                            : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high transition-colors'
                                    }`}
                                    aria-pressed={active}
                                    onClick={() => setActiveFilter(tab.status)}
                                >
                                    {ar ? tab.ar : tab.en} <span>({countFor(tab.status)})</span>
                                </button>
                            )
                        })}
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
                                                {event.category}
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
                                                    onClick={() => handleApprove(event.id)}
                                                >
                                                    <span className="material-symbols-outlined" style={{ fontSize: 18 }}>check</span>
                                                    <span>{ar ? 'قبول' : 'Approve'}</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn-danger-outline cursor-pointer"
                                                    onClick={() => handleOpenRejectModal(event)}
                                                >
                                                    <span className="material-symbols-outlined" style={{ fontSize: 18 }}>close</span>
                                                    <span>{ar ? 'رفض' : 'Reject'}</span>
                                                </button>
                                            </>
                                        ) : event.status === 'approved' ? (
                                            <Link
                                                to={`/admin/events/${event.id}/registrations`}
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
                        {visibleEvents.length === 0 && (
                            <div className="empty-state fade-in">
                                <span className="empty-state__icon">
                                    <span className="material-symbols-outlined" aria-hidden="true">
                                        event_busy
                                    </span>
                                </span>
                                <h3>{ar ? 'لا توجد فعاليات في هذه الحالة' : 'No events in this status'}</h3>
                                <p>{ar ? 'لا توجد أي فعاليات مطابقة لهذا الفلتر حالياً.' : 'No events match this filter right now.'}</p>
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
                                className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-gray-100 dark:border-white/10 p-6 md:p-8 space-y-6 animate-in zoom-in-95 duration-200"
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
                                        <span>{rejectionReason.trim().length} {ar ? 'حرف' : 'characters'}</span>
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
                                        disabled={!rejectionReason.trim()}
                                        className={`flex items-center gap-2 px-6 py-2.5 rounded-2xl text-sm font-semibold transition-all cursor-pointer ${
                                            !rejectionReason.trim()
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
                                                {viewingDetailsEvent.category}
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
                                    <div>
                                        <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-1">
                                            {ar ? 'الوصف' : 'Description'}
                                        </h4>
                                        <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
                                            {ar ? (viewingDetailsEvent.descriptionAr || viewingDetailsEvent.description) : viewingDetailsEvent.description}
                                        </p>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3 pt-2">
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
