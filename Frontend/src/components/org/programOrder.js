// Order of the programs on an organization profile (org view and student view):
//   1. live     — ends soonest first (catch it before it closes)
//   2. upcoming — starts soonest first
//   3. ended    — most recently ended first
// Same date -> by name, so the order never changes between visits.
// A program with no date goes last in its group.

const GROUP = { live: 0, upcoming: 1, ended: 2 }

const time = (value) => {
    const t = value ? Date.parse(value) : NaN
    return Number.isNaN(t) ? null : t
}

/**
 * items: any objects; pick(item) -> { status, start, end, name }
 * Returns a new sorted array (the input is not changed).
 */
export function sortPrograms(items, pick) {
    const rows = items.map((item) => {
        const { status, start, end, name } = pick(item)
        const group = GROUP[status] ?? 3
        // The date that decides the order inside the group.
        const key = group === 0 ? time(end) : group === 1 ? time(start) : time(end)
        return { item, group, key, name: String(name || '') }
    })
    rows.sort((a, b) => {
        if (a.group !== b.group) return a.group - b.group
        if (a.key !== b.key) {
            if (a.key === null) return 1
            if (b.key === null) return -1
            // ended: newest first; live / upcoming: soonest first
            return a.group === 2 ? b.key - a.key : a.key - b.key
        }
        return a.name.localeCompare(b.name)
    })
    return rows.map((r) => r.item)
}
