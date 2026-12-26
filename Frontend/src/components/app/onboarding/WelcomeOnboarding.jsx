import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLanguage } from '../../../hooks/useLanguage'
import { useOnboarding } from '../../../context/OnboardingContext'
import { useAuth } from '../../../hooks/useAuth'
import { MAJORS, CITIES } from '../../../utils/studentOptions.js'
import RafeeqOnboardingAssistant from './RafeeqOnboardingAssistant'

function buildMissingQuestionsFromProfile(profile, ar) {
    const qs = []
    if (!String(profile?.headline || '').trim()) {
        qs.push({
            field: 'headline',
            label: ar ? 'المسمى المهني / التخصص' : 'Professional Headline',
            type: 'text',
            prompt: ar
                ? 'ما هو مسماك المهني أو تخصصك الجامعي الحالي؟ (مثال: هندسة برمجيات / طالب ذكاء اصطناعي)'
                : 'What is your current study track or professional headline?',
        })
    }
    if (!Array.isArray(profile?.skills) || profile.skills.length === 0) {
        qs.push({
            field: 'skills',
            label: ar ? 'المهارات' : 'Skills',
            type: 'tags',
            prompt: ar
                ? 'اذكر أهم مهاراتك والأدوات التي تتقنها (مثل Python, React, Figma).'
                : 'What technical or creative skills do you have (e.g., Python, React, Figma)?',
        })
    }
    if (!profile?.major) {
        qs.push({
            field: 'major',
            label: ar ? 'المجال / التخصص الرئيسي' : 'Primary Major',
            type: 'select',
            prompt: ar ? 'أي مجال من التخصصات التالية يعبّر عنك أكثر؟' : 'Which primary major category fits you best?',
            options: MAJORS.map((m) => ({ key: m.key, label: ar ? m.ar : m.en })),
        })
    }
    if (!profile?.city) {
        qs.push({
            field: 'city',
            label: ar ? 'المدينة' : 'City',
            type: 'select',
            prompt: ar ? 'في أي مدينة تقيم حالياً؟' : 'Which city are you based in?',
            options: CITIES.map((c) => ({ key: c.key, label: ar ? c.ar : c.en })),
        })
    }
    if (!String(profile?.about || '').trim()) {
        qs.push({
            field: 'about',
            label: ar ? 'نبذة تعريفية' : 'About / Bio',
            type: 'text',
            prompt: ar ? 'اكتب جملة أو جملتين عن نفسك وأهدافك في المنصة.' : 'Tell me 1–2 sentences about yourself and your goals.',
        })
    }
    if (!Array.isArray(profile?.interests) || profile.interests.length === 0) {
        qs.push({
            field: 'interests',
            label: ar ? 'الاهتمامات' : 'Interests',
            type: 'tags',
            prompt: ar ? 'ما المجالات التي تهمّك أكثر (مثل: الهاكاثونات، الذكاء الاصطناعي، الأمن السيبراني)؟' : 'What areas interest you most (e.g., Hackathons, AI, Cybersecurity)?',
        })
    }
    return qs
}

export default function WelcomeOnboarding() {
    const navigate = useNavigate()
    const { language } = useLanguage()
    const ar = language === 'ar'
    const { userProfile, setIsProfileComplete } = useOnboarding()
    const { refresh } = useAuth()
    const [rafeeqChatOpen, setRafeeqChatOpen] = useState(false)
    const [draftOverrides, setDraftOverrides] = useState({})

    const mergedDraft = useMemo(() => ({
        name: userProfile?.fullName || '',
        headline: userProfile?.headline || '',
        major: userProfile?.major || '',
        city: userProfile?.city || '',
        location: userProfile?.location || '',
        about: userProfile?.about || '',
        skills: userProfile?.skills || [],
        interests: userProfile?.interests || [],
        ...draftOverrides,
    }), [userProfile, draftOverrides])

    const initialQuestions = useMemo(
        () => buildMissingQuestionsFromProfile(mergedDraft, ar),
        [mergedDraft, ar],
    )
    const firstGreeting = useMemo(() => {
        if (initialQuestions.length === 0) {
            return ar
                ? 'أهلاً بك! 🎉 بيانات ملفك مكتملة — يمكنك دخول المنصة الآن!'
                : 'Welcome! 🎉 Your profile looks complete — ready to enter EVENTIFY!'
        }
        const names = initialQuestions.slice(0, 4).map((q) => q.label).join(ar ? '، ' : ', ')
        return ar
            ? `أهلاً بك يا ${mergedDraft.name || 'صديقي'} في إيفينتيفاي! ✨ بما أن هذه أول مرة تدخل حسابك، أستطيع تعبئة ملفك معك فوراً.\n\nلاحظت أن هذه المعلومات غير مكتملة بعد: **${names}**.\n💬 ${initialQuestions[0].prompt}`
            : `Welcome ${mergedDraft.name || 'friend'} to EVENTIFY! ✨ Since this is your first login, I can help fill your profile right here.\n\nMissing details: **${names}**.\n💬 ${initialQuestions[0].prompt}`
    }, [initialQuestions, mergedDraft.name, ar])

    const canUnlockNow = Boolean(String(mergedDraft.headline || '').trim() && (mergedDraft.skills || []).length > 0)

    const handleUploadClick = () => {
        navigate('/app/upload-cv')
    }

    const handleWizardClick = () => {
        navigate('/app/wizard-form')
    }

    const handleEnterPlatform = async () => {
        try {
            await refresh()
        } catch {
            // ignore
        }
        setIsProfileComplete(true)
        navigate('/app')
    }

    return (
        <div className="relative min-h-[82vh] flex flex-col justify-center max-w-5xl mx-auto px-4 py-6 overflow-hidden fade-in">
            {/* Ambient Background Glows */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-3xl h-96 bg-gradient-to-b from-[color:var(--accent)]/15 via-[#8B5CF6]/10 to-transparent blur-3xl pointer-events-none -z-10" />
            <div className="absolute top-1/3 -left-32 w-72 h-72 bg-[color:var(--accent)]/10 rounded-full blur-3xl pointer-events-none -z-10" />
            <div className="absolute top-1/3 -right-32 w-72 h-72 bg-[#3B82F6]/10 rounded-full blur-3xl pointer-events-none -z-10" />

            {/* Header Brand & Welcome Title */}
            <div className="text-center space-y-4 pt-2">
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#FFF0ED] dark:bg-[color:var(--accent)]/15 border border-[color:var(--accent)]/30 text-[#D83A1E] dark:text-[color:var(--accent)] text-xs font-bold tracking-widest uppercase shadow-[0_2px_12px_rgb(var(--accent-rgb)/0.1)] animate-pulse">
                    <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
                    <span>{ar ? 'محرك التوصيات بالذكاء الاصطناعي' : 'AI Opportunity Matching Engine'}</span>
                </div>

                <div className="space-y-2">
                    <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-slate-900 dark:text-white tracking-tight leading-tight">
                        {ar ? (
                            <>مرحباً بك في <span className="bg-gradient-to-r from-[color:var(--accent)] via-[color:var(--accent-mid)] to-[color:var(--accent)] dark:from-white dark:via-[color:var(--accent-light)] dark:to-[color:var(--accent)] bg-clip-text text-transparent">Eventify!</span></>
                        ) : (
                            <>Welcome to <span className="bg-gradient-to-r from-[color:var(--accent)] via-[color:var(--accent-mid)] to-[color:var(--accent)] dark:from-white dark:via-[color:var(--accent-light)] dark:to-[color:var(--accent)] bg-clip-text text-transparent">Eventify!</span></>
                        )}
                    </h1>

                    <p className="text-base sm:text-lg text-slate-800 dark:text-gray-200 max-w-2xl mx-auto font-semibold leading-relaxed">
                        {ar
                            ? 'اكتشف الفرصة المناسبة لك بدقة متناهية بالذكاء الاصطناعي'
                            : 'Discover the Right Opportunity with AI Precision'}
                    </p>

                    <p className="text-xs sm:text-sm text-slate-600 dark:text-gray-400 max-w-xl mx-auto leading-relaxed">
                        {ar
                            ? 'أنشئ ملفك الآن لفتح المسابقات، الدورات، ورش العمل، والفعاليات المطابقة لك خصيصاً باستخدام الذكاء الاصطناعي.'
                            : 'Setup your profile to unlock competitions, courses, workshops, and events matched specifically for you using AI.'}
                    </p>
                </div>

                {/* Micro Stats Bar */}
                <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-6 pt-2 text-xs text-slate-700 dark:text-gray-300">
                    <div className="flex items-center gap-1.5 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 px-3.5 py-1.5 rounded-full shadow-sm backdrop-blur-sm">
                        <span className="material-symbols-outlined text-purple-600 dark:text-purple-400 text-[16px]">timer</span>
                        <span className="font-medium">{ar ? 'إعداد فوري خلال أقل من دقيقة' : 'Under 1-min Setup'}</span>
                    </div>
                </div>
            </div>

            {/* Two Action Cards (Light & Dark Mode Cohesive Design) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 my-8 max-w-3xl mx-auto w-full">
                {/* Card 1: Upload Your Resume (Hero Primary) */}
                <div
                    onClick={handleUploadClick}
                    className="relative group cursor-pointer rounded-3xl bg-white dark:bg-gradient-to-b dark:from-slate-900/90 dark:via-slate-950/95 dark:to-black border-2 border-[color:var(--accent)]/40 hover:border-[color:var(--accent)] dark:border-[color:var(--accent)]/70 dark:hover:border-[color:var(--accent)] p-7 sm:p-8 flex flex-col justify-between shadow-[0_10px_35px_rgb(var(--accent-rgb)/0.08)] hover:shadow-[0_15px_45px_rgb(var(--accent-rgb)/0.22)] dark:shadow-[0_0_35px_rgb(var(--accent-rgb)/0.18)] dark:hover:shadow-[0_0_55px_rgb(var(--accent-rgb)/0.35)] transition-all duration-300 hover:-translate-y-1.5 overflow-hidden"
                >
                    {/* Top Glow bar */}
                    <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-transparent via-[color:var(--accent)] to-transparent opacity-80 group-hover:opacity-100 transition-opacity" />

                    {/* Fastest Badge */}
                    <div className="absolute top-4 end-4 text-[11px] bg-[#FFF0ED] dark:bg-gradient-to-r dark:from-[color:var(--accent)]/25 dark:to-[color:var(--accent-mid)]/25 border border-[color:var(--accent)]/30 dark:border-[color:var(--accent)]/40 text-[#D83A1E] dark:text-[color:var(--accent-light)] px-3 py-1 rounded-full font-bold flex items-center gap-1 shadow-sm">
                        <span className="material-symbols-outlined text-[14px]">bolt</span>
                        <span>{ar ? 'الأسرع (دقيقة واحدة)' : 'Fastest (1 Min)'}</span>
                    </div>

                    <div>
                        <div className="w-20 h-20 rounded-2xl bg-[#FFF0ED] dark:bg-gradient-to-br dark:from-[color:var(--accent)]/20 dark:to-[color:var(--accent)]/5 border border-[color:var(--accent)]/30 dark:border-[color:var(--accent)]/40 flex items-center justify-center text-[color:var(--accent)] mb-6 group-hover:scale-110 shadow-sm dark:shadow-[0_0_25px_rgb(var(--accent-rgb)/0.25)] transition-transform duration-300 ev-float">
                            <span className="material-symbols-outlined text-4xl">upload_file</span>
                        </div>

                        <div className="space-y-2 mb-6">
                            <h2 className="text-2xl font-black text-slate-900 dark:text-white group-hover:text-[color:var(--accent)] transition-colors">
                                {ar ? 'رفع السيرة الذاتية' : 'Upload Your Resume'}
                            </h2>
                            <p className="text-sm text-[#D83A1E] dark:text-[color:var(--accent-light)] font-bold">
                                {ar ? 'استخراج وتحليل ذكي بالذكاء الاصطناعي' : 'AI Resume Parsing'}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-gray-400 leading-relaxed pt-1 font-medium">
                                {ar
                                    ? 'يقوم الذكاء الاصطناعي بقراءة سيرتك الذاتية واستخراج مهاراتك وخبراتك تلقائياً لترشيح أفضل الفرص'
                                    : 'Instant AI parsing extracts your skills, tools, and background to match top competitions'}
                            </p>

                            {/* Features list */}
                            <div className="pt-3 space-y-2 text-[12px] text-slate-700 dark:text-gray-300 font-medium">
                                <div className="flex items-center gap-2">
                                    <span className="text-[color:var(--accent)] font-bold">✔</span>
                                    <span>{ar ? 'يدعم ملفات PDF و Word' : 'Supports PDF & DOCX formats'}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="text-[color:var(--accent)] font-bold">✔</span>
                                    <span>{ar ? 'استخراج تلقائي لتخصصك ومهاراتك' : 'Automatic skills & major extraction'}</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation()
                            handleUploadClick()
                        }}
                        className="w-full mt-4 py-3.5 px-6 rounded-xl bg-gradient-to-r from-[color:var(--accent)] to-[color:var(--accent-mid)] hover:from-[color:var(--accent-deep)] hover:to-[color:var(--accent)] text-white font-bold text-sm shadow-[0_4px_16px_rgb(var(--accent-rgb)/0.35)] transition-all active:scale-95 flex items-center justify-center gap-2 group-hover:shadow-[0_4px_22px_rgb(var(--accent-rgb)/0.5)] cursor-pointer"
                    >
                        <span className="material-symbols-outlined text-[18px]">upload</span>
                        <span>{ar ? 'رفع ملف PDF أو Word' : 'Upload PDF / Word'}</span>
                    </button>
                </div>

                {/* Card 2: Build Manually (No Resume) */}
                <div
                    onClick={handleWizardClick}
                    className="relative group cursor-pointer rounded-3xl bg-white dark:bg-gradient-to-b dark:from-slate-900/80 dark:via-slate-950/90 dark:to-black border-2 border-slate-200/90 hover:border-[color:var(--accent)]/60 dark:border-white/15 dark:hover:border-[color:var(--accent)]/60 p-7 sm:p-8 flex flex-col justify-between shadow-[0_10px_35px_rgba(0,0,0,0.05)] hover:shadow-[0_15px_45px_rgb(var(--accent-rgb)/0.18)] dark:shadow-xl dark:hover:shadow-[0_0_40px_rgb(var(--accent-rgb)/0.2)] transition-all duration-300 hover:-translate-y-1.5 overflow-hidden"
                >
                    {/* Top Glow bar */}
                    <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-transparent via-[color:var(--accent)]/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />

                    {/* Step Count Badge */}
                    <div className="absolute top-4 end-4 text-[11px] bg-slate-100 dark:bg-white/10 border border-slate-200 dark:border-white/15 text-slate-700 dark:text-gray-300 px-3 py-1 rounded-full font-bold flex items-center gap-1 shadow-sm">
                        <span className="material-symbols-outlined text-[14px]">format_list_numbered</span>
                        <span>{ar ? '4 خطوات سريعة' : '4 Quick Steps'}</span>
                    </div>

                    <div>
                        <div className="w-20 h-20 rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-500 dark:text-gray-400 group-hover:text-[color:var(--accent)] dark:group-hover:text-[color:var(--accent-light)] mb-6 group-hover:scale-110 group-hover:border-[color:var(--accent)]/40 shadow-sm transition-all duration-300">
                            <span className="material-symbols-outlined text-4xl">auto_fix_high</span>
                        </div>

                        <div className="space-y-2 mb-6">
                            <h2 className="text-2xl font-black text-slate-900 dark:text-white group-hover:text-[color:var(--accent)] dark:group-hover:text-[color:var(--accent-light)] transition-colors">
                                {ar ? 'إدخال البيانات يدوياً' : 'Build Manually'}
                            </h2>
                            <p className="text-sm text-slate-600 dark:text-gray-400 font-bold">
                                {ar ? 'بدون سيرة ذاتية (استبيان سريع)' : 'No Resume Required'}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-gray-400 leading-relaxed pt-1 font-medium">
                                {ar
                                    ? 'أجب عن بضعة أسئلة تفاعلية سريعة حول اهتماماتك ومستواك لبناء ملفك المخصص في دقائق'
                                    : 'Answer interactive questions about your interests, skills, and formats to build your profile'}
                            </p>

                            {/* Features list */}
                            <div className="pt-3 space-y-2 text-[12px] text-slate-700 dark:text-gray-300 font-medium">
                                <div className="flex items-center gap-2">
                                    <span className="text-slate-400 dark:text-gray-500 font-bold group-hover:text-[color:var(--accent)]">✔</span>
                                    <span>{ar ? 'مناسب لمن ليس لديه سيرة جاهزة' : 'Ideal if you don\'t have a resume ready'}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="text-slate-400 dark:text-gray-500 font-bold group-hover:text-[color:var(--accent)]">✔</span>
                                    <span>{ar ? 'اختيار تفضيلات المشاركة الفردية والجماعية' : 'Set solo/team hackathon preferences'}</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation()
                            handleWizardClick()
                        }}
                        className="w-full mt-4 py-3.5 px-6 rounded-xl bg-slate-900 hover:bg-[color:var(--accent)] text-white border border-slate-900 hover:border-[color:var(--accent)] dark:bg-white/10 dark:hover:bg-[color:var(--accent)]/20 dark:text-white dark:hover:text-[color:var(--accent)] dark:border-white/20 dark:hover:border-[color:var(--accent)]/50 font-bold text-sm transition-all active:scale-95 flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                    >
                        <span className="material-symbols-outlined text-[18px]">assignment_turned_in</span>
                        <span>{ar ? 'ابدأ بالأسئلة السريعة' : 'Start Quick Questions'}</span>
                    </button>
                </div>
            </div>

            {/* First-time login: Quick Rafeeq Conversational Setup */}
            <div className="max-w-3xl mx-auto w-full space-y-3">
                {!rafeeqChatOpen ? (
                    <button
                        type="button"
                        onClick={() => setRafeeqChatOpen(true)}
                        className="w-full py-3.5 px-5 rounded-2xl border border-[color:var(--accent)]/35 bg-[#FFF5F2] dark:bg-[color:var(--accent)]/10 hover:bg-[#FFEBE4] dark:hover:bg-[color:var(--accent)]/20 flex items-center justify-between gap-3 transition-all cursor-pointer"
                    >
                        <div className="flex items-center gap-3 text-start">
                            <div
                                className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 shadow-sm"
                                style={{ background: 'linear-gradient(135deg, #FF7A3D 0%, #FF4D2E 58%, #E23B1C 100%)' }}
                            >
                                <span className="material-symbols-outlined text-[20px]" style={{ fontVariationSettings: '"FILL" 1' }}>smart_toy</span>
                            </div>
                            <div>
                                <div className="text-sm font-bold text-slate-900 dark:text-white">
                                    {ar ? 'تجهيز الحساب وتعبئة النواقص مع رفيق بالمحادثة أو الصوت' : 'Complete missing details via chat or voice with Rafeeq'}
                                </div>
                                <div className="text-xs text-slate-600 dark:text-gray-300">
                                    {ar ? 'يسألك رفيق عن أي معلومة غير موجودة ويعبّئها تلقائياً في حسابك' : 'Rafeeq asks only for what is missing and saves it automatically'}
                                </div>
                            </div>
                        </div>
                        <span className="material-symbols-outlined text-[color:var(--accent)]">
                            {ar ? 'chevron_left' : 'chevron_right'}
                        </span>
                    </button>
                ) : (
                    <div className="space-y-3">
                        <RafeeqOnboardingAssistant
                            ar={ar}
                            profileDraft={mergedDraft}
                            initialGreeting={firstGreeting}
                            questions={initialQuestions}
                            autoApply={true}
                            onFieldsUpdated={(updatedFields) => {
                                setDraftOverrides((prev) => ({ ...prev, ...updatedFields }))
                            }}
                            onAllComplete={() => {
                                handleEnterPlatform()
                            }}
                        />
                        {canUnlockNow && (
                            <button
                                type="button"
                                onClick={handleEnterPlatform}
                                className="w-full py-3 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md flex items-center justify-center gap-2 transition-colors cursor-pointer"
                            >
                                <span className="material-symbols-outlined text-[18px]">check_circle</span>
                                <span>{ar ? 'دخول المنصة وتصفح الفرص الآن' : 'Enter Platform & Explore Opportunities'}</span>
                            </button>
                        )}
                    </div>
                )}
            </div>
        </div>
    )
}
