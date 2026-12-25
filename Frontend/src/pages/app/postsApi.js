// PostResource (GET /posts, /my/saved-posts) -> the card shape the posts and saved pages render.
import { formatDate, relativeTime } from './studentApi.js'

// Page filter id -> API post type, and the badge each type shows.
export const POST_TYPES = {
    opportunity: {
        api: 'new_event',
        badge: { en: 'New Opportunity', ar: 'فرصة جديدة', color: 'bg-primary/10 text-primary border-primary/20' },
    },
    reminder: {
        api: 'deadline_reminder',
        badge: { en: 'Deadline Reminder', ar: 'تذكير بالموعد النهائي', color: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20' },
    },
    results: {
        api: 'results',
        badge: { en: 'Results & Highlights', ar: 'إعلان نتائج وتكريم', color: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' },
    },
    announcement: {
        api: 'general',
        badge: { en: 'General News', ar: 'أخبار عامة', color: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20' },
    },
}

const PAGE_TYPE_BY_API = Object.fromEntries(Object.entries(POST_TYPES).map(([id, t]) => [t.api, id]))

const EVENT_TYPE_LABEL = {
    competition: { en: 'Competition', ar: 'مسابقة' },
    workshop: { en: 'Workshop', ar: 'ورشة عمل' },
    course: { en: 'Course', ar: 'دورة' },
    event: { en: 'Event', ar: 'فعالية' },
}

const both = (text) => ({ en: text || '', ar: text || '' })

export function postToView(post) {
    const type = PAGE_TYPE_BY_API[post?.type] || 'announcement'
    const org = post?.organization || {}
    const ev = post?.event
    const deadline = ev?.registration_deadline
    return {
        id: post.id,
        type,
        org: both(org.name),
        orgSlug: org.slug || null,
        orgLogo: org.logo || null,
        verified: Boolean(org.is_verified),
        orgType: ev ? (EVENT_TYPE_LABEL[ev.type] || EVENT_TYPE_LABEL.event) : null,
        time: { en: relativeTime(post.created_at, false), ar: relativeTime(post.created_at, true) },
        badge: POST_TYPES[type].badge,
        title: both(post.title),
        text: both(post.body),
        details: post.details ? both(post.details) : null,
        image: post.image || null,
        attachedEvent: ev?.slug
            ? {
                slug: ev.slug,
                title: both(ev.title),
                date: deadline
                    ? { en: `Deadline: ${formatDate(deadline, false)}`, ar: `آخر موعد: ${formatDate(deadline, true)}` }
                    : null,
                prize: ev.prize ? both(ev.prize) : null,
            }
            : null,
        isSaved: Boolean(post.is_saved),
        matchScore: typeof post?.match_score === 'number' ? post.match_score : null,
        sameField: Boolean(post?.same_field),
        matchedSkills: Array.isArray(post?.matched_skills) ? post.matched_skills : [],
        inferredFieldLabel: post?.inferred_field_label || null,
        matchReason: post?.match_reason || null,
    }
}

export function mergePostMatchMeta(viewPosts, matchedRawPosts = []) {
    if (!Array.isArray(matchedRawPosts) || matchedRawPosts.length === 0) return viewPosts
    const byId = new Map(matchedRawPosts.map((p) => [p.id, p]))
    return viewPosts.map((vp) => {
        const m = byId.get(vp.id)
        if (!m) return vp
        return {
            ...vp,
            matchScore: typeof m.match_score === 'number' ? m.match_score : vp.matchScore,
            sameField: Boolean(m.same_field),
            matchedSkills: Array.isArray(m.matched_skills) ? m.matched_skills : vp.matchedSkills,
            inferredFieldLabel: m.inferred_field_label || vp.inferredFieldLabel,
            matchReason: m.match_reason || vp.matchReason,
        }
    })
}
