import AppFooter from '../../components/app/AppFooter'
import AppPageHead from '../../components/app/AppPageHead'
import EventRafeeqModal from '../../components/app/EventRafeeqModal'
import { useState, useEffect } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useLanguage } from '../../hooks/useLanguage'
import { useSavedSlugs } from './savedItems.js'
import { eventService } from '../../services/user/eventService.js'
import {
    eventToCard, closedReasonOf, rememberSelected, readSelected, opportunityUrl, organizationUrl,
    formatDateRange, apiErrorMessage, typeMeta, fetchAllPages, daysUntil,
} from './studentApi.js'

// Fallback detail content by category — about/requirements text is a function of
// (cat, title); everything else is a static template keyed by category.
const FALLBACK_DETAILS_BY_CATEGORY = {
    course: {
        about: {
            ar: (title) => `برنامج تعليمي متكامل في "${title}" صُمم لتمكينك من إتقان المفاهيم الأساسية والتطبيقات العملية عبر وحدات تعليمية تفاعلية واختبارات قياس مستوى.`,
            en: (title) => `A structured training course in "${title}" designed to equip you with fundamental concepts and practical skills through interactive modules and exercises.`,
        },
        requirements: [
            { en: 'Curiosity and commitment to complete the modules', ar: 'الرغبة والشغف بإكمال الوحدات التعليمية' },
            { en: 'Laptop or tablet with internet access', ar: 'جهاز حاسوب أو لوحي مع اتصال إنترنت مستقر' },
            { en: 'Completion of self-paced assignments', ar: 'تسليم التطبيقات والتمارين الذاتية المقررة' },
        ],
        skills: [
            { label: { en: 'Self Learning', ar: 'تعلّم ذاتي' }, matched: true },
            { label: { en: 'Practical Labs', ar: 'مختبرات عملية' }, matched: true },
            { label: { en: 'Domain Foundations', ar: 'أساسيات المجال' }, matched: true },
        ],
        dates: { ar: 'دراسة ذاتية (متاحة فوراً)', en: 'Self-Paced (Instant Access)' },
        location: { ar: 'المنصة التعليمية أونلاين', en: 'Online Learning Platform' },
        reward: { ar: 'شهادة إتمام معتمدة قابلة للمشاركة', en: 'Verified Completion Certificate' },
    },
    workshop: {
        about: {
            ar: (title) => `ورشة عمل تفاعلية وتطبيقية تركز على التطبيق المباشر وبناء نماذج حقيقية في "${title}" بمساعدة وتوجيه مدربين متخصصين.`,
            en: (title) => `A hands-on practical workshop focusing on live experimentation and real-world implementation in "${title}" with expert guidance.`,
        },
        requirements: [
            { en: 'Familiarity with foundational principles', ar: 'معرفة أولية بالمبادئ العامة للمجال' },
            { en: 'Pre-installed required development tools', ar: 'تجهيز بيئة وأدوات العمل الموصى بها قبل بدء الجلسة' },
            { en: 'Active participation during live labs', ar: 'المشاركة الفعالة والتطبيق المباشر أثناء الورشة' },
        ],
        skills: [
            { label: { en: 'Hands-on Labs', ar: 'تطبيق عملي مباشر' }, matched: true },
            { label: { en: 'Interactive Building', ar: 'بناء تفاعلي' }, matched: true },
            { label: { en: 'Problem Solving', ar: 'حل المشكلات' }, matched: true },
        ],
        dates: { ar: 'ورشة مكثفة (نهاية الأسبوع)', en: 'Intensive Weekend Workshop' },
        location: { ar: 'قاعة افتراضية تفاعلية', en: 'Interactive Virtual Room' },
        reward: { ar: 'شهادة حضور ومشاريع تطبيقية', en: 'Attendance Certificate & Project Code' },
    },
    event: {
        about: {
            ar: (title) => `لقاء وفعالية مميزة تجمع المهتمين والخبراء لمناقشة أحدث المستجدات والفرص في "${title}" مع فقرات حوارية وفرص تواصل مهني.`,
            en: (title) => `An engaging event connecting community members and experts to discuss key insights and upcoming trends in "${title}".`,
        },
        requirements: [
            { en: 'Confirmed online registration ticket', ar: 'تأكيد التسجيل الإلكتروني المسبق' },
            { en: 'Timely attendance to scheduled sessions', ar: 'الحضور في الوقت المحدد لبدء الجلسات' },
            { en: 'Active engagement in Q&A segments', ar: 'التفاعل الإيجابي في فقرات الأسئلة والنقاش' },
        ],
        skills: [
            { label: { en: 'Networking', ar: 'بناء العلاقات المهنية' }, matched: true },
            { label: { en: 'Industry Insights', ar: 'رؤى من الصناعة' }, matched: true },
            { label: { en: 'Community Exchange', ar: 'تبادل الخبرات المجتمعية' }, matched: true },
        ],
        dates: { ar: 'جلسة مسائية (مباشرة)', en: 'Evening Live Session' },
        location: { ar: 'بث حي عالي الدقة وتجمع افتراضي', en: 'HD Livestream & Virtual Lounge' },
        reward: { ar: 'تذكرة حضور مجانية بالكامل', en: 'Free Digital Pass' },
    },
    competition: {
        about: {
            ar: (title) => `تحدٍّ تنافسي ملهم في "${title}" يهدف إلى تحفيز الابتكار وتطوير حلول برمجية وتقنية ذات أثر حقيقي للمراكز الفائزة.`,
            en: (title) => `An exciting competitive challenge in "${title}" driving tech innovation and prototype creation for awards and recognition.`,
        },
        requirements: [
            { en: 'Relevant technical and analytical problem solving skills', ar: 'مهارات تقنية وتحليلية مناسبة لحل التحدي' },
            { en: 'Deliver a working prototype before deadline', ar: 'تسليم نموذج أولي عامل قبل انتهاء الموعد المحدد' },
            { en: 'Adherence to code of conduct and rules', ar: 'الالتزام بقواعد المنافسة وميثاق الأخلاقيات' },
        ],
        skills: [
            { label: { en: 'Software Development', ar: 'تطوير البرمجيات' }, matched: true },
            { label: { en: 'Innovation', ar: 'الابتكار' }, matched: true },
            { label: { en: 'Rapid Prototyping', ar: 'النماذج الأولية السريعة' }, matched: true },
        ],
        dates: { ar: 'تحدي لمدة 48 ساعة', en: '48-Hour Sprint Challenge' },
        location: { ar: 'عن بُعد (Remote)', en: 'Remote' },
        reward: { ar: 'جوائز نقدية وشهادات تقديرية', en: 'Cash Prizes & Certificates' },
    },
}

const getCategoryFallbackDetails = (cat, title) => {
    const template = FALLBACK_DETAILS_BY_CATEGORY[cat] || FALLBACK_DETAILS_BY_CATEGORY.competition
    return {
        ...template,
        about: { ar: template.about.ar(title), en: template.about.en(title) },
    }
}

// Category-dependent copy/icons repeated across the page's badges, headings and CTA button.
// Competition (the default) has no entry here because its participation label/icon
// depend on comp.participationType, not just comp.cat — handled where it's read.
const CATEGORY_LABELS = {
    course: {
        participationIcon: 'person',
        participationLabel: { ar: 'تعلّم فردي ذاتي', en: 'Self-Paced' },
        rewardIcon: 'workspace_premium',
        aboutTitle: { ar: 'عن هذه الدورة التدريبية', en: 'About this course' },
        requirementsTitle: { ar: 'متطلبات ومحتوى الدورة', en: 'Course Requirements' },
        applyLabel: { ar: 'التسجيل في الدورة', en: 'Enroll in Course' },
    },
    workshop: {
        participationIcon: 'person',
        participationLabel: { ar: 'مقاعد فردية محدودة', en: 'Limited Seats' },
        rewardIcon: 'code',
        aboutTitle: { ar: 'عن ورشة العمل التفاعلية', en: 'About this workshop' },
        requirementsTitle: { ar: 'متطلبات الورشة والتجهيزات', en: 'Workshop Requirements' },
        applyLabel: { ar: 'حجز مقعد في الورشة', en: 'Book a Seat' },
    },
    event: {
        participationIcon: 'groups',
        participationLabel: { ar: 'حضور مفتوح', en: 'Open Attendance' },
        rewardIcon: 'confirmation_number',
        aboutTitle: { ar: 'عن هذه الفعالية واللقاء', en: 'About this event' },
        requirementsTitle: { ar: 'شروط وتفاصيل الحضور', en: 'Event Guidelines' },
        applyLabel: { ar: 'تأكيد الحضور مجاناً', en: 'Register for Event' },
    },
}
const DEFAULT_CATEGORY_LABELS = {
    rewardIcon: 'military_tech',
    aboutTitle: { ar: 'عن هذا التحدي والمسابقة', en: 'About this challenge' },
    requirementsTitle: { ar: 'متطلبات التقديم والتأهيل', en: 'Challenge Requirements' },
    applyLabel: { ar: 'تقدّم الآن', en: 'Apply Now' },
}

// Requirements arrive as free text; one requirement per line (or per sentence).
function splitRequirements(text) {
    const raw = String(text || '').trim()
    if (!raw) return []
    const lines = raw.split(/\r?\n|•/).map((l) => l.replace(/^[-*\d.)\s]+/, '').trim()).filter(Boolean)
    return lines.length > 1 ? lines : raw.split(/(?<=\.)\s+/).map((l) => l.trim()).filter(Boolean)
}

const ACTIVE_STATUSES = ['pending', 'confirmed']

export default function Opportunity() {
    const navigate = useNavigate()
    const { language } = useLanguage()
    const ar = language === 'ar'
    const location = useLocation()
    const [searchParams] = useSearchParams()
    const compFromState = location.state?.competition
    const remembered = readSelected()
    // The event is addressed by its slug (?event=<slug> or ?slug=<slug>); state/session only give an instant first paint.
    const slug = searchParams.get('event') || searchParams.get('slug') || compFromState?.slug || remembered?.slug || null
    const initial = [compFromState, remembered].find((c) => c && c.slug === slug) || null

    const [event, setEvent] = useState(null)
    const [loadState, setLoadState] = useState(slug ? 'loading' : 'missing')
    const [loadError, setLoadError] = useState('')
    const [similar, setSimilar] = useState([])
    const [myRegistration, setMyRegistration] = useState(null)
    const [applying, setApplying] = useState(false)

    useEffect(() => {
        if (!slug) return undefined
        let alive = true
        setLoadState('loading')
        eventService.show(slug)
            .then((res) => {
                if (!alive) return
                setEvent(res.data)
                setLoadState('ready')
                // Similar opportunities: same type, other events.
                eventService.list({ type: res.data.type })
                    .then((list) => { if (alive) setSimilar((list.data || []).filter((e) => e.slug !== slug).slice(0, 2)) })
                    .catch(() => {})
            })
            .catch((err) => {
                if (!alive) return
                setLoadError(apiErrorMessage(err, ar))
                setLoadState(err?.status === 404 ? 'missing' : 'error')
            })
        // Is the student already registered for this event?
        fetchAllPages(eventService.myRegistrations)
            .then(({ items }) => {
                if (!alive) return
                setMyRegistration(items.find((r) => r.event?.slug === slug) || null)
            })
            .catch(() => {})
        return () => { alive = false }
    }, [slug])

    const comp = (event && eventToCard(event, ar)) || initial || {
        id: slug, slug, title: '', cat: 'event', participationType: 'both', match: 90, sub: '',
    }

    const fallbackInfo = getCategoryFallbackDetails(comp.cat, comp.title)
    const realRequirements = splitRequirements(comp.requirements).map((r) => ({ en: r, ar: r }))
    const dateText = formatDateRange(comp.startIso, comp.endIso, ar)
    const info = {
        ...fallbackInfo,
        about: comp.description ? { ar: comp.description, en: comp.description } : fallbackInfo.about,
        requirements: realRequirements.length > 0 ? realRequirements : fallbackInfo.requirements,
        dates: dateText ? { ar: dateText, en: dateText } : fallbackInfo.dates,
        location: comp.location ? { ar: comp.location, en: comp.location } : fallbackInfo.location,
        reward: comp.prize ? { ar: comp.prize, en: comp.prize } : fallbackInfo.reward,
    }
    const catLabels = CATEGORY_LABELS[comp.cat] || DEFAULT_CATEGORY_LABELS
    // Competition is the only category where participation icon/label vary by team vs solo.
    const participationIcon = catLabels.participationIcon
        || (comp.participationType === 'solo' ? 'person' : 'groups')
    const sizeRange = comp.minTeamSize && comp.maxTeamSize
        ? `${comp.minTeamSize}–${comp.maxTeamSize}`
        : (comp.maxTeamSize || comp.minTeamSize || '2–4')
    const participationLabel = catLabels.participationLabel || (
        comp.participationType === 'solo'
            ? { ar: 'فردي', en: 'Solo' }
            : comp.participationType === 'team'
            ? { ar: `فرق من ${sizeRange}`, en: `Teams of ${sizeRange}` }
            : { ar: `فردي أو فرق ${sizeRange}`, en: `Solo or Teams of ${sizeRange}` }
    )

    // حالة التسجيل من السيرفر (is_registration_open / is_full / display_status)
    const isRegistered = Boolean(myRegistration && ACTIVE_STATUSES.includes(myRegistration.status))
    // A rejection is final on the API (the student cannot register for this event again).
    const isRejected = myRegistration?.status === 'rejected'
    const rejectionReason = isRejected ? (myRegistration.rejection_reason || '').trim() : ''
    // Team registrations are left from the team dashboard (a leader must hand over first).
    const registeredTeamId = isRegistered ? myRegistration.team_id || null : null
    const registrationClosedReason = event ? closedReasonOf(comp) : null
    // DELETE /events/{slug}/register is refused once registration has closed
    // (and a finished / cancelled event has no registration window left).
    const withdrawClosed = comp?.registrationStatus === 'closed' || ['completed', 'cancelled', 'ended'].includes(comp?.displayStatus)
    // The organization cancelled the whole event (display_status falls back to status).
    const isEventCancelled = comp?.displayStatus === 'cancelled'
    const isRegistrationClosed = Boolean(registrationClosedReason) || loadState !== 'ready' || isRegistered || isRejected || isEventCancelled
    const isNotOpenYet = registrationClosedReason === 'not_open_yet'
    const capacityNum = Number(comp?.capacity) || 0
    const seatsLeft = comp?.seatsLeft ?? null
    const isFullyBooked = registrationClosedReason === 'full'
    // No registration deadline: registration closes when the event starts.
    const daysLeft = daysUntil(comp?.deadlineIso || comp?.startIso)

    useEffect(() => {
        if (event) rememberSelected(eventToCard(event, ar))
    }, [event, ar])

    const [savedSlugs, toggleSavedSlug] = useSavedSlugs()
    const saved = savedSlugs.has(comp.slug)
    const [toast, setToast] = useState(null)
    const [rafeeqOpen, setRafeeqOpen] = useState(false)

    const rafeeqEventScope = {
        slug: comp.slug,
        title: comp.title,
        type: event?.type || comp.cat,
        organization: event?.organization?.name || comp.org || '',
        location: info.location?.[ar ? 'ar' : 'en'] || comp.location || '',
        start_date: comp.startIso || '',
        end_date: comp.endIso || '',
        registration_deadline: comp.deadlineIso || '',
        participation_type: comp.participationType || '',
        team_size: (comp.minTeamSize || comp.maxTeamSize) ? sizeRange : (event?.competition?.team_size || ''),
        prize: info.reward?.[ar ? 'ar' : 'en'] || comp.prize || '',
        description: comp.description || info.about?.[ar ? 'ar' : 'en'] || '',
        requirements: comp.requirements || (info.requirements || []).map((r) => r[ar ? 'ar' : 'en']).join('\n'),
        capacity: comp.capacity || '',
        active_registrations_count: event?.active_registrations_count ?? 0,
    }

    const showToast = (msg, tone = 'success') => { setToast({ msg, tone }); setTimeout(() => setToast(null), 2800) }
    const toggleSave = () => {
        if (!comp.slug) return
        toggleSavedSlug(comp.slug)
            .then((nowSaved) => showToast(nowSaved
                ? (ar ? 'تم الحفظ لوقت لاحق' : 'Saved for later')
                : (ar ? 'تمت إزالته من المحفوظات' : 'Removed from saved')))
            .catch((err) => showToast(apiErrorMessage(err, ar), 'error'))
    }

    // Share: the device share sheet when there is one, otherwise copy the link;
    // then POST /events/{slug}/share so the organizer's engagement report counts it.
    const handleShare = async () => {
        if (!comp.slug) return
        const url = `${window.location.origin}/app/opportunity?event=${comp.slug}`
        try {
            if (navigator.share) {
                await navigator.share({ title: comp.title || 'EVENTIFY', url })
            } else {
                await navigator.clipboard.writeText(url)
                showToast(ar ? 'تم نسخ الرابط' : 'Link copied')
            }
        } catch (err) {
            if (err?.name === 'AbortError') return // user closed the share sheet
            showToast(ar ? 'تعذرت المشاركة' : 'Could not share', 'error')
            return
        }
        eventService.share(comp.slug).catch(() => { /* counting a share is best-effort */ })
    }

    // Individual registration: DELETE /events/{slug}/register, after an inline confirm.
    const [confirmingCancel, setConfirmingCancel] = useState(false)
    const [cancelling, setCancelling] = useState(false)
    const handleCancelRegistration = async () => {
        if (cancelling || !comp.slug) return
        setCancelling(true)
        try {
            const res = await eventService.cancelRegistration(comp.slug)
            setMyRegistration(res?.data || { ...myRegistration, status: 'cancelled' })
            setConfirmingCancel(false)
            showToast(ar ? 'تم انسحابك بنجاح' : 'You withdrew successfully')
        } catch (err) {
            showToast(apiErrorMessage(err, ar), 'error')
        } finally {
            setCancelling(false)
        }
    }

    const handleApply = async () => {
        if (isRegistrationClosed || applying) return
        rememberSelected(comp)
        if (!comp.cat || comp.cat === 'competition') {
            navigate('/app/participation-type', { state: { competition: comp } })
            return
        }
        // بالنسبة للدورات وورش العمل والفعاليات، التسجيل فردي ومباشر
        setApplying(true)
        try {
            const res = await eventService.register(comp.slug)
            navigate('/app/registration-success', { state: { competition: comp, registration: res.data } })
        } catch (err) {
            showToast(apiErrorMessage(err, ar), 'error')
        } finally {
            setApplying(false)
        }
    }

    if (loadState === 'missing' || loadState === 'error') {
        return (
            <>
                <AppPageHead title="EVENTIFY" />
                <main className="pt-24 pb-12 px-container-margin-mobile md:px-container-margin-desktop max-w-[1280px] mx-auto" dir={ar ? 'rtl' : 'ltr'}>
                    <div className="py-16 flex flex-col items-center justify-center text-center space-y-3 bg-surface-container-low/40 rounded-2xl border border-dashed border-outline-variant">
                        <span className="material-symbols-outlined text-5xl text-outline">{loadState === 'missing' ? 'search_off' : 'cloud_off'}</span>
                        <h3 className="font-title-lg text-title-lg text-on-surface">
                            {loadState === 'missing' ? (ar ? 'الفرصة غير موجودة' : 'Opportunity not found') : (loadError || (ar ? 'تعذّر تحميل الفرصة' : 'Could not load this opportunity'))}
                        </h3>
                        <Link className="mt-2 px-5 py-2 rounded-full font-label-md text-sm text-white shadow-md" style={{ backgroundColor: 'var(--accent)' }} to="/app/explore">
                            {ar ? 'استكشاف' : 'Explore'}
                        </Link>
                    </div>
                </main>
                <AppFooter />
            </>
        )
    }

    return (
        <>
            <AppPageHead title={`${comp.title} | EVENTIFY`} />

            {/* Toast */}
            {toast && (
                <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[9999] flex items-center gap-2 px-5 py-3 rounded-full shadow-xl font-label-md text-white fade-in-up" style={{ backgroundColor: toast.tone === 'error' ? '#dc2626' : '#1e7a4f' }}>
                    <span className="material-symbols-outlined text-[18px]" style={{ fontVariationSettings: '"FILL" 1' }}>{toast.tone === 'error' ? 'cancel' : 'check_circle'}</span>
                    {toast.msg}
                </div>
            )}

            <main
                className="pt-24 pb-12 px-container-margin-mobile md:px-container-margin-desktop max-w-[1280px] mx-auto"
                dir={ar ? 'rtl' : 'ltr'}
            >
                {/* Breadcrumb */}
                <div className={`flex items-center gap-2 font-label-sm text-label-sm text-on-surface-variant mb-4`}>
                    <Link className="hover:text-primary transition-colors" to="/app/explore">
                        {ar ? 'استكشاف' : 'Explore'}
                    </Link>
                    <span>/</span>
                    <span className="text-on-surface">
                        {comp.title}
                    </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter">
                    {/* Main Column */}
                    <div className="ev-fade-up lg:col-span-2 space-y-6">

                        {/* Hero image + match badge */}
                        <div className="group rounded-xl overflow-hidden h-64 md:h-80 relative shadow-md">
                            {comp.img ? (
                                <img
                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                                    alt={comp.title}
                                    src={comp.img}
                                />
                            ) : (
                                <div className={`w-full h-full ${comp.bgClass || 'bg-gradient-to-br from-amber-500/20 to-orange-500/10'} flex items-center justify-center`}>
                                    <span className={`material-symbols-outlined ${comp.iconColor || 'text-amber-500'}`} style={{ fontSize: 72 }}>
                                        {comp.icon || 'terminal'}
                                    </span>
                                </div>
                            )}
                        </div>

                        {/* Title block */}
                        <div>
                            <div className="flex flex-wrap items-center gap-2 mb-1">
                                <span className="font-label-sm text-label-sm uppercase text-secondary">
                                    {comp.type || (ar ? 'فرصة تدريبية' : 'OPPORTUNITY')}
                                </span>

                                {/* Category & Participation Badges */}
                                {(!comp.cat || comp.cat === 'competition') ? (
                                    <span
                                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                                            comp.participationType === 'solo'
                                                ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30'
                                                : comp.participationType === 'team'
                                                ? 'bg-[color:var(--accent)]/10 text-[color:var(--accent)] border-[color:var(--accent)]/30'
                                                : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                                        }`}
                                    >
                                        <span className="material-symbols-outlined text-[14px]">
                                            {comp.participationType === 'solo' ? 'person' : comp.participationType === 'team' ? 'groups' : 'join_inner'}
                                        </span>
                                        {comp.participationType === 'solo'
                                            ? (ar ? 'مشاركة فردية فقط' : 'Solo Participation Only')
                                            : comp.participationType === 'team'
                                            ? (ar ? 'مشاركة جماعية (فرق فقط)' : 'Team Participation Only')
                                            : (ar ? 'متاح فردي أو جماعي' : 'Solo or Team Allowed')}
                                    </span>
                                ) : comp.cat === 'course' ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-500/30">
                                        <span className="material-symbols-outlined text-[14px]">school</span>
                                        {ar ? 'دورة تدريبية معتمدة' : 'Certified Course'}
                                    </span>
                                ) : comp.cat === 'workshop' ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/30">
                                        <span className="material-symbols-outlined text-[14px]">terminal</span>
                                        {ar ? 'ورشة عمل تفاعلية' : 'Hands-on Workshop'}
                                    </span>
                                ) : (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30">
                                        <span className="material-symbols-outlined text-[14px]">campaign</span>
                                        {ar ? 'فعالية مباشرة ومفتوحة' : 'Live Event'}
                                    </span>
                                )}
                            </div>

                            <h1 className="font-headline-xl text-headline-xl mt-1">
                                {comp.title}
                            </h1>
                            <p className="font-body-md text-body-md text-on-surface-variant mt-2">
                                {comp.org ? (
                                    <>
                                        {ar ? 'بواسطة ' : 'By '}
                                        {comp.orgSlug ? (
                                            <Link className="font-semibold text-on-surface hover:text-primary hover:underline" to={organizationUrl(comp.orgSlug)}>{comp.org}</Link>
                                        ) : comp.org}
                                    </>
                                ) : comp.sub}
                            </p>
                            <div className={`flex flex-wrap items-center gap-4 mt-4 text-on-surface-variant font-label-sm`}>
                                <span className="flex items-center gap-1">
                                    <span className="material-symbols-outlined text-[18px]">calendar_month</span>
                                    {ar ? info.dates.ar : info.dates.en}
                                </span>
                                <span className="flex items-center gap-1">
                                    <span className="material-symbols-outlined text-[18px]">location_on</span>
                                    {ar ? info.location.ar : info.location.en}
                                </span>
                                <span className="flex items-center gap-1">
                                    <span className="material-symbols-outlined text-[18px]">
                                        {participationIcon}
                                    </span>
                                    {ar ? participationLabel.ar : participationLabel.en}
                                </span>
                                <span className="flex items-center gap-1 text-tertiary font-bold">
                                    <span className="material-symbols-outlined text-[18px]">
                                        {catLabels.rewardIcon}
                                    </span>
                                    {ar ? info.reward.ar : info.reward.en}
                                </span>
                            </div>
                        </div>

                        {/* About */}
                        <div className="border-t border-outline-variant/30 pt-6 space-y-3">
                            <h2 className="font-headline-md text-headline-md">
                                {ar ? catLabels.aboutTitle.ar : catLabels.aboutTitle.en}
                            </h2>
                            <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
                                {ar ? info.about.ar : info.about.en}
                            </p>
                        </div>

                        {/* Requirements */}
                        <div className="space-y-3">
                            <h2 className="font-headline-md text-headline-md">
                                {ar ? catLabels.requirementsTitle.ar : catLabels.requirementsTitle.en}
                            </h2>
                            <ul className="space-y-2 font-body-md text-body-md text-on-surface-variant">
                                {info.requirements.map((req, i) => (
                                    <li key={req.en} className={`row-animated flex items-start gap-2 ${ar ? 'text-right' : ''} hover:translate-x-1 transition-transform duration-200`} style={{ '--stagger-idx': i }}>
                                        <span className="material-symbols-outlined text-tertiary text-[20px] shrink-0" style={{ fontVariationSettings: '"FILL" 1' }}>check_circle</span>
                                        {ar ? req.ar : req.en}
                                    </li>
                                ))}
                            </ul>
                        </div>

                        {/* Skills */}
                        <div className="space-y-3">
                            <h2 className="font-headline-md text-headline-md">
                                {ar ? 'المهارات والمجالات المستفادة' : 'Skills & Topics Covered'}
                            </h2>
                            <div className={`flex flex-wrap gap-2`}>
                                {info.skills.map((skill, i) => {
                                    const label = typeof skill.label === 'string' ? skill.label : (ar ? skill.label.ar : skill.label.en)
                                    return (
                                        <span
                                            key={typeof skill.label === 'string' ? skill.label : skill.label.en}
                                            className={`row-animated px-3 py-1 rounded-lg font-label-sm text-label-sm hover:scale-105 transition-transform duration-200 cursor-default ${skill.matched
                                                ? 'bg-primary/5 text-primary border border-primary/10'
                                                : 'bg-surface-container text-on-surface-variant'}`}
                                            style={{ '--stagger-idx': i }}
                                        >
                                            {label}
                                        </span>
                                    )
                                })}
                            </div>
                        </div>
                    </div>

                    {/* Sidebar */}
                    <div className="ev-fade-up ev-stagger-1 space-y-6">

                        {/* Apply card */}
                        <div className="ev-card spotlight bg-surface-container-lowest border border-outline-variant/30 rounded-xl p-6 shadow-sm space-y-4 sticky top-0">
                            
                            {/* Notice Banner when registration is closed with specific reason */}
                            {registrationClosedReason && (
                                <div className={`p-4 rounded-xl border text-xs leading-relaxed space-y-1.5 animate-fadeIn ${
                                    isNotOpenYet
                                        ? 'bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-200'
                                        : isFullyBooked
                                        ? 'bg-rose-500/10 border-rose-500/30 text-rose-900 dark:text-rose-200'
                                        : 'bg-slate-500/10 border-slate-500/30 text-slate-800 dark:text-slate-200'
                                }`}>
                                    <div className={`flex items-center gap-2 font-bold text-sm ${ar ? 'text-right' : ''}`}>
                                        <span className="material-symbols-outlined text-[20px]">
                                            {isNotOpenYet
                                                ? 'hourglass_top'
                                                : isFullyBooked
                                                ? 'group_off'
                                                : registrationClosedReason === 'event_started'
                                                ? 'play_circle'
                                                : registrationClosedReason === 'event_ended'
                                                ? 'history'
                                                : 'event_busy'}
                                        </span>
                                        <span>
                                            {isNotOpenYet
                                                ? (ar ? 'لم يبدأ التسجيل بعد' : 'Registration Not Open Yet')
                                                : isFullyBooked
                                                ? (ar ? 'اكتملت المقاعد (السعة ممتلئة)' : 'Capacity Reached (Fully Booked)')
                                                : registrationClosedReason === 'event_started'
                                                ? (ar ? 'الفعالية بدأت بالفعل' : 'Event in Progress')
                                                : registrationClosedReason === 'event_ended'
                                                ? (ar ? 'الفعالية منتهية' : 'Event Concluded')
                                                : (ar ? 'انتهى موعد التسجيل' : 'Registration Deadline Passed')}
                                        </span>
                                    </div>
                                    <p className={`opacity-90 ${ar ? 'text-right' : ''}`}>
                                        {isNotOpenYet
                                            ? (ar
                                                ? `يفتح باب التسجيل رسمياً بتاريخ ${comp.registrationStartDate}. يمكنك حفظ الفرصة لتصلك التنبيهات فور انطلاق التسجيل.`
                                                : `Registration officially opens on ${comp.registrationStartDate}. Save this opportunity to stay updated.`)
                                            : isFullyBooked
                                            ? (ar
                                                ? `نعتذر، تم الوصول للحد الأقصى من المقاعد المتاحة (${capacityNum > 0 ? `${capacityNum} مقعد` : 'السعة الاستيعابية كاملة'}). تم إيقاف استقبال طلبات جديدة.`
                                                : `All available seats have been filled (${capacityNum > 0 ? `${capacityNum} seats` : 'full capacity'}). New applications cannot be accepted.`)
                                            : registrationClosedReason === 'event_started'
                                            ? (ar
                                                ? 'انطلقت الفعالية بالفعل، وأُغلق باب التسجيل لضمان انتظام الجلسات والمشاركين المسجلين.'
                                                : 'This event has officially started. Registrations are closed.')
                                            : registrationClosedReason === 'event_ended'
                                            ? (ar
                                                ? 'هذه الفعالية انتهت رسمياً ولا تقبل طلبات جديدة.'
                                                : 'This event has concluded and is archived.')
                                            : (ar
                                                ? 'انتهت فترة استقبال طلبات التقديم لهذه الفرصة نظراً لانقضاء الموعد النهائي المحدد.'
                                                : 'The application period has ended as the registration deadline has passed.')}
                                    </p>
                                </div>
                            )}

                            <div className={`flex items-center justify-between`}>
                                <span className="font-label-sm text-label-sm text-on-surface-variant">
                                    {loadState !== 'ready' || isRegistered || isRejected
                                        ? (ar ? 'حالة التسجيل' : 'Registration status')
                                        : isNotOpenYet
                                        ? (ar ? 'موعد فتح التسجيل' : 'Registration starts')
                                        : isFullyBooked
                                        ? (ar ? 'حالة السعة الاستيعابية' : 'Capacity status')
                                        : isRegistrationClosed
                                        ? (ar ? 'حالة التسجيل' : 'Registration status')
                                        : seatsLeft !== null
                                        ? (ar ? 'المقاعد المتبقية' : 'Seats remaining')
                                        : (ar ? 'آخر موعد للتقديم' : 'Application deadline')}
                                </span>
                                <span className={`font-label-md text-label-md font-bold ${isRegistrationClosed ? 'text-on-surface-variant' : 'text-error'}`}>
                                    {loadState !== 'ready'
                                        ? '…'
                                        : isRegistered
                                        ? (myRegistration.status === 'confirmed' ? (ar ? 'مقبول' : 'Accepted') : (ar ? 'قيد المراجعة' : 'Pending Review'))
                                        : isRejected
                                        ? (ar ? 'مرفوض' : 'Rejected')
                                        : isNotOpenYet
                                        ? (ar ? `يبدأ ${comp.registrationStartDate}` : `Opens ${comp.registrationStartDate}`)
                                        : isFullyBooked
                                        ? (ar ? 'اكتملت المقاعد' : 'Fully booked')
                                        : registrationClosedReason === 'event_started'
                                        ? (ar ? 'الفعالية انطلقت' : 'In progress')
                                        : registrationClosedReason === 'event_ended'
                                        ? (ar ? 'فعالية منتهية' : 'Ended')
                                        : isRegistrationClosed
                                        ? (ar ? 'انتهى الموعد المحدد' : 'Deadline passed')
                                        : seatsLeft !== null
                                        ? seatsLeft
                                        : daysLeft !== null
                                        ? (ar ? `باقي ${daysLeft} أيام` : `${daysLeft} days left`)
                                        : '—'}
                                </span>
                            </div>
                            <button
                                type="button"
                                disabled={isRegistrationClosed}
                                className={`block w-full text-center py-3.5 rounded-full font-label-lg shadow-md transition-all font-bold text-white ${
                                    isRegistrationClosed ? 'opacity-55 cursor-not-allowed bg-slate-500' : 'cursor-pointer active:scale-95'
                                }`}
                                style={!isRegistrationClosed ? { backgroundColor: 'var(--accent)' } : {}}
                                onClick={handleApply}
                            >
                                {applying || loadState === 'loading'
                                    ? (ar ? 'جارٍ التحميل...' : 'Loading...')
                                    : isEventCancelled
                                    ? (ar ? 'أُلغيت هذه الفعالية' : 'This event was cancelled')
                                    : isRegistered
                                    ? (ar ? 'أنت مسجّل بالفعل' : 'Already registered')
                                    : isRejected
                                    ? (ar ? 'تم رفض طلبك' : 'Your application was rejected')
                                    : isNotOpenYet
                                    ? (ar ? `يبدأ التسجيل ${comp.registrationStartDate}` : `Opens ${comp.registrationStartDate}`)
                                    : isFullyBooked
                                    ? (ar ? 'اكتملت المقاعد (التسجيل مغلق)' : 'Fully Booked (Closed)')
                                    : registrationClosedReason === 'event_started'
                                    ? (ar ? 'الفعالية بدأت (التسجيل مغلق)' : 'Event In Progress (Closed)')
                                    : registrationClosedReason === 'event_ended'
                                    ? (ar ? 'الفعالية منتهية (التسجيل مغلق)' : 'Event Concluded (Closed)')
                                    : isRegistrationClosed
                                    ? (ar ? 'انتهى موعد التسجيل (مغلق)' : 'Registration Deadline Passed')
                                    : (ar ? catLabels.applyLabel.ar : catLabels.applyLabel.en)}
                            </button>
                            {isEventCancelled && (
                                <div className={`rounded-lg border border-error/30 bg-error/5 px-3 py-2.5 text-sm text-on-surface ${ar ? 'text-right' : ''}`} role="note">
                                    <span className="font-semibold text-error">{ar ? 'تم إلغاء الفعالية: ' : 'Event cancelled: '}</span>
                                    <span>{ar ? 'ألغتها الجهة المنظمة، ولم يعد التسجيل متاحاً.' : 'The organizer cancelled it, so registration is no longer available.'}</span>
                                </div>
                            )}
                            {/* Rejected: the reason the organization wrote (if any). */}
                            {isRejected && (
                                <div className={`rounded-lg border border-error/30 bg-error/5 px-3 py-2.5 text-sm text-on-surface ${ar ? 'text-right' : ''}`} role="note">
                                    <span className="font-semibold text-error">{ar ? 'سبب الرفض: ' : 'Reason: '}</span>
                                    <span dir="auto">{rejectionReason || (ar ? 'لم تذكر الجهة المنظمة سبباً.' : 'The organizer did not give a reason.')}</span>
                                </div>
                            )}
                            {/* Registered: leave the event (alone) or manage it from the team dashboard. */}
                            {isRegistered && registeredTeamId && (
                                <Link
                                    to={`/app/team-dashboard?team=${registeredTeamId}`}
                                    className="w-full py-2.5 font-label-md flex items-center justify-center gap-2 border border-outline-variant rounded-lg hover:bg-surface-container transition-colors"
                                >
                                    <span className="material-symbols-outlined text-[18px]">groups</span>
                                    {ar ? 'إدارة الفريق' : 'Manage team'}
                                </Link>
                            )}
                            {isRegistered && !registeredTeamId && withdrawClosed && (
                                <p className={`text-xs text-on-surface-variant ${ar ? 'text-right' : ''}`}>
                                    {ar ? 'أُغلق التسجيل، لذلك لم يعد بإمكانك الانسحاب.' : 'Registration has closed, so you can no longer withdraw.'}
                                </p>
                            )}
                            {isRegistered && !registeredTeamId && !withdrawClosed && !confirmingCancel && (
                                <button
                                    type="button"
                                    className="w-full py-2.5 font-label-md flex items-center justify-center gap-2 border border-outline-variant rounded-lg text-error hover:bg-error/5 transition-colors"
                                    onClick={() => setConfirmingCancel(true)}
                                >
                                    <span className="material-symbols-outlined text-[18px]">event_busy</span>
                                    {ar ? 'انسحاب' : 'Withdraw'}
                                </button>
                            )}
                            {isRegistered && !registeredTeamId && confirmingCancel && (
                                <div className="rounded-lg border border-error/30 bg-error/5 p-3 space-y-2.5">
                                    <p className={`text-sm text-on-surface ${ar ? 'text-right' : ''}`}>
                                        {ar ? 'هل تريد الانسحاب من هذه الفرصة؟' : 'Withdraw from this opportunity?'}
                                    </p>
                                    <div className={`flex gap-2`}>
                                        <button
                                            type="button"
                                            disabled={cancelling}
                                            className="flex-1 py-2 rounded-lg font-label-md text-white bg-error disabled:opacity-60"
                                            onClick={handleCancelRegistration}
                                        >
                                            {cancelling ? (ar ? 'جارٍ الانسحاب...' : 'Withdrawing...') : (ar ? 'نعم، انسحب' : 'Yes, withdraw')}
                                        </button>
                                        <button
                                            type="button"
                                            disabled={cancelling}
                                            className="flex-1 py-2 rounded-lg font-label-md border border-outline-variant hover:bg-surface-container"
                                            onClick={() => setConfirmingCancel(false)}
                                        >
                                            {ar ? 'تراجع' : 'Keep it'}
                                        </button>
                                    </div>
                                </div>
                            )}
                            <button
                                className={`w-full py-3 font-label-md flex items-center justify-center gap-2 border rounded-lg transition-colors ${saved
                                    ? 'border-[color:var(--accent)] bg-[color:var(--accent)]/5'
                                    : 'border-outline-variant hover:bg-surface-container'}`}
                                style={saved ? { color: 'var(--accent)' } : {}}
                                onClick={toggleSave}
                            >
                                <span
                                    className="material-symbols-outlined text-[18px]"
                                    style={{ fontVariationSettings: saved ? '"FILL" 1' : '"FILL" 0' }}
                                >
                                    {saved ? 'bookmark_added' : 'bookmark'}
                                </span>
                                {saved ? (ar ? 'محفوظ' : 'Saved') : (ar ? 'حفظ لوقت لاحق' : 'Save for later')}
                            </button>
                            <button
                                type="button"
                                className="w-full py-3 font-label-md flex items-center justify-center gap-2 border border-outline-variant rounded-lg transition-colors hover:bg-surface-container"
                                onClick={handleShare}
                            >
                                <span className="material-symbols-outlined text-[18px]">share</span>
                                {ar ? 'مشاركة الفرصة' : 'Share'}
                            </button>
                            <div className="border-t border-outline-variant/30 pt-4">
                                <button
                                    type="button"
                                    onClick={() => setRafeeqOpen(true)}
                                    disabled={loadState !== 'ready' && !comp.title}
                                    className="w-full flex items-center gap-3 p-2.5 -mx-1 rounded-xl hover:bg-[color:var(--accent)]/8 transition-colors text-start group disabled:opacity-50"
                                >
                                    <div
                                        className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-white shadow-sm group-hover:scale-105 transition-transform"
                                        style={{ background: 'linear-gradient(135deg, #FF7A3D 0%, #FF4D2E 58%, #E23B1C 100%)' }}
                                    >
                                        <span className="material-symbols-outlined text-[20px]" style={{ fontVariationSettings: '"FILL" 1' }}>smart_toy</span>
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="font-semibold text-sm group-hover:underline" style={{ color: 'var(--accent)' }}>
                                            {ar ? 'اسأل رفيق عن هذه الفعالية' : 'Ask Rafeeq about this event'}
                                        </p>
                                        <p className="text-[11px] text-on-surface-variant">
                                            {ar ? 'ملخّص فوري بالصوت أو النص + أسئلة مخصّصة' : 'Instant voice or text brief + scoped Q&A'}
                                        </p>
                                    </div>
                                    <span className="material-symbols-outlined text-[18px] text-on-surface-variant group-hover:text-[color:var(--accent)]">
                                        {ar ? 'chevron_left' : 'chevron_right'}
                                    </span>
                                </button>
                            </div>
                        </div>

                        {/* Category Specific Context Card */}
                        {comp.cat === 'course' ? (
                            <div className="ev-card bg-surface-container-lowest border border-outline-variant/30 rounded-xl p-6 shadow-sm space-y-3">
                                <div className={`flex items-center gap-2 text-purple-600 dark:text-purple-400 font-bold text-sm ${ar ? 'text-right' : ''}`}>
                                    <span className="material-symbols-outlined text-[20px]">workspace_premium</span>
                                    <span>{ar ? 'مزايا الدورة التدريبية' : 'Course Inclusions'}</span>
                                </div>
                                <ul className={`text-xs text-on-surface-variant space-y-2 ${ar ? 'text-right' : ''}`}>
                                    <li className={`flex items-center gap-2`}><span className="material-symbols-outlined text-purple-500 text-[16px]">check_circle</span>{ar ? 'شهادة إتمام معتمدة قابلة للمشاركة' : 'Verified completion certificate'}</li>
                                    <li className={`flex items-center gap-2`}><span className="material-symbols-outlined text-purple-500 text-[16px]">check_circle</span>{ar ? 'وصول دائم وشامل لمواد الدورة' : 'Lifetime access to materials'}</li>
                                    <li className={`flex items-center gap-2`}><span className="material-symbols-outlined text-purple-500 text-[16px]">check_circle</span>{ar ? 'تمارين ومختبرات عملية تطبيقية' : 'Hands-on practical labs'}</li>
                                </ul>
                            </div>
                        ) : comp.cat === 'workshop' ? (
                            <div className="ev-card bg-surface-container-lowest border border-outline-variant/30 rounded-xl p-6 shadow-sm space-y-3">
                                <div className={`flex items-center gap-2 text-blue-600 dark:text-blue-400 font-bold text-sm ${ar ? 'text-right' : ''}`}>
                                    <span className="material-symbols-outlined text-[20px]">terminal</span>
                                    <span>{ar ? 'مخرجات ورشة العمل' : 'Workshop Takeaways'}</span>
                                </div>
                                <ul className={`text-xs text-on-surface-variant space-y-2 ${ar ? 'text-right' : ''}`}>
                                    <li className={`flex items-center gap-2`}><span className="material-symbols-outlined text-blue-500 text-[16px]">check_circle</span>{ar ? 'جلسة تدريبية تفاعلية ومباشرة' : 'Live interactive session'}</li>
                                    <li className={`flex items-center gap-2`}><span className="material-symbols-outlined text-blue-500 text-[16px]">check_circle</span>{ar ? 'بناء نموذج عملي وتطبيقي' : 'Real-world project building'}</li>
                                    <li className={`flex items-center gap-2`}><span className="material-symbols-outlined text-blue-500 text-[16px]">check_circle</span>{ar ? 'شهادة حضور وتفاعل معتمدة' : 'Verified attendance certificate'}</li>
                                </ul>
                            </div>
                        ) : comp.cat === 'event' ? (
                            <div className="ev-card bg-surface-container-lowest border border-outline-variant/30 rounded-xl p-6 shadow-sm space-y-3">
                                <div className={`flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold text-sm ${ar ? 'text-right' : ''}`}>
                                    <span className="material-symbols-outlined text-[20px]">campaign</span>
                                    <span>{ar ? 'تفاصيل الحضور والمشاركة' : 'Event Details'}</span>
                                </div>
                                <ul className={`text-xs text-on-surface-variant space-y-2 ${ar ? 'text-right' : ''}`}>
                                    <li className={`flex items-center gap-2`}><span className="material-symbols-outlined text-emerald-500 text-[16px]">check_circle</span>{ar ? 'دخول مجاني بالكامل وبث حي عالي الدقة' : '100% Free pass & HD stream'}</li>
                                    <li className={`flex items-center gap-2`}><span className="material-symbols-outlined text-emerald-500 text-[16px]">check_circle</span>{ar ? 'جلسات حوارية مع قادة التكنولوجيا' : 'Keynotes from tech leaders'}</li>
                                    <li className={`flex items-center gap-2`}><span className="material-symbols-outlined text-emerald-500 text-[16px]">check_circle</span>{ar ? 'فرص بناء شبكة علاقات مهنية' : 'Networking opportunities'}</li>
                                </ul>
                            </div>
                        ) : comp.participationType !== 'solo' ? (
                            <div className="ev-card spotlight bg-surface-container-lowest border border-outline-variant/30 rounded-xl p-6 shadow-sm space-y-4">
                                <h3 className="font-title-md text-title-md">{ar ? 'الفرق المتاحة' : 'Available Teams'}</h3>
                                <p className="font-body-sm text-body-sm text-on-surface-variant">
                                    {ar ? 'فرق تبحث عن أعضاء لهذا التحدي.' : 'Teams are recruiting for this challenge.'}
                                </p>
                                <Link
                                    className="w-full block text-center border font-label-md text-label-md py-2.5 rounded-lg hover:bg-[color:var(--accent)]/5 transition-colors"
                                    style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
                                    to={`/app/teams?event=${encodeURIComponent(comp.slug || '')}`}
                                    state={{ competition: comp }}
                                >
                                    {ar ? 'تصفح الفرق' : 'Browse Teams'}
                                </Link>
                            </div>
                        ) : (
                            <div className="ev-card bg-surface-container-lowest border border-outline-variant/30 rounded-xl p-6 shadow-sm space-y-2">
                                <div className={`flex items-center gap-2 text-amber-600 font-bold text-sm ${ar ? 'text-right' : ''}`}>
                                    <span className="material-symbols-outlined text-[20px]">person</span>
                                    <span>{ar ? 'مشاركة فردية فقط' : 'Solo Participation Only'}</span>
                                </div>
                                <p className="font-body-sm text-body-sm text-on-surface-variant">
                                    {ar ? 'هذه المسابقة مخصصة للمتسابقين الأفراد فقط، دون الحاجة أو إمكانية لتشكيل فرق.' : 'This challenge is exclusively for solo competitors. No team formation required.'}
                                </p>
                            </div>
                        )}

                        {/* Similar */}
                        <div className="ev-card spotlight bg-surface-container-lowest border border-outline-variant/30 rounded-xl p-6 shadow-sm space-y-3">
                            <h3 className="font-title-md text-title-md">{ar ? 'فرص مشابهة' : 'Similar Opportunities'}</h3>
                            {similar.map((ev, i) => {
                                const meta = typeMeta(ev.type)
                                const card = eventToCard(ev, ar)
                                return (
                                    <Link key={ev.slug} className={`row-animated flex items-center gap-3 group p-2 rounded-lg hover:bg-surface-container-low transition-all duration-200`} to={opportunityUrl(ev.slug)} state={{ competition: card }} style={{ '--stagger-idx': i }}>
                                        <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform duration-200">
                                            <span className={`material-symbols-outlined ${meta.iconColor}`}>{meta.icon}</span>
                                        </div>
                                        <div className={ar ? 'text-right' : ''}>
                                            <p className="font-label-md text-label-md group-hover:text-primary transition-colors">{ev.title}</p>
                                            <p className="font-label-sm text-label-sm text-on-surface-variant">{card.type}{card.location ? ` · ${card.location}` : ''}</p>
                                        </div>
                                    </Link>
                                )
                            })}
                            {similar.length === 0 && (
                                <p className="font-body-sm text-body-sm text-on-surface-variant">{ar ? 'لا توجد فرص مشابهة حالياً.' : 'No similar opportunities right now.'}</p>
                            )}
                        </div>
                    </div>
                </div>
            </main>

            <EventRafeeqModal
                open={rafeeqOpen}
                onClose={() => setRafeeqOpen(false)}
                eventScope={rafeeqEventScope}
                ar={ar}
            />

            <AppFooter />
        </>
    )
}
