"""
Seed Knowledge Base for Eventify RAG System
Contains official rules, opportunities, requirements, and FAQs.
"""

SEED_DOCUMENTS = [
    {
        "id": "opp-ai-challenge",
        "title": "Global AI Innovation Challenge (تحدي الابتكار العالمي بالذكاء الاصطناعي)",
        "category": "competition",
        "content": (
            "تحدي الابتكار العالمي بالذكاء الاصطناعي هو هاكاثون تقني عالمي لمدة 48 ساعة "
            "يركز على بناء نماذج أولية وتطبيقات عملية باستخدام الذكاء الاصطناعي التوليدي والتعلم الآلي. "
            "الجوائز: مجموع جوائز 10,000 دولار أمريكي موزعة على المراكز الثلاثة الأولى. "
            "المهارات المطلوبة: Python, Machine Learning, Prompt Engineering, React, Data Processing. "
            "نظام المشاركة: فرق عمل من 2 إلى 4 أعضاء، مع إمكانية المشاركة عن بُعد من أي مكان في العالم. "
            "موعد التقديم: يبدأ التسجيل في 1 أكتوبر وينتهي في 24 أكتوبر 2026. "
            "شروط الأهلية: متاح للطلاب والخريجين الجدد والمهنيين المبتدئين. يشترط تسليم كود مفتوح المصدر وفيديو تعريفي 3 دقائق."
        ),
        "metadata": {"type": "competition", "remote": True, "prize": "$10,000", "skills": ["Python", "Machine Learning", "Prompt Engineering"]}
    },
    {
        "id": "opp-climate-hackathon",
        "title": "Smart Climate Hackathon (هاكاثون المناخ والمدن الذكية)",
        "category": "competition",
        "content": (
            "هاكاثون تكنولوجي لحلول الاستدامة وتغير المناخ والطاقة المتجددة وبناء المدن الذكية الخضراء. "
            "الجوائز: 25,000 دولار كدعم تمويلي وجوائز عينية واحتضان للمشاريع الفائزة. "
            "المهارات المطلوبة: Internet of Things (IoT), Python, Data Science, Green Tech, Environmental Sensors. "
            "نظام المشاركة: مشاركة فردية أو فرق عمل حتى 4 أشخاص، النظام هجين (حضوري وعن بُعد). "
            "التواريخ: 12 نوفمبر إلى 15 نوفمبر 2026 في عمان ومتاح أونلاين."
        ),
        "metadata": {"type": "competition", "remote": True, "prize": "$25,000", "skills": ["IoT", "Python", "Data Science", "Green Tech"]}
    },
    {
        "id": "opp-cyber-sentinel",
        "title": "Cyber Sentinel CTF (تحدي الأمن السيبراني الفردي)",
        "category": "competition",
        "content": (
            "مسابقة فردية مشوقة من نوع Capture The Flag (CTF) لاختبار مهارات الأمن الهجومي والهندسة العكسية وتحليل الثغرات. "
            "الجوائز: 5,000 دولار وشهادات احترافية وفرص توظيف للمراتب العشر الأولى. "
            "المهارات المطلوبة: Linux, Penetration Testing, Reverse Engineering, Cryptography, Network Security. "
            "نظام المشاركة: فردي تماماً (يمنع تشكيل الفرق نهائياً)."
        ),
        "metadata": {"type": "competition", "remote": True, "prize": "$5,000", "skills": ["Linux", "Cybersecurity", "Cryptography"]}
    },
    {
        "id": "opp-devops-masterclass",
        "title": "DevOps & Cloud Native Masterclass (ورشة ديف أوبس المتقدمة)",
        "category": "workshop",
        "content": (
            "ورشة عمل تدريبية مكثفة تستمر لثلاثة أيام تغطي أساسيات CI/CD و Docker و Kubernetes وممارسات الحوسبة السحابية. "
            "الشهادات: تمنح شهادة إتمام معتمدة لجميع المشاركين الذين يحققون نسبة حضور 80% على الأقل. "
            "المتطلبات: معرفة بأساسيات سطر الأوامر Linux وتجربة بسيطة في أي لغة برمجة."
        ),
        "metadata": {"type": "workshop", "certificate": True, "skills": ["Docker", "Kubernetes", "CI/CD", "Linux"]}
    },
    {
        "id": "rules-team-formation",
        "title": "قواعد تشكيل الفرق في مسابقات EVENTIFY",
        "category": "guidelines",
        "content": (
            "قواعد تشكيل وإدارة الفرق في منصة Eventify: "
            "1. يمكن لأي مشارك إنشاء فريق جديد ليصبح تلقائياً قائد الفريق (Leader). "
            "2. قائد الفريق يحدد اسم الفريق، ووصفه، والحد الأقصى للأعضاء (غالباً من 2 إلى 4 أعضاء). "
            "3. يمكن للأعضاء الآخرين إرسال طلب انضمام (Join Request)، ويملك القائد صلاحية القبول أو الرفض. "
            "4. بعد اكتمال الفريق، يقوم القائد بإرسال الفريق للاعتماد النهائي للجهة المنظمة. "
            "5. لا يمكن للمشارك الانضمام لأكثر من فريق في نفس الفعالية."
        ),
        "metadata": {"type": "rules", "topic": "teams"}
    },
    {
        "id": "rules-verification",
        "title": "شروط توثيق الجهات المنظمة (Organization Verification)",
        "category": "guidelines",
        "content": (
            "شروط توثيق حسابات الجهات المنظمة في Eventify: "
            "1. يجب رفع وثيقة ترخيص رسمية أو سجل تجاري ساري المفعول (PDF أو صورة عالية الجودة لا تتعدى 10 ميغابايت). "
            "2. تقوم إدارة المنصة (Admin) بمراجعة الوثائق خلال مدة أقصاها 48 ساعة عمل. "
            "3. بعد الاعتماد، تحصل الجهة على شارة 'منظم موثق' (Verified Organizer) وتتاح لها صلاحية نشر الفعاليات وإدارة التسجيلات."
        ),
        "metadata": {"type": "rules", "topic": "verification"}
    },
    {
        "id": "faq-rafeeq-ai",
        "title": "ما هو المساعد الذكي 'رفيق' (About Rafeeq AI)",
        "category": "faq",
        "content": (
            "رفيق (Rafeeq) هو المساعد الذكي التفاعلي لمنصة EVENTIFY. "
            "يقوم رفيق بالوظائف التالية: "
            "1. مطابقة مهارات الطالب وسيرته الذاتية مع متطلبات الفعاليات وحساب نسبة التوافق. "
            "2. مساعدة المشاركين في إيجاد فرق أو أعضاء مناسبين لفرقهم. "
            "3. الرد الصوتي والنصي التفاعلي باللغتين العربية والإنجليزية. "
            "4. اقتراح مسارات تعلم للمهارات الناقصة لتمكين المشارك من الفوز في الهاكاثونات."
        ),
        "metadata": {"type": "faq", "topic": "ai"}
    }
]
