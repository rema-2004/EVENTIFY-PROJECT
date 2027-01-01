import { http } from './http.js'

const STORAGE_KEY = 'eventify_tr_cache_v1'
const MAX_CACHE_ENTRIES = 600
const ARABIC_RE = /[\u0600-\u06FF]/
const LATIN_WORD_RE = /[A-Za-z]{2,}/
const URL_ONLY_RE = /^(https?:\/\/\S+|\S+@\S+\.\S+|[\d\s\-+.,:/()%]+)$/

const ACRONYMS = new Set([
    'EVENTIFY', 'IEEE', 'GDSC', 'ACM', 'STEM', 'AI', 'ML', 'UI', 'UX', 'UI/UX',
    'API', 'SQL', 'HTML', 'CSS', 'PHP', 'IT', 'HR', 'CV', 'QA', 'CTF', 'IOT',
])

const STATIC_EN = {
    'عمّان، الأردن': 'Amman, Jordan',
    'عمان، الأردن': 'Amman, Jordan',
    'عمّان': 'Amman',
    'عمان': 'Amman',
    'إربد، الأردن': 'Irbid, Jordan',
    'اربد، الأردن': 'Irbid, Jordan',
    'إربد': 'Irbid',
    'العقبة، الأردن': 'Aqaba, Jordan',
    'العقبة': 'Aqaba',
    'الزرقاء، الأردن': 'Zarqa, Jordan',
    'الزرقاء': 'Zarqa',
    'معان، الأردن': "Ma'an, Jordan",
    'معان': "Ma'an",
    'البلقاء، الأردن': 'Balqa, Jordan',
    'مادبا، الأردن': 'Madaba, Jordan',
    'الكرك، الأردن': 'Karak, Jordan',
    'أونلاين': 'Online',
    'اونلاين': 'Online',
    'عن بُعد': 'Online',
    'عن بعد': 'Online',
    'حضوري': 'In-Person',
    'هجين': 'Hybrid',
    'جامعة EVENTIFY النموذجية': 'EVENTIFY Model University',
    'جمعية إنجاز': 'INJAZ Association',
    'شركة أمنية': 'Umniah Company',
    'زين الأردن': 'Zain Jordan',
    'مؤسسة ولي العهد': 'Crown Prince Foundation',
}

const STATIC_AR = {
    Online: 'أونلاين',
    online: 'أونلاين',
    Remote: 'عن بُعد',
    remote: 'عن بُعد',
    Hybrid: 'هجين',
    'In-Person': 'حضوري',
    'Amman, Jordan': 'عمّان، الأردن',
    Amman: 'عمّان',
    'Irbid, Jordan': 'إربد، الأردن',
    'Aqaba, Jordan': 'العقبة، الأردن',
    'Zarqa, Jordan': 'الزرقاء، الأردن',
}

const memCache = new Map()
let hydrated = false

function hydrateCache() {
    if (hydrated) return
    hydrated = true
    try {
        const raw = localStorage.getItem(STORAGE_KEY)
        if (!raw) return
        const parsed = JSON.parse(raw)
        if (parsed && typeof parsed === 'object') {
            Object.entries(parsed).forEach(([k, v]) => {
                if (typeof v === 'string' && v) memCache.set(k, v)
            })
        }
    } catch {
        // storage unavailable
    }
}

function persistCache() {
    try {
        while (memCache.size > MAX_CACHE_ENTRIES) {
            const first = memCache.keys().next().value
            memCache.delete(first)
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(memCache)))
    } catch {
        // quota exceeded or blocked
    }
}

function cacheKey(target, text) {
    return `${target}\u0000${text}`
}

export function needsAutoTranslation(text, targetLang) {
    const clean = String(text ?? '').trim()
    if (!clean || clean.length < 2 || URL_ONLY_RE.test(clean)) return false
    if (ACRONYMS.has(clean.toUpperCase())) return false
    if (targetLang === 'en') return ARABIC_RE.test(clean)
    if (ARABIC_RE.test(clean)) return false
    return LATIN_WORD_RE.test(clean)
}

export function getCachedTranslation(text, targetLang) {
    const raw = String(text ?? '')
    const clean = raw.trim()
    if (!clean) return raw
    const target = targetLang === 'en' ? 'en' : 'ar'
    if (!needsAutoTranslation(clean, target)) return raw

    const staticHit = target === 'en' ? STATIC_EN[clean] : STATIC_AR[clean]
    if (staticHit) return staticHit

    hydrateCache()
    return memCache.get(cacheKey(target, clean)) || raw
}

const inflight = new Map()
const pendingBatch = { en: new Map(), ar: new Map() }
const timers = { en: null, ar: null }

async function flushTarget(target) {
    timers[target] = null
    const entries = [...pendingBatch[target].entries()]
    pendingBatch[target].clear()
    if (entries.length === 0) return

    const texts = entries.map(([t]) => t)
    try {
        // Chunk by 60 to stay well below backend validation cap (80).
        const merged = {}
        for (let i = 0; i < texts.length; i += 60) {
            const chunk = texts.slice(i, i + 60)
            const res = await http.post('/translate', { target, texts: chunk })
            const map = res?.data?.translations || {}
            Object.assign(merged, map)
        }

        let changed = false
        for (const src of texts) {
            const translated = String(merged[src] ?? '').trim()
            if (translated && translated !== src) {
                memCache.set(cacheKey(target, src), translated)
                changed = true
            }
        }
        if (changed) persistCache()

        entries.forEach(([src, resolvers]) => {
            const out = memCache.get(cacheKey(target, src)) || src
            inflight.delete(cacheKey(target, src))
            resolvers.forEach((r) => r.resolve(out))
        })
    } catch {
        entries.forEach(([src, resolvers]) => {
            inflight.delete(cacheKey(target, src))
            resolvers.forEach((r) => r.resolve(src))
        })
    }
}

export function requestTranslations(texts = [], targetLang = 'en') {
    const target = targetLang === 'en' ? 'en' : 'ar'
    hydrateCache()

    const missing = []
    const seen = new Set()
    for (const item of texts) {
        const clean = String(item ?? '').trim()
        if (!clean || seen.has(clean)) continue
        seen.add(clean)
        if (!needsAutoTranslation(clean, target)) continue
        if (target === 'en' ? STATIC_EN[clean] : STATIC_AR[clean]) continue
        if (memCache.has(cacheKey(target, clean))) continue
        missing.push(clean)
    }

    if (missing.length === 0) return Promise.resolve(false)

    const promises = missing.map((text) => {
        const key = cacheKey(target, text)
        if (inflight.has(key)) return inflight.get(key)

        const p = new Promise((resolve) => {
            const bucket = pendingBatch[target]
            if (!bucket.has(text)) bucket.set(text, [])
            bucket.get(text).push({ resolve })
            if (!timers[target]) {
                timers[target] = setTimeout(() => flushTarget(target), 20)
            }
        })
        inflight.set(key, p)
        return p
    })

    return Promise.all(promises).then(() => true)
}
