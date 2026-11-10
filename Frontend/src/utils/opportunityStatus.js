// بعد اعتماد الفرصة تُحدد حالتها من تواريخها: قادم قبل البدء، مباشر أثناءها، منتهي بعد الانتهاء.
// الحالات غير المعتمدة (معلق / مرفوض / مسودة) تبقى كما هي.
const APPROVED_STATUSES = new Set(['live', 'Active', 'upcoming', 'ended'])

function todayIso() {
    const d = new Date()
    const pad = n => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function resolveOpportunityStatus(opp, today = todayIso()) {
    const status = opp?.status
    if (!APPROVED_STATUSES.has(status)) return status
    if (!opp.startDate || !opp.endDate) return status === 'Active' ? 'live' : status
    if (today < opp.startDate) return 'upcoming'
    if (today > opp.endDate) return 'ended'
    return 'live'
}

// التسجيل مفتوح فقط أثناء "قادم" (upcoming)، ويُقفل قبل بداية الفعالية
// إما بوصول تاريخ إغلاق التسجيل أو باكتمال الكابستي، أيهما أسبق.
// كما يبقى مقفلاً لو حُدد "موعد بدء التسجيل" ولسا ما وصل — فالفعالية
// تظهر وتُعلن (Upcoming) فور موافقة الأدمن، لكن التسجيل نفسه ينتظر هذا التاريخ.
export function resolveRegistrationStatus(opp, today = todayIso()) {
    const eventStatus = resolveOpportunityStatus(opp, today)
    if (eventStatus !== 'upcoming') return 'closed'

    const registrationStartDate = opp?.registrationStartDate
    if (registrationStartDate && today < registrationStartDate) return 'closed'

    const capacity = Number(opp?.capacity) || 0
    const applicantsCount = Number(opp?.applicantsCount ?? opp?.applicants) || 0
    if (capacity > 0 && applicantsCount >= capacity) return 'closed'

    const registrationEndDate = opp?.registrationEndDate || opp?.startDate
    if (registrationEndDate && today >= registrationEndDate) return 'closed'

    return 'open'
}

// لماذا التسجيل مقفل تحديداً — تفيد الواجهة لعرض الرسالة الصحيحة
// ("يبدأ بتاريخ كذا" مقابل "اكتملت المقاعد" أو انتهاء الموعد أو بدء الفعالية) بدون المساس
// بالعقد البولياني (open/closed) يلي بقية الكود يعتمد عليه.
export function resolveRegistrationClosedReason(opp, today = todayIso()) {
    if (resolveRegistrationStatus(opp, today) !== 'closed') return null

    const registrationStartDate = opp?.registrationStartDate
    if (registrationStartDate && today < registrationStartDate) return 'not_open_yet'

    const capacity = Number(opp?.capacity) || 0
    const applicantsCount = Number(opp?.applicantsCount ?? opp?.applicants) || 0
    if (capacity > 0 && applicantsCount >= capacity) return 'full'

    const eventStatus = resolveOpportunityStatus(opp, today)
    if (eventStatus === 'ended') return 'event_ended'
    if (eventStatus === 'live') return 'event_started'

    return 'deadline_passed'
}
