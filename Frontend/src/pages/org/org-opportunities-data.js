// بيانات فرص المنظمة المشتركة بين صفحة الفرص وصفحة المتقدمين ومركز التقارير
import { resolveOpportunityStatus, resolveRegistrationStatus, resolveRegistrationClosedReason } from '../../utils/opportunityStatus'
import { readJSON, writeJSON } from '../../utils/storage'

// الفرص المعرفة في النظام للتعديل السريع والاختبار — مصدر وحيد للبيانات الكاملة لكل فرصة بذرية
// (مستوردة من هون في org-create-event.jsx لتعبئة فورم التعديل، بدل نسخة منفصلة كانت موجودة هناك)
export const KNOWN_OPPORTUNITIES = {
    'evt-1': {
        id: 'evt-1',
        title: 'Global AI Innovation Challenge',
        titleEn: 'Global AI Innovation Challenge',
        titleAr: 'تحدي الابتكار العالمي للذكاء الاصطناعي',
        name: 'Global AI Innovation Challenge',
        nameAr: 'تحدي الابتكار العالمي للذكاء الاصطناعي',
        category: 'Competition',
        status: 'live', // مباشر
        applicantsCount: 98,
        participationType: 'Both / Solo & Team',
        minTeamSize: '2',
        maxTeamSize: '4',
        startDate: '2026-10-15',
        endDate: '2026-11-15',
        location: 'Remote - Cloud Innovation Hub (Virtual)',
        locationEn: 'Remote - Cloud Innovation Hub (Virtual)',
        locationAr: 'عن بعد - منصة الابتكار السحابية (Virtual)',
        description: 'An international tech hackathon dedicated to creating groundbreaking Generative AI & Deep Learning solutions for sustainability and Saudi Vision 2030.',
        descriptionEn: 'An international tech hackathon dedicated to creating groundbreaking Generative AI & Deep Learning solutions for sustainability and Saudi Vision 2030.',
        descriptionAr: 'هاكاثون تقني دولي يهدف لتطوير حلول مبتكرة في الذكاء الاصطناعي التوليدي والتعلم العميق لمواجهة تحديات الاستدامة ورؤية المملكة 2030.',
        requirements: 'Proficiency in Python/JavaScript, understanding of machine learning frameworks and prompt engineering.',
        requirementsEn: 'Proficiency in Python/JavaScript, understanding of machine learning frameworks and prompt engineering.',
        requirementsAr: 'إتقان لغات البرمجة (Python / JavaScript)، وفهم أساسيات نماذج الذكاء الاصطناعي ومكتبات التعلم الآلي.',
        prize: '$25,000 Cash Prize Pool for top 3 teams + Business Incubator Sponsorship',
        prizeEn: '$25,000 Cash Prize Pool for top 3 teams + Business Incubator Sponsorship',
        prizeAr: '100,000 ريال جوائز نقدية موزعة على المراكز الثلاثة الأولى + رعاية حاضنة أعمال',
        coverName: 'ai-global-challenge.jpg'
    },
    'evt-2': {
        id: 'evt-2',
        title: 'Frontend Wizards',
        titleEn: 'Frontend Wizards',
        titleAr: 'معالجو الواجهة الأمامية',
        name: 'Frontend Wizards',
        nameAr: 'معالجو الواجهة الأمامية',
        category: 'Competition',
        status: 'ended', // منتهي
        applicantsCount: 150,
        participationType: 'Both / Solo & Team',
        minTeamSize: '2',
        maxTeamSize: '3',
        startDate: '2026-09-01',
        endDate: '2026-09-15',
        location: 'Riyadh - King Abdullah Financial District (KAFD)',
        locationEn: 'Riyadh - King Abdullah Financial District (KAFD)',
        locationAr: 'الرياض - مركز الملك عبد الله المالي',
        description: 'Specialized hackathon in modern web UI design, interactive frontend architectures, and reactive UX patterns.',
        descriptionEn: 'Specialized hackathon in modern web UI design, interactive frontend architectures, and reactive UX patterns.',
        descriptionAr: 'هاكاثون متخصص في تصميم وبرمجة واجهات المستخدم التفاعلية وتطبيقات الويب الحديثة.',
        requirements: 'Demonstrated experience in React, modern Tailwind CSS, and UX micro-interactions.',
        requirementsEn: 'Demonstrated experience in React, modern Tailwind CSS, and UX micro-interactions.',
        requirementsAr: 'خبرة في React و CSS المعاصر وتجربة المستخدم.',
        prize: '$8,000 Prize Pool for Winners',
        prizeEn: '$8,000 Prize Pool for Winners',
        prizeAr: '30,000 ريال جوائز للفائزين',
        coverName: 'frontend-wizards.jpg'
    },
    'evt-3': {
        id: 'evt-3',
        title: 'Startup Challenge',
        titleEn: 'Startup Challenge',
        titleAr: 'تحدي الشركات الناشئة',
        name: 'Startup Challenge',
        nameAr: 'تحدي الشركات الناشئة',
        category: 'Competition',
        status: 'upcoming', // قادم
        applicantsCount: 84,
        participationType: 'Team Only',
        minTeamSize: '2',
        maxTeamSize: '5',
        startDate: '2026-11-20',
        endDate: '2026-11-25',
        location: 'Riyadh International Convention & Exhibition Center',
        locationEn: 'Riyadh International Convention & Exhibition Center',
        locationAr: 'مركز الرياض الدولي للمؤتمرات',
        description: 'Intensive startup accelerator hackathon transforming early-stage ideas into viable, venture-backed business models.',
        descriptionEn: 'Intensive startup accelerator hackathon transforming early-stage ideas into viable, venture-backed business models.',
        descriptionAr: 'مسابقة مكثفة لتسريع أفكار المشاريع الريادية وتحويلها إلى نماذج أعمال حقيقية قابلة للاستثمار.',
        requirements: 'Cross-functional team of at least 2 and at most 5 members with a working pitch deck.',
        requirementsEn: 'Cross-functional team of at least 2 and at most 5 members with a working pitch deck.',
        requirementsAr: 'فريق عمل متكامل لا يقل عن عضوين ولا يزيد عن 5 أعضاء.',
        prize: '$15,000 Seed Grant for each qualified team',
        prizeEn: '$15,000 Seed Grant for each qualified team',
        prizeAr: '50,000 ريال دعم أولي لكل فريق متأهل',
        coverName: 'startup-challenge.jpg'
    },
    'evt-4': {
        id: 'evt-4',
        title: 'DevOps Masterclass',
        titleEn: 'DevOps Masterclass',
        titleAr: 'دورة ديف أوبس الاحترافية',
        name: 'DevOps Masterclass',
        nameAr: 'دورة ديف أوبس الاحترافية',
        category: 'Workshop',
        status: 'pending', // معلق
        applicantsCount: 0,
        participationType: 'Solo Only',
        minTeamSize: '',
        maxTeamSize: '',
        startDate: '2026-11-01',
        endDate: '2026-11-03',
        location: 'Online Live Stream (Zoom)',
        locationEn: 'Online Live Stream (Zoom)',
        locationAr: 'عبر الإنترنت (Zoom Live)',
        description: 'Hands-on intensive masterclass covering CI/CD pipelines, Docker containers, Kubernetes clusters, and cloud automation.',
        descriptionEn: 'Hands-on intensive masterclass covering CI/CD pipelines, Docker containers, Kubernetes clusters, and cloud automation.',
        descriptionAr: 'برنامج عملي مكثف يغطي أحدث ممارسات CI/CD و Docker و Kubernetes وأتمتة النشر السحابي.',
        requirements: 'Foundational knowledge of Linux environments and command-line shell scripts.',
        requirementsEn: 'Foundational knowledge of Linux environments and command-line shell scripts.',
        requirementsAr: 'معرفة أساسية بأنظمة لينكس وأوامر سطر الأوامر.',
        prize: '',
        prizeEn: '',
        prizeAr: '',
        coverName: null
    },
    'evt-5': {
        id: 'evt-5',
        title: 'Cloud Native Bootcamp',
        titleEn: 'Cloud Native Bootcamp',
        titleAr: 'معسكر التقنيات السحابية',
        name: 'Cloud Native Bootcamp',
        nameAr: 'معسكر التقنيات السحابية',
        category: 'Course',
        status: 'ended', // منتهي
        applicantsCount: 42,
        participationType: 'Solo Only',
        minTeamSize: '',
        maxTeamSize: '',
        startDate: '2026-08-10',
        endDate: '2026-08-25',
        location: 'Remote Online',
        locationEn: 'Remote Online',
        locationAr: 'عن بعد',
        description: 'Advanced engineering bootcamp covering distributed cloud-native infrastructure architectures.',
        descriptionEn: 'Advanced engineering bootcamp covering distributed cloud-native infrastructure architectures.',
        descriptionAr: 'دورة تدريبية متقدمة في البنية التحتية السحابية.',
        requirements: 'Basic understanding of cloud computing and microservices architectures.',
        requirementsEn: 'Basic understanding of cloud computing and microservices architectures.',
        requirementsAr: 'معرفة بأساسيات الحوسبة السحابية.',
        prize: '',
        prizeEn: '',
        prizeAr: '',
        coverName: null
    },
    'evt-6': {
        id: 'evt-6',
        title: 'Cybersecurity Defense Challenge',
        titleEn: 'Cybersecurity Defense Challenge',
        titleAr: 'تحدي الدفاع السيبراني المتقدم',
        name: 'Cybersecurity Defense Challenge',
        nameAr: 'تحدي الدفاع السيبراني المتقدم',
        category: 'Competition',
        status: 'rejected', // مرفوض
        rejectionReason: 'Event agenda is missing the certified cybersecurity accreditation and detailed venue safety plan. Please attach the required approvals.',
        rejectionReasonAr: 'أجندة الفعالية تفتقر إلى الاعتماد الأكاديمي المطلوب وخطة السلامة للمقر الحضوري. يرجى إرفاق الموافقات اللازمة.',
        applicantsCount: 0,
        participationType: 'Team Only',
        minTeamSize: '3',
        maxTeamSize: '5',
        startDate: '2026-12-10',
        endDate: '2026-12-15',
        location: 'Riyadh - King Salman Science Oasis',
        locationEn: 'Riyadh - King Salman Science Oasis',
        locationAr: 'الرياض - واحة الملك سلمان للعلوم',
        description: 'Capture-the-flag cybersecurity tournament focusing on defending distributed network endpoints and patching zero-day exploits.',
        descriptionEn: 'Capture-the-flag cybersecurity tournament focusing on defending distributed network endpoints and patching zero-day exploits.',
        descriptionAr: 'مسابقة التقاط العلم السيبرانية لحماية الأنظمة الموزعة وكشف الثغرات الحرجة.',
        requirements: 'Solid background in ethical hacking, penetration testing, and network analysis.',
        requirementsEn: 'Solid background in ethical hacking, penetration testing, and network analysis.',
        requirementsAr: 'معرفة قوية بأمن المعلومات واختبار الاختراق الأخلاقي.',
        prize: '$20,000 for top 3 defending teams',
        prizeEn: '$20,000 for top 3 defending teams',
        prizeAr: '75,000 ريال للفائزين بالمراكز الثلاثة الأولى',
        coverName: null
    },
    'evt-7': {
        id: 'evt-7',
        title: 'Smart Cities Hackathon',
        titleEn: 'Smart Cities Hackathon',
        titleAr: 'هاكاثون المدن الذكية',
        name: 'Smart Cities Hackathon',
        nameAr: 'هاكاثون المدن الذكية',
        category: 'Competition',
        status: 'live', // مباشر
        applicantsCount: 36,
        participationType: 'Team Only',
        minTeamSize: '2',
        maxTeamSize: '5',
        startDate: '2026-10-25',
        endDate: '2026-11-20',
        location: 'Amman - King Hussein Business Park',
        locationEn: 'Amman - King Hussein Business Park',
        locationAr: 'عمّان - مجمع الملك الحسين للأعمال',
        description: 'A hands-on hackathon where teams build solutions for urban mobility, energy efficiency, and smarter public services.',
        descriptionEn: 'A hands-on hackathon where teams build solutions for urban mobility, energy efficiency, and smarter public services.',
        descriptionAr: 'هاكاثون تطبيقي تبني فيه الفرق حلولاً للتنقل الحضري وكفاءة الطاقة وتطوير الخدمات العامة الذكية.',
        requirements: 'Basic programming skills and interest in IoT or data analysis.',
        requirementsEn: 'Basic programming skills and interest in IoT or data analysis.',
        requirementsAr: 'مهارات برمجية أساسية واهتمام بإنترنت الأشياء أو تحليل البيانات.',
        prize: '$10,000 for the top 3 teams',
        prizeEn: '$10,000 for the top 3 teams',
        prizeAr: '7,000 دينار للفرق الثلاثة الأولى',
        coverName: null
    },
    'evt-8': {
        id: 'evt-8',
        title: 'Mobile Apps Workshop',
        titleEn: 'Mobile Apps Workshop',
        titleAr: 'ورشة تطوير تطبيقات الجوال',
        name: 'Mobile Apps Workshop',
        nameAr: 'ورشة تطوير تطبيقات الجوال',
        category: 'Workshop',
        status: 'rejected', // مرفوض
        rejectionReason: 'The workshop description is too brief and the requirements are too vague. Please add a detailed agenda and clear participant requirements.',
        rejectionReasonAr: 'وصف الورشة مختصر جداً والمتطلبات غير واضحة. يرجى إضافة جدول تفصيلي للورشة ومتطلبات واضحة للمشاركين.',
        applicantsCount: 0,
        participationType: '',
        minTeamSize: '',
        maxTeamSize: '',
        startDate: '2026-12-01',
        endDate: '2026-12-03',
        location: 'Online - Zoom',
        locationEn: 'Online - Zoom',
        locationAr: 'عبر الإنترنت - زووم',
        description: 'Intro to building mobile apps with Flutter.',
        descriptionEn: 'Intro to building mobile apps with Flutter.',
        descriptionAr: 'مقدمة في بناء تطبيقات الجوال باستخدام فلاتر.',
        requirements: 'A laptop.',
        requirementsEn: 'A laptop.',
        requirementsAr: 'جهاز لابتوب.',
        prize: '',
        prizeEn: '',
        prizeAr: '',
        coverName: null
    }
}

// الوصف المختصر (meta) وتاريخ آخر موعد وزر الإجراء الرئيسي لكل فرصة بذرية — نصوص جاهزة منسّقة لعرض القائمة
const INITIAL_OPPORTUNITIES_META = [
    { id: 'evt-7', meta: 'Hackathon · In-person · Amman', metaAr: 'هاكاثون · حضوري · عمّان', deadline: 'Nov 20, 2026', primaryAction: 'applicants' },
    { id: 'evt-1', meta: 'Hackathon · Remote · Teams of 2-4', metaAr: 'هاكاثون · عن بعد · فرق من 2-4', deadline: 'Nov 15, 2026', primaryAction: 'applicants' },
    { id: 'evt-3', meta: 'Competition · Entrepreneurship', metaAr: 'مسابقة · ريادة أعمال', deadline: 'Nov 25, 2026', primaryAction: 'applicants' },
    { id: 'evt-4', meta: 'Workshop · Online · Cloud Engineering', metaAr: 'ورشة عمل · عبر الإنترنت · هندسة السحابة', deadline: 'Nov 3, 2026', primaryAction: 'edit' },
    { id: 'evt-2', meta: 'Hackathon · Web Development', metaAr: 'هاكاثون · تطوير الويب', deadline: 'Closed', primaryAction: 'report' },
    { id: 'evt-5', meta: 'Course · Infrastructure', metaAr: 'دورة تدريبية · بنية تحتية', deadline: 'Closed', primaryAction: 'report' },
    { id: 'evt-6', meta: 'Competition · In-person · Riyadh', metaAr: 'مسابقة · حضورية · الرياض', deadline: 'Dec 15, 2026', primaryAction: 'resubmit' },
    { id: 'evt-8', meta: 'Workshop · Online · Flutter', metaAr: 'ورشة عمل · عبر الإنترنت · فلاتر', deadline: 'Dec 3, 2026', primaryAction: 'resubmit' },
]

// دمج النصوص الجاهزة أعلاه مع المصدر الوحيد للحقائق (KNOWN_OPPORTUNITIES)، بدل نسخة ثانية مستقلة
// من العنوان/التواريخ/عدد المتقدمين/الحالة كانت بإمكانها تتباعد عن بعضها بالخطأ عند أي تعديل مستقبلي
const INITIAL_OPPORTUNITIES = INITIAL_OPPORTUNITIES_META.map(({ id, ...meta }) => {
    const source = KNOWN_OPPORTUNITIES[id]
    return {
        id,
        name: source.titleEn,
        nameAr: source.titleAr,
        status: source.status,
        startDate: source.startDate,
        endDate: source.endDate,
        applicants: source.applicantsCount,
        ...(source.rejectionReason ? { rejectionReason: source.rejectionReason, rejectionReasonAr: source.rejectionReasonAr } : {}),
        ...meta,
    }
})

const KNOWN_EVENT_NAMES = {
    'evt-1': { en: 'Global AI Innovation Challenge', ar: 'تحدي الابتكار العالمي للذكاء الاصطناعي' },
    'evt-2': { en: 'Frontend Wizards', ar: 'معالجو الواجهة الأمامية' },
    'evt-3': { en: 'Startup Challenge', ar: 'تحدي الشركات الناشئة' },
    'evt-4': { en: 'DevOps Masterclass', ar: 'دورة ديف أوبس الاحترافية' },
    'evt-5': { en: 'Cloud Native Bootcamp', ar: 'معسكر التقنيات السحابية' },
    'evt-6': { en: 'Cybersecurity Defense Challenge', ar: 'تحدي الدفاع السيبراني المتقدم' },
    'evt-7': { en: 'Smart Cities Hackathon', ar: 'هاكاثون المدن الذكية' },
    'evt-8': { en: 'Mobile Apps Workshop', ar: 'ورشة تطوير تطبيقات الجوال' },
}

const KNOWN_EVENT_METAS = {
    'evt-1': { en: 'Hackathon · Remote · Teams of 2-4', ar: 'هاكاثون · عن بعد · فرق من 2-4' },
    'evt-2': { en: 'Hackathon · Web Development', ar: 'هاكاثون · تطوير الويب' },
    'evt-3': { en: 'Competition · Entrepreneurship', ar: 'مسابقة · ريادة أعمال' },
    'evt-4': { en: 'Workshop · Online · Cloud Engineering', ar: 'ورشة عمل · عبر الإنترنت · هندسة السحابة' },
    'evt-5': { en: 'Course · Infrastructure', ar: 'دورة تدريبية · بنية تحتية' },
    'evt-6': { en: 'Competition · In-person · Riyadh', ar: 'مسابقة · حضورية · الرياض' },
    'evt-7': { en: 'Hackathon · In-person · Amman', ar: 'هاكاثون · حضوري · عمّان' },
    'evt-8': { en: 'Workshop · Online · Flutter', ar: 'ورشة عمل · عبر الإنترنت · فلاتر' },
}

export const ARABIC_TO_ENGLISH_TERMS = {
    'مسابقة': 'Competition',
    'مسابقات': 'Competitions',
    'فعالية': 'Event',
    'فعاليات': 'Events',
    'ورشة عمل': 'Workshop',
    'ورش عمل': 'Workshops',
    'دورة': 'Course',
    'دورة تدريبية': 'Training Course',
    'دورات': 'Courses',
    'هاكاثون': 'Hackathon',
    'تحدي': 'Challenge',
    'عن بعد': 'Remote',
    'حضورية': 'In-person',
    'حضوري': 'In-person',
    'عبر الإنترنت': 'Online',
    'الرياض': 'Riyadh',
    'فرصة جديدة': 'New Opportunity',
    'مسابقة جديدة': 'New Competition',
    'تحدي الشركات الناشئة': 'Startup Challenge',
    'تحدي الدفاع السيبراني المتقدم': 'Cybersecurity Defense Challenge',
    'تحدي الابتكار العالمي للذكاء الاصطناعي': 'Global AI Innovation Challenge',
    'معالجو الواجهة الأمامية': 'Frontend Wizards',
    'دورة ديف أوبس الاحترافية': 'DevOps Masterclass',
    'معسكر التقنيات السحابية': 'Cloud Native Bootcamp',
    'ريادة أعمال': 'Entrepreneurship',
    'هندسة السحابة': 'Cloud Engineering',
    'تطوير الويب': 'Web Development',
    'بنية تحتية': 'Infrastructure',
}

const ENGLISH_TO_ARABIC_TERMS = Object.fromEntries(
    Object.entries(ARABIC_TO_ENGLISH_TERMS).map(([ar, en]) => [en.toLowerCase(), ar])
)

export function translateArabicStringToEnglish(str) {
    if (!str || typeof str !== 'string') return ''
    const trimmed = str.trim()
    if (ARABIC_TO_ENGLISH_TERMS[trimmed]) {
        return ARABIC_TO_ENGLISH_TERMS[trimmed]
    }
    // Handle separator patterns like "مسابقة · عن بعد" or "مسابقة · ريادة أعمال"
    if (trimmed.includes('·')) {
        return trimmed
            .split('·')
            .map(part => {
                const p = part.trim()
                return ARABIC_TO_ENGLISH_TERMS[p] || translateArabicStringToEnglish(p) || p
            })
            .join(' · ')
    }
    for (const [ar, en] of Object.entries(ARABIC_TO_ENGLISH_TERMS)) {
        if (trimmed === ar) return en
    }
    let converted = trimmed
    for (const [ar, en] of Object.entries(ARABIC_TO_ENGLISH_TERMS)) {
        converted = converted.replaceAll(ar, en)
    }
    if (/[\u0600-\u06FF]/.test(converted)) {
        return 'Opportunity'
    }
    return converted.trim()
}

export function translateEnglishStringToArabic(str) {
    if (!str || typeof str !== 'string') return ''
    const trimmed = str.trim()
    const lower = trimmed.toLowerCase()
    if (ENGLISH_TO_ARABIC_TERMS[lower]) {
        return ENGLISH_TO_ARABIC_TERMS[lower]
    }
    if (trimmed.includes('·')) {
        return trimmed
            .split('·')
            .map(part => {
                const p = part.trim()
                return ENGLISH_TO_ARABIC_TERMS[p.toLowerCase()] || p
            })
            .join(' · ')
    }
    if (lower === 'opportunity' || lower === 'new opportunity') return 'فرصة جديدة'
    if (lower === 'competition' || lower === 'new competition') return 'مسابقة جديدة'
    if (lower === 'event') return 'فعالية'
    if (lower === 'workshop') return 'ورشة عمل'
    if (lower === 'course') return 'دورة تدريبية'
    return trimmed
}

// يحسم القيمة الإنجليزية/العربية لحقل نصي ثنائي اللغة من نص خام واحد: يرجع القيمة الصريحة
// الموجودة أصلاً لكل لغة، وإلا يبحث بقاموس عبارات معروفة أولاً، وإلا (لو translateFallback فعّالة)
// يستخدم محرك الترجمة الآلي، وإلا يُرجع النص الخام كما هو. مصدر وحيد مشترك بين كل صفحات المنظمة
// بدل نسخ مستقلة من نفس منطق الحسم لكل حقل بكل صفحة.
export function resolveLocalizedText(raw, existingEn, existingAr, phrasesArToEn = {}, phrasesEnToAr = {}, { translateFallback = true } = {}) {
    const isArabic = /[؀-ۿ]/.test(raw || '')
    const autoEn = translateFallback ? translateArabicStringToEnglish(raw) : raw
    const autoAr = translateFallback ? translateEnglishStringToArabic(raw) : raw
    const en = existingEn || (!isArabic ? raw : (phrasesArToEn[raw] || autoEn))
    const ar = existingAr || (isArabic ? raw : (phrasesEnToAr[raw] || autoAr))
    return { en, ar }
}

export function formatMetaCategory(category, isRtl) {
    if (!category) return isRtl ? 'فعالية' : 'Event'
    const cat = String(category).trim().toLowerCase()
    if (cat === 'competition' || cat === 'مسابقة' || cat === 'مسابقات') return isRtl ? 'مسابقة' : 'Competition'
    if (cat === 'event' || cat === 'فعالية' || cat === 'فعاليات') return isRtl ? 'فعالية' : 'Event'
    if (cat === 'workshop' || cat === 'ورشة عمل' || cat === 'ورش عمل') return isRtl ? 'ورشة عمل' : 'Workshop'
    if (cat === 'course' || cat === 'دورة' || cat === 'دورة تدريبية' || cat === 'دورات') return isRtl ? 'دورة' : 'Course'
    if (cat === 'hackathon' || cat === 'هاكاثون') return isRtl ? 'هاكاثون' : 'Hackathon'
    return category
}

export function formatDeadline(deadline, isRtl) {
    if (!deadline) return isRtl ? 'غير محدد' : 'TBD'
    const trimmed = String(deadline).trim()
    if (trimmed.toLowerCase() === 'closed') return isRtl ? 'مغلق' : 'Closed'
    if (trimmed.toLowerCase() === 'upcoming') return isRtl ? 'قادم' : 'Upcoming'
    if (trimmed.toLowerCase() === 'tbd') return isRtl ? 'يحدد لاحقاً' : 'TBD'

    if (isRtl) {
        return trimmed
            .replace(/Jan\w*/i, 'يناير')
            .replace(/Feb\w*/i, 'فبراير')
            .replace(/Mar\w*/i, 'مارس')
            .replace(/Apr\w*/i, 'أبريل')
            .replace(/May/i, 'مايو')
            .replace(/Jun\w*/i, 'يونيو')
            .replace(/Jul\w*/i, 'يوليو')
            .replace(/Aug\w*/i, 'أغسطس')
            .replace(/Sep\w*/i, 'سبتمبر')
            .replace(/Oct\w*/i, 'أكتوبر')
            .replace(/Nov\w*/i, 'نوفمبر')
            .replace(/Dec\w*/i, 'ديسمبر')
    } else {
        return trimmed
            .replace(/يناير/g, 'Jan')
            .replace(/فبراير/g, 'Feb')
            .replace(/مارس/g, 'Mar')
            .replace(/أبريل/g, 'Apr')
            .replace(/مايو/g, 'May')
            .replace(/يونيو/g, 'Jun')
            .replace(/يوليو/g, 'Jul')
            .replace(/أغسطس/g, 'Aug')
            .replace(/سبتمبر/g, 'Sep')
            .replace(/أكتوبر/g, 'Oct')
            .replace(/نوفمبر/g, 'Nov')
            .replace(/ديسمبر/g, 'Dec')
            .replace(/مغلق/g, 'Closed')
            .replace(/قادم/g, 'Upcoming')
    }
}

export function getDisplayName(opp, isRtl) {
    if (!opp) return ''
    const known = KNOWN_EVENT_NAMES[opp.id] || null

    if (isRtl) {
        // Arabic Mode: Return Arabic name
        if (opp.titleAr && /[\u0600-\u06FF]/.test(opp.titleAr)) return opp.titleAr
        if (opp.nameAr && /[\u0600-\u06FF]/.test(opp.nameAr)) return opp.nameAr
        if (opp.title && /[\u0600-\u06FF]/.test(opp.title)) return opp.title
        if (opp.name && /[\u0600-\u06FF]/.test(opp.name)) return opp.name
        if (known?.ar) return known.ar
        const raw = opp.title || opp.name || ''
        return translateEnglishStringToArabic(raw) || 'فرصة جديدة'
    } else {
        // English Mode: MUST NEVER return Arabic!
        if (opp.titleEn && !/[\u0600-\u06FF]/.test(opp.titleEn)) return opp.titleEn
        if (opp.nameEn && !/[\u0600-\u06FF]/.test(opp.nameEn)) return opp.nameEn
        if (opp.title && !/[\u0600-\u06FF]/.test(opp.title)) return opp.title
        if (opp.name && !/[\u0600-\u06FF]/.test(opp.name)) return opp.name
        if (known?.en) return known.en
        const raw = opp.title || opp.name || opp.titleAr || opp.nameAr || ''
        return translateArabicStringToEnglish(raw) || 'Opportunity'
    }
}

export function getDisplayMeta(opp, isRtl) {
    if (!opp) return ''
    const known = KNOWN_EVENT_METAS[opp.id] || null

    if (isRtl) {
        if (opp.metaAr && /[\u0600-\u06FF]/.test(opp.metaAr)) return opp.metaAr
        if (known?.ar) return known.ar
        if (opp.meta && /[\u0600-\u06FF]/.test(opp.meta)) return opp.meta
        const raw = opp.meta || ''
        return translateEnglishStringToArabic(raw) || `${formatMetaCategory(opp.category, true)} · عن بعد`
    } else {
        if (opp.meta && !/[\u0600-\u06FF]/.test(opp.meta)) return opp.meta
        if (known?.en) return known.en
        const raw = opp.meta || opp.metaAr || ''
        return translateArabicStringToEnglish(raw) || `${formatMetaCategory(opp.category, false)} · Remote`
    }
}

export const STATUS_BADGE = {
    live:     { cls: 'badge badge--active',    label: 'Live',             labelAr: 'مباشر' },
    pending:  { cls: 'badge badge--pending',   label: 'Pending Approval', labelAr: 'معلق' },
    upcoming: { cls: 'badge badge--upcoming',  label: 'Upcoming',         labelAr: 'قادم' },
    ended:    { cls: 'badge badge--completed', label: 'Ended',            labelAr: 'منتهي' },
    rejected: { cls: 'badge badge--rejected',  label: 'Rejected',         labelAr: 'مرفوض' },
}

export const OPP_STORAGE_KEY = 'eventify:org-opportunities'
export const PUBLISHED_KEY = 'eventify:published-events'
export const DRAFT_KEY = 'eventify:event-draft'
// فرص البذور الثابتة (INITIAL_OPPORTUNITIES) ما إلها سجل بـlocalStorage أصلاً لحذفه، فنحتفظ
// بقائمة IDs محذوفة صراحةً ونستبعدها عند القراءة، بدل ما نحاول نحذف شي مش مخزّن هناك
const DELETED_KEY = 'eventify:deleted-opportunities'

export function isGibberish(text) {
    if (!text || typeof text !== 'string') return true
    const trimmed = text.trim()
    if (!trimmed) return true
    if (/^(erfgtrht|asdf|qwerty|test|aaaa|zzzz)$/i.test(trimmed)) return true
    return false
}

function sanitizeOrEnrichOpportunity(item) {
    if (!item) return item

    const rawTitle = (item.title || item.name || '').trim()
    const isGenericOrArabicTitle = rawTitle === 'مسابقة' || rawTitle === 'مسابقة جديدة' || rawTitle === 'Competition' || !rawTitle || isGibberish(rawTitle)
    const { en: titleEn, ar: titleAr } = isGenericOrArabicTitle
        ? { en: 'Tech Innovation Challenge', ar: 'مسابقة الابتكار التقني' }
        : resolveLocalizedText(rawTitle, item.titleEn, item.titleAr)

    const rawLoc = (item.location || item.locationEn || item.locationAr || '').trim()
    const isBadLoc = isGibberish(rawLoc)
    const { en: locationEn, ar: locationAr } = isBadLoc
        ? { en: '', ar: '' }
        : resolveLocalizedText(rawLoc, item.locationEn, item.locationAr)

    return {
        ...item,
        titleEn,
        titleAr,
        name: titleEn,
        nameAr: titleAr,
        locationEn,
        locationAr,
        location: locationEn,
    }
}

// السطر المختصر تحت اسم الفرصة: التصنيف ثم المكان الذي كتبه المنظم (إن وُجد)
function buildMeta(category, location) {
    return [category, location].filter(Boolean).join(' · ')
}

export function loadAllOpportunities() {
    let list = [...INITIAL_OPPORTUNITIES]
    let deletedIds = []
    try {
        deletedIds = readJSON(DELETED_KEY, [])
    } catch { /* ignore */ }
    try {
        // قراءة الفعاليات المحدثة
        const storedOpps = readJSON(OPP_STORAGE_KEY, [])
        storedOpps.forEach(rawUpdated => {
            const updated = sanitizeOrEnrichOpportunity(rawUpdated)
            const idx = list.findIndex(o => o.id === updated.id)
            const known = KNOWN_EVENT_NAMES[updated.id]
            const titleHasArabic = /[\u0600-\u06FF]/.test(updated.title || updated.name || '')
            const nameEn = updated.titleEn || (!titleHasArabic && updated.title ? updated.title : '') || (updated.name && !/[\u0600-\u06FF]/.test(updated.name) ? updated.name : '') || known?.en || translateArabicStringToEnglish(updated.title || updated.name) || 'Opportunity'
            const nameAr = updated.titleAr || (titleHasArabic && updated.title ? updated.title : '') || (updated.nameAr && /[\u0600-\u06FF]/.test(updated.nameAr) ? updated.nameAr : '') || known?.ar || (updated.name && /[\u0600-\u06FF]/.test(updated.name) ? updated.name : '') || 'فرصة جديدة'
            const catEn = formatMetaCategory(updated.category, false)
            const catAr = formatMetaCategory(updated.category, true)

            if (idx >= 0) {
                list[idx] = { 
                    ...list[idx], 
                    ...updated,
                    titleEn: nameEn,
                    titleAr: nameAr,
                    name: nameEn,
                    nameAr: nameAr,
                    meta: buildMeta(catEn, updated.locationEn || list[idx].locationEn) || `${catEn} · Remote`,
                    metaAr: buildMeta(catAr, updated.locationAr || list[idx].locationAr) || `${catAr} · عن بعد`,
                    applicants: updated.applicantsCount ?? updated.applicants ?? list[idx].applicants,
                }
            } else {
                list.unshift({
                    id: updated.id,
                    titleEn: nameEn,
                    titleAr: nameAr,
                    name: nameEn,
                    nameAr: nameAr,
                    meta: updated.meta || buildMeta(catEn, updated.locationEn),
                    metaAr: updated.metaAr || buildMeta(catAr, updated.locationAr),
                    status: updated.status || 'pending',
                    startDate: updated.startDate,
                    endDate: updated.endDate,
                    registrationStartDate: updated.registrationStartDate,
                    registrationEndDate: updated.registrationEndDate,
                    capacity: updated.capacity,
                    rejectionReason: updated.rejectionReason,
                    rejectionReasonAr: updated.rejectionReasonAr,
                    deadline: updated.endDate || 'Upcoming',
                    applicants: updated.applicantsCount || 0,
                    primaryAction: updated.status === 'ended' ? 'report' : 'edit'
                })
            }
        })

        // قراءة الفعاليات المنشورة حديثاً
        const published = readJSON(PUBLISHED_KEY, [])
        published.forEach(rawPub => {
            const pub = sanitizeOrEnrichOpportunity(rawPub)
            const exists = list.some(o => o.id === pub.id)
            if (!exists) {
                const known = KNOWN_EVENT_NAMES[pub.id]
                const pubTitleHasArabic = /[\u0600-\u06FF]/.test(pub.title || pub.name || '')
                const pubNameEn = pub.titleEn || (!pubTitleHasArabic && pub.title ? pub.title : '') || (pub.name && !/[\u0600-\u06FF]/.test(pub.name) ? pub.name : '') || known?.en || translateArabicStringToEnglish(pub.title || pub.name) || 'New Opportunity'
                const pubNameAr = pub.titleAr || (pubTitleHasArabic && pub.title ? pub.title : '') || (pub.nameAr && /[\u0600-\u06FF]/.test(pub.nameAr) ? pub.nameAr : '') || known?.ar || (pub.name && /[\u0600-\u06FF]/.test(pub.name) ? pub.name : '') || 'فرصة جديدة'
                const catEn = formatMetaCategory(pub.category, false)
                const catAr = formatMetaCategory(pub.category, true)

                list.unshift({
                    id: pub.id,
                    titleEn: pubNameEn,
                    titleAr: pubNameAr,
                    name: pubNameEn,
                    nameAr: pubNameAr,
                    meta: pub.meta || buildMeta(catEn, pub.locationEn),
                    metaAr: pub.metaAr || buildMeta(catAr, pub.locationAr),
                    status: pub.status || 'pending',
                    startDate: pub.startDate,
                    endDate: pub.endDate,
                    registrationStartDate: pub.registrationStartDate,
                    registrationEndDate: pub.registrationEndDate,
                    capacity: pub.capacity,
                    deadline: pub.endDate || 'TBD',
                    applicants: pub.applicantsCount || 0,
                    primaryAction: 'edit'
                })
            }
        })
    } catch (e) {
        console.error('Failed to load stored opportunities:', e)
    }
    // الحالة والموعد النهائي يُشتقان من التواريخ الحالية للفرصة (بعد أي تعديل)
    return list.filter(opp => !deletedIds.includes(opp.id)).map(opp => {
        const status = resolveOpportunityStatus(opp)
        const registrationStatus = resolveRegistrationStatus({ ...opp, status })
        const registrationClosedReason = resolveRegistrationClosedReason({ ...opp, status })
        return {
            ...opp,
            status,
            registrationStatus,
            registrationClosedReason,
            deadline: status === 'ended' ? 'Closed' : (opp.endDate ? formatIsoDate(opp.endDate) : opp.deadline),
        }
    })
}

// حذف فرصة معلّقة لم تُعتمد بعد (ما لها متقدمون فعلياً). الفرصة المعدَّلة ممكن تكون محفوظة
// بالمفتاحين معاً (OPP_STORAGE_KEY دايماً + PUBLISHED_KEY إذا كانت منشورة أصلاً)، فلازم نحذفها من الاثنين،
// وتُسجَّل بقائمة المحذوفة حتى لو كانت أصلاً من بذور INITIAL_OPPORTUNITIES الثابتة.
export function deleteOpportunity(id) {
    if (!id) return
    try {
        const stored = readJSON(OPP_STORAGE_KEY, [])
        writeJSON(OPP_STORAGE_KEY, stored.filter(o => o.id !== id))

        const published = readJSON(PUBLISHED_KEY, [])
        writeJSON(PUBLISHED_KEY, published.filter(o => o.id !== id))

        const deleted = readJSON(DELETED_KEY, [])
        if (!deleted.includes(id)) {
            deleted.push(id)
            writeJSON(DELETED_KEY, deleted)
        }
    } catch (e) {
        console.error('Failed to delete opportunity:', e)
    }
}

// يستخدمها الأدمن عند قبول/رفض فرصة: تحدّث سجلها أينما كان مخزّناً (المعدّلة أو المنشورة حديثاً)
export function updateOpportunityStatus(id, patch) {
    if (!id) return
    try {
        const stored = readJSON(OPP_STORAGE_KEY, [])
        const storedIdx = stored.findIndex(o => o.id === id)
        if (storedIdx >= 0) {
            stored[storedIdx] = { ...stored[storedIdx], ...patch, updatedAt: new Date().toISOString() }
            writeJSON(OPP_STORAGE_KEY, stored)
            return
        }

        const published = readJSON(PUBLISHED_KEY, [])
        const pubIdx = published.findIndex(o => o.id === id)
        if (pubIdx >= 0) {
            published[pubIdx] = { ...published[pubIdx], ...patch, updatedAt: new Date().toISOString() }
            writeJSON(PUBLISHED_KEY, published)
            return
        }

        // الفرصة من بيانات البذور الثابتة (INITIAL_OPPORTUNITIES) ولسا ما انكتب إلها أي تعديل بـlocalStorage:
        // لازم نحمل بياناتها الحالية (العنوان والمكان...) قبل ما نضيف الـoverride، وإلا
        // sanitizeOrEnrichOpportunity بتعتبر العنوان فاضي وتستبدله بعنوان وهمي عند القراءة لاحقاً
        const current = loadAllOpportunities().find(o => o.id === id) || {}
        stored.push({ ...current, ...patch, id, updatedAt: new Date().toISOString() })
        writeJSON(OPP_STORAGE_KEY, stored)
    } catch (e) {
        console.error('Failed to update opportunity status:', e)
    }
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function formatIsoDate(iso) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso).trim())
    if (!match) return iso
    const [, y, m, d] = match
    return `${MONTHS_SHORT[Number(m) - 1]} ${Number(d)}, ${y}`
}
