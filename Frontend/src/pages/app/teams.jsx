import { motion } from 'framer-motion'
import AppLangToggle from '../../components/app/AppLangToggle'
import AppPageHead from '../../components/app/AppPageHead'
import SkillFilter from '../../components/shared/SkillFilter'
import { MotionEmptyState } from '../../components/shared/MotionPrimitives'
import { useState, useEffect } from 'react'
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import { useLanguage } from '../../hooks/useLanguage'
import { useAutoTranslate } from '../../hooks/useAutoTranslate'
import { teamService } from '../../services/user/teamService.js'
import { eventService } from '../../services/user/eventService.js'
import { useAuth } from '../../hooks/useAuth'
import { toast } from '../../utils/toast.js'
import { readSelected, initialsAvatar, fetchAllPages, apiErrorMessage, toastApiError } from './studentApi.js'

const LOGO_BGS = ['bg-primary-fixed', 'bg-secondary-fixed', 'bg-tertiary-fixed-dim', 'bg-surface-container-highest', 'bg-primary-container/20']

// TeamResource -> the card shape this page renders.
function teamToCard(team, idx) {
    const description = team.description || ''
    return {
        id: team.id,
        // All teams use the same card so the grid stays even.
        featured: false,
        name: team.name,
        logo: initialsAvatar(team.name),
        logoBg: LOGO_BGS[idx % LOGO_BGS.length],
        leader: { en: team.leader?.name || '—', ar: team.leader?.name || '—' },
        leaderId: team.leader?.id ?? null,
        status: team.is_recruiting ? { en: 'Recruiting', ar: 'يُجنّد' } : null,
        desc: { en: description, ar: description },
        skills: Array.isArray(team.skills) ? team.skills : [],
        members: team.approved_members_count ?? 0,
        max: team.max_members,
        avatars: [],
    }
}

// "N spots open" with the right Arabic number form (1 / 2 / 3–10 / 11+).
function spotsOpenLabel(n, ar) {
    if (!ar) return n === 1 ? '1 spot open' : `${n} spots open`
    if (n === 1) return 'مكان واحد متاح'
    if (n === 2) return 'مكانان متاحان'
    if (n <= 10) return `${n} أماكن متاحة`
    return `${n} مكاناً متاحاً`
}

export default function Teams() {
    const { language } = useLanguage()
    const ar = language === 'ar'
    const navigate = useNavigate()
    const { state } = useLocation()
    const [searchParams] = useSearchParams()
    const remembered = readSelected()
    const comp = state?.competition || remembered || {}
    // Teams belong to one competition, addressed by its slug (?event=<slug>).
    const eventSlug = searchParams.get('event') || comp.slug || null

    const [TEAMS, setTeams] = useState([])
    const [loading, setLoading] = useState(Boolean(eventSlug))
    const [loadError, setLoadError] = useState('')
    const [joiningId, setJoiningId] = useState(null)
    const tr = useAutoTranslate(TEAMS.flatMap((t) => [t.desc?.en]), language)

    useEffect(() => {
        if (!eventSlug) return undefined
        let alive = true
        setLoading(true)
        fetchAllPages((params) => teamService.listForEvent(eventSlug, params))
            .then(({ items }) => { if (alive) setTeams(items.map(teamToCard)) })
            .catch((err) => { if (alive) setLoadError(apiErrorMessage(err, ar)) })
            .finally(() => { if (alive) setLoading(false) })
        return () => { alive = false }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [eventSlug])

    // The team the student asked to join and is still waiting on (null = none).
    // A pending registration with a team_id is either a pending join request or an
    // approved member waiting on the organization, so the roster tells them apart.
    const { account } = useAuth()
    const [pendingTeamId, setPendingTeamId] = useState(null)
    // The team the student already belongs to in this competition (leader or approved member).
    const [myTeamId, setMyTeamId] = useState(null)
    const [cancellingId, setCancellingId] = useState(null)
    useEffect(() => {
        if (!eventSlug || !account?.id) return undefined
        let alive = true
        fetchAllPages(eventService.myRegistrations)
            .then(({ items }) => {
                const reg = items.find((r) => r.event?.slug === eventSlug && r.team_id && (r.status === 'pending' || r.status === 'confirmed'))
                if (!reg) return null
                if (reg.status === 'confirmed') {
                    if (alive) setMyTeamId(reg.team_id)
                    return null
                }
                return teamService.show(reg.team_id).then((res) => {
                    const members = res?.data?.members || []
                    if (!alive) return
                    if (members.some((m) => m.user_id === account.id)) setMyTeamId(reg.team_id)
                    else setPendingTeamId(reg.team_id)
                })
            })
            .catch(() => {})
        return () => { alive = false }
    }, [eventSlug, account?.id])

    const cancelRequest = async (team) => {
        if (cancellingId) return
        setCancellingId(team.id)
        try {
            await teamService.cancelJoin(team.id)
            setPendingTeamId(null)
            toast(ar ? `تم سحب طلب الانضمام إلى ${team.name}` : `Join request to ${team.name} withdrawn`)
        } catch (err) {
            toastApiError(err, ar)
        } finally {
            setCancellingId(null)
        }
    }

    // Join button, or "Cancel request" on the team the student is waiting on.
    const joinButton = (team, className, joinLabel, blocked = false) => {
        // The student's own team: manage it instead of asking to join it.
        if (team.id === myTeamId || (account?.id && team.leaderId === account.id)) {
            return (
                <button
                    type="button"
                    className={`${className} border border-[color:var(--accent)]`}
                    style={{ color: 'var(--accent)', backgroundColor: 'transparent' }}
                    onClick={() => navigate(`/app/team-dashboard?team=${team.id}`, { state: { teamId: team.id } })}
                >
                    {ar ? 'إدارة الفريق' : 'Manage team'}
                </button>
            )
        }
        if (team.id === pendingTeamId) {
            return (
                <button
                    type="button"
                    className={`${className} border border-[color:var(--accent)] disabled:opacity-50 disabled:pointer-events-none`}
                    style={{ color: 'var(--accent)', backgroundColor: 'transparent' }}
                    disabled={cancellingId === team.id}
                    onClick={() => cancelRequest(team)}
                >
                    {cancellingId === team.id ? (ar ? 'جارٍ السحب...' : 'Withdrawing...') : (ar ? 'سحب الطلب' : 'Withdraw request')}
                </button>
            )
        }
        const full = team.members >= team.max
        return (
            <button
                type="button"
                className={`${className} disabled:opacity-50 disabled:pointer-events-none inline-flex items-center justify-center gap-1.5`}
                style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
                disabled={full || blocked || joiningId === team.id}
                onClick={() => requestToJoin(team)}
            >
                {joiningId === team.id ? (
                    <>
                        <span className="material-symbols-outlined animate-spin text-[16px]">progress_activity</span>
                        <span>{ar ? 'جارٍ الإرسال...' : 'Sending...'}</span>
                    </>
                ) : full ? (ar ? 'مكتمل' : 'Full') : joinLabel}
            </button>
        )
    }

    const requestToJoin = async (team) => {
        if (joiningId) return
        setJoiningId(team.id)
        try {
            await teamService.join(team.id)
            navigate('/app/registration-success', {
                state: { type: 'join', team: team.name, competition: comp, registration: { status: 'pending' } },
            })
        } catch (err) {
            toastApiError(err, ar)
        } finally {
            setJoiningId(null)
        }
    }

    // Team details window — GET /teams/{id} is open to any student, member or not.
    const [details, setDetails] = useState({ open: false, card: null, team: null, loading: false, error: '' })
    const openDetails = (card) => {
        setDetails({ open: true, card, team: null, loading: true, error: '' })
        teamService.show(card.id)
            .then((res) => setDetails((d) => (d.card?.id === card.id ? { ...d, team: res.data, loading: false } : d)))
            .catch((err) => setDetails((d) => (d.card?.id === card.id ? { ...d, error: apiErrorMessage(err, ar), loading: false } : d)))
    }
    const closeDetails = () => setDetails({ open: false, card: null, team: null, loading: false, error: '' })
    useEffect(() => {
        if (!details.open) return undefined
        const onKey = (e) => { if (e.key === 'Escape') closeDetails() }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [details.open])

    const [selectedSkills, setSelectedSkills] = useState([])
    const [searchQuery, setSearchQuery] = useState('')

    const visible = TEAMS.filter((t) => {
        const matchesSkill = selectedSkills.length === 0 || selectedSkills.some((s) => t.skills.includes(s))
        const text = `${t.name} ${ar ? t.desc.ar : t.desc.en} ${t.skills.join(' ')}`.toLowerCase()
        return matchesSkill && text.includes(searchQuery.trim().toLowerCase())
    })

    return (
        <>
            <AppPageHead title={ar ? 'الفرق المتاحة | EVENTIFY' : 'Available Teams | EVENTIFY'} />

            {/* Task-flow header */}
            <header className="glass-header sticky top-0 z-50 w-full h-16 border-b border-outline-variant/30 flex items-center gap-2 px-4 sm:px-6">
                <Link className="flex items-center gap-2" to="/app">
                    <span className="material-symbols-outlined text-3xl" style={{ color: 'var(--accent)', fontVariationSettings: '"FILL" 1' }}>hub</span>
                    <span className="font-headline-md text-headline-md font-black" style={{ color: 'var(--accent)' }}>EVENTIFY</span>
                </Link>
                <AppLangToggle className="ms-auto me-3" />
                <Link className="me-3 font-label-md text-label-md whitespace-nowrap" style={{ color: 'var(--accent)' }} to="/app/my-applications">
                    {ar ? 'طلباتي' : 'My Applications'}
                </Link>
                <Link
                    className="p-2 hover:bg-surface-container-low rounded-full transition-colors"
                    to="/app/participation-type"
                    aria-label={ar ? 'إغلاق' : 'Close'}
                >
                    <span className="material-symbols-outlined text-on-surface-variant">close</span>
                </Link>
            </header>

            <div className="min-h-screen" dir={ar ? 'rtl' : 'ltr'}>
                <main className="w-full max-w-7xl mx-auto px-4 md:px-12 py-8 pb-32 md:pb-8">

                    {/* Page header */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
                        <div>
                            <div className="flex items-center gap-2 mb-2">
                                <span className="px-3 py-1 bg-tertiary-fixed text-on-tertiary-fixed text-label-sm font-label-sm rounded-full">
                                    {ar ? 'المسابقة جارية' : 'Competition Live'}
                                </span>
                                <span className="text-on-surface-variant text-label-md font-label-md">
                                    {ar ? 'الخطوة 2 من 3' : 'Step 2 of 3'}
                                </span>
                            </div>
                            <h2 className="font-headline-lg text-headline-lg leading-tight">
                                {ar ? 'الفرق المتاحة لهذه المسابقة' : 'Available Teams for This Competition'}
                            </h2>
                        </div>
                        <Link
                            className="inline-flex items-center gap-2 px-8 py-3 rounded-full font-label-md text-label-md shadow-lg hover:opacity-90 active:scale-95 transition-all shrink-0"
                            style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
                            to="/app/create-team"
                            state={{ competition: comp }}
                        >
                            <span className="material-symbols-outlined">add</span>
                            {ar ? 'إنشاء فريق جديد' : 'Create New Team'}
                        </Link>
                    </div>

                    {/* Search & Skill Filters */}
                    <div className="flex flex-col gap-6 mb-12 relative z-30">
                        <div className="flex flex-col md:flex-row gap-4 relative z-30">
                            {/* Search */}
                            <div className="flex-1 relative">
                                <span className={`material-symbols-outlined absolute ${ar ? 'right-4' : 'left-4'} top-1/2 -translate-y-1/2 text-outline`}>search</span>
                                <input
                                    className={`w-full ${ar ? 'pr-12 pl-4 text-right' : 'pl-12 pr-4'} py-3 rounded-2xl border border-outline-variant bg-surface-container-lowest focus:ring-2 focus:ring-primary focus:border-transparent transition-all outline-none text-body-md`}
                                    placeholder={ar ? 'ابحث باسم الفريق أو فكرة المشروع...' : 'Search by team name or project idea...'}
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    dir={ar ? 'rtl' : 'ltr'}
                                />
                            </div>

                            {/* Skill Filter Component with Dropdown & Multi-Select */}
                            <SkillFilter
                                selectedSkills={selectedSkills}
                                onSkillsChange={setSelectedSkills}
                                quickSkills={['Python', 'UI/UX', 'AI']}
                                ar={ar}
                            />
                        </div>
                    </div>

                    {/* Teams Grid */}
                    <div key={selectedSkills.join('-') + '-' + searchQuery} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 fade-in">
                        {visible.map((team, idx) =>
                            team.featured ? (
                                /* Featured wide card */
                                <div 
                                    key={team.id} 
                                    className="ai-border md:col-span-2 lg:col-span-2 row-animated transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
                                    style={{ '--stagger-idx': idx }}
                                >
                                    <div className="p-8 h-full flex flex-col md:flex-row gap-8 bg-white rounded-2xl">
                                        <div className="flex-shrink-0">
                                            <div className={`w-32 h-32 rounded-3xl ${team.logoBg} flex items-center justify-center overflow-hidden`}>
                                                <img className="w-full h-full object-cover" src={team.logo} alt={team.name} />
                                            </div>
                                        </div>
                                        <div className="flex-1">
                                            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                                                <div>
                                                    <h3 className="text-title-lg font-title-lg mb-1">{team.name}</h3>
                                                    <p className="text-on-surface-variant flex items-center gap-1 text-label-md font-label-md">
                                                        <span className="material-symbols-outlined text-lg" style={{ color: 'var(--accent)', fontVariationSettings: '"FILL" 1' }}>stars</span>
                                                        {ar ? `القائد: ${team.leader.ar}` : `Leader: ${team.leader.en}`}
                                                    </p>
                                                </div>
                                                {team.status && (
                                                    <span className="bg-success-container px-4 py-1.5 rounded-full border border-primary text-on-success-container text-label-sm font-label-sm uppercase tracking-wider flex items-center gap-1">
                                                        <span className="w-2 h-2 rounded-full animate-pulse" style={{ backgroundColor: 'var(--accent)' }} />
                                                        {ar ? team.status.ar : team.status.en}
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-body-md text-on-surface-variant mb-6 line-clamp-2">
                                                {ar ? team.desc.ar : team.desc.en}
                                            </p>
                                            <div className="flex flex-wrap gap-2 mb-8">
                                                {team.skills.map((s) => (
                                                    <span key={s} className="bg-surface-container-high px-3 py-1 rounded-lg text-label-sm font-label-sm">{s}</span>
                                                ))}
                                            </div>
                                            <div className="flex flex-wrap items-center justify-between gap-3 mt-auto">
                                                <div className="flex items-center gap-3">
                                                    <div className={`flex ${ar ? 'space-x-reverse' : ''} -space-x-3`}>
                                                        {team.avatars.map((src, i) => (
                                                             <img key={i} className="w-10 h-10 rounded-full border-2 border-white object-cover" src={src} alt="" />
                                                        ))}
                                                        <div className="w-10 h-10 rounded-full border-2 border-white bg-surface-container-highest flex items-center justify-center text-label-sm">+{team.members}</div>
                                                    </div>
                                                    <span className="text-label-md font-label-md text-on-surface-variant">
                                                        {team.members}/{team.max} {ar ? 'أعضاء' : 'Members'}
                                                    </span>
                                                </div>
                                                <div className="flex gap-3">
                                                    <button type="button" className="px-6 py-2.5 rounded-full border border-outline-variant font-label-md text-label-md hover:bg-surface-container transition-all text-center" onClick={() => openDetails(team)}>
                                                        {ar ? 'عرض التفاصيل' : 'View Details'}
                                                    </button>
                                                    {joinButton(team, 'px-6 py-2.5 rounded-full font-label-md text-label-md hover:opacity-90 active:scale-95 transition-all text-center', ar ? 'طلب الانضمام' : 'Request to Join')}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                /* Standard card */
                                <div 
                                    key={team.id} 
                                    className="bg-white p-6 rounded-2xl border border-outline-variant flex flex-col h-full hover:-translate-y-1 hover:shadow-lg transition-all duration-200 row-animated"
                                    style={{ '--stagger-idx': idx }}
                                >
                                    <div className="flex items-start justify-between mb-6">
                                        <div className={`w-16 h-16 rounded-2xl ${team.logoBg} flex items-center justify-center overflow-hidden`}>
                                            <img className="w-full h-full object-cover" src={team.logo} alt={team.name} />
                                        </div>
                                        <span className="bg-surface-container px-3 py-1 rounded-full text-primary text-label-sm font-label-sm tabular-nums flex items-center gap-1">
                                            <span className="material-symbols-outlined text-sm">groups</span>
                                            {team.members}/{team.max}
                                        </span>
                                    </div>
                                    <h3 className="text-title-md font-title-md mb-1">{team.name}</h3>
                                    <p className="text-on-surface-variant text-label-md font-label-md mb-4">
                                        {ar ? `القائد: ${team.leader.ar}` : `Leader: ${team.leader.en}`}
                                    </p>
                                    <p className="text-body-md text-on-surface-variant mb-6 flex-grow">
                                        {tr(ar ? team.desc.ar : team.desc.en)}
                                    </p>
                                    <div className="flex flex-wrap gap-2 mb-8">
                                        {team.skills.map((s) => (
                                            <span key={s} translate="no" className="bg-surface-container px-3 py-1 rounded-lg text-label-sm font-label-sm">{s}</span>
                                        ))}
                                    </div>
                                    <div className="grid grid-cols-2 gap-3 mt-auto">
                                        <button type="button" className="py-2.5 rounded-xl border border-outline-variant font-label-md text-label-md hover:bg-surface-container transition-all text-center" onClick={() => openDetails(team)}>
                                            {ar ? 'عرض' : 'View'}
                                        </button>
                                        {joinButton(team, 'py-2.5 rounded-xl font-label-md text-label-md hover:opacity-90 active:scale-95 transition-all text-center', ar ? 'انضمام' : 'Join')}
                                    </div>
                                </div>
                            )
                        )}

                        {loading && (
                            <div className="col-span-full flex flex-col items-center justify-center py-20 gap-4 text-center">
                                <span className="material-symbols-outlined text-6xl text-outline animate-spin">progress_activity</span>
                            </div>
                        )}

                        {!loading && loadError && (
                            <div className="col-span-full flex flex-col items-center justify-center py-20 gap-4 text-center">
                                <span className="material-symbols-outlined text-6xl text-error">cloud_off</span>
                                <p className="font-body-md text-body-md text-on-surface-variant max-w-sm">{loadError}</p>
                            </div>
                        )}

                        {!loading && !loadError && visible.length === 0 && (
                            <MotionEmptyState className="col-span-full flex flex-col items-center justify-center py-20 gap-4 text-center">
                                <motion.span
                                    animate={{ y: [0, -6, 0] }}
                                    transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
                                    className="material-symbols-outlined text-6xl text-outline"
                                >group</motion.span>
                                <h3 className="font-title-lg text-title-lg">
                                    {ar ? 'لا توجد فرق مطابقة' : 'No matching teams'}
                                </h3>
                                <p className="font-body-md text-body-md text-on-surface-variant max-w-sm">
                                    {ar ? 'جرّب تغيير فلتر المهارة أو مصطلح البحث.' : 'Try changing the skill filter or search term.'}
                                </p>
                            </MotionEmptyState>
                        )}
                    </div>
                </main>
            </div>

            {details.open && (() => {
                const t = details.team
                const card = details.card
                const members = t?.members || []
                const count = t?.approved_members_count ?? card.members
                const max = t?.max_members ?? card.max
                const isFull = count >= max
                return (
                    <div
                        className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
                        dir={ar ? 'rtl' : 'ltr'}
                        onClick={(e) => { if (e.target === e.currentTarget) closeDetails() }}
                    >
                        <div role="dialog" aria-modal="true" aria-labelledby="team-details-title" className="bg-white w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl shadow-2xl p-6 fade-in">
                            <div className="flex items-start justify-between gap-4 mb-4">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className={`w-14 h-14 rounded-2xl ${card.logoBg} flex items-center justify-center overflow-hidden flex-shrink-0`}>
                                        <img className="w-full h-full object-cover" src={card.logo} alt="" />
                                    </div>
                                    <div className="min-w-0">
                                        <h2 id="team-details-title" translate="no" className="text-title-lg font-title-lg truncate">{t?.name || card.name}</h2>
                                        <p className="text-on-surface-variant text-label-md font-label-md">
                                            {ar ? 'القائد: ' : 'Leader: '}<span translate="no">{t?.leader?.name || (ar ? card.leader.ar : card.leader.en)}</span>
                                        </p>
                                    </div>
                                </div>
                                <button type="button" className="p-2 rounded-full hover:bg-surface-container-low" onClick={closeDetails} aria-label={ar ? 'إغلاق' : 'Close'}>
                                    <span className="material-symbols-outlined text-on-surface-variant">close</span>
                                </button>
                            </div>

                            {details.loading && (
                                <div className="flex justify-center py-10">
                                    <span className="material-symbols-outlined text-5xl text-outline animate-spin">progress_activity</span>
                                </div>
                            )}

                            {!details.loading && details.error && (
                                <p className="text-body-md text-error py-6 text-center">{details.error}</p>
                            )}

                            {!details.loading && t && (
                                <>
                                    <div className="flex flex-wrap gap-2 mb-4">
                                        <span className="bg-surface-container px-3 py-1 rounded-full text-label-sm font-label-sm flex items-center gap-1">
                                            <span className="material-symbols-outlined text-sm">groups</span>
                                            {count}/{max} {ar ? 'أعضاء' : 'Members'}
                                        </span>
                                        {t.is_recruiting && !isFull && (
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
                                                {t.skills.map((s) => (
                                                    <span key={s} translate="no" className="bg-surface-container px-3 py-1 rounded-lg text-label-sm font-label-sm">{s}</span>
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

                                    <div className="flex gap-3">
                                        <button type="button" className="flex-1 py-2.5 rounded-xl border border-outline-variant font-label-md text-label-md hover:bg-surface-container transition-all" onClick={closeDetails}>
                                            {ar ? 'إغلاق' : 'Close'}
                                        </button>
                                        {joinButton(
                                            { ...card, members: count, max },
                                            'flex-1 py-2.5 rounded-xl font-label-md text-label-md hover:opacity-90 active:scale-95 transition-all',
                                            ar ? 'طلب الانضمام' : 'Request to Join',
                                            !t.is_recruiting,
                                        )}
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                )
            })()}
        </>
    )
}
