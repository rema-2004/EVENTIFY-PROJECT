import { useState, useEffect, useRef } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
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

const SPECIALIZATION_GROUPS = [
    {
        id: 'it_group',
        ar: 'تكنولوجيا المعلومات',
        en: 'Information Technology',
        items: [
            { id: 'sw_eng', majorKey: 'it', ar: 'هندسة البرمجيات', en: 'Software Engineering' },
            { id: 'cs', majorKey: 'it', ar: 'علم الحاسوب', en: 'Computer Science' },
            { id: 'cis', majorKey: 'it', ar: 'نظم المعلومات الحاسوبية', en: 'Computer Information Systems' },
            { id: 'cyber', majorKey: 'it', ar: 'الأمن السيبراني', en: 'Cybersecurity' },
            { id: 'data_science', majorKey: 'data_ai', ar: 'علم البيانات', en: 'Data Science' },
            { id: 'ai', majorKey: 'data_ai', ar: 'الذكاء الاصطناعي', en: 'Artificial Intelligence' },
            { id: 'networks', majorKey: 'it', ar: 'الشبكات', en: 'Computer Networks' },
        ],
    },
    {
        id: 'eng_group',
        ar: 'الهندسة',
        en: 'Engineering',
        items: [
            { id: 'comp_eng', majorKey: 'engineering', ar: 'هندسة الحاسوب', en: 'Computer Engineering' },
            { id: 'elec_eng', majorKey: 'engineering', ar: 'الهندسة الكهربائية', en: 'Electrical Engineering' },
            { id: 'mech_eng', majorKey: 'engineering', ar: 'الهندسة الميكانيكية', en: 'Mechanical Engineering' },
            { id: 'mecha_eng', majorKey: 'engineering', ar: 'هندسة الميكاترونكس', en: 'Mechatronics Engineering' },
            { id: 'civil_eng', majorKey: 'engineering', ar: 'الهندسة المدنية', en: 'Civil Engineering' },
            { id: 'ind_eng', majorKey: 'engineering', ar: 'الهندسة الصناعية', en: 'Industrial Engineering' },
            { id: 'arch_eng', majorKey: 'engineering', ar: 'الهندسة المعمارية', en: 'Architectural Engineering' },
            { id: 'other_spec', majorKey: 'other', ar: 'تخصص آخر', en: 'Other Specialization' },
        ],
    },
]

const ALL_SPEC_ITEMS = SPECIALIZATION_GROUPS.flatMap((g) => g.items)

function findInitialSpecId(profile) {
    const existingHeadline = String(profile?.headline || '').trim().toLowerCase()
    const match = ALL_SPEC_ITEMS.find(
        (item) => item.ar.toLowerCase() === existingHeadline || item.en.toLowerCase() === existingHeadline,
    )
    if (match) return match.id
    if (profile?.major === 'other') return 'other_spec'
    if (profile?.major) {
        const byMajor = ALL_SPEC_ITEMS.find((item) => item.majorKey === profile.major)
        if (byMajor) return byMajor.id
    }
    return ''
}

const GLASS_CARD =
    'backdrop-blur-md bg-white/75 dark:bg-slate-900/60 border border-black/[0.08] dark:border-white/15 shadow-[0_6px_22px_rgba(14,17,22,0.06)] dark:shadow-[0_8px_28px_rgba(0,0,0,0.36)]'
const GLASS_CARD_HOVER =
    'hover:border-[color:var(--accent)]/60 hover:bg-white/95 dark:hover:bg-slate-800/80 hover:shadow-[0_12px_28px_rgb(var(--accent-rgb)/0.18)] transition-all duration-200'
const GLASS_ACTIVE =
    'backdrop-blur-md bg-[color:var(--accent)]/15 dark:bg-[color:var(--accent)]/25 border-[color:var(--accent)] ring-1 ring-[color:var(--accent)] shadow-[0_10px_26px_rgb(var(--accent-rgb)/0.22)]'

const STEP_VISUAL_META = {
    1: { icon: 'school', ar: 'حدّد مسارك الأكاديمي', en: 'Choose your study track' },
    2: { icon: 'code', ar: 'أبرِز مهاراتك التقنية', en: 'Highlight your core skills' },
    3: { icon: 'work_history', ar: 'شارك خبراتك العملية', en: 'Showcase your experience' },
    4: { icon: 'rocket_launch', ar: 'انطلق نحو الفرص المناسبة', en: 'Unlock tailored opportunities' },
}

function WizardSidebarVisual({ step, ar, reduceMotion }) {
    const meta = STEP_VISUAL_META[step] || STEP_VISUAL_META[1]
    return (
        <div className="hidden md:flex flex-col items-center justify-center my-6 py-5 px-4 rounded-2xl bg-white/12 backdrop-blur-md border border-white/25 shadow-[0_12px_32px_rgba(0,0,0,0.14)] relative overflow-hidden">
            {/* Orbiting animated visual showcase */}
            <div className="relative w-32 h-32 flex items-center justify-center">
                <motion.svg
                    viewBox="0 0 120 120"
                    className="absolute inset-0 w-full h-full"
                    animate={reduceMotion ? undefined : { rotate: 360 }}
                    transition={{ duration: 28, repeat: Infinity, ease: 'linear' }}
                >
                    <circle
                        cx="60"
                        cy="60"
                        r="50"
                        fill="none"
                        stroke="rgba(255,255,255,0.28)"
                        strokeWidth="1.5"
                        strokeDasharray="6 6"
                    />
                    <circle cx="60" cy="10" r="4" fill="#FFFFFF" opacity="0.9" />
                    <circle cx="110" cy="60" r="3" fill="#FFF3E0" opacity="0.75" />
                </motion.svg>

                <motion.svg
                    viewBox="0 0 120 120"
                    className="absolute inset-0 w-full h-full"
                    animate={reduceMotion ? undefined : { rotate: -360 }}
                    transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}
                >
                    <circle
                        cx="60"
                        cy="60"
                        r="34"
                        fill="none"
                        stroke="rgba(255,255,255,0.22)"
                        strokeWidth="1.2"
                        strokeDasharray="4 5"
                    />
                    <circle cx="26" cy="60" r="3" fill="#FFFFFF" opacity="0.85" />
                </motion.svg>

                {/* Floating center emblem */}
                <motion.div
                    key={step}
                    initial={reduceMotion ? false : { scale: 0.85, opacity: 0 }}
                    animate={reduceMotion ? { opacity: 1 } : { scale: 1, opacity: 1, y: [-3, 3, -3] }}
                    transition={
                        reduceMotion
                            ? { duration: 0.2 }
                            : {
                                  y: { duration: 3.6, repeat: Infinity, ease: 'easeInOut' },
                                  scale: { duration: 0.3 },
                                  opacity: { duration: 0.3 },
                              }
                    }
                    className="w-16 h-16 rounded-2xl bg-white/25 backdrop-blur-md border border-white/45 flex items-center justify-center shadow-[0_8px_24px_rgba(0,0,0,0.16)]"
                >
                    <span className="material-symbols-outlined text-[32px] text-white" style={{ fontVariationSettings: '"FILL" 1' }}>
                        {meta.icon}
                    </span>
                </motion.div>

                {/* Mini floating accent badges */}
                <motion.div
                    animate={reduceMotion ? undefined : { y: [-4, 4, -4] }}
                    transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
                    className="absolute top-2 end-2 w-7 h-7 rounded-xl bg-white/20 backdrop-blur-sm border border-white/35 flex items-center justify-center"
                >
                    <span className="material-symbols-outlined text-[15px] text-white">auto_awesome</span>
                </motion.div>
                <motion.div
                    animate={reduceMotion ? undefined : { y: [4, -4, 4] }}
                    transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut' }}
                    className="absolute bottom-2 start-2 w-7 h-7 rounded-xl bg-white/20 backdrop-blur-sm border border-white/35 flex items-center justify-center"
                >
                    <span className="material-symbols-outlined text-[15px] text-white">verified</span>
                </motion.div>
            </div>

            <p className="mt-2.5 text-xs font-bold text-white/95 text-center">
                {ar ? meta.ar : meta.en}
            </p>
        </div>
    )
}

export default function WizardForm() {
    const navigate = useNavigate()
    const { language } = useLanguage()
    const ar = language === 'ar'
    const shouldReduceMotion = useReducedMotion()
    const { userProfile, completeProfile, setIsProfileComplete } = useOnboarding()

    const [currentStep, setCurrentStep] = useState(1)
    const totalSteps = 4

    // Tracks both the chosen grouped specialization card and its backend-compatible major key.
    const [selectedSpecId, setSelectedSpecId] = useState(() => findInitialSpecId(userProfile))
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
    // Only when the specialization is "Other": search detailed specializations or type a custom one.
    const [otherSearch, setOtherSearch] = useState(() => {
        if (userProfile?.major === 'other') return userProfile?.headline || ''
        if (userProfile?.headline && !findInitialSpecId(userProfile)) return userProfile.headline
        return ''
    })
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

    // Smart suggestions: interests related to the specializations & skills already picked in Steps 1-2.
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

    const pickedSpec = ALL_SPEC_ITEMS.find((item) => item.id === selectedSpecId) || null
    const majorItem = MAJORS.find((m) => m.key === selectedMajor)
    const derivedHeadline = selectedSpecId === 'other_spec' || selectedMajor === 'other'
        ? otherSearch.trim().slice(0, 100)
        : (pickedSpec ? (ar ? pickedSpec.ar : pickedSpec.en) : (majorItem ? (ar ? majorItem.ar : majorItem.en) : ''))

    const isStep1Valid = Boolean(derivedHeadline) && Boolean(selectedCity)
    const isStep2Valid = Boolean(formData.skills && formData.skills.length > 0)

    const handleSelectSpec = (item) => {
        setSelectedSpecId((prev) => {
            if (prev === item.id) {
                setSelectedMajor('')
                return ''
            }
            setSelectedMajor(item.majorKey)
            return item.id
        })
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
            }
            return {
                ...prev,
                interests: [...currentInterests, interestName],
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

        const cleanExperience = (formData.experience || [])
            .map((e) => ({
                title: (e.title || '').trim(),
                org: (e.org || '').trim(),
                period: (e.period || '').trim(),
                desc: (e.desc || '').trim(),
            }))
            .filter((e) => e.title)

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
                name: (formData.name || '').trim(),
                fullName: (formData.name || '').trim(),
                headline: derivedHeadline,
                education: derivedHeadline,
                ...(selectedMajor ? { major: selectedMajor } : {}),
                ...(selectedCity ? { city: selectedCity } : {}),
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

    const sidebarSteps = [
        { num: 1, ar: 'تخصصك', en: 'Your Major' },
        { num: 2, ar: 'مهاراتك', en: 'Your Skills' },
        { num: 3, ar: 'خبراتك', en: 'Your Experience' },
        { num: 4, ar: 'الخطوة الأخيرة', en: 'Final Step' },
    ]

    return (
        <div
            className="min-h-screen bg-[#FAFAF8] dark:bg-[#0E1116] text-[#0E1116] dark:text-white flex flex-col md:flex-row relative"
            dir={ar ? 'rtl' : 'ltr'}
        >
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

            {/* Side Stepper Panel (EVENTIFY Orange Brand Gradient + Gentle Animation & Visuals) */}
            <aside className="md:w-72 lg:w-80 shrink-0 bg-gradient-to-br from-[#FF7A3D] via-[#FF4D2E] to-[#E23B1C] dark:from-[#E65527] dark:via-[#CC3B1A] dark:to-[#99250E] text-white px-6 py-7 md:py-9 md:px-8 flex flex-col justify-between relative overflow-hidden shadow-[0_12px_40px_rgb(var(--accent-rgb)/0.22)]">
                <motion.div
                    animate={shouldReduceMotion ? undefined : { scale: [1, 1.15, 1], opacity: [0.18, 0.3, 0.18] }}
                    transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
                    className="absolute -top-20 -start-16 w-56 h-56 rounded-full bg-white/20 blur-3xl pointer-events-none"
                />
                <motion.div
                    animate={shouldReduceMotion ? undefined : { scale: [1.1, 0.95, 1.1], opacity: [0.12, 0.24, 0.12] }}
                    transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
                    className="absolute -bottom-24 -end-16 w-60 h-60 rounded-full bg-amber-200/20 blur-3xl pointer-events-none"
                />

                <div className="relative space-y-7">
                    <div className="flex items-center justify-between">
                        <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-white">
                            {ar ? 'الاستبيان السريع' : 'Quick Questionnaire'}
                        </h1>
                        <span className="md:hidden text-xs font-bold bg-white/20 text-white px-2.5 py-0.5 rounded-full">
                            {currentStep}/{totalSteps}
                        </span>
                    </div>

                    <nav aria-label={ar ? 'خطوات الاستبيان' : 'Questionnaire steps'} className="grid grid-cols-4 md:grid-cols-1 gap-3 md:gap-4.5">
                        {sidebarSteps.map((step) => {
                            const isDone = step.num < currentStep
                            const isActive = step.num === currentStep
                            const canJump = isDone
                            return (
                                <motion.button
                                    key={step.num}
                                    type="button"
                                    disabled={!canJump}
                                    whileHover={canJump && !shouldReduceMotion ? { x: ar ? -4 : 4 } : undefined}
                                    onClick={() => canJump && setCurrentStep(step.num)}
                                    className={`flex flex-col md:flex-row items-center gap-2 md:gap-3.5 text-center md:text-start transition-all ${
                                        canJump ? 'cursor-pointer hover:opacity-95' : 'cursor-default'
                                    }`}
                                >
                                    <span
                                        className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 transition-all ${
                                            isDone
                                                ? 'bg-white text-[#E23B1C] shadow-sm'
                                                : isActive
                                                ? 'bg-white text-[#FF4D2E] shadow-[0_6px_18px_rgba(0,0,0,0.18)] ring-4 ring-white/30'
                                                : 'border border-white/45 text-white/90 bg-white/10'
                                        }`}
                                    >
                                        {isDone ? (
                                            <span className="material-symbols-outlined text-[16px] font-bold">check</span>
                                        ) : (
                                            step.num
                                        )}
                                    </span>
                                    <span
                                        className={`text-xs sm:text-sm transition-colors ${
                                            isActive
                                                ? 'font-extrabold text-white'
                                                : isDone
                                                ? 'font-semibold text-white/95'
                                                : 'font-medium text-white/75'
                                        }`}
                                    >
                                        {ar ? step.ar : step.en}
                                    </span>
                                </motion.button>
                            )
                        })}
                    </nav>
                </div>

                <WizardSidebarVisual step={currentStep} ar={ar} reduceMotion={shouldReduceMotion} />

                <div className="relative hidden md:flex items-center gap-2 pt-5 border-t border-white/20 text-xs text-white/90">
                    <span className="material-symbols-outlined text-[17px] text-white" style={{ fontVariationSettings: '"FILL" 1' }}>hub</span>
                    <span className="font-extrabold tracking-wider text-white">EVENTIFY</span>
                </div>
            </aside>

            {/* Main Content Panel */}
            <main className="flex-1 flex flex-col justify-between px-5 sm:px-10 md:px-14 py-6 md:py-9 relative overflow-hidden">
                {/* Soft Glass Backdrop Orbs */}
                <div className="absolute -top-24 end-10 w-80 h-80 rounded-full bg-[color:var(--accent)]/10 blur-3xl pointer-events-none" />
                <div className="absolute bottom-10 start-10 w-72 h-72 rounded-full bg-amber-400/10 dark:bg-[color:var(--accent)]/8 blur-3xl pointer-events-none" />

                {/* Top Header Inside Main Panel */}
                <div className="relative z-10 max-w-4xl w-full mx-auto flex items-center justify-between gap-4 pb-4">
                    <div className="text-xs font-bold text-[color:var(--accent-dark)] dark:text-[color:var(--accent-light)]">
                        {ar
                            ? `الخطوة ${currentStep} من ${totalSteps}${currentStep >= 3 ? ' (اختياري)' : ' (إلزامي)'}`
                            : `Step ${currentStep} of ${totalSteps}${currentStep >= 3 ? ' (Optional)' : ' (Mandatory)'}`}
                    </div>

                    <motion.button
                        type="button"
                        whileHover={!shouldReduceMotion ? { y: -2, scale: 1.02 } : undefined}
                        whileTap={!shouldReduceMotion ? { scale: 0.97 } : undefined}
                        onClick={handleBack}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-gray-700 dark:text-gray-200 hover:text-[#0E1116] dark:hover:text-white text-xs font-semibold cursor-pointer ${GLASS_CARD} ${GLASS_CARD_HOVER}`}
                        title={ar ? 'رجوع' : 'Back'}
                        aria-label={ar ? 'رجوع' : 'Back'}
                    >
                        <span className="material-symbols-outlined text-[17px]">
                            {ar ? 'arrow_forward' : 'arrow_back'}
                        </span>
                        <span>{ar ? 'رجوع' : 'Back'}</span>
                    </motion.button>
                </div>

                {/* Animated Step Body */}
                <motion.div
                    key={currentStep}
                    initial={shouldReduceMotion ? false : { opacity: 0, x: ar ? -14 : 14 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className="relative z-10 max-w-4xl w-full mx-auto my-auto py-3"
                >
                    {/* STEP 1 (MANDATORY): Specialization, Name & City */}
                    {currentStep === 1 && (
                        <div className="space-y-6">
                            <div className="space-y-1">
                                <h2 className="text-2xl sm:text-3xl font-black text-[#0E1116] dark:text-white">
                                    {ar ? 'شو تخصصك؟' : 'What is your specialization?'}
                                </h2>
                                <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
                                    {ar
                                        ? 'اختار التخصص الأقرب إلك من الهندسة والتكنولوجيا'
                                        : 'Pick the closest track in Engineering & Technology.'}
                                </p>
                            </div>

                            {/* Grouped Specialization Glass Cards */}
                            <div className="space-y-5">
                                {SPECIALIZATION_GROUPS.map((group) => (
                                    <div key={group.id} className="space-y-2.5">
                                        <h3 className="text-xs font-extrabold text-[#0E1116] dark:text-gray-200">
                                            {ar ? group.ar : group.en}
                                        </h3>
                                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                            {group.items.map((item) => {
                                                const isSelected = selectedSpecId === item.id
                                                return (
                                                    <motion.button
                                                        key={item.id}
                                                        type="button"
                                                        role="radio"
                                                        aria-checked={isSelected}
                                                        whileHover={!shouldReduceMotion ? { y: -3, scale: 1.025 } : undefined}
                                                        whileTap={!shouldReduceMotion ? { scale: 0.98 } : undefined}
                                                        transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                                                        onClick={() => handleSelectSpec(item)}
                                                        className={`px-3.5 py-3 rounded-xl text-xs font-semibold cursor-pointer border text-center ${
                                                            isSelected
                                                                ? `${GLASS_ACTIVE} text-[color:var(--accent-dark)] dark:text-white`
                                                                : `${GLASS_CARD} ${GLASS_CARD_HOVER} text-gray-700 dark:text-gray-200`
                                                        }`}
                                                    >
                                                        {ar ? item.ar : item.en}
                                                    </motion.button>
                                                )
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Personal Details Row */}
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold text-[#0E1116] dark:text-gray-200" htmlFor="wizard-name">
                                        {ar ? 'الاسم' : 'Name'}
                                    </label>
                                    <input
                                        id="wizard-name"
                                        type="text"
                                        value={formData.name}
                                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                        maxLength={60}
                                        className={`w-full py-2.5 px-3.5 rounded-xl text-[#0E1116] dark:text-white text-xs focus:outline-none focus:border-[color:var(--accent)] ${GLASS_CARD}`}
                                        placeholder={ar ? 'اسمك الكامل' : 'Your full name'}
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold text-[#0E1116] dark:text-gray-200" htmlFor="wizard-city">
                                        {ar ? 'المدينة *' : 'City *'}
                                    </label>
                                    <div className="relative" ref={cityBoxRef}>
                                        <button
                                            id="wizard-city"
                                            type="button"
                                            aria-haspopup="listbox"
                                            aria-expanded={cityOpen}
                                            onClick={() => setCityOpen((o) => !o)}
                                            className={`w-full flex items-center justify-between gap-2 py-2.5 px-3.5 rounded-xl text-xs focus:outline-none focus:border-[color:var(--accent)] cursor-pointer ${GLASS_CARD} ${GLASS_CARD_HOVER}`}
                                        >
                                            <span className={selectedCity ? 'text-[#0E1116] dark:text-white font-medium' : 'text-gray-500 dark:text-gray-400'}>
                                                {selectedCity
                                                    ? (() => { const c = CITIES.find((x) => x.key === selectedCity); return c ? (ar ? c.ar : c.en) : '' })()
                                                    : (ar ? 'اختر المدينة' : 'Select your city')}
                                            </span>
                                            <span className="material-symbols-outlined text-[18px] text-gray-500">{cityOpen ? 'expand_less' : 'expand_more'}</span>
                                        </button>
                                        {cityOpen && (
                                            <ul
                                                role="listbox"
                                                className="absolute top-full mt-1 start-0 end-0 z-30 max-h-56 overflow-y-auto rounded-xl border border-black/15 dark:border-white/15 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-xl py-1"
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
                                    <label className="text-xs font-bold text-[#0E1116] dark:text-gray-200" htmlFor="wizard-specialization">
                                        {ar ? 'التخصص *' : 'Specialization *'}
                                    </label>
                                    <input
                                        id="wizard-specialization"
                                        type="text"
                                        value={derivedHeadline}
                                        readOnly={selectedSpecId !== 'other_spec' && selectedMajor !== 'other'}
                                        onChange={(e) => setOtherSearch(e.target.value)}
                                        maxLength={100}
                                        className={`w-full py-2.5 px-3.5 rounded-xl text-[#0E1116] dark:text-white text-xs focus:outline-none focus:border-[color:var(--accent)] ${GLASS_CARD} ${
                                            selectedSpecId !== 'other_spec' && selectedMajor !== 'other' ? 'cursor-default' : ''
                                        }`}
                                        placeholder={selectedSpecId === 'other_spec' || selectedMajor === 'other'
                                            ? (ar ? 'اكتب تخصصك (مثال: طب، تسويق، تصميم)' : 'Type your field (e.g. Design, Business)')
                                            : (ar ? 'اختر من الأعلى' : 'Pick from above')}
                                    />
                                </div>
                            </div>

                            {(selectedSpecId === 'other_spec' || selectedMajor === 'other') && (
                                <div className="space-y-2">
                                    {otherQuery && (otherMatches.length > 0 ? (
                                        <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900/70 p-3">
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
                                                                : 'bg-[#F7F6F3] dark:bg-slate-900 text-gray-700 dark:text-gray-300 border-black/15 dark:border-white/15 hover:border-[color:var(--accent)]/50'
                                                        }`}
                                                    >
                                                        {label}
                                                    </button>
                                                )
                                            })}
                                        </div>
                                    ) : (
                                        <p className="text-xs text-gray-500 italic">
                                            {ar ? 'لا يوجد تخصص مطابق، سيتم اعتماد ما كتبته في خانة التخصص' : 'No match. Your typed text will be saved as your specialization.'}
                                        </p>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* STEP 2 (MANDATORY): Skills */}
                    {currentStep === 2 && (
                        <div className="space-y-5">
                            <div className="space-y-1">
                                <h2 className="text-2xl sm:text-3xl font-black text-[#0E1116] dark:text-white">
                                    {ar ? 'حدد مهاراتك وتقنياتك' : 'Select your skills & tools'}
                                </h2>
                                <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
                                    {ar
                                        ? 'مهارة واحدة على الأقل لحساب نسبة المطابقة بالذكاء الاصطناعي'
                                        : 'At least one skill is required for AI opportunity matching.'}
                                </p>
                            </div>

                            {/* Full-Width Skill Search Input */}
                            <div className="relative">
                                <span className="material-symbols-outlined absolute top-1/2 -translate-y-1/2 left-3.5 rtl:left-auto rtl:right-3.5 text-[18px] text-gray-400">
                                    search
                                </span>
                                <input
                                    type="text"
                                    value={skillSearch}
                                    onChange={(e) => setSkillSearch(e.target.value)}
                                    placeholder={ar ? 'ابحث عن مهارة (مثال: Python, Figma, Docker)' : 'Search skills (e.g. Python, Figma, Docker)'}
                                    className={`w-full py-2.5 pl-10 pr-4 rtl:pl-4 rtl:pr-10 rounded-xl text-[#0E1116] dark:text-white text-xs focus:outline-none focus:border-[color:var(--accent)] ${GLASS_CARD}`}
                                />
                            </div>

                            {/* Categorized Pill Groups */}
                            <div className="max-h-72 overflow-y-auto pe-1 py-1 space-y-4">
                                {filteredSkillsFlat ? (
                                    filteredSkillsFlat.length > 0 ? (
                                        <div className="flex flex-wrap gap-2">
                                            {filteredSkillsFlat.map((skill) => {
                                                const isSelected = formData.skills.includes(skill.label)
                                                return (
                                                    <motion.button
                                                        key={skill.id}
                                                        type="button"
                                                        whileHover={!shouldReduceMotion ? { y: -2, scale: 1.04 } : undefined}
                                                        whileTap={!shouldReduceMotion ? { scale: 0.96 } : undefined}
                                                        onClick={() => toggleSkill(skill.label)}
                                                        className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer border ${
                                                            isSelected
                                                                ? 'bg-[color:var(--accent)] text-white border-[color:var(--accent)] shadow-[0_6px_16px_rgb(var(--accent-rgb)/0.3)]'
                                                                : `${GLASS_CARD} ${GLASS_CARD_HOVER} text-gray-700 dark:text-gray-200`
                                                        }`}
                                                    >
                                                        {isSelected && <span className="me-1 font-bold">✔</span>}
                                                        <span>{skill.label}</span>
                                                    </motion.button>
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
                                        <div key={category.id} className="space-y-2">
                                            <p className="text-xs font-extrabold text-[#0E1116] dark:text-gray-200">
                                                {ar ? category.ar : category.en}
                                            </p>
                                            <div className="flex flex-wrap gap-2">
                                                {category.skills.map((skill) => {
                                                    const isSelected = formData.skills.includes(skill)
                                                    return (
                                                        <motion.button
                                                            key={skill}
                                                            type="button"
                                                            whileHover={!shouldReduceMotion ? { y: -2, scale: 1.04 } : undefined}
                                                            whileTap={!shouldReduceMotion ? { scale: 0.96 } : undefined}
                                                            onClick={() => toggleSkill(skill)}
                                                            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer border ${
                                                                isSelected
                                                                    ? 'bg-[color:var(--accent)] text-white border-[color:var(--accent)] shadow-[0_6px_16px_rgb(var(--accent-rgb)/0.3)]'
                                                                    : `${GLASS_CARD} ${GLASS_CARD_HOVER} text-gray-700 dark:text-gray-200`
                                                            }`}
                                                        >
                                                            {isSelected && <span className="me-1 font-bold">✔</span>}
                                                            <span>{skill}</span>
                                                        </motion.button>
                                                    )
                                                })}
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>

                            {/* Selected Skills Summary Glass Card */}
                            <motion.div
                                whileHover={!shouldReduceMotion ? { y: -2 } : undefined}
                                className={`p-4 rounded-2xl space-y-2.5 ${GLASS_CARD} ${GLASS_CARD_HOVER}`}
                            >
                                <div className="flex flex-wrap justify-between items-center gap-2 text-xs">
                                    <span className="font-bold text-[#0E1116] dark:text-white">
                                        {ar ? `المهارات المحددة: ${formData.skills.length}` : `Selected Skills: ${formData.skills.length}`}
                                    </span>
                                    {formData.skills.length === 0 && (
                                        <span className="text-gray-500 dark:text-gray-400">
                                            {ar ? 'اختر مهارة واحدة على الأقل' : 'Select at least one skill'}
                                        </span>
                                    )}
                                </div>
                                {formData.skills.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5">
                                        {formData.skills.map((skill) => (
                                            <span
                                                key={skill}
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[color:var(--accent)]/15 text-[color:var(--accent-dark)] dark:text-[color:var(--accent-light)] text-[11px] font-semibold border border-[color:var(--accent)]/30"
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
                                )}
                            </motion.div>

                            {/* Custom Skill Adder */}
                            <form onSubmit={handleAddCustomSkill} className="flex gap-2">
                                <input
                                    type="text"
                                    value={customSkillInput}
                                    onChange={(e) => setCustomSkillInput(e.target.value)}
                                    placeholder={ar ? 'إضافة مهارة أخرى (مثال: Flutter, AWS)...' : 'Add another skill (e.g. Flutter, AWS)...'}
                                    className={`flex-1 py-2.5 px-3.5 text-xs rounded-xl text-[#0E1116] dark:text-white focus:outline-none focus:border-[color:var(--accent)] ${GLASS_CARD}`}
                                />
                                <motion.button
                                    type="submit"
                                    disabled={!customSkillInput.trim()}
                                    whileHover={customSkillInput.trim() && !shouldReduceMotion ? { y: -2 } : undefined}
                                    whileTap={customSkillInput.trim() && !shouldReduceMotion ? { scale: 0.97 } : undefined}
                                    className={`px-4 py-2.5 text-xs rounded-xl hover:bg-[color:var(--accent)] hover:border-[color:var(--accent)] text-[#0E1116] dark:text-white hover:text-white disabled:opacity-40 font-bold cursor-pointer ${GLASS_CARD}`}
                                >
                                    {ar ? 'إضافة' : 'Add'}
                                </motion.button>
                            </form>
                        </div>
                    )}

                    {/* STEP 3 (OPTIONAL): Experience */}
                    {currentStep === 3 && (
                        <div className="space-y-5">
                            <div className="space-y-1">
                                <h2 className="text-2xl sm:text-3xl font-black text-[#0E1116] dark:text-white">
                                    {ar ? 'عندك خبرة أو تدريب سابق؟' : 'Any prior experience or internships?'}
                                </h2>
                                <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
                                    {ar
                                        ? 'عبّي خبراتك، أو تخطّى الخطوة وكمّل بدونها'
                                        : 'Fill in your experience, or skip this step to continue without it.'}
                                </p>
                            </div>

                            <div className="space-y-3.5 max-h-[380px] overflow-y-auto pe-1 py-1">
                                {formData.experience.map((exp, index) => (
                                    <motion.div
                                        key={index}
                                        whileHover={!shouldReduceMotion ? { y: -2 } : undefined}
                                        className={`p-5 rounded-2xl space-y-4 ${GLASS_CARD} ${GLASS_CARD_HOVER}`}
                                    >
                                        <div className="flex justify-between items-center">
                                            <span className="text-xs font-extrabold text-[#0E1116] dark:text-white">
                                                {ar ? `خبرة ${index + 1}` : `Experience ${index + 1}`}
                                            </span>
                                            {formData.experience.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveExperience(index)}
                                                    className="text-gray-400 hover:text-red-500 transition-colors cursor-pointer"
                                                    title={ar ? 'حذف' : 'Remove'}
                                                >
                                                    <span className="material-symbols-outlined text-[17px]">delete</span>
                                                </button>
                                            )}
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                            <div className="space-y-1.5">
                                                <label className="text-xs font-bold text-[#0E1116] dark:text-gray-200">
                                                    {ar ? 'المسمى' : 'Role Title'}
                                                </label>
                                                <input
                                                    type="text"
                                                    value={exp.title}
                                                    onChange={(e) => handleUpdateExperience(index, 'title', e.target.value)}
                                                    placeholder={ar ? 'مثال: متدرب برمجيات' : 'e.g. Software Intern'}
                                                    className="w-full py-2.5 px-3.5 text-xs rounded-xl bg-white/70 dark:bg-slate-950/70 border border-black/12 dark:border-white/15 focus:border-[color:var(--accent)] text-[#0E1116] dark:text-white focus:outline-none"
                                                />
                                            </div>
                                            <div className="space-y-1.5">
                                                <label className="text-xs font-bold text-[#0E1116] dark:text-gray-200">
                                                    {ar ? 'الجهة' : 'Company / Organization'}
                                                </label>
                                                <input
                                                    type="text"
                                                    value={exp.org}
                                                    onChange={(e) => handleUpdateExperience(index, 'org', e.target.value)}
                                                    placeholder={ar ? 'الشركة أو الجامعة' : 'Company or University'}
                                                    className="w-full py-2.5 px-3.5 text-xs rounded-xl bg-white/70 dark:bg-slate-950/70 border border-black/12 dark:border-white/15 focus:border-[color:var(--accent)] text-[#0E1116] dark:text-white focus:outline-none"
                                                />
                                            </div>
                                        </div>

                                        <div className="space-y-1.5">
                                            <label className="text-xs font-bold text-[#0E1116] dark:text-gray-200">
                                                {ar ? 'الفترة' : 'Period'}
                                            </label>
                                            <input
                                                type="text"
                                                value={exp.period}
                                                onChange={(e) => handleUpdateExperience(index, 'period', e.target.value)}
                                                placeholder={ar ? 'مثال: صيف 2026، 3 أشهر' : 'e.g. Summer 2026, 3 months'}
                                                className="w-full py-2.5 px-3.5 text-xs rounded-xl bg-white/70 dark:bg-slate-950/70 border border-black/12 dark:border-white/15 focus:border-[color:var(--accent)] text-[#0E1116] dark:text-white focus:outline-none"
                                            />
                                        </div>

                                        <div className="space-y-1.5">
                                            <label className="text-xs font-bold text-[#0E1116] dark:text-gray-200">
                                                {ar ? 'المهام والإنجازات' : 'Tasks & Achievements'}
                                            </label>
                                            <textarea
                                                rows={3}
                                                value={exp.desc}
                                                onChange={(e) => handleUpdateExperience(index, 'desc', e.target.value)}
                                                placeholder={ar ? 'وصف مختصر' : 'Brief description'}
                                                className="w-full py-2.5 px-3.5 text-xs rounded-xl bg-white/70 dark:bg-slate-950/70 border border-black/12 dark:border-white/15 focus:border-[color:var(--accent)] text-[#0E1116] dark:text-white focus:outline-none leading-relaxed"
                                            />
                                        </div>
                                    </motion.div>
                                ))}
                            </div>

                            <motion.button
                                type="button"
                                whileHover={!shouldReduceMotion ? { y: -2, scale: 1.01 } : undefined}
                                whileTap={!shouldReduceMotion ? { scale: 0.99 } : undefined}
                                onClick={handleAddExperience}
                                className={`w-full py-3 px-4 rounded-xl border-dashed text-xs text-[color:var(--accent-dark)] dark:text-[color:var(--accent-light)] font-bold flex items-center justify-center gap-1.5 cursor-pointer ${GLASS_CARD} ${GLASS_CARD_HOVER}`}
                            >
                                <span>+</span>
                                <span>{ar ? 'إضافة خبرة أخرى' : 'Add another experience'}</span>
                            </motion.button>
                        </div>
                    )}

                    {/* STEP 4 (OPTIONAL): Interests & About */}
                    {currentStep === 4 && (
                        <div className="space-y-4">
                            <div className="space-y-1">
                                <h2 className="text-2xl sm:text-3xl font-black text-[#0E1116] dark:text-white">
                                    {ar ? 'شو المجالات اللي حابب تستكشفها؟' : 'What topics are you eager to explore?'}
                                </h2>
                                <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
                                    {ar
                                        ? 'اختر مجالات اهتمامك لنرشح لك ورش العمل، الهاكاثونات، والمسابقات الأنسب لك.'
                                        : 'Select topics you want to explore so AI recommends relevant events and competitions.'}
                                </p>
                            </div>

                            {/* Smart Suggestions */}
                            {suggestedInterests.length > 0 && (
                                <motion.div
                                    whileHover={!shouldReduceMotion ? { y: -2 } : undefined}
                                    className={`space-y-2 p-3.5 rounded-2xl border-[color:var(--accent)]/25 ${GLASS_CARD} ${GLASS_CARD_HOVER}`}
                                >
                                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[color:var(--accent-dark)] dark:text-[color:var(--accent-light)]">
                                        <span className="material-symbols-outlined text-[15px]">auto_awesome</span>
                                        <span>{ar ? 'مقترح لك بناءً على تخصصك ومهاراتك' : 'Suggested based on your specialization & skills'}</span>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {suggestedInterests.map((item) => {
                                            const label = ar ? item.ar : item.en
                                            return (
                                                <motion.button
                                                    key={item.id}
                                                    type="button"
                                                    whileHover={!shouldReduceMotion ? { y: -2, scale: 1.04 } : undefined}
                                                    whileTap={!shouldReduceMotion ? { scale: 0.96 } : undefined}
                                                    onClick={() => toggleInterest(label)}
                                                    className="px-3 py-1.5 rounded-full text-xs font-semibold border border-[color:var(--accent)]/40 bg-white/80 dark:bg-slate-900/80 text-[color:var(--accent-dark)] dark:text-[color:var(--accent-light)] hover:bg-[color:var(--accent)] hover:text-white hover:border-[color:var(--accent)] transition-all cursor-pointer flex items-center gap-1 shadow-xs"
                                                >
                                                    <span className="material-symbols-outlined text-[14px]">add</span>
                                                    <span>{label}</span>
                                                </motion.button>
                                            )
                                        })}
                                    </div>
                                </motion.div>
                            )}

                            {/* Search box */}
                            <div className="relative">
                                <span className="material-symbols-outlined absolute top-1/2 -translate-y-1/2 left-3.5 rtl:left-auto rtl:right-3.5 text-[18px] text-gray-400">
                                    search
                                </span>
                                <input
                                    type="text"
                                    value={interestSearch}
                                    onChange={(e) => setInterestSearch(e.target.value)}
                                    placeholder={ar ? 'ابحث عن مجال اهتمام (مثال: FinTech، استدامة، ألعاب)...' : 'Search interests (e.g. FinTech, Sustainability)...'}
                                    className={`w-full py-2.5 pl-10 pr-4 rtl:pl-4 rtl:pr-10 rounded-xl text-[#0E1116] dark:text-white text-xs focus:outline-none focus:border-[color:var(--accent)] ${GLASS_CARD}`}
                                />
                            </div>

                            {/* Interactive Interests Grid */}
                            <div className="max-h-56 overflow-y-auto pe-1 py-1 space-y-4">
                                {filteredInterestsFlat ? (
                                    filteredInterestsFlat.length > 0 ? (
                                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                                            {filteredInterestsFlat.map((item) => {
                                                const label = ar ? item.ar : item.en
                                                const isSelected = (formData.interests || []).includes(label)
                                                return (
                                                    <motion.button
                                                        key={item.id}
                                                        type="button"
                                                        whileHover={!shouldReduceMotion ? { y: -3, scale: 1.025 } : undefined}
                                                        whileTap={!shouldReduceMotion ? { scale: 0.97 } : undefined}
                                                        transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                                                        onClick={() => toggleInterest(label)}
                                                        className={`p-3 rounded-xl border text-start cursor-pointer flex items-center gap-2.5 ${
                                                            isSelected
                                                                ? `${GLASS_ACTIVE} text-[#0E1116] dark:text-white`
                                                                : `${GLASS_CARD} ${GLASS_CARD_HOVER} text-gray-700 dark:text-gray-200`
                                                        }`}
                                                    >
                                                        <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                                            isSelected ? 'bg-[color:var(--accent)] text-white' : 'bg-black/[0.04] dark:bg-white/5 text-gray-500 dark:text-gray-400'
                                                        }`}>
                                                            <span className="material-symbols-outlined text-[16px]">{item.icon}</span>
                                                        </div>
                                                        <span className="text-xs font-semibold leading-snug line-clamp-2">
                                                            {label}
                                                        </span>
                                                    </motion.button>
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
                                        <div key={category.id} className="space-y-2">
                                            <p className="text-xs font-extrabold text-[#0E1116] dark:text-gray-200">
                                                {ar ? category.ar : category.en}
                                            </p>
                                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                                                {category.interests.map((item) => {
                                                    const label = ar ? item.ar : item.en
                                                    const isSelected = (formData.interests || []).includes(label)
                                                    return (
                                                        <motion.button
                                                            key={item.id}
                                                            type="button"
                                                            whileHover={!shouldReduceMotion ? { y: -3, scale: 1.025 } : undefined}
                                                            whileTap={!shouldReduceMotion ? { scale: 0.97 } : undefined}
                                                            transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                                                            onClick={() => toggleInterest(label)}
                                                            className={`p-3 rounded-xl border text-start cursor-pointer flex items-center gap-2.5 ${
                                                                isSelected
                                                                    ? `${GLASS_ACTIVE} text-[#0E1116] dark:text-white`
                                                                    : `${GLASS_CARD} ${GLASS_CARD_HOVER} text-gray-700 dark:text-gray-200`
                                                            }`}
                                                        >
                                                            <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                                                isSelected ? 'bg-[color:var(--accent)] text-white' : 'bg-black/[0.04] dark:bg-white/5 text-gray-500 dark:text-gray-400'
                                                            }`}>
                                                                <span className="material-symbols-outlined text-[16px]">{item.icon}</span>
                                                            </div>
                                                            <span className="text-xs font-semibold leading-snug line-clamp-2">
                                                                {label}
                                                            </span>
                                                        </motion.button>
                                                    )
                                                })}
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>

                            {/* Selected Interests Summary + Custom Input */}
                            <motion.div
                                whileHover={!shouldReduceMotion ? { y: -2 } : undefined}
                                className={`p-3.5 rounded-2xl space-y-2.5 ${GLASS_CARD} ${GLASS_CARD_HOVER}`}
                            >
                                <div className="flex justify-between items-center text-xs">
                                    <span className="font-bold text-[#0E1116] dark:text-white">
                                        {ar ? `المجالات المحددة: ${(formData.interests || []).length}` : `Selected Interests: ${(formData.interests || []).length}`}
                                    </span>
                                </div>
                                {(formData.interests || []).length > 0 && (
                                    <div className="flex flex-wrap gap-1.5">
                                        {formData.interests.map((interest) => (
                                            <span
                                                key={interest}
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[color:var(--accent)]/15 text-[color:var(--accent-dark)] dark:text-[color:var(--accent-light)] text-[11px] font-semibold border border-[color:var(--accent)]/30"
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
                                )}
                            </motion.div>

                            <form onSubmit={handleAddCustomInterest} className="flex gap-2">
                                <input
                                    type="text"
                                    value={customInterestInput}
                                    onChange={(e) => setCustomInterestInput(e.target.value)}
                                    placeholder={ar ? 'أضف مجال أو اهتمام آخر...' : 'Add another topic of interest...'}
                                    className={`flex-1 py-2.5 px-3.5 text-xs rounded-xl text-[#0E1116] dark:text-white focus:outline-none focus:border-[color:var(--accent)] ${GLASS_CARD}`}
                                />
                                <motion.button
                                    type="submit"
                                    disabled={!customInterestInput.trim()}
                                    whileHover={customInterestInput.trim() && !shouldReduceMotion ? { y: -2 } : undefined}
                                    whileTap={customInterestInput.trim() && !shouldReduceMotion ? { scale: 0.97 } : undefined}
                                    className={`px-4 py-2.5 rounded-xl hover:bg-[color:var(--accent)] hover:border-[color:var(--accent)] text-xs font-bold text-[#0E1116] dark:text-white hover:text-white disabled:opacity-40 cursor-pointer ${GLASS_CARD}`}
                                >
                                    {ar ? 'إضافة' : 'Add'}
                                </motion.button>
                            </form>

                            <div className="space-y-1.5">
                                <div className="flex justify-between items-center text-xs text-gray-700 dark:text-gray-300">
                                    <label htmlFor="wizard-about" className="font-bold">
                                        {ar ? 'نبذة عنك (اختياري)' : 'About you (optional)'}
                                    </label>
                                    <span className="text-[11px] text-gray-500 dark:text-gray-400">{(formData.about || '').length} / 500</span>
                                </div>
                                <textarea
                                    id="wizard-about"
                                    rows={2}
                                    maxLength={500}
                                    value={formData.about || ''}
                                    onChange={(e) => setFormData({ ...formData, about: e.target.value })}
                                    placeholder={ar ? 'اكتب نبذة مختصرة عن اهتماماتك وطموحاتك...' : 'Write a brief introduction about your focus and ambitions...'}
                                    className={`w-full py-2.5 px-3.5 text-xs rounded-xl text-[#0E1116] dark:text-white focus:outline-none focus:border-[color:var(--accent)] leading-relaxed ${GLASS_CARD}`}
                                />
                            </div>
                        </div>
                    )}
                </motion.div>

                {/* Footer Action Bar Inside Main Panel */}
                <div className="relative z-10 max-w-4xl w-full mx-auto pt-5 mt-4 border-t border-black/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                    <div>
                        {currentStep === 1 && !isStep1Valid && (
                            <p className="text-xs font-semibold text-[color:var(--accent-dark)] dark:text-[color:var(--accent-light)]">
                                {ar ? 'التخصص والمدينة مطلوبين للمتابعة' : 'Specialization and city are required to continue'}
                            </p>
                        )}
                        {currentStep === 2 && !isStep2Valid && (
                            <p className="text-xs font-semibold text-[color:var(--accent-dark)] dark:text-[color:var(--accent-light)]">
                                {ar ? 'اختر مهارة واحدة على الأقل للمتابعة' : 'Select at least one skill to continue'}
                            </p>
                        )}
                        {currentStep === 3 && (
                            <motion.button
                                type="button"
                                whileHover={!shouldReduceMotion ? { y: -2 } : undefined}
                                onClick={handleSkipExperience}
                                className={`px-4 py-2.5 rounded-xl text-xs font-semibold text-gray-600 dark:text-gray-300 hover:text-[#0E1116] dark:hover:text-white cursor-pointer ${GLASS_CARD} ${GLASS_CARD_HOVER}`}
                            >
                                {ar ? 'تخطي هذه الخطوة' : 'Skip this step'}
                            </motion.button>
                        )}
                        {currentStep === 4 && (
                            <motion.button
                                type="button"
                                whileHover={!shouldReduceMotion ? { y: -2 } : undefined}
                                onClick={handleSkipInterests}
                                disabled={isSaving}
                                className={`px-4 py-2.5 rounded-xl text-xs font-semibold text-gray-600 dark:text-gray-300 hover:text-[#0E1116] dark:hover:text-white cursor-pointer ${GLASS_CARD} ${GLASS_CARD_HOVER}`}
                            >
                                {ar ? 'تخطي هذه الخطوة' : 'Skip this step'}
                            </motion.button>
                        )}
                    </div>

                    <div>
                        {currentStep < 4 ? (
                            <button
                                type="button"
                                onClick={handleNext}
                                disabled={(currentStep === 1 && !isStep1Valid) || (currentStep === 2 && !isStep2Valid)}
                                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[color:var(--accent)] to-[color:var(--accent-mid)] hover:from-[color:var(--accent-deep)] hover:to-[color:var(--accent)] disabled:from-slate-200 disabled:to-slate-200 dark:disabled:from-white/10 dark:disabled:to-white/10 disabled:text-gray-400 dark:disabled:text-gray-500 disabled:shadow-none disabled:cursor-not-allowed text-white font-bold text-xs sm:text-sm shadow-[0_4px_16px_rgb(var(--accent-rgb)/0.3)] transition-all flex items-center justify-center gap-2 cursor-pointer"
                            >
                                <span>{ar ? 'متابعة الخطوة التالية' : 'Next Step'}</span>
                                <span className="material-symbols-outlined text-[17px]">
                                    {ar ? 'arrow_back' : 'arrow_forward'}
                                </span>
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={() => handleFinish()}
                                disabled={isSaving}
                                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[color:var(--accent)] to-[color:var(--accent-mid)] hover:from-[color:var(--accent-deep)] hover:to-[color:var(--accent)] text-white font-bold text-xs sm:text-sm shadow-[0_4px_18px_rgb(var(--accent-rgb)/0.35)] transition-all flex items-center justify-center gap-2 cursor-pointer"
                            >
                                {isSaving ? (
                                    <>
                                        <span className="material-symbols-outlined text-[17px] animate-spin">progress_activity</span>
                                        <span>{ar ? 'جاري الحفظ والدخول...' : 'Saving & Entering...'}</span>
                                    </>
                                ) : (
                                    <>
                                        <span className="material-symbols-outlined text-[17px]">check_circle</span>
                                        <span>{ar ? 'حفظ والدخول' : 'Save & Enter'}</span>
                                    </>
                                )}
                            </button>
                        )}
                    </div>
                </div>
            </main>
        </div>
    )
}
