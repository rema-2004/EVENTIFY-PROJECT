import { motion } from 'framer-motion'
import AppPageHead from '../../components/app/AppPageHead'
import { useState, useEffect, useCallback } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useLanguage } from '../../hooks/useLanguage'
import { useAutoTranslate } from '../../hooks/useAutoTranslate'
import AnimatedCounter from '../../components/shared/AnimatedCounter'
import { toast } from '../../utils/toast.js'
import { useAuth } from '../../hooks/useAuth'
import { eventService } from '../../services/user/eventService.js'
import { teamService } from '../../services/user/teamService.js'
import { fetchAllPages, formatDate, initialsAvatar, apiErrorMessage, toastApiError, relativeTime, opportunityUrl } from './studentApi.js'

// API registration status -> this page's tab keys.
const STATUS_TO_TAB = { pending: 'pending', confirmed: 'accepted', rejected: 'rejected', cancelled: 'cancelled' }

const STATUS_LOOK = {
    pending: {
        // A solo registration waits for the organization, like a submitted team.
        badge: { en: 'Under organization review', ar: 'قيد مراجعة المنظمة' }, badgeCls: 'bg-sky-500/10 text-sky-700 dark:text-sky-300', badgeIcon: 'domain',
    },
    accepted: {
        badge: { en: 'Accepted', ar: 'مقبول' }, badgeCls: 'bg-success/10 text-success',
    },
    rejected: {
        badge: { en: 'Rejected', ar: 'مرفوض' }, badgeCls: 'bg-error/10 text-error', dim: true,
    },
    // Not listed on this page (see loadApplications); kept so the lookup never misses.
    cancelled: {
        badge: { en: 'Cancelled', ar: 'ملغي' }, badgeCls: 'bg-slate-500/10 text-slate-600 dark:text-slate-300', dim: true,
    },
}

// Badges for a pending TEAM registration, by where it really waits.
const TEAM_STAGE_LOOK = {
    join_request: { badge: { en: 'Awaiting leader approval', ar: 'بانتظار موافقة القائد' }, badgeCls: 'bg-amber-500/10 text-amber-600', badgeIcon: 'person' },
    forming: { badge: { en: 'Team forming', ar: 'الفريق قيد التكوين' }, badgeCls: 'bg-primary/10 text-primary' },
    org_review: { badge: { en: 'Under organization review', ar: 'قيد مراجعة المنظمة' }, badgeCls: 'bg-sky-500/10 text-sky-700 dark:text-sky-300', badgeIcon: 'domain' },
}

const TYPE_ICONS = { competition: 'emoji_events', workshop: 'terminal', course: 'school', event: 'campaign' }

// EventRegistrationResource (+ the full team when it has one) -> the row this page renders.
function registrationToApp(reg, teamsById, currentUserId) {
    const ev = reg.event || {}
    const status = STATUS_TO_TAB[reg.status] || 'pending'
    const look = STATUS_LOOK[status]
    const org = ev.organization?.name || 'EVENTIFY'
    const appliedEn = formatDate(reg.registered_at, false)
    const appliedAr = formatDate(reg.registered_at, true)
    const team = reg.team ? (teamsById[reg.team.id] || reg.team) : null
    const isLeader = Boolean(team?.leader && team.leader.id === currentUserId)
    const teamMembers = (team?.members || []).map((m) => ({
        id: m.user_id,
        name: { en: m.name, ar: m.name },
        role: m.role === 'leader' ? { en: 'Team Lead', ar: 'قائد الفريق' } : { en: 'Member', ar: 'عضو' },
        img: initialsAvatar(m.name),
    }))
    const rejection = reg.status === 'rejected' && reg.rejection_reason ? ` • ${reg.rejection_reason}` : ''

    // A pending team registration can mean three different things (TeamResource):
    // - not in the approved members yet -> the join request waits for the LEADER;
    // - submission_status "draft"       -> the team is still being formed;
    // - submission_status "submitted"   -> the ORGANIZATION reviews the team
    //   (the roster is frozen: nobody can leave until it responds).
    const fullTeam = Boolean(team && teamsById[team.id])
    const isMember = Boolean(team?.members?.some((m) => m.user_id === currentUserId))
    let teamStage = null
    if (team && reg.status === 'pending' && fullTeam) {
        if (!isMember && !isLeader) teamStage = 'join_request'
        else if (team.submission_status === 'submitted') teamStage = 'org_review'
        else if (team.submission_status === 'draft') teamStage = 'forming'
    }
    const stageLook = TEAM_STAGE_LOOK[teamStage]
    return {
        id: reg.id,
        eventId: ev.id,
        slug: ev.slug,
        status,
        teamStage,
        // DELETE /events/{slug}/register is refused once registration has closed;
        // a finished or cancelled event has no registration window at all.
        registrationClosed: ev.registration_status === 'closed' || ['completed', 'cancelled'].includes(ev.status),
        isCompetition: ev.type === 'competition',
        category: ev.type,
        // The icon always shows the opportunity type; the badge shows the status.
        icon: TYPE_ICONS[ev.type] || 'event',
        iconBg: look.dim ? 'bg-outline-variant/20' : 'bg-[color:var(--accent)]/10',
        iconColor: look.dim ? 'text-outline' : 'text-[color:var(--accent)]',
        dim: look.dim,
        title: { en: ev.title || '', ar: ev.title || '' },
        rejectionReason: reg.status === 'rejected' ? (reg.rejection_reason || '') : '',
        sub: {
            en: `${org} • Applied ${appliedEn}${rejection}`,
            ar: `${org} • تقدّمت في ${appliedAr}${rejection}`,
        },
        badge: stageLook?.badge || look.badge,
        badgeCls: stageLook?.badgeCls || look.badgeCls,
        badgeIcon: stageLook ? stageLook.badgeIcon : look.badgeIcon,
        competitionDetails: team ? {
            competitionName: { en: ev.title || '', ar: ev.title || '' },
            track: { en: team.description || ev.prize || '', ar: team.description || ev.prize || '' },
            team: {
                id: team.id,
                name: { en: team.name, ar: team.name },
                isLeader,
                role: isLeader
                    ? { en: 'Team Leader', ar: 'قائد الفريق' }
                    : teamStage === 'join_request' ? { en: 'Join request', ar: 'طلب انضمام' } : { en: 'Member', ar: 'عضو' },
                membersCount: team.approved_members_count ?? teamMembers.length ?? 1,
                members: teamMembers,
            },
            prize: { en: ev.prize || '', ar: ev.prize || '' },
        } : null,
    }
}

const TABS = [
    { key: 'all',          labelEn: 'All',           labelAr: 'الكل' },
    { key: 'pending',      labelEn: 'Pending',       labelAr: 'قيد المراجعة' },
    { key: 'accepted',     labelEn: 'Accepted',      labelAr: 'المقبولة' },
    // "Rejected" holds only what the organization rejected.
    { key: 'rejected',     labelEn: 'Rejected',      labelAr: 'المرفوضة' },
]

const inTab = (app, tab) => tab === 'all' || app.status === tab

// "N spots open" with the right Arabic number form (1 / 2 / 3–10 / 11+).
function spotsOpenLabel(n, ar) {
    if (!ar) return n === 1 ? '1 spot open' : `${n} spots open`
    if (n === 1) return 'مكان واحد متاح'
    if (n === 2) return 'مكانان متاحان'
    if (n <= 10) return `${n} أماكن متاحة`
    return `${n} مكاناً متاحاً`
}

export default function MyApplications() {
    const { language } = useLanguage()
    const ar = language === 'ar'
    const navigate = useNavigate()

    const { account } = useAuth()
    const currentUserId = account?.id ?? null
    const [applications, setApplications] = useState([])
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState('')

    // GET /my/registrations (+ GET /teams/{id} for team entries, to know members and the leader).
    const loadApplications = useCallback(async () => {
        try {
            // Withdrawn or cancelled registrations are not shown: only what is pending,
            // accepted or rejected by the organization.
            const { items: allItems } = await fetchAllPages(eventService.myRegistrations)
            const items = allItems.filter((reg) => reg.status !== 'cancelled')
            const teamIds = [...new Set(items.map((r) => r.team?.id).filter(Boolean))]
            const teams = await Promise.all(teamIds.map((id) => teamService.show(id).then((r) => r.data).catch(() => null)))
            const teamsById = Object.fromEntries(teams.filter(Boolean).map((t) => [t.id, t]))
            // A team still being formed hasn't applied yet: it shows here only once sent to the organization.
            setApplications(items.map((reg) => registrationToApp(reg, teamsById, currentUserId)).filter((app) => app.teamStage !== 'forming'))
            setLoadError('')
        } catch (err) {
            setLoadError(apiErrorMessage(err, ar))
        } finally {
            setLoading(false)
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentUserId])

    useEffect(() => {
        if (currentUserId) loadApplications()
    }, [currentUserId, loadApplications])

    // Team invitations sent to me (GET /my/invitations), answered with accept / reject.
    const [invitations, setInvitations] = useState([])
    const [answeringId, setAnsweringId] = useState(null)
    const loadInvitations = useCallback(async () => {
        try {
            const res = await teamService.myInvitations()
            setInvitations(res?.data || [])
        } catch {
            setInvitations([])
        }
    }, [])
    useEffect(() => {
        if (currentUserId) loadInvitations()
    }, [currentUserId, loadInvitations])

    const answerInvitation = async (inv, accept) => {
        if (answeringId) return
        setAnsweringId(inv.id)
        const teamName = inv.team?.name || ''
        try {
            if (accept) {
                await teamService.acceptInvitation(inv.id)
                toast(ar ? `انضممت إلى فريق "${teamName}".` : `You joined the team "${teamName}".`, 'success', 5000)
                loadApplications()
                // One team per event: the other invitations for the same event can no longer be
                // accepted, so they are declined (their leaders are told and get the seat back).
                const eventId = inv.team?.event?.id
                const others = eventId ? invitations.filter((x) => x.id !== inv.id && x.team?.event?.id === eventId) : []
                if (others.length) {
                    await Promise.allSettled(others.map((x) => teamService.rejectInvitation(x.id)))
                    loadInvitations()
                }
            } else {
                await teamService.rejectInvitation(inv.id)
                toast(ar ? `تم رفض دعوة فريق "${teamName}".` : `Invitation from "${teamName}" declined.`)
            }
            setInvitations((prev) => prev.filter((x) => x.id !== inv.id))
        } catch (err) {
            toastApiError(err, ar)
            loadInvitations()
        } finally {
            setAnsweringId(null)
        }
    }

    // "View team" on an invitation: the team's members, skills and vacancy (GET /teams/{id}) before answering.
    const [invitePreview, setInvitePreview] = useState({ inv: null, team: null, loading: false, error: '' })
    const openInvitePreview = (inv) => {
        setInvitePreview({ inv, team: null, loading: true, error: '' })
        teamService.show(inv.team?.id)
            .then((res) => setInvitePreview((d) => (d.inv?.id === inv.id ? { ...d, team: res?.data || null, loading: false } : d)))
            .catch((err) => setInvitePreview((d) => (d.inv?.id === inv.id ? { ...d, error: apiErrorMessage(err, ar), loading: false } : d)))
    }
    const closeInvitePreview = () => setInvitePreview({ inv: null, team: null, loading: false, error: '' })
    useEffect(() => {
        if (!invitePreview.inv) return undefined
        const onKey = (e) => { if (e.key === 'Escape') closeInvitePreview() }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [invitePreview.inv])

    // ?tab=pending (or the older ?tab=invitations) from an invitation notification opens "Pending",
    // where invitations live; ?invitation=<id> scrolls to that invitation and highlights it.
    const [searchParams] = useSearchParams()
    const [activeFilter, setActiveFilter] = useState(() => (['pending', 'invitations'].includes(searchParams.get('tab')) ? 'pending' : 'all'))
    const focusInvitationId = searchParams.get('invitation')
    const [highlightedInvitationId, setHighlightedInvitationId] = useState(null)
    useEffect(() => {
        if (!focusInvitationId || !invitations.some((inv) => String(inv.id) === focusInvitationId)) return undefined
        const el = document.getElementById(`invitation-${focusInvitationId}`)
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        setHighlightedInvitationId(focusInvitationId)
        const timer = setTimeout(() => setHighlightedInvitationId(null), 2500)
        return () => clearTimeout(timer)
    }, [focusInvitationId, invitations])
    const [confirmModal, setConfirmModal] = useState({ open: false, app: null, loading: false })
    const [leaderTransferModal, setLeaderTransferModal] = useState({
        open: false,
        app: null,
        teamName: '',
        members: [],
        selectedLeaderId: null,
        loading: false,
    })
    const [detailsModal, setDetailsModal] = useState({ open: false, app: null })
    const tr = useAutoTranslate(
        [
            ...applications.flatMap((a) => [a.title?.en, a.rejectionReason]),
            ...invitations.map((inv) => inv.team?.event?.title),
        ],
        language,
    )

    // While any of this page's modals is open, the page behind it must not
    // scroll, and Escape closes whichever one is open.
    useEffect(() => {
        const anyOpen = detailsModal.open || leaderTransferModal.open || confirmModal.open
        if (!anyOpen) return undefined
        document.body.style.overflow = 'hidden'
        const onKey = (e) => {
            if (e.key !== 'Escape') return
            if (confirmModal.open) { if (!confirmModal.loading) setConfirmModal({ open: false, app: null, loading: false }) }
            else if (leaderTransferModal.open) { if (!leaderTransferModal.loading) setLeaderTransferModal({ open: false, app: null, teamName: '', members: [], selectedLeaderId: null, loading: false }) }
            else if (detailsModal.open) setDetailsModal({ open: false, app: null })
        }
        window.addEventListener('keydown', onKey)
        return () => {
            document.body.style.overflow = ''
            window.removeEventListener('keydown', onKey)
        }
    }, [detailsModal.open, leaderTransferModal.open, leaderTransferModal.loading, confirmModal.open, confirmModal.loading])

    const counts = {
        // "All" holds everything on the page: applications and pending invitations.
        all: applications.length + invitations.length,
        // Invitations waiting for my answer count as pending.
        pending: applications.filter(a => a.status === 'pending').length + invitations.length,
        accepted: applications.filter(a => a.status === 'accepted').length,
        rejected: applications.filter(a => inTab(a, 'rejected')).length,
    }
    // Invitation cards show under "All" and "Pending", marked with their own badge.
    const showInvitationCards = activeFilter === 'all' || activeFilter === 'pending'

    const visible = applications.filter(a => inTab(a, activeFilter))

    // Leader Unregister Validation check (Requirement 2 & 3: In-Modal Transfer & Direct Unregister)
    const handleCancelClick = (app) => {
        const team = app.competitionDetails?.team
        const isLeader = team?.isLeader
        const membersCount = team?.membersCount || 1

        // If user is Leader and there are other members in the team (> 1), open in-modal leadership transfer
        if (app.isCompetition && isLeader && membersCount > 1) {
            const candidates = (team.members || []).filter(m => m.id !== currentUserId)
            const initialCandidateId = candidates[0]?.id || ''

            setLeaderTransferModal({
                open: true,
                app,
                teamName: typeof team.name === 'object' ? (ar ? team.name.ar : team.name.en) : team.name,
                members: candidates,
                selectedLeaderId: initialCandidateId,
                loading: false,
            })
            return
        }

        // Otherwise (sole member or non-leader), allow cancellation
        setConfirmModal({ open: true, app, loading: false })
    }

    // Direct in-modal transfer leadership & unregister (Unified API Call, NO Redirect)
    const confirmTransferAndUnregister = async () => {
        if (!leaderTransferModal.app || !leaderTransferModal.selectedLeaderId) return

        setLeaderTransferModal(prev => ({ ...prev, loading: true }))

        const app = leaderTransferModal.app
        const selectedMember = leaderTransferModal.members.find(
            m => String(m.id) === String(leaderTransferModal.selectedLeaderId)
        )
        const selectedMemberName = selectedMember
            ? (typeof selectedMember.name === 'object' ? (ar ? selectedMember.name.ar : selectedMember.name.en) : selectedMember.name)
            : (ar ? 'القائد الجديد' : 'New Leader')

        try {
            // 1. Hand the team to the chosen member, 2. cancel the (now former) leader's registration.
            await teamService.transferLeadership(app.competitionDetails.team.id, { user_id: Number(leaderTransferModal.selectedLeaderId) })
            await eventService.cancelRegistration(app.slug)
            toast(
                ar
                    ? `تم نقل قيادة الفريق إلى "${selectedMemberName}" وانسحابك بنجاح.`
                    : `Leadership transferred to "${selectedMemberName}" and you were withdrawn successfully.`,
                'success'
            )
        } catch (err) {
            toastApiError(err, ar)
        }

        setLeaderTransferModal({
            open: false,
            app: null,
            teamName: '',
            members: [],
            selectedLeaderId: null,
            loading: false,
        })
        await loadApplications()
    }

    const confirmCancel = async () => {
        if (!confirmModal.app) return
        setConfirmModal(prev => ({ ...prev, loading: true }))
        const app = confirmModal.app

        try {
            await eventService.cancelRegistration(app.slug)
            toast(
                app.teamStage === 'join_request'
                    ? (ar ? 'تم سحب طلب الانضمام.' : 'Your join request was withdrawn.')
                    : ar
                    ? `تم انسحابك من "${app.title.ar}" بنجاح.`
                    : `Successfully withdrew from "${app.title.en}".`,
                'success'
            )
        } catch (err) {
            toastApiError(err, ar)
        }

        setConfirmModal({ open: false, app: null, loading: false })
        await loadApplications()
    }

    return (
        <>
            <AppPageHead title={ar ? 'طلباتي والمسابقات | EVENTIFY' : 'My Applications & Competitions | EVENTIFY'} />

            <main
                className="pt-24 pb-12 px-container-margin-mobile md:px-container-margin-desktop max-w-[1280px] mx-auto flex flex-col gap-stack_gap_md"
                dir={ar ? 'rtl' : 'ltr'}
            >
                {/* Page header */}
                <h1 className="font-headline-lg text-headline-lg">
                    {ar ? 'طلباتي' : 'My Applications'}
                </h1>

                {/* Filter Tabs */}
                <div className={`flex gap-stack_gap_md overflow-x-auto no-scrollbar py-1`}>
                    {TABS.map(({ key, labelEn, labelAr }) => {
                        const isActive = activeFilter === key
                        return (
                            <button
                                key={key}
                                type="button"
                                className={`relative flex-shrink-0 px-6 py-2 rounded-full font-label-md text-label-md transition-colors flex items-center gap-1.5 ${
                                    isActive
                                        ? 'text-white'
                                        : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                                }`}
                                aria-pressed={isActive}
                                onClick={() => setActiveFilter(key)}
                            >
                                {isActive && (
                                    <motion.span
                                        layoutId="my-apps-filter-pill"
                                        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                                        className="absolute inset-0 rounded-full shadow-sm z-0"
                                        style={{ backgroundColor: 'var(--accent)', boxShadow: '0 2px 8px rgb(var(--accent-rgb)/.25)' }}
                                    />
                                )}
                                <span className="relative z-10">{ar ? labelAr : labelEn}</span>
                                <span className="relative z-10 opacity-90 text-xs">
                                    (<AnimatedCounter value={counts[key] || 0} duration={400} />)
                                </span>
                            </button>
                        )
                    })}
                </div>

                {/* Applications List */}
                <div key={activeFilter} className="flex flex-col gap-4 fade-in">
                    {showInvitationCards && invitations.map((inv) => {
                        const busy = answeringId === inv.id
                        return (
                            <div
                                key={inv.id}
                                id={`invitation-${inv.id}`}
                                className={`bg-surface-container-lowest p-5 rounded-2xl border border-dashed border-[color:var(--accent)]/40 flex flex-col sm:flex-row sm:items-center gap-4 transition-shadow duration-500 ${highlightedInvitationId === String(inv.id) ? 'ring-2 ring-[color:var(--accent)] shadow-lg' : ''}`}
                            >
                                <img
                                    src={initialsAvatar(inv.team?.name || '?')}
                                    alt=""
                                    className="w-12 h-12 rounded-2xl object-cover flex-shrink-0"
                                />
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap mb-1">
                                        <p translate="no" className="font-title-md text-title-md font-bold truncate">{inv.team?.name}</p>
                                        <span className="ev-badge whitespace-nowrap inline-flex items-center gap-1 bg-violet-500/10 text-violet-700 dark:text-violet-300" style={{ fontSize: 12.5, padding: '4px 12px' }}>
                                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">mail</span>
                                            {ar ? 'دعوة' : 'Invitation'}
                                        </span>
                                    </div>
                                    {inv.team?.event?.title && (
                                        inv.team.event.slug ? (
                                            <Link
                                                to={opportunityUrl(inv.team.event.slug)}
                                                className="inline-flex items-center gap-1 max-w-full text-sm text-on-surface-variant hover:text-[color:var(--accent)] hover:underline"
                                            >
                                                <span dir="auto" className="truncate">{tr(inv.team.event.title)}</span>
                                                <span className="material-symbols-outlined text-[16px] flex-shrink-0">open_in_new</span>
                                            </Link>
                                        ) : (
                                            <p className="text-sm text-on-surface-variant truncate">{tr(inv.team.event.title)}</p>
                                        )
                                    )}
                                    <p className="text-xs text-on-surface-variant mt-1">
                                        {ar ? 'دعاك ' : ''}
                                        <span translate="no">{inv.invited_by?.name || (ar ? 'قائد الفريق' : 'The team leader')}</span>
                                        {ar ? ' للانضمام' : ' invited you to join'}
                                        {inv.created_at ? ` · ${relativeTime(inv.created_at, ar)}` : ''}
                                    </p>
                                </div>
                                <div className="flex flex-wrap gap-2 sm:flex-shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => openInvitePreview(inv)}
                                        className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full font-label-md text-label-md border border-outline-variant text-on-surface hover:bg-surface-container active:scale-95 transition-all"
                                    >
                                        <span className="material-symbols-outlined text-[18px]">groups</span>
                                        {ar ? 'عرض الفريق' : 'View team'}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => answerInvitation(inv, true)}
                                        className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full font-label-md text-label-md text-white bg-[color:var(--accent)] shadow-md active:scale-95 transition-all disabled:opacity-50"
                                    >
                                        <span className={`material-symbols-outlined text-[18px]${busy ? ' animate-spin' : ''}`}>
                                            {busy ? 'progress_activity' : 'check'}
                                        </span>
                                        {busy ? (ar ? 'جارٍ التنفيذ...' : 'Processing...') : (ar ? 'قبول' : 'Accept')}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => answerInvitation(inv, false)}
                                        className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full font-label-md text-label-md border border-outline-variant text-on-surface hover:bg-surface-container active:scale-95 transition-all disabled:opacity-50"
                                    >
                                        <span className="material-symbols-outlined text-[18px]">close</span>
                                        {ar ? 'رفض' : 'Decline'}
                                    </button>
                                </div>
                            </div>
                        )
                    })}

                    {visible.map((app, idx) => {
                        // While the organization reviews the team nobody can leave it (the API refuses).
                        const frozen = app.teamStage === 'org_review'
                        const canCancel = (app.status === 'pending' || app.status === 'accepted') && !app.registrationClosed && !frozen
                        const isJoinRequest = app.teamStage === 'join_request'

                        return (
                            <div
                                key={app.id}
                                className={`bg-surface-container-lowest p-5 rounded-2xl border border-outline-variant/50 flex flex-col sm:flex-row sm:items-center gap-4 row-animated transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${app.dim ? 'opacity-75' : ''}`}
                                style={{ '--stagger-idx': idx }}
                            >
                                <div className={`w-12 h-12 rounded-2xl ${app.iconBg} flex items-center justify-center flex-shrink-0`}>
                                    <span className={`material-symbols-outlined ${app.iconColor}`}>
                                        {app.icon}
                                    </span>
                                </div>

                                <div className={`flex-1 min-w-0 ${ar ? 'text-right' : ''}`}>
                                    <div className={`flex items-center gap-2 flex-wrap mb-1`}>
                                        <p className="font-title-md text-title-md font-bold truncate">
                                            {tr(ar ? app.title.ar : app.title.en)}
                                        </p>
                                        <span className={`ev-badge whitespace-nowrap inline-flex items-center gap-1 ${app.badgeCls}`} style={{ fontSize: 12.5, padding: '4px 12px' }}>
                                            {app.badgeIcon && <span className="material-symbols-outlined text-[15px]" aria-hidden="true">{app.badgeIcon}</span>}
                                            {ar ? app.badge.ar : app.badge.en}
                                        </span>
                                    </div>

                                    {/* Team chip (members and leaders; a join request already says so in its badge) */}
                                    {app.isCompetition && app.competitionDetails && !isJoinRequest && (
                                        <div className="flex items-center gap-2 text-xs text-on-surface-variant font-medium mb-1.5 flex-wrap">
                                            <span className="bg-surface-container-high px-2 py-0.5 rounded-md text-[11px] font-semibold text-on-surface">
                                                {ar
                                                    ? `فريق: ${typeof app.competitionDetails.team.name === 'object' ? app.competitionDetails.team.name.ar : app.competitionDetails.team.name} (${app.competitionDetails.team.role.ar} • ${app.competitionDetails.team.membersCount} أعضاء)`
                                                    : `Team: ${typeof app.competitionDetails.team.name === 'object' ? app.competitionDetails.team.name.en : app.competitionDetails.team.name} (${app.competitionDetails.team.role.en} • ${app.competitionDetails.team.membersCount} members)`}
                                            </span>
                                        </div>
                                    )}

                                    {app.rejectionReason && (
                                        <p className="font-label-sm text-label-sm text-outline">{tr(app.rejectionReason)}</p>
                                    )}
                                </div>

                                <div className={`flex items-center gap-2 flex-wrap sm:flex-nowrap`}>
                                    <button
                                        type="button"
                                        onClick={() => setDetailsModal({ open: true, app })}
                                        className="px-4 py-2 rounded-full border border-outline-variant font-label-sm text-label-sm hover:bg-surface-container-low transition-colors whitespace-nowrap text-center font-medium"
                                    >
                                        {ar ? 'عرض التفاصيل' : 'View Details'}
                                    </button>

                                    {canCancel && (
                                        <button
                                            type="button"
                                            onClick={() => handleCancelClick(app)}
                                            className="h-9 w-9 shrink-0 flex items-center justify-center rounded-full border border-error/30 bg-error/10 text-error hover:bg-error/20 hover:border-error/50 transition-colors active:scale-95"
                                            aria-label={isJoinRequest
                                                ? (ar ? 'سحب طلب الانضمام' : 'Withdraw request')
                                                : (ar ? 'انسحاب' : 'Withdraw')}
                                            title={isJoinRequest
                                                ? (ar ? 'سحب طلب الانضمام إلى هذا الفريق' : 'Withdraw your request to join this team')
                                                : (ar ? 'الانسحاب من هذه الفعالية أو المسابقة' : 'Withdraw from this event or competition')}
                                        >
                                            <span className="material-symbols-outlined text-[20px]">close</span>
                                        </button>
                                    )}
                                    {frozen && !app.registrationClosed && (
                                        <span className="text-[11px] text-on-surface-variant max-w-[200px] leading-snug">
                                            {ar ? 'لا يمكن مغادرة الفريق أثناء مراجعة المنظمة.' : 'You cannot leave the team while the organization reviews it.'}
                                        </span>
                                    )}
                                </div>
                            </div>
                        )
                    })}

                    {loading && (
                        <div className="text-center py-16 bg-surface-container-lowest rounded-2xl border border-dashed border-outline-variant/60 p-8">
                            <span className="material-symbols-outlined text-4xl text-outline mb-2 animate-spin">progress_activity</span>
                        </div>
                    )}

                    {!loading && loadError && (
                        <div className="text-center py-16 bg-surface-container-lowest rounded-2xl border border-dashed border-outline-variant/60 p-8">
                            <span className="material-symbols-outlined text-4xl text-error mb-2">cloud_off</span>
                            <p className="text-on-surface-variant font-body-md text-body-md">{loadError}</p>
                        </div>
                    )}

                    {!loading && !loadError && visible.length === 0 && !(showInvitationCards && invitations.length > 0) && (
                        <div className="text-center py-16 bg-surface-container-lowest rounded-2xl border border-dashed border-outline-variant/60 p-8">
                            <span className="material-symbols-outlined text-4xl text-outline mb-2">inbox</span>
                            <p className="text-on-surface-variant font-body-md text-body-md">
                                {ar ? 'لا توجد طلبات في هذا التبويب.' : 'No applications found in this tab.'}
                            </p>
                        </div>
                    )}
                </div>
            </main>

            {/* ================= Invitation: team preview ================= */}
            {invitePreview.inv && (() => {
                const inv = invitePreview.inv
                const t = invitePreview.team
                const members = t?.members || []
                const count = t?.approved_members_count ?? members.length
                const max = t?.max_members
                const isFull = max != null && count >= max
                const busy = answeringId === inv.id
                const answer = async (accept) => {
                    await answerInvitation(inv, accept)
                    closeInvitePreview()
                }
                return (
                    <div
                        className="fixed inset-0 z-[99999] bg-black/50 flex items-center justify-center p-4"
                        dir={ar ? 'rtl' : 'ltr'}
                        onClick={(e) => { if (e.target === e.currentTarget) closeInvitePreview() }}
                    >
                        <div role="dialog" aria-modal="true" aria-labelledby="invite-team-title" className="bg-white w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl shadow-2xl p-6 fade-in">
                            <div className="flex items-start justify-between gap-4 mb-4">
                                <div className="flex items-center gap-3 min-w-0">
                                    <img className="w-14 h-14 rounded-2xl object-cover flex-shrink-0" src={initialsAvatar(inv.team?.name || '?')} alt="" />
                                    <div className="min-w-0">
                                        <h2 id="invite-team-title" translate="no" className="text-title-lg font-title-lg truncate">{t?.name || inv.team?.name}</h2>
                                        <p className="text-on-surface-variant text-label-md font-label-md">
                                            {ar ? 'القائد: ' : 'Leader: '}<span translate="no">{t?.leader?.name || inv.invited_by?.name || '—'}</span>
                                        </p>
                                    </div>
                                </div>
                                <button type="button" className="p-2 rounded-full hover:bg-surface-container-low" onClick={closeInvitePreview} aria-label={ar ? 'إغلاق' : 'Close'}>
                                    <span className="material-symbols-outlined text-on-surface-variant">close</span>
                                </button>
                            </div>

                            {inv.team?.event?.title && (
                                <Link
                                    to={opportunityUrl(inv.team.event.slug)}
                                    className="mb-4 flex items-center gap-3 p-3 rounded-xl bg-surface-container-low hover:bg-surface-container transition-colors"
                                >
                                    <span className="material-symbols-outlined text-[color:var(--accent)]">emoji_events</span>
                                    <span className="flex-1 min-w-0">
                                        <span className="block text-label-sm font-label-sm text-on-surface-variant">{ar ? 'الفرصة' : 'Opportunity'}</span>
                                        <span dir="auto" translate="no" className="block text-body-md font-semibold truncate">{inv.team.event.title}</span>
                                    </span>
                                    <span className="material-symbols-outlined text-on-surface-variant" style={{ transform: ar ? 'scaleX(-1)' : 'none' }}>arrow_forward</span>
                                </Link>
                            )}

                            {invitePreview.loading && (
                                <div className="flex justify-center py-10">
                                    <span className="material-symbols-outlined text-5xl text-outline animate-spin">progress_activity</span>
                                </div>
                            )}

                            {!invitePreview.loading && invitePreview.error && (
                                <p className="text-body-md text-error py-6 text-center">{invitePreview.error}</p>
                            )}

                            {!invitePreview.loading && t && (
                                <>
                                    <div className="flex flex-wrap gap-2 mb-4">
                                        <span className="bg-surface-container px-3 py-1 rounded-full text-label-sm font-label-sm flex items-center gap-1">
                                            <span className="material-symbols-outlined text-sm">groups</span>
                                            {max != null ? `${count}/${max}` : count} {ar ? 'أعضاء' : 'Members'}
                                        </span>
                                        {max != null && !isFull && (
                                            <span className="px-3 py-1 rounded-full text-label-sm font-label-sm" style={{ backgroundColor: '#FF4D2E1A', color: 'var(--accent)' }}>
                                                {spotsOpenLabel(max - count, ar)}
                                            </span>
                                        )}
                                    </div>

                                    {t.vacancy && !isFull && (
                                        <div className="mb-5 p-4 rounded-2xl border border-[color:var(--accent)]/20 bg-[color:var(--accent)]/5">
                                            <p className="flex items-center gap-1.5 font-label-md text-label-md text-[color:var(--accent)] mb-1">
                                                <span className="material-symbols-outlined text-[18px]">campaign</span>
                                                {ar ? 'يبحث الفريق عن' : 'The team is looking for'}
                                            </p>
                                            <p dir="auto" translate="no" className="font-bold text-body-md text-on-surface">{t.vacancy.role}</p>
                                            {t.vacancy.skills?.length > 0 && (
                                                <div className="flex flex-wrap gap-1.5 mt-2">
                                                    {t.vacancy.skills.map((sk) => (
                                                        <span key={sk} dir="auto" translate="no" className="bg-surface-container-lowest border border-outline-variant px-2.5 py-0.5 rounded-full text-label-sm font-label-sm">{sk}</span>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    <h3 className="font-label-md text-label-md text-on-surface-variant mb-1">{ar ? 'عن الفريق' : 'About the team'}</h3>
                                    <p dir="auto" translate={t.description ? 'no' : undefined} className="text-body-md mb-5 whitespace-pre-line">
                                        {t.description || (ar ? 'لا يوجد وصف.' : 'No description.')}
                                    </p>

                                    {Array.isArray(t.skills) && t.skills.length > 0 && (
                                        <>
                                            <h3 className="font-label-md text-label-md text-on-surface-variant mb-2">{ar ? 'المهارات المطلوبة' : 'Skills needed'}</h3>
                                            <div className="flex flex-wrap gap-2 mb-5">
                                                {t.skills.map((sk) => (
                                                    <span key={sk} translate="no" className="bg-surface-container px-3 py-1 rounded-lg text-label-sm font-label-sm">{sk}</span>
                                                ))}
                                            </div>
                                        </>
                                    )}

                                    <h3 className="font-label-md text-label-md text-on-surface-variant mb-2">{ar ? 'الأعضاء' : 'Members'}</h3>
                                    <ul className="space-y-2 mb-6">
                                        {members.map((m) => (
                                            <li key={m.user_id} className="flex items-center justify-between gap-3 bg-surface-container-low rounded-xl px-3 py-2">
                                                <span className="flex items-center gap-2 min-w-0">
                                                    <img className="w-8 h-8 rounded-full object-cover" src={initialsAvatar(m.name)} alt="" />
                                                    <span dir="auto" translate="no" className="text-body-md truncate">{m.name}</span>
                                                </span>
                                                {m.role === 'leader' && (
                                                    <span className="text-label-sm font-label-sm flex items-center gap-1" style={{ color: 'var(--accent)' }}>
                                                        <span className="material-symbols-outlined text-base" style={{ fontVariationSettings: '"FILL" 1' }}>stars</span>
                                                        {ar ? 'القائد' : 'Leader'}
                                                    </span>
                                                )}
                                            </li>
                                        ))}
                                    </ul>
                                </>
                            )}

                            <div className="flex gap-3">
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => answer(false)}
                                    className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-outline-variant font-label-md text-label-md hover:bg-surface-container transition-all disabled:opacity-50"
                                >
                                    <span className="material-symbols-outlined text-[18px]">close</span>
                                    {ar ? 'رفض' : 'Decline'}
                                </button>
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => answer(true)}
                                    className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl font-label-md text-label-md text-white bg-[color:var(--accent)] hover:opacity-90 active:scale-95 transition-all disabled:opacity-50"
                                >
                                    <span className={`material-symbols-outlined text-[18px]${busy ? ' animate-spin' : ''}`}>
                                        {busy ? 'progress_activity' : 'check'}
                                    </span>
                                    {busy ? (ar ? 'جارٍ التنفيذ...' : 'Processing...') : (ar ? 'قبول الدعوة' : 'Accept invitation')}
                                </button>
                            </div>
                        </div>
                    </div>
                )
            })()}

            {/* ================= MODAL 1: COMPETITION & APPLICATION DETAILS ================= */}
            {detailsModal.open && detailsModal.app && (
                <div
                    className="fixed inset-0 z-[99999] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-fade-in"
                    role="dialog"
                    aria-modal="true"
                    onClick={() => setDetailsModal({ open: false, app: null })}
                >
                    <div
                        className="bg-surface-container-lowest border border-outline-variant/40 rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl relative my-auto animate-scale-in"
                        dir={ar ? 'rtl' : 'ltr'}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-start justify-between pb-4 border-b border-outline-variant/30 mb-4">
                            <div>
                                <div className="flex items-center gap-1.5 mb-1">
                                    <span className="material-symbols-outlined text-[color:var(--accent)] text-base">emoji_events</span>
                                    <span className="text-xs font-bold text-[color:var(--accent)]">
                                        {detailsModal.app.isCompetition ? (ar ? 'تفاصيل المسابقة' : 'Competition Details') : (ar ? 'تفاصيل الفعالية' : 'Event Details')}
                                    </span>
                                </div>
                                <h3 className="font-headline-sm text-headline-sm font-bold text-on-surface">
                                    {ar ? detailsModal.app.title.ar : detailsModal.app.title.en}
                                </h3>
                            </div>
                            <button
                                onClick={() => setDetailsModal({ open: false, app: null })}
                                className="w-8 h-8 rounded-full flex items-center justify-center text-outline hover:bg-surface-container"
                            >
                                <span className="material-symbols-outlined">close</span>
                            </button>
                        </div>

                        <div className="space-y-3.5 text-xs text-on-surface-variant">
                            {detailsModal.app.competitionDetails && (
                                <>
                                    <div className="p-3 bg-surface-container-low rounded-xl border border-outline-variant/40">
                                        <p className="font-bold text-on-surface mb-0.5">{ar ? 'المسار التنافسي (Track):' : 'Competition Track:'}</p>
                                        <p className="text-[color:var(--accent)] font-semibold">
                                            {typeof detailsModal.app.competitionDetails.track === 'object' ? (ar ? detailsModal.app.competitionDetails.track.ar : detailsModal.app.competitionDetails.track.en) : detailsModal.app.competitionDetails.track}
                                        </p>
                                    </div>

                                    <div className="p-3 bg-surface-container-low rounded-xl border border-outline-variant/40">
                                        <div className="flex justify-between items-center mb-1">
                                            <p className="font-bold text-on-surface">{ar ? 'الفريق المسجل:' : 'Registered Team:'}</p>
                                            <span className="text-[11px] font-bold text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                                                {detailsModal.app.competitionDetails.team.membersCount} {ar ? 'أعضاء' : 'Members'}
                                            </span>
                                        </div>
                                        <p className="text-on-surface font-semibold text-sm">
                                            {typeof detailsModal.app.competitionDetails.team.name === 'object' ? (ar ? detailsModal.app.competitionDetails.team.name.ar : detailsModal.app.competitionDetails.team.name.en) : detailsModal.app.competitionDetails.team.name}
                                        </p>
                                        <p className="text-xs text-outline mt-0.5">
                                            {ar ? `دورك في الفريق: ${detailsModal.app.competitionDetails.team.role.ar}` : `Your role: ${detailsModal.app.competitionDetails.team.role.en}`}
                                        </p>
                                    </div>
                                </>
                            )}

                            <div className="p-3 bg-surface-container-low rounded-xl border border-outline-variant/40 flex justify-between items-center">
                                <div>
                                    <p className="font-bold text-on-surface">{ar ? 'حالة الطلب:' : 'Application Status:'}</p>
                                    <p className="text-xs">{ar ? detailsModal.app.sub.ar : detailsModal.app.sub.en}</p>
                                </div>
                                <span className={`ev-badge inline-flex items-center gap-1 shrink-0 ${detailsModal.app.badgeCls}`}>
                                    {detailsModal.app.badgeIcon && <span className="material-symbols-outlined text-[15px]" aria-hidden="true">{detailsModal.app.badgeIcon}</span>}
                                    {ar ? detailsModal.app.badge.ar : detailsModal.app.badge.en}
                                </span>
                            </div>
                        </div>

                        <div className="flex gap-2.5 pt-5 mt-4 border-t border-outline-variant/30">
                            {detailsModal.app.competitionDetails?.team?.name && detailsModal.app.status !== 'cancelled' ? (
                                <button
                                    onClick={() => {
                                        const targetId = detailsModal.app.competitionDetails.team.id
                                        setDetailsModal({ open: false, app: null })
                                        navigate(`/app/team-dashboard?team=${targetId}`, { state: { teamId: targetId } })
                                    }}
                                    className="flex-1 py-2.5 px-4 rounded-xl bg-[color:var(--accent)] text-white font-bold text-xs hover:bg-[#e03d20] transition-colors flex items-center justify-center gap-1.5 shadow-sm"
                                >
                                    <span className="material-symbols-outlined text-sm">dashboard</span>
                                    <span>{ar ? 'الانتقال للوحة تحكم الفريق' : 'Go to Team Dashboard'}</span>
                                </button>
                            ) : null}
                            <button
                                onClick={() => setDetailsModal({ open: false, app: null })}
                                className="py-2.5 px-4 rounded-xl border border-outline-variant font-semibold text-xs hover:bg-surface-container"
                            >
                                {ar ? 'إغلاق' : 'Close'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ================= MODAL 2: IN-MODAL LEADER TRANSFER & UNREGISTER ================= */}
            {leaderTransferModal.open && (
                <div
                    className="fixed inset-0 z-[99999] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-fade-in"
                    role="dialog"
                    aria-modal="true"
                    onClick={() => !leaderTransferModal.loading && setLeaderTransferModal({ open: false, app: null, teamName: '', members: [], selectedLeaderId: null, loading: false })}
                >
                    <div
                        className="bg-surface-container-lowest border border-outline-variant/40 rounded-3xl p-6 sm:p-7 max-w-lg w-full shadow-2xl relative my-auto animate-scale-in"
                        dir={ar ? 'rtl' : 'ltr'}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="w-14 h-14 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center mx-auto mb-4 border border-amber-500/20">
                            <span className="material-symbols-outlined text-3xl">how_to_reg</span>
                        </div>
                        <h3 className="font-headline-sm text-headline-sm text-center font-black text-on-surface mb-2">
                            {ar ? 'تعيين قائد جديد والانسحاب' : 'Transfer Leadership & Withdraw'}
                        </h3>
                        <p className="font-body-sm text-body-sm text-center text-on-surface-variant mb-3 leading-relaxed">
                            {ar
                                ? `بصفتك قائداً لفريق (${leaderTransferModal.teamName})، يرجى اختيار عضو ليتولى قيادة الفريق قبل إتمام انسحابك.`
                                : `As leader of (${leaderTransferModal.teamName}), please select a member to take over leadership before withdrawing.`}
                        </p>

                        <div className="p-3 bg-amber-500/10 rounded-2xl border border-amber-500/20 text-xs text-amber-600 dark:text-amber-400 mb-4 leading-relaxed flex items-center gap-2">
                            <span className="material-symbols-outlined text-base shrink-0">info</span>
                            <span>
                                {ar
                                    ? 'ستتم عملية نقل القيادة وانسحابك فوراً وبشكل متزامن وستبقى في هذه الصفحة.'
                                    : 'Leadership transfer and withdrawal will execute simultaneously without leaving this page.'}
                            </span>
                        </div>

                        {/* Candidates list */}
                        <div className="mb-5">
                            <label className="block text-xs font-bold text-on-surface mb-2">
                                {ar ? 'اختر القائد الجديد للفريق:' : 'Select the new team leader:'}
                            </label>
                            <div className="space-y-2 max-h-56 overflow-y-auto pe-1">
                                {leaderTransferModal.members && leaderTransferModal.members.length > 0 ? (
                                    leaderTransferModal.members.map((member) => {
                                        const isSelected = String(leaderTransferModal.selectedLeaderId) === String(member.id)
                                        const memberName = typeof member.name === 'object' ? (ar ? member.name.ar : member.name.en) : member.name
                                        const memberRole = typeof member.role === 'object' ? (ar ? member.role.ar : member.role.en) : member.role
                                        return (
                                            <div
                                                key={member.id}
                                                onClick={() => !leaderTransferModal.loading && setLeaderTransferModal(prev => ({ ...prev, selectedLeaderId: member.id }))}
                                                className={`flex items-center gap-3.5 p-3 rounded-2xl border cursor-pointer transition-all ${
                                                    isSelected
                                                        ? 'border-primary bg-primary/10 shadow-sm ring-1 ring-primary/30'
                                                        : 'border-outline-variant/40 hover:border-outline-variant hover:bg-surface-container/50'
                                                }`}
                                            >
                                                <div className="relative">
                                                    <img
                                                        src={member.img || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100'}
                                                        alt={memberName}
                                                        className="w-10 h-10 rounded-full object-cover border border-outline-variant/30"
                                                    />
                                                    {isSelected && (
                                                        <span className="absolute -bottom-1 -end-1 w-4 h-4 bg-primary text-on-primary rounded-full flex items-center justify-center text-[10px]">
                                                            ✓
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className="font-bold text-sm text-on-surface truncate">{memberName}</p>
                                                    <p className="text-xs text-on-surface-variant truncate">{memberRole || (ar ? 'عضو بالفريق' : 'Team Member')}</p>
                                                </div>
                                                <div className="flex items-center justify-center">
                                                    <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${
                                                        isSelected ? 'border-primary bg-primary' : 'border-outline-variant'
                                                    }`}>
                                                        {isSelected && <div className="w-2 h-2 rounded-full bg-white" />}
                                                    </div>
                                                </div>
                                            </div>
                                        )
                                    })
                                ) : (
                                    <p className="text-xs text-on-surface-variant text-center py-4">
                                        {ar ? 'لا يوجد أعضاء آخرين متاحين لنقل القيادة إليهم' : 'No other members available for transfer'}
                                    </p>
                                )}
                            </div>
                        </div>

                        <div className="flex flex-col gap-2.5">
                            <button
                                type="button"
                                onClick={confirmTransferAndUnregister}
                                disabled={leaderTransferModal.loading || !leaderTransferModal.selectedLeaderId}
                                className="w-full py-3 px-4 rounded-xl bg-error text-white hover:bg-error/90 active:scale-95 transition-all font-bold text-xs flex items-center justify-center gap-2 shadow-md disabled:opacity-50 disabled:pointer-events-none"
                            >
                                {leaderTransferModal.loading ? (
                                    <>
                                        <span className="material-symbols-outlined animate-spin text-base">progress_activity</span>
                                        <span>{ar ? 'جارٍ نقل القيادة والانسحاب...' : 'Transferring & Withdrawing...'}</span>
                                    </>
                                ) : (
                                    <>
                                        <span className="material-symbols-outlined text-base">how_to_reg</span>
                                        <span>{ar ? 'تأكيد نقل القيادة والانسحاب' : 'Confirm Transfer & Withdrawal'}</span>
                                    </>
                                )}
                            </button>
                            <button
                                type="button"
                                disabled={leaderTransferModal.loading}
                                onClick={() => setLeaderTransferModal({ open: false, app: null, teamName: '', members: [], selectedLeaderId: null, loading: false })}
                                className="w-full py-2.5 px-4 rounded-xl border border-outline-variant text-on-surface-variant font-semibold text-xs hover:bg-surface-container transition-colors disabled:opacity-50"
                            >
                                {ar ? 'تراجع' : 'Cancel'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ================= MODAL 3: NORMAL CANCEL CONFIRMATION ================= */}
            {confirmModal.open && (
                <div
                    className="fixed inset-0 z-[99999] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
                    role="dialog"
                    aria-modal="true"
                    onClick={() => !confirmModal.loading && setConfirmModal({ open: false, app: null, loading: false })}
                >
                    <div
                        className="bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-6 sm:p-7 max-w-md w-full shadow-2xl relative my-auto animate-scale-in"
                        dir={ar ? 'rtl' : 'ltr'}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="w-14 h-14 rounded-full bg-error/10 text-error flex items-center justify-center mx-auto mb-4">
                            <span className="material-symbols-outlined text-3xl">event_busy</span>
                        </div>
                        <h3 className="font-headline-sm text-headline-sm text-center font-bold text-on-surface mb-2">
                            {confirmModal.app?.teamStage === 'join_request'
                                ? (ar ? 'سحب طلب الانضمام' : 'Withdraw Join Request')
                                : (ar ? 'تأكيد الانسحاب' : 'Confirm Withdrawal')}
                        </h3>
                        <p className="font-body-md text-body-md text-center text-on-surface-variant mb-4">
                            {confirmModal.app?.teamStage === 'join_request'
                                ? (ar
                                    ? `هل تريد سحب طلب انضمامك إلى فريق "${confirmModal.app.competitionDetails.team.name.ar}"؟`
                                    : `Withdraw your request to join "${confirmModal.app.competitionDetails.team.name.en}"?`)
                                : (ar
                                    ? 'هل أنت متأكد من رغبتك في الانسحاب من هذه الفعالية؟'
                                    : 'Are you sure you want to withdraw from this event?')}
                        </p>

                        {confirmModal.app && (
                            <div className="bg-surface-container/60 border border-outline-variant/40 rounded-xl p-3.5 mb-4 text-center">
                                <p className="font-title-sm text-title-sm text-on-surface font-semibold truncate">
                                    {ar ? confirmModal.app.title.ar : confirmModal.app.title.en}
                                </p>
                                <p className="font-label-sm text-label-sm text-outline mt-0.5">
                                    {ar ? confirmModal.app.sub.ar : confirmModal.app.sub.en}
                                </p>
                            </div>
                        )}

                        <p className="text-xs text-outline text-center mb-6">
                            {confirmModal.app?.teamStage === 'join_request'
                                ? (ar ? '💡 يمكنك طلب الانضمام إلى فريق آخر بعد سحب الطلب.' : '💡 You can ask to join another team afterwards.')
                                : ar
                                ? '💡 ملاحظة: سيتم إخلاء مقعدك بالفعالية، ويمكنك التسجيل مجدداً لاحقاً ما دامت المقاعد متاحة.'
                                : '💡 Note: Your seat will be vacated. You can register again later as long as seats remain available.'}
                        </p>

                        <div className={`flex gap-3`}>
                            <button
                                type="button"
                                disabled={confirmModal.loading}
                                onClick={() => setConfirmModal({ open: false, app: null, loading: false })}
                                className="flex-1 py-2.5 px-4 rounded-full border border-outline-variant hover:bg-surface-container text-on-surface font-label-md text-label-md transition-colors font-semibold"
                            >
                                {ar ? 'تراجع' : 'Keep Registration'}
                            </button>
                            <button
                                type="button"
                                disabled={confirmModal.loading}
                                onClick={confirmCancel}
                                className="flex-1 py-2.5 px-4 rounded-full bg-error text-white hover:bg-error/90 active:scale-95 transition-all font-label-md text-label-md flex items-center justify-center gap-2 font-semibold shadow-sm"
                            >
                                {confirmModal.loading ? (
                                    <span className="inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                ) : (
                                    <span className="material-symbols-outlined text-[18px]">delete_forever</span>
                                )}
                                <span>
                                    {confirmModal.loading
                                        ? (ar ? 'جارٍ الانسحاب...' : 'Withdrawing...')
                                        : confirmModal.app?.teamStage === 'join_request'
                                            ? (ar ? 'نعم، اسحب الطلب' : 'Yes, withdraw')
                                            : (ar ? 'نعم، انسحب' : 'Yes, withdraw')}
                                </span>
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    )
}
