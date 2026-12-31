import { useState, useRef } from 'react'
import { motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { useLanguage } from '../../hooks/useLanguage'
import { useOnboarding } from '../../context/OnboardingContext'
import { profileService } from '../../services/user/profileService.js'
import { rafeeqService } from '../../services/rafeeqService.js'
import { MAJORS, CITIES } from '../../utils/studentOptions.js'
import RafeeqOnboardingAssistant from '../../components/app/onboarding/RafeeqOnboardingAssistant'
import { toastApiError } from './studentApi.js'

export default function UploadCV() {
    const navigate = useNavigate()
    const { language } = useLanguage()
    const ar = language === 'ar'
    const { userProfile, completeProfile, setIsProfileComplete } = useOnboarding()

    const handleBack = () => {
        if (stage === 'review') {
            setStage('dropzone')
        } else {
            setIsProfileComplete(false)
            navigate('/app')
        }
    }

    // stages: 'dropzone' -> 'analyzing' -> 'review'
    const [stage, setStage] = useState('dropzone')
    const [selectedFileName, setSelectedFileName] = useState('')
    const [analyzingProgress, setAnalyzingProgress] = useState(0)
    const [analyzingStep, setAnalyzingStep] = useState(0)
    const fileInputRef = useRef(null)
    const dragDepthRef = useRef(0)
    const [isDragging, setIsDragging] = useState(false)
    // The picked CV file itself — uploaded to the API (POST /profile/cv) when the profile is saved.
    const [selectedFile, setSelectedFile] = useState(null)

    // Form state (Review & Edit Profile - exact Profile Schema).
    // The CV is not parsed yet (no API for it), so the review starts from the
    // student's real profile — never from sample data, which would be saved
    // to their account if they pressed "save" without editing.
    const [formData, setFormData] = useState(() => {
        const experience = (userProfile?.experience || []).map((e) => ({
            title: e.title || '',
            org: e.organization ?? e.org ?? '',
            period: e.period || '',
            desc: e.description ?? e.desc ?? '',
        }))
        return {
            name: userProfile?.fullName || '',
            headline: userProfile?.headline || userProfile?.education || '',
            major: userProfile?.major || '',
            city: userProfile?.city || '',
            location: userProfile?.location || '',
            about: userProfile?.about || '',
            skills: Array.isArray(userProfile?.skills) ? userProfile.skills : [],
            interests: Array.isArray(userProfile?.interests) ? userProfile.interests : [],
            experience: experience.length ? experience : [{ title: '', org: '', period: '', desc: '' }],
            projects: [{ title: '', context: '', desc: '' }],
        }
    })

    const [cvGreeting, setCvGreeting] = useState('')
    const [cvQuestions, setCvQuestions] = useState([])
    const [cvSavedByAnalyze, setCvSavedByAnalyze] = useState(false)
    const [newSkillInput, setNewSkillInput] = useState('')
    const [isSaving, setIsSaving] = useState(false)
    const [isUnlocking, setIsUnlocking] = useState(false)
    const [saveError, setSaveError] = useState('')
    const [activeTab, setActiveTab] = useState('basics') // 'basics' | 'skills' | 'experience' | 'projects'

    const startAnalysis = async (file) => {
        setSelectedFileName(file?.name || 'resume.pdf')
        setStage('analyzing')
        setAnalyzingProgress(15)
        setAnalyzingStep(0)
        setSaveError('')

        const progressTimer = setInterval(() => {
            setAnalyzingProgress((p) => (p < 85 ? Math.min(85, p + 15) : p))
            setAnalyzingStep((s) => (s < 2 ? s + 1 : s))
        }, 650)

        const res = await rafeeqService.analyzeCv(file, ar ? 'ar' : 'en', true)
        clearInterval(progressTimer)
        setAnalyzingProgress(100)
        setAnalyzingStep(3)

        if (res?.extracted) {
            const ext = res.extracted
            const exps = Array.isArray(ext.experience) && ext.experience.length
                ? ext.experience.map((e) => ({
                    title: e.title || '',
                    org: e.org || e.organization || '',
                    period: e.period || '',
                    desc: e.desc || e.description || '',
                }))
                : formData.experience
            const projs = Array.isArray(ext.projects) && ext.projects.length
                ? ext.projects.map((p) => ({
                    title: p.title || '',
                    context: p.context || '',
                    desc: p.desc || '',
                }))
                : formData.projects

            setFormData((prev) => ({
                ...prev,
                name: ext.name || prev.name,
                headline: ext.headline || prev.headline,
                major: ext.major || prev.major,
                city: ext.city || prev.city,
                location: ext.location || prev.location,
                about: ext.about || prev.about,
                skills: Array.isArray(ext.skills) && ext.skills.length ? ext.skills : prev.skills,
                interests: Array.isArray(ext.interests) && ext.interests.length ? ext.interests : prev.interests,
                experience: exps,
                projects: projs,
            }))
        }

        setCvSavedByAnalyze(Boolean(res?.cv_saved))
        setCvQuestions(Array.isArray(res?.questions) ? res.questions : [])
        if (res?.ok === false && res?.error) {
            setSaveError(res.error)
            setCvGreeting(res?.rafeeq_message || (ar
                ? 'تعذّر تحليل الملف حالياً بسبب بطء الاتصال أو مهلة الخادم. حاول مرة أخرى أو املأ الحقول يدوياً.'
                : 'Could not analyze the CV right now due to a timeout. Try again or fill the fields below.'))
        } else {
            setCvGreeting(res?.rafeeq_message || (ar
                ? 'تم تحليل السيرة الذاتية وتجهيز بياناتك! راجعها أو أجب على أسئلة رفيق لإكمال أي معلومات ناقصة.'
                : 'CV analyzed! Review your extracted details or answer Rafeeq below to fill anything missing.'))
        }

        setTimeout(() => {
            setStage('review')
        }, 350)
    }

    const processPickedFile = (file) => {
        if (!file) return
        const nameLow = String(file.name || '').toLowerCase()
        if (!/\.(pdf|docx|doc)$/.test(nameLow)) {
            setSaveError(ar
                ? 'يرجى رفع ملف سيرة ذاتية بصيغة PDF أو Word (.docx / .doc) فقط.'
                : 'Please upload a resume in PDF or Word (.docx / .doc) format.')
            return
        }
        if (file.size > 10 * 1024 * 1024) {
            setSaveError(ar
                ? 'حجم الملف يتجاوز 10 MB. يرجى اختيار ملف أصغر.'
                : 'File size exceeds 10 MB. Please choose a smaller file.')
            return
        }
        setSaveError('')
        setSelectedFile(file)
        setCvSavedByAnalyze(false)
        startAnalysis(file)
    }

    const handleFileChange = (e) => {
        const file = e.target.files?.[0]
        if (file) {
            processPickedFile(file)
        }
        e.target.value = ''
    }

    const handleDragEnter = (e) => {
        e.preventDefault()
        e.stopPropagation()
        dragDepthRef.current += 1
        setIsDragging(true)
    }

    const handleDragOver = (e) => {
        e.preventDefault()
        e.stopPropagation()
        if (e.dataTransfer) {
            e.dataTransfer.dropEffect = 'copy'
        }
        if (!isDragging) setIsDragging(true)
    }

    const handleDragLeave = (e) => {
        e.preventDefault()
        e.stopPropagation()
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
        if (dragDepthRef.current === 0) {
            setIsDragging(false)
        }
    }

    const handleDrop = (e) => {
        e.preventDefault()
        e.stopPropagation()
        dragDepthRef.current = 0
        setIsDragging(false)
        const file = e.dataTransfer?.files?.[0]
        if (file) {
            processPickedFile(file)
        }
    }

    // Skills handling
    const handleAddSkill = (e) => {
        e?.preventDefault()
        const trimmed = newSkillInput.trim()
        if (trimmed && !formData.skills.includes(trimmed)) {
            setFormData((prev) => ({
                ...prev,
                skills: [...prev.skills, trimmed],
            }))
            setNewSkillInput('')
        }
    }

    const handleRemoveSkill = (skillToRemove) => {
        setFormData((prev) => ({
            ...prev,
            skills: prev.skills.filter((s) => s !== skillToRemove),
        }))
    }

    // Experience handling
    const handleUpdateExperience = (index, field, value) => {
        setFormData((prev) => {
            const next = [...prev.experience]
            next[index] = { ...next[index], [field]: value }
            return { ...prev, experience: next }
        })
    }

    const handleAddExperience = () => {
        setFormData((prev) => ({
            ...prev,
            experience: [
                ...prev.experience,
                { title: '', org: '', period: '', desc: '' },
            ],
        }))
    }

    const handleRemoveExperience = (index) => {
        setFormData((prev) => ({
            ...prev,
            experience: prev.experience.filter((_, i) => i !== index),
        }))
    }

    // Projects handling
    const handleUpdateProject = (index, field, value) => {
        setFormData((prev) => {
            const next = [...prev.projects]
            next[index] = { ...next[index], [field]: value }
            return { ...prev, projects: next }
        })
    }

    const handleAddProject = () => {
        setFormData((prev) => ({
            ...prev,
            projects: [
                ...prev.projects,
                { title: '', context: '', desc: '' },
            ],
        }))
    }

    const handleRemoveProject = (index) => {
        setFormData((prev) => ({
            ...prev,
            projects: prev.projects.filter((_, i) => i !== index),
        }))
    }

    // Save & Finish Action
    const handleSaveAndFinish = async () => {
        // The API counts a profile as complete only with a headline and at least one skill;
        // without them the student is sent back to these questions on the next login.
        if (!formData.headline.trim()) {
            setActiveTab('basics')
            setSaveError(ar ? 'اكتب المسمى المهني / التخصص قبل الحفظ.' : 'Enter your professional headline before saving.')
            return
        }
        if (formData.skills.length === 0) {
            setActiveTab('skills')
            setSaveError(ar ? 'أضف مهارة واحدة على الأقل قبل الحفظ.' : 'Add at least one skill before saving.')
            return
        }
        setSaveError('')
        setIsSaving(true)
        // The CV is uploaded first, if not already saved by analyzeCv.
        if (selectedFile && !cvSavedByAnalyze) {
            try {
                await profileService.uploadCv(selectedFile)
            } catch (err) {
                toastApiError(err, ar)
                setSaveError(ar ? 'تعذّر رفع ملف السيرة الذاتية. غيّر الملف وحاول مرة أخرى.' : 'The CV could not be uploaded. Change the file and try again.')
                setIsSaving(false)
                return
            }
        }
        setIsUnlocking(true)
        setTimeout(async () => {
            const saved = await completeProfile({
                // An emptied name keeps the account's name (toApiProfile skips a blank one).
                name: formData.name.trim(),
                fullName: formData.name.trim(),
                headline: formData.headline.trim(),
                education: formData.headline.trim(),
                major: formData.major || undefined,
                city: formData.city || undefined,
                location: formData.location.trim(),
                about: formData.about.trim(),
                skills: formData.skills,
                interests: formData.interests,
                experience: formData.experience.filter((e) => e.title.trim()),
                projects: formData.projects.filter((p) => p.title.trim()),
                resumeFileName: selectedFileName || 'resume.pdf',
                setupMethod: 'resume',
            })
            setIsSaving(false)
            if (saved) navigate('/app')
            else setIsUnlocking(false)
        }, 1800)
    }

    return (
        <div className="min-h-screen bg-[#FAFAF8] dark:bg-[#0E1116] text-[#0E1116] dark:text-white flex flex-col justify-between py-6 px-4 relative">
            {/* Unlock Celebration Modal */}
            {isUnlocking && (
                <div className="fixed inset-0 z-[9999] bg-[#ffffff]/95 dark:bg-[#0E1116]/95 backdrop-blur-xl flex flex-col items-center justify-center p-6 text-center fade-in">
                    <div className="relative mb-6">
                        <div className="absolute inset-0 bg-[color:var(--accent)]/30 rounded-full blur-2xl animate-pulse" />
                        <div className="relative w-28 h-28 rounded-full bg-[#F7F6F3] dark:bg-slate-900 border-2 border-[color:var(--accent)] flex items-center justify-center text-[color:var(--accent)] shadow-[0_0_50px_rgb(var(--accent-rgb)/0.6)] fade-in-up">
                            <span className="material-symbols-outlined text-6xl">
                                lock_open
                            </span>
                        </div>
                        <div className="absolute -top-3 -right-3 text-amber-400 animate-spin">
                            <span className="material-symbols-outlined text-3xl">auto_awesome</span>
                        </div>
                        <div className="absolute -bottom-2 -left-3 text-green-600 dark:text-green-400">
                            <span className="material-symbols-outlined text-2xl">verified</span>
                        </div>
                    </div>

                    <div className="space-y-3 max-w-sm">
                        <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0E1116] dark:text-white">
                            {ar ? 'تم تجهيز ملفك بنجاح!' : 'Profile Ready & Unlocked!'}
                        </h2>
                        <p className="text-sm text-gray-700 dark:text-gray-300">
                            {ar
                                ? 'يقوم الذكاء الاصطناعي الآن بفتح الفعاليات والهاكاثونات المطابقة لمهاراتك وخبراتك...'
                                : 'AI matching engine has unlocked opportunities with up to 98% match!'}
                        </p>
                        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[color:var(--accent)]/20 text-[color:var(--accent)] text-xs font-semibold mt-2">
                            <span className="material-symbols-outlined text-[16px] animate-spin">sync</span>
                            <span>{ar ? 'جاري فتح التوصيات...' : 'Opening Recommended For You...'}</span>
                        </div>
                    </div>
                </div>
            )}

            {/* Top Navigation Bar (Spacious max-w-5xl) */}
            <div className="max-w-5xl w-full mx-auto flex items-center justify-between pb-4 border-b border-black/10 dark:border-white/10">
                <button
                    type="button"
                    onClick={handleBack}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-black/[0.03] dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 text-gray-700 dark:text-gray-300 hover:text-[#0E1116] dark:hover:text-white transition-all text-xs font-semibold cursor-pointer border border-black/10 dark:border-white/10"
                    title={ar ? 'تراجع والعودة لشاشة الترحيب' : 'Back to welcome screen'}
                    aria-label={ar ? 'رجوع' : 'Back'}
                >
                    <span className="material-symbols-outlined text-[18px]">
                        {ar ? 'arrow_forward' : 'arrow_back'}
                    </span>
                    <span>{ar ? 'رجوع' : 'Back'}</span>
                </button>

                <div className="flex items-center gap-1.5 font-bold tracking-wider text-sm text-[color:var(--accent)]">
                    <span className="material-symbols-outlined text-[18px]">hub</span>
                    <span>EVENTIFY</span>
                </div>

                <button
                    type="button"
                    onClick={() => navigate('/app/wizard-form')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/[0.03] dark:bg-white/5 hover:bg-[color:var(--accent)]/20 text-xs text-gray-700 dark:text-gray-300 hover:text-[color:var(--accent-light)] transition-all border border-black/10 dark:border-white/10 font-semibold cursor-pointer"
                    title={ar ? 'تخطي الرفع وتعبئة البيانات يدوياً' : 'Skip upload and fill manually instead'}
                >
                    <span className="material-symbols-outlined text-[15px]">edit_note</span>
                    <span>{ar ? 'تعبئة يدوياً' : 'Fill Manually Instead'}</span>
                </button>
            </div>

            {/* STAGE 1: Dropzone / Select File (Spacious max-w-4xl) */}
            {stage === 'dropzone' && (
                <div className="max-w-4xl w-full mx-auto my-auto space-y-8 py-4 fade-in">
                    <div className="text-center space-y-3">
                        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[color:var(--accent)]/10 border border-[color:var(--accent)]/30 text-[color:var(--accent-dark)] dark:text-[color:var(--accent-light)] text-xs font-semibold">
                            <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
                            <span>{ar ? 'تحليل السيرة الذاتية الذكي بالذكاء الاصطناعي' : 'AI Resume Parsing & Extraction'}</span>
                        </div>
                        <h1 className="text-3xl sm:text-4xl font-black text-[#0E1116] dark:text-white">
                            {ar ? 'رفع السيرة الذاتية' : 'Upload Your Resume'}
                        </h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400 max-w-md mx-auto leading-relaxed">
                            {ar
                                ? 'ارفع سيرتك الذاتية بصيغة PDF أو Word ليقوم الذكاء الاصطناعي باستخراج مهاراتك وخبراتك تلقائياً وبدقة'
                                : 'Upload PDF or DOCX to auto-extract your skills, background, and match top competitions with AI'}
                        </p>
                    </div>

                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".pdf,.docx,.doc"
                        onChange={handleFileChange}
                        className="hidden"
                    />

                    {/* Dropzone Card - Generous & Inviting */}
                    <div
                        onClick={() => fileInputRef.current?.click()}
                        onDragEnter={handleDragEnter}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                        className={`border-2 border-dashed rounded-3xl p-10 sm:p-14 transition-all cursor-pointer flex flex-col items-center justify-center text-center space-y-4 group ${
                            isDragging
                                ? 'border-[color:var(--accent)] bg-[#FFF5F2] dark:bg-[color:var(--accent)]/15 scale-[1.01] shadow-[0_0_55px_rgb(var(--accent-rgb)/0.28)]'
                                : 'border-[color:var(--accent)]/40 hover:border-[color:var(--accent)] bg-[#ffffff] dark:bg-slate-900/40 hover:bg-[#FFF5F2] dark:hover:bg-slate-900/70 shadow-[0_0_35px_rgb(var(--accent-rgb)/0.1)] hover:shadow-[0_0_50px_rgb(var(--accent-rgb)/0.2)]'
                        }`}
                    >
                        <div className="w-20 h-20 rounded-2xl bg-[color:var(--accent)]/10 border border-[color:var(--accent)]/30 flex items-center justify-center text-[color:var(--accent)] group-hover:scale-110 transition-transform">
                            <span className="material-symbols-outlined text-5xl">
                                cloud_upload
                            </span>
                        </div>
                        <div className="space-y-1">
                            <p className="text-base sm:text-lg font-bold text-[#0E1116] dark:text-white">
                                {isDragging
                                    ? (ar ? 'أفلت الملف هنا لبدء التحليل فوراً' : 'Drop the file here to analyze immediately')
                                    : (ar ? 'اسحب الملف وأفلته هنا أو تصفح جهازك' : 'Drag & drop file here or browse files')}
                            </p>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                PDF, DOCX (Max: 10MB) • {ar ? 'معالجة آمنة وفورية' : 'Instant & Secure parsing'}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation()
                                fileInputRef.current?.click()
                            }}
                            className="py-3 px-8 rounded-xl bg-[color:var(--accent)] hover:bg-[color:var(--accent-deep)] text-white font-semibold text-sm transition-colors shadow-lg"
                        >
                            {ar ? 'اختر ملفاً من جهازك' : 'Choose File'}
                        </button>
                    </div>

                    {saveError && (
                        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-center text-xs font-semibold text-red-600 dark:text-red-300">
                            {saveError}
                        </div>
                    )}

                    {/* Quick Demo & Alt Options */}
                    <div className="text-center space-y-3">
                        <div className="pt-2 border-t border-black/5 dark:border-white/5">
                            <button
                                type="button"
                                onClick={() => navigate('/app/wizard-form')}
                                className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-gray-500 dark:text-gray-400 hover:text-[color:var(--accent-light)] transition-colors group cursor-pointer"
                            >
                                <span>{ar ? 'ليس لديك سيرة ذاتية جاهزة؟' : "Don't have a resume ready?"}</span>
                                <span className="text-[color:var(--accent)] underline underline-offset-4 group-hover:text-[color:var(--accent-light)] inline-flex items-center gap-0.5">
                                    {ar ? 'تعبئة البيانات يدوياً بدلاً من ذلك' : 'Fill manually instead'}
                                    <span className="material-symbols-outlined text-[14px]">
                                        {ar ? 'arrow_back' : 'arrow_forward'}
                                    </span>
                                </span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* STAGE 2: Analyzing Resume */}
            {stage === 'analyzing' && (
                <motion.div
                    initial={{ opacity: 0, scale: 0.96, y: 12 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 24 }}
                    className="max-w-3xl w-full mx-auto my-auto flex flex-col items-center text-center space-y-6 py-8"
                >
                    <div className="relative w-32 h-32 flex items-center justify-center">
                        <div className="absolute inset-0 rounded-full bg-[color:var(--accent)]/20 blur-xl animate-pulse" />
                        <div className="relative w-28 h-28 rounded-3xl bg-[#ffffff] dark:bg-slate-900/90 border-2 border-[color:var(--accent)] flex items-center justify-center text-[color:var(--accent)] shadow-[0_0_40px_rgb(var(--accent-rgb)/0.4)] overflow-hidden">
                            <span className="material-symbols-outlined text-6xl animate-pulse">
                                description
                            </span>
                            <div className="ev-cv-scan absolute left-2 right-2 h-1 bg-gradient-to-r from-transparent via-[color:var(--accent)] to-transparent rounded shadow-[0_0_10px_rgb(var(--accent-rgb)/0.8)]" />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <h2 className="text-2xl font-bold tracking-tight text-[#0E1116] dark:text-white">
                            {ar ? 'تحليل السيرة الذاتية' : 'Analyzing Resume'}
                        </h2>
                        <p className="text-sm text-[color:var(--accent)] font-medium animate-pulse">
                            {ar ? 'جاري التحليل واستخراج البيانات...' : 'AI Extraction in progress...'}
                        </p>
                    </div>

                    <div className="w-full max-w-md space-y-2">
                        <div className="w-full h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                            <div
                                className="h-full bg-gradient-to-r from-[color:var(--accent)] to-[color:var(--accent-light)] transition-all duration-500 rounded-full"
                                style={{ width: `${analyzingProgress}%` }}
                            />
                        </div>
                        <div className="flex justify-between text-[11px] text-gray-500 dark:text-gray-400">
                            <span>
                                {analyzingStep === 0 && (ar ? 'قراءة الملف...' : 'Reading document...')}
                                {analyzingStep === 1 && (ar ? 'استخراج المهارات...' : 'Extracting skills...')}
                                {analyzingStep === 2 && (ar ? 'تحديد الخبرات والمشاريع...' : 'Extracting experience & projects...')}
                                {analyzingStep === 3 && (ar ? 'اكتمل التحليل!' : 'Complete!')}
                            </span>
                            <span>{analyzingProgress}%</span>
                        </div>
                    </div>
                </motion.div>
            )}

            {/* STAGE 3: Review & Edit Profile (Spacious max-w-5xl) */}
            {stage === 'review' && (
                <div className="max-w-5xl w-full mx-auto my-auto space-y-6 py-4 fade-in">
                    <div className="flex items-center justify-between border-b border-black/10 dark:border-white/10 pb-4">
                        <div>
                            <div className="inline-flex items-center gap-1.5 text-xs text-[color:var(--accent-dark)] dark:text-[color:var(--accent-light)] font-bold mb-1">
                                <span className="material-symbols-outlined text-[15px]">auto_awesome</span>
                                <span>{ar ? 'البيانات المستخرجة بالذكاء الاصطناعي' : 'AI Extracted Profile Data'}</span>
                            </div>
                            <h2 className="text-2xl font-black text-[#0E1116] dark:text-white">
                                {ar ? 'مراجعة الملف الشخصي وتعديله' : 'Review & Edit Profile'}
                            </h2>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                {ar ? 'راجع وتأكد من بياناتك قبل حفظ الملف الشخصي وتفعيله' : 'Verify and fine-tune your details before unlocking'}
                            </p>
                        </div>
                        <span className="hidden sm:inline-block px-3 py-1 rounded-full bg-green-500/10 border border-green-500/30 text-green-600 dark:text-green-400 text-xs font-semibold">
                            {ar ? '✔ تم التحليل 100%' : '✔ 100% Parsed'}
                        </span>
                    </div>

                    {/* Interactive Rafeeq Missing-Fields Interviewer */}
                    <RafeeqOnboardingAssistant
                        ar={ar}
                        profileDraft={formData}
                        initialGreeting={cvGreeting}
                        questions={cvQuestions}
                        autoApply={true}
                        onFieldsUpdated={(updatedFields, _merged, nextQuestions) => {
                            setFormData((prev) => ({
                                ...prev,
                                ...updatedFields,
                            }))
                            if (Array.isArray(nextQuestions)) setCvQuestions(nextQuestions)
                        }}
                    />

                    {/* Section Switcher Tabs */}
                    <div className="flex gap-2 p-1.5 bg-[#EFEDE8] dark:bg-slate-900/80 rounded-2xl border border-black/10 dark:border-white/10 overflow-x-auto">
                        {[
                            { id: 'basics', label: ar ? 'المعلومات والنبذة' : 'Basic Info & About', icon: 'person' },
                            { id: 'skills', label: ar ? 'المهارات' : 'Skills', icon: 'psychology' },
                            { id: 'experience', label: ar ? 'الخبرات' : 'Experience', icon: 'work' },
                            { id: 'projects', label: ar ? 'المشاريع' : 'Projects', icon: 'rocket_launch' },
                        ].map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id)}
                                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                                    activeTab === tab.id
                                        ? 'bg-[color:var(--accent)] text-white shadow-md'
                                        : 'text-gray-500 dark:text-gray-400 hover:text-[#0E1116] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
                                }`}
                            >
                                <span className="material-symbols-outlined text-[16px]">{tab.icon}</span>
                                <span>{tab.label}</span>
                            </button>
                        ))}
                    </div>

                    {/* TAB 1: Basic Info & About */}
                    {activeTab === 'basics' && (
                        <div className="space-y-4 bg-[#F7F6F3] dark:bg-slate-900/60 p-5 rounded-2xl border border-black/10 dark:border-white/10 animate-in fade-in">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <label className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                                        {ar ? 'الاسم الكامل' : 'Full Name'}
                                    </label>
                                    <input
                                        type="text"
                                        value={formData.name}
                                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                        className="w-full py-2.5 px-3.5 rounded-xl bg-[#ffffff] dark:bg-slate-950 border border-black/15 dark:border-white/15 focus:border-[color:var(--accent)] text-[#0E1116] dark:text-white text-sm focus:outline-none"
                                        placeholder={ar ? 'الاسم الكامل' : 'Full Name'}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                                        {ar ? 'المسمى المهني / التخصص' : 'Professional Headline'}
                                    </label>
                                    <input
                                        type="text"
                                        value={formData.headline}
                                        onChange={(e) => setFormData({ ...formData, headline: e.target.value })}
                                        className="w-full py-2.5 px-3.5 rounded-xl bg-[#ffffff] dark:bg-slate-950 border border-black/15 dark:border-white/15 focus:border-[color:var(--accent)] text-[#0E1116] dark:text-white text-sm focus:outline-none"
                                        placeholder={ar ? 'مثال: علوم الحاسوب والذكاء الاصطناعي' : 'e.g. Computer Science & AI'}
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <label className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                                        {ar ? 'المجال / التخصص الرئيسي' : 'Primary Major'}
                                    </label>
                                    <select
                                        value={formData.major || ''}
                                        onChange={(e) => setFormData({ ...formData, major: e.target.value })}
                                        className="w-full py-2.5 px-3.5 rounded-xl bg-[#ffffff] dark:bg-slate-950 border border-black/15 dark:border-white/15 focus:border-[color:var(--accent)] text-[#0E1116] dark:text-white text-sm focus:outline-none"
                                    >
                                        <option value="">{ar ? 'غير محدد' : 'Not specified'}</option>
                                        {MAJORS.map((m) => (
                                            <option key={m.key} value={m.key}>{ar ? m.ar : m.en}</option>
                                        ))}
                                    </select>
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                                        {ar ? 'المدينة' : 'City'}
                                    </label>
                                    <select
                                        value={formData.city || ''}
                                        onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                                        className="w-full py-2.5 px-3.5 rounded-xl bg-[#ffffff] dark:bg-slate-950 border border-black/15 dark:border-white/15 focus:border-[color:var(--accent)] text-[#0E1116] dark:text-white text-sm focus:outline-none"
                                    >
                                        <option value="">{ar ? 'غير محدد' : 'Not specified'}</option>
                                        {CITIES.map((c) => (
                                            <option key={c.key} value={c.key}>{ar ? c.ar : c.en}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                                    {ar ? 'الموقع' : 'Location'}
                                </label>
                                <input
                                    type="text"
                                    value={formData.location}
                                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                                    className="w-full py-2.5 px-3.5 rounded-xl bg-[#ffffff] dark:bg-slate-950 border border-black/15 dark:border-white/15 focus:border-[color:var(--accent)] text-[#0E1116] dark:text-white text-sm focus:outline-none"
                                    placeholder={ar ? 'مثال: عمّان، الأردن' : 'e.g. Amman, Jordan'}
                                />
                            </div>

                            <div className="space-y-1.5">
                                <div className="flex justify-between items-center text-xs text-gray-700 dark:text-gray-300">
                                    <label className="font-semibold">
                                        {ar ? 'نبذة عني' : 'About / Bio'}
                                    </label>
                                    <span className="text-[11px] text-gray-500 dark:text-gray-400">{formData.about.length} / 500</span>
                                </div>
                                <textarea
                                    rows={3}
                                    value={formData.about}
                                    onChange={(e) => setFormData({ ...formData, about: e.target.value })}
                                    className="w-full py-2.5 px-3.5 rounded-xl bg-[#ffffff] dark:bg-slate-950 border border-black/15 dark:border-white/15 focus:border-[color:var(--accent)] text-[#0E1116] dark:text-white text-sm focus:outline-none leading-relaxed"
                                    placeholder={ar ? 'اكتب نبذة مختصرة عن اهتماماتك وطموحاتك...' : 'Write a brief introduction about your focus and ambitions...'}
                                />
                            </div>
                        </div>
                    )}

                    {/* TAB 2: Skills */}
                    {activeTab === 'skills' && (
                        <div className="space-y-4 bg-[#F7F6F3] dark:bg-slate-900/60 p-5 rounded-2xl border border-black/10 dark:border-white/10 animate-in fade-in">
                            <div className="flex justify-between items-center text-xs text-gray-700 dark:text-gray-300">
                                <span className="font-semibold">{ar ? 'المهارات التقنية' : 'Technical Skills'}</span>
                                <span className="text-[11px] text-gray-500 dark:text-gray-400">{formData.skills.length} {ar ? 'مهارات محددة' : 'skills added'}</span>
                            </div>

                            {/* Tags list */}
                            <div className="flex flex-wrap gap-2 p-3 rounded-xl bg-[#ffffff] dark:bg-slate-950 border border-black/10 dark:border-white/10 min-h-[64px]">
                                {formData.skills.map((skill) => (
                                    <span
                                        key={skill}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[color:var(--accent)]/20 border border-[color:var(--accent)]/40 text-[color:var(--accent-dark)] dark:text-[color:var(--accent-light)] text-xs font-semibold"
                                    >
                                        <span>{skill}</span>
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveSkill(skill)}
                                            className="hover:text-[#0E1116] dark:hover:text-white transition-colors cursor-pointer"
                                        >
                                            <span className="material-symbols-outlined text-[14px]">close</span>
                                        </button>
                                    </span>
                                ))}
                            </div>

                            {/* Add Skill form */}
                            <form onSubmit={handleAddSkill} className="flex gap-2">
                                <input
                                    type="text"
                                    value={newSkillInput}
                                    onChange={(e) => setNewSkillInput(e.target.value)}
                                    placeholder={ar ? 'أضف مهارة أخرى واضغط Enter...' : 'Add another skill (e.g. Flutter, Docker)...'}
                                    className="flex-1 py-2.5 px-3.5 text-xs rounded-xl bg-[#ffffff] dark:bg-slate-950 border border-black/15 dark:border-white/15 focus:border-[color:var(--accent)] text-[#0E1116] dark:text-white focus:outline-none"
                                />
                                <button
                                    type="submit"
                                    className="px-4 py-2.5 text-xs rounded-xl bg-[color:var(--accent)] hover:bg-[color:var(--accent-deep)] text-white transition-colors font-bold flex items-center gap-1 cursor-pointer"
                                >
                                    <span className="material-symbols-outlined text-[16px]">add</span>
                                    <span>{ar ? 'إضافة' : 'Add'}</span>
                                </button>
                            </form>
                        </div>
                    )}

                    {/* TAB 3: Experience */}
                    {activeTab === 'experience' && (
                        <div className="space-y-4 bg-[#F7F6F3] dark:bg-slate-900/60 p-5 rounded-2xl border border-black/10 dark:border-white/10 animate-in fade-in">
                            <div className="flex justify-between items-center text-xs text-gray-700 dark:text-gray-300">
                                <span className="font-semibold">{ar ? 'الخبرات والتجارب' : 'Experience & Roles'}</span>
                                <button
                                    type="button"
                                    onClick={handleAddExperience}
                                    className="inline-flex items-center gap-1 text-xs text-[color:var(--accent-dark)] dark:text-[color:var(--accent-light)] hover:text-[color:var(--accent)] font-bold cursor-pointer"
                                >
                                    <span className="material-symbols-outlined text-[16px]">add_circle</span>
                                    <span>{ar ? 'إضافة خبرة أخرى' : 'Add Experience'}</span>
                                </button>
                            </div>

                            <div className="space-y-3">
                                {formData.experience.map((exp, index) => (
                                    <div
                                        key={index}
                                        className="p-4 rounded-xl bg-[#ffffff] dark:bg-slate-950 border border-black/10 dark:border-white/10 space-y-3 relative group"
                                    >
                                        <div className="flex justify-between items-start">
                                            <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400">#{index + 1}</span>
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveExperience(index)}
                                                className="text-gray-500 dark:text-gray-400 hover:text-red-400 transition-colors cursor-pointer"
                                                title={ar ? 'حذف' : 'Remove'}
                                            >
                                                <span className="material-symbols-outlined text-[18px]">delete</span>
                                            </button>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <input
                                                type="text"
                                                value={exp.title}
                                                onChange={(e) => handleUpdateExperience(index, 'title', e.target.value)}
                                                placeholder={ar ? 'المسمى الوظيفي (مثال: متدرب برمجيات)' : 'Role Title (e.g. Software Intern)'}
                                                className="py-2 px-3 text-xs rounded-lg bg-[#F7F6F3] dark:bg-slate-900 border border-black/15 dark:border-white/15 focus:border-[color:var(--accent)] text-[#0E1116] dark:text-white focus:outline-none"
                                            />
                                            <input
                                                type="text"
                                                value={exp.org}
                                                onChange={(e) => handleUpdateExperience(index, 'org', e.target.value)}
                                                placeholder={ar ? 'الجهة / الشركة / الجامعة' : 'Company / Organization'}
                                                className="py-2 px-3 text-xs rounded-lg bg-[#F7F6F3] dark:bg-slate-900 border border-black/15 dark:border-white/15 focus:border-[color:var(--accent)] text-[#0E1116] dark:text-white focus:outline-none"
                                            />
                                        </div>

                                        <input
                                                type="text"
                                                value={exp.period}
                                                onChange={(e) => handleUpdateExperience(index, 'period', e.target.value)}
                                                placeholder={ar ? 'الفترة (مثال: صيف 2024 • 3 أشهر)' : 'Period (e.g. Summer 2024 • 3 months)'}
                                                className="w-full py-2 px-3 text-xs rounded-lg bg-[#F7F6F3] dark:bg-slate-900 border border-black/15 dark:border-white/15 focus:border-[color:var(--accent)] text-[#0E1116] dark:text-white focus:outline-none"
                                        />

                                        <textarea
                                            rows={2}
                                            value={exp.desc}
                                            onChange={(e) => handleUpdateExperience(index, 'desc', e.target.value)}
                                            placeholder={ar ? 'وصف مختصر للمهام والإنجازات...' : 'Short description of responsibilities and impact...'}
                                            className="w-full py-2 px-3 text-xs rounded-lg bg-[#F7F6F3] dark:bg-slate-900 border border-black/15 dark:border-white/15 focus:border-[color:var(--accent)] text-[#0E1116] dark:text-white focus:outline-none leading-relaxed"
                                        />
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* TAB 4: Featured Projects */}
                    {activeTab === 'projects' && (
                        <div className="space-y-4 bg-[#F7F6F3] dark:bg-slate-900/60 p-5 rounded-2xl border border-black/10 dark:border-white/10 animate-in fade-in">
                            <div className="flex justify-between items-center text-xs text-gray-700 dark:text-gray-300">
                                <span className="font-semibold">{ar ? 'المشاريع البارزة' : 'Featured Projects'}</span>
                                <button
                                    type="button"
                                    onClick={handleAddProject}
                                    className="inline-flex items-center gap-1 text-xs text-[color:var(--accent-dark)] dark:text-[color:var(--accent-light)] hover:text-[color:var(--accent)] font-bold cursor-pointer"
                                >
                                    <span className="material-symbols-outlined text-[16px]">add_circle</span>
                                    <span>{ar ? 'إضافة مشروع آخر' : 'Add Project'}</span>
                                </button>
                            </div>

                            <div className="space-y-3">
                                {formData.projects.map((proj, index) => (
                                    <div
                                        key={index}
                                        className="p-4 rounded-xl bg-[#ffffff] dark:bg-slate-950 border border-black/10 dark:border-white/10 space-y-3 relative"
                                    >
                                        <div className="flex justify-between items-start">
                                            <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400">#{index + 1}</span>
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveProject(index)}
                                                className="text-gray-500 dark:text-gray-400 hover:text-red-400 transition-colors cursor-pointer"
                                                title={ar ? 'حذف' : 'Remove'}
                                            >
                                                <span className="material-symbols-outlined text-[18px]">delete</span>
                                            </button>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <input
                                                type="text"
                                                value={proj.title}
                                                onChange={(e) => handleUpdateProject(index, 'title', e.target.value)}
                                                placeholder={ar ? 'اسم المشروع' : 'Project Title'}
                                                className="py-2 px-3 text-xs rounded-lg bg-[#F7F6F3] dark:bg-slate-900 border border-black/15 dark:border-white/15 focus:border-[color:var(--accent)] text-[#0E1116] dark:text-white focus:outline-none"
                                            />
                                            <input
                                                type="text"
                                                value={proj.context}
                                                onChange={(e) => handleUpdateProject(index, 'context', e.target.value)}
                                                placeholder={ar ? 'السياق / الفعالية (مثال: هاكاثون الابتكار)' : 'Context / Event (e.g. AI Hackathon)'}
                                                className="py-2 px-3 text-xs rounded-lg bg-[#F7F6F3] dark:bg-slate-900 border border-black/15 dark:border-white/15 focus:border-[color:var(--accent)] text-[#0E1116] dark:text-white focus:outline-none"
                                            />
                                        </div>

                                        <textarea
                                            rows={2}
                                            value={proj.desc}
                                            onChange={(e) => handleUpdateProject(index, 'desc', e.target.value)}
                                            placeholder={ar ? 'وصف المشروع والتقنيات المستخدمة...' : 'Short description and tech stack...'}
                                            className="w-full py-2 px-3 text-xs rounded-lg bg-[#F7F6F3] dark:bg-slate-900 border border-black/15 dark:border-white/15 focus:border-[color:var(--accent)] text-[#0E1116] dark:text-white focus:outline-none leading-relaxed"
                                        />
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {saveError && (
                        <p role="alert" className="text-sm font-semibold text-red-600 dark:text-red-400">{saveError}</p>
                    )}

                    {/* Step 4: Save & Finish Action Button */}
                    <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
                        <button
                            type="button"
                            onClick={() => setStage('dropzone')}
                            disabled={isSaving}
                            className="w-full sm:w-auto py-3.5 px-6 rounded-xl bg-black/[0.03] dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 border border-black/10 dark:border-white/10 text-gray-700 dark:text-gray-300 hover:text-[#0E1116] dark:hover:text-white font-semibold text-sm transition-all cursor-pointer text-center"
                        >
                            {ar ? 'تراجع / تغيير الملف' : 'Back / Change File'}
                        </button>
                        <button
                            type="button"
                            onClick={handleSaveAndFinish}
                            disabled={isSaving}
                            className="w-full flex-1 py-3.5 px-6 rounded-xl bg-gradient-to-r from-[color:var(--accent)] to-[color:var(--accent-mid)] hover:from-[color:var(--accent-deep)] hover:to-[color:var(--accent)] text-white font-bold text-sm shadow-[0_0_25px_rgb(var(--accent-rgb)/0.35)] transition-all active:scale-98 flex items-center justify-center gap-2 cursor-pointer"
                        >
                            {isSaving ? (
                                <>
                                    <span className="material-symbols-outlined text-[18px] animate-spin">
                                        progress_activity
                                    </span>
                                    <span>{ar ? 'جاري حفظ وتفعيل الملف الشخصي...' : 'Saving Profile...'}</span>
                                </>
                            ) : (
                                <>
                                    <span className="material-symbols-outlined text-[18px]">
                                        check_circle
                                    </span>
                                    <span>{ar ? 'حفظ وتفعيل الملف الشخصي' : 'Save & Finish'}</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
            )}

            {/* Bottom Footer */}
            <div className="max-w-5xl w-full mx-auto text-center text-[11px] text-gray-500 pt-4">
                {ar ? 'محرك EVENTIFY الذكي لمطابقة الفرص' : 'EVENTIFY AI Opportunity Matching Engine'}
            </div>
        </div>
    )
}
