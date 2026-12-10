import AppFooter from '../../components/app/AppFooter'
import AppPageHead from '../../components/app/AppPageHead'
import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../../hooks/useLanguage'

const PAGE_SIZE = 3

// Official Announcements & Updates Feed
const INITIAL_POSTS = [
    {
        id: 1,
        org: { en: 'TechGenius Labs', ar: 'مختبرات تيك جينيوس للابتكار' },
        orgType: { en: 'Tech Incubator', ar: 'حاضنة تقنية' },
        verified: true,
        type: 'opportunity', // 'announcement' | 'reminder' | 'results' | 'opportunity'
        time: { en: '2 hours ago', ar: 'منذ ساعتين' },
        badge: { en: 'New Competition', ar: 'مسابقة جديدة', color: 'bg-primary/10 text-primary border-primary/20' },
        title: {
            en: 'Registration for Global AI Innovation Challenge 2026 is officially open!',
            ar: 'بدء التسجيل رسمياً في تحدي الابتكار العالمي للذكاء الاصطناعي 2026!'
        },
        text: {
            en: 'We are thrilled to launch the largest student AI innovation challenge in the region. Teams of 2 to 4 members are invited to compete for over $10,000 in prizes with hands-on mentorship from industry experts.',
            ar: 'يسرنا إطلاق أضخم تحدي طلابي للابتكار في الذكاء الاصطناعي بالمنطقة. ندعو الفرق من 2 إلى 4 أعضاء للمنافسة على جوائز تتجاوز 10,000 دولار مع جلسات توجيه وإرشاد من كبار الخبراء.'
        },
        details: {
            en: 'The challenge includes three main tracks: Generative AI for Education, Healthcare Solutions, and Smart Sustainable Cities. Remote participation is supported for all university students.',
            ar: 'يتضمن التحدي ثلاثة مسارات رئيسية: الذكاء الاصطناعي التوليدي للتعليم، الحلول الصحية، والمدن الذكية المستدامة. المشاركة متاحة عن بُعد لجميع طلبة الجامعات.'
        },
        attachedEvent: {
            title: { en: 'Global AI Innovation Challenge 2026', ar: 'تحدي الابتكار العالمي بالذكاء الاصطناعي 2026' },
            date: { en: 'Deadline: Dec 15, 2026', ar: 'آخر موعد: 15 ديسمبر 2026' },
            prize: { en: '$10,000 Prizes', ar: 'جوائز بقيمة 10,000 دولار' },
            slug: 'demo-ai-hackathon-2026'
        },
        image: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=1200&q=80'
    },
    {
        id: 2,
        org: { en: 'DevCommunity Hub', ar: 'ملتقى المطورين التقني' },
        orgType: { en: 'Community Partner', ar: 'مجتمع تقني شريك' },
        verified: true,
        type: 'reminder',
        time: { en: '5 hours ago', ar: 'منذ 5 ساعات' },
        badge: { en: 'Deadline Reminder', ar: 'تذكير بالموعد النهائي', color: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20' },
        title: {
            en: 'Only 48 hours left to apply for Startup Sprint 2026 in Amman',
            ar: 'باقي 48 ساعة فقط على إغلاق باب التقديم في معسكر الشركات الناشئة 2026 في عمّان'
        },
        text: {
            en: 'Final call for aspiring student founders and developers! Seats are 85% booked. Submit your application before Friday midnight to secure your team spot and event kit.',
            ar: 'التنبيه الأخير للطلاب ورواد الأعمال الشباب! تم حجز أكثر من 85% من المقاعد المتاحة. قدم طلبك وفريقك قبل منتصف ليل الجمعة لحجز مقعدك واستلام حقيبة الفعالية.'
        },
        details: null,
        attachedEvent: {
            title: { en: 'Startup Sprint 2026 (In-Person)', ar: 'معسكر الشركات الناشئة 2026 (حضوري)' },
            date: { en: 'Closing Friday Midnight', ar: 'يُغلق منتصف ليل الجمعة' },
            prize: { en: 'Free Entry & Incubation', ar: 'دخول مجاني واحتضان' },
            slug: 'demo-react-workshop'
        },
        image: 'https://images.unsplash.com/photo-1531482615713-2afd69097998?auto=format&fit=crop&w=1200&q=80'
    },
    {
        id: 3,
        org: { en: 'University of Technology', ar: 'جامعة التكنولوجيا والعلوم' },
        orgType: { en: 'Accredited University', ar: 'جامعة معتمدة' },
        verified: true,
        type: 'results',
        time: { en: 'Yesterday', ar: 'يوم أمس' },
        badge: { en: 'Results & Highlights', ar: 'إعلان نتائج وتكريم', color: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' },
        title: {
            en: 'Honoring the winners of the Quantum Computing Bootcamp & Certificate release',
            ar: 'تكريم الفرق الفائزة في معسكر الحوسبة الكمية وإصدار الشهادات'
        },
        text: {
            en: 'Congratulations to all 120 students who successfully completed the Quantum Computing Bootcamp! All verified digital certificates have been released and can now be downloaded from your My Applications page.',
            ar: 'نبارك لجميع الـ 120 طالباً وطالبة الذين أتموا بنجاح معسكر الحوسبة الكمية! تم إصدار جميع الشهادات الرقمية المعتمدة وأصبحت متاحة للتحميل الآن من صفحة فعالياتي.'
        },
        details: {
            en: 'Special recognition goes to Team "Qubit Alpha" for their outstanding final project on quantum encryption algorithms.',
            ar: 'تحية خاصة لفريق "كيوبت ألفا" لتميز مشروعهم الختامي حول خوارزميات التشفير الكمي المتقدمة.'
        },
        attachedEvent: null,
        image: 'https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=1200&q=80'
    },
    {
        id: 4,
        org: { en: 'CyberShield Academy', ar: 'أكاديمية الدرع السيبراني' },
        orgType: { en: 'Training Academy', ar: 'أكاديمية تدريب معتمدة' },
        verified: true,
        type: 'opportunity',
        time: { en: '2 days ago', ar: 'منذ يومين' },
        badge: { en: 'National CTF', ar: 'تحدي سيبراني وطني', color: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20' },
        title: {
            en: 'Registration open for National Cybersecurity CTF 2026 Championship',
            ar: 'بدء استقبال الفرق المشاركة في بطولة الأمن السيبراني الوطنية (CTF 2026)'
        },
        text: {
            en: 'Test your ethical hacking and defensive skills against realistic scenarios! Open for university student teams of 1 to 3 members with cash awards and fast-track interviews.',
            ar: 'اختبر مهارات فريقك في الاختراق الأخلاقي والدفاع السيبراني والتحقيق الجنائي الرقمي! المسابقة متاحة للفرق الطلابية من 1 إلى 3 أعضاء مع جوائز نقدية وفرص تدريب معتمدة.'
        },
        details: {
            en: 'Challenges cover Web Security, Cryptography, Reverse Engineering, Binary Exploitation, and Forensics.',
            ar: 'تغطي المسابقة مجالات أمن الويب، التشفير، الهندسة العكسية، واكتشاف الثغرات في الأنظمة.'
        },
        attachedEvent: {
            title: { en: 'National Cybersecurity CTF 2026', ar: 'بطولة الأمن السيبراني الوطنية 2026' },
            date: { en: 'Deadline: Jan 10, 2027', ar: 'آخر موعد: 10 يناير 2027' },
            prize: { en: '$7,000 Cash + Certificates', ar: '7,000 دولار جوائز + شهادات معتمدة' },
            slug: 'demo-cybersecurity-ctf-pending-review'
        },
        image: 'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=1200&q=80'
    },
    {
        id: 5,
        org: { en: 'FinTech Innovation Hub', ar: 'مركز الابتكار في التقنية المالية' },
        orgType: { en: 'Financial Hub', ar: 'مركز مالي معتمد' },
        verified: true,
        type: 'opportunity',
        time: { en: '3 days ago', ar: 'منذ 3 أيام' },
        badge: { en: 'Major Hackathon', ar: 'هاكاثون تقني كبير', color: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' },
        title: {
            en: 'National FinTech & Smart Payments Hackathon 2026 announced',
            ar: 'الإعلان عن انطلاق هاكاثون الفنتك والحلول المالية الذكية 2026'
        },
        text: {
            en: 'Calling all developers, data scientists, and creative thinkers! Develop the next generation of digital wallets, micro-investing platforms, and fraud detection solutions with direct bank API access.',
            ar: 'دعوة لجميع المطورين والمبتكرين ومهندسي البيانات! صمم الجيل القادم من المحافظ الرقمية ومنصات الاستثمار الذكي وحلول مكافحة الاحتيال مع وصول حصري لواجهات برمجة البنوك.'
        },
        details: {
            en: 'Top 3 winning teams receive immediate business incubation, direct access to angel investors, and full cloud credits.',
            ar: 'الفرق الفائزة بالمراكز الثلاثة الأولى ستحصل على احتضان فوري للمشروع وفرص تمويل استثماري مع أرصدة سحابية مجانية.'
        },
        attachedEvent: {
            title: { en: 'National FinTech Hackathon 2026', ar: 'هاكاثون التقنية المالية الوطنية 2026' },
            date: { en: 'Deadline: Dec 30, 2026', ar: 'آخر موعد: 30 ديسمبر 2026' },
            prize: { en: '$15,000 Cash Pool + Incubation', ar: '15,000 دولار جوائز نقدية + احتضان' },
            slug: 'demo-solo-coding-contest'
        },
        image: 'https://images.unsplash.com/photo-1559526324-4b87b5e36e44?auto=format&fit=crop&w=1200&q=80'
    },
    {
        id: 6,
        org: { en: 'Robotics Engineering Lab', ar: 'مختبر هندسة الروبوتات والأنظمة الذكية' },
        orgType: { en: 'Research & Robotics Center', ar: 'مركز أبحاث وروبوتات' },
        verified: true,
        type: 'opportunity',
        time: { en: '4 days ago', ar: 'منذ 4 أيام' },
        badge: { en: 'Hardware Challenge', ar: 'تحدي الأجهزة والروبوتات', color: 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20' },
        title: {
            en: 'Autonomous Robotics & Smart IoT Championship 2026 open for registration',
            ar: 'فتح باب التسجيل في بطولة الروبوتات الذكية وإنترنت الأشياء 2026'
        },
        text: {
            en: 'Compete in autonomous navigation, computer vision, and industrial IoT solutions. Teams will receive starter hardware kits and lab access to build their physical prototypes.',
            ar: 'نافس في مسارات الملاحة الذكية للروبوتات، الرؤية الحاسوبية، وأنظمة التحكم الذاتي. يتم تسليم الفرق المقبولة حقائب قطع إلكترونية متطورة مع وصول لمختبرات التصنيع.'
        },
        details: {
            en: 'Supported categories: Warehouse Automation, Drone Search & Rescue, and Smart Agriculture Sensors.',
            ar: 'المسارات المدعومة تشمل: أتمتة المستودعات، طائرات الدرون للإنقاذ، ومستشعرات الزراعة الذكية.'
        },
        attachedEvent: {
            title: { en: 'Smart Robotics & IoT Championship 2026', ar: 'بطولة الروبوتات الذكية وإنترنت الأشياء 2026' },
            date: { en: 'Deadline: Jan 18, 2027', ar: 'آخر موعد: 18 يناير 2027' },
            prize: { en: 'Hardware Kits + $12,000 Prizes', ar: 'حقائب عتاد تقني + 12,000 دولار' },
            slug: 'demo-robotics-iot-championship-2026'
        },
        image: 'https://images.unsplash.com/photo-1485827404703-89b55fcc595e?auto=format&fit=crop&w=1200&q=80'
    },
    {
        id: 7,
        org: { en: 'Creative Digital Studio', ar: 'استوديو التصميم الرقمي الإبداعي' },
        orgType: { en: 'Design Agency', ar: 'استوديو تصميم وابتكار' },
        verified: true,
        type: 'reminder',
        time: { en: '5 days ago', ar: 'منذ 5 أيام' },
        badge: { en: 'Limited Seats', ar: 'مقاعد محدودة', color: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20' },
        title: {
            en: 'UI/UX Mobile App Design Sprint 2026 - Last seats available',
            ar: 'معسكر تصميم تطبيقات الهاتف وتجربة المستخدم 2026 - المقاعد المتبقية محدودة'
        },
        text: {
            en: 'A 5-day intense design sprint guided by industry lead designers. Learn Figma advanced systems, user testing, and interactive prototyping to build an award-winning portfolio case study.',
            ar: 'معسكر تدريبي مكثف لمدة 5 أيام بإشراف نخبة من كبار مصممي المنتجات. تعلم نظم التصميم المتقدمة واختبار قابلية الاستخدام لبناء معرض أعمال استثنائي.'
        },
        details: null,
        attachedEvent: {
            title: { en: 'UI/UX Mobile Design Sprint 2026', ar: 'معسكر تصميم تطبيقات الهاتف والواجهات 2026' },
            date: { en: 'Starts Next Week', ar: 'ينطلق الأسبوع القادم' },
            prize: { en: 'Certified Portfolios & Job Offers', ar: 'بناء معرض أعمال وعروض تدريب وظيفي' },
            slug: 'demo-uiux-design-sprint-2026'
        },
        image: 'https://images.unsplash.com/photo-1507238691740-187a5b1d37b8?auto=format&fit=crop&w=1200&q=80'
    }
]

export default function Posts() {
    const { language } = useLanguage()
    const ar = language === 'ar'

    const [posts] = useState(INITIAL_POSTS)
    const [searchQuery, setSearchQuery] = useState('')
    const [selectedType, setSelectedType] = useState('all')
    const [savedPostIds, setSavedPostIds] = useState(new Set())
    const [expandedIds, setExpandedIds] = useState(new Set())
    const [copyToast, setCopyToast] = useState(false)
    const [page, setPage] = useState(1)

    const CATEGORIES = [
        { id: 'all', label: { en: 'All Updates', ar: 'جميع الإعلانات' } },
        { id: 'opportunity', label: { en: 'Competitions & Events', ar: 'المسابقات والفعاليات' } },
        { id: 'reminder', label: { en: 'Deadlines & Alerts', ar: 'المواعيد والتنبيهات' } },
        { id: 'results', label: { en: 'Results & Awards', ar: 'النتائج والتكريم' } },
        { id: 'announcement', label: { en: 'General News', ar: 'أخبار عامة' } },
    ]

    const filteredPosts = useMemo(() => {
        return posts.filter(post => {
            const matchesType = selectedType === 'all' || post.type === selectedType
            const q = searchQuery.toLowerCase().trim()
            if (!q) return matchesType

            const title = (ar ? post.title.ar : post.title.en).toLowerCase()
            const text = (ar ? post.text.ar : post.text.en).toLowerCase()
            const orgName = (typeof post.org === 'object' ? (ar ? post.org.ar : post.org.en) : post.org).toLowerCase()
            return matchesType && (title.includes(q) || text.includes(q) || orgName.includes(q))
        })
    }, [posts, selectedType, searchQuery, ar])

    // Numbered pages: a new search or category goes back to page 1.
    const totalPages = Math.max(1, Math.ceil(filteredPosts.length / PAGE_SIZE))
    const safePage = Math.min(page, totalPages)
    const pagePosts = filteredPosts.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
    const goToPage = (n) => {
        setPage(n)
        window.scrollTo({ top: 0, behavior: 'smooth' })
    }

    const toggleExpand = (id) => {
        setExpandedIds(prev => {
            const next = new Set(prev)
            if (next.has(id)) next.delete(id)
            else next.add(id)
            return next
        })
    }

    const toggleSave = (id) => {
        setSavedPostIds(prev => {
            const next = new Set(prev)
            if (next.has(id)) next.delete(id)
            else next.add(id)
            return next
        })
    }

    const handleShare = (post) => {
        const orgName = typeof post.org === 'object' ? (ar ? post.org.ar : post.org.en) : post.org
        const text = `${ar ? post.title.ar : post.title.en} - ${orgName} | Eventify`
        if (navigator.clipboard) {
            navigator.clipboard.writeText(`${text}\n${window.location.href}`)
            setCopyToast(true)
            setTimeout(() => setCopyToast(false), 2500)
        }
    }

    return (
        <>
            <AppPageHead title={ar ? 'أخبار وإعلانات المنظمين | EVENTIFY' : 'Organizers Announcements | EVENTIFY'} />

            {/* Toast feedback */}
            {copyToast && (
                <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[9999] flex items-center gap-2 px-5 py-3 rounded-full bg-slate-900 text-white shadow-xl text-sm font-medium animate-fadeIn">
                    <span className="material-symbols-outlined text-emerald-400 text-base">check_circle</span>
                    <span>{ar ? 'تم نسخ رابط الإعلان بنجاح!' : 'Announcement link copied!'}</span>
                </div>
            )}

            <main
                className="pt-24 pb-16 px-container-margin-mobile md:px-container-margin-desktop max-w-[1000px] mx-auto flex flex-col gap-6"
                dir={ar ? 'rtl' : 'ltr'}
            >
                {/* Official Page Header */}
                <div className="bg-surface-container-lowest rounded-3xl p-6 sm:p-8 border border-outline-variant/40 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-6">
                    <div className="space-y-1.5">
                        <div className="flex items-center gap-2 text-primary font-bold text-xs uppercase tracking-wider">
                            <span className="material-symbols-outlined text-base">campaign</span>
                            <span>{ar ? 'المركز الإخباري الموثّق' : 'Official Newsroom'}</span>
                        </div>
                        <h1 className="text-2xl sm:text-3xl font-black text-on-surface tracking-tight">
                            {ar ? 'أخبار وإعلانات المنظمين' : 'Organizers Announcements'}
                        </h1>
                        <p className="text-on-surface-variant text-sm max-w-xl leading-relaxed">
                            {ar
                                ? 'تابع التحديثات الرسمية، مواعيد التقديم، وتفاصيل المسابقات المنشورة من الجامعات والشركات المعتمدة في Eventify.'
                                : 'Stay informed with verified announcements, deadlines, and competition updates published by accredited organizations.'}
                        </p>
                    </div>

                    {/* Search Input */}
                    <div className="flex items-center gap-2 px-4 py-2.5 rounded-2xl border border-outline-variant/60 bg-surface-container-low focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/10 transition-all w-full md:w-72 shrink-0">
                        <span className="material-symbols-outlined text-on-surface-variant text-lg">search</span>
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => { setSearchQuery(e.target.value); setPage(1) }}
                            placeholder={ar ? 'ابحث في الإعلانات أو الجهات…' : 'Search news or organizations…'}
                            className="bg-transparent border-0 outline-none text-sm w-full text-on-surface placeholder:text-on-surface-variant/60"
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                onClick={() => { setSearchQuery(''); setPage(1) }}
                                className="text-on-surface-variant hover:text-on-surface"
                            >
                                <span className="material-symbols-outlined text-base">close</span>
                            </button>
                        )}
                    </div>
                </div>

                {/* Filter Categories Pills */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                    {CATEGORIES.map(cat => {
                        const active = selectedType === cat.id
                        return (
                            <button
                                key={cat.id}
                                type="button"
                                onClick={() => { setSelectedType(cat.id); setPage(1) }}
                                className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all duration-150 border ${
                                    active
                                        ? 'bg-primary text-white border-primary shadow-sm shadow-primary/25 scale-[1.02]'
                                        : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant/40 hover:border-outline-variant hover:bg-surface-container-low'
                                }`}
                            >
                                {ar ? cat.label.ar : cat.label.en}
                            </button>
                        )
                    })}
                </div>

                {/* Announcements Feed */}
                <div className="space-y-5">
                    {filteredPosts.length === 0 ? (
                        <div className="text-center py-16 bg-surface-container-lowest rounded-3xl border border-dashed border-outline-variant/60 p-8 space-y-3">
                            <span className="material-symbols-outlined text-4xl text-outline">search_off</span>
                            <h3 className="font-bold text-on-surface text-base">
                                {ar ? 'لا توجد إعلانات مطابقة' : 'No announcements found'}
                            </h3>
                            <p className="text-xs text-on-surface-variant max-w-sm mx-auto">
                                {ar ? 'جرب البحث بكلمات أخرى أو اختر تصنيفاً مختلفاً من شريط الفلاتر أعلاه.' : 'Try adjusting your search query or select another category.'}
                            </p>
                        </div>
                    ) : (
                        pagePosts.map((post) => {
                            const isSaved = savedPostIds.has(post.id)
                            const isExpanded = expandedIds.has(post.id)

                            return (
                                <article
                                    key={post.id}
                                    className="bg-surface-container-lowest rounded-3xl border border-outline-variant/40 p-6 sm:p-7 shadow-sm hover:border-outline-variant hover:shadow-md transition-all duration-200 space-y-4"
                                >
                                    {/* Header: Organization Identity + Badge + Timestamp */}
                                    <div className="flex items-start justify-between gap-4">
                                        <div className="flex items-center gap-3.5">
                                            {/* Organization Avatar */}
                                            {(() => {
                                                const orgName = typeof post.org === 'object' ? (ar ? post.org.ar : post.org.en) : post.org
                                                return (
                                                    <>
                                                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary/15 to-primary/5 border border-primary/20 flex items-center justify-center font-bold text-primary text-base shrink-0 shadow-inner">
                                                            {orgName.substring(0, 2).toUpperCase()}
                                                        </div>

                                                        <div>
                                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                                <span className="font-bold text-on-surface text-base hover:text-primary transition-colors cursor-default">
                                                                    {orgName}
                                                                </span>
                                                                {post.verified && (
                                                                    <span
                                                                        className="material-symbols-outlined text-primary text-[17px] shrink-0"
                                                                        title={ar ? 'منظمة موثّقة رسمياً' : 'Verified Organization'}
                                                                        style={{ fontVariationSettings: '"FILL" 1' }}
                                                                    >
                                                                        verified
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div className="flex items-center gap-2 text-xs text-on-surface-variant/80 mt-0.5">
                                                                <span>{ar ? post.orgType.ar : post.orgType.en}</span>
                                                                <span>•</span>
                                                                <span>{ar ? post.time.ar : post.time.en}</span>
                                                            </div>
                                                        </div>
                                                    </>
                                                )
                                            })()}
                                        </div>

                                        {/* Announcement Category Badge */}
                                        <span className={`px-3 py-1 rounded-full text-[11px] font-bold border shrink-0 ${post.badge.color}`}>
                                            {ar ? post.badge.ar : post.badge.en}
                                        </span>
                                    </div>

                                    {/* Announcement Title & Content */}
                                    <div className="space-y-2">
                                        <h2 className="text-base sm:text-lg font-bold text-on-surface leading-snug">
                                            {ar ? post.title.ar : post.title.en}
                                        </h2>
                                        <p className="text-sm text-on-surface-variant leading-relaxed font-normal">
                                            {ar ? post.text.ar : post.text.en}
                                        </p>
                                        {post.details && isExpanded && (
                                            <p className="text-sm text-on-surface-variant/90 leading-relaxed pt-2 border-t border-outline-variant/30 animate-fadeIn">
                                                {ar ? post.details.ar : post.details.en}
                                            </p>
                                        )}
                                    </div>

                                    {/* Attached Poster / Image */}
                                    {post.image && (
                                        <div className="overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-low max-h-[380px] sm:max-h-[440px] shadow-sm">
                                            <img
                                                src={post.image}
                                                alt={ar ? post.title.ar : post.title.en}
                                                className="w-full h-full max-h-[380px] sm:max-h-[440px] object-cover hover:scale-[1.01] transition-transform duration-300"
                                                loading="lazy"
                                            />
                                        </div>
                                    )}

                                    {/* Attached Event Card (if connected to an opportunity) */}
                                    {post.attachedEvent && (
                                        <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/40 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                            <div className="space-y-1">
                                                <div className="flex items-center gap-1.5 text-xs font-bold text-primary">
                                                    <span className="material-symbols-outlined text-sm">link</span>
                                                    <span>{ar ? 'الفرصة المرتبطة بهذا الإعلان:' : 'Linked Opportunity:'}</span>
                                                </div>
                                                <h4 className="font-bold text-sm text-on-surface">
                                                    {ar ? post.attachedEvent.title.ar : post.attachedEvent.title.en}
                                                </h4>
                                                <div className="flex items-center gap-3 text-xs text-on-surface-variant">
                                                    <span>📅 {ar ? post.attachedEvent.date.ar : post.attachedEvent.date.en}</span>
                                                    <span>🎁 {ar ? post.attachedEvent.prize.ar : post.attachedEvent.prize.en}</span>
                                                </div>
                                            </div>

                                            <Link
                                                to={`/app/opportunity?event=${post.attachedEvent.slug}`}
                                                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary/90 active:scale-95 transition-all shrink-0 shadow-sm"
                                            >
                                                <span>{ar ? 'الانتقال للتسجيل' : 'View & Register'}</span>
                                                <span className="material-symbols-outlined text-sm">
                                                    {ar ? 'arrow_left' : 'arrow_right'}
                                                </span>
                                            </Link>
                                        </div>
                                    )}

                                    {/* Action Bar Footer */}
                                    <div className="flex items-center justify-between pt-3 border-t border-outline-variant/30 text-xs text-on-surface-variant">
                                        <div>
                                            {post.details && (
                                                <button
                                                    type="button"
                                                    onClick={() => toggleExpand(post.id)}
                                                    className="font-bold text-primary hover:underline inline-flex items-center gap-1"
                                                >
                                                    <span>{isExpanded ? (ar ? 'عرض أقل' : 'Show less') : (ar ? 'قراءة تفاصيل إضافية' : 'Read details')}</span>
                                                    <span className="material-symbols-outlined text-sm">
                                                        {isExpanded ? 'expand_less' : 'expand_more'}
                                                    </span>
                                                </button>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-2">
                                            {/* Share Button */}
                                            <button
                                                type="button"
                                                onClick={() => handleShare(post)}
                                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg hover:bg-surface-container-high transition-colors text-on-surface-variant font-medium"
                                                title={ar ? 'مشاركة الإعلان' : 'Share announcement'}
                                            >
                                                <span className="material-symbols-outlined text-base">share</span>
                                                <span>{ar ? 'مشاركة' : 'Share'}</span>
                                            </button>

                                            {/* Bookmark / Save Button */}
                                            <button
                                                type="button"
                                                onClick={() => toggleSave(post.id)}
                                                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors font-medium ${
                                                    isSaved
                                                        ? 'text-primary bg-primary/10'
                                                        : 'hover:bg-surface-container-high text-on-surface-variant'
                                                }`}
                                                title={ar ? 'حفظ في المفضلة' : 'Save for later'}
                                            >
                                                <span
                                                    className="material-symbols-outlined text-base"
                                                    style={{ fontVariationSettings: isSaved ? '"FILL" 1' : '"FILL" 0' }}
                                                >
                                                    bookmark
                                                </span>
                                                <span>{isSaved ? (ar ? 'تم الحفظ' : 'Saved') : (ar ? 'حفظ' : 'Save')}</span>
                                            </button>
                                        </div>
                                    </div>
                                </article>
                            )
                        })
                    )}
                </div>

                {/* Page numbers */}
                {totalPages > 1 && (
                    <nav className="flex items-center justify-center gap-1.5 pt-2" aria-label={ar ? 'صفحات الإعلانات' : 'Announcement pages'}>
                        <button
                            type="button"
                            onClick={() => goToPage(safePage - 1)}
                            disabled={safePage === 1}
                            className="w-9 h-9 rounded-full border border-outline-variant/40 text-on-surface-variant flex items-center justify-center hover:bg-surface-container-low disabled:opacity-40 disabled:pointer-events-none"
                            aria-label={ar ? 'الصفحة السابقة' : 'Previous page'}
                        >
                            <span className="material-symbols-outlined text-base rtl:rotate-180">chevron_left</span>
                        </button>
                        {Array.from({ length: totalPages }, (_, i) => i + 1).map(n => (
                            <button
                                key={n}
                                type="button"
                                onClick={() => goToPage(n)}
                                aria-current={n === safePage ? 'page' : undefined}
                                className={`w-9 h-9 rounded-full text-xs font-bold transition-colors border ${
                                    n === safePage
                                        ? 'bg-primary text-white border-primary shadow-sm shadow-primary/25'
                                        : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant/40 hover:bg-surface-container-low'
                                }`}
                            >
                                {n}
                            </button>
                        ))}
                        <button
                            type="button"
                            onClick={() => goToPage(safePage + 1)}
                            disabled={safePage === totalPages}
                            className="w-9 h-9 rounded-full border border-outline-variant/40 text-on-surface-variant flex items-center justify-center hover:bg-surface-container-low disabled:opacity-40 disabled:pointer-events-none"
                            aria-label={ar ? 'الصفحة التالية' : 'Next page'}
                        >
                            <span className="material-symbols-outlined text-base rtl:rotate-180">chevron_right</span>
                        </button>
                    </nav>
                )}
            </main>
            <AppFooter />
        </>
    )
}
