// How each notification "kind" the API sends to an organization looks and
// where it leads. Used by the topbar bell (OrgNotifMenu) and /org/notifications.
//
// Categories (filters on /org/notifications): review = needs the organization's
// decision, changes = approved teams changed, cancellations = seats freed up,
// platform = the admin's decisions about the organization and its events.
//
// Kinds sent to organizations (see the backend):
//   team_submitted          a leader sent a team for review
//   team_member_joined      someone joined a team the organization approved
//   team_member_left        a member left an approved team
//   team_cancelled          a team was cancelled (under the minimum size)
//   registration_cancelled  an individual participant cancelled
//   event_approved          the admin approved an event (it is published)
//   event_rejected          the admin rejected an event (with a reason)
//   organization_approved   the admin approved the organization
//   organization_rejected   the admin rejected the organization

const KINDS = {
    team_submitted: {
        icon: 'assignment_turned_in', tone: 'primary', category: 'review',
        badge: { en: 'Team review', ar: 'مراجعة فريق' },
    },
    team_member_joined: {
        icon: 'group_add', tone: 'primary', category: 'changes',
        badge: { en: 'Team update', ar: 'تحديث فريق' },
    },
    team_member_left: {
        icon: 'person_remove', tone: 'warning', category: 'changes',
        badge: { en: 'Team update', ar: 'تحديث فريق' },
    },
    team_cancelled: {
        icon: 'group_off', tone: 'error', category: 'cancellations',
        badge: { en: 'Team cancelled', ar: 'إلغاء فريق' },
    },
    registration_cancelled: {
        icon: 'event_busy', tone: 'error', category: 'cancellations',
        badge: { en: 'Registration cancelled', ar: 'إلغاء تسجيل' },
    },
    event_approved: {
        icon: 'event_available', tone: 'primary', category: 'platform',
        badge: { en: 'Event approved', ar: 'اعتماد فعالية' },
    },
    event_rejected: {
        icon: 'event_busy', tone: 'error', category: 'platform',
        badge: { en: 'Event not approved', ar: 'رفض فعالية' },
    },
    organization_approved: {
        icon: 'verified', tone: 'primary', category: 'platform',
        badge: { en: 'Account approved', ar: 'اعتماد الحساب' },
    },
    organization_rejected: {
        icon: 'gpp_bad', tone: 'error', category: 'platform',
        badge: { en: 'Account not approved', ar: 'رفض الحساب' },
    },
}

const DEFAULT = { icon: 'notifications', tone: 'primary', category: 'other', badge: null }

export const ORG_NOTIF_TONES = {
    primary: { color: 'var(--accent, #FF4D2E)', bg: 'rgba(255, 77, 46, 0.10)' },
    warning: { color: '#d97706', bg: 'rgba(217, 119, 6, 0.12)' },
    error: { color: '#dc2626', bg: 'rgba(220, 38, 38, 0.10)' },
}

/** The kinds of one category, for the API's ?kind= filter. */
export const orgKindsOf = (category) => Object.keys(KINDS).filter((k) => KINDS[k].category === category)

// The page a notification opens: the admin's decisions open the event (a
// rejected one opens its edit form, to fix and resubmit) or the dashboard;
// everything else opens the applicants of its event.
function targetOf(kind, data) {
    const slug = data.event_slug ? encodeURIComponent(data.event_slug) : ''
    if (kind === 'event_rejected') return slug ? `/org/edit-event/${slug}` : '/org/opportunities'
    if (kind === 'event_approved') return '/org/opportunities'
    if (kind === 'organization_approved' || kind === 'organization_rejected') return '/org/dashboard'
    return slug ? `/org/applicants?event=${slug}` : '/org/applicants'
}

/** The look of one notification + the page it opens. */
export function orgNotifLook(n) {
    const look = KINDS[n?.kind] || DEFAULT
    const data = n?.data && !Array.isArray(n.data) ? n.data : {}
    const to = targetOf(n?.kind, data)
    return { ...look, to, toneStyle: ORG_NOTIF_TONES[look.tone] || ORG_NOTIF_TONES.primary }
}
