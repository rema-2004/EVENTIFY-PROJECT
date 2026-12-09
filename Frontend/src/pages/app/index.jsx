import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AppPageHead from '../../components/app/AppPageHead'
import AppFooter from '../../components/app/AppFooter'
import { useLanguage } from '../../hooks/useLanguage'
import { useOnboarding } from '../../context/OnboardingContext'
import WelcomeOnboarding from '../../components/app/onboarding/WelcomeOnboarding'
import { useSavedSlugs } from './savedItems'
import { eventService } from '../../services/user/eventService.js'
import { eventToCard, fetchAllPages, rememberSelected, opportunityUrl, formatDate, apiErrorMessage } from './studentApi.js'

const PARTICIPATION_BADGES = {
    solo: { icon: 'person', cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/30', label: { en: 'Solo Only', ar: 'فردي فقط' } },
    team: { icon: 'groups', cls: 'bg-[color:var(--accent)]/10 text-[color:var(--accent)] border border-[color:var(--accent)]/30', label: { en: 'Team Only', ar: 'جماعي فقط' } },
    both: { icon: 'join_inner', cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30', label: { en: 'Solo & Team', ar: 'متاح للإثنين' } },
}
const BORDER_ACCENTS = ['border-l-secondary', 'border-l-primary', 'border-l-secondary']

// Card media: the uploaded cover, or the type's icon on a gradient (no cover uploaded).
function CardMedia({ card, className = 'ev-card-img w-full h-full object-cover' }) {
    return card.img
        ? <img className={className} alt={card.title} src={card.img} />
        : (
            <div className={`w-full h-full ${card.bgClass} flex items-center justify-center`}>
                <span className={`material-symbols-outlined ${card.iconColor} text-6xl`}>{card.icon}</span>
            </div>
        )
}

function SaveButton({ id, saved, ar, onToggle }) {
    return (
        <button
            className={`px-3 border rounded-lg transition-colors ${saved.has(id)
                ? 'border-primary text-primary bg-primary/5'
                : 'border-outline-variant dark:border-white/10 hover:bg-surface-container dark:hover:bg-slate-800 text-on-surface-variant dark:text-gray-300'}`}
            aria-label={ar ? 'احفظ لاحقاً' : 'Save for later'}
            onClick={(e) => { e.stopPropagation(); onToggle(id) }}
        >
            <span
                className="material-symbols-outlined"
                style={{ fontVariationSettings: saved.has(id) ? '"FILL" 1' : '"FILL" 0' }}
            >{saved.has(id) ? 'bookmark_added' : 'bookmark'}</span>
        </button>
    )
}

export default function AppHome() {
    const navigate = useNavigate()
    const { language } = useLanguage()
    const ar = language === 'ar'
    const { isProfileComplete, userProfile } = useOnboarding()
    const openOpportunity = (card) => {
        rememberSelected(card)
        navigate(opportunityUrl(card.slug), { state: { competition: card } })
    }
    const [isRafeeqOpen, setIsRafeeqOpen] = useState(false)
    const [eventFilter, setEventFilter] = useState('all')
    const [saved, toggleSaved] = useSavedSlugs()
    const [toast, setToast] = useState(null)
    const [events, setEvents] = useState([])
    const [eventsLoading, setEventsLoading] = useState(true)
    const [eventsError, setEventsError] = useState('')
    const [searchText, setSearchText] = useState('')

    // Published events (GET /events) feed every section of the home page.
    useEffect(() => {
        if (!isProfileComplete) return undefined
        let alive = true
        fetchAllPages(eventService.list, {}, 2)
            .then(({ items }) => { if (alive) setEvents(items) })
            .catch((err) => { if (alive) setEventsError(apiErrorMessage(err, false)) })
            .finally(() => { if (alive) setEventsLoading(false) })
        return () => { alive = false }
    }, [isProfileComplete])

    const cards = events.map((ev) => eventToCard(ev, ar))
    const openCards = cards.filter((c) => c.isRegistrationOpen)
    const recommended = (openCards.length >= 3 ? openCards : cards).slice(0, 3)
    const competitions = cards.filter((c) => c.cat === 'competition').slice(0, 4)
    const featuredEvent = cards.find((c) => c.cat === 'event') || null
    const sideItems = cards.filter((c) => c !== featuredEvent && c.cat !== 'event' && (eventFilter === 'all' || c.cat === eventFilter)).slice(0, 4)
    const goSearch = (q) => navigate(`/app/explore${q ? `?q=${encodeURIComponent(q)}` : ''}`)

    // Dynamic skills & major from parsed CV or Wizard
    const userSkills = (userProfile?.skills && userProfile.skills.length > 0)
        ? userProfile.skills
        : ['AI', 'Backend', 'React']
    const userMajor = userProfile?.education || userProfile?.headline || (ar ? 'علوم الحاسوب والذكاء الاصطناعي' : 'Computer Science & AI')
    const skill1 = userSkills[0] || 'AI'
    const skill2 = userSkills[1] || 'Backend'
    const skill3 = userSkills[2] || 'React'
    const toggleRafeeq = () => setIsRafeeqOpen((prev) => !prev)


    const showToast = (msg, tone = 'success') => {
        setToast({ msg, tone })
        setTimeout(() => setToast(null), 2800)
    }

    const toggleSave = (id) => {
        toggleSaved(id)
            .then((nowSaved) => showToast(nowSaved
                ? (ar ? 'تم الحفظ لوقت لاحق' : 'Saved for later')
                : (ar ? 'تمت إزالته من المحفوظات' : 'Removed from saved')))
            .catch((err) => showToast(apiErrorMessage(err, ar), 'error'))
    }

    const eventFilterButtonClass = (filter) =>
        `pb-4 font-label-md transition-colors ${eventFilter === filter
            ? 'text-primary border-b-2 border-primary'
            : 'text-on-surface-variant dark:text-[#c3c6d7] hover:text-primary'}`
    useEffect(() => {
        const timer = setTimeout(() => setIsRafeeqOpen(true), 3000)
        return () => clearTimeout(timer)
    }, [])

    // Step 2 from Flow: If profile is not complete, render WelcomeOnboarding!
    if (!isProfileComplete) {
        return (
            <>
                <AppPageHead title="EVENTIFY | Welcome & Profile Setup" />
                <main className="pt-20 pb-16 px-container-margin-mobile md:px-container-margin-desktop max-w-[1280px] mx-auto">
                    <WelcomeOnboarding />
                </main>
                <AppFooter />
            </>
        )
    }

    return (
        <>
            <AppPageHead title="EVENTIFY | AI-Powered Opportunity Hub" />
            {/* Toast notification — bottom of screen */}
            {toast && (
                <div className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-[9999] flex items-center gap-2 px-5 py-3 rounded-full shadow-xl font-label-md text-white transition-all animate-bounce ${toast.tone === 'success' ? 'bg-[#1e7a4f]' : 'bg-red-600'}`}>
                    <span className="material-symbols-outlined text-[18px]" style={{ fontVariationSettings: '"FILL" 1' }}>
                        {toast.tone === 'success' ? 'check_circle' : 'cancel'}
                    </span>
                    {toast.msg}
                </div>
            )}
            <main className="pt-24 pb-12 px-container-margin-mobile md:px-container-margin-desktop max-w-[1280px] mx-auto space-y-12">

                {/* Profile Completed Notification Bar */}
                <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl bg-gradient-to-r from-emerald-950/70 via-slate-900/90 to-slate-900/80 border border-emerald-500/30 text-emerald-300 shadow-lg">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                            <span className="material-symbols-outlined text-[22px]">verified</span>
                        </div>
                        <div>
                            <div className="font-bold text-white text-sm flex items-center gap-2">
                                <span>{ar ? 'تم اكتمال الملف الشخصي بنجاح' : 'Profile Complete'}</span>
                                <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                                    {userProfile.fullName}
                                </span>
                            </div>
                            <div className="text-xs text-gray-300">
                                {ar
                                    ? 'تم تفعيل ملفك وفتح الفعاليات والفرص'
                                    : 'Your profile is set and opportunities are unlocked'}
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <Link
                            to="/app/profile?edit=true"
                            state={{ openEdit: true }}
                            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-medium transition-colors flex items-center gap-1"
                        >
                            <span className="material-symbols-outlined text-[14px]">edit</span>
                            <span>{ar ? 'تعديل الملف الشخصي' : 'Edit Profile'}</span>
                        </Link>
                    </div>
                </div>

{/* ── Hero Section ─────────────────────────────────────────── */}
<section className={`app-hero relative overflow-hidden rounded-xl px-8 py-16 md:px-16 md:py-24 flex flex-col items-start space-y-6 ${ar ? 'text-right items-end' : 'text-left items-start'}`}>
<div className="absolute inset-0 z-0 app-hero__bg"></div>

<div className="relative z-[3] ev-fade-up ev-stagger-1 space-y-3">
    <span className="app-hero__badge inline-block px-4 py-1 font-label-md rounded-full">
        {ar ? 'أهلاً بعودتك!' : 'Welcome back!'}
    </span>
    <h1 className="font-headline-xl text-headline-xl tracking-tight max-w-3xl">
        {ar
            ? <>اكتشف <span className="text-primary italic">الفرصة المناسبة</span> بالذكاء الاصطناعي</>
            : <>Discover the Right <span className="text-primary italic">Opportunity</span> with AI</>}
    </h1>
    <ul className="space-y-1.5 font-body-md text-body-md text-white/75 max-w-xl">
        {ar ? (
            <>
                <li className="flex items-start gap-2"><span className="text-green-400 mt-0.5">✔</span> نقرأ سيرتك الذاتية مرة واحدة.</li>
                <li className="flex items-start gap-2"><span className="text-primary mt-0.5">◆</span> اعثر على أفضل المسابقات، الفعاليات، ورش العمل، والدورات المصنفة بناءً على مهاراتك.</li>
                <li className="flex items-start gap-2"><span className="text-primary mt-0.5">◆</span> قم بتحديث ملفك المهني للحصول على نتائج أدق.</li>
            </>
        ) : (
            <>
                <li className="flex items-start gap-2"><span className="text-green-400 mt-0.5">✔</span> We read your resume once.</li>
                <li className="flex items-start gap-2"><span className="text-primary mt-0.5">◆</span> Find the perfect competitions, events, workshops, and courses ranked for your skills.</li>
                <li className="flex items-start gap-2"><span className="text-primary mt-0.5">◆</span> Update your professional profile for better match.</li>
            </>
        )}
    </ul>
</div>

<div className="relative z-[3] ev-fade-up ev-stagger-2 flex flex-wrap items-center gap-3">
    {/* Only a real uploaded CV (account.cv_name) is mentioned; no fake "analysed" claim. */}
    {userProfile?.resumeFileName ? (
        <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 border border-white/15 font-label-sm text-label-sm">
            <span className="material-symbols-outlined text-green-400 text-[18px]">task_alt</span>
            {ar ? 'سيرتك الذاتية مرفوعة على ملفك' : 'Your CV is on your profile'}
        </span>
    ) : (
        <Link
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 border border-white/15 font-label-sm text-label-sm hover:bg-white/15 transition-colors"
            to="/app/upload-cv"
        >
            <span className="material-symbols-outlined text-amber-300 text-[18px]">upload_file</span>
            {ar ? 'ارفع سيرتك الذاتية لإكمال ملفك' : 'Upload your CV to complete your profile'}
        </Link>
    )}
    <Link
        className="inline-flex items-center gap-1.5 px-4 py-2 border border-white/20 rounded-lg font-label-sm text-white/80 hover:text-white hover:border-white/40 transition-colors"
        to="/app/profile"
    >
        <span className="material-symbols-outlined text-[16px]">open_in_new</span>
        {ar ? 'تحديث الملف الشخصي' : 'Update Profile'}
    </Link>
</div>

<div className="relative z-[3] ev-fade-up ev-stagger-3 w-full max-w-3xl mt-6">
    <div className="relative">
        <span className={`material-symbols-outlined absolute ${ar ? 'right-5' : 'left-5'} top-1/2 -translate-y-1/2 text-on-surface-variant dark:text-gray-400 pointer-events-none`}>search</span>
        <input
            className={`w-full ${ar ? 'pr-14 pl-32' : 'pl-14 pr-32'} py-5 bg-surface text-on-surface dark:bg-slate-900/90 dark:text-white placeholder:text-on-surface-variant dark:placeholder:text-gray-400 border border-outline-variant dark:border-white/15 shadow-lg rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-body-md font-body-md`}
            placeholder={ar ? 'ابحث عن فرص أو فعاليات أو ورش عمل أو دورات...' : 'Search opportunities, events, workshops, or courses...'}
            type="text"
            dir={ar ? 'rtl' : 'ltr'}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') goSearch(searchText.trim()) }}
        />
        <button className={`absolute ${ar ? 'left-3' : 'right-3'} top-2.5 bottom-2.5 px-6 font-label-md rounded-lg transition-opacity hover:opacity-90 uppercase tracking-wide`} style={{ backgroundColor: 'var(--accent)', color: '#fff' }} onClick={() => goSearch(searchText.trim())}>
            {ar ? 'بحث' : 'SEARCH'}
        </button>
    </div>
    <div className={`flex items-center gap-2 mt-3 flex-wrap ${ar ? 'flex-row-reverse' : ''}`}>
        <span className="font-label-sm text-label-sm text-white/50">
            {ar ? 'عمليات البحث الشائعة:' : 'Trending Searches'}
        </span>
        {/* Same English tags on both sites: event titles are written in English,
            so an Arabic tag would never match anything. */}
        {[
            { tag: '#AI', q: 'AI' },
            { tag: '#Fullstack', q: 'Fullstack' },
            { tag: '#Hackathon', q: 'Hackathon' },
            { tag: '#MachineLearning', q: 'Machine Learning' },
            { tag: '#Engineering', q: 'Engineering' },
        ].map(({ tag, q }) => (
            <button key={tag} dir="ltr" onClick={() => goSearch(q)} className="px-3 py-1 rounded-full bg-white/10 border border-white/15 font-label-sm text-label-sm text-white/70 hover:bg-white/20 hover:text-white transition-colors">
                {tag}
            </button>
        ))}
    </div>
</div>
</section>

{/* ── AI Recommendation Section ────────────────────────────── */}
<section className="ev-fade-up ev-stagger-1 space-y-6 home-section">
<div className="home-section-header">
    <div className="space-y-1">
        <h2 className="font-headline-md text-headline-md text-on-background dark:text-white flex items-center gap-2">
            <span className="material-symbols-outlined text-secondary">auto_awesome</span>
            {ar ? 'موصى به لك' : 'Recommended For You'}
        </h2>
        <p className="font-body-md text-body-md text-on-surface-variant dark:text-gray-300">
            {ar ? `مطابق لمهاراتك (${skill1}، ${skill2}) وتخصصك في ${userMajor}، تم التحديث للتو.` : `Matched against your skills (${skill1}, ${skill2}) and background in ${userMajor}, refreshed just now.`}
        </p>
    </div>
    <Link className="text-primary font-label-md hover:underline" to="/app/explore">
        {ar ? 'عرض كل المطابقات' : 'View All Matches'}
    </Link>
</div>
<div className="recommended-grid grid grid-cols-1 md:grid-cols-3 gap-gutter items-stretch">

{eventsLoading && (
    <div className="md:col-span-3 py-12 flex items-center justify-center">
        <span className="material-symbols-outlined text-4xl text-outline animate-spin">progress_activity</span>
    </div>
)}
{!eventsLoading && eventsError && (
    <div className="md:col-span-3 py-12 text-center text-on-surface-variant font-body-md">{eventsError}</div>
)}
{!eventsLoading && !eventsError && recommended.length === 0 && (
    <div className="md:col-span-3 py-12 text-center text-on-surface-variant font-body-md">{ar ? 'لا توجد فرص منشورة حالياً.' : 'No published opportunities yet.'}</div>
)}
{recommended.map((card, i) => {
    const badge = PARTICIPATION_BADGES[card.participationType] || PARTICIPATION_BADGES.both
    const skill = [skill1, skill2, skill3][i] || skill1
    return (
<div key={card.slug} className={`ev-fade-up ev-stagger-2 ev-card spotlight bg-surface-container-lowest dark:bg-slate-900/80 border border-outline-variant/30 dark:border-white/10 rounded-xl overflow-hidden shadow-sm group border-l-4 ${BORDER_ACCENTS[i % BORDER_ACCENTS.length]} cursor-pointer`} onClick={() => openOpportunity(card)}>
    <div className="h-48 home-card-media relative overflow-hidden">
        <CardMedia card={card} />
        <div className="absolute top-3 right-3 px-3 py-1 bg-secondary text-white rounded-lg font-label-sm flex items-center gap-1 shadow-lg" data-count>
            <span className="material-symbols-outlined text-[14px]">bolt</span> {card.match}% Match
        </div>
    </div>
    <div className="p-6 space-y-4 home-card-body">
        <div>
            <div className="flex items-center justify-between">
                <span className={`font-label-sm text-label-sm uppercase ${i === 1 ? 'text-primary' : 'text-secondary'}`}>{card.type}</span>
                {card.cat === 'competition' && (
                    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${badge.cls} flex items-center gap-1`}>
                        <span className="material-symbols-outlined text-[12px]">{badge.icon}</span>
                        {ar ? badge.label.ar : badge.label.en}
                    </span>
                )}
            </div>
            <h3 className="font-title-md text-title-md text-on-background dark:text-white line-clamp-1 mt-1 hover:text-primary transition-colors">
                {card.title}
            </h3>
            <p className="font-body-sm text-body-sm text-on-surface-variant dark:text-gray-300">{card.org ? (ar ? `بواسطة ${card.org}` : `By ${card.org}`) : ''}</p>
            <div className="flex flex-wrap gap-1.5 pt-2">
                <span className="px-2 py-0.5 rounded-full bg-surface-container dark:bg-slate-800 font-label-sm text-label-sm text-on-surface-variant dark:text-gray-300">{ar ? `من مهاراتك: ${skill}` : `From your skills: ${skill}`}</span>
                {card.prize && (
                    <span className="px-2 py-0.5 rounded-full bg-surface-container dark:bg-slate-800 font-label-sm text-label-sm text-on-surface-variant dark:text-gray-300">{card.prize}</span>
                )}
            </div>
        </div>
        <div className="flex items-center gap-4 text-outline dark:text-gray-400 font-label-sm">
            <div className="flex items-center gap-1"><span className="material-symbols-outlined text-[18px]">calendar_month</span> {formatDate(card.startIso, ar, { month: 'short', day: '2-digit' })}</div>
            <div className="flex items-center gap-1"><span className="material-symbols-outlined text-[18px]">location_on</span> {card.location || (ar ? 'عن بُعد' : 'Remote')}</div>
        </div>
        <div className="flex gap-2 pt-2 home-card-actions">
            <button type="button" className="btn-primary flex-1 text-center py-2.5 rounded-lg bg-[color:var(--accent)] hover:bg-[color:var(--accent-deep)] text-white font-semibold cursor-pointer">{card.cat === 'competition' && card.participationType === 'team' ? (ar ? 'انضم الآن' : 'Join Now') : (ar ? 'التقديم' : 'Apply')}</button>
            <SaveButton id={card.slug} saved={saved} ar={ar} onToggle={toggleSave} />
        </div>
    </div>
</div>
    )
})}

</div>
</section>

{/* ── Competitions Section ──────────────────────────────────── */}
<section className="ev-fade-up ev-stagger-1 space-y-6 home-section">
<div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
    <h2 className="font-headline-md text-headline-md text-on-background dark:text-white">
        {ar ? 'استكشف المسابقات' : 'Explore Competitions'}
    </h2>
    <Link className="text-primary font-label-md hover:underline" to="/app/explore">{ar ? 'عرض الكل' : 'View All'}</Link>
</div>
<div className="grid grid-cols-1 md:grid-cols-4 gap-gutter">
{competitions.map((card, i) => {
    const badge = PARTICIPATION_BADGES[card.participationType] || PARTICIPATION_BADGES.both
    const meta = card.participationType === 'solo'
        ? (ar ? 'مشاركة فردية فقط' : 'Solo Participation Only')
        : card.participationType === 'team'
        ? (ar ? `فرق من ${card.minTeamSize || 2}-${card.maxTeamSize || 4}` : `Teams of ${card.minTeamSize || 2}-${card.maxTeamSize || 4}`)
        : (ar ? 'متاح فردي أو فرق' : 'Solo or Teams')
    const timing = card.isRegistrationOpen
        ? (ar ? `التسجيل مفتوح حتى ${formatDate(card.deadlineIso, ar, { month: 'short', day: 'numeric' })}` : `Registration open until ${formatDate(card.deadlineIso, ar, { month: 'short', day: 'numeric' })}`)
        : (ar ? 'التسجيل مغلق' : 'Registration closed')
    return (
    <div
        key={card.slug}
        className="bg-surface-container-lowest dark:bg-slate-900/80 border border-outline-variant/30 dark:border-white/10 rounded-xl p-4 space-y-4 premium-card cursor-pointer group row-animated transition-all duration-300 hover:-translate-y-1 hover:shadow-lg"
        style={{ '--stagger-idx': i }}
        onClick={() => openOpportunity(card)}
    >
        <div className="aspect-video rounded-lg overflow-hidden mb-4">
            <CardMedia card={card} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
        </div>
        <div className="space-y-1">
            <span className="font-label-sm text-label-sm uppercase text-secondary">{card.type}</span>
            <div className="flex justify-between items-start">
                <h4 className="font-title-md text-title-md text-on-background dark:text-white leading-tight">{card.title}</h4>
                <span className="material-symbols-outlined text-outline dark:text-gray-400">more_vert</span>
            </div>
        </div>
        <div className="space-y-2">
            <div className="flex items-center gap-2 text-outline dark:text-gray-400 font-label-sm">
                <span className="material-symbols-outlined text-[16px]">{badge.icon}</span>{meta}
            </div>
            <div className="flex items-center gap-2 text-outline dark:text-gray-400 font-label-sm">
                <span className="material-symbols-outlined text-[16px]">history</span>{timing}
            </div>
        </div>
        <div className="pt-2 flex flex-wrap items-start justify-between gap-2">
            <span className="max-w-full px-3 py-1 bg-primary/5 text-primary font-label-sm text-label-sm rounded">
                {card.location || (ar ? 'عن بُعد' : 'Remote')}
            </span>
            <span className="min-w-0 text-right text-tertiary font-bold break-words">{card.prize}</span>
        </div>
    </div>
    )
})}
{!eventsLoading && competitions.length === 0 && (
    <div className="md:col-span-4 py-8 text-center text-on-surface-variant font-body-md">{ar ? 'لا توجد مسابقات منشورة حالياً.' : 'No published competitions yet.'}</div>
)}
</div>
</section>

{/* ── Events Section ────────────────────────────────────────── */}
<section className="space-y-8 home-section">
<div className="flex flex-col md:flex-row items-center justify-between border-b border-outline-variant/30 dark:border-white/10">
    <div className="flex gap-8 overflow-x-auto no-scrollbar min-w-0 w-full md:w-auto" role="group">
        {[
            { key: 'all',         label: ar ? 'الكل'       : 'All' },
            { key: 'competition', label: ar ? 'مسابقات'    : 'Competition' },
            { key: 'event',       label: ar ? 'فعاليات'    : 'Event' },
            { key: 'workshop',    label: ar ? 'ورش عمل'   : 'Workshop' },
            { key: 'course',      label: ar ? 'دورات'      : 'Course' },
        ].map(({ key, label }) => (
            <button key={key} type="button" className={eventFilterButtonClass(key)} onClick={() => setEventFilter(key)} aria-pressed={eventFilter === key}>
                {label}
            </button>
        ))}
    </div>
</div>
<div key={eventFilter} className="grid grid-cols-1 md:grid-cols-12 gap-gutter fade-in">
{(eventFilter === 'all' || eventFilter === 'event') && featuredEvent && (
    <div className="md:col-span-8 bg-surface-container-lowest dark:bg-slate-900/60 border border-outline-variant/30 dark:border-white/10 rounded-xl overflow-hidden shadow-sm flex flex-col md:flex-row md:min-h-[22rem] ev-card spotlight cursor-pointer row-animated transition-all duration-300 hover:-translate-y-1 hover:shadow-lg" style={{ '--stagger-idx': 0 }} onClick={() => openOpportunity(featuredEvent)}>
        <div className="md:w-1/2 overflow-hidden">
            <CardMedia card={featuredEvent} className="w-full h-full object-cover" />
        </div>
        <div className="md:w-1/2 p-8 flex flex-col justify-between gap-4">
            <div className="ev-fade-up ev-stagger-1 space-y-2">
                <div className="flex items-center gap-2">
                    <span className="px-2 py-1 bg-primary/10 text-primary font-label-sm text-label-sm rounded">{ar ? 'مميز' : 'FEATURED'}</span>
                    {featuredEvent.displayStatus === 'live' && (
                        <span className="text-error font-label-sm text-label-sm">{ar ? 'مباشر الآن' : 'LIVE NOW'}</span>
                    )}
                </div>
                <h3 className="font-title-md text-title-md text-on-background dark:text-white leading-tight">
                    {featuredEvent.title}
                </h3>
                <p className="font-body-sm text-body-sm text-on-surface-variant dark:text-gray-300 line-clamp-2">
                    {featuredEvent.description}
                </p>
            </div>
            <div className="flex items-center justify-between pt-4">
                <div className="flex items-center -space-x-2">
                    <div className="w-8 h-8 rounded-full border-2 border-white dark:border-slate-900 bg-surface-container-high flex items-center justify-center font-mono text-label-sm text-on-background dark:text-white">{featuredEvent.applicantsCount ?? 0}</div>
                    <div className="w-8 h-8 rounded-full border-2 border-white dark:border-slate-900 overflow-hidden bg-primary-fixed"></div>
                    <div className="w-8 h-8 rounded-full border-2 border-white dark:border-slate-900 overflow-hidden bg-secondary-fixed"></div>
                </div>
                <button type="button" className="px-6 py-2 rounded-lg font-label-md transition-opacity hover:opacity-90 cursor-pointer" style={{ backgroundColor: 'var(--accent)', color: '#fff' }}>
                    {ar ? 'سجّل الآن' : 'Register'}
                </button>
            </div>
        </div>
    </div>
)}
<div className={`space-y-gutter ${(eventFilter === 'all' || eventFilter === 'event') && featuredEvent ? 'md:col-span-4' : 'md:col-span-12'}`}>
    {sideItems.map((card, i) => (
        <div key={card.slug} className="bg-surface-container-lowest dark:bg-slate-900/60 border border-outline-variant/30 dark:border-white/10 rounded-xl p-6 flex gap-4 items-center cursor-pointer hover:border-primary/50 transition-colors" onClick={() => openOpportunity(card)}>
            <div className={`w-16 h-16 rounded-xl ${['bg-primary-container/20 text-primary', 'bg-secondary-container/20 dark:bg-white/10 text-secondary dark:text-white', 'bg-tertiary-container/20 dark:bg-white/10 text-tertiary dark:text-gray-200'][i % 3]} flex flex-col items-center justify-center flex-shrink-0`}>
                <span className="font-bold text-headline-lg-mobile">{formatDate(card.startIso, false, { day: '2-digit' })}</span>
                <span className="font-label-sm text-label-sm uppercase">{formatDate(card.startIso, false, { month: 'short' })}</span>
            </div>
            <div>
                <span className="font-label-sm text-label-sm uppercase text-primary">{card.type}</span>
                <h4 className="font-title-md text-title-md text-on-background dark:text-white line-clamp-1">{card.title}</h4>
                <p className="text-on-surface-variant dark:text-gray-300 text-body-sm">{card.sub}</p>
            </div>
        </div>
    ))}
    {!eventsLoading && sideItems.length === 0 && !(featuredEvent && (eventFilter === 'all' || eventFilter === 'event')) && (
        <p className="text-center text-on-surface-variant font-body-md py-8">{ar ? 'لا توجد عناصر في هذا التصنيف.' : 'Nothing in this category yet.'}</p>
    )}
</div>
</div>
</section>

            </main>
            <AppFooter />

{/* ── Rafeeq AI Assistant ───────────────────────────────────── */}
<div className="fixed bottom-8 right-8 z-[60] flex flex-col items-end pointer-events-none">
    <div
        className={`mb-4 w-72 bg-white dark:bg-slate-900/95 backdrop-blur-md rounded-xl shadow-2xl border border-outline-variant/50 dark:border-white/15 overflow-hidden pointer-events-auto transition-all duration-500 ${isRafeeqOpen ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10 pointer-events-none'}`}
        dir={ar ? 'rtl' : 'ltr'}
    >
        <div className="p-4 flex items-center justify-between" style={{ background: 'linear-gradient(135deg, var(--accent) 0%, #0E1116 100%)' }}>
            <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-white">smart_toy</span>
                <span className="text-white font-bold font-label-md">{ar ? 'رفيق AI' : 'My News AI'}</span>
            </div>
            <button className="text-white/80 hover:text-white" onClick={toggleRafeeq} aria-label="Close">
                <span className="material-symbols-outlined">close</span>
            </button>
        </div>
        <div className="p-4 space-y-4">
            <div className="flex items-start justify-between gap-2">
                <p className="text-body-sm text-on-surface dark:text-white/90">
                    {ar
                        ? 'ما هي أحدث توصيات الذكاء الاصطناعي والفرص المنشورة مؤخراً لك؟'
                        : 'What are the latest AI recommendations & recently posted opportunities for you?'}
                </p>
                <div className="voice-wave-container ml-2 flex-shrink-0">
                    <span className="voice-bar"></span>
                    <span className="voice-bar"></span>
                    <span className="voice-bar"></span>
                    <span className="voice-bar"></span>
                    <span className="voice-bar"></span>
                </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
                {[
                    { icon: 'terminal',          color: 'text-primary',   label: ar ? 'الأوامر'        : 'Command' },
                    { icon: 'format_align_left', color: 'text-secondary', label: ar ? 'تنسيق'          : 'Format' },
                    { icon: 'update',            color: 'text-tertiary',  label: ar ? 'تحديث'          : 'Update' },
                    { icon: 'description',       color: 'text-primary',   label: ar ? 'السيرة الذاتية' : 'Resume' },
                ].map(({ icon, color, label }) => (
                    <button key={label} className="p-2.5 text-left bg-surface dark:bg-slate-800 hover:bg-surface-container dark:hover:bg-slate-700/80 rounded-lg border border-outline-variant/30 dark:border-white/10 transition-colors">
                        <span className={`material-symbols-outlined ${color} text-[18px] block mb-1`}>{icon}</span>
                        <span className="font-label-sm text-label-sm text-on-surface-variant dark:text-gray-300">{label}</span>
                    </button>
                ))}
            </div>
            <div className="flex items-center gap-2">
                <Link className="flex-1 text-center py-2 bg-primary/5 hover:bg-primary/10 dark:hover:bg-primary/20 text-primary rounded-lg font-label-md text-label-md transition-colors" to="/app/profile">
                    {ar ? 'عرض الملف الشخصي' : 'View AI Profile'}
                </Link>
                <Link className="px-4 py-2 rounded-lg font-label-sm font-bold transition-opacity hover:opacity-90 uppercase tracking-wide" style={{ backgroundColor: 'var(--accent)', color: '#fff' }} to="/app/rafeeq">
                    {ar ? 'رفيق' : 'RAFEEQ'}
                </Link>
            </div>
        </div>
    </div>
    <button
        className="pointer-events-auto h-16 w-16 rounded-full shadow-xl flex items-center justify-center text-white hover:scale-110 active:scale-95 transition-all"
        style={{ background: 'linear-gradient(135deg, var(--accent) 0%, #0E1116 100%)' }}
        onClick={toggleRafeeq}
        aria-label={ar ? 'ابدأ البحث الصوتي' : 'Start voice input'}
    >
        <span className="material-symbols-outlined text-[32px]">mic</span>
    </button>
</div>

{/* ── Mobile Bottom Nav ─────────────────────────────────────── */}
<nav className="fixed bottom-0 w-full rounded-t-xl z-50 md:hidden flex justify-around items-center px-4 py-2 pb-safe bg-surface dark:bg-slate-900 border-t border-outline-variant/30 dark:border-white/10 shadow-[0_-4px_12px_rgba(59,130,246,0.08)]">
    <Link className="flex flex-col items-center justify-center text-secondary bg-secondary-container/20 rounded-xl px-3 py-1 transition-transform active:scale-90" to="/app">
        <span className="material-symbols-outlined">home</span>
        <span className="font-label-sm text-label-sm">{ar ? 'الرئيسية' : 'Home'}</span>
    </Link>
    <Link className="flex flex-col items-center justify-center text-on-surface-variant dark:text-gray-400 transition-transform active:scale-90" to="/app/explore">
        <span className="material-symbols-outlined">emoji_events</span>
        <span className="font-label-sm text-label-sm">{ar ? 'استكشف' : 'Explore'}</span>
    </Link>
    <Link className="flex flex-col items-center justify-center text-on-surface-variant dark:text-gray-400 transition-transform active:scale-90" to="/app/posts">
        <span className="material-symbols-outlined">campaign</span>
        <span className="font-label-sm text-label-sm">{ar ? 'المنشورات' : 'Posts'}</span>
    </Link>
    <Link className="flex flex-col items-center justify-center text-on-surface-variant dark:text-gray-400 transition-transform active:scale-90" to="/app/rafeeq">
        <span className="material-symbols-outlined">smart_toy</span>
        <span className="font-label-sm text-label-sm">{ar ? 'رفيق' : 'Rafeeq'}</span>
    </Link>
    <Link className="flex flex-col items-center justify-center text-on-surface-variant dark:text-gray-400 transition-transform active:scale-90" to="/app/profile">
        <span className="material-symbols-outlined">person</span>
        <span className="font-label-sm text-label-sm">{ar ? 'الملف' : 'Profile'}</span>
    </Link>
</nav>
        </>
    )
}
