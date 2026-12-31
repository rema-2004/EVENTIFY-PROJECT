import { useState, useCallback, memo, useEffect } from 'react'
import { motion } from 'framer-motion'
import { useNavigate, useSearchParams } from 'react-router-dom'
import AppPageHead from '../../components/app/AppPageHead'
import AppFooter from '../../components/app/AppFooter'
import { MotionCard, MotionEmptyState } from '../../components/shared/MotionPrimitives'
import { useLanguage } from '../../hooks/useLanguage'
import { useSavedSlugs } from './savedItems.js'
import { eventService } from '../../services/user/eventService.js'
import { rafeeqService } from '../../services/rafeeqService.js'
import { applyEventMatches, eventToCard, closedReasonOf, fetchAllPages, rememberSelected, opportunityUrl, apiErrorMessage } from './studentApi.js'

const SaveBtn = memo(function SaveBtn({ id, isSaved, ar, onToggle }) {
    return (
        <motion.button
            whileTap={{ scale: 0.78 }}
            animate={{ scale: isSaved ? [1, 1.32, 1] : 1 }}
            transition={{ type: 'spring', stiffness: 450, damping: 18 }}
            className={`save-btn absolute top-3 ${ar ? 'right-3' : 'left-3'} w-9 h-9 rounded-full bg-white/90 dark:bg-slate-900/90 backdrop-blur flex items-center justify-center shadow-lg transition-colors z-10 ${isSaved ? 'text-primary' : 'text-on-surface-variant hover:text-primary'}`}
            aria-label={ar ? 'احفظ لاحقاً' : 'Save for later'}
            onClick={(e) => onToggle(id, e)}
        >
            <span
                className="material-symbols-outlined text-[20px]"
                style={{ fontVariationSettings: isSaved ? '"FILL" 1' : '"FILL" 0' }}
            >{isSaved ? 'bookmark_added' : 'bookmark'}</span>
        </motion.button>
    )
})

// The uploaded cover, or a curated topic-matched cover when there is none or a remote URL fails.
function CardCover({ card }) {
    const [failedPrimary, setFailedPrimary] = useState(false)
    const [failedFallback, setFailedFallback] = useState(false)
    const src = !failedPrimary ? card.img : (!failedFallback ? card.fallbackImg : null)
    if (src) {
        return (
            <img
                className="ev-card-img w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                alt={card.imgAlt}
                src={src}
                loading="lazy"
                onError={() => {
                    if (!failedPrimary && card.fallbackImg && card.fallbackImg !== card.img) {
                        setFailedPrimary(true)
                    } else {
                        setFailedPrimary(true)
                        setFailedFallback(true)
                    }
                }}
            />
        )
    }
    return (
        <div className={`w-full h-full ${card.bgClass} flex items-center justify-center`}>
            <span className={`material-symbols-outlined ${card.iconColor} text-5xl transition-transform duration-300 group-hover:scale-110`}>{card.icon}</span>
        </div>
    )
}

export default function Explore() {
    const navigate = useNavigate()
    const { language } = useLanguage()
    const ar = language === 'ar'

    const [category, setCategory] = useState('all')
    const [participationFilter, setParticipationFilter] = useState('all')
    const [searchParams] = useSearchParams()
    const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') || '')
    const [sameFieldOnly, setSameFieldOnly] = useState(false)
    const [saved, toggleSaved] = useSavedSlugs()
    const [toast, setToast] = useState(null)
    const [events, setEvents] = useState([])
    const [matchFeed, setMatchFeed] = useState(null)
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState('')

    // Published events + personalized CV/profile field matching.
    useEffect(() => {
        let alive = true
        Promise.allSettled([
            fetchAllPages(eventService.list),
            rafeeqService.getMatchedFeed(ar ? 'ar' : 'en'),
        ])
            .then(([evRes, matchRes]) => {
                if (!alive) return
                const activeEvents = evRes.status === 'fulfilled'
                    ? evRes.value.items.filter((ev) => ev?.display_status !== 'ended')
                    : []
                if (evRes.status === 'fulfilled') {
                    setEvents(evRes.value.items)
                } else {
                    setLoadError(apiErrorMessage(evRes.reason, false))
                }
                if (matchRes.status === 'fulfilled' && matchRes.value) {
                    const feed = matchRes.value
                    setMatchFeed(feed)
                    const activeSlugs = new Set(activeEvents.map((e) => e.slug))
                    const hasSameField = (feed.events || []).some((e) => e.same_field && (!activeSlugs.size || activeSlugs.has(e.slug)))
                    if (!(searchParams.get('q') || '').trim() && feed.profile_analysis?.has_signal && hasSameField) {
                        setSameFieldOnly(true)
                    }
                }
            })
            .finally(() => { if (alive) setLoading(false) })
        return () => { alive = false }
    }, [ar, searchParams])

    const openOpportunity = (card) => {
        rememberSelected(card)
        navigate(opportunityUrl(card.slug), { state: { competition: card } })
    }

    const showToast = (msg, tone = 'success') => {
        setToast({ msg, tone })
        setTimeout(() => setToast(null), 2800)
    }

    const toggleSave = useCallback((id, e) => {
        e.stopPropagation()
        toggleSaved(id)
            .then((nowSaved) => showToast(nowSaved
                ? (ar ? 'تم الحفظ لوقت لاحق' : 'Saved for later')
                : (ar ? 'تمت إزالته من المحفوظات' : 'Removed from saved')))
            .catch((err) => showToast(apiErrorMessage(err, ar), 'error'))
    }, [ar, toggleSaved])

    const categoryButtonClass = (value) =>
        `px-5 py-2.5 rounded-full font-label-md text-label-md whitespace-nowrap transition-all duration-200 cursor-pointer ${category === value
            ? 'bg-[color:var(--accent)] text-white shadow-md shadow-[color:var(--accent)]/25 font-bold'
            : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'}`

    const handleCategoryChange = (val) => {
        setCategory(val)
        setParticipationFilter('all')
    }

    const TABS = ar
        ? [
            { value: 'all', label: 'الكل' },
            { value: 'competition', label: 'مسابقات' },
            { value: 'event', label: 'فعاليات' },
            { value: 'workshop', label: 'ورش عمل' },
            { value: 'course', label: 'دورات' },
        ]
        : [
            { value: 'all', label: 'All' },
            { value: 'competition', label: 'Competitions' },
            { value: 'event', label: 'Events' },
            { value: 'workshop', label: 'Workshops' },
            { value: 'course', label: 'Courses' },
        ]

    const PARTICIPATION_FILTERS = [
        { value: 'all', labelAr: 'الكل', labelEn: 'All', icon: 'apps' },
        { value: 'solo', labelAr: 'فردي فقط', labelEn: 'Solo Only', icon: 'person' },
        { value: 'team', labelAr: 'جماعي فقط', labelEn: 'Team Only', icon: 'groups' },
        { value: 'both', labelAr: 'متاح للإثنين معاً', labelEn: 'Both / Solo & Team', icon: 'join_inner' },
    ]

    const ALL_CARDS = applyEventMatches(
        events
            .filter((ev) => ev?.display_status !== 'ended')
            .map((ev) => eventToCard(ev, ar)),
        matchFeed?.events || [],
    )

    // Dynamic filtering logic
    const filteredCards = ALL_CARDS.filter((card) => {
        const query = searchQuery.trim().toLowerCase()
        if (sameFieldOnly && !query && !card.sameField) return false

        // Category Filter
        const matchesCategory = category === 'all' || card.cat === category

        // Participation Type Filter (Only applies when category is 'competition')
        const matchesParticipation =
            category !== 'competition' ||
            participationFilter === 'all' ||
            card.participationType === participationFilter

        // Search Filter
        const matchesSearch =
            !query ||
            card.title.toLowerCase().includes(query) ||
            card.sub.toLowerCase().includes(query) ||
            card.type.toLowerCase().includes(query)

        return matchesCategory && matchesParticipation && matchesSearch
    })

    // Calculate count of competition items for each participation filter
    const getParticipationCount = (filterVal) => {
        return ALL_CARDS.filter((card) => {
            if (card.cat !== 'competition') return false
            if (filterVal === 'all') return true
            return card.participationType === filterVal
        }).length
    }

    return (
        <>
            <AppPageHead title={ar ? 'استكشف الفرص | EVENTIFY' : 'Explore Opportunities | EVENTIFY'} />

            {/* Toast */}
            {toast && (
                <div className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-[9999] flex items-center gap-2 px-5 py-3 rounded-full shadow-xl font-label-md text-white fade-in-up ${toast.tone === 'error' ? 'bg-red-600' : 'bg-[#1e7a4f]'}`}>
                    <span className="material-symbols-outlined text-[18px]" style={{ fontVariationSettings: '"FILL" 1' }}>{toast.tone === 'error' ? 'cancel' : 'check_circle'}</span>
                    {toast.msg}
                </div>
            )}

            <main
                className="pt-24 pb-12 px-container-margin-mobile md:px-container-margin-desktop max-w-[1280px] mx-auto space-y-8"
                dir={ar ? 'rtl' : 'ltr'}
            >
                {/* Header & Search */}
                <div className="ev-fade-up ev-stagger-1 space-y-6">
                    <div>
                        <h1 className="font-headline-lg text-headline-lg">
                            {ar ? 'استكشف الفرص' : 'Explore Opportunities'}
                        </h1>
                    </div>

                    {/* Main Search Input */}
                    <div className="w-full relative">
                        <span className={`material-symbols-outlined absolute ${ar ? 'right-5' : 'left-5'} top-1/2 -translate-y-1/2 text-outline`}>
                            search
                        </span>
                        <input
                            className={`w-full ${ar ? 'pr-14 pl-4 text-right' : 'pl-14 pr-4 text-left'} py-4 bg-surface border border-outline-variant shadow-sm rounded-2xl focus:ring-2 focus:ring-primary focus:border-primary transition-all font-body-md text-body-md outline-none`}
                            placeholder={ar ? 'ابحث عن مسابقات أو فرص أو مهارات أو كلمات مفتاحية...' : 'Search competitions, opportunities, skills...'}
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            dir={ar ? 'rtl' : 'ltr'}
                        />
                    </div>

                    {/* Categories Tabs */}
                    <div className="space-y-4">
                        <div className="flex gap-3 overflow-x-auto pb-1">
                            {TABS.map(({ value, label }) => {
                                const isActive = category === value
                                return (
                                    <button
                                        key={value}
                                        className={`relative px-5 py-2.5 rounded-full font-label-md text-label-md whitespace-nowrap transition-colors ${
                                            isActive
                                                ? 'text-white'
                                                : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
                                        }`}
                                        aria-pressed={isActive}
                                        onClick={() => handleCategoryChange(value)}
                                    >
                                        {isActive && (
                                            <motion.span
                                                layoutId="explore-category-pill"
                                                transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                                                className="absolute inset-0 rounded-full bg-primary shadow-sm -z-0"
                                            />
                                        )}
                                        <span className="relative z-10">{label}</span>
                                    </button>
                                )
                            })}
                        </div>

                        {/* Dedicated Participation Type Filter Bar (Only shown when category === 'competition') */}
                        {category === 'competition' && (
                            <div className="pt-3 border-t border-outline-variant/30 flex flex-wrap items-center justify-between gap-3 animate-[fadeIn_0.25s_ease-out]">
                                <div className="flex items-center gap-2">
                                    <span className="material-symbols-outlined text-[18px] text-primary">filter_list</span>
                                    <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                                        {ar ? 'نوع المشاركة في المسابقة:' : 'Competition Participation Type:'}
                                    </span>
                                </div>

                                <div className={`flex flex-wrap gap-2`}>
                                    {PARTICIPATION_FILTERS.map((f) => {
                                        const active = participationFilter === f.value
                                        const count = getParticipationCount(f.value)
                                        return (
                                            <button
                                                key={f.value}
                                                type="button"
                                                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all duration-200 flex items-center gap-1.5 border cursor-pointer ${
                                                    active
                                                        ? 'bg-[color:var(--accent)] text-white border-[color:var(--accent)] shadow-sm shadow-[color:var(--accent)]/25'
                                                        : 'bg-surface border-outline-variant/60 text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                                                }`}
                                                onClick={() => setParticipationFilter(f.value)}
                                            >
                                                <span className="material-symbols-outlined text-[15px]">{f.icon}</span>
                                                <span>{ar ? f.labelAr : f.labelEn}</span>
                                                <span
                                                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                                                        active ? 'bg-white/20 text-white' : 'bg-surface-container-high text-on-surface-variant'
                                                    }`}
                                                >
                                                    {count}
                                                </span>
                                            </button>
                                        )
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Results Grid */}
                <div key={`${category}-${participationFilter}-${searchQuery}-${sameFieldOnly}`} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter fade-in">
                    {filteredCards.map((card, idx) => (
                        <MotionCard
                            key={card.id}
                            index={idx}
                            className="ev-card spotlight row-animated bg-surface-container-lowest border border-outline-variant/30 rounded-xl overflow-hidden shadow-sm group cursor-pointer flex flex-col justify-between"
                            onClick={() => openOpportunity(card)}
                        >
                            <div>
                                <div className="h-40 relative overflow-hidden">
                                    <CardCover card={card} />
                                    {card.cat === 'competition' && !card.isClosed && (
                                        <span
                                            className={`absolute bottom-2.5 ${ar ? 'right-2.5' : 'left-2.5'} inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-black/65 text-white backdrop-blur-md border border-white/15`}
                                        >
                                            <span className="ev-live-dot" aria-hidden="true" />
                                            <span>{ar ? 'متاح الآن' : 'Live'}</span>
                                        </span>
                                    )}
                                    <SaveBtn id={card.id} isSaved={saved.has(card.id)} ar={ar} onToggle={toggleSave} />
                                </div>

                                <div className="p-5 space-y-2">
                                    <div className={`flex items-center justify-between gap-2`}>
                                        <span className={`font-label-sm text-label-sm uppercase font-bold ${card.typeColor}`}>
                                            {card.type}
                                        </span>

                                        {/* Participation Badge (Solo / Team / Solo & Team) */}
                                        {card.cat === 'competition' && (
                                            <span
                                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border transition-colors ${
                                                    card.participationType === 'solo'
                                                        ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30'
                                                        : card.participationType === 'team'
                                                        ? 'bg-[color:var(--accent)]/10 text-[color:var(--accent)] border-[color:var(--accent)]/30'
                                                        : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                                                }`}
                                            >
                                                <span className="material-symbols-outlined text-[13px]">
                                                    {card.participationType === 'solo' ? 'person' : card.participationType === 'team' ? 'groups' : 'join_inner'}
                                                </span>
                                                {card.participationType === 'solo'
                                                    ? (ar ? 'فردي فقط' : 'Solo Only')
                                                    : card.participationType === 'team'
                                                    ? (ar ? 'جماعي فقط' : 'Team Only')
                                                    : (ar ? 'متاح للإثنين معاً' : 'Solo & Team')}
                                            </span>
                                        )}
                                    </div>

                                    <h3 className="font-title-md text-title-md line-clamp-1 group-hover:text-primary transition-colors">
                                        {card.title}
                                    </h3>
                                    <p className="font-body-sm text-body-sm text-on-surface-variant">
                                        {card.sub}
                                    </p>

                                    {/* Registration Status Indicator if closed */}
                                    {closedReasonOf(card) && (() => {
                                        const reason = closedReasonOf(card)
                                        return (
                                            <div className={`mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                                                reason === 'not_open_yet'
                                                    ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20'
                                                    : reason === 'full'
                                                    ? 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20'
                                                    : 'bg-slate-500/10 text-slate-700 dark:text-slate-400 border border-slate-500/20'
                                            }`}>
                                                <span className="material-symbols-outlined text-[13px]">
                                                    {reason === 'not_open_yet'
                                                        ? 'hourglass_top'
                                                        : reason === 'full'
                                                        ? 'group_off'
                                                        : 'event_busy'}
                                                </span>
                                                <span>
                                                    {reason === 'not_open_yet'
                                                        ? (ar ? 'لم يبدأ التسجيل بعد' : 'Not open yet')
                                                        : reason === 'full'
                                                        ? (ar ? 'اكتملت المقاعد' : 'Fully booked')
                                                        : reason === 'event_started'
                                                        ? (ar ? 'الفعالية بدأت' : 'In progress')
                                                        : reason === 'event_ended'
                                                        ? (ar ? 'فعالية منتهية' : 'Ended')
                                                        : (ar ? 'انتهى موعد التسجيل' : 'Deadline passed')}
                                                </span>
                                            </div>
                                        )
                                    })()}
                                </div>
                            </div>
                        </MotionCard>
                    ))}

                    {/* Skeleton Shimmer cards while loading */}
                    {loading && Array.from({ length: 4 }).map((_, i) => (
                        <div
                            key={`skel-${i}`}
                            className="bg-surface-container-lowest border border-outline-variant/30 rounded-xl overflow-hidden shadow-sm flex flex-col"
                            aria-hidden="true"
                        >
                            <div className="h-40 ev-skeleton" />
                            <div className="p-5 space-y-3">
                                <div className="h-3 w-20 rounded-full ev-skeleton" />
                                <div className="h-5 w-4/5 rounded-lg ev-skeleton" />
                                <div className="h-3 w-2/3 rounded-lg ev-skeleton" />
                                <div className="h-9 w-full rounded-xl ev-skeleton mt-3" />
                            </div>
                        </div>
                    ))}

                    {!loading && loadError && (
                        <div className="col-span-full py-16 flex flex-col items-center justify-center text-center space-y-3 bg-surface-container-low/40 rounded-2xl border border-dashed border-outline-variant">
                            <span className="material-symbols-outlined text-5xl text-error">cloud_off</span>
                            <p className="font-body-md text-body-md text-on-surface-variant max-w-sm">{loadError}</p>
                        </div>
                    )}

                    {!loading && !loadError && filteredCards.length === 0 && (
                        <MotionEmptyState className="col-span-full py-16 flex flex-col items-center justify-center text-center space-y-3 bg-surface-container-low/40 rounded-2xl border border-dashed border-outline-variant">
                            <motion.span
                                animate={{ y: [0, -6, 0] }}
                                transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
                                className="material-symbols-outlined text-5xl text-outline"
                            >
                                search_off
                            </motion.span>
                            <h3 className="font-title-lg text-title-lg text-on-surface">
                                {ar ? 'لا توجد نتائج مطابقة' : 'No matching opportunities found'}
                            </h3>
                            <p className="font-body-md text-body-md text-on-surface-variant max-w-sm">
                                {ar
                                    ? 'جرّب تغيير فئة المسابقة أو نوع المشاركة أو تفريغ شريط البحث.'
                                    : 'Try changing your filter selection or clearing search keywords.'}
                            </p>
                            <button
                                type="button"
                                className="mt-2 px-5 py-2 rounded-full font-label-md text-sm text-white shadow-md active:scale-95 transition-all"
                                style={{ backgroundColor: 'var(--accent)' }}
                                onClick={() => {
                                    setSameFieldOnly(false)
                                    setCategory('all')
                                    setSearchQuery('')
                                }}
                            >
                                {ar ? 'إعادة ضبط الفلاتر' : 'Reset all filters'}
                            </button>
                        </MotionEmptyState>
                    )}
                </div>
            </main>
            <AppFooter />
        </>
    )
}
