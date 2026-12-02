// How each notification "kind" the API sends to an organization looks and
// where it leads. Used by the topbar bell (OrgNotifMenu) and /org/notifications.
//
// Categories (filters on /org/notifications): review = needs the organization's
// decision, changes = approved teams changed, cancellations = seats freed up.
//
// Kinds sent to organizations (see the backend):
//   team_submitted          a leader sent a team for review
//   team_member_joined      someone joined a team the organization approved
//   team_member_left        a member left an approved team
//   team_cancelled          a team was cancelled (under the minimum size)
//   registration_cancelled  an individual participant cancelled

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
}

const DEFAULT = { icon: 'notifications', tone: 'primary', category: 'other', badge: null }

export const ORG_NOTIF_TONES = {
    primary: { color: 'var(--accent, #FF4D2E)', bg: 'rgba(255, 77, 46, 0.10)' },
    warning: { color: '#d97706', bg: 'rgba(217, 119, 6, 0.12)' },
    error: { color: '#dc2626', bg: 'rgba(220, 38, 38, 0.10)' },
}

/** The kinds of one category, for the API's ?kind= filter. */
export const orgKindsOf = (category) => Object.keys(KINDS).filter((k) => KINDS[k].category === category)

/** The look of one notification + the page it opens (the applicants of its event). */
export function orgNotifLook(n) {
    const look = KINDS[n?.kind] || DEFAULT
    const data = n?.data && !Array.isArray(n.data) ? n.data : {}
    const to = data.event_slug ? `/org/applicants?event=${encodeURIComponent(data.event_slug)}` : '/org/applicants'
    return { ...look, to, toneStyle: ORG_NOTIF_TONES[look.tone] || ORG_NOTIF_TONES.primary }
}
