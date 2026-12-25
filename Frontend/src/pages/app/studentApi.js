// Shared helpers for the student (participant) pages: turning API objects into
// the shapes the existing JSX already renders, plus small formatting utilities.
// Events are addressed by slug everywhere (Event::getRouteKeyName = slug).
import { eventService } from '../../services/user/eventService.js'
import { toast } from '../../utils/toast.js'
import { APP_TIME_ZONE } from '../../utils/dateTime.js'
import { getEventCover, resolveFallbackCover } from '../../utils/eventCovers.js'

// Look of each event type when it has no uploaded cover image.
const TYPE_META = {
    competition: {
        icon: 'emoji_events', iconColor: 'text-amber-500', typeColor: 'text-amber-600',
        bgClass: 'bg-gradient-to-br from-amber-500/20 to-orange-500/10',
        label: { en: 'COMPETITION', ar: 'مسابقة' },
    },
    event: {
        icon: 'event', iconColor: 'text-primary', typeColor: 'text-primary',
        bgClass: 'bg-gradient-to-br from-primary/20 to-secondary/20',
        label: { en: 'EVENT', ar: 'فعالية' },
    },
    workshop: {
        icon: 'build', iconColor: 'text-secondary', typeColor: 'text-secondary',
        bgClass: 'bg-gradient-to-br from-secondary/20 to-primary/10',
        label: { en: 'WORKSHOP', ar: 'ورشة عمل' },
    },
    course: {
        icon: 'school', iconColor: 'text-tertiary', typeColor: 'text-tertiary',
        bgClass: 'bg-gradient-to-br from-tertiary/20 to-primary/10',
        label: { en: 'COURSE', ar: 'دورة' },
    },
}

export const typeMeta = (type) => TYPE_META[type] || TYPE_META.event

// The backend has no matching engine yet: every card shows the same neutral score.
export const DEFAULT_MATCH = 90

const isoDay = (iso) => (iso ? String(iso).slice(0, 10) : null)

export function formatDate(iso, ar, opts = { month: 'short', day: 'numeric', year: 'numeric' }) {
    if (!iso) return ''
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    return d.toLocaleDateString(ar ? 'ar-u-nu-latn' : 'en-US', { timeZone: APP_TIME_ZONE, ...opts })
}

export function formatDateRange(startIso, endIso, ar) {
    const start = formatDate(startIso, ar)
    const end = formatDate(endIso, ar)
    if (!start) return end
    if (!end || start === end) return start
    return `${start} – ${end}`
}

/** Whole days from now until the given date (0 when it has passed); null without a date. */
export function daysUntil(iso) {
    if (!iso) return null
    return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000))
}

// Arabic counting: 1 → "دقيقة", 2 → "دقيقتين", 3–10 → "3 دقائق", 11+ → "11 دقيقة".
function arCount(n, [one, two, few, many]) {
    if (n === 1) return one
    if (n === 2) return two
    if (n <= 10) return `${n} ${few}`
    return `${n} ${many}`
}

export function relativeTime(iso, ar) {
    if (!iso) return ''
    const diff = Math.max(0, Date.now() - new Date(iso).getTime())
    const min = Math.floor(diff / 60000)
    if (min < 1) return ar ? 'الآن' : 'just now'
    if (min < 60) return ar ? `منذ ${arCount(min, ['دقيقة', 'دقيقتين', 'دقائق', 'دقيقة'])}` : `${min}m ago`
    const h = Math.floor(min / 60)
    if (h < 24) return ar ? `منذ ${arCount(h, ['ساعة', 'ساعتين', 'ساعات', 'ساعة'])}` : `${h}h ago`
    const d = Math.floor(h / 24)
    if (d < 30) return ar ? `منذ ${arCount(d, ['يوم', 'يومين', 'أيام', 'يوماً'])}` : `${d}d ago`
    return formatDate(iso, ar)
}

/** Data-URI avatar with the person's initials (the API has no avatar for other users). */
export function initialsAvatar(name = '?') {
    const initials = String(name).trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || '?'
    let hash = 0
    for (const ch of String(name)) hash = (hash * 31 + ch.charCodeAt(0)) % 360
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="hsl(${hash},55%,52%)"/><text x="50%" y="50%" dy=".35em" text-anchor="middle" font-family="Arial,sans-serif" font-size="38" font-weight="700" fill="#fff">${initials}</text></svg>`
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/** Why registration is closed, from the API flags (null when open). */
export function closedReasonOf(card) {
    if (!card || card.isRegistrationOpen) return null
    // registration_status from the API: not_started = the opening date is still ahead.
    if (card.registrationStatus === 'not_started') return 'not_open_yet'
    if (card.isFull) return 'full'
    if (card.displayStatus === 'ended') return 'event_ended'
    if (card.displayStatus === 'live') return 'event_started'
    return 'deadline_passed'
}

/** EventResource -> the "card" object explore / opportunity / home pages render. */
export function eventToCard(ev, ar) {
    if (!ev) return null
    const meta = typeMeta(ev.type)
    const participationType = ev.type === 'competition' ? (ev.participation_type || 'both') : 'both'
    const orgName = ev.organization?.name || ''
    const subParts = [orgName, ev.location].filter(Boolean)
    return {
        id: ev.slug,
        slug: ev.slug,
        eventId: ev.id,
        cat: ev.type,
        match: typeof ev.match_score === 'number' ? ev.match_score : DEFAULT_MATCH,
        sameField: Boolean(ev.same_field),
        matchedSkills: Array.isArray(ev.matched_skills) ? ev.matched_skills : [],
        inferredFieldLabel: ev.inferred_field_label || null,
        matchReason: ev.match_reason || null,
        participationType,
        allowsSolo: ev.type !== 'competition' || ev.allows_solo !== false,
        badgeColor: 'bg-secondary',
        img: getEventCover(ev),
        fallbackImg: resolveFallbackCover(ev),
        imgAlt: ev.title,
        icon: meta.icon,
        iconColor: meta.iconColor,
        bgClass: meta.bgClass,
        typeColor: meta.typeColor,
        type: ar ? meta.label.ar : meta.label.en,
        title: ev.title,
        sub: subParts.join(' · '),
        org: orgName,
        orgSlug: ev.organization?.slug || '',
        description: ev.description || '',
        requirements: ev.requirements || '',
        location: ev.location || '',
        prize: ev.prize || '',
        teamSize: ev.team_size || '',
        minTeamSize: ev.min_team_size ?? null,
        maxTeamSize: ev.max_team_size ?? null,
        status: ev.display_status,
        displayStatus: ev.display_status,
        startDate: isoDay(ev.start_date),
        endDate: isoDay(ev.end_date),
        startIso: ev.start_date,
        endIso: ev.end_date,
        registrationStartDate: isoDay(ev.registration_start_date),
        registrationEndDate: isoDay(ev.registration_deadline),
        registrationStatus: ev.registration_status ?? null,
        deadlineIso: ev.registration_deadline,
        capacity: ev.capacity,
        applicantsCount: ev.approved_count,
        seatsLeft: ev.seats_left,
        isFull: Boolean(ev.is_full),
        // The API's is_registration_open looks at the dates only; a full event is not open either.
        isRegistrationOpen: Boolean(ev.is_registration_open) && !ev.is_full,
    }
}

/** Merge backend AI CV+profile field match scores into event cards and rank best matches first. */
export function applyEventMatches(cards, matchedEvents = []) {
    if (!Array.isArray(matchedEvents) || matchedEvents.length === 0) {
        return cards
    }
    const byKey = new Map()
    for (const m of matchedEvents) {
        if (m?.slug) byKey.set(String(m.slug), m)
        if (m?.id !== undefined && m?.id !== null) byKey.set(`id:${m.id}`, m)
    }
    const enriched = cards.map((card, index) => {
        const meta = byKey.get(String(card.slug)) || byKey.get(`id:${card.eventId}`)
        if (!meta) return { ...card, _origIdx: index }
        return {
            ...card,
            match: typeof meta.match_score === 'number' ? meta.match_score : card.match,
            sameField: Boolean(meta.same_field),
            matchedSkills: Array.isArray(meta.matched_skills) ? meta.matched_skills : [],
            inferredFieldLabel: meta.inferred_field_label || null,
            matchReason: meta.match_reason || null,
            _origIdx: index,
        }
    })
    enriched.sort((a, b) => {
        const sfDiff = (b.sameField ? 1 : 0) - (a.sameField ? 1 : 0)
        if (sfDiff !== 0) return sfDiff
        const scoreDiff = (b.match ?? 0) - (a.match ?? 0)
        if (scoreDiff !== 0) return scoreDiff
        return (a._origIdx ?? 0) - (b._origIdx ?? 0)
    })
    return enriched
}

/**
 * Fetches every page of a paginated list endpoint. The API pages by 15, and these lists
 * are searched and matched on the client (explore, my registrations, saved), so the cap
 * is a safety stop only: 40 pages = 600 items.
 */
export async function fetchAllPages(fetchPage, params = {}, maxPages = 40) {
    const first = await fetchPage({ ...params, page: 1 })
    let items = first?.data || []
    const last = Math.min(first?.meta?.last_page || 1, maxPages)
    for (let page = 2; page <= last; page += 1) {
        const res = await fetchPage({ ...params, page })
        items = items.concat(res?.data || [])
    }
    return { items, meta: first?.meta || null }
}

/** Human message for an ApiError (422 → first validation message). */
export function apiErrorMessage(error, ar) {
    const errors = error?.errors
    if (errors && typeof errors === 'object') {
        const first = Object.values(errors).flat()[0]
        if (first) return first
    }
    return error?.message || (ar ? 'حدث خطأ غير متوقع' : 'Something went wrong')
}

export function toastApiError(error, ar) {
    toast(apiErrorMessage(error, ar), 'error')
}

/** Selected opportunity carried between the apply flow pages (UI hand-off only). */
const SELECTED_KEY = 'eventify_selected_competition'

export function rememberSelected(card) {
    try { sessionStorage.setItem(SELECTED_KEY, JSON.stringify(card)) } catch { /* ignore */ }
}

export function readSelected() {
    try {
        const raw = sessionStorage.getItem(SELECTED_KEY)
        return raw ? JSON.parse(raw) : null
    } catch {
        return null
    }
}

/** A student's view of an organization's profile (slug from event.organization). */
export function organizationUrl(slug) {
    return `/app/organization/${encodeURIComponent(slug)}`
}

export function opportunityUrl(slug) {
    return slug ? `/app/opportunity?event=${encodeURIComponent(slug)}` : '/app/opportunity'
}

// ─── Saved opportunities (bookmarks) ─────────────────────────────────────────
// One in-memory copy per session so the bookmark icons on every page agree,
// refreshed from /my/saved-opportunities.
let savedCache = null
let savedPromise = null
const savedListeners = new Set()

function emitSaved() {
    savedListeners.forEach((fn) => fn(savedCache))
}

export function loadSavedSlugs(force = false) {
    if (!force && savedCache) return Promise.resolve(savedCache)
    if (!force && savedPromise) return savedPromise
    savedPromise = fetchAllPages(eventService.savedOpportunities)
        .then(({ items }) => {
            savedCache = new Set(items.map((s) => s.event?.slug).filter(Boolean))
            emitSaved()
            return savedCache
        })
        .finally(() => { savedPromise = null })
    return savedPromise
}

export function subscribeSaved(fn) {
    savedListeners.add(fn)
    return () => savedListeners.delete(fn)
}

/** Saves / unsaves an event. Resolves to the new state (true = saved). */
export async function toggleSavedSlug(slug) {
    const current = savedCache || (await loadSavedSlugs())
    const wasSaved = current.has(slug)
    if (wasSaved) await eventService.unsave(slug)
    else await eventService.save(slug)
    const next = new Set(savedCache || current)
    if (wasSaved) next.delete(slug)
    else next.add(slug)
    savedCache = next
    emitSaved()
    return !wasSaved
}

export function forgetSaved(slug) {
    if (!savedCache) return
    const next = new Set(savedCache)
    next.delete(slug)
    savedCache = next
    emitSaved()
}
