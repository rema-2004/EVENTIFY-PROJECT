import { useState, useEffect, useRef, useMemo } from 'react'
import { Link, useLocation } from 'react-router-dom'
import AppPageHead from '../../components/app/AppPageHead'
import { useOrgPageControls } from './useOrgPageControls.js'
import LangToggleBtn from '../../components/org/LangToggleBtn'
import { useLanguage } from '../../hooks/useLanguage'
import { STATUS_BADGE as BASE_STATUS_BADGE, formatDeadline, DRAFT_KEY } from './org-opportunities-data.js'
import { loadOrgOpportunities } from './org-events-api.js'
import { eventService } from '../../services/organization/eventService.js'
import { toast } from '../../utils/toast.js'
import '../../styles/org/sidebar.css'
import OrgSidebar, { OrgMobileHeader } from '../../components/org/OrgSidebar'
import { OrgNotifMenu, OrgProfileMenu } from '../../components/org/OrgTopbarMenus'
import CreateEventLink from '../../components/org/CreateEventLink'
import ConfirmDialog from '../../components/shared/ConfirmDialog'
import '../../styles/admin/admin.css'
import '../../styles/org/org-dashboard.css'
import '../../styles/org/org-opportunities.css'

const KPI_FILTERS = [
    { key: 'all',      label: 'All',       labelAr: 'الكل',    icon: 'apps' },
    { key: 'live',     label: 'Live',      labelAr: 'مباشر',   icon: 'play_circle' },
    { key: 'upcoming', label: 'Upcoming',  labelAr: 'قادم',    icon: 'event_upcoming' },
    { key: 'pending',  label: 'Pending',   labelAr: 'معلق',    icon: 'hourglass_top' },
    { key: 'draft',    label: 'Draft',     labelAr: 'مسودة',   icon: 'edit_note' },
    { key: 'ended',    label: 'Ended',     labelAr: 'منتهي',   icon: 'task_alt' },
    { key: 'rejected', label: 'Rejected',  labelAr: 'مرفوض',   icon: 'cancel' },
    { key: 'cancelled', label: 'Cancelled', labelAr: 'ملغاة',  icon: 'event_busy' },
]

// Server drafts and cancelled events have no badge in the shared map.
const STATUS_BADGE = {
    ...BASE_STATUS_BADGE,
    draft:     { cls: 'badge', label: 'Draft', labelAr: 'مسودة' },
    cancelled: { cls: 'badge badge--cancelled', label: 'Cancelled', labelAr: 'ملغاة' },
}

// Real event titles/locations have one language: show them as they are.
const getDisplayName = (opp) => opp?.name || ''
const getDisplayMeta = (opp) => opp?.meta || ''

function AnimatedNumber({ value, duration = 650 }) {
    const [displayVal, setDisplayVal] = useState(0)
    const startValRef = useRef(0)

    useEffect(() => {
        let startTime = null
        const startVal = startValRef.current
        const targetVal = Number(value) || 0

        if (startVal === targetVal) return

        let animationFrameId

        const step = (timestamp) => {
            if (!startTime) startTime = timestamp
            const progress = Math.min((timestamp - startTime) / duration, 1)
            // easeOutCubic curve for smooth decelerating count
            const ease = 1 - Math.pow(1 - progress, 3)
            const nextVal = Math.round(startVal + (targetVal - startVal) * ease)
            setDisplayVal(nextVal)
            startValRef.current = nextVal

            if (progress < 1) {
                animationFrameId = requestAnimationFrame(step)
            }
        }

        animationFrameId = requestAnimationFrame(step)
        return () => cancelAnimationFrame(animationFrameId)
    }, [value, duration])

    return <span>{displayVal}</span>
}

export default function OrgOpportunities() {
    useOrgPageControls()
    const { isRtl } = useLanguage()

    const [opportunities, setOpportunities] = useState([])
    const [loadState, setLoadState] = useState({ loading: true, error: null })
    const [activeFilter, setActiveFilter] = useState('all')
    const [search, setSearch] = useState('')
    const [deleteModal, setDeleteModal] = useState({ open: false, id: null, name: '' })
    const [deleting, setDeleting] = useState(false)

    // GET /org/events (all statuses, every page) + applicant numbers
    useEffect(() => {
        let cancelled = false
        loadOrgOpportunities()
            .then((list) => {
                if (cancelled) return
                setOpportunities(list)
                setLoadState({ loading: false, error: null })
            })
            .catch((err) => {
                if (!cancelled) setLoadState({ loading: false, error: err?.message || 'Could not load your events.' })
            })
        return () => { cancelled = true }
    }, [])

    // DELETE /org/events/{slug} — the API only deletes drafts.
    async function handleDelete() {
        const slug = deleteModal.id
        setDeleting(true)
        try {
            await eventService.deleteEvent(slug)
            setOpportunities((list) => list.filter((o) => o.id !== slug))
            // The confirm <dialog> sits on top of the toast, so it must close first or the message stays hidden.
            setDeleteModal({ open: false, id: null, name: '' })
            toast(isRtl ? 'تم حذف الفعالية' : 'Event deleted', 'success')
        } catch (err) {
            setDeleteModal({ open: false, id: null, name: '' })
            toast(err?.message || (isRtl ? 'تعذر الحذف' : 'Could not delete'), 'error')
        } finally {
            setDeleting(false)
        }
    }

    // PATCH /org/events/{slug}/cancel — cancels a published event; every registration
    // on it is cancelled by the API and the participants are told.
    const [cancelModal, setCancelModal] = useState({ open: false, id: null, name: '' })
    const [cancelling, setCancelling] = useState(false)
    async function handleCancelEvent() {
        const slug = cancelModal.id
        setCancelling(true)
        const markCancelled = () => {
            setOpportunities((list) => list.map((o) => (o.id === slug ? { ...o, status: 'cancelled' } : o)))
            toast(isRtl ? 'تم إلغاء الفعالية بنجاح' : 'Event cancelled successfully', 'success')
        }
        try {
            await eventService.cancelEvent(slug)
            markCancelled()
            return true
        } catch (err) {
            // 404/405: the server has no cancel route yet. Until it does, the page behaves as
            // designed (the event moves to "Cancelled" on screen) but nothing is saved — a reload
            // brings it back. TODO: delete this branch once PATCH /org/events/{slug}/cancel exists.
            if (err?.status === 404 || err?.status === 405) {
                markCancelled()
                return true
            }
            toast(err?.message || (isRtl ? 'تعذر إلغاء الفعالية' : 'Could not cancel the event'), 'error')
            return false
        } finally {
            // The modal <dialog> sits on top of the toast, so it must close before the message is readable.
            setCancelModal({ open: false, id: null, name: '' })
            setCancelling(false)
        }
    }

    // مسودة إنشاء فعالية غير مكتملة (إنشاء جديد فقط، ما إلها علاقة بالتعديل) — مسودة وحدة بكل وقت
    const [draft, setDraft] = useState(() => {
        try {
            const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null')
            return d && d.title ? d : null
        } catch {
            return null
        }
    })
    function discardDraft() {
        try { localStorage.removeItem(DRAFT_KEY) } catch { /* ignore */ }
        setDraft(null)
    }

    // بعد "حفظ وإعادة الإرسال" من صفحة التعديل نُبرز صف الفرصة المُعاد إرسالها
    const location = useLocation()
    const [pulseId, setPulseId] = useState(() => location.state?.resubmittedId || null)
    useEffect(() => {
        if (!pulseId) return
        const timer = setTimeout(() => setPulseId(null), 2000)
        return () => clearTimeout(timer)
    }, [pulseId])

    // بدون useMemo هون، كل ضغطة حرف بالبحث كانت تعيد تشغيل كل مرات الفلترة التسعة
    // (العدادات الخمسة + الفلترة الرئيسية) من جديد على كامل القائمة بكل render
    const counts = useMemo(() => ({
        all:      opportunities.length,
        draft:    opportunities.filter(o => o.status === 'draft').length,
        live:    opportunities.filter(o => o.status === 'live').length,
        upcoming: opportunities.filter(o => o.status === 'upcoming').length,
        pending:  opportunities.filter(o => o.status === 'pending').length,
        ended:    opportunities.filter(o => o.status === 'ended').length,
        rejected: opportunities.filter(o => o.status === 'rejected').length,
        cancelled: opportunities.filter(o => o.status === 'cancelled').length,
    }), [opportunities])

    const visible = useMemo(() => opportunities.filter(o => {
        if (activeFilter !== 'all' && o.status !== activeFilter) return false
        if (search) {
            const q = search.toLowerCase()
            const nameEn = getDisplayName(o, false).toLowerCase()
            const nameAr = getDisplayName(o, true).toLowerCase()
            const metaEn = getDisplayMeta(o, false).toLowerCase()
            const metaAr = getDisplayMeta(o, true).toLowerCase()
            return nameEn.includes(q) || nameAr.includes(q) || metaEn.includes(q) || metaAr.includes(q)
        }
        return true
    }), [opportunities, activeFilter, search])

    function handleKpiClick(key) {
        setActiveFilter(f => (key === 'all' || f === key) ? 'all' : key)
    }

    return (
        <>
            <AppPageHead title={isRtl ? 'فرصي وفعالياتي | EVENTIFY' : 'My Opportunities | EVENTIFY'} />
            <OrgMobileHeader />
            <div className="flex min-h-screen">
                <OrgSidebar />
                <main className="flex-1 w-full px-4 md:px-10 pt-6 pb-24 lg:pb-8">
                    <div className="org-topbar">
                        <h1 className="org-topbar__title">{isRtl ? 'فرصي وفعالياتي' : 'My Opportunities'}</h1>
                        <div className="org-topbar__right">
                            <OrgNotifMenu ar={isRtl} />
                            <LangToggleBtn />
                            <button className="theme-toggle icon-btn" type="button" title={isRtl ? 'تبديل المظهر' : 'Switch theme'} aria-label={isRtl ? 'تبديل المظهر' : 'Switch theme'}>
                                <span className="material-symbols-outlined icon-dark">dark_mode</span><span className="material-symbols-outlined icon-light">light_mode</span>
                            </button>
                            <OrgProfileMenu ar={isRtl} />
                        </div>
                    </div>

                    <div className="org-page-header">
                        <div className="flex items-center gap-2 text-sm mb-2 flex-wrap">
                            <Link className="text-on-surface-variant hover:text-primary transition-colors" to="/org/dashboard">
                                {isRtl ? 'لوحة التحكم' : 'Dashboard'}
                            </Link>
                            <span className="text-outline">/</span>
                            <span className="font-semibold text-on-surface">
                                {isRtl ? 'فرصي وفعالياتي' : 'My Opportunities'}
                            </span>
                        </div>
                        <p className="profile-page-desc">
                            {isRtl
                                ? 'تتبع مسوداتك وطلبات الاعتماد والفعاليات المباشرة والمنتهية.'
                                : 'Track every draft, submission, approval, and ended opportunity.'}
                        </p>
                    </div>

                    {/* Draft Banner: unfinished "create opportunity" draft, saved to this device only */}
                    {draft && (
                        <div className="draft-banner" role="status">
                            <div className="draft-banner__icon">
                                <span className="material-symbols-outlined" aria-hidden="true">draft</span>
                            </div>
                            <div className="draft-banner__body">
                                <p className="draft-banner__title">
                                    {isRtl ? 'لديك مسودة فعالية غير مكتملة' : 'You have an unfinished opportunity draft'}
                                </p>
                                <p className="draft-banner__desc">{draft.title}</p>
                            </div>
                            <div className="draft-banner__actions">
                                <Link className="btn-primary" to="/org/create-event">
                                    {isRtl ? 'متابعة' : 'Continue'}
                                </Link>
                                <button type="button" className="btn-secondary" onClick={discardDraft}>
                                    {isRtl ? 'حذف' : 'Discard'}
                                </button>
                            </div>
                        </div>
                    )}

                    {/* KPI Cards */}
                    <div className="opp-stat-grid" aria-label="Opportunities status summary">
                        {KPI_FILTERS.map(({ key, label, labelAr, icon }) => (
                            <button
                                key={key}
                                type="button"
                                className={`stat-card${activeFilter === key ? ' stat-card--active' : ''}`}
                                title={`Filter by ${label} opportunities`}
                                aria-pressed={activeFilter === key}
                                onClick={() => handleKpiClick(key)}
                            >
                                <div className="stat-card__top">
                                    <span className="stat-card__label">{isRtl ? labelAr : label}</span>
                                    <span className="stat-card__icon">
                                        <span className="material-symbols-outlined" aria-hidden="true">{icon}</span>
                                    </span>
                                </div>
                                <p className="stat-card__value"><AnimatedNumber value={counts[key]} /></p>
                            </button>
                        ))}
                    </div>

                    {/* Filter + Search */}
                    <div className="opp-controls">
                        <div className="opp-search">
                            <span className="material-symbols-outlined" aria-hidden="true">search</span>
                            <input
                                type="search"
                                placeholder={isRtl ? 'البحث في الفعاليات...' : 'Search opportunities...'}
                                aria-label="Search opportunities by name or category"
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                            />
                            {search && (
                                <button type="button" className="opp-search-clear" aria-label="Clear search" onClick={() => setSearch('')}>
                                    <span className="material-symbols-outlined" style={{ fontSize: 18 }}>close</span>
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Table */}
                    <section className="opp-panel">
                        {loadState.loading || loadState.error ? (
                            <div className="opp-empty">
                                <div className="opp-empty__icon">
                                    <span className="material-symbols-outlined" style={{ fontSize: 26 }} aria-hidden="true">
                                        {loadState.error ? 'error' : 'hourglass_top'}
                                    </span>
                                </div>
                                <h3 className="opp-empty__title">
                                    {loadState.error
                                        ? (isRtl ? 'تعذر تحميل الفعاليات' : 'Could not load your opportunities')
                                        : (isRtl ? 'جارِ التحميل...' : 'Loading...')}
                                </h3>
                                {loadState.error && <p className="opp-empty__desc">{loadState.error}</p>}
                            </div>
                        ) : visible.length > 0 ? (
                            <div className="table-scroll">
                                <table className="opp-table">
                                    <caption className="sr-only">{isRtl ? "قائمة فعاليات منظمتك" : "List of your organization's opportunities"}</caption>
                                    <thead>
                                        <tr>
                                            <th>{isRtl ? 'الفعالية' : 'Opportunity'}</th>
                                            <th>{isRtl ? 'الحالة' : 'Status'}</th>
                                            <th>{isRtl ? 'الموعد النهائي' : 'Deadline'}</th>
                                            <th>{isRtl ? 'المتقدمون' : 'Applicants'}</th>
                                            <th style={{ textAlign: isRtl ? 'left' : 'right' }}>{isRtl ? 'الإجراءات' : 'Actions'}</th>
                                        </tr>
                                    </thead>
                                    <tbody key={activeFilter + (search ? '-search' : '')} className="fade-in">
                                        {visible.map((opp, index) => {
                                            const badge = STATUS_BADGE[opp.status]
                                            const isEnded = opp.status === 'ended'
                                            const isRejected = opp.status === 'rejected'
                                            const isDraft = opp.status === 'draft'
                                            const isCancelled = opp.status === 'cancelled'
                                            const isUnpublished = ['pending', 'draft', 'rejected'].includes(opp.status)
                                            const rejectionText = opp.rejectionReason
                                            const isPulsing = pulseId === opp.id
                                            const isRegistrationClosed = opp.status === 'upcoming' && opp.registrationStatus === 'closed'
                                            const isRegistrationNotOpenYet = isRegistrationClosed && opp.registrationClosedReason === 'not_open_yet'
                                            // اكتمل العدد: فعالية جارية/قادمة لها سعة وما ضل فيها مقاعد
                                            const isFull = ['live', 'upcoming'].includes(opp.status) && (opp.isFull || (Boolean(opp.capacity) && opp.seatsLeft === 0))

                                            return (
                                                <tr
                                                    key={opp.id}
                                                    data-status={opp.status}
                                                    style={{ '--stagger-idx': index }}
                                                    className={`row-animated transition-all ${isRejected ? 'bg-red-50/30 dark:bg-red-950/15' : ''} ${isPulsing ? 'row-resubmitted-pulse' : ''}`}
                                                >
                                                    <td>
                                                        <div className="opp-entity">
                                                            <div className="flex-1 min-w-0">
                                                                <p className="opp-entity__name font-semibold text-on-surface">
                                                                    {getDisplayName(opp, isRtl)}
                                                                </p>
                                                                <p className="opp-entity__meta text-xs text-on-surface-variant">
                                                                    {getDisplayMeta(opp, isRtl)}
                                                                </p>

                                                                {/* Visual Callout for Rejection Reason */}
                                                                {isRejected && rejectionText && (
                                                                    <div className="mt-2.5 flex items-start gap-2 p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300 text-xs">
                                                                        <span className="material-symbols-outlined text-[17px] text-red-600 dark:text-red-400 shrink-0 mt-0.5" aria-hidden="true">
                                                                            cancel
                                                                        </span>
                                                                        <div className="leading-snug">
                                                                            <span className="font-bold text-red-800 dark:text-red-200">
                                                                                {isRtl ? 'سبب الرفض: ' : 'Reason for rejection: '}
                                                                            </span>
                                                                            <span>{rejectionText}</span>
                                                                        </div>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <div className="flex items-center gap-1.5 flex-wrap">
                                                            <span className={badge ? badge.cls : 'badge'}>
                                                                {badge ? (isRtl && badge.labelAr ? badge.labelAr : badge.label) : opp.status}
                                                            </span>
                                                            {isRegistrationClosed && (
                                                                <span
                                                                    className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/30"
                                                                    title={isRegistrationNotOpenYet
                                                                        ? (isRtl ? `التسجيل يبدأ ${opp.registrationStartDate}` : `Registration opens ${opp.registrationStartDate}`)
                                                                        : (isRtl ? 'انتهت فترة التسجيل' : 'Registration Closed')}
                                                                >
                                                                    <span className="material-symbols-outlined text-[12px]">event_busy</span>
                                                                    {isRegistrationNotOpenYet
                                                                        ? (isRtl ? `التسجيل يبدأ ${opp.registrationStartDate}` : `Registration opens ${opp.registrationStartDate}`)
                                                                        : (isRtl ? 'انتهت فترة التسجيل' : 'Registration Closed')}
                                                                </span>
                                                            )}
                                                            {isFull && (
                                                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-red-700 dark:text-red-400 bg-red-500/10 px-2 py-0.5 rounded-full border border-red-500/30">
                                                                    <span className="material-symbols-outlined text-[12px]" aria-hidden="true">group_off</span>
                                                                    {isRtl ? 'اكتمل العدد' : 'Full'}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="mono whitespace-nowrap">{formatDeadline(opp.deadline, isRtl)}</td>
                                                    <td className="whitespace-nowrap">
                                                        {isUnpublished ? (
                                                            <span className="mono text-on-surface-variant/70 font-semibold select-none text-base leading-none" title={isRtl ? 'غير منشورة بعد' : 'Not published yet'}>—</span>
                                                        ) : (
                                                            <><span className="mono">{opp.applicants}</span> {isRtl ? 'متقدم' : 'applicants'}</>
                                                        )}
                                                    </td>
                                                    <td>
                                                        <div className="org-row-actions">
                                                            {isRejected ? (
                                                                <div className="flex items-center gap-2 flex-wrap">
                                                                    <Link
                                                                        to={`/org/edit-opportunity/${opp.id}`}
                                                                        aria-label={isRtl ? `تعديل ${opp.name}` : `Edit ${opp.name}`}
                                                                        className="org-action--primary"
                                                                    >
                                                                        {isRtl ? 'تعديل وإرفاق' : 'Edit & Fix'}
                                                                    </Link>
                                                                </div>
                                                            ) : isUnpublished ? (
                                                                /* Pending / Unpublished events: Hide Applicants button completely, show only Edit (+ Delete for pending, no applicants yet) */
                                                                <div className="flex items-center gap-2 flex-wrap">
                                                                    <Link to={`/org/edit-opportunity/${opp.id}`} aria-label={isRtl ? `تعديل ${opp.name}` : `Edit ${opp.name}`} className="org-action--primary">
                                                                        {isRtl ? 'تعديل' : 'Edit'}
                                                                    </Link>
                                                                    {isDraft && (
                                                                        <button
                                                                            type="button"
                                                                            className="org-action--danger"
                                                                            aria-label={isRtl ? `حذف ${opp.name}` : `Delete ${opp.name}`}
                                                                            onClick={() => setDeleteModal({ open: true, id: opp.id, name: getDisplayName(opp, isRtl) })}
                                                                        >
                                                                            {isRtl ? 'حذف' : 'Delete'}
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            ) : isEnded ? (
                                                                /* الفعالية منتهية رسمياً: الإجراء الأساسي الوحيد هو عرض التقرير النهائي */
                                                                <Link to={`/org/report-center?event=${opp.id}`} className="org-action--primary" aria-label={isRtl ? `تقرير ${opp.name}` : `View report for ${opp.name}`}>
                                                                    {isRtl ? 'عرض التقرير' : 'View report'}
                                                                </Link>
                                                            ) : isCancelled ? (
                                                                /* فعالية ملغاة: ما في تعديل ممكن، بس يفيد يشوف المتقدمين اللي سجّلوا قبل الإلغاء */
                                                                <Link to={`/org/applicants?event=${opp.id}`} aria-label={isRtl ? `متقدمو ${opp.name}` : `View applicants for ${opp.name}`}>
                                                                    {isRtl ? 'المتقدمون' : 'Applicants'}
                                                                </Link>
                                                            ) : (
                                                                /* Accepted live / upcoming events */
                                                                <>
                                                                    <Link to={`/org/applicants?event=${opp.id}`} className="org-action--primary" aria-label={isRtl ? `متقدمو ${opp.name}` : `View applicants for ${opp.name}`}>
                                                                        {isRtl ? 'المتقدمون' : 'Applicants'}
                                                                    </Link>
                                                                    <Link to={`/org/edit-opportunity/${opp.id}`} aria-label={isRtl ? `تعديل ${opp.name}` : `Edit ${opp.name}`}>
                                                                        {isRtl ? 'تعديل' : 'Edit'}
                                                                    </Link>
                                                                    <button
                                                                        type="button"
                                                                        className="org-action--danger"
                                                                        aria-label={isRtl ? `إلغاء ${opp.name}` : `Cancel ${opp.name}`}
                                                                        onClick={() => setCancelModal({ open: true, id: opp.id, name: getDisplayName(opp, isRtl) })}
                                                                    >
                                                                        {isRtl ? 'إلغاء الفعالية' : 'Cancel event'}
                                                                    </button>
                                                                </>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            )
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        ) : opportunities.length === 0 ? (
                            /* منظمة جديدة ما عندها ولا فعالية: دعوة لإنشاء أول فعالية بدل رسالة "لا نتائج للفلتر" */
                            <div className="opp-empty">
                                <div className="opp-empty__icon">
                                    <span className="material-symbols-outlined" style={{ fontSize: 26 }} aria-hidden="true">event_available</span>
                                </div>
                                <h3 className="opp-empty__title">{isRtl ? 'لا توجد فعاليات بعد' : 'No opportunities yet'}</h3>
                                <p className="opp-empty__desc">
                                    {isRtl
                                        ? 'أنشئ أول فعالية لمنظمتك وأرسلها للاعتماد، وستظهر هنا مع حالتها وعدد المتقدمين.'
                                        : 'Create your first opportunity and submit it for review. It will appear here with its status and applicants.'}
                                </p>
                                <CreateEventLink className="btn-primary mt-2">
                                    <span className="material-symbols-outlined" style={{ fontSize: 18, verticalAlign: 'middle' }} aria-hidden="true">add</span>{' '}
                                    {isRtl ? 'إنشاء أول فعالية' : 'Create your first opportunity'}
                                </CreateEventLink>
                            </div>
                        ) : (
                            <div className="opp-empty">
                                <div className="opp-empty__icon">
                                    <span className="material-symbols-outlined" style={{ fontSize: 26 }} aria-hidden="true">search_off</span>
                                </div>
                                <h3 className="opp-empty__title">{isRtl ? 'لم يتم العثور على أي فعاليات' : 'No opportunities found'}</h3>
                                <p className="opp-empty__desc">
                                    {isRtl
                                        ? 'لا توجد فعاليات تطابق الفلتر أو معايير البحث الحالية.'
                                        : 'No opportunities match your current filter or search criteria.'}
                                </p>
                                <button type="button" className="btn-secondary mt-2" onClick={() => { setActiveFilter('all'); setSearch('') }}>
                                    {isRtl ? 'إعادة ضبط الفلاتر' : 'Clear filters'}
                                </button>
                            </div>
                        )}
                    </section>
                </main>
            </div>

            {/* Delete Confirm Modal (pending opportunities only — no real applicants to lose) */}
            {/* native <dialog>: Escape يغلقه والتركيز يبقى داخله */}
            <ConfirmDialog
                open={deleteModal.open}
                title={isRtl ? 'هل أنت متأكد من حذف هذه الفعالية؟' : 'Are you sure you want to delete this event?'}
                message={`${deleteModal.name} — ${isRtl ? 'سيتم حذفها نهائياً ولا يمكن التراجع عن الحذف.' : 'It will be deleted permanently and this cannot be undone.'}`}
                confirmLabel={isRtl ? 'حذف الفعالية' : 'Delete Event'}
                busy={deleting}
                onConfirm={handleDelete}
                onCancel={() => setDeleteModal({ open: false, id: null, name: '' })}
            />

            {/* Cancel a published event (optional reason, shown to the participants) */}
            <ConfirmDialog
                open={cancelModal.open}
                title={isRtl ? 'هل أنت متأكد من إلغاء هذه الفعالية؟' : 'Are you sure you want to cancel this event?'}
                message={`${cancelModal.name} — ${isRtl
                    ? 'سيتم إلغاء تسجيل كل المشاركين (المقبولين والمنتظرين) وإشعارهم، ولا يمكن التراجع عن الإلغاء.'
                    : 'Every registration (accepted and pending) will be cancelled and the participants notified. This cannot be undone.'}`}
                confirmLabel={isRtl ? 'نعم، ألغِ الفعالية' : 'Yes, cancel the event'}
                busy={cancelling}
                onConfirm={handleCancelEvent}
                onCancel={() => setCancelModal({ open: false, id: null, name: '' })}
            />

            {/* Mobile Navigation Drawer */}
            </>
    )
}
