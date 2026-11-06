import AppPageHead from '../../components/app/AppPageHead'
import { useState, useEffect, useRef } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { clearSession } from '../../services/api.js'
import LangToggleBtn from '../../components/org/LangToggleBtn'
import '../../styles/org/sidebar.css'
import OrgSidebar, { OrgMobileHeader } from '../../components/org/OrgSidebar'
import '../../styles/admin/admin.css'
import '../../styles/org/org-dashboard.css'
import '../../styles/org/org-applicants.css'
import { useOrgPageControls } from './useOrgPageControls.js'
import { useLanguage } from '../../hooks/useLanguage'
import { getDisplayName, loadAllOpportunities } from './org-opportunities-data.js'

// الفرص المنشورة فقط (قادم / مباشر / منتهي) لها متقدمون؛ المعلقة والمرفوضة غير ظاهرة للطلاب.
// استبعاد بدل تعداد صريح، حتى يبقى متوافقاً مع toAdminStatus بـadmin-events.jsx ومع أي حالة معتمدة
// جديدة (مثل الاسم القديم 'Active') بدون الحاجة لتحديث قائمة ثانية بكل مكان.
function loadPublishedEvents() {
    return loadAllOpportunities()
        .filter(o => o.status !== 'pending' && o.status !== 'rejected')
        .map(o => ({ id: o.id, opp: o, all: Number(o.applicants) || 0 }))
}

const APPLICANTS = [
    { id: 'app-1',  name: 'Alex Rivera',      headline: '3 yrs experience · Computer Vision', avatar: 'A', match: 94, matchTier: 'strong',   skills: ['Python', 'PyTorch', 'React'] },
    { id: 'app-2',  name: 'Nadia Farouk',     headline: 'Final-year CS student',               avatar: 'N', match: 88, matchTier: 'strong',   skills: ['Python', 'ML'] },
    { id: 'app-3',  name: 'Marcus Lee',        headline: 'Product Designer',                    avatar: 'M', match: 76, matchTier: 'moderate', skills: ['UI/UX', 'Three.js'] },
    { id: 'app-4',  name: 'Elena Rodriguez',   headline: 'Data Analyst',                        avatar: 'E', match: 81, matchTier: 'strong',   skills: ['Python', 'Data Viz'] },
    { id: 'app-5',  name: 'Kevin Park',        headline: 'Mobile Developer',                    avatar: 'K', match: 55, matchTier: 'neutral',  skills: ['Flutter'] },
    { id: 'app-6',  name: 'Sara Ahmed',        headline: 'Backend Engineer · 5 yrs',            avatar: 'S', match: 91, matchTier: 'strong',   skills: ['Node.js', 'PostgreSQL'] },
    { id: 'app-7',  name: 'Liam Chen',         headline: 'Full-stack Developer',                avatar: 'L', match: 79, matchTier: 'moderate', skills: ['React', 'Django'] },
    { id: 'app-8',  name: 'Mia Torres',        headline: 'DevOps Engineer',                     avatar: 'M', match: 84, matchTier: 'strong',   skills: ['Docker', 'Kubernetes'] },
    { id: 'app-9',  name: 'Omar Hassan',       headline: 'AI/ML Researcher',                    avatar: 'O', match: 97, matchTier: 'strong',   skills: ['TensorFlow', 'Python'] },
    { id: 'app-10', name: 'Priya Nair',        headline: 'UX Researcher',                       avatar: 'P', match: 68, matchTier: 'moderate', skills: ['Figma', 'User Research'] },
    { id: 'app-11', name: 'James Okafor',      headline: 'Cloud Architect',                     avatar: 'J', match: 86, matchTier: 'strong',   skills: ['AWS', 'Terraform'] },
    { id: 'app-12', name: 'Yuna Kim',          headline: 'Frontend Developer · 2 yrs',          avatar: 'Y', match: 73, matchTier: 'moderate', skills: ['Vue.js', 'TypeScript'] },
]

const INITIAL_STATUSES = {
    'app-1': 'pending',  'app-2': 'pending',  'app-3': 'accepted', 'app-4': 'accepted',
    'app-5': 'rejected', 'app-6': 'accepted', 'app-7': 'pending',  'app-8': 'accepted',
    'app-9': 'pending',  'app-10': 'rejected','app-11': 'accepted','app-12': 'pending',
}

// Uses the shared .badge classes (they carry the dark-mode colors, unlike inline styles).
const BADGE_CLASS = { pending: 'badge--pending', accepted: 'badge--approved', rejected: 'badge--rejected' }

function StatusBadge({ status }) {
    return (
        <span className={`badge ${BADGE_CLASS[status] || BADGE_CLASS.pending}`}>
            {status.charAt(0).toUpperCase() + status.slice(1)}
        </span>
    )
}

function DecisionCell({ applicant, status, onDecision, locked, isRtl }) {
    const [exiting, setExiting] = useState(null)

    function decide(decision) {
        if (locked) return
        setExiting(decision)
        setTimeout(() => {
            onDecision(applicant.id, decision)
            setExiting(null)
        }, 220)
    }

    if (status === 'pending' && locked) {
        return (
            <span className="decision-state decision-state--frozen">
                <span className="material-symbols-outlined">lock</span>
                {isRtl ? 'مجمّد — الفعالية انطلقت' : 'Frozen — Event is live'}
            </span>
        )
    }

    if (status === 'pending') {
        return (
            <div className="decision-actions">
                <button
                    type="button"
                    className={`btn-accept${exiting === 'accepted' ? ' btn--exiting' : ''}`}
                    aria-label={`Accept ${applicant.name}`}
                    onClick={() => decide('accepted')}
                >
                    <span className="material-symbols-outlined" style={{ fontSize: 16 }}>check</span> Accept
                </button>
                <button
                    type="button"
                    className={`btn-reject${exiting === 'rejected' ? ' btn--exiting' : ''}`}
                    aria-label={`Reject ${applicant.name}`}
                    onClick={() => decide('rejected')}
                >
                    <span className="material-symbols-outlined" style={{ fontSize: 16 }}>close</span> Reject
                </button>
            </div>
        )
    }

    return (
        <span className="decision-state">
            <span className="material-symbols-outlined">{status === 'accepted' ? 'check_circle' : 'cancel'}</span>
            {status === 'accepted' ? 'Accepted' : 'Rejected'}
        </span>
    )
}

export default function OrgApplicants() {
    useOrgPageControls({ mobileNavigation: true })
    const { isRtl } = useLanguage()

    const [events, setEvents] = useState(loadPublishedEvents)
    const [searchParams] = useSearchParams()
    const requestedEventId = searchParams.get('event')
    const [currentEventId, setCurrentEventId] = useState(() =>
        events.some(e => e.id === requestedEventId) ? requestedEventId : events[0]?.id
    )

    // إعادة تحميل الفعاليات المنشورة عند العودة لهذه الصفحة بعد تعديلها من مكان آخر
    useEffect(() => {
        const refresh = () => setEvents(loadPublishedEvents())
        window.addEventListener('focus', refresh)
        document.addEventListener('visibilitychange', refresh)
        return () => {
            window.removeEventListener('focus', refresh)
            document.removeEventListener('visibilitychange', refresh)
        }
    }, [])

    // فتح الفرصة المطلوبة عند الوصول من زر "المتقدمون" أثناء وجودك في الصفحة
    // (يعتمد فقط على تغيّر معرّف الرابط نفسه، وليس على تحديث قائمة الفعاليات في الخلفية،
    // حتى لا يلغي اختيار المنظم اليدوي لفرصة أخرى عند عودة التبويب للتركيز)
    useEffect(() => {
        if (requestedEventId && events.some(e => e.id === requestedEventId)) setCurrentEventId(requestedEventId)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [requestedEventId])
    const [activeFilter, setActiveFilter] = useState('all')
    const [statuses, setStatuses] = useState(INITIAL_STATUSES)
    const [eventPanelOpen, setEventPanelOpen] = useState(false)
    const [currentPage, setCurrentPage] = useState(1)
    const [isLoading, setIsLoading] = useState(false)
    const loadingTimer = useRef(null)
    const ITEMS_PER_PAGE = 5

    useEffect(() => {
        if (!eventPanelOpen) return
        const handler = (e) => {
            const toggle = document.getElementById('org-event-toggle')
            const panel = document.getElementById('org-event-panel')
            if (!panel?.contains(e.target) && e.target !== toggle) {
                setEventPanelOpen(false)
            }
        }
        const onKey = (e) => { if (e.key === 'Escape') setEventPanelOpen(false) }
        document.addEventListener('click', handler)
        document.addEventListener('keydown', onKey)
        return () => {
            document.removeEventListener('click', handler)
            document.removeEventListener('keydown', onKey)
        }
    }, [eventPanelOpen])

    function handleEventChange(eventId) {
        if (eventId === currentEventId) { setEventPanelOpen(false); return }
        setEventPanelOpen(false)
        setIsLoading(true)
        clearTimeout(loadingTimer.current)
        loadingTimer.current = setTimeout(() => {
            setCurrentEventId(eventId)
            setActiveFilter('all')
            setCurrentPage(1)
            setIsLoading(false)
        }, 600)
    }

    const currentEvent = events.find(e => e.id === currentEventId) || { opp: null, all: 0 }
    // الفعالية بعد ما تصير مباشرة، الروستر النهائي يتجمّد — القرارات ما عاد يُسمح بتعديلها
    const isEventLive = currentEvent.opp?.status === 'live'

    function handleDecision(id, decision) {
        if (isEventLive) return
        if (statuses[id] === decision) return
        setStatuses(s => ({ ...s, [id]: decision }))
    }

    // الاسم يُعرض من بيانات الفرص بلغة الواجهة، ليطابق اسمها في صفحة الفرص
    const eventName = ev => ev.opp ? getDisplayName(ev.opp, isRtl) : (isRtl ? 'لا توجد فرص منشورة' : 'No published opportunities')
    // بيانات المتقدمين تجريبية ومشتركة بين الفرص؛ الفرصة بلا متقدمين تظهر فارغة
    const eventApplicants = currentEvent.all > 0 ? APPLICANTS : []
    const visibleApplicants = eventApplicants.filter(a =>
        activeFilter === 'all' || statuses[a.id] === activeFilter
    )
    const counts = {
        all:      eventApplicants.length,
        pending:  eventApplicants.filter(a => statuses[a.id] === 'pending').length,
        accepted: eventApplicants.filter(a => statuses[a.id] === 'accepted').length,
        rejected: eventApplicants.filter(a => statuses[a.id] === 'rejected').length,
    }
    const totalPages = Math.max(1, Math.ceil(visibleApplicants.length / ITEMS_PER_PAGE))
    const safePage = Math.min(currentPage, totalPages)
    const paginatedApplicants = visibleApplicants.slice((safePage - 1) * ITEMS_PER_PAGE, safePage * ITEMS_PER_PAGE)

    function handleFilterChange(f) {
        setActiveFilter(f)
        setCurrentPage(1)
    }

    function getPageNumbers(current, total) {
        if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
        const range = []
        for (let i = Math.max(2, current - 1); i <= Math.min(total - 1, current + 1); i++) range.push(i)
        const pages = [1]
        if (range[0] > 2) pages.push('...')
        pages.push(...range)
        if (range[range.length - 1] < total - 1) pages.push('...')
        pages.push(total)
        return pages
    }

    return (
        <>
            <AppPageHead title="Applicants | EVENTIFY" />
            <OrgMobileHeader />
            <div className="flex min-h-screen">
                <OrgSidebar />
                <main className="flex-1 w-full px-4 md:px-10 pt-6 pb-24 lg:pb-8">
                    {/* Global Top Header */}
                    <div className="org-topbar">
                        <h1 className="org-topbar__title">Applicants · {eventName(currentEvent)}</h1>
                        <div className="org-topbar__right">
                            <div className="org-dropdown">
                                <button className="icon-btn" id="org-notif-toggle" type="button" aria-label="Notifications (3 unread)" aria-expanded="false">
                                    <span className="material-symbols-outlined">notifications</span>
                                    <span className="icon-btn__dot" />
                                </button>
                                <div className="org-dropdown__panel org-dropdown__panel--notif" id="org-notif-panel" hidden role="menu" aria-label="Notifications">
                                    <div className="flex items-center justify-between px-3 py-2 border-b border-outline-variant/40 mb-1">
                                        <span className="font-semibold text-xs text-on-surface">Notifications</span>
                                        <span className="text-[11px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full">3 unread</span>
                                    </div>
                                    <div className="space-y-1">
                                        <Link className="org-dropdown__item" to="/org/applicants">
                                            <span className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: "var(--surface-2)", color: "var(--accent)" }}>
                                                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">person_add</span>
                                            </span>
                                            <span className="flex-1 min-w-0">
                                                <span className="block font-medium text-xs leading-snug">Ahmed Ali applied to Global AI Innovation Challenge</span>
                                                <span className="org-dropdown__meta">2 hours ago</span>
                                            </span>
                                        </Link>
                                        <Link className="org-dropdown__item" to="/org/opportunities">
                                            <span className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: "var(--surface-2)", color: "var(--accent)" }}>
                                                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">hourglass_top</span>
                                            </span>
                                            <span className="flex-1 min-w-0">
                                                <span className="block font-medium text-xs leading-snug">DevOps Masterclass is awaiting approval</span>
                                                <span className="org-dropdown__meta">Yesterday</span>
                                            </span>
                                        </Link>
                                        <Link className="org-dropdown__item" to="/org/applicants">
                                            <span className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: "var(--surface-2)", color: "var(--accent)" }}>
                                                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">star</span>
                                            </span>
                                            <span className="flex-1 min-w-0">
                                                <span className="block font-medium text-xs leading-snug">Frontend Wizards received a new 5-star rating</span>
                                                <span className="org-dropdown__meta">2 days ago</span>
                                            </span>
                                        </Link>
                                    </div>
                                    <div className="pt-2 mt-1 border-t border-outline-variant/40">
                                        <Link to="/org/applicants" className="block text-center text-xs font-semibold text-primary hover:underline py-1">View all activity →</Link>
                                    </div>
                                </div>
                            </div>
                            <LangToggleBtn />
                            <button className="theme-toggle icon-btn" type="button" title="Switch theme" aria-label="Switch theme">
                                <span className="material-symbols-outlined icon-dark">dark_mode</span><span className="material-symbols-outlined icon-light">light_mode</span>
                            </button>
                            <div className="org-dropdown">
                                <button className="dash-profile" id="org-profile-toggle" type="button" aria-label="Organization menu" aria-expanded="false">
                                    <span className="dash-profile__avatar">TG</span>
                                    <span style={{ fontSize: 13, fontWeight: 600 }}>TechGenius Labs</span>
                                    <span className="material-symbols-outlined" style={{ fontSize: 18, color: "var(--text-muted)" }}>expand_more</span>
                                </button>
                                <div className="org-dropdown__panel org-dropdown__panel--profile" id="org-profile-panel" hidden role="menu" aria-label="Organization menu">
                                    <div className="px-3 py-2 border-b border-outline-variant/40 mb-1">
                                        <p className="font-semibold text-xs text-on-surface">TechGenius Labs</p>
                                        <p className="text-[11px] text-on-surface-variant truncate">Verified organizer since 2024</p>
                                    </div>
                                    <Link className="org-dropdown__item" to="/org/profile"><span className="material-symbols-outlined text-[18px] text-on-surface-variant" aria-hidden="true">apartment</span><span>Organization Profile</span></Link>
                                    <Link className="org-dropdown__item" to="/org/settings"><span className="material-symbols-outlined text-[18px] text-on-surface-variant" aria-hidden="true">settings</span><span>Settings</span></Link>
                                    <div className="my-1 border-t border-outline-variant/40" />
                                    <Link className="org-dropdown__item text-error hover:bg-error/10" to="/auth/login" onClick={clearSession}>
                                        <span className="material-symbols-outlined text-[18px] text-error" aria-hidden="true">logout</span>
                                        <span className="text-error font-medium">Sign out</span>
                                    </Link>
                                </div>
                            </div>
                        </div>
                    </div>
                    {/* Page Header */}
                    <div className="org-page-header">
                        <nav className="breadcrumb-nav" aria-label="Breadcrumb">
                            <Link to="/org/dashboard">Dashboard</Link>
                            <span className="breadcrumb-sep">/</span>
                            <span className="breadcrumb-current">Applicants</span>
                        </nav>
                        <div className="org-page-header__actions">
                            <div className="org-event-dropdown">
                                <button
                                    className="org-event-btn"
                                    id="org-event-toggle"
                                    type="button"
                                    aria-haspopup="listbox"
                                    aria-expanded={eventPanelOpen}
                                    aria-label="Switch selected opportunity"
                                    onClick={(e) => { e.stopPropagation(); setEventPanelOpen(o => !o) }}
                                >
                                    <span className="event-icon"><span className="material-symbols-outlined" aria-hidden="true">event_note</span></span>
                                    <span className="org-event-btn__name">{eventName(currentEvent)}</span>
                                    <span className="material-symbols-outlined chevron-icon" aria-hidden="true">expand_more</span>
                                </button>
                                <div className="org-event-panel" id="org-event-panel" hidden={!eventPanelOpen} role="listbox" aria-label="Select opportunity">
                                    {events.map(({ id, ...ev }) => (
                                        <button
                                            key={id}
                                            type="button"
                                            className={`org-event-item${id === currentEventId ? ' active' : ''}`}
                                            data-event-id={id}
                                            role="option"
                                            aria-selected={id === currentEventId}
                                            onClick={(e) => { e.stopPropagation(); handleEventChange(id) }}
                                        >
                                            <span className="item-name">{eventName(ev)}</span>
                                            <span className="item-meta">{ev.all} applicants</span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <span className="badge badge--pending" style={{ fontSize: 12 }}>Review applicants</span>
                        </div>
                    </div>
                    {/* تنبيه: الفعالية انطلقت والروستر النهائي صار مجمّداً */}
                    {isEventLive && (
                        <div
                            className="rounded-xl border border-amber-500/30 bg-amber-500/10 dark:bg-amber-500/[0.06] p-3.5 flex items-center gap-3 mb-4"
                            role="status"
                        >
                            <span className="material-symbols-outlined text-amber-600 dark:text-amber-400 text-[20px] flex-shrink-0">lock</span>
                            <div className="text-xs text-on-surface-variant flex-1 min-w-0">
                                <span className="font-bold text-amber-800 dark:text-amber-300">
                                    {isRtl ? 'الفعالية انطلقت بالفعل' : 'This event is already live'}
                                </span>
                                <p className="text-[11px] mt-0.5">
                                    {isRtl
                                        ? 'قائمة المتقدمين النهائية مجمّدة الآن، ولا يمكن تعديل قرارات القبول أو الرفض.'
                                        : 'The final applicant roster is now frozen — accept/reject decisions can no longer be changed.'}
                                </p>
                            </div>
                        </div>
                    )}
                    {/* Status Filter Tabs */}
                    <div className="applicants-filters" role="group" aria-label="Filter applicants by review status">
                        {['all', 'pending', 'accepted', 'rejected'].map(f => (
                            <button
                                key={f}
                                className={`filter-btn${activeFilter === f ? ' active' : ''}`}
                                data-filter={f}
                                type="button"
                                aria-pressed={activeFilter === f}
                                onClick={() => handleFilterChange(f)}
                            >
                                {f.charAt(0).toUpperCase() + f.slice(1)}{' '}
                                <span className="filter-count">{counts[f] ?? 0}</span>
                            </button>
                        ))}
                    </div>
                    {/* Applicants Table Panel */}
                    <section className="applicants-panel">
                        {isLoading ? (
                            <div className="table-skeleton" aria-label="Loading applicants" aria-busy="true">
                                {Array.from({ length: ITEMS_PER_PAGE }).map((_, i) => (
                                    <div key={i} className="skeleton-row" style={{ animationDelay: `${i * 60}ms` }}>
                                        <div className="skeleton-avatar" />
                                        <div className="skeleton-lines">
                                            <div className="skeleton-line skeleton-line--name" />
                                            <div className="skeleton-line skeleton-line--sub" />
                                        </div>
                                        <div className="skeleton-pill" />
                                        <div className="skeleton-chips">
                                            <div className="skeleton-chip" />
                                            <div className="skeleton-chip" />
                                        </div>
                                        <div className="skeleton-badge" />
                                    </div>
                                ))}
                            </div>
                        ) : visibleApplicants.length > 0 ? (
                            <div className="table-scroll">
                                <table className="applicants-table" id="applicants-table">
                                    <caption className="sr-only">Applicants for selected opportunity</caption>
                                    <thead>
                                        <tr>
                                            <th>Applicant</th>
                                            <th>AI Match</th>
                                            <th>Skills</th>
                                            <th>Status</th>
                                            <th style={{ textAlign: "right" }}>Decision</th>
                                        </tr>
                                    </thead>
                                    <tbody key={currentEventId + '-' + activeFilter + '-' + safePage} className="fade-in">
                                        {paginatedApplicants.map(a => (
                                            <tr key={a.id} className="applicant-row" data-status={statuses[a.id]} data-id={a.id}>
                                                <td>
                                                    <div className="applicant-entity">
                                                        <div className="applicant-avatar">{a.avatar}</div>
                                                        <div>
                                                            <Link className="applicant-name" to="/org/applicants">{a.name}</Link>
                                                            <p className="applicant-headline">{a.headline}</p>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td>
                                                    <span className={`match-score match-score--${a.matchTier}`} title={`AI Match Score: ${a.match}%`}>
                                                        {a.match}% match
                                                    </span>
                                                </td>
                                                <td>
                                                    <div className="skills-list">
                                                        {a.skills.map(s => <span key={s} className="skill-chip">{s}</span>)}
                                                    </div>
                                                </td>
                                                <td className="status-cell">
                                                    <StatusBadge status={statuses[a.id]} />
                                                </td>
                                                <td className="decision-cell" style={{ textAlign: "right" }}>
                                                    <DecisionCell applicant={a} status={statuses[a.id]} onDecision={handleDecision} locked={isEventLive} isRtl={isRtl} />
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <div className="applicants-empty fade-in">
                                <div className="applicants-empty__icon">
                                    <span className="material-symbols-outlined" style={{ fontSize: 26 }} aria-hidden="true">group_off</span>
                                </div>
                                <h3 className="applicants-empty__title">No applicants in this category</h3>
                                <p className="applicants-empty__desc">There are no applicants matching the selected status filter.</p>
                                <button type="button" className="btn-secondary mt-2" onClick={() => handleFilterChange('all')}>Show all applicants</button>
                            </div>
                        )}
                        {!isLoading && visibleApplicants.length > 0 && totalPages > 1 && (
                            <div className="pagination-bar">
                                <button
                                    type="button"
                                    className="page-btn page-btn--nav"
                                    disabled={safePage === 1}
                                    onClick={() => setCurrentPage(p => p - 1)}
                                >
                                    Prev
                                </button>
                                {getPageNumbers(safePage, totalPages).map((n, i) =>
                                    n === '...'
                                        ? <span key={`ellipsis-${i}`} className="page-ellipsis">…</span>
                                        : <button
                                            key={n}
                                            type="button"
                                            className={`page-btn${n === safePage ? ' page-btn--active' : ''}`}
                                            aria-current={n === safePage ? 'page' : undefined}
                                            onClick={() => setCurrentPage(n)}
                                          >
                                            {n}
                                          </button>
                                )}
                                <button
                                    type="button"
                                    className="page-btn page-btn--nav"
                                    disabled={safePage === totalPages}
                                    onClick={() => setCurrentPage(p => p + 1)}
                                >
                                    Next
                                </button>
                            </div>
                        )}
                    </section>
                </main>
            </div>
            {/* Mobile Navigation Drawer */}
            
        </>
    )
}
