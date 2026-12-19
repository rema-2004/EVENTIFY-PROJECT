// The API sends each notification as a ready English sentence (`message`) plus
// its `kind`. In Arabic the sentence is rebuilt from the kind; the names inside
// it (event, team, person) are taken from the quoted parts of the English text.
// An unknown kind keeps the English sentence.

const CHANGE_LABELS_AR = {
    'Start date': 'تاريخ البداية',
    'End date': 'تاريخ النهاية',
    'Registration deadline': 'آخر موعد للتسجيل',
    Location: 'الموقع',
}

function quoted(message) {
    return [...String(message || '').matchAll(/"([^"]*)"/g)].map((m) => m[1])
}

function changesAr(changes) {
    if (!Array.isArray(changes) || changes.length === 0) return ''
    const lines = changes.map((c) => {
        const label = CHANGE_LABELS_AR[c.label] || c.label
        // "من … إلى …" instead of an arrow: the values are Latin text/dates,
        // and an arrow between them flips direction inside Arabic text.
        return `${label}: من ${c.from ?? 'غير محدد'} إلى ${c.to ?? 'غير محدد'}`
    })
    return ` ${lines.join('؛ ')}`
}

const ARABIC = {
    registration_submitted: ([event]) => `تم استلام تسجيلك في "${event}" وهو بانتظار مراجعة المنظمة.`,
    registration_approved: ([event]) => `تم قبول تسجيلك في "${event}".`,
    registration_rejected: ([event]) => `لم يتم قبول تسجيلك في "${event}".`,
    team_approved: ([team, event]) => `تم قبول فريقك "${team}" في "${event}"، وتسجيلك مؤكد.`,
    team_rejected: ([team, event]) => `لم يتم قبول فريقك "${team}" في "${event}".`,
    team_submitted: ([team, event]) => `أرسل الفريق "${team}" طلبه في "${event}" وهو بانتظار مراجعتك.`,
    team_leader_changed: ([team]) => `أصبحت الآن قائد الفريق "${team}".`,
    team_join_request: ([team, event], n, data) => {
        const who = data?.student_name || String(n.message || '').split(' asked to join')[0].trim()
        return `طلب ${who} الانضمام إلى فريقك "${team}" في "${event}".`
    },
    team_invitation: ([team, event], n, data) => {
        const who = data?.leader_name || String(n.message || '').split(' invited you')[0].trim()
        return `دعاك ${who} للانضمام إلى الفريق "${team}" في "${event}".`
    },
    team_invitation_cancelled: ([team, event], n, data) => {
        const who = data?.leader_name || String(n.message || '').split(' cancelled the invitation')[0].trim()
        return event
            ? `ألغى ${who} دعوتك للانضمام إلى الفريق "${team}" في "${event}".`
            : `ألغى ${who} دعوتك للانضمام إلى الفريق "${team}".`
    },
    team_invitation_accepted: ([team], n, data) =>
        `قبل ${studentName(n, data, ' accepted your invitation')} دعوتك وانضم إلى الفريق "${team}".`,
    team_invitation_rejected: ([team], n, data) =>
        `رفض ${studentName(n, data, ' declined your invitation')} دعوتك للانضمام إلى الفريق "${team}".`,
    team_join_approved: ([team]) => `تم قبولك في الفريق "${team}".`,
    team_join_rejected: ([team]) => `تم رفض طلب انضمامك إلى الفريق "${team}".`,
    event_updated: ([event], n, data) => `قام المنظم بتحديث "${event}".${changesAr(data.changes)}`,
    event_cancelled: ([event]) => `تم إلغاء الفعالية "${event}" من قبل المنظّم.`,
    // Sent when the organization deletes a published event (EventDeletion).
    cancelled_event: ([event]) => `ألغت المنظمة الفعالية "${event}" وحذفتها، وتم إلغاء تسجيلك فيها.`,
    registration_cancelled: ([event], n, data) =>
        `ألغى ${studentName(n, data, ' cancelled')} التسجيل في "${event}".`,
    team_member_joined: ([team, event], n, data) =>
        `انضم ${studentName(n, data, ' joined the team')} إلى الفريق "${team}" في "${event}".`,
    team_member_left: ([team, event], n, data) => {
        const text = `غادر ${studentName(n, data, ' left the team')} الفريق "${team}" في "${event}".`
        // The organization's copy adds that the approved team keeps its place.
        return String(n.message || '').includes('stays approved')
            ? `${text} يبقى الفريق مقبولاً ويستطيع قائده إضافة بديل.`
            : text
    },
    team_below_minimum: ([team]) =>
        `عدد أعضاء فريقك "${team}" أقل من الحد الأدنى. أضف عضواً قبل إغلاق التسجيل وإلا سيُلغى الفريق.`,
    event_approved: ([event]) => `تم اعتماد فعاليتك "${event}" وهي منشورة الآن.`,
    event_rejected: ([event], n, data) => {
        const reason = data?.reason || String(n.message || '').split('Reason:')[1]?.trim()
        return `لم يتم اعتماد فعاليتك "${event}".${reason ? ` السبب: ${reason}` : ''}`
    },
    // The admin's decision about the organization itself (OrganizationManagementController).
    organization_approved: () => 'تم اعتماد منظمتك، ويمكنك الآن نشر الفعاليات.',
    organization_rejected: (names, n, data) => {
        const reason = data?.reason || String(n.message || '').split('Reason:')[1]?.trim()
        return `لم يتم اعتماد طلب منظمتك.${reason ? ` السبب: ${reason}` : ''}`
    },
    // Sent a day before the event to accepted students (SendEventReminders).
    event_reminder: ([event], n, data) => {
        const when = String(n.message || '').match(/starts soon: (\d{4}-\d{2}-\d{2} \d{2}:\d{2})/)?.[1]
        const place = data?.location ? ` في ${isolate(data.location)}` : ''
        return `تذكير: تبدأ الفعالية "${event}" خلال أقل من 24 ساعة${when ? `، بتاريخ ${isolate(when)}` : ''}${place}.`
    },
    // An organization the student registered with published a post (Organization/PostController).
    new_post: ([org, title]) => (title ? `نشرت "${org}" منشوراً جديداً: "${title}".` : `نشرت "${org}" منشوراً جديداً.`),
    team_cancelled: ([team, event]) =>
        `تم إلغاء الفريق "${team}" لأنه لم يصل إلى الحد الأدنى من الأعضاء قبل إغلاق التسجيل في "${event}".`,
}

// The student's name: sent as `student_name`, else the words before `marker` in the English sentence.
function studentName(n, data, marker) {
    return data?.student_name || String(n.message || '').split(marker)[0].trim()
}

// Which names each kind's sentence uses, in the order its builder expects them.
const NAME_FIELDS = {
    registration_submitted: ['event_title'],
    registration_approved: ['event_title'],
    registration_rejected: ['event_title'],
    event_updated: ['event_title'],
    event_cancelled: ['event_title'],
    cancelled_event: ['event_title'],
    event_approved: ['event_title'],
    event_rejected: ['event_title'],
    registration_cancelled: ['event_title'],
    team_leader_changed: ['team_name'],
    team_join_approved: ['team_name'],
    team_join_rejected: ['team_name'],
    team_invitation_accepted: ['team_name'],
    team_invitation_rejected: ['team_name'],
    team_below_minimum: ['team_name'],
    event_reminder: ['event_title'],
    organization_approved: ['organization_name'],
    organization_rejected: ['organization_name'],
    new_post: ['organization_name', 'post_title'],
}

// The names for a notification: the separate fields the API sends in `data`
// (event_title, team_name), else the quoted parts of the English sentence.
function namesFor(n, data) {
    const fromText = quoted(n?.message)
    const fields = NAME_FIELDS[n?.kind] || ['team_name', 'event_title']
    return fields.map((field, i) => data?.[field] || fromText[i] || '')
}

/** The notification sentence in the current language. */
export function notificationText(n, ar) {
    const message = n?.message || ''
    if (!ar) return message
    const build = ARABIC[n?.kind]
    if (!build) return message
    const data = n.data && !Array.isArray(n.data) ? n.data : n
    const names = namesFor(n, data)
    if (!names[0]) return message
    return isolateNames(build(names, n, data))
}

// "Name" -> «Name» with the name wrapped in Unicode isolates (FSI … PDI), so an
// English name's quotes, brackets and final dot stay in place inside Arabic text.
// A Latin value (place, date) kept in its own direction inside the Arabic sentence.
function isolate(value) {
    return `\u2068${value}\u2069`
}

function isolateNames(text) {
    return text.replace(/"([^"]*)"/g, '«⁨$1⁩»')
}
