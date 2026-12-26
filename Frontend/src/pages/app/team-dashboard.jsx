import AppLangToggle from '../../components/app/AppLangToggle'
import AppFooter from '../../components/app/AppFooter'
import AppPageHead from '../../components/app/AppPageHead'
import { useState, useEffect, useRef } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useLanguage } from '../../hooks/useLanguage'
import AnimatedCounter from '../../components/shared/AnimatedCounter'
import RecruitMemberModal from '../../components/app/RecruitMemberModal'
import TeamSettingsModal from '../../components/app/TeamSettingsModal'
import { useAuth } from '../../hooks/useAuth'
import { teamService } from '../../services/user/teamService.js'
import { eventService } from '../../services/user/eventService.js'
import { fetchAllPages, initialsAvatar, relativeTime, toastApiError, readSelected } from './studentApi.js'
import { majorLabel, cityLabel } from '../../utils/studentOptions.js'

const ACTIVE_STATUSES = ['pending', 'confirmed']

// Team review state shown as the dashboard tag.
const SUBMISSION_TAGS = {
    draft: { en: 'Draft Team', ar: 'فريق قيد التشكيل' },
    submitted: { en: 'Under Review', ar: 'قيد مراجعة المنظمة' },
    approved: { en: 'Accepted / Active', ar: 'مقبول / نشط' },
    rejected: { en: 'Rejected', ar: 'مرفوض' },
}
// A closed team (TeamResource.status === 'closed'): cancelled by the platform, e.g. still under
// min_team_size when registration closed. Its submission_status can still say "approved".
const CLOSED_TAG = { en: 'Cancelled / Closed', ar: 'ملغي / مغلق' }

export default function TeamDashboard() {
    const { language } = useLanguage()
    const ar = language === 'ar'
    const location = useLocation()
    const navigate = useNavigate()
    const [searchParams] = useSearchParams()
    const { account } = useAuth()
    const currentUserId = account?.id ?? null

    // Team to show: ?team=<id> (or navigation state); otherwise the team of the student's active registration.
    const teamParam = searchParams.get('team') || location.state?.teamId || null

    const [team, setTeam] = useState(null)
    const [joinRequests, setJoinRequests] = useState([])
    const [requestResults, setRequestResults] = useState({})
    const [loadState, setLoadState] = useState('loading') // loading | ready | forbidden | error
    const [reloadKey, setReloadKey] = useState(0)
    const [busy, setBusy] = useState(false)
    const reload = () => setReloadKey((k) => k + 1)

    useEffect(() => {
        if (!currentUserId) return undefined
        let alive = true
        ;(async () => {
            let id = teamParam ? Number(teamParam) : null
            // No team in the URL: use the team of the student's active registration.
            if (!id) {
                let regs = []
                try {
                    regs = (await fetchAllPages(eventService.myRegistrations)).items
                } catch { /* handled below as "no team" */ }
                id = regs.find((r) => r.team && ACTIVE_STATUSES.includes(r.status))?.team?.id ?? null
            }
            if (!id) {
                if (alive) setLoadState('forbidden')
                return
            }
            const res = await teamService.show(id)
            const t = res.data
            if (!alive) return
            setTeam(t)
            const isMember = (t.members || []).some((m) => m.user_id === currentUserId)
            if (!isMember) {
                setLoadState('forbidden')
                return
            }
            if (t.leader?.id === currentUserId) {
                const reqs = await teamService.joinRequests(id)
                if (!alive) return
                setJoinRequests(reqs.data || [])
            } else {
                setJoinRequests([])
            }
            setLoadState('ready')
        })().catch((err) => {
            console.error('team-dashboard load failed:', err)
            if (alive) setLoadState('error')
        })
        return () => { alive = false }
    }, [teamParam, currentUserId, reloadKey])

    const teamId = team?.id ?? null
    // GET /teams/{id} returns the team's competition: { id, slug, title, min_team_size, max_team_size }.
    const selected = readSelected()
    const eventInfo = team?.event || null
    const competitionTitle = eventInfo?.title || selected?.title || ''
    const currentComp = {
        competitionName: { en: competitionTitle, ar: competitionTitle },
        track: { en: team?.description || '', ar: team?.description || '' },
        teamName: { en: team?.name || '', ar: team?.name || '' },
        tag: team?.status === 'closed' ? CLOSED_TAG : (SUBMISSION_TAGS[team?.submission_status] || SUBMISSION_TAGS.draft),
    }
    const isClosed = team?.status === 'closed'

    const members = (team?.members || []).map((m) => {
        const isMe = m.user_id === currentUserId
        const isLeaderRow = m.role === 'leader'
        return {
            id: m.user_id,
            img: initialsAvatar(m.name),
            name: { en: isMe ? `${m.name} (You)` : m.name, ar: isMe ? `${m.name} (أنت)` : m.name },
            role: isLeaderRow ? { en: 'Team Lead', ar: 'قائد الفريق' } : { en: 'Member', ar: 'عضو' },
            isLeader: isLeaderRow,
        }
    })

    const isUserInTeam = loadState === 'ready'
    const isLeader = Boolean(team && team.leader?.id === currentUserId)
    const userRole = isLeader ? 'leader' : 'member'

    const [teamSettingsOpen, setTeamSettingsOpen] = useState(() => Boolean(location.state?.openSettingsModal))
    const [memberLeaveModal, setMemberLeaveModal] = useState(false)
    const [recruitModalOpen, setRecruitModalOpen] = useState(() => Boolean(location.state?.openRecruitModal) || Boolean(searchParams.get('recruit')))

    // While the member-leave confirmation is open the page behind it must not
    // scroll, and Escape closes it (RecruitMemberModal and TeamSettingsModal
    // handle their own Escape/scroll-lock internally).
    useEffect(() => {
        if (!memberLeaveModal) return undefined
        document.body.style.overflow = 'hidden'
        const onKey = (e) => { if (e.key === 'Escape') setMemberLeaveModal(false) }
        window.addEventListener('keydown', onKey)
        return () => {
            document.body.style.overflow = ''
            window.removeEventListener('keydown', onKey)
        }
    }, [memberLeaveModal])

    const vacantRoles = location.state?.vacantRoles || [{ en: 'Product Design', ar: 'تصميم المنتج' }]
    const [alertNotice, setAlertNotice] = useState(null)
    const noticeTimerRef = useRef(null)

    const triggerNotice = (msg, duration = 5000) => {
        if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current)
        setAlertNotice(msg)
        noticeTimerRef.current = setTimeout(() => {
            setAlertNotice(null)
            noticeTimerRef.current = null
        }, duration)
    }

    useEffect(() => {
        return () => {
            if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current)
        }
    }, [])

    // Pending invitations sent by the leader (GET /teams/{team}/invitations — leader only).
    const [pendingInvites, setPendingInvites] = useState([])
    const [invitesReloadKey, setInvitesReloadKey] = useState(0)
    const reloadInvites = () => setInvitesReloadKey((k) => k + 1)
    useEffect(() => {
        if (!teamId || !isLeader) { setPendingInvites([]); return undefined }
        let cancelled = false
        teamService.invitations(teamId)
            .then((res) => {
                if (cancelled) return
                const list = (res?.data || [])
                    .filter((inv) => inv.status === 'pending')
                    .map((inv) => ({
                        id: inv.id,
                        userId: inv.student?.id,
                        name: inv.student?.name || '',
                        major: inv.student?.major || '',
                        city: inv.student?.city || '',
                        createdAt: inv.created_at,
                    }))
                setPendingInvites(list)
            })
            .catch(() => { if (!cancelled) setPendingInvites([]) })
        return () => { cancelled = true }
    }, [teamId, isLeader, invitesReloadKey])

    const maxMembers = team?.max_members || 0
    const totalOccupied = members.length + pendingInvites.length
    const isTeamFull = totalOccupied >= maxMembers
    // The API refuses invitations and vacancies while the team is under review or after a rejection.
    const recruitLockedReason = team?.submission_status === 'submitted'
        ? (ar ? 'الفريق قيد مراجعة المنظمة: لا يمكن دعوة أعضاء أو نشر شاغر حتى ترد المنظمة.' : 'The team is under review: you cannot invite members or post a vacancy until the organization responds.')
        : team?.submission_status === 'rejected'
            ? (ar ? 'تم رفض الفريق، لذلك لا يمكن دعوة أعضاء أو نشر شاغر.' : 'The team was rejected, so it cannot invite members or post a vacancy.')
            : null
    const recruitLocked = isTeamFull || Boolean(recruitLockedReason)

    const [cancellingInviteId, setCancellingInviteId] = useState(null)
    const cancelInvite = async (targetInvite) => {
        if (!isLeader || !teamId || !targetInvite?.id || cancellingInviteId) return
        setCancellingInviteId(targetInvite.id)
        try {
            await teamService.cancelInvitation(teamId, targetInvite.id)
            setPendingInvites((prev) => prev.filter((inv) => inv.id !== targetInvite.id))
            triggerNotice(ar ? `تم إلغاء دعوة "${targetInvite.name}".` : `Invitation to "${targetInvite.name}" cancelled.`, 4000)
        } catch (err) {
            toastApiError(err, ar)
            reloadInvites()
        } finally {
            setCancellingInviteId(null)
        }
    }

    // Handle Transfer Leadership (PATCH /teams/{team}/leader)
    const handleTransferLeadership = async (newLeaderId) => {
        if (!teamId || busy) return
        const newLeader = members.find((m) => m.id === newLeaderId)
        setBusy(true)
        try {
            await teamService.transferLeadership(teamId, { user_id: newLeaderId })
            const newLeaderName = newLeader ? (ar ? newLeader.name.ar : newLeader.name.en) : ''
            setTeamSettingsOpen(false)
            triggerNotice(
                ar
                    ? `✓ تم نقل قيادة الفريق بنجاح إلى "${newLeaderName}". أصبحت رتبتك الآن عضواً في الفريق.`
                    : `✓ Leadership successfully transferred to "${newLeaderName}". Your role is now Team Member.`,
                8000
            )
            reload()
        } catch (err) {
            toastApiError(err, ar)
        } finally {
            setBusy(false)
        }
    }

    // Leaving = cancelling the registration that links the student to this team.
    const cancelMyRegistration = async () => {
        const slug = eventInfo?.slug
        if (!slug) {
            toastApiError({ message: ar ? 'تعذّر تحديد المسابقة المرتبطة بهذا الفريق.' : 'Could not find the competition of this team.' }, ar)
            return false
        }
        setBusy(true)
        try {
            await eventService.cancelRegistration(slug)
            return true
        } catch (err) {
            toastApiError(err, ar)
            return false
        } finally {
            setBusy(false)
        }
    }

    // Handle Member Leave Team
    const handleConfirmMemberLeave = async () => {
        const ok = await cancelMyRegistration()
        setMemberLeaveModal(false)
        if (!ok) return
        setAlertNotice(ar ? '✓ تم الانسحاب من الفريق بنجاح.' : '✓ You have left the team successfully.')
        setTimeout(() => {
            navigate('/app/my-applications')
        }, 1200)
    }

    // Handle Unregister / Leave Team (leader alone in the team)
    const handleUnregisterTeam = async () => {
        const ok = await cancelMyRegistration()
        if (!ok) return
        setAlertNotice(ar ? 'تم انسحاب الفريق بنجاح.' : 'Team withdrawal completed successfully.')
        setTimeout(() => {
            navigate('/app/my-applications')
        }, 1500)
    }

    // Leader answers a join request (PATCH /teams/{team}/requests/{member})
    const respondToRequest = async (request, action) => {
        if (!teamId || busy) return
        setBusy(true)
        try {
            await teamService.respondToRequest(teamId, request.id, { action })
            setRequestResults((prev) => ({ ...prev, [request.id]: action === 'approve' ? 'accepted' : 'rejected' }))
            reload()
        } catch (err) {
            toastApiError(err, ar)
        } finally {
            setBusy(false)
        }
    }

    const shownRequests = joinRequests.filter((r) => !requestResults[r.id])
    const answeredRequests = Object.entries(requestResults)
    const hasPendingRequests = shownRequests.length > 0 || answeredRequests.length > 0

    // Leader sends the finished team to the organization (POST /teams/{team}/submit).
    // The server needs: no pending join requests and at least min_team_size members.
    const minMembers = Number(eventInfo?.min_team_size) || 1
    const canShowSubmit = isLeader && !isClosed && team?.submission_status === 'draft'
    const submitBlockedReason = shownRequests.length > 0
        ? (ar ? 'رد على طلبات الانضمام المعلّقة أولاً قبل إرسال الفريق.' : 'Respond to the pending join requests before submitting the team.')
        : pendingInvites.length > 0
            ? (ar ? 'انتظر رد المدعوين على الدعوات أو ألغِ الدعوات المعلّقة قبل إرسال الفريق.' : 'Wait for the invited students to answer, or cancel the pending invitations, before submitting the team.')
        : members.length < minMembers
            ? (ar ? `يجب أن يضم الفريق ${minMembers} أعضاء على الأقل قبل إرساله.` : `Your team needs at least ${minMembers} members before it can be submitted.`)
            : null

    const handleSubmitTeam = async () => {
        if (!teamId || busy) return
        if (submitBlockedReason) {
            triggerNotice(submitBlockedReason, 5000)
            return
        }
        setBusy(true)
        try {
            await teamService.submit(teamId)
            triggerNotice(ar ? '✓ تم إرسال الفريق للمنظمة وهو الآن قيد المراجعة.' : '✓ Team submitted to the organization for review.', 5000)
            reload()
        } catch (err) {
            toastApiError(err, ar)
        } finally {
            setBusy(false)
        }
    }

    if (loadState === 'loading') {
        return (
            <div className="min-h-screen bg-surface flex items-center justify-center" dir={ar ? 'rtl' : 'ltr'}>
                <AppPageHead title="EVENTIFY" />
                <span className="material-symbols-outlined text-5xl text-outline animate-spin">progress_activity</span>
            </div>
        )
    }

    // Access Control: Block withdrawn or non-member users from viewing the team dashboard
    if (!isUserInTeam) {
        return (
            <div className="min-h-screen bg-surface flex flex-col justify-between" dir={ar ? 'rtl' : 'ltr'}>
                <AppPageHead title={ar ? 'غير مصرح بالدخول | EVENTIFY' : 'Access Forbidden | EVENTIFY'} />
                <header className="glass-header sticky top-0 z-50 w-full h-16 border-b border-outline-variant/30 flex items-center justify-between px-6" dir={ar ? 'rtl' : 'ltr'}>
                    <Link className="flex items-center gap-2" to="/app">
                        <span className="material-symbols-outlined text-3xl" style={{ color: 'var(--accent)', fontVariationSettings: '"FILL" 1' }}>hub</span>
                        <span className="font-headline-md text-headline-md font-black" style={{ color: 'var(--accent)' }}>EVENTIFY</span>
                    </Link>
                    <div className="flex items-center gap-3">
                        <AppLangToggle />
                        <Link className="font-label-md text-label-md whitespace-nowrap hover:underline" style={{ color: 'var(--accent)' }} to="/app/my-applications">
                            {ar ? 'طلباتي' : 'My Applications'}
                        </Link>
                    </div>
                </header>

                <main className="max-w-xl mx-auto px-4 py-16 text-center my-auto animate-scale-in">
                    <div className="w-20 h-20 rounded-3xl bg-error/10 text-error flex items-center justify-center mx-auto mb-6 border border-error/20 shadow-lg">
                        <span className="material-symbols-outlined text-5xl">lock_person</span>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-error-container text-error text-xs font-bold uppercase tracking-wider">
                        {ar ? 'غير مصرح بالدخول' : 'Access Forbidden'}
                    </span>
                    <h1 className="font-headline-lg text-headline-lg font-black text-on-surface mt-4 mb-2">
                        {ar ? 'لا يمكنك الوصول إلى لوحة تحكم الفريق' : 'Cannot Access Team Dashboard'}
                    </h1>

                    <div className="p-3 my-4 bg-surface-container-low rounded-xl border border-outline-variant/40 text-xs text-center inline-block max-w-md w-full">
                        <div className="text-on-surface-variant font-medium">
                            {ar ? currentComp.competitionName.ar : currentComp.competitionName.en}
                        </div>
                        <div className="font-bold text-on-surface mt-1 text-sm">
                            {ar ? currentComp.teamName.ar : currentComp.teamName.en}
                        </div>
                    </div>

                    <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed mb-6">
                        {loadState === 'error'
                            ? (ar ? 'تعذّر تحميل بيانات الفريق. حاول مجدداً لاحقاً.' : 'Could not load this team. Please try again later.')
                            : ar
                            ? 'لست عضواً في هذا الفريق (أو انسحبت منه). لوحة تحكم الفريق متاحة لأعضائه المعتمدين فقط.'
                            : 'You are not a member of this team (or you have left it). The team dashboard is only available to its approved members.'}
                    </p>
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                        <Link
                            to="/app/my-applications"
                            className="w-full sm:w-auto px-6 py-3 rounded-full bg-[color:var(--accent)] text-white font-bold text-xs hover:bg-[#e03d20] transition-all shadow-md active:scale-95 flex items-center justify-center gap-2"
                        >
                            <span className="material-symbols-outlined text-base" style={{ transform: ar ? 'scaleX(-1)' : 'none' }}>arrow_back</span>
                            <span>{ar ? 'العودة لصفحة طلباتي' : 'Return to My Applications'}</span>
                        </Link>
                        <Link
                            to="/app/explore"
                            className="w-full sm:w-auto px-6 py-3 rounded-full border border-outline-variant text-on-surface font-semibold text-xs hover:bg-surface-container transition-colors text-center"
                        >
                            {ar ? 'استكشاف مسابقات أخرى' : 'Explore Other Competitions'}
                        </Link>
                    </div>
                </main>

                <AppFooter />
            </div>
        )
    }

    return (
        <>
            <AppPageHead title={`${ar ? currentComp.teamName.ar : currentComp.teamName.en} | EVENTIFY`} />

            {/* Task-flow header */}
            <header className="glass-header sticky top-0 z-50 w-full h-16 border-b border-outline-variant/30 flex items-center justify-between px-6" dir={ar ? 'rtl' : 'ltr'}>
                <Link className="flex items-center gap-2" to="/app">
                    <span className="material-symbols-outlined text-3xl" style={{ color: 'var(--accent)', fontVariationSettings: '"FILL" 1' }}>hub</span>
                    <span className="font-headline-md text-headline-md font-black" style={{ color: 'var(--accent)' }}>EVENTIFY</span>
                </Link>
                <div className="flex items-center gap-3">
                    <AppLangToggle />
                    <Link className="font-label-md text-label-md whitespace-nowrap hover:underline transition-colors" style={{ color: 'var(--accent)' }} to="/app/my-applications">
                        {ar ? 'طلباتي' : 'My Applications'}
                    </Link>
                    <Link className="p-2 hover:bg-surface-container-low rounded-full transition-colors flex items-center justify-center" to="/app/my-applications" aria-label={ar ? 'إغلاق' : 'Close'}>
                        <span className="material-symbols-outlined text-on-surface-variant">close</span>
                    </Link>
                </div>
            </header>

            <main className="max-w-7xl mx-auto px-4 md:px-8 py-8 mb-24" dir={ar ? 'rtl' : 'ltr'}>

                {/* Dashboard Header */}
                <div className="max-w-5xl mx-auto flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
                    <div>
                        <div className="flex items-center gap-3 mb-2">
                            <span className="px-3 py-1 rounded-full bg-secondary-container text-on-secondary-container font-label-sm text-label-sm uppercase tracking-wider">
                                {ar ? currentComp.tag.ar : currentComp.tag.en}
                            </span>
                            <span className="font-label-sm text-label-sm text-on-surface-variant font-medium">
                                {ar ? currentComp.competitionName.ar : currentComp.competitionName.en}
                            </span>
                        </div>
                        <h1 className="font-headline-lg text-headline-lg text-on-surface">
                            {ar ? currentComp.teamName.ar : currentComp.teamName.en}
                        </h1>
                        <div className="flex items-center gap-2 mt-2 flex-wrap">
                            <span className={`w-2.5 h-2.5 rounded-full ${team?.is_recruiting && !isClosed ? 'animate-pulse' : ''}`} style={{ backgroundColor: isClosed ? 'var(--color-error, #dc2626)' : 'var(--accent)' }} />
                            <span className="font-label-md text-label-md" style={{ color: isClosed ? 'var(--color-error, #dc2626)' : 'var(--accent)' }}>
                                {isClosed
                                    ? (ar ? 'الفريق ملغي' : 'Team cancelled')
                                    : team?.is_recruiting ? (ar ? 'يُجنّد' : 'Recruiting') : (ar ? 'لا يستقبل أعضاء' : 'Not recruiting')}
                            </span>
                            <span className="text-outline mx-2">•</span>
                            <span className="font-label-md text-label-md text-on-surface-variant tabular-nums">
                                <AnimatedCounter value={members.length} /> / {maxMembers} {ar ? 'أعضاء' : 'Members'}
                            </span>
                            <span className="text-outline mx-2">•</span>
                            <span className="font-label-md text-label-md text-on-surface-variant">
                                {ar
                                    ? `الحجم المطلوب: من ${minMembers} إلى ${maxMembers} أعضاء`
                                    : `Required size: ${minMembers} to ${maxMembers} members`}
                            </span>
                            {canShowSubmit && (
                                <span
                                    className={`px-3 py-1 rounded-full text-xs font-bold border ${
                                        members.length >= minMembers
                                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                            : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'
                                    }`}
                                >
                                    {members.length >= minMembers
                                        ? (ar ? 'جاهز للإرسال' : 'Ready to submit')
                                        : (ar ? `ينقصه ${minMembers - members.length} للوصول للحد الأدنى` : `${minMembers - members.length} more needed to reach the minimum`)}
                                </span>
                            )}
                            {(ar ? currentComp.track.ar : currentComp.track.en) && (
                                <>
                                    <span className="text-outline mx-2">•</span>
                                    <span className="font-label-sm text-label-sm text-outline">
                                        {ar ? currentComp.track.ar : currentComp.track.en}
                                    </span>
                                </>
                            )}
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                        {isClosed ? null : userRole === 'leader' ? (
                            <>
                                {canShowSubmit && (
                                    <button
                                        type="button"
                                        id="team-submit"
                                        disabled={busy}
                                        title={submitBlockedReason || undefined}
                                        aria-disabled={Boolean(submitBlockedReason)}
                                        onClick={handleSubmitTeam}
                                        className={`flex items-center gap-2 px-6 py-3 rounded-full font-label-md text-label-md whitespace-nowrap transition-all ${
                                            submitBlockedReason
                                                ? 'bg-surface-container-highest text-on-surface-variant cursor-not-allowed border border-outline-variant opacity-80'
                                                : 'shadow-md active:scale-95 text-white bg-emerald-600 hover:bg-emerald-700'
                                        }`}
                                    >
                                        <span className={`material-symbols-outlined text-[18px]${busy ? ' animate-spin' : ''}`}>
                                            {busy ? 'progress_activity' : (submitBlockedReason ? 'lock' : 'send')}
                                        </span>
                                        {busy ? (ar ? 'جارٍ الإرسال...' : 'Submitting...') : (ar ? 'إرسال الفريق للمنظمة' : 'Submit Team')}
                                    </button>
                                )}
                                <button
                                    onClick={() => setTeamSettingsOpen(true)}
                                    className="flex items-center gap-2 px-6 py-3 rounded-full border border-outline text-on-surface font-label-md text-label-md whitespace-nowrap hover:bg-surface-container-low transition-all active:scale-95"
                                >
                                    <span className="material-symbols-outlined text-[18px]">settings</span>
                                    {ar ? 'إعدادات الفريق' : 'Team Settings'}
                                </button>
                                <button
                                    title={recruitLockedReason || undefined}
                                    aria-disabled={recruitLocked}
                                    className={`flex items-center gap-2 px-6 py-3 rounded-full font-label-md text-label-md whitespace-nowrap transition-all ${
                                        recruitLocked
                                            ? 'bg-surface-container-highest text-on-surface-variant cursor-not-allowed border border-outline-variant opacity-80'
                                            : 'shadow-md active:scale-95 text-white bg-[color:var(--accent)]'
                                    }`}
                                    onClick={() => {
                                        if (recruitLockedReason) {
                                            triggerNotice(recruitLockedReason, 5000)
                                        } else if (isTeamFull) {
                                            triggerNotice(
                                                ar
                                                    ? `الفريق مكتمل بالكامل (${members.length}/${maxMembers} أعضاء + ${pendingInvites.length} دعوة معلقة). لا يمكن إضافة دعوات جديدة.`
                                                    : `Team is at maximum capacity (${members.length}/${maxMembers} members + ${pendingInvites.length} pending invites).`,
                                                5000
                                            )
                                        } else {
                                            setRecruitModalOpen(true)
                                        }
                                    }}
                                >
                                    <span className="material-symbols-outlined text-[18px]">{recruitLocked ? 'lock' : 'add'}</span>
                                    {!recruitLockedReason && isTeamFull
                                        ? (ar ? `الفريق مكتمل (${totalOccupied}/${maxMembers})` : `Team Full (${totalOccupied}/${maxMembers})`)
                                        : (ar ? 'طلب عضو جديد' : 'Request New Member')}
                                </button>
                            </>
                        ) : (
                            <>
                                <div className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-surface-container border border-outline-variant text-on-surface font-label-md text-xs">
                                    <span className="w-2 h-2 rounded-full bg-primary" />
                                    <span>{ar ? 'رتبتك: عضو بالفريق' : 'Your Role: Team Member'}</span>
                                </div>
                                {/* While the organization reviews the team the roster is frozen (the API refuses to let anyone leave).
                                    After a rejection the members' registrations are already ended, so there is nothing to leave. */}
                                <button
                                    onClick={() => setMemberLeaveModal(true)}
                                    disabled={team?.submission_status === 'submitted' || team?.submission_status === 'rejected'}
                                    title={team?.submission_status === 'submitted'
                                        ? (ar ? 'لا يمكن مغادرة الفريق أثناء مراجعة المنظمة، ستتمكن من ذلك بعد ردّها.' : 'You cannot leave while the organization reviews the team. You can once it responds.')
                                        : team?.submission_status === 'rejected'
                                        ? (ar ? 'رفضت المنظمة الفريق، وانتهى تسجيلك في هذه المسابقة.' : 'The organization rejected the team; your registration has ended.')
                                        : undefined}
                                    className="flex items-center gap-2 px-5 py-2.5 rounded-full border border-error/40 text-error hover:bg-error/10 font-label-md text-xs transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:active:scale-100"
                                >
                                    <span className="material-symbols-outlined text-base">logout</span>
                                    {ar ? 'مغادرة الفريق' : 'Leave Team'}
                                </button>
                                {team?.submission_status === 'submitted' && (
                                    <span className="text-[11px] text-on-surface-variant max-w-[220px] leading-snug">
                                        {ar ? 'لا يمكن المغادرة أثناء مراجعة المنظمة، ستتمكن من ذلك بعد ردّها.' : 'You can leave once the organization responds.'}
                                    </span>
                                )}
                            </>
                        )}
                    </div>
                </div>

                {/* An approved team that dropped under min_team_size (TeamResource.is_below_minimum):
                    the API cancels it when registration closes unless a member is added. */}
                {isClosed && (
                    <div role="alert" className="mb-6 p-4 rounded-2xl bg-error/10 text-on-surface border border-error/40 flex items-start gap-3 shadow-sm">
                        <span className="material-symbols-outlined text-error text-2xl shrink-0">cancel</span>
                        <div className="text-sm leading-relaxed">
                            <p className="font-bold mb-0.5">{ar ? 'تم إلغاء هذا الفريق' : 'This team was cancelled'}</p>
                            <p>
                                {ar
                                    ? 'أُغلق الفريق وأُلغيت تسجيلات أعضائه في هذه المسابقة، غالباً لأن عدد أعضائه كان أقل من الحد الأدنى عند إغلاق التسجيل. لم يعد بالإمكان إضافة أعضاء أو إرساله.'
                                    : "The team was closed and its members' registrations for this competition were cancelled, usually because it was under the minimum size when registration closed. It can no longer take members or be submitted."}
                            </p>
                        </div>
                    </div>
                )}

                {/* The organization rejected the team (submission_status 'rejected'), with its reason when given. */}
                {!isClosed && team?.submission_status === 'rejected' && (
                    <div role="alert" className="mb-6 p-4 rounded-2xl bg-error/10 text-on-surface border border-error/40 flex items-start gap-3 shadow-sm">
                        <span className="material-symbols-outlined text-error text-2xl shrink-0">cancel</span>
                        <div className="text-sm leading-relaxed">
                            <p className="font-bold mb-0.5">{ar ? 'رفضت المنظمة هذا الفريق' : 'The organization rejected this team'}</p>
                            <p>
                                {ar
                                    ? 'انتهى تسجيل أعضاء الفريق في هذه المسابقة، ولم يعد بالإمكان إضافة أعضاء أو إرساله.'
                                    : "The members' registrations for this competition have ended. The team can no longer take members or be submitted."}
                            </p>
                            {team?.rejection_reason && (
                                <p className="mt-1">
                                    <span className="font-semibold">{ar ? 'السبب: ' : 'Reason: '}</span>
                                    <span dir="auto">{team.rejection_reason}</span>
                                </p>
                            )}
                        </div>
                    </div>
                )}

                {!isClosed && team?.is_below_minimum && (
                    <div role="alert" className="mb-6 p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-100 border border-amber-300/80 dark:border-amber-700/50 flex items-start gap-3 shadow-sm">
                        <span className="material-symbols-outlined text-amber-600 text-2xl shrink-0">warning</span>
                        <div className="text-sm leading-relaxed">
                            <p className="font-bold mb-0.5">
                                {ar
                                    ? `فريقك أقل من الحد الأدنى (${members.length} من ${minMembers})`
                                    : `Your team is under the minimum size (${members.length} of ${minMembers})`}
                            </p>
                            <p>
                                {isLeader
                                    ? (ar
                                        ? 'أضف عضواً قبل إغلاق التسجيل، وإلا سيتم إلغاء الفريق.'
                                        : 'Add a member before registration closes, or the team will be cancelled.')
                                    : (ar
                                        ? 'يحتاج الفريق إلى عضو إضافي قبل إغلاق التسجيل، وإلا سيتم إلغاؤه.'
                                        : 'The team needs another member before registration closes, or it will be cancelled.')}
                            </p>
                        </div>
                    </div>
                )}

                {alertNotice && (() => {
                    const warn = alertNotice === submitBlockedReason
                    return (
                        <div className={`mb-6 p-4 rounded-2xl border flex items-center justify-between animate-fade-in shadow-sm ${warn ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-100 border-amber-300/80 dark:border-amber-700/50' : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border-emerald-200/80 dark:border-emerald-800/40'}`}>
                            <div className="flex items-center gap-2.5">
                                <span className={`material-symbols-outlined text-xl ${warn ? 'text-amber-600' : 'text-emerald-600'}`}>{warn ? 'warning' : 'check_circle'}</span>
                                <span className="text-sm font-bold">{alertNotice}</span>
                            </div>
                            <button onClick={() => setAlertNotice(null)} className={warn ? 'text-amber-600 hover:text-amber-900 dark:text-amber-300 dark:hover:text-amber-100' : 'text-emerald-600 hover:text-emerald-900 dark:text-emerald-300 dark:hover:text-emerald-100'}>
                                <span className="material-symbols-outlined text-base">close</span>
                            </button>
                        </div>
                    )
                })()}

                {/* Centered Main Layout */}
                <div className="max-w-5xl mx-auto space-y-stack_gap_lg">

                    {/* Pending Join Requests */}
                    <section>
                            <div className="flex items-center justify-between mb-6">
                                <h3 className="font-headline-md text-headline-md text-on-surface flex items-center gap-2">
                                    <span>{ar ? 'طلبات الانضمام المعلّقة' : 'Pending Join Requests'}</span>
                                    {shownRequests.length > 0 && <span className="bg-error-container text-error text-label-sm px-2 py-0.5 rounded-full">{shownRequests.length}</span>}
                                </h3>
                            </div>

                            {!hasPendingRequests ? (
                                <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 text-center">
                                    <p className="font-label-md text-label-md text-on-surface-variant">
                                        {ar ? 'لا توجد طلبات انضمام حالياً' : 'No pending join requests'}
                                    </p>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {shownRequests.map((req) => (
                                        <div key={req.id} className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 shadow-sm relative overflow-hidden">
                                            <div className={`absolute top-0 ${ar ? 'right-0' : 'left-0'} w-1 h-full`} style={{ backgroundColor: 'var(--accent)' }} />
                                            <div className="flex flex-col md:flex-row gap-6">
                                                {/* Avatar */}
                                                <div className="flex-shrink-0 flex flex-col items-center">
                                                    <div className="w-20 h-20 rounded-2xl overflow-hidden mb-3 border-2 border-surface-container-high shadow-inner">
                                                        <img
                                                            className="w-full h-full object-cover"
                                                            src={req.user?.avatar || initialsAvatar(req.user?.name)}
                                                            alt={req.user?.name || ''}
                                                        />
                                                    </div>
                                                    <div className="flex items-center gap-1 text-on-surface-variant">
                                                        <span className="material-symbols-outlined text-[16px]">schedule</span>
                                                        <span className="font-label-sm text-label-sm">{relativeTime(req.requested_at, ar)}</span>
                                                    </div>
                                                </div>

                                                {/* Details */}
                                                <div className="flex-grow">
                                                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 mb-3">
                                                        <div>
                                                            <div className="flex items-center gap-2 mb-1">
                                                                <h4 className="font-title-lg text-title-lg text-on-surface">{req.user?.name}</h4>
                                                                {competitionTitle && (
                                                                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[color:var(--accent)] bg-[color:var(--accent)]/10 px-2 py-0.5 rounded-full">
                                                                        <span className="material-symbols-outlined text-[13px]">emoji_events</span>
                                                                        <span>{ar ? `مسابقة: ${currentComp.competitionName.ar}` : `Competition: ${currentComp.competitionName.en}`}</span>
                                                                    </span>
                                                                )}
                                                            </div>
                                                            {req.user?.headline && (
                                                                <p className="text-sm text-on-surface mb-1" dir="auto">{req.user.headline}</p>
                                                            )}
                                                            <p className="text-xs text-on-surface-variant font-medium">
                                                                {ar ? `يطلب الانضمام إلى فريق ${currentComp.teamName.ar}` : `Requesting to join ${currentComp.teamName.en}`}
                                                            </p>
                                                        </div>
                                                    </div>

                                                    {req.user?.skills?.length > 0 && (
                                                        <div className="flex flex-wrap gap-2 mb-4">
                                                            {req.user.skills.map((skill) => (
                                                                <span key={skill} className="px-2.5 py-1 rounded-full bg-surface-container text-on-surface-variant text-xs font-medium border border-outline-variant" dir="auto">
                                                                    {skill}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    )}

                                                    <div className="flex items-center gap-3">
                                                        {userRole === 'leader' ? (
                                                            <>
                                                                <button
                                                                    className="flex-1 md:flex-none px-8 py-2.5 rounded-xl font-label-md text-label-md shadow-sm active:scale-95 transition-all text-white bg-[color:var(--accent)] disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                                                                    disabled={busy}
                                                                    onClick={() => respondToRequest(req, 'approve')}
                                                                >
                                                                    {busy ? (
                                                                        <>
                                                                            <span className="material-symbols-outlined animate-spin text-[16px]">progress_activity</span>
                                                                            <span>{ar ? 'جارٍ التنفيذ...' : 'Processing...'}</span>
                                                                        </>
                                                                    ) : (ar ? 'قبول الطلب' : 'Accept Request')}
                                                                </button>
                                                                <button
                                                                    className="flex-1 md:flex-none px-8 py-2.5 rounded-xl border border-outline text-on-surface-variant font-label-md text-label-md hover:bg-error-container hover:text-error hover:border-error transition-all active:scale-95 disabled:opacity-50"
                                                                    disabled={busy}
                                                                    onClick={() => respondToRequest(req, 'reject')}
                                                                >
                                                                    {ar ? 'رفض' : 'Reject'}
                                                                </button>
                                                            </>
                                                        ) : (
                                                            <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-surface-container border border-outline-variant text-xs text-on-surface-variant">
                                                                <span className="material-symbols-outlined text-sm text-outline">shield</span>
                                                                <span>{ar ? 'صلاحيات قبول ورفض طلبات الانضمام متاحة لقائد الفريق فقط' : 'Only the team leader can accept or reject requests'}</span>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                    {answeredRequests.map(([id, result]) => (
                                        <div key={id} className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 text-center fade-in">
                                            <p className="font-label-md text-label-md" style={{ color: result === 'accepted' ? 'var(--accent)' : 'var(--color-on-surface-variant)' }}>
                                                {result === 'accepted'
                                                    ? (ar ? '✓ تم قبول الطلب' : '✓ Request accepted')
                                                    : (ar ? 'تم رفض الطلب' : 'Request rejected')}
                                            </p>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>

                        {/* Pending Outgoing Invitations Sent By Leader */}
                        {pendingInvites.length > 0 && (
                            <section className="animate-fade-in">
                                <div className="flex items-center justify-between mb-4">
                                    <h3 className="font-headline-md text-headline-md text-on-surface flex items-center gap-2">
                                        <span className="material-symbols-outlined text-[color:var(--accent)] text-2xl">outgoing_mail</span>
                                        <span>{ar ? 'دعوات مرسلة بالانتظار' : 'Pending Outgoing Invitations'}</span>
                                        <span className="bg-[color:var(--accent)]/10 text-[color:var(--accent)] text-xs font-bold px-2 py-0.5 rounded-full">
                                            {pendingInvites.length}
                                        </span>
                                    </h3>
                                </div>
                                <div className="space-y-3">
                                    {pendingInvites.map((inv) => (
                                        <div
                                            key={inv.id}
                                            className="flex items-center justify-between p-4 bg-surface-container-lowest border border-dashed border-[color:var(--accent)]/40 rounded-2xl shadow-sm"
                                        >
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-full bg-[color:var(--accent)]/10 text-[color:var(--accent)] flex items-center justify-center font-bold text-sm shrink-0">
                                                    {inv.avatar ? (
                                                        <img src={inv.avatar} alt={inv.name} className="w-full h-full object-cover rounded-full" />
                                                    ) : (
                                                        inv.name ? inv.name.charAt(0).toUpperCase() : '?'
                                                    )}
                                                </div>
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <p className="font-bold text-sm text-on-surface">{inv.name}</p>
                                                        <span className="text-[11px] font-semibold text-amber-600 bg-amber-500/10 px-2 py-0.5 rounded-full">
                                                            {ar ? 'بانتظار الموافقة' : 'Awaiting response'}
                                                        </span>
                                                    </div>
                                                    <p className="text-xs text-on-surface-variant mt-0.5">
                                                        {[majorLabel(inv.major, ar), cityLabel(inv.city, ar), inv.createdAt ? relativeTime(inv.createdAt, ar) : '']
                                                            .filter(Boolean)
                                                            .join(' · ')}
                                                    </p>
                                                </div>
                                            </div>
                                            {isLeader ? (
                                                <button
                                                    onClick={() => cancelInvite(inv)}
                                                    disabled={cancellingInviteId === inv.id}
                                                    className="text-xs font-semibold text-error hover:bg-error/10 px-3 py-1.5 rounded-lg transition-colors active:scale-95 flex items-center gap-1 disabled:opacity-50"
                                                >
                                                    <span className={`material-symbols-outlined text-sm ${cancellingInviteId === inv.id ? 'animate-spin' : ''}`}>{cancellingInviteId === inv.id ? 'progress_activity' : 'cancel'}</span>
                                                    <span>{ar ? 'إلغاء الدعوة' : 'Cancel Invite'}</span>
                                                </button>
                                            ) : (
                                                <span className="text-[11px] text-on-surface-variant bg-surface-container px-2.5 py-1 rounded-full font-medium">
                                                    {ar ? 'مُرسلة بواسطة القائد' : 'Sent by Leader'}
                                                </span>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </section>
                        )}

                        {/* Current Members */}
                        <section>
                            <h3 className="font-headline-md text-headline-md text-on-surface mb-6">
                                {ar ? 'الأعضاء الحاليون' : 'Current Members'}
                            </h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {members.map((m, idx) => (
                                    <div key={m.id} className="row-animated group flex items-center gap-4 p-4 bg-surface-container-low border border-outline-variant rounded-xl hover:bg-surface-container hover:-translate-y-0.5 transition-all duration-200" style={{ '--stagger-idx': idx }}>
                                        <div className="w-12 h-12 rounded-full overflow-hidden border border-outline-variant flex-shrink-0 group-hover:scale-105 transition-transform relative">
                                            <img className="w-full h-full object-cover" src={m.img} alt={m.name.en} />
                                        </div>
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <h5 className="font-title-md text-title-md text-on-surface group-hover:text-primary transition-colors">{ar ? m.name.ar : m.name.en}</h5>
                                                {m.isLeader ? (
                                                    <span className="bg-amber-500/10 text-amber-600 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                                        {ar ? 'القائد' : 'Leader'}
                                                    </span>
                                                ) : (
                                                    <span className="bg-surface-container text-on-surface-variant text-[10px] font-medium px-2 py-0.5 rounded-full">
                                                        {ar ? 'عضو' : 'Member'}
                                                    </span>
                                                )}
                                            </div>
                                            <p className="font-label-sm text-label-sm text-on-surface-variant">{ar ? m.role.ar : m.role.en}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </section>
                </div>
            </main>

            {/* In-Dashboard Member Recruitment Modal: mounted only while open, so every
                opening starts clean (no old search results, and the vacancy form shows the
                team's current vacancy). */}
            {isLeader && recruitModalOpen && (
                <RecruitMemberModal
                    isOpen={recruitModalOpen}
                    onClose={() => setRecruitModalOpen(false)}
                    vacantRoles={vacantRoles}
                    teamName={ar ? currentComp.teamName.ar : currentComp.teamName.en}
                    maxMembers={maxMembers}
                    currentMemberCount={members.length}
                    pendingInvitesCount={pendingInvites.length}
                    pendingInvites={pendingInvites}
                    teamId={teamId}
                    existingMembers={members}
                    onInviteSent={(sent) => {
                        reloadInvites()
                        triggerNotice(ar ? `تم إرسال ${sent.length > 1 ? `${sent.length} دعوات` : 'الدعوة'} بنجاح` : `Invitation(s) sent successfully`, 4000)
                    }}
                    currentVacancy={team?.vacancy || null}
                    onVacancyPublished={(vac) => {
                        reload()
                        triggerNotice(ar ? `تم نشر شاغر "${vac.role}" بنجاح في المنصة` : `Vacancy for "${vac.role}" published live`, 4000)
                    }}
                    onVacancyRemoved={() => {
                        reload()
                        triggerNotice(ar ? 'تم إيقاف الشاغر، والفريق لم يعد يبحث عن أعضاء.' : 'Vacancy taken down; the team is no longer looking for members.', 4000)
                    }}
                />
            )}

            {/* In-Dashboard Team & Leadership Settings Modal (Leaders Only) */}
            {userRole === 'leader' && (
                <TeamSettingsModal
                    isOpen={teamSettingsOpen}
                    onClose={() => setTeamSettingsOpen(false)}
                    members={members}
                    currentUserId={currentUserId}
                    teamName={ar ? currentComp.teamName.ar : currentComp.teamName.en}
                    competitionName={currentComp.competitionName}
                    onTransferLeadership={handleTransferLeadership}
                    onUnregisterTeam={handleUnregisterTeam}
                />
            )}

            {/* Member Leave Team Modal */}
            {memberLeaveModal && (
                <div
                    className="fixed inset-0 z-[100000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
                    role="dialog"
                    aria-modal="true"
                    onClick={() => setMemberLeaveModal(false)}
                >
                    <div
                        dir={ar ? 'rtl' : 'ltr'}
                        className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 sm:p-7 max-w-sm w-full shadow-2xl text-center animate-scale-in"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="w-14 h-14 rounded-full bg-error/10 text-error flex items-center justify-center mx-auto mb-4">
                            <span className="material-symbols-outlined text-3xl">logout</span>
                        </div>
                        <h3 className="font-headline-sm text-headline-sm font-bold text-on-surface mb-2">
                            {ar ? 'مغادرة الفريق' : 'Leave Team'}
                        </h3>
                        <p className="text-xs text-on-surface-variant mb-6 leading-relaxed">
                            {ar
                                ? 'هل أنت متأكد من رغبتك في مغادرة الفريق والانسحاب من المسابقة؟'
                                : 'Are you sure you want to leave the team and withdraw from this competition?'}
                        </p>
                        <div className="flex flex-col gap-2">
                            <button
                                onClick={handleConfirmMemberLeave}
                                className="w-full py-2.5 px-4 rounded-xl bg-error hover:bg-error/90 text-white font-bold text-xs transition-colors shadow-sm"
                            >
                                {ar ? 'نعم، مغادرة الفريق' : 'Yes, Leave Team'}
                            </button>
                            <button
                                onClick={() => setMemberLeaveModal(false)}
                                className="w-full py-2.5 px-4 rounded-xl border border-outline-variant text-on-surface font-semibold text-xs hover:bg-surface-container transition-colors"
                            >
                                {ar ? 'تراجع' : 'Cancel'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <AppFooter />
        </>
    )
}
