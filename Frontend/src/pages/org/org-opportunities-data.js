// أدوات عرض مشتركة لفرص المنظمة (التصنيف، الموعد، شارة الحالة، مفتاح المسودة)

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

export const STATUS_BADGE = {
    live:     { cls: 'badge badge--active',    label: 'Live',             labelAr: 'مباشر' },
    pending:  { cls: 'badge badge--pending',   label: 'Pending Approval', labelAr: 'معلق' },
    upcoming: { cls: 'badge badge--upcoming',  label: 'Upcoming',         labelAr: 'قادم' },
    ended:    { cls: 'badge badge--completed', label: 'Ended',            labelAr: 'منتهي' },
    rejected: { cls: 'badge badge--rejected',  label: 'Rejected',         labelAr: 'مرفوض' },
}

export const DRAFT_KEY = 'eventify:event-draft'
