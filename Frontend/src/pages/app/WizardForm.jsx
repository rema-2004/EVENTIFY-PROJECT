import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLanguage } from '../../hooks/useLanguage'
import { useOnboarding } from '../../context/OnboardingContext'

// Every field/specialization, grouped into categories (one entry per concept, no duplicates
// between a "broad" and a "granular" version of the same specialization).
const SPECIALIZATION_CATEGORIES = [
    {
        id: 'tech_software',
        en: 'Tech & Software Development',
        ar: 'تطوير البرمجيات والتقنية',
        specializations: [
            { id: 'full_stack', en: 'Full Stack Developer', ar: 'مطور Full Stack' },
            { id: 'front_end', en: 'Front-End Developer', ar: 'مطور Front-End' },
            { id: 'back_end', en: 'Back-End Developer', ar: 'مطور Back-End' },
            { id: 'sw_eng', en: 'Software Engineering', ar: 'هندسة البرمجيات' },
            { id: 'mobile_dev', en: 'Mobile App Developer (iOS/Android)', ar: 'مطور تطبيقات موبايل (iOS/Android)' },
            { id: 'game_developer', en: 'Game Developer', ar: 'مطور ألعاب' },
            { id: 'blockchain_dev', en: 'Blockchain Developer', ar: 'مطور بلوكتشين' },
            { id: 'qa_eng', en: 'QA / Test Automation Engineer', ar: 'مهندس ضمان جودة / أتمتة اختبار' },
            { id: 'solutions_architect', en: 'Solutions Architect', ar: 'مهندس حلول' },
            { id: 'it_support', en: 'IT Support & Systems Admin', ar: 'دعم فني وإدارة أنظمة' },
        ],
    },
    {
        id: 'ai_data',
        en: 'AI, Data & Analytics',
        ar: 'الذكاء الاصطناعي والبيانات',
        specializations: [
            { id: 'ai_eng', en: 'Artificial Intelligence Engineer', ar: 'مهندس ذكاء اصطناعي' },
            { id: 'ml_eng', en: 'Machine Learning Engineer', ar: 'مهندس تعلم آلة' },
            { id: 'data_analyst', en: 'Data Analyst', ar: 'محلل بيانات' },
            { id: 'data_scientist', en: 'Data Scientist', ar: 'عالم بيانات' },
            { id: 'data_eng', en: 'Data Engineering & Big Data', ar: 'هندسة البيانات والبيانات الضخمة' },
            { id: 'math_stats', en: 'Mathematics & Statistics', ar: 'الرياضيات والإحصاء' },
            { id: 'statistics_actuarial', en: 'Statistics & Actuarial Science', ar: 'إحصاء وعلوم اكتوارية' },
        ],
    },
    {
        id: 'cloud_security_infra',
        en: 'Cloud, Security & Infrastructure',
        ar: 'الحوسبة السحابية والأمن والبنية التحتية',
        specializations: [
            { id: 'devops_eng', en: 'DevOps Engineer', ar: 'مهندس DevOps' },
            { id: 'cloud_arch', en: 'Cloud Solutions Architect', ar: 'مهندس حلول سحابية' },
            { id: 'cyber_analyst', en: 'Cybersecurity Analyst', ar: 'محلل أمن سيبراني' },
            { id: 'network_eng', en: 'Network Engineer', ar: 'مهندس شبكات' },
            { id: 'embedded_eng', en: 'Embedded Systems & IoT Engineer', ar: 'مهندس أنظمة مدمجة وإنترنت الأشياء' },
        ],
    },
    {
        id: 'design_creative',
        en: 'Design, UX & Creative',
        ar: 'التصميم والإبداع',
        specializations: [
            { id: 'ui_ux_designer', en: 'UI/UX Designer', ar: 'مصمم UI/UX' },
            { id: 'product_designer', en: 'Product Designer', ar: 'مصمم منتج' },
            { id: 'graphic_designer', en: 'Graphic & Visual Designer', ar: 'مصمم جرافيك وبصري' },
            { id: 'animation_motion', en: 'Animation & Motion Graphics', ar: 'رسوم متحركة وموشن جرافيك' },
            { id: 'video_editor', en: 'Video Editor / Content Creator', ar: 'مونتير فيديو / صانع محتوى' },
            { id: 'fashion_design', en: 'Fashion Design', ar: 'تصميم أزياء' },
            { id: 'interior_design', en: 'Interior Design', ar: 'تصميم داخلي' },
            { id: 'fine_arts', en: 'Fine Arts', ar: 'فنون جميلة' },
            { id: 'music', en: 'Music & Performing Arts', ar: 'موسيقى وفنون أدائية' },
        ],
    },
    {
        id: 'engineering',
        en: 'Engineering',
        ar: 'الهندسة',
        specializations: [
            { id: 'electrical_eng', en: 'Electrical Engineer', ar: 'مهندس كهرباء' },
            { id: 'mechanical_eng', en: 'Mechanical Engineer', ar: 'مهندس ميكانيكي' },
            { id: 'civil_eng_spec', en: 'Civil Engineer', ar: 'مهندس مدني' },
            { id: 'architecture', en: 'Architecture', ar: 'عمارة' },
            { id: 'urban_planning', en: 'Urban Planning', ar: 'تخطيط عمراني' },
            { id: 'biomedical_eng_spec', en: 'Biomedical Engineer', ar: 'مهندس طبي حيوي' },
            { id: 'aerospace_eng', en: 'Aerospace Engineering', ar: 'هندسة طيران وفضاء' },
            { id: 'chemical_eng', en: 'Chemical Engineering', ar: 'هندسة كيميائية' },
            { id: 'mining_eng', en: 'Mining & Petroleum Engineering', ar: 'هندسة تعدين وبترول' },
            { id: 'renewable_energy', en: 'Renewable & Sustainable Energy', ar: 'طاقة متجددة ومستدامة' },
            { id: 'robotics', en: 'Robotics & Mechatronics', ar: 'الروبوتات والميكاترونكس' },
            { id: 'industrial_eng', en: 'Industrial Engineering', ar: 'الهندسة الصناعية' },
        ],
    },
    {
        id: 'business_management',
        en: 'Business, Management & Finance',
        ar: 'الأعمال والإدارة والمال',
        specializations: [
            { id: 'business_analyst', en: 'Business Analyst', ar: 'محلل أعمال' },
            { id: 'business_admin', en: 'Business Administration', ar: 'إدارة أعمال' },
            { id: 'entrepreneurship', en: 'Entrepreneurship & Startups', ar: 'ريادة أعمال ومشاريع ناشئة' },
            { id: 'project_manager', en: 'Technical Project Manager', ar: 'مدير مشاريع تقنية' },
            { id: 'accountant', en: 'Accounting & Finance', ar: 'محاسبة ومالية' },
            { id: 'economist', en: 'Economics', ar: 'اقتصاد' },
            { id: 'hr_specialist', en: 'Human Resources Specialist', ar: 'مختص موارد بشرية' },
            { id: 'supply_chain', en: 'Supply Chain & Logistics', ar: 'سلاسل إمداد ولوجستيات' },
            { id: 'digital_marketer', en: 'Digital Marketing & E-commerce', ar: 'تسويق رقمي وتجارة إلكترونية' },
            { id: 'fintech', en: 'Business & Finance Tech', ar: 'تكنولوجيا المال والأعمال' },
            { id: 'mis', en: 'MIS & Business Tech', ar: 'نظم معلومات وتكنولوجيا أعمال' },
            { id: 'tourism_hospitality', en: 'Tourism & Hospitality Management', ar: 'إدارة سياحة وضيافة' },
        ],
    },
    {
        id: 'health_medicine',
        en: 'Health & Medicine',
        ar: 'الصحة والطب',
        specializations: [
            { id: 'medicine', en: 'Medicine', ar: 'طب' },
            { id: 'dentistry', en: 'Dentistry', ar: 'طب أسنان' },
            { id: 'pharmacy', en: 'Pharmacy', ar: 'صيدلة' },
            { id: 'nursing', en: 'Nursing', ar: 'تمريض' },
            { id: 'public_health', en: 'Public Health', ar: 'صحة عامة' },
            { id: 'nutrition', en: 'Nutrition & Dietetics', ar: 'تغذية وحمية' },
            { id: 'physiotherapy', en: 'Physiotherapy', ar: 'علاج طبيعي' },
            { id: 'veterinary', en: 'Veterinary Medicine', ar: 'طب بيطري' },
            { id: 'sports_science', en: 'Sports Science', ar: 'علوم رياضية' },
        ],
    },
    {
        id: 'science_research',
        en: 'Science & Research',
        ar: 'العلوم والبحث العلمي',
        specializations: [
            { id: 'physics', en: 'Physics', ar: 'فيزياء' },
            { id: 'chemistry', en: 'Chemistry', ar: 'كيمياء' },
            { id: 'biology', en: 'Biology', ar: 'أحياء' },
            { id: 'environmental_science', en: 'Environmental Science', ar: 'علوم بيئية' },
            { id: 'geology', en: 'Geology & Earth Sciences', ar: 'جيولوجيا وعلوم الأرض' },
            { id: 'agriculture', en: 'Agriculture & Agribusiness', ar: 'زراعة وأعمال زراعية' },
            { id: 'food_science', en: 'Food Science & Technology', ar: 'علوم وتكنولوجيا الأغذية' },
            { id: 'research_academic', en: 'Academic Researcher', ar: 'باحث أكاديمي' },
        ],
    },
    {
        id: 'humanities_social',
        en: 'Humanities, Law & Social Sciences',
        ar: 'الإنسانيات والقانون والعلوم الاجتماعية',
        specializations: [
            { id: 'law', en: 'Law & Legal Studies', ar: 'قانون ودراسات قانونية' },
            { id: 'international_relations', en: 'International Relations', ar: 'علاقات دولية' },
            { id: 'political_science', en: 'Political Science', ar: 'علوم سياسية' },
            { id: 'psychology', en: 'Psychology', ar: 'علم النفس' },
            { id: 'sociology', en: 'Sociology', ar: 'علم اجتماع' },
            { id: 'education', en: 'Education & Teaching', ar: 'تربية وتعليم' },
            { id: 'translator', en: 'Translation & Languages', ar: 'ترجمة ولغات' },
            { id: 'journalist', en: 'Journalism & Media', ar: 'صحافة وإعلام' },
            { id: 'library_info_science', en: 'Library & Information Science', ar: 'مكتبات وعلم معلومات' },
        ],
    },
    {
        id: 'other',
        en: 'Other',
        ar: 'أخرى',
        specializations: [
            { id: 'other', en: 'Other / Not Listed', ar: 'تخصص آخر غير مذكور' },
        ],
    },
]

// Flattened, searchable list of every specialization across all categories
const ALL_SPECIALIZATIONS = SPECIALIZATION_CATEGORIES.flatMap((category) =>
    category.specializations.map((spec) => ({ ...spec, categoryId: category.id }))
)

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

// Maps a selected specialization id (from ALL_SPECIALIZATIONS) to relevant interest ids,
// so Step 4 can suggest topics based on what the user already picked in Step 1.
const SPECIALIZATION_TO_INTERESTS = {
    full_stack: ['web'],
    front_end: ['web'],
    back_end: ['web'],
    sw_eng: ['web', 'ai'],
    mis: ['product_management', 'startups'],
    data_eng: ['data', 'ai'],
    robotics: ['iot', 'embedded'],
    electrical_eng: ['embedded', 'renewable_energy_interest'],
    mechanical_eng: ['space', 'renewable_energy_interest'],
    civil_eng_spec: ['smart_cities', 'environment'],
    architecture: ['smart_cities'],
    industrial_eng: ['smart_cities', 'product_management'],
    biomedical_eng_spec: ['biotech', 'healthtech'],
    math_stats: ['data', 'ai'],
    fintech: ['fintech_interest', 'startups'],
    qa_eng: ['web', 'security'],
    ai_eng: ['ai'],
    ml_eng: ['ai', 'data'],
    data_analyst: ['data'],
    data_scientist: ['data', 'ai'],
    mobile_dev: ['mobile'],
    devops_eng: ['cloud'],
    cloud_arch: ['cloud'],
    cyber_analyst: ['security'],
    network_eng: ['security', 'cloud'],
    ui_ux_designer: ['uiux'],
    product_designer: ['uiux', 'product_management'],
    embedded_eng: ['embedded', 'iot'],
    game_developer: ['game'],
    blockchain_dev: ['blockchain'],
    graphic_designer: ['graphic_design_interest', 'content_creation'],
    animation_motion: ['animation_interest', 'content_creation'],
    video_editor: ['content_creation'],
    digital_marketer: ['digital_marketing_interest', 'ecommerce'],
    entrepreneurship: ['startups', 'product_management'],
    business_admin: ['product_management', 'startups'],
    medicine: ['healthtech'],
    dentistry: ['healthtech'],
    pharmacy: ['healthtech', 'biotech'],
    nursing: ['healthtech', 'social_impact'],
    public_health: ['healthtech', 'social_impact'],
    environmental_science: ['environment'],
    renewable_energy: ['renewable_energy_interest', 'environment'],
    aerospace_eng: ['space'],
    education: ['edtech', 'social_impact'],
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

    // Selected specialization IDs from the unified list (multi-select chips/checkboxes)
    const [selectedSpecializationIds, setSelectedSpecializationIds] = useState(['sw_eng'])
    // Search query to filter the full specializations list
    const [specializationSearch, setSpecializationSearch] = useState('')
    // Tracks whether the headline text is still auto-derived from the selected chips,
    // so manual edits aren't silently overwritten by further chip clicks.
    const [isHeadlineAutoDerived, setIsHeadlineAutoDerived] = useState(true)

    // Form inputs state
    const [formData, setFormData] = useState({
        name: userProfile?.fullName || 'John Nanna',
        headline: userProfile?.education || (ar ? 'هندسة البرمجيات' : 'Software Engineering'),
        location: userProfile?.location || (ar ? 'عمّان، الأردن' : 'Amman, Jordan'),
        skills: userProfile?.skills && userProfile.skills.length > 0
            ? userProfile.skills
            : ['React', 'Python', 'UI/UX'],
        interests: userProfile?.interests && userProfile.interests.length > 0
            ? userProfile.interests
            : [ar ? 'الذكاء الاصطناعي وتعلم الآلة' : 'AI & Machine Learning', ar ? 'تطوير وتصميم الويب' : 'Web Development'],
        experience: [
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
    const [showProjectFields, setShowProjectFields] = useState(false)
    const [isSaving, setIsSaving] = useState(false)
    const [isUnlocking, setIsUnlocking] = useState(false)

    // Specializations filtered by the search query, selected ones always kept visible on top
    const normalizedSearch = specializationSearch.trim().toLowerCase()
    const filteredSpecializations = normalizedSearch
        ? ALL_SPECIALIZATIONS.filter((spec) =>
              spec.en.toLowerCase().includes(normalizedSearch) || spec.ar.includes(specializationSearch.trim())
          )
        : ALL_SPECIALIZATIONS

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
    selectedSpecializationIds.forEach((specId) => {
        (SPECIALIZATION_TO_INTERESTS[specId] || []).forEach((interestId) => suggestedInterestIds.add(interestId))
    })
    formData.skills.forEach((skill) => {
        (SKILL_TO_INTERESTS[skill] || []).forEach((interestId) => suggestedInterestIds.add(interestId))
    })
    const currentInterestLabels = new Set(formData.interests || [])
    const suggestedInterests = ALL_INTERESTS
        .filter((i) => suggestedInterestIds.has(i.id))
        .filter((i) => !currentInterestLabels.has(ar ? i.ar : i.en))
        .slice(0, 6)

    // Validation rules
    const isStep1Valid = Boolean(formData.headline && formData.headline.trim().length > 0)
    const isStep2Valid = Boolean(formData.skills && formData.skills.length > 0)

    // Builds the combined headline from the selected specialization chips, in the current language.
    const buildDerivedHeadline = (specializationIds) => {
        return specializationIds
            .map((id) => ALL_SPECIALIZATIONS.find((s) => s.id === id))
            .filter(Boolean)
            .map((s) => (ar ? s.ar : s.en))
            .join(ar ? ' / ' : ' & ')
    }

    // Toggle a specialization chip (supports multiple at once)
    const handleToggleSpecialization = (specialization) => {
        setSelectedSpecializationIds((prevIds) => {
            const nextIds = prevIds.includes(specialization.id)
                ? prevIds.filter((id) => id !== specialization.id)
                : [...prevIds, specialization.id]

            if (isHeadlineAutoDerived) {
                setFormData((prev) => ({
                    ...prev,
                    headline: buildDerivedHeadline(nextIds),
                }))
            }

            return nextIds
        })
    }

    // Manual edits to the headline field stop future chip clicks from overwriting it
    const handleHeadlineChange = (value) => {
        setIsHeadlineAutoDerived(false)
        setFormData((prev) => ({ ...prev, headline: value }))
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
        setFormData((prev) => ({ ...prev, experience: [] }))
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

        setTimeout(() => {
            completeProfile({
                name: (formData.name || 'John Nanna').trim(),
                fullName: (formData.name || 'John Nanna').trim(),
                headline: formData.headline.trim(),
                education: formData.headline.trim(),
                location: (formData.location || 'Amman, Jordan').trim(),
                // Left empty when skipped: the profile builds it in the current language (utils/autoAbout).
                about: (formData.about || '').trim(),
                skills: formData.skills,
                interests: (formData.interests && formData.interests.length > 0)
                    ? formData.interests
                    : (formData.skills.slice(0, 3)),
                experience: cleanExperience,
                projects: cleanProjects,
                setupMethod: 'wizard',
            })
            setIsSaving(false)
            navigate('/app')
        }, 1400)
    }

    return (
        <div className="min-h-screen bg-[#FAFAF8] dark:bg-[#0E1116] text-[#0E1116] dark:text-white flex flex-col justify-between py-6 px-4 relative">
            {/* Unlock Celebration Modal */}
            {isUnlocking && (
                <div className="fixed inset-0 z-[9999] bg-[#ffffff]/95 dark:bg-[#0E1116]/95 backdrop-blur-xl flex flex-col items-center justify-center p-6 text-center fade-in">
                    <div className="relative mb-6">
                        <div className="absolute inset-0 bg-[#FF4D2E]/30 rounded-full blur-2xl animate-pulse" />
                        <div className="relative w-28 h-28 rounded-full bg-[#F7F6F3] dark:bg-slate-900 border-2 border-[#FF4D2E] flex items-center justify-center text-[#FF4D2E] shadow-[0_0_50px_rgba(255,77,46,0.6)] fade-in-up">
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
                        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#FF4D2E]/20 text-[#FF4D2E] text-xs font-semibold mt-2">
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
                        <span className="text-xs text-[#E23B1C] dark:text-[#FF8566] font-semibold">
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
                                className="text-xs text-gray-500 dark:text-gray-400 hover:text-[#FF8566] underline underline-offset-2 transition-colors cursor-pointer"
                            >
                                {ar ? 'تخطي' : 'Skip'}
                            </button>
                        )}
                        {currentStep === 4 && (
                            <button
                                type="button"
                                onClick={handleSkipInterests}
                                className="text-xs text-gray-500 dark:text-gray-400 hover:text-[#FF8566] underline underline-offset-2 transition-colors cursor-pointer"
                            >
                                {ar ? 'تخطي' : 'Skip'}
                            </button>
                        )}
                    </div>
                </div>

                {/* Progress Bar */}
                <div className="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                    <div
                        className="h-full bg-gradient-to-r from-[#FF4D2E] to-[#FF8566] transition-all duration-300 rounded-full"
                        style={{ width: `${(currentStep / totalSteps) * 100}%` }}
                    />
                </div>
            </div>

            {/* Step Content Container (Spacious Full Width) */}
            <div className="max-w-5xl w-full mx-auto my-auto py-6">
                {/* STEP 1 (MANDATORY): Basic Info (Title/Headline & Location) */}
                {currentStep === 1 && (
                    <div className="space-y-6 animate-in fade-in">
                        <div className="space-y-1">
                            <div className="inline-flex items-center gap-1.5 text-xs text-[#E23B1C] dark:text-[#FF8566] font-bold">
                                <span className="material-symbols-outlined text-[14px]">school</span>
                                <span>{ar ? '1. المعلومات الأساسية (إلزامي)' : '1. Basic Info (Mandatory)'}</span>
                            </div>
                            <h2 className="text-xl sm:text-2xl font-black text-[#0E1116] dark:text-white">
                                {ar ? 'شو تخصصك ومجالك الأساسي؟' : 'What is your title & specialization?'}
                            </h2>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                {ar
                                    ? 'يجب ملء المسمى والتخصص للبدء، ابحث واختر مجالًا واحدًا أو أكثر من القائمة بالأسفل أو اكتب تخصصك بالتحديد'
                                    : 'Title/specialization is required so AI can match relevant hackathons.'}
                            </p>
                            <p className="text-[11px] text-gray-400 dark:text-gray-500 italic">
                                {ar
                                    ? 'يمكنك اختيار أكثر من مجال أو تخصص في حال كان لديك أكثر من اهتمام'
                                    : 'You can select more than one field if you have multiple specializations or interests.'}
                            </p>
                        </div>

                        {/* All Fields & Specializations - Single Unified Searchable Multi-select Section */}
                        <div className="space-y-2 pt-1">
                            <div className="flex items-center justify-between gap-2">
                                <div className="space-y-0.5">
                                    <p className="text-xs font-bold text-[#0E1116] dark:text-white">
                                        {ar ? 'كل المجالات والتخصصات' : 'All Fields & Specializations'}
                                    </p>
                                    <p className="text-[11px] text-gray-500 dark:text-gray-400">
                                        {ar
                                            ? 'ابحث واختر كل المجالات والتخصصات التي تنطبق عليك، مهما كان مجالها'
                                            : 'Search and select every field or specialization that applies to you, from any discipline.'}
                                    </p>
                                </div>
                                {selectedSpecializationIds.length > 0 && (
                                    <span className="shrink-0 text-[11px] font-bold px-2 py-1 rounded-full bg-[#FF4D2E]/15 text-[#E23B1C] dark:text-[#FF8566]">
                                        {selectedSpecializationIds.length} {ar ? 'محدد' : 'selected'}
                                    </span>
                                )}
                            </div>

                            {/* Search box to filter the full list */}
                            <div className="relative">
                                <span className="material-symbols-outlined absolute top-1/2 -translate-y-1/2 left-3 rtl:left-auto rtl:right-3 text-[18px] text-gray-400">
                                    search
                                </span>
                                <input
                                    type="text"
                                    value={specializationSearch}
                                    onChange={(e) => setSpecializationSearch(e.target.value)}
                                    placeholder={ar ? 'ابحث عن تخصصك (مثال: طب، تسويق، أمن سيبراني)...' : 'Search specializations (e.g. Medicine, Marketing, Cybersecurity)...'}
                                    className="w-full py-2.5 pl-10 pr-3.5 rtl:pl-3.5 rtl:pr-10 rounded-xl bg-[#F7F6F3] dark:bg-slate-900 border border-black/15 dark:border-white/15 focus:border-[#FF4D2E] text-[#0E1116] dark:text-white text-xs focus:outline-none"
                                />
                            </div>

                            <div className="max-h-60 overflow-y-auto pr-1 space-y-3">
                                {normalizedSearch ? (
                                    filteredSpecializations.length > 0 ? (
                                        <div className="flex flex-wrap gap-2">
                                            {filteredSpecializations.map((spec) => {
                                                const isSelected = selectedSpecializationIds.includes(spec.id)
                                                const label = ar ? spec.ar : spec.en
                                                return (
                                                    <button
                                                        key={spec.id}
                                                        type="button"
                                                        role="checkbox"
                                                        aria-checked={isSelected}
                                                        onClick={() => handleToggleSpecialization(spec)}
                                                        className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer border ${
                                                            isSelected
                                                                ? 'bg-[#FF4D2E] text-white border-[#FF4D2E] shadow-sm scale-105'
                                                                : 'bg-[#F7F6F3] dark:bg-slate-900 text-gray-700 dark:text-gray-300 border-black/15 dark:border-white/15 hover:border-black/30 dark:hover:border-white/30'
                                                        }`}
                                                    >
                                                        {isSelected && <span className="mr-1 font-bold">✔</span>}
                                                        <span>{label}</span>
                                                    </button>
                                                )
                                            })}
                                        </div>
                                    ) : (
                                        <p className="text-xs text-gray-500 italic py-1">
                                            {ar ? 'لا يوجد تخصص مطابق لبحثك' : 'No specialization matches your search'}
                                        </p>
                                    )
                                ) : (
                                    SPECIALIZATION_CATEGORIES.map((category) => (
                                        <div key={category.id} className="space-y-1.5">
                                            <p className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wide">
                                                {ar ? category.ar : category.en}
                                            </p>
                                            <div className="flex flex-wrap gap-2">
                                                {category.specializations.map((spec) => {
                                                    const isSelected = selectedSpecializationIds.includes(spec.id)
                                                    const label = ar ? spec.ar : spec.en
                                                    return (
                                                        <button
                                                            key={spec.id}
                                                            type="button"
                                                            role="checkbox"
                                                            aria-checked={isSelected}
                                                            onClick={() => handleToggleSpecialization(spec)}
                                                            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer border ${
                                                                isSelected
                                                                    ? 'bg-[#FF4D2E] text-white border-[#FF4D2E] shadow-sm scale-105'
                                                                    : 'bg-[#F7F6F3] dark:bg-slate-900 text-gray-700 dark:text-gray-300 border-black/15 dark:border-white/15 hover:border-black/30 dark:hover:border-white/30'
                                                            }`}
                                                        >
                                                            {isSelected && <span className="mr-1 font-bold">✔</span>}
                                                            <span>{label}</span>
                                                        </button>
                                                    )
                                                })}
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>

                        {/* Detailed Title / Location Inputs - Spacious 3 Columns */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-black/10 dark:border-white/10">
                            <div className="space-y-1 md:col-span-1">
                                <label className="text-xs font-semibold text-gray-700 dark:text-gray-300 flex items-center justify-between">
                                    <span>
                                        {ar ? 'المسمى / التخصص *' : 'Title / Specialization *'}
                                    </span>
                                    <span className="text-[10px] text-[#E23B1C] dark:text-[#FF8566] font-bold">
                                        {ar ? 'إلزامي' : 'Required'}
                                    </span>
                                </label>
                                <input
                                    type="text"
                                    list="specialization-suggestions"
                                    value={formData.headline}
                                    onChange={(e) => handleHeadlineChange(e.target.value)}
                                    className={`w-full py-2.5 px-3.5 rounded-xl bg-[#F7F6F3] dark:bg-slate-900 border text-[#0E1116] dark:text-white text-xs focus:outline-none transition-colors ${
                                        !isStep1Valid ? 'border-red-500/50 focus:border-red-500' : 'border-black/15 dark:border-white/15 focus:border-[#FF4D2E]'
                                    }`}
                                    placeholder={ar ? 'مثال: مهندس برمجيات / علوم حاسوب' : 'e.g. Software Engineer / Computer Science'}
                                    required
                                />
                                <datalist id="specialization-suggestions">
                                    {ALL_SPECIALIZATIONS.map((s) => (
                                        <option key={s.id} value={ar ? s.ar : s.en} />
                                    ))}
                                </datalist>
                                {!isStep1Valid && (
                                    <p className="text-[11px] text-red-400 flex items-center gap-1">
                                        <span className="material-symbols-outlined text-[13px]">info</span>
                                        <span>{ar ? 'يرجى كتابة المسمى أو التخصص للمتابعة' : 'Title is required to continue'}</span>
                                    </p>
                                )}
                            </div>

                            <div className="space-y-1">
                                <label className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                                    {ar ? 'الاسم' : 'Name'}
                                </label>
                                <input
                                    type="text"
                                    value={formData.name}
                                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                    className="w-full py-2.5 px-3.5 rounded-xl bg-[#F7F6F3] dark:bg-slate-900 border border-black/15 dark:border-white/15 focus:border-[#FF4D2E] text-[#0E1116] dark:text-white text-xs focus:outline-none"
                                    placeholder="John Nanna"
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                                    {ar ? 'الموقع' : 'Location'}
                                </label>
                                <input
                                    type="text"
                                    value={formData.location}
                                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                                    className="w-full py-2.5 px-3.5 rounded-xl bg-[#F7F6F3] dark:bg-slate-900 border border-black/15 dark:border-white/15 focus:border-[#FF4D2E] text-[#0E1116] dark:text-white text-xs focus:outline-none"
                                    placeholder="Amman, Jordan"
                                />
                            </div>
                        </div>
                    </div>
                )}

                {/* STEP 2 (MANDATORY): Skills (At least 1 skill required) */}
                {currentStep === 2 && (
                    <div className="space-y-4 animate-in fade-in">
                        <div className="space-y-1">
                            <div className="inline-flex items-center gap-1.5 text-xs text-[#E23B1C] dark:text-[#FF8566] font-bold">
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
                                    className="w-full py-2.5 pl-10 pr-3.5 rtl:pl-3.5 rtl:pr-10 rounded-xl bg-[#F7F6F3] dark:bg-slate-900 border border-black/15 dark:border-white/15 focus:border-[#FF4D2E] text-[#0E1116] dark:text-white text-xs focus:outline-none"
                                />
                            </div>

                            <div className="max-h-56 overflow-y-auto pr-1 space-y-3">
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
                                                                ? 'bg-[#FF4D2E] text-white border-[#FF4D2E] shadow-sm scale-105'
                                                                : 'bg-[#F7F6F3] dark:bg-slate-900 text-gray-700 dark:text-gray-300 border-black/15 dark:border-white/15 hover:border-black/30 dark:hover:border-white/30'
                                                        }`}
                                                    >
                                                        {isSelected && <span className="mr-1 font-bold">✔</span>}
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
                                            <p className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wide">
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
                                                                    ? 'bg-[#FF4D2E] text-white border-[#FF4D2E] shadow-sm scale-105'
                                                                    : 'bg-[#F7F6F3] dark:bg-slate-900 text-gray-700 dark:text-gray-300 border-black/15 dark:border-white/15 hover:border-black/30 dark:hover:border-white/30'
                                                            }`}
                                                        >
                                                            {isSelected && <span className="mr-1 font-bold">✔</span>}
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
                                <span className={formData.skills.length > 0 ? 'text-[#E23B1C] dark:text-[#FF8566] font-bold' : 'text-red-400 font-bold'}>
                                    {formData.skills.length} {formData.skills.length === 0 && (ar ? '(اختر مهارة واحدة على الأقل)' : '(pick at least 1)')}
                                </span>
                            </div>
                            {formData.skills.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                    {formData.skills.map((skill) => (
                                        <span
                                            key={skill}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FF4D2E]/20 text-[#E23B1C] dark:text-[#FF8566] text-[11px] font-semibold border border-[#FF4D2E]/30"
                                        >
                                            <span>{skill}</span>
                                            <button
                                                type="button"
                                                onClick={() => toggleSkill(skill)}
                                                className="hover:text-[#0E1116] dark:hover:text-white cursor-pointer ml-1"
                                                aria-label={`Remove ${skill}`}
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
                                className="flex-1 py-2 px-3 text-xs rounded-xl bg-[#F7F6F3] dark:bg-slate-900 border border-black/15 dark:border-white/15 focus:border-[#FF4D2E] text-[#0E1116] dark:text-white focus:outline-none"
                            />
                            <button
                                type="submit"
                                className="px-3.5 py-2 text-xs rounded-xl bg-black/10 dark:bg-white/10 hover:bg-[#FF4D2E] text-[#0E1116] dark:text-white hover:text-white font-bold transition-colors cursor-pointer"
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

                        <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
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
                                            className="py-2 px-3 text-xs rounded-lg bg-[#F7F6F3] dark:bg-slate-900 border border-black/15 dark:border-white/15 focus:border-[#FF4D2E] text-[#0E1116] dark:text-white focus:outline-none"
                                        />
                                        <input
                                            type="text"
                                            value={exp.org}
                                            onChange={(e) => handleUpdateExperience(index, 'org', e.target.value)}
                                            placeholder={ar ? 'الجهة / الشركة / الجامعة' : 'Company / Organization'}
                                            className="py-2 px-3 text-xs rounded-lg bg-[#F7F6F3] dark:bg-slate-900 border border-black/15 dark:border-white/15 focus:border-[#FF4D2E] text-[#0E1116] dark:text-white focus:outline-none"
                                        />
                                    </div>

                                    <input
                                        type="text"
                                        value={exp.period}
                                        onChange={(e) => handleUpdateExperience(index, 'period', e.target.value)}
                                        placeholder={ar ? 'الفترة (مثال: صيف 2024 • 3 أشهر)' : 'Period (e.g. Summer 2024)'}
                                        className="w-full py-2 px-3 text-xs rounded-lg bg-[#F7F6F3] dark:bg-slate-900 border border-black/15 dark:border-white/15 focus:border-[#FF4D2E] text-[#0E1116] dark:text-white focus:outline-none"
                                    />

                                    <textarea
                                        rows={2}
                                        value={exp.desc}
                                        onChange={(e) => handleUpdateExperience(index, 'desc', e.target.value)}
                                        placeholder={ar ? 'وصف مختصر للمهام والإنجازات...' : 'Short description...'}
                                        className="w-full py-2 px-3 text-xs rounded-lg bg-[#F7F6F3] dark:bg-slate-900 border border-black/15 dark:border-white/15 focus:border-[#FF4D2E] text-[#0E1116] dark:text-white focus:outline-none leading-relaxed"
                                    />
                                </div>
                            ))}
                        </div>

                        <button
                            type="button"
                            onClick={handleAddExperience}
                            className="inline-flex items-center gap-1 text-xs text-[#E23B1C] dark:text-[#FF8566] hover:text-[#FF4D2E] font-bold cursor-pointer"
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
                                <div className="inline-flex items-center gap-1.5 text-xs text-[#E23B1C] dark:text-[#FF8566] font-bold">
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
                            <div className="space-y-1.5 p-3 rounded-xl bg-[#FF4D2E]/5 border border-[#FF4D2E]/20">
                                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#E23B1C] dark:text-[#FF8566]">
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
                                                className="px-3 py-1.5 rounded-full text-xs font-semibold border border-[#FF4D2E]/40 bg-white dark:bg-slate-900 text-[#E23B1C] dark:text-[#FF8566] hover:bg-[#FF4D2E] hover:text-white hover:border-[#FF4D2E] transition-all cursor-pointer flex items-center gap-1"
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
                                className="w-full py-2.5 pl-10 pr-3.5 rtl:pl-3.5 rtl:pr-10 rounded-xl bg-[#F7F6F3] dark:bg-slate-900 border border-black/15 dark:border-white/15 focus:border-[#FF4D2E] text-[#0E1116] dark:text-white text-xs focus:outline-none"
                            />
                        </div>

                        {/* Interactive Interests Grid - Grouped by category, or flat when searching */}
                        <div className="max-h-72 overflow-y-auto pr-1 space-y-4">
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
                                                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                                                        isSelected
                                                            ? 'bg-[#FF4D2E]/20 border-[#FF4D2E] text-[#0E1116] dark:text-white shadow-[0_0_15px_rgba(255,77,46,0.25)] ring-1 ring-[#FF4D2E]'
                                                            : 'bg-[#ffffff] dark:bg-slate-900/80 border-black/10 dark:border-white/10 hover:border-black/25 dark:hover:border-white/25 text-gray-700 dark:text-gray-300 hover:bg-[#FFF5F2] dark:hover:bg-slate-900'
                                                    }`}
                                                >
                                                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                                        isSelected ? 'bg-[#FF4D2E] text-white' : 'bg-black/[0.03] dark:bg-white/5 text-gray-500 dark:text-gray-400'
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
                                        <p className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wide">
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
                                                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                                                            isSelected
                                                                ? 'bg-[#FF4D2E]/20 border-[#FF4D2E] text-[#0E1116] dark:text-white shadow-[0_0_15px_rgba(255,77,46,0.25)] ring-1 ring-[#FF4D2E]'
                                                                : 'bg-[#ffffff] dark:bg-slate-900/80 border-black/10 dark:border-white/10 hover:border-black/25 dark:hover:border-white/25 text-gray-700 dark:text-gray-300 hover:bg-[#FFF5F2] dark:hover:bg-slate-900'
                                                        }`}
                                                    >
                                                        <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                                            isSelected ? 'bg-[#FF4D2E] text-white' : 'bg-black/[0.03] dark:bg-white/5 text-gray-500 dark:text-gray-400'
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
                                <span className="text-[#E23B1C] dark:text-[#FF8566] font-bold">
                                    {(formData.interests || []).length}
                                </span>
                            </div>
                            {(formData.interests || []).length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                    {formData.interests.map((interest) => (
                                        <span
                                            key={interest}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FF4D2E]/20 text-[#E23B1C] dark:text-[#FF8566] text-[11px] font-semibold border border-[#FF4D2E]/30"
                                        >
                                            <span>{interest}</span>
                                            <button
                                                type="button"
                                                onClick={() => toggleInterest(interest)}
                                                className="hover:text-[#0E1116] dark:hover:text-white cursor-pointer ml-1"
                                                aria-label={`Remove ${interest}`}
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
                                className="flex-1 py-2.5 px-3.5 text-xs rounded-xl bg-[#F7F6F3] dark:bg-slate-900 border border-black/15 dark:border-white/15 focus:border-[#FF4D2E] text-[#0E1116] dark:text-white focus:outline-none"
                            />
                            <button
                                type="submit"
                                disabled={!customInterestInput.trim()}
                                className="py-2.5 px-4 rounded-xl bg-black/10 dark:bg-white/10 hover:bg-black/15 dark:hover:bg-white/15 disabled:opacity-40 text-xs font-bold text-[#0E1116] dark:text-white transition-colors cursor-pointer"
                            >
                                {ar ? 'إضافة' : 'Add'}
                            </button>
                        </form>

                        {/* Optional Accordion: Have a project? Add it optionally without pressure */}
                        <div className="pt-3 border-t border-black/10 dark:border-white/10">
                            <button
                                type="button"
                                onClick={() => setShowProjectFields((prev) => !prev)}
                                className="w-full flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 hover:text-[#0E1116] dark:hover:text-white transition-colors cursor-pointer py-1"
                            >
                                <span className="flex items-center gap-1.5 font-medium">
                                    <span className="material-symbols-outlined text-[15px] text-[#E23B1C] dark:text-[#FF8566]">rocket_launch</span>
                                    {ar ? 'هل لديك مشروع سابق ترغب بإبرازه؟ (اختياري تماماً)' : 'Have a project you want to mention? (Optional)'}
                                </span>
                                <span className="material-symbols-outlined text-[16px]">
                                    {showProjectFields ? 'expand_less' : 'expand_more'}
                                </span>
                            </button>

                            {showProjectFields && (
                                <div className="mt-2 space-y-2 p-3.5 rounded-xl bg-[#ffffff]/80 dark:bg-slate-950/80 border border-black/10 dark:border-white/10 max-w-2xl">
                                    <input
                                        type="text"
                                        value={formData.projects[0]?.title || ''}
                                        onChange={(e) => handleUpdateProject(0, 'title', e.target.value)}
                                        placeholder={ar ? 'اسم المشروع (مثال: Smart Task Manager)' : 'Project title'}
                                        className="w-full py-2.5 px-3.5 text-xs rounded-lg bg-[#F7F6F3] dark:bg-slate-900 border border-black/15 dark:border-white/15 focus:border-[#FF4D2E] text-[#0E1116] dark:text-white focus:outline-none"
                                    />
                                    <input
                                        type="text"
                                        value={formData.projects[0]?.desc || ''}
                                        onChange={(e) => handleUpdateProject(0, 'desc', e.target.value)}
                                        placeholder={ar ? 'وصف مختصر للمشروع أو التقنيات المستخدمة...' : 'Brief description...'}
                                        className="w-full py-2.5 px-3.5 text-xs rounded-lg bg-[#F7F6F3] dark:bg-slate-900 border border-black/15 dark:border-white/15 focus:border-[#FF4D2E] text-[#0E1116] dark:text-white focus:outline-none"
                                    />
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* Bottom Actions Bar (Spacious Full Width) */}
            <div className="max-w-5xl w-full mx-auto pt-4 border-t border-black/10 dark:border-white/10">
                <div className="max-w-md mx-auto space-y-2">
                    {currentStep === 1 && (
                        <button
                            type="button"
                            onClick={handleNext}
                            disabled={!isStep1Valid}
                            className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-[#FF4D2E] to-[#FF6B4A] hover:from-[#e03e22] hover:to-[#FF4D2E] disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-sm shadow-[0_0_20px_rgba(255,77,46,0.35)] transition-all active:scale-98 flex items-center justify-center gap-2 cursor-pointer"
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
                            className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-[#FF4D2E] to-[#FF6B4A] hover:from-[#e03e22] hover:to-[#FF4D2E] disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-sm shadow-[0_0_20px_rgba(255,77,46,0.35)] transition-all active:scale-98 flex items-center justify-center gap-2 cursor-pointer"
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
                                className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-[#FF4D2E] to-[#FF6B4A] hover:from-[#e03e22] hover:to-[#FF4D2E] text-white font-bold text-sm shadow-[0_0_20px_rgba(255,77,46,0.35)] transition-all active:scale-98 flex items-center justify-center gap-2 cursor-pointer"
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
                                className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-[#FF4D2E] to-[#FF6B4A] hover:from-[#e03e22] hover:to-[#FF4D2E] text-white font-bold text-sm shadow-[0_0_25px_rgba(255,77,46,0.4)] transition-all active:scale-98 flex items-center justify-center gap-2 cursor-pointer"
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
                                        <span>{ar ? 'حفظ والدخول (Save & Enter)' : 'Save & Enter'}</span>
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
