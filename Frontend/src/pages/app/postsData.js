// Announcements feed shown on /app/posts (static until the backend has a posts endpoint).
// Official Announcements & Updates Feed
export const INITIAL_POSTS = [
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
            ar: 'نبارك لجميع الـ 120 طالباً وطالبة الذين أتموا بنجاح معسكر الحوسبة الكمية! تم إصدار جميع الشهادات الرقمية المعتمدة وأصبحت متاحة للتحميل الآن من صفحة طلباتي.'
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

// Saved announcements live in this browser until the backend has a saved-posts endpoint.
const SAVED_POSTS_KEY = 'eventify-saved-posts'

export function loadSavedPostIds() {
    try {
        const ids = JSON.parse(localStorage.getItem(SAVED_POSTS_KEY) || '[]')
        return new Set(Array.isArray(ids) ? ids : [])
    } catch {
        return new Set()
    }
}

export function storeSavedPostIds(ids) {
    try { localStorage.setItem(SAVED_POSTS_KEY, JSON.stringify([...ids])) } catch { /* storage full or blocked */ }
}
