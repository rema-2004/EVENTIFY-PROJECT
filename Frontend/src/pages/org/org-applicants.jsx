import { motion } from 'framer-motion'
import AppPageHead from '../../components/app/AppPageHead'
import { useState, useEffect, useRef, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import LangToggleBtn from '../../components/org/LangToggleBtn'
import '../../styles/org/sidebar.css'
import OrgSidebar, { OrgMobileHeader } from '../../components/org/OrgSidebar'
import { OrgNotifMenu, OrgProfileMenu } from '../../components/org/OrgTopbarMenus'
import ReasonDialog from '../../components/org/ReasonDialog'
import ApplicantProfileDialog from '../../components/org/ApplicantProfileDialog'
import TeamProfileDialog from '../../components/org/TeamProfileDialog'

import '../../styles/admin/admin.css'
import '../../styles/org/org-dashboard.css'
import '../../styles/org/org-applicants.css'
import { useOrgPageControls } from './useOrgPageControls.js'
import { useLanguage } from '../../hooks/useLanguage'
import { fetchAllOrgEvents, fetchApplicantCounts, eventToOpportunity } from './org-events-api.js'
import { applicantService } from '../../services/organization/applicantService.js'
import { teamService } from '../../services/organization/teamService.js'
import { eventService } from '../../services/organization/eventService.js'
import { toast } from '../../utils/toast.js'

// الفرص المنشورة فقط (قادم / مباشر / منتهي) لها متقدمون؛ المسودات والمعلقة والمرفوضة غير ظاهرة للطلاب.
const UNPUBLISHED = ['draft', 'pending', 'rejected']

// API registration status -> the words this page shows ("confirmed" is "accepted").
const UI_STATUS = { pending: 'pending', confirmed: 'accepted', rejected: 'rejected', cancelled: 'cancelled' }

// Uses the shared .badge classes (they carry the dark-mode colors, unlike inline styles).
const BADGE_CLASS = { pending: 'badge--pending', accepted: 'badge--approved', rejected: 'badge--rejected', cancelled: 'badge--cancelled', submitted: 'badge--pending', approved: 'badge--approved' }

const TEAM_TABS = [
    { key: 'submitted', label: 'Submitted', labelAr: 'بانتظار المراجعة' },
    { key: 'approved', label: 'Approved', labelAr: 'مقبولة' },
    { key: 'rejected', label: 'Rejected', labelAr: 'مرفوضة' },
]

const STATUS_LABELS = {
    pending: { en: 'Pending', ar: 'قيد المراجعة' },
    submitted: { en: 'Submitted', ar: 'بانتظار المراجعة' },
    accepted: { en: 'Accepted', ar: 'مقبول' },
    approved: { en: 'Approved', ar: 'مقبول' },
    rejected: { en: 'Rejected', ar: 'مرفوض' },
    // Only individuals are listed here: their cancelled registration means the
    // student withdrew (or deleted the account).
    cancelled: { en: 'Withdrew', ar: 'منسحب' },
}

function StatusBadge({ status, isRtl }) {
    const label = STATUS_LABELS[status]
    return (
        <span className={`badge ${BADGE_CLASS[status] || BADGE_CLASS.pending}`}>
            {label ? (isRtl ? label.ar : label.en) : status.charAt(0).toUpperCase() + status.slice(1)}
        </span>
    )
}

function initials(name) {
    return String(name || '?').trim().charAt(0).toUpperCase() || '?'
}

// Registration (GET /org/events/{slug}/registrations) -> table row.
function toApplicant(r) {
    const u = r.user || {}
    return {
        id: r.id,
        name: u.name || '—',
        headline: u.headline || u.email || '',
        avatar: initials(u.name),
        avatarUrl: u.avatar || null,
        skills: Array.isArray(u.skills) ? u.skills : [],
        status: UI_STATUS[r.status] || r.status,
        rejectionReason: r.rejection_reason,
        registeredAt: r.registered_at,
        // The full student profile, shown in the applicant profile window.
        user: u,
        // Registered through a team: the organization decides on the whole team
        // (Teams section), the API refuses a decision on one member (422).
        // The list sends `team_id` (not the team itself); the name is added where it is known.
        teamName: r.team ? (r.team.name || '') : (r.team_id ? '' : null),
    }
}

async function fetchAllRegistrations(slug) {
    const rows = []
    let page = 1
    let last = 1
    do {
        // Individuals only: team members are reviewed with their team (Teams section).
        const res = await applicantService.listApplicants(slug, { page, scope: 'individuals' })
        rows.push(...(res.data || []))
        last = res.meta?.last_page || 1
        page += 1
    } while (page <= last)
    return { rows: rows.map(toApplicant) }
}

function DecisionCell({ applicant, status, onDecision, locked, full, isRtl }) {
    const [exiting, setExiting] = useState(null)

    function decide(decision) {
        // Ignore repeated clicks while the first one is still being sent
        if (locked || exiting) return
        if (decision === 'accepted' && full) return
        setExiting(decision)
        setTimeout(() => {
            onDecision(applicant, decision)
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

    if (status === 'pending' && applicant.teamName !== null) {
        return (
            <span className="decision-state">
                <span className="material-symbols-outlined">groups</span>
                {isRtl
                    ? `ضمن فريق ${applicant.teamName} — القرار من قسم الفرق`
                    : `In team ${applicant.teamName} — decide in Teams`}
            </span>
        )
    }

    if (status === 'pending') {
        return (
            <div className="decision-actions">
                <button
                    type="button"
                    className={`btn-accept${exiting === 'accepted' ? ' btn--exiting' : ''}`}
                    aria-label={`${isRtl ? 'قبول' : 'Accept'} ${applicant.name}`}
                    title={full ? (isRtl ? 'الفعالية ممتلئة' : 'This event is full') : undefined}
                    disabled={Boolean(exiting) || full}
                    onClick={() => decide('accepted')}
                >
                    <span className="material-symbols-outlined" style={{ fontSize: 16 }}>check</span> {isRtl ? 'قبول' : 'Accept'}
                </button>
                <button
                    type="button"
                    className={`btn-reject${exiting === 'rejected' ? ' btn--exiting' : ''}`}
                    aria-label={`${isRtl ? 'رفض' : 'Reject'} ${applicant.name}`}
                    disabled={Boolean(exiting)}
                    onClick={() => decide('rejected')}
                >
                    <span className="material-symbols-outlined" style={{ fontSize: 16 }}>close</span> {isRtl ? 'رفض' : 'Reject'}
                </button>
            </div>
        )
    }

    return (
        <span className="decision-state">
            <span className="material-symbols-outlined">{status === 'accepted' ? 'check_circle' : 'cancel'}</span>
            {status === 'accepted' ? (isRtl ? 'مقبول' : 'Accepted') : status === 'cancelled' ? (isRtl ? 'منسحب' : 'Withdrew') : (isRtl ? 'مرفوض' : 'Rejected')}
        </span>
    )
}

export default function OrgApplicants() {
    useOrgPageControls({ mobileNavigation: true })
    const { isRtl } = useLanguage()

    const [events, setEvents] = useState([])
    const [eventsState, setEventsState] = useState({ loading: true, error: null })
    const [searchParams] = useSearchParams()
    const requestedEventId = searchParams.get('event')
    const [currentEventId, setCurrentEventId] = useState(null)
    // The selected event for async callbacks (a late answer for another event is dropped).
    const currentEventIdRef = useRef(null)
    currentEventIdRef.current = currentEventId

    // The organization's published events (GET /org/events) with their applicant numbers.
    useEffect(() => {
        let cancelled = false
        fetchAllOrgEvents()
            .then((raw) => {
                if (cancelled) return
                const published = raw
                    .map((e) => eventToOpportunity(e))
                    .filter((o) => !UNPUBLISHED.includes(o.status))
                    .map((o) => ({ id: o.id, opp: o, all: null }))
                setEvents(published)
                // Open the requested event; otherwise the first one that already has applicants
                // (an empty first event made the page look empty), otherwise the first event.
                // Team-only competitions show teams (not individual applicants), so they come after the others.
                const applicantTotal = (id) => raw.find((r) => r.slug === id)?.applicants?.total ?? 0
                const teamOnly = (e) => Boolean(e.opp?.isTeamCompetition) && e.opp?.participationType === 'team'
                setCurrentEventId((cur) => cur
                    || (published.some((e) => e.id === requestedEventId) ? requestedEventId : null)
                    || published.find((e) => applicantTotal(e.id) > 0 && !teamOnly(e))?.id
                    || published.find((e) => applicantTotal(e.id) > 0)?.id
                    || published[0]?.id
                    || null)
                setEventsState({ loading: false, error: null })
                // Applicant numbers for the event picker arrive afterwards (slower calls).
                fetchApplicantCounts(raw)
                    .then((counts) => {
                        if (!cancelled) setEvents((list) => list.map((ev) => ({ ...ev, all: counts[ev.id] ?? 0 })))
                    })
                    .catch(() => {})
            })
            .catch((err) => {
                if (!cancelled) setEventsState({ loading: false, error: err?.message || (isRtl ? 'تعذّر تحميل فعالياتك.' : 'Could not load your events.') })
            })
        return () => { cancelled = true }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    // فتح الفرصة المطلوبة عند الوصول من زر "المتقدمون" أثناء وجودك في الصفحة
    useEffect(() => {
        if (requestedEventId && events.some(e => e.id === requestedEventId)) setCurrentEventId(requestedEventId)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [requestedEventId])
    const [activeFilter, setActiveFilter] = useState('all')
    const [applicants, setApplicants] = useState([])
    const [listError, setListError] = useState(null)
    const [eventPanelOpen, setEventPanelOpen] = useState(false)
    const [currentPage, setCurrentPage] = useState(1)
    const [isLoading, setIsLoading] = useState(false)
    const [rejecting, setRejecting] = useState(null) // { kind: 'applicant' | 'team', item }
    const [profileOf, setProfileOf] = useState(null) // applicant whose profile window is open
    const [teamOf, setTeamOf] = useState(null) // team whose window is open
    // Team members' full profiles (user_id -> applicant), from the event's team registrations.
    const [memberProfiles, setMemberProfiles] = useState({ eventId: null, byUser: null })
    const [busy, setBusy] = useState(false)
    const [teamTab, setTeamTab] = useState('submitted')
    const [teams, setTeams] = useState([])
    const [teamsLoading, setTeamsLoading] = useState(false)
    const loadingTimer = useRef(null)
    const approving = useRef(new Set()) // registration ids whose approval is being sent
    const ITEMS_PER_PAGE = 5

    useEffect(() => () => clearTimeout(loadingTimer.current), [])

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

    // Registrations of the selected event: GET /org/events/{slug}/registrations (all pages).
    useEffect(() => {
        if (!currentEventId) return
        let cancelled = false
        setIsLoading(true)
        setListError(null)
        fetchAllRegistrations(currentEventId)
            .then(({ rows }) => {
                if (cancelled) return
                setApplicants(rows)
            })
            .catch((err) => {
                if (cancelled) return
                setApplicants([])
                setListError(err?.message || (isRtl ? 'تعذّر تحميل المتقدمين.' : 'Could not load applicants.'))
            })
            .finally(() => { if (!cancelled) setIsLoading(false) })
        return () => { cancelled = true }
    }, [currentEventId])

    const currentEvent = events.find(e => e.id === currentEventId) || { opp: null, all: 0 }
    const isTeamEvent = Boolean(currentEvent.opp?.isTeamCompetition)
    // Team-only competition: people join as teams, so the organization reviews
    // teams only (a member's registration can't be decided on its own).
    const isTeamOnly = isTeamEvent && currentEvent.opp?.participationType === 'team'

    // Teams of a team competition: GET /org/events/{slug}/teams?status=...
    // A request token so a slow response for a previously-selected event/tab
    // can't overwrite the teams of whatever is selected now.
    const teamsRequestRef = useRef(0)
    const loadTeams = useCallback(() => {
        if (!currentEventId || !isTeamEvent) { setTeams([]); return Promise.resolve() }
        const requestId = ++teamsRequestRef.current
        setTeamsLoading(true)
        // The API pages the teams (15 per page): read every page so none is missed.
        const fetchAll = async () => {
            const first = await teamService.listTeams(currentEventId, { status: teamTab, page: 1 })
            let rows = first.data || []
            const last = Number(first.meta?.last_page) || 1
            for (let page = 2; page <= last; page += 1) {
                const res = await teamService.listTeams(currentEventId, { status: teamTab, page })
                rows = rows.concat(res.data || [])
            }
            return rows
        }
        return fetchAll()
            .then((rows) => { if (requestId === teamsRequestRef.current) setTeams(rows) })
            .catch((err) => {
                if (requestId !== teamsRequestRef.current) return
                setTeams([])
                toast(err?.message || (isRtl ? 'تعذّر تحميل الفرق.' : 'Could not load teams.'), 'error')
            })
            .finally(() => { if (requestId === teamsRequestRef.current) setTeamsLoading(false) })
    }, [currentEventId, isTeamEvent, teamTab])

    useEffect(() => { loadTeams() }, [loadTeams])

    // Opening a team: load the members' profiles once per event
    // (GET /org/events/{slug}/registrations?scope=teams, every page).
    const openTeam = (team) => {
        setTeamOf(team)
        const eventId = currentEventId
        if (memberProfiles.eventId === eventId && memberProfiles.byUser) return
        setMemberProfiles({ eventId, byUser: null })
        const fetchAll = async () => {
            const rows = []
            let page = 1
            let last = 1
            do {
                const res = await applicantService.listApplicants(eventId, { page, scope: 'teams' })
                rows.push(...(res.data || []))
                last = Number(res.meta?.last_page) || 1
                page += 1
            } while (page <= last)
            return rows
        }
        fetchAll()
            .then((rows) => {
                const byUser = {}
                rows.forEach((r) => { if (r.user?.id) byUser[r.user.id] = toApplicant(r) })
                setMemberProfiles((prev) => (prev.eventId === eventId ? { eventId, byUser } : prev))
            })
            .catch((err) => {
                setMemberProfiles((prev) => (prev.eventId === eventId ? { eventId, byUser: {} } : prev))
                toast(err?.message || (isRtl ? 'تعذّر تحميل ملفات الأعضاء.' : 'Could not load the members\' profiles.'), 'error')
            })
    }

    function handleEventChange(eventId) {
        if (eventId === currentEventId) { setEventPanelOpen(false); return }
        setEventPanelOpen(false)
        setCurrentEventId(eventId)
        setActiveFilter('all')
        setTeamTab('submitted')
        setCurrentPage(1)
    }

    // الفعالية بعد ما تصير مباشرة، الروستر النهائي يتجمّد — القرارات ما عاد يُسمح بتعديلها
    const isEventLive = currentEvent.opp?.status === 'live'

    // Seats: capacity, accepted and left (GET /org/events/{slug}); refreshed after every decision
    const capacity = Number(currentEvent.opp?.capacity) || 0
    const seatsLeft = currentEvent.opp?.seatsLeft ?? (capacity ? Math.max(0, capacity - (Number(currentEvent.opp?.approvedCount) || 0)) : null)
    const isFull = Boolean(currentEvent.opp?.isFull) || (capacity > 0 && seatsLeft === 0)
    const refreshSeats = useCallback(() => {
        if (!currentEventId) return
        eventService.showEvent(currentEventId)
            .then((res) => {
                const o = eventToOpportunity(res.data)
                setEvents((list) => list.map((ev) => (ev.id === o.id
                    ? { ...ev, opp: { ...ev.opp, capacity: o.capacity, approvedCount: o.approvedCount, seatsLeft: o.seatsLeft, isFull: o.isFull } }
                    : ev)))
            })
            .catch(() => {})
    }, [currentEventId])

    // Reads the list again, e.g. after a decision the server refused because the
    // registration changed meanwhile (the student withdrew): the row then shows
    // its real status instead of staying "pending" with live buttons.
    function reloadApplicants() {
        const eventId = currentEventId
        return fetchAllRegistrations(eventId)
            .then(({ rows }) => { if (eventId === currentEventIdRef.current) setApplicants(rows) })
            .catch(() => {})
    }

    // A team decision changes its members' registrations: their cached profiles
    // are read again the next time a team is opened.
    const resetMemberProfiles = () => setMemberProfiles({ eventId: null, byUser: null })

    function applyReviewed(updated) {
        const row = toApplicant(updated)
        setApplicants((list) => list.map((a) => (a.id === row.id ? { ...a, status: row.status, rejectionReason: row.rejectionReason } : a)))
    }

    // PATCH .../registrations/{id}/approve — reject asks for confirmation first (no reason needed).
    async function handleDecision(applicant, decision) {
        if (isEventLive) return
        if (applicant.status === decision) return
        if (decision === 'rejected') {
            setRejecting({ kind: 'applicant', item: applicant })
            return
        }
        if (approving.current.has(applicant.id)) return
        approving.current.add(applicant.id)
        try {
            const res = await applicantService.approveApplicant(currentEventId, applicant.id)
            applyReviewed(res.data)
            toast(isRtl ? 'تم قبول المتقدم' : 'Applicant approved', 'success')
        } catch (err) {
            toast(err?.message || (isRtl ? 'تعذّر قبول المتقدم.' : 'Could not approve this applicant.'), 'error')
            reloadApplicants()
        } finally {
            approving.current.delete(applicant.id)
            refreshSeats()
        }
    }

    async function handleTeamApprove(team) {
        setBusy(true)
        try {
            await teamService.approveTeam(currentEventId, team.id)
            toast(isRtl ? 'تم قبول الفريق' : 'Team approved', 'success')
            resetMemberProfiles()
            await loadTeams()
            // Approving a team confirms its members' registrations.
            reloadApplicants()
        } catch (err) {
            toast(err?.message || (isRtl ? 'تعذّر قبول الفريق.' : 'Could not approve this team.'), 'error')
            loadTeams()
        } finally {
            setBusy(false)
            refreshSeats()
        }
    }

    // Called after the organization confirms the rejection in the dialog.
    // The reason is optional: sent only when written, and shown to the student.
    async function confirmReject(reason) {
        if (!rejecting) return false
        const target = rejecting
        const body = reason ? { reason } : {}
        // The dialog stays open (showing "Rejecting...") until the server answers,
        // so a failed attempt keeps the reason that was typed.
        setBusy(true)
        try {
            if (target.kind === 'team') {
                await teamService.rejectTeam(currentEventId, target.item.id, body)
                toast(isRtl ? 'تم رفض الفريق' : 'Team rejected', 'success')
                setRejecting(null)
                resetMemberProfiles()
                await loadTeams()
            } else {
                const res = await applicantService.rejectApplicant(currentEventId, target.item.id, body)
                applyReviewed(res.data)
                toast(isRtl ? 'تم رفض المتقدم' : 'Applicant rejected', 'success')
                setRejecting(null)
            }
            return true
        } catch (err) {
            const msgs = err?.errors ? Object.values(err.errors).flat() : []
            toast(msgs[0] || err?.message || (isRtl ? 'تعذّر الرفض.' : 'Could not reject.'), 'error')
            // Refused because the item changed meanwhile (no longer pending/submitted):
            // close the dialog and show the real state. A problem with the reason
            // (field errors) or the connection keeps the dialog and what was typed.
            if (err?.status === 422 && !err?.errors) {
                setRejecting(null)
                if (target.kind === 'team') loadTeams()
                else reloadApplicants()
            }
            return false
        } finally {
            setBusy(false)
            refreshSeats()
        }
    }

    const eventName = ev => ev.opp
        ? ev.opp.name
        : eventsState.loading
            ? (isRtl ? 'جارِ التحميل...' : 'Loading...')
            : (isRtl ? 'لا توجد فرص منشورة' : 'No published opportunities')
    const visibleApplicants = applicants.filter(a =>
        activeFilter === 'all' ? a.status !== 'cancelled' : a.status === activeFilter
    )
    const counts = {
        // "All" = the people still in the review (pending, accepted, rejected), like the
        // number next to the event; those who withdrew have their own tab.
        all:      applicants.filter(a => a.status !== 'cancelled').length,
        pending:  applicants.filter(a => a.status === 'pending').length,
        accepted: applicants.filter(a => a.status === 'accepted').length,
        rejected: applicants.filter(a => a.status === 'rejected').length,
        cancelled: applicants.filter(a => a.status === 'cancelled').length,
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
            <AppPageHead title={isRtl ? `المتقدمون · ${eventName(currentEvent)} | EVENTIFY` : `Applicants · ${eventName(currentEvent)} | EVENTIFY`} />
            <OrgMobileHeader />
            <div className="flex min-h-screen">
                <OrgSidebar />
                <main className="flex-1 w-full px-4 md:px-10 pt-6 pb-24 lg:pb-8">
                    {/* Global Top Header */}
                    <div className="org-topbar">
                        <h1 className="org-topbar__title">{isRtl ? 'المتقدمون' : 'Applicants'} · {eventName(currentEvent)}</h1>
                        <div className="org-topbar__right">
                            <OrgNotifMenu />
                            <LangToggleBtn />
                            <button className="theme-toggle icon-btn" type="button" title={isRtl ? 'تبديل المظهر' : 'Switch theme'} aria-label={isRtl ? 'تبديل المظهر' : 'Switch theme'}>
                                <span className="material-symbols-outlined icon-dark">dark_mode</span><span className="material-symbols-outlined icon-light">light_mode</span>
                            </button>
                            <OrgProfileMenu />
                        </div>
                    </div>
                    {/* Page Header */}
                    <div className="org-page-header">
                        <div className="org-page-header__actions">
                            <div className="org-event-dropdown">
                                <button
                                    className="org-event-btn"
                                    id="org-event-toggle"
                                    type="button"
                                    aria-haspopup="listbox"
                                    aria-expanded={eventPanelOpen}
                                    aria-label={isRtl ? 'تبديل الفعالية المختارة' : 'Switch selected opportunity'}
                                    onClick={(e) => { e.stopPropagation(); setEventPanelOpen(o => !o) }}
                                >
                                    <span className="event-icon"><span className="material-symbols-outlined" aria-hidden="true">event_note</span></span>
                                    <span className="org-event-btn__name">{eventName(currentEvent)}</span>
                                    <span className="material-symbols-outlined chevron-icon" aria-hidden="true">expand_more</span>
                                </button>
                                <div className="org-event-panel" id="org-event-panel" hidden={!eventPanelOpen} role="listbox" aria-label={isRtl ? 'اختيار فعالية' : 'Select opportunity'}>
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
                                            <span className="item-meta">{ev.all ?? '…'} {isRtl ? 'متقدم' : 'applicants'}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>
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
                    {!isTeamOnly && (<>
                    {/* Status Filter Tabs */}
                    <div className="applicants-filters" role="group" aria-label={isRtl ? 'فلترة المتقدمين حسب حالة المراجعة' : 'Filter applicants by review status'}>
                        {['all', 'pending', 'accepted', 'rejected', ...(counts.cancelled > 0 ? ['cancelled'] : [])].map(f => {
                            const active = activeFilter === f
                            return (
                                <button
                                    key={f}
                                    className={`filter-btn${active ? ' active' : ''}`}
                                    style={{ position: 'relative', ...(active ? { background: 'transparent' } : {}) }}
                                    data-filter={f}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => handleFilterChange(f)}
                                >
                                    {active && (
                                        <motion.span
                                            layoutId="org-applicants-filter-pill"
                                            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                                            style={{ position: 'absolute', inset: 0, borderRadius: 9999, background: 'var(--accent)', zIndex: 0 }}
                                        />
                                    )}
                                    <span style={{ position: 'relative', zIndex: 1 }}>
                                        {f === 'all'
                                            ? (isRtl ? 'الكل' : 'All')
                                            : (isRtl ? STATUS_LABELS[f]?.ar : STATUS_LABELS[f]?.en) || (f.charAt(0).toUpperCase() + f.slice(1))}{' '}
                                        <span className="filter-count">{counts[f] ?? 0}</span>
                                    </span>
                                </button>
                            )
                        })}
                    </div>
                    {/* Applicants Table Panel */}
                    <section className="applicants-panel">
                        {(isLoading || eventsState.loading) ? (
                            <div className="table-skeleton" aria-label={isRtl ? 'جارٍ تحميل المتقدمين' : 'Loading applicants'} aria-busy="true">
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
                        ) : (eventsState.error || listError || !currentEventId) ? (
                            <div className="applicants-empty fade-in">
                                <div className="applicants-empty__icon">
                                    <span className="material-symbols-outlined" style={{ fontSize: 26 }} aria-hidden="true">{eventsState.error || listError ? 'error' : 'event_busy'}</span>
                                </div>
                                <h3 className="applicants-empty__title">
                                    {eventsState.error || listError
                                        ? (isRtl ? 'تعذّر تحميل المتقدمين' : 'Could not load applicants')
                                        : (isRtl ? 'لا توجد فرص منشورة بعد' : 'No published opportunities yet')}
                                </h3>
                                <p className="applicants-empty__desc">
                                    {eventsState.error || listError || (isRtl
                                        ? 'يظهر المتقدمون هنا بعد اعتماد إحدى فعالياتك ونشرها.'
                                        : 'Applicants appear here once one of your events is approved and published.')}
                                </p>
                            </div>
                        ) : visibleApplicants.length > 0 ? (
                            <div className="table-scroll">
                                <table className="applicants-table" id="applicants-table">
                                    <caption className="sr-only">{isRtl ? 'المتقدمون للفرصة المختارة' : 'Applicants for selected opportunity'}</caption>
                                    <thead>
                                        <tr>
                                            <th>{isRtl ? 'المتقدم' : 'Applicant'}</th>
                                            <th>{isRtl ? 'المهارات' : 'Skills'}</th>
                                            <th>{isRtl ? 'الحالة' : 'Status'}</th>
                                            <th style={{ textAlign: 'end' }}>{isRtl ? 'القرار' : 'Decision'}</th>
                                        </tr>
                                    </thead>
                                    <tbody key={currentEventId + '-' + activeFilter + '-' + safePage} className="fade-in">
                                        {paginatedApplicants.map(a => (
                                            <tr key={a.id} className="applicant-row" data-status={a.status} data-id={a.id}>
                                                <td>
                                                    <div className="applicant-entity">
                                                        <div className="applicant-avatar" style={a.avatarUrl ? { overflow: 'hidden' } : undefined}>
                                                            {a.avatarUrl
                                                                ? <img src={a.avatarUrl} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                                : a.avatar}
                                                        </div>
                                                        <div>
                                                            <button
                                                                type="button"
                                                                className="applicant-name"
                                                                title={isRtl ? 'عرض الملف الشخصي' : 'View profile'}
                                                                onClick={() => setProfileOf(a)}
                                                            >
                                                                {a.name}
                                                            </button>
                                                            <p className="applicant-headline">{a.headline}</p>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td>
                                                    <div className="skills-list">
                                                        {a.skills.map(s => <span key={s} className="skill-chip">{s}</span>)}
                                                    </div>
                                                </td>
                                                <td className="status-cell">
                                                    <StatusBadge status={a.status} isRtl={isRtl} />
                                                </td>
                                                <td className="decision-cell" style={{ textAlign: 'end' }}>
                                                    <DecisionCell applicant={a} status={a.status} onDecision={handleDecision} locked={isEventLive} full={isFull} isRtl={isRtl} />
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
                                <h3 className="applicants-empty__title">{isRtl ? 'لا يوجد متقدمون في هذه الفئة' : 'No applicants in this category'}</h3>
                                <p className="applicants-empty__desc">{isRtl ? 'لا يوجد متقدمون يطابقون الحالة المختارة.' : 'There are no applicants matching the selected status filter.'}</p>
                                <button type="button" className="btn-secondary mt-2" onClick={() => handleFilterChange('all')}>{isRtl ? 'عرض كل المتقدمين' : 'Show all applicants'}</button>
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
                                    {isRtl ? 'السابق' : 'Prev'}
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
                                    {isRtl ? 'التالي' : 'Next'}
                                </button>
                            </div>
                        )}
                    </section>
                    </>)}
                    {/* Teams of a team competition: reviewed as a whole (a member's own
                        registration is confirmed by approving the team, never one by one). */}
                    {isTeamEvent && (
                        <>
                            <div className="org-page-header" style={{ marginTop: isTeamOnly ? 0 : 32 }}>
                                <h2 className="org-topbar__title" style={{ fontSize: 18 }}>{isRtl ? 'الفرق' : 'Teams'}</h2>
                            </div>
                            <div className="applicants-filters" role="group" aria-label={isRtl ? 'تصفية الفرق حسب حالة المراجعة' : 'Filter teams by review status'}>
                                {TEAM_TABS.map(tab => {
                                    const active = teamTab === tab.key
                                    return (
                                        <button
                                            key={tab.key}
                                            className={`filter-btn${active ? ' active' : ''}`}
                                            style={{ position: 'relative', ...(active ? { background: 'transparent' } : {}) }}
                                            type="button"
                                            aria-pressed={active}
                                            onClick={() => setTeamTab(tab.key)}
                                        >
                                            {active && (
                                                <motion.span
                                                    layoutId="org-teams-filter-pill"
                                                    transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                                                    style={{ position: 'absolute', inset: 0, borderRadius: 9999, background: 'var(--accent)', zIndex: 0 }}
                                                />
                                            )}
                                            <span style={{ position: 'relative', zIndex: 1 }}>
                                                {isRtl ? tab.labelAr : tab.label}
                                                {active && !teamsLoading && <>{' '}<span className="filter-count">{teams.length}</span></>}
                                            </span>
                                        </button>
                                    )
                                })}
                            </div>
                            <section className="applicants-panel">
                                {teamsLoading ? (
                                    <div className="table-skeleton" aria-label={isRtl ? 'جارٍ تحميل الفرق' : 'Loading teams'} aria-busy="true">
                                        {Array.from({ length: 2 }).map((_, i) => (
                                            <div key={i} className="skeleton-row" style={{ animationDelay: `${i * 60}ms` }}>
                                                <div className="skeleton-avatar" />
                                                <div className="skeleton-lines">
                                                    <div className="skeleton-line skeleton-line--name" />
                                                    <div className="skeleton-line skeleton-line--sub" />
                                                </div>
                                                <div className="skeleton-badge" />
                                            </div>
                                        ))}
                                    </div>
                                ) : teams.length > 0 ? (
                                    <div className="table-scroll">
                                        <table className="applicants-table applicants-table--teams">
                                            <caption className="sr-only">{isRtl ? 'فرق المسابقة المختارة' : 'Teams for selected competition'}</caption>
                                            <thead>
                                                <tr>
                                                    <th>{isRtl ? 'الفريق' : 'Team'}</th>
                                                    <th>{isRtl ? 'الأعضاء' : 'Members'}</th>
                                                    <th>{isRtl ? 'المهارات' : 'Skills'}</th>
                                                    <th>{isRtl ? 'الحالة' : 'Status'}</th>
                                                    <th style={{ textAlign: 'end' }}>{isRtl ? 'القرار' : 'Decision'}</th>
                                                </tr>
                                            </thead>
                                            <tbody key={currentEventId + '-teams-' + teamTab} className="fade-in">
                                                {teams.map(t => (
                                                    <tr key={t.id} className="applicant-row" data-status={t.submission_status}>
                                                        <td>
                                                            <div className="applicant-entity">
                                                                <div className="applicant-avatar">{initials(t.name)}</div>
                                                                <div>
                                                                    <button
                                                                        type="button"
                                                                        className="applicant-name"
                                                                        title={isRtl ? 'عرض الفريق وأعضائه' : 'View team and members'}
                                                                        onClick={() => openTeam(t)}
                                                                    >
                                                                        {t.name}
                                                                    </button>
                                                                    <p className="applicant-headline">
                                                                        {isRtl ? 'القائد: ' : 'Leader: '}{t.leader?.name || '—'}
                                                                    </p>
                                                                    {t.submission_status === 'approved' && Number(t.reserved_seats) > 0 && (
                                                                        <p className="applicant-headline">
                                                                            {isRtl ? `مقاعد محجوزة للفريق: ${t.reserved_seats}` : `Seats reserved for the team: ${t.reserved_seats}`}
                                                                        </p>
                                                                    )}
                                                                    {t.is_below_minimum && (
                                                                        <p className="applicant-headline text-amber-700 dark:text-amber-400">
                                                                            {isRtl
                                                                                ? '⚠ الفريق أقل من الحد الأدنى، وقد يُلغى إذا لم يكتمل قبل إغلاق التسجيل.'
                                                                                : '⚠ Below the minimum team size; it may be cancelled if not completed before registration closes.'}
                                                                        </p>
                                                                    )}
                                                                    {t.rejection_reason && (
                                                                        <p className="applicant-headline">{isRtl ? 'السبب: ' : 'Reason: '}{t.rejection_reason}</p>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </td>
                                                        <td>
                                                            <p className="mono">{t.approved_members_count ?? (t.members || []).length}{t.max_members ? ` / ${t.max_members}` : ''}</p>
                                                            <p className="applicant-headline">{(t.members || []).map(m => m.name).join(', ')}</p>
                                                        </td>
                                                        <td>
                                                            <div className="skills-list">
                                                                {(t.skills || []).map(s => <span key={s} className="skill-chip">{s}</span>)}
                                                            </div>
                                                        </td>
                                                        <td className="status-cell">
                                                            <StatusBadge status={t.submission_status === 'rejected' ? 'rejected' : t.submission_status} isRtl={isRtl} />
                                                        </td>
                                                        <td className="decision-cell" style={{ textAlign: 'end' }}>
                                                            {t.submission_status === 'submitted' ? (
                                                                <div className="decision-actions">
                                                                    <button type="button" className="btn-accept" disabled={busy || isEventLive || isFull} title={isFull ? (isRtl ? 'الفعالية ممتلئة' : 'This event is full') : undefined} aria-label={`${isRtl ? 'قبول الفريق' : 'Approve team'} ${t.name}`} onClick={() => handleTeamApprove(t)}>
                                                                        {busy ? (
                                                                            <><span className="material-symbols-outlined animate-spin" style={{ fontSize: 16 }}>progress_activity</span> {isRtl ? 'جارٍ القبول...' : 'Approving...'}</>
                                                                        ) : (
                                                                            <><span className="material-symbols-outlined" style={{ fontSize: 16 }}>check</span> {isRtl ? 'قبول' : 'Approve'}</>
                                                                        )}
                                                                    </button>
                                                                    <button type="button" className="btn-reject" disabled={busy || isEventLive} aria-label={`${isRtl ? 'رفض الفريق' : 'Reject team'} ${t.name}`} onClick={() => setRejecting({ kind: 'team', item: t })}>
                                                                        <span className="material-symbols-outlined" style={{ fontSize: 16 }}>close</span> {isRtl ? 'رفض' : 'Reject'}
                                                                    </button>
                                                                </div>
                                                            ) : (
                                                                <span className="decision-state">
                                                                    <span className="material-symbols-outlined">{t.submission_status === 'approved' ? 'check_circle' : 'cancel'}</span>
                                                                    {t.submission_status === 'approved' ? (isRtl ? 'مقبول' : 'Approved') : (isRtl ? 'مرفوض' : 'Rejected')}
                                                                </span>
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : (
                                    <div className="applicants-empty fade-in">
                                        <div className="applicants-empty__icon">
                                            <span className="material-symbols-outlined" style={{ fontSize: 26 }} aria-hidden="true">groups</span>
                                        </div>
                                        <h3 className="applicants-empty__title">{isRtl ? 'لا توجد فرق هنا' : 'No teams in this category'}</h3>
                                        <p className="applicants-empty__desc">
                                            {isRtl ? 'تظهر الفرق هنا بعد أن يرسلها قائد الفريق للمراجعة.' : 'Teams show up here once their leader submits them for review.'}
                                        </p>
                                    </div>
                                )}
                            </section>
                        </>
                    )}
                </main>
            </div>
            <ReasonDialog
                open={Boolean(rejecting)}
                busy={busy}
                isRtl={isRtl}
                optional
                title={rejecting
                    ? <>{isRtl ? (rejecting.kind === 'team' ? 'رفض الفريق ' : 'رفض ') : 'Reject '}<bdi>«{rejecting.item.name}»</bdi></>
                    : ''}
                subtitle={isRtl
                    ? (rejecting?.kind === 'team'
                        ? 'لا يمكن التراجع عن هذا القرار، ولن يتمكن أعضاء الفريق من التسجيل في هذه الفعالية مرة أخرى.'
                        : 'لا يمكن التراجع عن هذا القرار، ولن يتمكن المتقدم من التسجيل في هذه الفعالية مرة أخرى.')
                    : (rejecting?.kind === 'team'
                        ? 'This cannot be undone, and the team members cannot register for this event again.'
                        : 'This cannot be undone, and the applicant cannot register for this event again.')}
                note={isRtl
                    ? (rejecting?.kind === 'team' ? 'يصل السبب لأعضاء الفريق في إشعار الرفض.' : 'يصل السبب للمتقدم في إشعار الرفض وفي صفحة طلباته.')
                    : (rejecting?.kind === 'team' ? 'The members see the reason in the rejection notification.' : 'The applicant sees the reason in the rejection notification and on their applications page.')}
                noteIcon="notifications"
                onCancel={() => setRejecting(null)}
                onConfirm={confirmReject}
            />
            <ApplicantProfileDialog applicant={profileOf} eventSlug={currentEventId} isRtl={isRtl} onClose={() => setProfileOf(null)} />
            {/* While a member's profile is open the team window steps aside, and comes back when it closes. */}
            <TeamProfileDialog
                team={teamOf}
                open={!profileOf}
                profiles={memberProfiles.eventId === currentEventId ? memberProfiles.byUser : null}
                profilesLoading={memberProfiles.eventId === currentEventId && !memberProfiles.byUser}
                isRtl={isRtl}
                onOpenMember={(p) => setProfileOf({ ...p, teamName: teamOf?.name || p.teamName })}
                onClose={() => setTeamOf(null)}
            />
            {/* Mobile Navigation Drawer */}
            
        </>
    )
}
