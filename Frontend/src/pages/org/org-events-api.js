// The organization's own events from the API (GET /org/events), shaped like the
// "opportunity" rows the org pages already render (id, name, meta, status,
// deadline, applicants...). Events are addressed by their slug, so `id` is the slug.
import { eventService } from '../../services/organization/eventService.js'
import { formatMetaCategory } from './org-opportunities-data.js'

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// "2026-11-28T21:00:00+00:00" -> "Nov 28, 2026" (UTC day, like the edit form).
export function formatApiDate(iso) {
    if (!iso) return ''
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso))
    if (!m) return String(iso)
    return `${MONTHS_SHORT[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}`
}

// API status -> the status words the org pages use.
// published events take their live/upcoming/ended state from display_status.
export function opportunityStatus(e) {
    switch (e.status) {
        case 'draft': return 'draft'
        case 'pending_review': return 'pending'
        case 'rejected': return 'rejected'
        case 'cancelled': return 'cancelled'
        case 'completed': return 'ended'
        case 'published':
            return ['live', 'upcoming', 'ended'].includes(e.display_status) ? e.display_status : 'upcoming'
        default: return e.status
    }
}

export function eventToOpportunity(e, applicants = 0) {
    const status = opportunityStatus(e)
    const catEn = formatMetaCategory(e.type, false)
    const catAr = formatMetaCategory(e.type, true)
    return {
        id: e.slug,
        apiId: e.id,
        type: e.type,
        category: catEn,
        name: e.title,
        nameAr: e.title,
        title: e.title,
        titleEn: e.title,
        titleAr: e.title,
        meta: [catEn, e.location].filter(Boolean).join(' · '),
        metaAr: [catAr, e.location].filter(Boolean).join(' · '),
        status,
        rawStatus: e.status,
        startDate: e.start_date ? String(e.start_date).slice(0, 10) : '',
        endDate: e.end_date ? String(e.end_date).slice(0, 10) : '',
        capacity: e.capacity,
        approvedCount: e.approved_count,
        seatsLeft: e.seats_left ?? null,
        isFull: Boolean(e.is_full),
        rejectionReason: status === 'rejected' ? (e.admin_notes || '') : '',
        registrationStatus: e.is_registration_open ? 'open' : 'closed',
        registrationStartDate: e.registration_start_date ? String(e.registration_start_date).slice(0, 10) : '',
        registrationClosedReason: e.is_registration_open
            ? null
            : e.registration_status === 'not_started' ? 'not_open_yet' : (e.is_full ? 'full' : 'deadline_passed'),
        deadline: status === 'ended'
            ? 'Closed'
            : formatApiDate(e.registration_deadline || e.start_date) || 'TBD',
        applicants,
        participationType: e.participation_type ?? null,
        isTeamCompetition: e.type === 'competition' && e.participation_type !== 'solo',
        editPolicy: e.edit_policy || null,
        coverImage: e.cover_image,
    }
}

// Every page of /org/events (15 per page).
export async function fetchAllOrgEvents() {
    const all = []
    let page = 1
    let last = 1
    do {
        const res = await eventService.listEvents({ page })
        all.push(...(res.data || []))
        last = res.meta?.last_page || 1
        page += 1
    } while (page <= last)
    return all
}

// Applicant numbers per event slug, read from each /org/events row
// (`applicants.total` = pending + approved + rejected; withdrawals not counted).
export async function fetchApplicantCounts(events) {
    const counts = {}
    events.forEach((e) => { counts[e.slug] = e.applicants?.total ?? 0 })
    return counts
}

export async function loadOrgOpportunities({ withApplicants = true } = {}) {
    const events = await fetchAllOrgEvents()
    const counts = withApplicants ? await fetchApplicantCounts(events) : {}
    return events.map((e) => eventToOpportunity(e, counts[e.slug] ?? 0))
}
