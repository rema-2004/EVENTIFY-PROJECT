import { useState, useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { useLanguage } from '../../hooks/useLanguage'
import { useOnboarding } from '../../context/OnboardingContext'
import { MAJORS, CITIES } from '../../utils/studentOptions'
import { searchSpecializations } from '../../utils/specializations'

// Skills grouped by category for a browsable + searchable multi-select section
const SKILL_CATEGORIES = [
    {
        id: 'languages',
        en: 'Programming Languages',
        ar: 'لغات البرمجة',
        skills: [
            'Python', 'JavaScript', 'TypeScript', 'Java', 'C++', 'C#', 'Go', 'Rust',
            'PHP', 'Ruby', 'Swift', 'Kotlin', 'Dart', 'SQL', 'R',
        ],
    },
    {
        id: 'frontend',
        en: 'Frontend & Frameworks',
        ar: 'الواجهات الأمامية',
        skills: [
            'React', 'Vue.js', 'Angular', 'Next.js', 'Svelte', 'Tailwind CSS',
            'HTML/CSS', 'Redux', 'Bootstrap',
        ],
    },
    {
        id: 'backend',
        en: 'Backend & APIs',
        ar: 'الواجهات الخلفية والـ APIs',
        skills: [
            'Node.js', 'Express.js', 'Django', 'Flask', 'FastAPI', 'Spring Boot',
            '.NET', 'Laravel', 'GraphQL', 'REST APIs',
        ],
    },
    {
        id: 'mobile',
        en: 'Mobile Development',
        ar: 'تطوير تطبيقات الموبايل',
        skills: ['Flutter', 'React Native', 'Swift (iOS)', 'Kotlin (Android)', 'Xamarin'],
    },
    {
        id: 'data_ai',
        en: 'Data & AI',
        ar: 'البيانات والذكاء الاصطناعي',
        skills: [
            'AI', 'Machine Learning', 'Deep Learning', 'Data Science', 'TensorFlow',
            'PyTorch', 'Pandas', 'NumPy', 'Scikit-learn', 'NLP', 'Computer Vision',
            'Data Analysis', 'Power BI', 'Tableau',
        ],
    },
    {
        id: 'devops_cloud',
        en: 'Cloud & DevOps',
        ar: 'الحوسبة السحابية و DevOps',
        skills: [
            'Docker', 'Kubernetes', 'AWS', 'Azure', 'Google Cloud (GCP)',
            'CI/CD', 'Terraform', 'Linux', 'Git',
        ],
    },
    {
        id: 'databases',
        en: 'Databases',
        ar: 'قواعد البيانات',
        skills: ['MySQL', 'PostgreSQL', 'MongoDB', 'Firebase', 'Redis', 'SQLite'],
    },
    {
        id: 'design',
        en: 'Design & UI/UX',
        ar: 'التصميم وتجربة المستخدم',
        skills: [
            'UI/UX', 'Figma', 'Adobe XD', 'Photoshop', 'Illustrator',
            'Prototyping', 'Wireframing',
        ],
    },
    {
        id: 'security_testing',
        en: 'Security & Testing',
        ar: 'الأمن والاختبار',
        skills: ['Cybersecurity', 'Penetration Testing', 'QA / Test Automation', 'Jira'],
    },
    {
        id: 'soft_skills',
        en: 'Soft Skills',
        ar: 'المهارات الشخصية',
        skills: [
            'Leadership', 'Public Speaking', 'Teamwork', 'Problem Solving',
            'Project Management', 'Time Management', 'Communication',
        ],
    },
]

// Flattened list of every skill across all categories, for search
const ALL_SKILLS = SKILL_CATEGORIES.flatMap((category) =>
    category.skills.map((skill) => ({ id: skill, label: skill, categoryId: category.id }))
)

// Interests grouped by category for a browsable + searchable multi-select section
const INTEREST_CATEGORIES = [
    {
        id: 'tech_eng',
        en: 'Technology & Engineering',
        ar: 'التكنولوجيا والهندسة',
        interests: [
            { id: 'ai', en: 'AI & Machine Learning', ar: 'الذكاء الاصطناعي وتعلم الآلة', icon: 'smart_toy' },
            { id: 'web', en: 'Web Development', ar: 'تطوير وتصميم الويب', icon: 'language' },
            { id: 'mobile', en: 'Mobile Apps', ar: 'تطبيقات الهواتف الذكية', icon: 'smartphone' },
            { id: 'security', en: 'Cybersecurity & CTF', ar: 'الأمن السيبراني والـ CTF', icon: 'security' },
            { id: 'cloud', en: 'Cloud & DevOps', ar: 'الحوسبة السحابية و DevOps', icon: 'cloud' },
            { id: 'game', en: 'Game Development', ar: 'تطوير وبرمجة الألعاب', icon: 'sports_esports' },
            { id: 'iot', en: 'Robotics & Hardware IoT', ar: 'الروبوتات وإنترنت الأشياء', icon: 'precision_manufacturing' },
            { id: 'blockchain', en: 'Blockchain & Web3', ar: 'البلوكتشين والويب 3', icon: 'link' },
            { id: 'ar_vr', en: 'AR/VR & Spatial Computing', ar: 'الواقع المعزز والافتراضي', icon: 'view_in_ar' },
            { id: 'embedded', en: 'Embedded Systems', ar: 'الأنظمة المدمجة', icon: 'memory' },
        ],
    },
    {
        id: 'data_science',
        en: 'Data & Science',
        ar: 'البيانات والعلوم',
        interests: [
            { id: 'data', en: 'Data Science & Analytics', ar: 'علم البيانات وتحليل البيانات', icon: 'insights' },
            { id: 'biotech', en: 'Biotechnology', ar: 'التكنولوجيا الحيوية', icon: 'biotech' },
            { id: 'renewable_energy_interest', en: 'Renewable Energy', ar: 'الطاقة المتجددة', icon: 'bolt' },
            { id: 'space', en: 'Space & Aerospace', ar: 'الفضاء والطيران', icon: 'rocket' },
            { id: 'environment', en: 'Environmental Sustainability', ar: 'الاستدامة البيئية', icon: 'eco' },
        ],
    },
    {
        id: 'design_creative',
        en: 'Design & Creativity',
        ar: 'التصميم والإبداع',
        interests: [
            { id: 'uiux', en: 'UI/UX & Product Design', ar: 'تصميم واجهات وتجربة المستخدم', icon: 'palette' },
            { id: 'graphic_design_interest', en: 'Graphic Design', ar: 'التصميم الجرافيكي', icon: 'brush' },
            { id: 'animation_interest', en: 'Animation & Motion Graphics', ar: 'الرسوم المتحركة والموشن جرافيك', icon: 'movie_filter' },
            { id: 'content_creation', en: 'Content Creation', ar: 'صناعة المحتوى', icon: 'video_camera_front' },
        ],
    },
    {
        id: 'business_impact',
        en: 'Business & Entrepreneurship',
        ar: 'الأعمال وريادة الأعمال',
        interests: [
            { id: 'startups', en: 'Tech Startups & Innovation', ar: 'ريادة الأعمال والمشاريع الناشئة', icon: 'rocket_launch' },
            { id: 'digital_marketing_interest', en: 'Digital Marketing', ar: 'التسويق الرقمي', icon: 'trending_up' },
            { id: 'fintech_interest', en: 'FinTech', ar: 'التكنولوجيا المالية', icon: 'payments' },
            { id: 'product_management', en: 'Product Management', ar: 'إدارة المنتجات', icon: 'inventory_2' },
            { id: 'ecommerce', en: 'E-commerce', ar: 'التجارة الإلكترونية', icon: 'shopping_cart' },
        ],
    },
    {
        id: 'society_impact',
        en: 'Society & Impact',
        ar: 'المجتمع والأثر',
        interests: [
            { id: 'edtech', en: 'EdTech', ar: 'التكنولوجيا التعليمية', icon: 'school' },
            { id: 'healthtech', en: 'HealthTech', ar: 'التكنولوجيا الصحية', icon: 'health_and_safety' },
            { id: 'social_impact', en: 'Social Impact & Volunteering', ar: 'الأثر الاجتماعي والتطوع', icon: 'volunteer_activism' },
            { id: 'smart_cities', en: 'Smart Cities', ar: 'المدن الذكية', icon: 'location_city' },
        ],
    },
]

// Flattened list of every interest across all categories, for search
const ALL_INTERESTS = INTEREST_CATEGORIES.flatMap((category) =>
    category.interests.map((interest) => ({ ...interest, categoryId: category.id }))
)

// Maps the chosen major (key from utils/studentOptions) to relevant interest ids,
// so Step 4 can suggest topics based on what the user already picked in Step 1.
const MAJOR_TO_INTERESTS = {
    it: ['web', 'mobile', 'cloud'],
    engineering: ['iot', 'embedded', 'smart_cities'],
    data_ai: ['ai', 'data'],
    business: ['startups', 'product_management'],
    design: ['uiux', 'graphic_design_interest'],
    other: [],
}

// Maps a selected skill (exact label from SKILL_CATEGORIES) to relevant interest ids
const SKILL_TO_INTERESTS = {
    'AI': ['ai'],
    'Machine Learning': ['ai'],
    'Deep Learning': ['ai'],
    'Data Science': ['data'],
    'NLP': ['ai'],
    'Computer Vision': ['ai'],
    'Data Analysis': ['data'],
    'React': ['web'],
    'Vue.js': ['web'],
    'Angular': ['web'],
    'Flutter': ['mobile'],
    'React Native': ['mobile'],
    'Swift (iOS)': ['mobile'],
    'Kotlin (Android)': ['mobile'],
    'Docker': ['cloud'],
    'Kubernetes': ['cloud'],
    'AWS': ['cloud'],
    'Azure': ['cloud'],
    'Google Cloud (GCP)': ['cloud'],
    'Cybersecurity': ['security'],
    'Penetration Testing': ['security'],
    'UI/UX': ['uiux'],
    'Figma': ['uiux', 'graphic_design_interest'],
    'Adobe XD': ['uiux'],
    'Photoshop': ['graphic_design_interest'],
    'Illustrator': ['graphic_design_interest'],
}

export default function WizardForm() {
    const navigate = useNavigate()
    const { language } = useLanguage()
    const ar = language === 'ar'
    const { userProfile, completeProfile, setIsProfileComplete } = useOnboarding()

    const [currentStep, setCurrentStep] = useState(1)
    const totalSteps = 4

    // The student's major: one key from the shared list (utils/studentOptions), saved as PATCH /profile { major }
    const [selectedMajor, setSelectedMajor] = useState(userProfile?.major || '')
    const [selectedCity, setSelectedCity] = useState(userProfile?.city || '')
    // The city list is a custom dropdown (a native <select> opens upwards when the field is low on the screen).
    const [cityOpen, setCityOpen] = useState(false)
    const cityBoxRef = useRef(null)
    useEffect(() => {
        if (!cityOpen) return undefined
        const close = (e) => { if (cityBoxRef.current && !cityBoxRef.current.contains(e.target)) setCityOpen(false) }
        document.addEventListener('mousedown', close)
        return () => document.removeEventListener('mousedown', close)
    }, [cityOpen])
    // Only when the major is "Other": search the detailed specializations list and use one as the title.
    const [otherSearch, setOtherSearch] = useState(userProfile?.major === 'other' ? (userProfile?.headline || '') : '')
    const otherQuery = otherSearch.trim().toLowerCase()
    const otherMatches = otherQuery ? searchSpecializations(otherSearch) : []

    // Experience already saved on the account. PATCH /profile replaces the whole list, so the
    // wizard starts from it, and skipping the step keeps it instead of sending an empty list.
    const [savedExperience] = useState(() => (Array.isArray(userProfile?.experience) ? userProfile.experience : []).map((e) => ({
        title: e.title || '',
        org: e.organization ?? e.org ?? '',
        period: e.period || '',
        desc: e.description ?? e.desc ?? '',
    })))

    // Form inputs state
    const [formData, setFormData] = useState({
        name: userProfile?.fullName || '',
        headline: userProfile?.headline || userProfile?.education || '',
        location: userProfile?.location || '',
        about: userProfile?.about || '',
        skills: userProfile?.skills && userProfile.skills.length > 0
            ? userProfile.skills
            : [],
        interests: userProfile?.interests && userProfile.interests.length > 0
            ? userProfile.interests
            : [],
        experience: savedExperience.length ? savedExperience : [
            {
                title: '',
                org: '',
                period: '',
                desc: '',
            },
        ],
        projects: [
            {
                title: '',
                context: '',
                desc: '',
            },
        ],
    })

    const [customSkillInput, setCustomSkillInput] = useState('')
    const [skillSearch, setSkillSearch] = useState('')
    const [customInterestInput, setCustomInterestInput] = useState('')
    const [interestSearch, setInterestSearch] = useState('')
    const [isSaving, setIsSaving] = useState(false)
    const [isUnlocking, setIsUnlocking] = useState(false)

    // Skills filtered by the search query (flat list); grouped by category when no search is active
    const normalizedSkillSearch = skillSearch.trim().toLowerCase()
    const filteredSkillsFlat = normalizedSkillSearch
        ? ALL_SKILLS.filter((s) => s.label.toLowerCase().includes(normalizedSkillSearch))
        : null

    // Interests filtered by the search query (flat list); grouped by category when no search is active
    const normalizedInterestSearch = interestSearch.trim().toLowerCase()
    const filteredInterestsFlat = normalizedInterestSearch
        ? ALL_INTERESTS.filter(
              (i) => i.en.toLowerCase().includes(normalizedInterestSearch) || i.ar.includes(interestSearch.trim())
          )
        : null

    // Smart suggestions: interests related to the specializations & skills already picked in Steps 1-2,
    // excluding whatever the user already selected as an interest.
    const suggestedInterestIds = new Set()
    ;(MAJOR_TO_INTERESTS[selectedMajor] || []).forEach((interestId) => suggestedInterestIds.add(interestId))
    formData.skills.forEach((skill) => {
        (SKILL_TO_INTERESTS[skill] || []).forEach((interestId) => suggestedInterestIds.add(interestId))
    })
    const currentInterestLabels = new Set(formData.interests || [])
    const suggestedInterests = ALL_INTERESTS
        .filter((i) => suggestedInterestIds.has(i.id))
        .filter((i) => !currentInterestLabels.has(ar ? i.ar : i.en))
        .slice(0, 6)

    // Validation rules
    // One question only: the specialization. It is saved as the major, and its name is also saved as the
    // profile headline (the API needs a headline to mark the profile complete). For "Other" it is the
    // field the student typed / picked in the search.
    const majorItem = MAJORS.find((m) => m.key === selectedMajor)
    const derivedHeadline = selectedMajor === 'other'
        ? otherSearch.trim().slice(0, 100)
        : (majorItem ? (ar ? majorItem.ar : majorItem.en) : '')
    // Specialization and city are required (organizers' reports group students by major and city).
    const isStep1Valid = Boolean(derivedHeadline) && Boolean(selectedCity)
    const isStep2Valid = Boolean(formData.skills && formData.skills.length > 0)

    // Pick (or un-pick) the major. The title stays the student's own text (a major isn't a job title).
    const handleSelectMajor = (major) => {
        setSelectedMajor((prev) => (prev === major.key ? '' : major.key))
    }

    // Toggle skills
    const toggleSkill = (skill) => {
        if (formData.skills.includes(skill)) {
            setFormData((prev) => ({
                ...prev,
                skills: prev.skills.filter((s) => s !== skill),
            }))
        } else {
            setFormData((prev) => ({
                ...prev,
                skills: [...prev.skills, skill],
            }))
        }
    }

    const handleAddCustomSkill = (e) => {
        e?.preventDefault()
        const trimmed = customSkillInput.trim()
        if (trimmed && !formData.skills.includes(trimmed)) {
            setFormData((prev) => ({
                ...prev,
                skills: [...prev.skills, trimmed],
            }))
            setCustomSkillInput('')
        }
    }

    // Interest handlers (for Step 4)
    const toggleInterest = (interestName) => {
        setFormData((prev) => {
            const currentInterests = prev.interests || []
            if (currentInterests.includes(interestName)) {
                return {
                    ...prev,
                    interests: currentInterests.filter((item) => item !== interestName),
                }
            } else {
                return {
                    ...prev,
                    interests: [...currentInterests, interestName],
                }
            }
        })
    }

    const handleAddCustomInterest = (e) => {
        e?.preventDefault()
        const trimmed = customInterestInput.trim()
        if (trimmed && !(formData.interests || []).includes(trimmed)) {
            setFormData((prev) => ({
                ...prev,
                interests: [...(prev.interests || []), trimmed],
            }))
            setCustomInterestInput('')
        }
    }

    // Experience handlers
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

    // Projects handlers (optional)
    const handleUpdateProject = (index, field, value) => {
        setFormData((prev) => {
            const next = [...prev.projects]
            next[index] = { ...next[index], [field]: value }
            return { ...prev, projects: next }
        })
    }

    // Navigation
    const handleNext = () => {
        if (currentStep === 1 && !isStep1Valid) return
        if (currentStep === 2 && !isStep2Valid) return

        if (currentStep < totalSteps) {
            setCurrentStep((prev) => prev + 1)
        } else {
            handleFinish()
        }
    }

    const handleBack = () => {
        if (currentStep > 1) {
            setCurrentStep((prev) => prev - 1)
        } else {
            setIsProfileComplete(false)
            navigate('/app')
        }
    }

    // Optional Step 3 Skip handler
    const handleSkipExperience = () => {
        setFormData((prev) => ({ ...prev, experience: savedExperience }))
        setCurrentStep(4)
    }

    // Optional Step 4 Skip handler (immediately submits form)
    const handleSkipInterests = () => {
        handleFinish()
    }

    // Form Submission: Only sends fields the user actually provided
    const handleFinish = (overrideProjects) => {
        setIsSaving(true)
        setIsUnlocking(true)

        // Only include experience entries with an actual title
        const cleanExperience = (formData.experience || [])
            .map((e) => ({
                title: (e.title || '').trim(),
                org: (e.org || '').trim(),
                period: (e.period || '').trim(),
                desc: (e.desc || '').trim(),
            }))
            .filter((e) => e.title)

        // Only include projects with an actual title
        const targetProjects = overrideProjects !== undefined ? overrideProjects : formData.projects
        const cleanProjects = (targetProjects || [])
            .map((p) => ({
                title: (p.title || '').trim(),
                context: (p.context || '').trim(),
                desc: (p.desc || '').trim(),
            }))
            .filter((p) => p.title)

        setTimeout(async () => {
            const saved = await completeProfile({
                // An emptied name keeps the account's name (toApiProfile skips a blank one).
                name: (formData.name || '').trim(),
                fullName: (formData.name || '').trim(),
                headline: derivedHeadline,
                education: derivedHeadline,
                ...(selectedMajor ? { major: selectedMajor } : {}),
                ...(selectedCity ? { city: selectedCity } : {}),
                // Left empty when skipped: the profile builds it in the current language (utils/autoAbout).
                about: (formData.about || '').trim(),
                skills: formData.skills,
                interests: formData.interests || [],
                experience: cleanExperience,
                projects: cleanProjects,
                setupMethod: 'wizard',
            })
            setIsSaving(false)
            if (saved) navigate('/app')
            else setIsUnlocking(false)
        }, 1400)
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
                                ? 'يقوم الذكاء الاصطناعي الآن بفتح الفعاليات والهاكاثونات المطابقة لمهاراتك وتخصصك...'
                                : 'AI matching engine has unlocked opportunities tailored specifically to your profile!'}
                        </p>
                        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[color:var(--accent)]/20 text-[color:var(--accent)] text-xs font-semibold mt-2">
                            <span className="material-symbols-outlined text-[16px] animate-spin">sync</span>
                            <span>{ar ? 'جاري فتح التوصيات...' : 'Opening Recommended For You...'}</span>
                        </div>
                    </div>
                </div>
            )}

            {/* Top Navigation Bar with Step Count */}
            <div className="max-w-5xl w-full mx-auto pb-4 border-b border-black/10 dark:border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                    <button
                        type="button"
                        onClick={handleBack}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/[0.03] dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 text-gray-700 dark:text-gray-300 hover:text-[#0E1116] dark:hover:text-white transition-all text-xs font-semibold cursor-pointer border border-black/10 dark:border-white/10"
                        title={ar ? 'رجوع' : 'Back'}
                        aria-label={ar ? 'رجوع' : 'Back'}
                    >
                        <span className="material-symbols-outlined text-[18px]">
                            {ar ? 'arrow_forward' : 'arrow_back'}
                        </span>
                        <span>{ar ? 'رجوع' : 'Back'}</span>
                    </button>

                    <div className="text-center">
                        <h1 className="text-base font-bold text-[#0E1116] dark:text-white">
                            {ar ? 'الاستبيان السريع' : 'Quick Questionnaire'}
                        </h1>
                        <span className="text-xs text-[color:var(--accent-dark)] dark:text-[color:var(--accent-light)] font-semibold">
                            {ar
                                ? `الخطوة ${currentStep} من ${totalSteps}${currentStep >= 3 ? ' (اختياري)' : ' (إلزامي)'}`
                                : `Step ${currentStep} of ${totalSteps}${currentStep >= 3 ? ' (Optional)' : ' (Mandatory)'}`}
                        </span>
                    </div>

                    <div className="w-16 flex justify-end">
                        {/* Step 1 & 2 are strictly mandatory: NO skip button rendered */}
                        {currentStep === 3 && (
                            <button
                                type="button"
                                onClick={handleSkipExperience}
                                className="text-xs text-gray-500 dark:text-gray-400 hover:text-[color:var(--accent-light)] underline underline-offset-2 transition-colors cursor-pointer"
                            >
                                {ar ? 'تخطي' : 'Skip'}
                            </button>
                        )}
                        {currentStep === 4 && (
                            <button
                                type="button"
                                onClick={handleSkipInterests}
                                className="text-xs text-gray-500 dark:text-gray-400 hover:text-[color:var(--accent-light)] underline underline-offset-2 transition-colors cursor-pointer"
                            >
                                {ar ? 'تخطي' : 'Skip'}
                            </button>
                        )}
                    </div>
                </div>

                {/* Progress Bar */}
                <div className="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                    <div
                        className="h-full bg-gradient-to-r from-[color:var(--accent)] to-[color:var(--accent-light)] transition-all duration-300 rounded-full"
                        style={{ width: `${(currentStep / totalSteps) * 100}%` }}
                    />
                </div>
            </div>

            {/* Step Content Container (Spacious Full Width) */}
            <motion.div
                key={currentStep}
                initial={{ opacity: 0, x: ar ? -18 : 18 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="max-w-5xl w-full mx-auto my-auto py-6"
            >
                {/* STEP 1 (MANDATORY): Basic Info (Title/Headline & Location) */}
                {currentStep === 1 && (
                    <div className="space-y-6 animate-in fade-in">
                        <div className="space-y-1">
                            <div className="inline-flex items-center gap-1.5 text-xs text-[color:var(--accent-dark)] dark:text-[color:var(--accent-light)] font-bold">
                                <span className="material-symbols-outlined text-[14px]">school</span>
                                <span>{ar ? '1. المعلومات الأساسية (إلزامي)' : '1. Basic Info (Mandatory)'}</span>
                            </div>
                            <h2 className="text-xl sm:text-2xl font-black text-[#0E1116] dark:text-white">
                                {ar ? 'شو تخصصك؟' : 'What is your specialization?'}
                            </h2>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                {ar
                                    ? 'اختر تخصصك من القائمة'
                                    : 'Pick your specialization from the list.'}
                            </p>
                        </div>

                        {/* Major: one of the platform's fixed majors (same list as the profile page) */}
                        <div className="space-y-2 pt-1">
                            <div className="space-y-0.5">
                                <p className="text-xs font-bold text-[#0E1116] dark:text-white">
                                    {ar ? 'اختر تخصصك' : 'Choose your specialization'}
                                </p>
                                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                                    {ar ? 'اختر التخصص الأقرب لك، وبيظهر بالخانة تحت' : 'Pick the closest one; it shows in the field below.'}
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {MAJORS.map((major) => {
                                    const isSelected = selectedMajor === major.key
                                    return (
                                        <button
                                            key={major.key}
                                            type="button"
                                            role="radio"
                                            aria-checked={isSelected}
                                            onClick={() => handleSelectMajor(major)}
                                            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer border ${
                                                isSelected
                                                    ? 'bg-[color:var(--accent)] text-white border-[color:var(--accent)] shadow-sm scale-105'
                                                    : 'bg-[#F7F6F3] dark:bg-slate-900 text-gray-700 dark:text-gray-300 border-black/15 dark:border-white/15 hover:border-black/30 dark:hover:border-white/30'
                                            }`}
                                        >
                                            {isSelected && <span className="me-1 font-bold">✔</span>}
                                            <span>{ar ? major.ar : major.en}</span>
                                        </button>
                                    )
                                })}
                            </div>

                        </div>

                        {/* Personal details: two even columns, required fields marked with * */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-x-4 gap-y-4 pt-5 border-t border-black/10 dark:border-white/10">
                            <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-gray-700 dark:text-gray-300" htmlFor="wizard-name">
                                    {ar ? 'الاسم' : 'Name'}
                                </label>
                                <input
                                    id="wizard-name"
                                    type="text"
                                    value={formData.name}
                                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                    maxLength={60}
                                    className="w-full py-2.5 px-3.5 rounded-xl bg-[#F7F6F3] dark:bg-slate-900 border text-[#0E1116] dark:text-white text-xs focus:outline-none transition-colors border-black/15 dark:border-white/15 focus:border-[color:var(--accent)]"
                                    placeholder={ar ? 'اسمك الكامل' : 'Your full name'}
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-gray-700 dark:text-gray-300" htmlFor="wizard-city">
                                    {ar ? 'المدينة *' : 'City *'}
                                </label>
                                <div className="relative" ref={cityBoxRef}>
                                    <button
                                        id="wizard-city"
                                        type="button"
                                        aria-haspopup="listbox"
                                        aria-expanded={cityOpen}
                                        onClick={() => setCityOpen((o) => !o)}
                                        className="w-full flex items-center justify-between gap-2 py-2.5 px-3.5 rounded-xl bg-[#F7F6F3] dark:bg-slate-900 border text-xs focus:outline-none transition-colors border-black/15 dark:border-white/15 focus:border-[color:var(--accent)] cursor-pointer"
                                    >
                                        <span className={selectedCity ? 'text-[#0E1116] dark:text-white' : 'text-gray-400'}>
                                            {selectedCity
                                                ? (() => { const c = CITIES.find((x) => x.key === selectedCity); return c ? (ar ? c.ar : c.en) : '' })()
                                                : (ar ? 'اختر المدينة' : 'Select your city')}
                                        </span>
                                        <span className="material-symbols-outlined text-[18px] text-gray-500">{cityOpen ? 'expand_less' : 'expand_more'}</span>
                                    </button>
                                    {cityOpen && (
                                        <ul
                                            role="listbox"
                                            className="absolute top-full mt-1 start-0 end-0 z-30 max-h-56 overflow-y-auto rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-slate-900 shadow-lg py-1"
                                        >
                                            {CITIES.map((c) => (
                                                <li
                                                    key={c.key}
                                                    role="option"
                                                    aria-selected={selectedCity === c.key}
                                                    onClick={() => { setSelectedCity(c.key); setCityOpen(false) }}
                                                    className={`px-3.5 py-2 text-xs cursor-pointer hover:bg-[color:var(--accent)]/10 ${selectedCity === c.key ? 'font-bold text-[color:var(--accent-dark)] dark:text-[color:var(--accent-light)]' : 'text-[#0E1116] dark:text-white'}`}
                                                >
                                                    {ar ? c.ar : c.en}
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-gray-700 dark:text-gray-300" htmlFor="wizard-specialization">
                                    {ar ? 'التخصص *' : 'Specialization *'}
                                </label>
                                <input
                                    id="wizard-specialization"
                                    type="text"
                                    value={derivedHeadline}
                                    readOnly={selectedMajor !== 'other'}
                                    onChange={(e) => setOtherSearch(e.target.value)}
                                    maxLength={100}
                                    className={`w-full py-2.5 px-3.5 rounded-xl bg-[#F7F6F3] dark:bg-slate-900 border text-[#0E1116] dark:text-white text-xs focus:outline-none transition-colors ${selectedMajor !== 'other' ? 'cursor-default' : ''} ${!derivedHeadline ? 'border-red-500/50 focus:border-red-500' : 'border-black/15 dark:border-white/15 focus:border-[color:var(--accent)]'}`}
                                    placeholder={selectedMajor === 'other'
                                        ? (ar ? 'اكتب تخصصك (مثال: طب، تسويق، أمن سيبراني)' : 'Type your field (e.g. Medicine, Marketing, Cybersecurity)')
                                        : (ar ? 'اختر التخصص من الأعلى' : 'Pick a specialization above')}
                                />
                                {selectedMajor === 'other' && (
                                    <div className="space-y-2">
                                    {otherQuery && (otherMatches.length > 0 ? (
                                        <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto rounded-xl border border-black/10 dark:border-white/10 bg-white/60 dark:bg-white/5 p-3">
                                            {otherMatches.map((spec) => {
                                                const label = ar ? spec.ar : spec.en
                                                const isPicked = otherSearch.trim() === label
                                                return (
                                                    <button
                                                        key={spec.id}
                                                        type="button"
                                                        onClick={() => setOtherSearch(label)}
                                                        className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer border ${
                                                            isPicked
                                                                ? 'bg-[color:var(--accent)] text-white border-[color:var(--accent)] shadow-sm'
                                                                : 'bg-[#F7F6F3] dark:bg-slate-900 text-gray-700 dark:text-gray-300 border-black/15 dark:border-white/15 hover:border-black/30 dark:hover:border-white/30'
                                                        }`}
                                                    >
                                                        {label}
                                                    </button>
                                                )
                                            })}
                                        </div>
                                    ) : (
                                        <p className="text-xs text-gray-500 italic py-1">
                                            {ar ? 'لا يوجد تخصص مطابق، اكتب تخصصك في خانة التخصص' : 'No match. Keep what you typed as your specialization.'}
                                        </p>
                                    ))}
                                    </div>
                                )}
                            </div>

                        </div>

                        {!isStep1Valid && (
                            <p className="text-[11px] text-red-400 flex items-center gap-1">
                                <span className="material-symbols-outlined text-[13px]">info</span>
                                <span>{ar ? 'التخصص والمدينة مطلوبان للمتابعة' : 'Specialization and city are required to continue'}</span>
                            </p>
                        )}
                    </div>
                )}

                {/* STEP 2 (MANDATORY): Skills (At least 1 skill required) */}
                {currentStep === 2 && (
                    <div className="space-y-4 animate-in fade-in">
                        <div className="space-y-1">
                            <div className="inline-flex items-center gap-1.5 text-xs text-[color:var(--accent-dark)] dark:text-[color:var(--accent-light)] font-bold">
                                <span className="material-symbols-outlined text-[14px]">psychology</span>
                                <span>{ar ? '2. المهارات التقنية (إلزامي)' : '2. Skills (Mandatory)'}</span>
                            </div>
                            <h2 className="text-xl sm:text-2xl font-black text-[#0E1116] dark:text-white">
                                {ar ? 'حدد مهاراتك وتقنياتك' : 'Select your skills & tools'}
                            </h2>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                {ar
                                    ? 'يجب اختيار مهارة واحدة على الأقل للمتابعة وحساب نسبة المطابقة بالذكاء الاصطناعي'
                                    : 'At least one skill must be selected for the AI matcher to work.'}
                            </p>
                        </div>

                        {/* Searchable, Categorized Skills Multi-select */}
                        <div className="space-y-2 pt-1">
                            {/* Search box to filter the full skills list */}
                            <div className="relative">
                                <span className="material-symbols-outlined absolute top-1/2 -translate-y-1/2 left-3 rtl:left-auto rtl:right-3 text-[18px] text-gray-400">
                                    search
                                </span>
                                <input
                                    type="text"
                                    value={skillSearch}
                                    onChange={(e) => setSkillSearch(e.target.value)}
                                    placeholder={ar ? 'ابحث عن مهارة (مثال: Python، Figma، Docker)...' : 'Search skills (e.g. Python, Figma, Docker)...'}
                                    className="w-full py-2.5 pl-10 pr-3.5 rtl:pl-3.5 rtl:pr-10 rounded-xl bg-[#F7F6F3] dark:bg-slate-900 border border-black/15 dark:border-white/15 focus:border-[color:var(--accent)] text-[#0E1116] dark:text-white text-xs focus:outline-none"
                                />
                            </div>

                            <div className="max-h-56 overflow-y-auto pe-1 space-y-3">
                                {filteredSkillsFlat ? (
                                    filteredSkillsFlat.length > 0 ? (
                                        <div className="flex flex-wrap gap-2">
                                            {filteredSkillsFlat.map((skill) => {
                                                const isSelected = formData.skills.includes(skill.label)
                                                return (
                                                    <button
                                                        key={skill.id}
                                                        type="button"
                                                        onClick={() => toggleSkill(skill.label)}
                                                        className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer border ${
                                                            isSelected
                                                                ? 'bg-[color:var(--accent)] text-white border-[color:var(--accent)] shadow-sm scale-105'
                                                                : 'bg-[#F7F6F3] dark:bg-slate-900 text-gray-700 dark:text-gray-300 border-black/15 dark:border-white/15 hover:border-black/30 dark:hover:border-white/30'
                                                        }`}
                                                    >
                                                        {isSelected && <span className="me-1 font-bold">✔</span>}
                                                        <span>{skill.label}</span>
                                                    </button>
                                                )
                                            })}
                                        </div>
                                    ) : (
                                        <p className="text-xs text-gray-500 italic py-1">
                                            {ar ? 'لا توجد مهارة مطابقة لبحثك' : 'No skill matches your search'}
                                        </p>
                                    )
                                ) : (
                                    SKILL_CATEGORIES.map((category) => (
                                        <div key={category.id} className="space-y-1.5">
                                            <p className={`text-[11px] font-bold text-gray-500 dark:text-gray-400 tracking-wide ${ar ? '' : 'uppercase'}`}>
                                                {ar ? category.ar : category.en}
                                            </p>
                                            <div className="flex flex-wrap gap-2">
                                                {category.skills.map((skill) => {
                                                    const isSelected = formData.skills.includes(skill)
                                                    return (
                                                        <button
                                                            key={skill}
                                                            type="button"
                                                            onClick={() => toggleSkill(skill)}
                                                            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer border ${
                                                                isSelected
                                                                    ? 'bg-[color:var(--accent)] text-white border-[color:var(--accent)] shadow-sm scale-105'
                                                                    : 'bg-[#F7F6F3] dark:bg-slate-900 text-gray-700 dark:text-gray-300 border-black/15 dark:border-white/15 hover:border-black/30 dark:hover:border-white/30'
                                                            }`}
                                                        >
                                                            {isSelected && <span className="me-1 font-bold">✔</span>}
                                                            <span>{skill}</span>
                                                        </button>
                                                    )
                                                })}
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>

                        {/* Selected skills summary */}
                        <div className="p-3 rounded-xl bg-[#F7F6F3] dark:bg-slate-900/60 border border-black/10 dark:border-white/10 space-y-2">
                            <div className="flex justify-between items-center text-[11px] text-gray-500 dark:text-gray-400">
                                <span>{ar ? 'المهارات المحددة في ملفك:' : 'Selected Skills:'}</span>
                                <span className={formData.skills.length > 0 ? 'text-[color:var(--accent-dark)] dark:text-[color:var(--accent-light)] font-bold' : 'text-red-400 font-bold'}>
                                    {formData.skills.length} {formData.skills.length === 0 && (ar ? '(اختر مهارة واحدة على الأقل)' : '(pick at least 1)')}
                                </span>
                            </div>
                            {formData.skills.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                    {formData.skills.map((skill) => (
                                        <span
                                            key={skill}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[color:var(--accent)]/20 text-[color:var(--accent-dark)] dark:text-[color:var(--accent-light)] text-[11px] font-semibold border border-[color:var(--accent)]/30"
                                        >
                                            <span>{skill}</span>
                                            <button
                                                type="button"
                                                onClick={() => toggleSkill(skill)}
                                                className="hover:text-[#0E1116] dark:hover:text-white cursor-pointer ms-1"
                                                aria-label={ar ? `حذف ${skill}` : `Remove ${skill}`}
                                            >
                                                ×
                                            </button>
                                        </span>
                                    ))}
                                </div>
                            ) : (
                                <p className="text-xs text-gray-500 italic">
                                    {ar ? 'لم يتم تحديد أي مهارة بعد' : 'No skills selected yet'}
                                </p>
                            )}
                        </div>

                        {/* Custom skill adder */}
                        <form onSubmit={handleAddCustomSkill} className="flex gap-2">
                            <input
                                type="text"
                                value={customSkillInput}
                                onChange={(e) => setCustomSkillInput(e.target.value)}
                                placeholder={ar ? 'إضافة مهارة أخرى (مثال: Flutter, AWS)...' : 'Add another skill (e.g. Flutter, AWS)...'}
                                className="flex-1 py-2 px-3 text-xs rounded-xl bg-[#F7F6F3] dark:bg-slate-900 border border-black/15 dark:border-white/15 focus:border-[color:var(--accent)] text-[#0E1116] dark:text-white focus:outline-none"
                            />
                            <button
                                type="submit"
                                className="px-3.5 py-2 text-xs rounded-xl bg-black/10 dark:bg-white/10 hover:bg-[color:var(--accent)] text-[#0E1116] dark:text-white hover:text-white font-bold transition-colors cursor-pointer"
                            >
                                {ar ? 'إضافة' : 'Add'}
                            </button>
                        </form>
                    </div>
                )}

                {/* STEP 3 (OPTIONAL): Experience */}
                {currentStep === 3 && (
                    <div className="space-y-4 animate-in fade-in">
                        <div className="space-y-1">
                            <div className="flex justify-between items-center">
                                <div className="inline-flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400 font-bold">
                                    <span className="material-symbols-outlined text-[14px]">work</span>
                                    <span>{ar ? '3. الخبرات (اختياري)' : '3. Experience (Optional)'}</span>
                                </div>
                                <span className="text-[11px] px-2 py-0.5 rounded-md bg-black/10 dark:bg-white/10 text-gray-700 dark:text-gray-300 font-semibold">
                                    {ar ? 'اختياري' : 'Optional'}
                                </span>
                            </div>
                            <h2 className="text-xl sm:text-2xl font-black text-[#0E1116] dark:text-white">
                                {ar ? 'هل لديك خبرات سابقة أو تدريب؟' : 'Any prior experience or internships?'}
                            </h2>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                {ar
                                    ? 'يمكنك ملء بيانات خبراتك، أو الضغط على "تخطي هذه الخطوة" والمتابعة بدون خبرة'
                                    : 'You can fill in your experience, or click "Skip this step" to proceed without it.'}
                            </p>
                        </div>

                        <div className="space-y-3 max-h-[300px] overflow-y-auto pe-1">
                            {formData.experience.map((exp, index) => (
                                <div
                                    key={index}
                                    className="p-3.5 rounded-xl bg-[#ffffff] dark:bg-slate-950 border border-black/10 dark:border-white/10 space-y-2.5 relative"
                                >
                                    <div className="flex justify-between items-center">
                                        <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400">
                                            {ar ? `خبرة #${index + 1}` : `Experience #${index + 1}`}
                                        </span>
                                        {formData.experience.length > 1 && (
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveExperience(index)}
                                                className="text-gray-500 dark:text-gray-400 hover:text-red-400 transition-colors cursor-pointer"
                                                title={ar ? 'حذف' : 'Remove'}
                                            >
                                                <span className="material-symbols-outlined text-[16px]">delete</span>
                                            </button>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        <input
                                            type="text"
                                            value={exp.title}
                                            onChange={(e) => handleUpdateExperience(index, 'title', e.target.value)}
                                            placeholder={ar ? 'المسمى (مثال: متدرب برمجيات)' : 'Role Title (e.g. Software Intern)'}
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
                                        placeholder={ar ? 'الفترة (مثال: صيف 2024 • 3 أشهر)' : 'Period (e.g. Summer 2024)'}
                                        className="w-full py-2 px-3 text-xs rounded-lg bg-[#F7F6F3] dark:bg-slate-900 border border-black/15 dark:border-white/15 focus:border-[color:var(--accent)] text-[#0E1116] dark:text-white focus:outline-none"
                                    />

                                    <textarea
                                        rows={2}
                                        value={exp.desc}
                                        onChange={(e) => handleUpdateExperience(index, 'desc', e.target.value)}
                                        placeholder={ar ? 'وصف مختصر للمهام والإنجازات...' : 'Short description...'}
                                        className="w-full py-2 px-3 text-xs rounded-lg bg-[#F7F6F3] dark:bg-slate-900 border border-black/15 dark:border-white/15 focus:border-[color:var(--accent)] text-[#0E1116] dark:text-white focus:outline-none leading-relaxed"
                                    />
                                </div>
                            ))}
                        </div>

                        <button
                            type="button"
                            onClick={handleAddExperience}
                            className="inline-flex items-center gap-1 text-xs text-[color:var(--accent-dark)] dark:text-[color:var(--accent-light)] hover:text-[color:var(--accent)] font-bold cursor-pointer"
                        >
                            <span className="material-symbols-outlined text-[16px]">add_circle</span>
                            <span>{ar ? 'إضافة خبرة أخرى' : 'Add another experience'}</span>
                        </button>
                    </div>
                )}

                {/* STEP 4 (OPTIONAL): Interests & Learning Aspirations (Replaces daunting mandatory projects for beginners) */}
                {currentStep === 4 && (
                    <div className="space-y-4 animate-in fade-in">
                        <div className="space-y-1">
                            <div className="flex justify-between items-center">
                                <div className="inline-flex items-center gap-1.5 text-xs text-[color:var(--accent-dark)] dark:text-[color:var(--accent-light)] font-bold">
                                    <span className="material-symbols-outlined text-[14px]">local_fire_department</span>
                                    <span>{ar ? '4. مجالات الاهتمام والشغف' : '4. Areas of Interest & Goals'}</span>
                                </div>
                                <span className="text-[11px] px-2 py-0.5 rounded-md bg-black/10 dark:bg-white/10 text-gray-700 dark:text-gray-300 font-semibold">
                                    {ar ? 'اختياري' : 'Optional'}
                                </span>
                            </div>
                            <h2 className="text-xl sm:text-2xl font-black text-[#0E1116] dark:text-white">
                                {ar ? 'شو المجالات اللي حابب تستكشفها وتتعلمها؟' : 'What topics are you eager to explore?'}
                            </h2>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                {ar
                                    ? 'اختر مجالات اهتمامك وشغفك لنرشح لك ورش العمل، الهاكاثونات، والمسابقات الأنسب لمستواك.'
                                    : 'Select topics you want to explore so AI recommends relevant workshops, student hackathons, and learning sprints.'}
                            </p>
                        </div>

                        {/* Smart Suggestions - Based on the specializations & skills picked earlier */}
                        {suggestedInterests.length > 0 && (
                            <div className="space-y-1.5 p-3 rounded-xl bg-[color:var(--accent)]/5 border border-[color:var(--accent)]/20">
                                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[color:var(--accent-dark)] dark:text-[color:var(--accent-light)]">
                                    <span className="material-symbols-outlined text-[15px]">auto_awesome</span>
                                    <span>{ar ? 'مقترح لك بناءً على تخصصك ومهاراتك' : 'Suggested for you based on your specialization & skills'}</span>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {suggestedInterests.map((item) => {
                                        const label = ar ? item.ar : item.en
                                        return (
                                            <button
                                                key={item.id}
                                                type="button"
                                                onClick={() => toggleInterest(label)}
                                                className="px-3 py-1.5 rounded-full text-xs font-semibold border border-[color:var(--accent)]/40 bg-white dark:bg-slate-900 text-[color:var(--accent-dark)] dark:text-[color:var(--accent-light)] hover:bg-[color:var(--accent)] hover:text-white hover:border-[color:var(--accent)] transition-all cursor-pointer flex items-center gap-1"
                                            >
                                                <span className="material-symbols-outlined text-[14px]">add</span>
                                                <span>{label}</span>
                                            </button>
                                        )
                                    })}
                                </div>
                            </div>
                        )}

                        {/* Search box to filter the full interests list */}
                        <div className="relative pt-1">
                            <span className="material-symbols-outlined absolute top-1/2 -translate-y-1/2 left-3 rtl:left-auto rtl:right-3 text-[18px] text-gray-400">
                                search
                            </span>
                            <input
                                type="text"
                                value={interestSearch}
                                onChange={(e) => setInterestSearch(e.target.value)}
                                placeholder={ar ? 'ابحث عن مجال اهتمام (مثال: FinTech، استدامة، ألعاب)...' : 'Search interests (e.g. FinTech, Sustainability, Games)...'}
                                className="w-full py-2.5 pl-10 pr-3.5 rtl:pl-3.5 rtl:pr-10 rounded-xl bg-[#F7F6F3] dark:bg-slate-900 border border-black/15 dark:border-white/15 focus:border-[color:var(--accent)] text-[#0E1116] dark:text-white text-xs focus:outline-none"
                            />
                        </div>

                        {/* Interactive Interests Grid - Grouped by category, or flat when searching */}
                        <div className="max-h-72 overflow-y-auto pe-1 space-y-4">
                            {filteredInterestsFlat ? (
                                filteredInterestsFlat.length > 0 ? (
                                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                                        {filteredInterestsFlat.map((item) => {
                                            const label = ar ? item.ar : item.en
                                            const isSelected = (formData.interests || []).includes(label)
                                            return (
                                                <button
                                                    key={item.id}
                                                    type="button"
                                                    onClick={() => toggleInterest(label)}
                                                    className={`p-3 rounded-xl border text-start transition-all cursor-pointer flex items-center gap-2.5 ${
                                                        isSelected
                                                            ? 'bg-[color:var(--accent)]/20 border-[color:var(--accent)] text-[#0E1116] dark:text-white shadow-[0_0_15px_rgb(var(--accent-rgb)/0.25)] ring-1 ring-[color:var(--accent)]'
                                                            : 'bg-[#ffffff] dark:bg-slate-900/80 border-black/10 dark:border-white/10 hover:border-black/25 dark:hover:border-white/25 text-gray-700 dark:text-gray-300 hover:bg-[#FFF5F2] dark:hover:bg-slate-900'
                                                    }`}
                                                >
                                                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                                        isSelected ? 'bg-[color:var(--accent)] text-white' : 'bg-black/[0.03] dark:bg-white/5 text-gray-500 dark:text-gray-400'
                                                    }`}>
                                                        <span className="material-symbols-outlined text-[17px]">{item.icon}</span>
                                                    </div>
                                                    <span className="text-xs font-semibold leading-snug line-clamp-2">
                                                        {label}
                                                    </span>
                                                </button>
                                            )
                                        })}
                                    </div>
                                ) : (
                                    <p className="text-xs text-gray-500 italic py-1">
                                        {ar ? 'لا يوجد مجال مطابق لبحثك' : 'No interest matches your search'}
                                    </p>
                                )
                            ) : (
                                INTEREST_CATEGORIES.map((category) => (
                                    <div key={category.id} className="space-y-1.5">
                                        <p className={`text-[11px] font-bold text-gray-500 dark:text-gray-400 tracking-wide ${ar ? '' : 'uppercase'}`}>
                                            {ar ? category.ar : category.en}
                                        </p>
                                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                                            {category.interests.map((item) => {
                                                const label = ar ? item.ar : item.en
                                                const isSelected = (formData.interests || []).includes(label)
                                                return (
                                                    <button
                                                        key={item.id}
                                                        type="button"
                                                        onClick={() => toggleInterest(label)}
                                                        className={`p-3 rounded-xl border text-start transition-all cursor-pointer flex items-center gap-2.5 ${
                                                            isSelected
                                                                ? 'bg-[color:var(--accent)]/20 border-[color:var(--accent)] text-[#0E1116] dark:text-white shadow-[0_0_15px_rgb(var(--accent-rgb)/0.25)] ring-1 ring-[color:var(--accent)]'
                                                                : 'bg-[#ffffff] dark:bg-slate-900/80 border-black/10 dark:border-white/10 hover:border-black/25 dark:hover:border-white/25 text-gray-700 dark:text-gray-300 hover:bg-[#FFF5F2] dark:hover:bg-slate-900'
                                                        }`}
                                                    >
                                                        <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                                            isSelected ? 'bg-[color:var(--accent)] text-white' : 'bg-black/[0.03] dark:bg-white/5 text-gray-500 dark:text-gray-400'
                                                        }`}>
                                                            <span className="material-symbols-outlined text-[17px]">{item.icon}</span>
                                                        </div>
                                                        <span className="text-xs font-semibold leading-snug line-clamp-2">
                                                            {label}
                                                        </span>
                                                    </button>
                                                )
                                            })}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>

                        {/* Selected interests summary */}
                        <div className="p-3 rounded-xl bg-[#F7F6F3] dark:bg-slate-900/60 border border-black/10 dark:border-white/10 space-y-2">
                            <div className="flex justify-between items-center text-[11px] text-gray-500 dark:text-gray-400">
                                <span>{ar ? 'المجالات المحددة في ملفك:' : 'Selected Interests:'}</span>
                                <span className="text-[color:var(--accent-dark)] dark:text-[color:var(--accent-light)] font-bold">
                                    {(formData.interests || []).length}
                                </span>
                            </div>
                            {(formData.interests || []).length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                    {formData.interests.map((interest) => (
                                        <span
                                            key={interest}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[color:var(--accent)]/20 text-[color:var(--accent-dark)] dark:text-[color:var(--accent-light)] text-[11px] font-semibold border border-[color:var(--accent)]/30"
                                        >
                                            <span>{interest}</span>
                                            <button
                                                type="button"
                                                onClick={() => toggleInterest(interest)}
                                                className="hover:text-[#0E1116] dark:hover:text-white cursor-pointer ms-1"
                                                aria-label={ar ? `حذف ${interest}` : `Remove ${interest}`}
                                            >
                                                ×
                                            </button>
                                        </span>
                                    ))}
                                </div>
                            ) : (
                                <p className="text-xs text-gray-500 italic">
                                    {ar ? 'لم يتم تحديد أي مجال بعد' : 'No interests selected yet'}
                                </p>
                            )}
                        </div>

                        {/* Custom Interest Input */}
                        <form onSubmit={handleAddCustomInterest} className="flex gap-2 pt-2 max-w-xl">
                            <input
                                type="text"
                                value={customInterestInput}
                                onChange={(e) => setCustomInterestInput(e.target.value)}
                                placeholder={ar ? 'أضف مجال أو اهتمام آخر...' : 'Add another topic of interest...'}
                                className="flex-1 py-2.5 px-3.5 text-xs rounded-xl bg-[#F7F6F3] dark:bg-slate-900 border border-black/15 dark:border-white/15 focus:border-[color:var(--accent)] text-[#0E1116] dark:text-white focus:outline-none"
                            />
                            <button
                                type="submit"
                                disabled={!customInterestInput.trim()}
                                className="py-2.5 px-4 rounded-xl bg-black/10 dark:bg-white/10 hover:bg-black/15 dark:hover:bg-white/15 disabled:opacity-40 text-xs font-bold text-[#0E1116] dark:text-white transition-colors cursor-pointer"
                            >
                                {ar ? 'إضافة' : 'Add'}
                            </button>
                        </form>

                        {/* Same "About" field as the profile / CV review form */}
                        <div className="space-y-1.5 max-w-2xl">
                            <div className="flex justify-between items-center text-xs text-gray-700 dark:text-gray-300">
                                <label htmlFor="wizard-about" className="font-semibold">
                                    {ar ? 'نبذة عنك (اختياري)' : 'About you (optional)'}
                                </label>
                                <span className="text-[11px] text-gray-500 dark:text-gray-400">{(formData.about || '').length} / 500</span>
                            </div>
                            <textarea
                                id="wizard-about"
                                rows={3}
                                maxLength={500}
                                value={formData.about || ''}
                                onChange={(e) => setFormData({ ...formData, about: e.target.value })}
                                placeholder={ar ? 'اكتب نبذة مختصرة عن اهتماماتك وطموحاتك...' : 'Write a brief introduction about your focus and ambitions...'}
                                className="w-full py-2.5 px-3.5 text-xs rounded-xl bg-[#ffffff] dark:bg-slate-950 border border-black/15 dark:border-white/15 focus:border-[color:var(--accent)] text-[#0E1116] dark:text-white focus:outline-none leading-relaxed"
                            />
                        </div>
                    </div>
                )}
            </motion.div>

            {/* Bottom Actions Bar (Spacious Full Width) */}
            <div className="max-w-5xl w-full mx-auto pt-4 border-t border-black/10 dark:border-white/10">
                <div className="max-w-md mx-auto space-y-2">
                    {currentStep === 1 && (
                        <button
                            type="button"
                            onClick={handleNext}
                            disabled={!isStep1Valid}
                            className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-[color:var(--accent)] to-[color:var(--accent-mid)] hover:from-[color:var(--accent-deep)] hover:to-[color:var(--accent)] disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-sm shadow-[0_0_20px_rgb(var(--accent-rgb)/0.35)] transition-all active:scale-98 flex items-center justify-center gap-2 cursor-pointer"
                        >
                            <span>{ar ? 'متابعة الخطوة التالية' : 'Next'}</span>
                            <span className="material-symbols-outlined text-[18px]">
                                {ar ? 'arrow_back' : 'arrow_forward'}
                            </span>
                        </button>
                    )}

                    {currentStep === 2 && (
                        <button
                            type="button"
                            onClick={handleNext}
                            disabled={!isStep2Valid}
                            className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-[color:var(--accent)] to-[color:var(--accent-mid)] hover:from-[color:var(--accent-deep)] hover:to-[color:var(--accent)] disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-sm shadow-[0_0_20px_rgb(var(--accent-rgb)/0.35)] transition-all active:scale-98 flex items-center justify-center gap-2 cursor-pointer"
                        >
                            <span>{ar ? 'متابعة الخطوة التالية' : 'Next'}</span>
                            <span className="material-symbols-outlined text-[18px]">
                                {ar ? 'arrow_back' : 'arrow_forward'}
                            </span>
                        </button>
                    )}

                    {currentStep === 3 && (
                        <>
                            <button
                                type="button"
                                onClick={handleNext}
                                className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-[color:var(--accent)] to-[color:var(--accent-mid)] hover:from-[color:var(--accent-deep)] hover:to-[color:var(--accent)] text-white font-bold text-sm shadow-[0_0_20px_rgb(var(--accent-rgb)/0.35)] transition-all active:scale-98 flex items-center justify-center gap-2 cursor-pointer"
                            >
                                <span>{ar ? 'متابعة الخطوة التالية' : 'Next'}</span>
                                <span className="material-symbols-outlined text-[18px]">
                                    {ar ? 'arrow_back' : 'arrow_forward'}
                                </span>
                            </button>

                            <button
                                type="button"
                                onClick={handleSkipExperience}
                                className="w-full py-2.5 px-4 rounded-xl text-xs text-gray-500 dark:text-gray-400 hover:text-[#0E1116] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition-colors flex items-center justify-center gap-1 cursor-pointer border border-black/5 dark:border-white/5"
                            >
                                <span className="material-symbols-outlined text-[15px]">fast_forward</span>
                                <span>{ar ? 'تخطي هذه الخطوة' : 'Skip this step'}</span>
                            </button>
                        </>
                    )}

                    {currentStep === 4 && (
                        <>
                            <button
                                type="button"
                                onClick={() => handleFinish()}
                                disabled={isSaving}
                                className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-[color:var(--accent)] to-[color:var(--accent-mid)] hover:from-[color:var(--accent-deep)] hover:to-[color:var(--accent)] text-white font-bold text-sm shadow-[0_0_25px_rgb(var(--accent-rgb)/0.4)] transition-all active:scale-98 flex items-center justify-center gap-2 cursor-pointer"
                            >
                                {isSaving ? (
                                    <>
                                        <span className="material-symbols-outlined text-[18px] animate-spin">
                                            progress_activity
                                        </span>
                                        <span>{ar ? 'جاري الحفظ والتفعيل...' : 'Saving & Entering...'}</span>
                                    </>
                                ) : (
                                    <>
                                        <span className="material-symbols-outlined text-[18px]">
                                            check_circle
                                        </span>
                                        <span>{ar ? 'حفظ والدخول' : 'Save & Enter'}</span>
                                    </>
                                )}
                            </button>

                            <button
                                type="button"
                                onClick={handleSkipInterests}
                                disabled={isSaving}
                                className="w-full py-2.5 px-4 rounded-xl text-xs text-gray-500 dark:text-gray-400 hover:text-[#0E1116] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition-colors flex items-center justify-center gap-1 cursor-pointer border border-black/5 dark:border-white/5"
                            >
                                <span className="material-symbols-outlined text-[15px]">fast_forward</span>
                                <span>{ar ? 'تخطي هذه الخطوة' : 'Skip this step'}</span>
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>
    )
}
