import AppLangToggle from '../../components/app/AppLangToggle'
import AppFooter from '../../components/app/AppFooter'
import AppPageHead from '../../components/app/AppPageHead'
import { Link, useLocation } from 'react-router-dom'
import SuccessConfetti from '../../components/shared/SuccessConfetti'
import LottieAnimation from '../../components/shared/LottieAnimation'
import successCheckAnim from '../../assets/animations/success-check.json'
import { useLanguage } from '../../hooks/useLanguage'
import { readSelected, opportunityUrl } from './studentApi.js'

export default function RegistrationSuccess() {
    const { language } = useLanguage()
    const ar = language === 'ar'
    const { state } = useLocation()

    // Retrieve opportunity object from state or sessionStorage
    const comp = state?.competition || state?.opportunity || readSelected() || {}

    const cat = comp?.cat || 'competition'
    const opportunityTitle = comp?.title || ''

    const type = state?.type ?? 'solo'
    const team = state?.team || (ar ? 'فريقك' : 'your team')
    const mode = state?.mode ?? 'ready'
    // Invitations sent right after the team was created: [{ label, ok, error? }].
    const invites = state?.invites ?? []
    const sentInvites = invites.filter((i) => i.ok)
    const failedInvites = invites.filter((i) => !i.ok)
    // The registration / team the API just created (pending until the organization reviews it).
    const registrationStatus = state?.registration?.status ?? null
    const teamId = state?.teamId ?? null

    // Copy, step badge, and icons per category & registration path
    const getOutcome = () => {
        if (cat === 'course') {
            return {
                icon: 'school',
                pending: false,
                stepBadge: ar ? 'الخطوة 2 من 2 · تأكيد التسجيل بالدورة' : 'Step 2 of 2 · Course Registration Confirmed',
                title: ar ? 'تم التسجيل في الدورة بنجاح!' : 'Course Registration Confirmed!',
                body: ar
                    ? <>سُجِّلت بنجاح في الدورة التدريبية <bdi className="font-bold text-on-surface">"{opportunityTitle}"</bdi>. ملفك مكتمل وبإمكانك الآن الوصول لمنهج الدورة وبدء التعلم فور انطلاقها.</>
                    : <>You're enrolled in <bdi className="font-bold text-on-surface">"{opportunityTitle}"</bdi>. You're all set to access the curriculum and start learning.</>,
                label: ar ? 'دورة تدريبية (تسجيل فردي معتمد)' : 'Training Course (Certified Individual)',
                emailNote: ar
                    ? 'ستصلك تحديثات تسجيلك في إشعارات المنصة، وتتابع حالته من صفحة «طلباتي».'
                    : 'Updates on your registration will reach you in your notifications, and you can follow it under "My applications".',
                detailsBtn: ar ? 'تفاصيل الدورة' : 'Course Details',
            }
        }

        if (cat === 'workshop') {
            return {
                icon: 'terminal',
                pending: false,
                stepBadge: ar ? 'الخطوة 2 من 2 · تأكيد حجز مقعد الورشة' : 'Step 2 of 2 · Workshop Seat Confirmed',
                title: ar ? 'تم حجز مقعدك في الورشة بنجاح!' : 'Workshop Seat Reserved!',
                body: ar
                    ? <>تم تأكيد حجز مقعدك في ورشة العمل التفاعلية <bdi className="font-bold text-on-surface">"{opportunityTitle}"</bdi>. جهّز أدواتك لحضور الجلسة التطبيقية المباشرة.</>
                    : <>Your seat is reserved for the workshop <bdi className="font-bold text-on-surface">"{opportunityTitle}"</bdi>. Get ready for the live hands-on session.</>,
                label: ar ? 'ورشة عمل تطبيقية (مقعد مؤكد)' : 'Interactive Workshop (Confirmed Seat)',
                emailNote: ar
                    ? 'ستصلك تحديثات تسجيلك في إشعارات المنصة، وتتابع حالته من صفحة «طلباتي».'
                    : 'Updates on your registration will reach you in your notifications, and you can follow it under "My applications".',
                detailsBtn: ar ? 'تفاصيل الورشة' : 'Workshop Details',
            }
        }

        if (cat === 'event') {
            return {
                icon: 'campaign',
                pending: false,
                stepBadge: ar ? 'الخطوة 2 من 2 · تأكيد الحضور بالفعالية' : 'Step 2 of 2 · Event Pass Confirmed',
                title: ar ? 'تم تأكيد حضورك في الفعالية!' : 'Attendance Confirmed!',
                body: ar
                    ? <>تم تأكيد تسجيلك وحجز تذكرة حضور <bdi className="font-bold text-on-surface">"{opportunityTitle}"</bdi> مجاناً. نتطلع لمشاركتك والتفاعل معك خلال الفعالية.</>
                    : <>Your free access pass for <bdi className="font-bold text-on-surface">"{opportunityTitle}"</bdi> has been confirmed. We look forward to seeing you!</>,
                label: ar ? 'تذكرة حضور فعالية / مؤتمر' : 'Event / Conference Pass',
                emailNote: ar
                    ? 'ستصلك تحديثات تسجيلك في إشعارات المنصة، وتتابع حالته من صفحة «طلباتي».'
                    : 'Updates on your registration will reach you in your notifications, and you can follow it under "My applications".',
                detailsBtn: ar ? 'تفاصيل الفعالية' : 'Event Details',
            }
        }

        // Default: competition
        const OUTCOMES = {
            solo: {
                icon: 'person',
                pending: false,
                stepBadge: ar ? 'الخطوة 3 من 3 · تأكيد التسجيل' : 'Step 3 of 3 · Confirmation',
                title: ar ? 'تم التسجيل بنجاح!' : 'Registration Successful!',
                body: ar
                    ? <>سُجِّلت كمشارك فردي في <bdi className="font-bold text-on-surface">"{opportunityTitle}"</bdi>. ملفك مكتمل وأنت جاهز لخوض التحدي.</>
                    : <>You're registered as a solo participant for <bdi className="font-bold text-on-surface">"{opportunityTitle}"</bdi>. You're all set to compete on your own.</>,
                label: ar ? 'مشاركة فردية' : 'Solo competitor',
                emailNote: ar
                    ? 'ستصلك تحديثات تسجيلك في إشعارات المنصة، وتتابع حالته من صفحة «طلباتي».'
                    : 'Updates on your registration will reach you in your notifications, and you can follow it under "My applications".',
                detailsBtn: ar ? 'تفاصيل المسابقة' : 'Competition Details',
            },
            create: {
                icon: mode === 'ready' ? 'groups' : 'add_circle',
                pending: false,
                stepBadge: ar ? 'الخطوة 3 من 3 · تأكيد التسجيل' : 'Step 3 of 3 · Confirmation',
                title: sentInvites.length > 0
                    ? (ar ? 'تم إنشاء الفريق وإرسال الدعوات!' : 'Team Created & Invitations Sent!')
                    : (ar ? 'تم إنشاء الفريق!' : 'Team Created!'),
                // The team holds only its leader until the invited students accept.
                body: ar
                    ? <>أنشأت فريق <bdi className="font-bold text-on-surface">"{team}"</bdi> وأنت قائده في <bdi className="font-bold text-on-surface">"{opportunityTitle}"</bdi>.
                        {sentInvites.length > 0 && <> انبعتت دعوة لـ <span className="font-bold text-primary">{sentInvites.length}</span> {sentInvites.length === 1 ? 'عضو' : 'أعضاء'}، وبينضموا للفريق لما يقبلوا الدعوة.</>}
                        {mode !== 'ready' && <> فريقك معروض في صفحة الفرق لاستقبال طلبات الانضمام.</>}</>
                    : <>You created <bdi className="font-bold text-on-surface">"{team}"</bdi> as team leader in <bdi className="font-bold text-on-surface">"{opportunityTitle}"</bdi>.
                        {sentInvites.length > 0 && <> An invitation was sent to <span className="font-bold text-primary">{sentInvites.length}</span> {sentInvites.length === 1 ? 'teammate' : 'teammates'}; they join once they accept.</>}
                        {mode !== 'ready' && <> Your team is listed on the Teams page to receive join requests.</>}</>,
                label: mode === 'ready' ? (ar ? 'قائد فريق (قيد التكوين)' : 'Team Leader (Forming)') : (ar ? 'قائد فريق (يبحث عن أعضاء)' : 'Team Leader (Recruiting)'),
                emailNote: ar
                    ? 'ستصلك تحديثات فريقك وطلبات الانضمام إليه في إشعارات المنصة.'
                    : 'Updates about your team and join requests will reach you in your notifications.',
                detailsBtn: ar ? 'تفاصيل المسابقة' : 'Competition Details',
            },
            join: {
                icon: 'groups',
                pending: true,
                stepBadge: ar ? 'الخطوة 3 من 3 · إرسال طلب الانضمام' : 'Step 3 of 3 · Request Sent',
                title: ar ? 'تم إرسال طلب الانضمام!' : 'Join Request Sent!',
                body: ar
                    ? <>أُرسل طلب انضمامك إلى <bdi className="font-bold text-on-surface">"{team}"</bdi>. يكتمل تسجيلك النهائي في <bdi className="font-bold text-on-surface">"{opportunityTitle}"</bdi> فور موافقة قائد الفريق.</>
                    : <>Your request to join <bdi className="font-bold text-on-surface">"{team}"</bdi> was dispatched. Your registration completes once the leader approves.</>,
                label: ar ? 'بانتظار موافقة القائد' : 'Pending leader approval',
                emailNote: ar
                    ? 'ستصلك نتيجة طلب الانضمام في إشعارات المنصة.'
                    : 'The result of your join request will reach you in your notifications.',
                detailsBtn: ar ? 'تفاصيل المسابقة' : 'Competition Details',
            },
        }

        return OUTCOMES[type] ?? OUTCOMES.solo
    }

    const baseOutcome = getOutcome()

    // An individual registration (course, workshop, event, solo competition) is only
    // "pending" until the organization decides — so the texts must not say it is
    // confirmed, or that a ticket / email was sent (the API sends neither at this point).
    const isIndividualPending = registrationStatus === 'pending' && (cat !== 'competition' || type === 'solo')
    const pendingCopy = isIndividualPending
        ? {
            stepBadge: ar
                ? `الخطوة ${cat === 'competition' ? '3 من 3' : '2 من 2'} · بانتظار مراجعة المنظمة`
                : `Step ${cat === 'competition' ? '3 of 3' : '2 of 2'} · Awaiting Review`,
            title: ar ? 'تم إرسال طلب تسجيلك!' : 'Registration Request Sent!',
            body: ar
                ? <>أُرسل طلب تسجيلك في <bdi className="font-bold text-on-surface">"{opportunityTitle}"</bdi> وهو الآن بانتظار مراجعة الجهة المنظمة. سنُعلمك بالقرار في الإشعارات.</>
                : <>Your request for <bdi className="font-bold text-on-surface">"{opportunityTitle}"</bdi> was sent and is waiting for the organizer's review. You'll be notified of the decision.</>,
            label: ar ? 'بانتظار مراجعة المنظمة' : 'Pending organizer review',
            emailNote: ar
                ? 'ستصلك النتيجة في إشعارات المنصة، وتتابع حالة طلبك من صفحة «طلباتي».'
                : 'The result will reach you in your notifications, and you can follow the status of your request under "My applications".',
        }
        : null

    // Every new registration waits for the organization, so follow the real status when we have it.
    const outcome = registrationStatus
        ? { ...baseOutcome, ...pendingCopy, pending: registrationStatus === 'pending' }
        : baseOutcome

    return (
        <>
            <SuccessConfetti />
            <AppPageHead title={ar ? 'تم التسجيل بنجاح | EVENTIFY' : 'Registration Successful | EVENTIFY'} />

            {/* Task-flow header */}
            <header className="glass-header sticky top-0 z-50 w-full h-16 border-b border-outline-variant/30 flex items-center gap-2 px-4 sm:px-6">
                <Link className="flex items-center gap-2" to="/app">
                    <span className="material-symbols-outlined text-3xl" style={{ color: 'var(--accent)', fontVariationSettings: '"FILL" 1' }}>hub</span>
                    <span className="font-headline-md text-headline-md font-black" style={{ color: 'var(--accent)' }}>EVENTIFY</span>
                </Link>
                <AppLangToggle className="ms-auto me-3" />
                <Link
                    className="me-3 font-label-md text-label-md whitespace-nowrap"
                    style={{ color: 'var(--accent)' }}
                    to="/app/my-applications"
                >
                    {ar ? 'طلباتي' : 'My Applications'}
                </Link>
                <Link
                    className="p-2 hover:bg-surface-container-low rounded-full transition-colors"
                    to="/app/my-applications"
                    aria-label={ar ? 'إغلاق' : 'Close'}
                >
                    <span className="material-symbols-outlined text-on-surface-variant">close</span>
                </Link>
            </header>

            <div className="min-h-[calc(100vh-64px)] flex flex-col relative overflow-hidden" dir={ar ? 'rtl' : 'ltr'}>
                {/* Visual Ambient Glows */}
                <div className="fixed top-12 left-1/2 -translate-x-1/2 w-[700px] h-[400px] bg-gradient-to-b from-emerald-500/10 via-[color:var(--accent)]/10 to-transparent blur-3xl pointer-events-none -z-10" />

                <main className="flex-grow flex items-center justify-center p-4 sm:p-8">
                    <div className="w-full max-w-xl mx-auto text-center space-y-8 my-auto fade-in-up">

                        {/* Step badge */}
                        <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-surface-container-high/80 backdrop-blur-md rounded-full border border-outline-variant/40 shadow-sm">
                            <span className={`w-2 h-2 rounded-full ${outcome.pending ? 'bg-amber-500 animate-ping' : 'bg-emerald-500'}`} />
                            <span className="font-bold text-xs uppercase tracking-wider text-on-surface-variant">
                                {outcome.stepBadge}
                            </span>
                        </div>

                        {/* Animated Hero Success Icon */}
                        <div className="relative w-24 mx-auto ev-success-badge">
                            <div className="absolute -inset-4 rounded-full bg-gradient-to-tr from-emerald-500/20 via-[color:var(--accent)]/20 to-emerald-500/10 blur-xl animate-pulse" />
                            <div
                                className={`w-24 h-24 rounded-3xl ${
                                    outcome.pending
                                        ? 'bg-amber-500/15 text-amber-500 border border-amber-500/30'
                                        : 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                                } flex items-center justify-center relative shadow-2xl shadow-emerald-500/20`}
                            >
                                {outcome.pending ? (
                                    <span
                                        className="material-symbols-outlined"
                                        style={{ fontSize: 48, fontVariationSettings: '"FILL" 1' }}
                                    >
                                        schedule
                                    </span>
                                ) : (
                                    <LottieAnimation animationData={successCheckAnim} className="w-20 h-20" />
                                )}
                            </div>
                        </div>

                        {/* Heading & Subtext */}
                        <div className="space-y-3">
                            <h1 className="text-3xl sm:text-4xl font-black text-on-surface tracking-tight">
                                {outcome.title}
                            </h1>
                            <p className="text-base text-on-surface-variant max-w-md mx-auto leading-relaxed">
                                {outcome.body}
                            </p>
                        </div>

                        {/* Detail card */}
                        <div
                            className={`bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-6 space-y-4 shadow-sm ${ar ? 'text-right' : 'text-left'}`}
                        >
                            <div className={`flex items-center gap-3`}>
                                <span className="material-symbols-outlined text-primary">{outcome.icon}</span>
                                <span className="font-label-md text-label-md text-on-surface">
                                    {ar ? 'نوع المشاركة: ' : 'Participation type: '}<span className="font-bold">{outcome.label}</span>
                                </span>
                            </div>

                            <div className={`flex items-center gap-3`}>
                                <span className="material-symbols-outlined text-primary">mail</span>
                                <span className="font-body-sm text-body-sm text-on-surface-variant">
                                    {outcome.emailNote}
                                </span>
                            </div>

                            {/* Invitations sent after the team was created */}
                            {type === 'create' && sentInvites.length > 0 && (
                                <div className="pt-3 border-t border-outline-variant/40 space-y-2">
                                    <span className="text-xs font-bold text-on-surface-variant block">
                                        {ar ? `انبعتت دعوة لـ (${sentInvites.length}) · بانتظار الموافقة:` : `Invitation sent to (${sentInvites.length}) · awaiting their answer:`}
                                    </span>
                                    <div className={`flex flex-wrap gap-2`}>
                                        {sentInvites.map((m) => (
                                            <span key={m.label} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300 text-xs font-medium">
                                                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">schedule_send</span>
                                                <bdi>{m.label}</bdi>
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}
                            {type === 'create' && failedInvites.length > 0 && (
                                <div className="pt-3 border-t border-outline-variant/40 space-y-2">
                                    <span className="text-xs font-bold text-error block">
                                        {ar ? `ما انبعتت الدعوة لـ (${failedInvites.length}):` : `Could not invite (${failedInvites.length}):`}
                                    </span>
                                    <ul className="space-y-1.5">
                                        {failedInvites.map((m) => (
                                            <li key={m.label} className="text-xs text-on-surface-variant">
                                                <bdi className="font-semibold text-on-surface">{m.label}</bdi>
                                                {m.error ? <> — {m.error}</> : null}
                                            </li>
                                        ))}
                                    </ul>
                                    <span className="text-[11px] text-on-surface-variant block">
                                        {ar ? 'بتقدر تدعوهم من جديد من لوحة الفريق.' : 'You can invite them again from the team dashboard.'}
                                    </span>
                                </div>
                            )}
                        </div>

                        {/* Navigation Actions */}
                        <div className={`flex flex-col sm:flex-row gap-3 justify-center pt-2`}>
                            <Link
                                className="w-full sm:w-auto py-3.5 px-8 rounded-full border border-outline-variant text-on-surface font-bold text-sm hover:bg-surface-container-high active:scale-95 transition-all text-center"
                                to={opportunityUrl(comp?.slug)}
                                state={{ competition: comp }}
                            >
                                {outcome.detailsBtn}
                            </Link>

                            {cat === 'competition' && type === 'create' && (mode === 'recruiting' || invites.length > 0) && (
                                <Link
                                    className="w-full sm:w-auto py-3.5 px-8 rounded-full border border-outline-variant text-on-surface font-bold text-sm hover:bg-surface-container-high active:scale-95 transition-all text-center flex items-center justify-center gap-1.5"
                                    to={teamId ? `/app/team-dashboard?team=${teamId}` : '/app/team-dashboard'}
                                >
                                    <span className="material-symbols-outlined text-[18px]">group_add</span>
                                    {mode === 'recruiting'
                                        ? (ar ? 'لوحة استقطاب الأعضاء' : 'Recruitment Dashboard')
                                        : (ar ? 'لوحة الفريق' : 'Team Dashboard')}
                                </Link>
                            )}

                            <Link
                                className="w-full sm:w-auto py-3.5 px-8 rounded-full font-bold text-sm shadow-xl shadow-[color:var(--accent)]/25 hover:shadow-2xl hover:shadow-[color:var(--accent)]/40 active:scale-95 transition-all text-center text-white"
                                style={{ backgroundColor: 'var(--accent)' }}
                                to="/app/my-applications"
                            >
                                {ar ? 'متابعة في طلباتي' : 'View in My Applications'}
                            </Link>
                        </div>
                    </div>
                </main>

                <AppFooter />
            </div>
        </>
    )
}
