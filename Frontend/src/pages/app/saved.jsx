import { motion } from 'framer-motion'
import AppPageHead from '../../components/app/AppPageHead'
import { MotionEmptyState } from '../../components/shared/MotionPrimitives'
import { useState, useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useLanguage } from '../../hooks/useLanguage'
import { useAutoTranslate } from '../../hooks/useAutoTranslate'
import { eventService } from '../../services/user/eventService.js'
import { postService } from '../../services/user/postService.js'
import { postToView } from './postsApi.js'
import { eventToCard, typeMeta, fetchAllPages, forgetSaved, rememberSelected, opportunityUrl, apiErrorMessage } from './studentApi.js'

const CATEGORY_TAGS = {
    competition: { label: { en: 'Competition', ar: 'مسابقة' } },
    workshop: { label: { en: 'Workshop', ar: 'ورشة عمل' } },
    course: { label: { en: 'Course', ar: 'دورة' } },
    event: { label: { en: 'Event', ar: 'فعالية' } },
}
const PARTICIPATION_TAGS = {
    solo: { label: { en: 'Solo Only', ar: 'فردي فقط' }, cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 font-bold' },
    team: { label: { en: 'Team Only', ar: 'جماعي فقط' }, cls: 'bg-[color:var(--accent)]/10 text-[color:var(--accent)] font-bold' },
    both: { label: { en: 'Solo & Team', ar: 'متاح للإثنين معاً' }, cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-bold' },
}

// SavedOpportunityResource -> the card shape this page renders.
function savedToItem(saved) {
    const ev = saved.event || {}
    const meta = typeMeta(ev.type)
    const cardEn = eventToCard(ev, false)
    const cardAr = eventToCard(ev, true)
    const tags = [{ ...(CATEGORY_TAGS[ev.type] || CATEGORY_TAGS.event), cls: 'bg-surface-container text-on-surface' }]
    if (ev.type === 'competition') tags.push(PARTICIPATION_TAGS[cardEn.participationType] || PARTICIPATION_TAGS.both)
    return {
        id: saved.id,
        slug: ev.slug,
        categoryKey: ev.type,
        participationType: cardEn.participationType,
        img: cardEn.img,
        fallbackImg: cardEn.fallbackImg,
        icon: meta.icon,
        iconColor: meta.iconColor,
        bgClass: meta.bgClass,
        catColor: 'var(--accent)',
        cat: { en: cardEn.type, ar: cardAr.type },
        title: { en: ev.title || '', ar: ev.title || '' },
        sub: { en: cardEn.sub, ar: cardAr.sub },
        tags,
        cardEn,
        cardAr,
    }
}

export default function Saved() {
    const navigate = useNavigate()
    const { language } = useLanguage()
    const ar = language === 'ar'

    const [items, setItems] = useState([])
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState('')
    const [toast, setToast] = useState(null)
    const [savedPosts, setSavedPosts] = useState([])
    const [postsLoading, setPostsLoading] = useState(true)
    const [postsError, setPostsError] = useState('')
    const tr = useAutoTranslate(
        [
            ...items.flatMap((it) => [it.title?.en, it.cardEn?.org, it.cardEn?.location]),
            ...savedPosts.flatMap((p) => [p.org?.en, p.title?.en, p.text?.en]),
        ],
        language,
    )

    // Opportunities and posts are kept apart; ?tab=posts keeps the choice on refresh.
    const [searchParams, setSearchParams] = useSearchParams()
    const tab = searchParams.get('tab') === 'posts' ? 'posts' : 'opportunities'
    const setTab = (next) => setSearchParams(next === 'posts' ? { tab: 'posts' } : {}, { replace: true })

    // GET /my/saved-opportunities
    useEffect(() => {
        let alive = true
        fetchAllPages(eventService.savedOpportunities)
            .then(({ items: rows }) => { if (alive) setItems(rows.filter((r) => r.event).map(savedToItem)) })
            .catch((err) => { if (alive) setLoadError(apiErrorMessage(err, false)) })
            .finally(() => { if (alive) setLoading(false) })
        return () => { alive = false }
    }, [])

    // GET /my/saved-posts
    useEffect(() => {
        let alive = true
        fetchAllPages(postService.saved)
            .then(({ items: rows }) => { if (alive) setSavedPosts(rows.filter((r) => r.post).map((r) => postToView(r.post))) })
            .catch((err) => { if (alive) setPostsError(apiErrorMessage(err, false)) })
            .finally(() => { if (alive) setPostsLoading(false) })
        return () => { alive = false }
    }, [])

    const openItem = (item) => {
        const compData = ar ? item.cardAr : item.cardEn
        rememberSelected(compData)
        navigate(opportunityUrl(item.slug), { state: { competition: compData } })
    }

    const showToast = (msg, tone = 'success') => {
        setToast({ msg, tone })
        setTimeout(() => setToast(null), 2800)
    }

    // DELETE /events/{slug}/save
    const removeItem = async (id) => {
        const target = items.find((item) => item.id === id)
        if (!target) return
        try {
            await eventService.unsave(target.slug)
            forgetSaved(target.slug)
            setItems((prev) => prev.filter((item) => item.id !== id))
            showToast(ar ? 'تمت إزالته من المحفوظات' : 'Removed from saved')
        } catch (err) {
            showToast(apiErrorMessage(err, ar), 'error')
        }
    }

    // DELETE /posts/{id}/save
    const removePost = async (id) => {
        try {
            await postService.unsave(id)
            setSavedPosts((prev) => prev.filter((post) => post.id !== id))
            showToast(ar ? 'تمت إزالته من المحفوظات' : 'Removed from saved')
        } catch (err) {
            showToast(apiErrorMessage(err, ar), 'error')
        }
    }

    const TABS = [
        { id: 'opportunities', icon: 'event', label: ar ? 'الفرص' : 'Opportunities', count: items.length },
        { id: 'posts', icon: 'campaign', label: ar ? 'المنشورات' : 'Posts', count: savedPosts.length },
    ]

    return (
        <>
            <AppPageHead title={ar ? 'المحفوظات | EVENTIFY' : 'Saved | EVENTIFY'} />

            {toast && (
                <div className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-[9999] flex items-center gap-2 px-5 py-3 rounded-full shadow-xl font-label-md text-white fade-in-up ${toast.tone === 'error' ? 'bg-red-600' : 'bg-[#1e7a4f]'}`}>
                    <span className="material-symbols-outlined text-[18px]" style={{ fontVariationSettings: '"FILL" 1' }}>{toast.tone === 'error' ? 'cancel' : 'check_circle'}</span>
                    {toast.msg}
                </div>
            )}

            <div className="min-h-screen" dir={ar ? 'rtl' : 'ltr'}>
                <main className="mx-auto w-full max-w-7xl px-4 py-8 pb-24 md:px-12 lg:pb-8">

                    {/* Back */}
                    <div className={`mb-6 flex items-center gap-3 text-label-md`}>
                        <Link
                            className={`inline-flex items-center gap-2 rounded-full px-3 py-2 text-on-surface-variant hover:bg-surface-container-high transition-colors`}
                            to="/app/profile"
                        >
                            <span className="material-symbols-outlined" style={{ transform: ar ? 'scaleX(-1)' : 'none' }}>arrow_back</span>
                            <span>{ar ? 'العودة للملف الشخصي' : 'Back to profile'}</span>
                        </Link>
                    </div>

                    {/* Breadcrumb */}
                    <div className={`mb-6 flex items-center gap-2 text-label-md`}>
                        <Link className="text-on-surface-variant hover:text-primary transition-colors" to="/app/profile">
                            {ar ? 'الملف الشخصي' : 'Profile'}
                        </Link>
                        <span className="text-outline">/</span>
                        <span>{ar ? 'المحفوظات' : 'Saved'}</span>
                    </div>

                    {/* Header */}
                    <div className="mb-6">
                        <h1 className={`font-headline-lg text-headline-lg ${ar ? 'text-right' : ''}`}>
                            {ar ? 'المحفوظات' : 'Saved'}
                        </h1>
                    </div>

                    {/* Opportunities / Posts tabs */}
                    <div className="mb-8 flex items-center gap-2 border-b border-outline-variant/40" role="tablist">
                        {TABS.map((t) => {
                            const active = tab === t.id
                            return (
                                <button
                                    key={t.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={active}
                                    onClick={() => setTab(t.id)}
                                    className={`relative -mb-px inline-flex items-center gap-2 px-4 py-3 font-label-md text-label-md transition-colors ${active ? 'text-primary' : 'text-on-surface-variant hover:text-on-surface'}`}
                                >
                                    {active && (
                                        <motion.span
                                            layoutId="saved-tab-underline"
                                            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                                            className="absolute inset-x-0 bottom-0 h-0.5 bg-primary rounded-full"
                                        />
                                    )}
                                    <span className="material-symbols-outlined text-[20px]">{t.icon}</span>
                                    <span>{t.label}</span>
                                    {!(t.id === 'opportunities' ? loading : postsLoading) && (
                                        <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${active ? 'bg-primary/10 text-primary' : 'bg-surface-container text-on-surface-variant'}`}>{t.count}</span>
                                    )}
                                </button>
                            )
                        })}
                    </div>

                    {tab === 'posts' ? (
                        postsLoading ? (
                            <div className="flex flex-col items-center justify-center py-24 gap-4 text-center fade-in">
                                <span className="material-symbols-outlined text-6xl text-outline animate-spin">progress_activity</span>
                            </div>
                        ) : postsError ? (
                            <div className="flex flex-col items-center justify-center py-24 gap-4 text-center fade-in">
                                <span className="material-symbols-outlined text-6xl text-error">cloud_off</span>
                                <p className="font-body-md text-body-md text-on-surface-variant max-w-sm">{postsError}</p>
                            </div>
                        ) : savedPosts.length === 0 ? (
                            <MotionEmptyState className="flex flex-col items-center justify-center py-24 gap-4 text-center">
                                <motion.span
                                    animate={{ y: [0, -6, 0] }}
                                    transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
                                    className="material-symbols-outlined text-6xl text-outline"
                                >bookmark</motion.span>
                                <h3 className="font-title-lg text-title-lg">
                                    {ar ? 'لا توجد منشورات محفوظة' : 'No saved posts yet'}
                                </h3>
                                <p className="font-body-md text-body-md text-on-surface-variant max-w-sm">
                                    {ar
                                        ? 'اضغط «حفظ» على أي إعلان في صفحة المنشورات وسيظهر هنا.'
                                        : 'Tap “Save” on any announcement in the posts page and it shows up here.'}
                                </p>
                                <Link
                                    className="mt-2 inline-flex items-center justify-center rounded-full px-6 py-3 font-label-md text-label-md transition-opacity hover:opacity-85"
                                    style={{ backgroundColor: 'var(--accent)', color: '#ffffff' }}
                                    to="/app/posts"
                                >
                                    {ar ? 'تصفح المنشورات' : 'Browse posts'}
                                </Link>
                            </MotionEmptyState>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 fade-in">
                                {savedPosts.map((post) => {
                                    const orgName = tr(ar ? post.org.ar : post.org.en)
                                    const title = tr(ar ? post.title.ar : post.title.en)
                                    return (
                                        <div key={post.id} className="flex flex-col bg-surface-container-lowest border border-outline-variant/30 rounded-xl overflow-hidden shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg">
                                            <div className="h-44 relative overflow-hidden bg-surface-container">
                                                {post.image ? (
                                                    <img className="w-full h-full object-cover" src={post.image} alt={title} loading="lazy" />
                                                ) : (
                                                    <div className="w-full h-full flex items-center justify-center">
                                                        <span className="material-symbols-outlined text-6xl text-outline">campaign</span>
                                                    </div>
                                                )}
                                                <span className={`absolute top-3 ${ar ? 'right-3' : 'left-3'} rounded-full border px-3 py-1 text-[11px] font-bold backdrop-blur bg-white/90 dark:bg-black/60 ${post.badge.color}`}>
                                                    {ar ? post.badge.ar : post.badge.en}
                                                </span>
                                            </div>
                                            <div className={`flex flex-1 flex-col gap-3 p-5 ${ar ? 'text-right' : ''}`}>
                                                <div className="flex items-center gap-2 text-xs text-on-surface-variant">
                                                    <span className="font-bold text-on-surface">{orgName}</span>
                                                    {post.verified && (
                                                        <span className="material-symbols-outlined text-primary text-[15px]" style={{ fontVariationSettings: '"FILL" 1' }}>verified</span>
                                                    )}
                                                    <span>•</span>
                                                    <span>{ar ? post.time.ar : post.time.en}</span>
                                                </div>
                                                <h3 className="font-title-md text-title-md line-clamp-2">{title}</h3>
                                                <p className="font-body-sm text-body-sm text-on-surface-variant line-clamp-3">
                                                    {tr(ar ? post.text.ar : post.text.en)}
                                                </p>
                                                <div className="mt-auto flex flex-col gap-2 pt-2 sm:flex-row sm:items-center sm:justify-center">
                                                    {post.attachedEvent ? (
                                                        <Link
                                                            to={`/app/opportunity?event=${post.attachedEvent.slug}`}
                                                            className="inline-flex items-center justify-center rounded-full px-4 py-2 font-label-md text-label-md hover:shadow-lg transition-all text-white"
                                                            style={{ backgroundColor: 'var(--accent)' }}
                                                        >
                                                            {ar ? 'الفرصة المرتبطة' : 'Linked opportunity'}
                                                        </Link>
                                                    ) : (
                                                        <Link
                                                            to="/app/posts"
                                                            className="inline-flex items-center justify-center rounded-full px-4 py-2 font-label-md text-label-md hover:shadow-lg transition-all text-white"
                                                            style={{ backgroundColor: 'var(--accent)' }}
                                                        >
                                                            {ar ? 'صفحة المنشورات' : 'Posts page'}
                                                        </Link>
                                                    )}
                                                    <button
                                                        type="button"
                                                        className="inline-flex items-center justify-center rounded-full border border-outline-variant px-4 py-2 text-on-surface font-label-md text-label-md hover:border-primary hover:text-primary hover:shadow-sm transition-all"
                                                        onClick={() => removePost(post.id)}
                                                    >
                                                        {ar ? 'إزالة من المحفوظات' : 'Remove from saved'}
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>
                        )
                    ) : loading ? (
                        <div className="flex flex-col items-center justify-center py-24 gap-4 text-center fade-in">
                            <span className="material-symbols-outlined text-6xl text-outline animate-spin">progress_activity</span>
                        </div>
                    ) : loadError ? (
                        <div className="flex flex-col items-center justify-center py-24 gap-4 text-center fade-in">
                            <span className="material-symbols-outlined text-6xl text-error">cloud_off</span>
                            <p className="font-body-md text-body-md text-on-surface-variant max-w-sm">{loadError}</p>
                        </div>
                    ) : items.length === 0 ? (
                        <MotionEmptyState className="flex flex-col items-center justify-center py-24 gap-4 text-center">
                            <motion.span
                                animate={{ y: [0, -6, 0] }}
                                transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
                                className="material-symbols-outlined text-6xl text-outline"
                            >bookmark</motion.span>
                            <h3 className="font-title-lg text-title-lg">
                                {ar ? 'لا توجد فرص محفوظة' : 'No saved opportunities yet'}
                            </h3>
                            <p className="font-body-md text-body-md text-on-surface-variant max-w-sm">
                                {ar
                                    ? 'احفظ فرصة أثناء التصفح وستنتظرك هنا حتى الموعد النهائي.'
                                    : 'Save an opportunity while you browse and it waits for you here until the deadline.'}
                            </p>
                            <Link
                                className="mt-2 inline-flex items-center justify-center rounded-full px-6 py-3 font-label-md text-label-md transition-opacity hover:opacity-85"
                                style={{ backgroundColor: 'var(--accent)', color: '#ffffff' }}
                                to="/app/explore"
                            >
                                {ar ? 'تصفح الفرص' : 'Browse opportunities'}
                            </Link>
                        </MotionEmptyState>
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 fade-in">
                            {items.map((item, idx) => (
                                <div 
                                    key={item.id} 
                                    className="ev-card spotlight row-animated bg-surface-container-lowest border border-outline-variant/30 rounded-xl overflow-hidden shadow-sm group cursor-pointer transition-all duration-300 hover:-translate-y-1 hover:shadow-lg"
                                    style={{ '--stagger-idx': idx }}
                                >
                                    <div className="h-56 relative overflow-hidden">
                                        {item.img ? (
                                            <img
                                                className="ev-card-img w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                                                src={item.img}
                                                alt={ar ? item.title.ar : item.title.en}
                                                loading="lazy"
                                                onError={(e) => {
                                                    if (!item.fallbackImg || e.currentTarget.dataset.fallbackApplied) return
                                                    e.currentTarget.dataset.fallbackApplied = '1'
                                                    e.currentTarget.src = item.fallbackImg
                                                }}
                                            />
                                        ) : (
                                            <div className={`w-full h-full ${item.bgClass} flex items-center justify-center`}>
                                                <span className={`material-symbols-outlined ${item.iconColor} text-6xl transition-transform duration-300 group-hover:scale-110`}>{item.icon}</span>
                                            </div>
                                        )}
                                        <div className={`absolute top-3 ${ar ? 'left-3' : 'right-3'} rounded-full bg-primary/95 text-white px-3 py-1 font-label-sm text-label-sm uppercase`}>
                                            {ar ? 'محفوظ' : 'Saved'}
                                        </div>
                                    </div>
                                    <div className="p-5 space-y-4">
                                        <h3 className={`font-title-md text-title-md line-clamp-2 ${ar ? 'text-right' : ''}`}>
                                            {tr(ar ? item.title.ar : item.title.en)}
                                        </h3>
                                        <p className={`font-body-sm text-body-sm text-on-surface-variant ${ar ? 'text-right' : ''}`}>
                                            {[tr(item.cardEn?.org), tr(item.cardEn?.location)].filter(Boolean).join(' · ') || (ar ? item.sub.ar : item.sub.en)}
                                        </p>
                                        <div className={`flex flex-wrap gap-2`}>
                                            {item.tags.map((tag, i) => (
                                                <span key={i} className={`rounded-full px-3 py-1 font-label-sm text-label-sm uppercase ${tag.cls}`}>
                                                    {ar ? tag.label.ar : tag.label.en}
                                                </span>
                                            ))}
                                        </div>
                                        <div className={`flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-center`}>
                                            <button
                                                type="button"
                                                className="inline-flex items-center justify-center rounded-full px-4 py-2 font-label-md text-label-md hover:shadow-lg transition-all text-white cursor-pointer"
                                                style={{ backgroundColor: 'var(--accent)' }}
                                                onClick={() => openItem(item)}
                                            >
                                                {ar ? 'اذهب للفرصة' : 'Go to opportunity'}
                                            </button>
                                            <button
                                                className="inline-flex items-center justify-center rounded-full border border-outline-variant px-4 py-2 text-on-surface font-label-md text-label-md hover:border-primary hover:text-primary hover:shadow-sm transition-all"
                                                onClick={() => removeItem(item.id)}
                                            >
                                                {ar ? 'إزالة من المحفوظات' : 'Remove from saved'}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </main>
            </div>
        </>
    )
}
