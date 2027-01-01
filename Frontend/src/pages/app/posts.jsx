import { motion } from 'framer-motion'
import AppPageHead from '../../components/app/AppPageHead'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useLanguage } from '../../hooks/useLanguage'
import { useAutoTranslate } from '../../hooks/useAutoTranslate'
import { postService } from '../../services/user/postService.js'
import { rafeeqService } from '../../services/rafeeqService.js'
import { POST_TYPES, mergePostMatchMeta, postToView } from './postsApi.js'
import { apiErrorMessage, toastApiError } from './studentApi.js'

const PAGE_SIZE = 3

export default function Posts() {
    const { language } = useLanguage()
    const ar = language === 'ar'

    const [posts, setPosts] = useState([])
    const [matchedPosts, setMatchedPosts] = useState(null)
    const [matchRawPosts, setMatchRawPosts] = useState([])
    const [sameFieldOnly, setSameFieldOnly] = useState(false)
    const [totalPages, setTotalPages] = useState(1)
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState('')
    const [searchQuery, setSearchQuery] = useState('')
    const [debouncedSearch, setDebouncedSearch] = useState('')
    const [selectedType, setSelectedType] = useState('all')
    const [savingIds, setSavingIds] = useState(new Set())
    const [expandedIds, setExpandedIds] = useState(new Set())
    const [copyToast, setCopyToast] = useState(false)
    const [page, setPage] = useState(1)

    // ?organization={slug}&name={name} — opened from an organization's profile: show only its posts.
    const [searchParams, setSearchParams] = useSearchParams()
    const orgSlug = searchParams.get('organization') || ''
    const orgName = searchParams.get('name') || orgSlug
    const clearOrg = () => { setSearchParams({}); setPage(1) }
    // ?post={id} — a shared post link: show only that post (GET /posts/{id}).
    const sharedPostId = searchParams.get('post') || ''

    const CATEGORIES = [
        { id: 'all', label: { en: 'All Updates', ar: 'جميع الإعلانات' } },
        { id: 'opportunity', label: { en: 'Competitions & Events', ar: 'المسابقات والفعاليات' } },
        { id: 'reminder', label: { en: 'Deadlines & Alerts', ar: 'المواعيد والتنبيهات' } },
        { id: 'results', label: { en: 'Results & Awards', ar: 'النتائج والتكريم' } },
        { id: 'announcement', label: { en: 'General News', ar: 'أخبار عامة' } },
    ]

    // Wait for the student to stop typing before asking the server.
    useEffect(() => {
        const timer = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 350)
        return () => clearTimeout(timer)
    }, [searchQuery])

    // Load personalized CV/profile field matching for posts.
    useEffect(() => {
        let alive = true
        rafeeqService.getMatchedFeed(ar ? 'ar' : 'en').then((feed) => {
            if (!alive || !feed) return
            const raw = Array.isArray(feed.posts) ? feed.posts : []
            setMatchRawPosts(raw)
            const viewed = raw.map(postToView)
            setMatchedPosts(viewed)
            const hasSameField = viewed.some((p) => p.sameField)
            if (!sharedPostId && !orgSlug && feed.profile_analysis?.has_signal && hasSameField) {
                setSameFieldOnly(true)
                setPage(1)
            }
        })
        return () => { alive = false }
    }, [ar, sharedPostId, orgSlug])

    // GET /posts — type, search, organization and page are filtered on the server.
    useEffect(() => {
        let alive = true
        setLoading(true)
        setLoadError('')
        const request = sharedPostId
            ? postService.show(sharedPostId).then((res) => ({ data: res?.data ? [res.data] : [], meta: { last_page: 1 } }))
            : postService.list({
                type: selectedType === 'all' ? undefined : POST_TYPES[selectedType]?.api,
                search: debouncedSearch || undefined,
                organization: orgSlug || undefined,
                page,
                per_page: PAGE_SIZE,
            })
        request
            .then((res) => {
                if (!alive) return
                setPosts((res?.data || []).map(postToView))
                setTotalPages(Math.max(1, res?.meta?.last_page || 1))
            })
            .catch((err) => { if (alive) setLoadError(apiErrorMessage(err, ar)) })
            .finally(() => { if (alive) setLoading(false) })
        return () => { alive = false }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedType, debouncedSearch, orgSlug, sharedPostId, page])

    const useAiRankedFeed = !sharedPostId && Array.isArray(matchedPosts) && matchedPosts.length > 0
    const allTypeAndOrgMatched = useAiRankedFeed
        ? matchedPosts.filter((p) => {
            if (orgSlug && p.orgSlug !== orgSlug) return false
            if (selectedType !== 'all' && p.type !== selectedType) return false
            if (debouncedSearch) {
                const q = debouncedSearch.toLowerCase()
                const hay = `${p.title.en} ${p.text.en} ${p.org.en} ${p.attachedEvent?.title?.en || ''}`.toLowerCase()
                if (!hay.includes(q)) return false
            }
            return true
        })
        : []
    const filteredMatchedPosts = sameFieldOnly && !debouncedSearch
        ? allTypeAndOrgMatched.filter((p) => p.sameField)
        : allTypeAndOrgMatched

    const effectiveTotalPages = useAiRankedFeed
        ? Math.max(1, Math.ceil(filteredMatchedPosts.length / PAGE_SIZE))
        : totalPages
    const safePage = Math.min(page, effectiveTotalPages)
    const pagePosts = useAiRankedFeed
        ? filteredMatchedPosts.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
        : mergePostMatchMeta(posts, matchRawPosts)
    const tr = useAutoTranslate(
        pagePosts.flatMap((p) => [
            typeof p.org === 'object' ? p.org.en : p.org,
            p.title?.en,
            p.text?.en,
            p.details?.en,
            p.attachedEvent?.title?.en,
            p.attachedEvent?.prize?.en,
        ]),
        language,
    )
    const goToPage = (n) => {
        setPage(n)
        window.scrollTo({ top: 0, behavior: 'smooth' })
    }

    const toggleExpand = (id) => {
        setExpandedIds(prev => {
            const next = new Set(prev)
            if (next.has(id)) next.delete(id)
            else next.add(id)
            return next
        })
    }

    // POST / DELETE /posts/{id}/save
    const toggleSave = async (post) => {
        if (savingIds.has(post.id)) return
        setSavingIds(prev => new Set(prev).add(post.id))
        const wasSaved = post.isSaved
        try {
            if (wasSaved) await postService.unsave(post.id)
            else await postService.save(post.id)
            setPosts(prev => prev.map(p => (p.id === post.id ? { ...p, isSaved: !wasSaved } : p)))
            setMatchedPosts(prev => Array.isArray(prev) ? prev.map(p => (p.id === post.id ? { ...p, isSaved: !wasSaved } : p)) : prev)
        } catch (err) {
            toastApiError(err, ar)
        } finally {
            setSavingIds(prev => {
                const next = new Set(prev)
                next.delete(post.id)
                return next
            })
        }
    }

    const handleShare = (post) => {
        const orgName = typeof post.org === 'object' ? (ar ? post.org.ar : post.org.en) : post.org
        const text = `${ar ? post.title.ar : post.title.en} - ${orgName} | Eventify`
        if (navigator.clipboard) {
            // The link opens this post on its own (?post={id}).
            const link = `${window.location.origin}/app/posts?post=${encodeURIComponent(post.id)}`
            navigator.clipboard.writeText(`${text}\n${link}`)
            setCopyToast(true)
            setTimeout(() => setCopyToast(false), 2500)
        }
    }

    return (
        <>
            <AppPageHead title={ar ? 'أخبار وإعلانات المنظمين | EVENTIFY' : 'Organizers Announcements | EVENTIFY'} />

            {/* Toast feedback */}
            {copyToast && (
                <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[9999] flex items-center gap-2 px-5 py-3 rounded-full bg-slate-900 text-white shadow-xl text-sm font-medium animate-fadeIn">
                    <span className="material-symbols-outlined text-emerald-400 text-base">check_circle</span>
                    <span>{ar ? 'تم نسخ رابط الإعلان بنجاح!' : 'Announcement link copied!'}</span>
                </div>
            )}

            <main
                className="pt-24 pb-16 px-container-margin-mobile md:px-container-margin-desktop max-w-[1000px] mx-auto flex flex-col gap-6"
                dir={ar ? 'rtl' : 'ltr'}
            >
                {/* Page Header (same pattern as Explore / other app pages) */}
                <div className="space-y-6">
                    <div className="space-y-1.5">
                        <div className="flex items-center gap-2 text-primary font-bold text-xs uppercase tracking-wider">
                            <span className="material-symbols-outlined text-base">campaign</span>
                            <span>{ar ? 'المركز الإخباري الموثّق' : 'Official Newsroom'}</span>
                        </div>
                        <h1 className="font-headline-lg text-headline-lg">
                            {ar ? 'أخبار وإعلانات المنظمين' : 'Organizers Announcements'}
                        </h1>
                    </div>

                    {/* Main Search Input */}
                    <div className="w-full relative">
                        <span className={`material-symbols-outlined absolute ${ar ? 'right-5' : 'left-5'} top-1/2 -translate-y-1/2 text-outline`}>
                            search
                        </span>
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => { setSearchQuery(e.target.value); setPage(1) }}
                            placeholder={ar ? 'ابحث في الإعلانات أو الجهات…' : 'Search news or organizations…'}
                            className={`w-full ${ar ? 'pr-14 pl-4 text-right' : 'pl-14 pr-4 text-left'} py-4 bg-surface border border-outline-variant shadow-sm rounded-2xl focus:ring-2 focus:ring-primary focus:border-primary transition-all font-body-md text-body-md outline-none`}
                            dir={ar ? 'rtl' : 'ltr'}
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                onClick={() => { setSearchQuery(''); setPage(1) }}
                                className={`absolute ${ar ? 'left-5' : 'right-5'} top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface`}
                            >
                                <span className="material-symbols-outlined text-base">close</span>
                            </button>
                        )}
                    </div>
                </div>

                {/* A shared post link: only that post is shown */}
                {sharedPostId && (
                    <div className="flex items-center gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/30">
                            <span className="material-symbols-outlined text-base">link</span>
                            <span>{ar ? 'منشور تمت مشاركته' : 'Shared post'}</span>
                            <button
                                type="button"
                                onClick={clearOrg}
                                className="inline-flex hover:opacity-70"
                                aria-label={ar ? 'عرض كل المنشورات' : 'Show all posts'}
                            >
                                <span className="material-symbols-outlined text-base">close</span>
                            </button>
                        </span>
                    </div>
                )}

                {/* Organization filter (from an organization's profile) */}
                {orgSlug && (
                    <div className="flex items-center gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/30">
                            <span className="material-symbols-outlined text-base">apartment</span>
                            <span>{ar ? 'منشورات:' : 'Posts by:'} <bdi>{orgName}</bdi></span>
                            <button
                                type="button"
                                onClick={clearOrg}
                                className="inline-flex hover:opacity-70"
                                aria-label={ar ? 'عرض منشورات كل المنظمات' : 'Show posts from all organizations'}
                            >
                                <span className="material-symbols-outlined text-base">close</span>
                            </button>
                        </span>
                    </div>
                )}

                {/* Filter Categories Pills */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                    {CATEGORIES.map(cat => {
                        const active = selectedType === cat.id
                        return (
                            <button
                                key={cat.id}
                                type="button"
                                onClick={() => { setSelectedType(cat.id); setPage(1) }}
                                className={`relative px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-colors border ${
                                    active
                                        ? 'text-white border-transparent'
                                        : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant/40 hover:border-outline-variant hover:bg-surface-container-low'
                                }`}
                            >
                                {active && (
                                    <motion.span
                                        layoutId="posts-category-pill"
                                        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                                        className="absolute inset-0 rounded-full bg-primary shadow-sm shadow-primary/25 z-0"
                                    />
                                )}
                                <span className="relative z-10">{ar ? cat.label.ar : cat.label.en}</span>
                            </button>
                        )
                    })}
                </div>

                {/* Announcements Feed */}
                <div className="space-y-5">
                    {loading ? (
                        <div className="flex justify-center py-16">
                            <span className="material-symbols-outlined text-4xl text-outline animate-spin">progress_activity</span>
                        </div>
                    ) : loadError ? (
                        <div className="text-center py-16 bg-surface-container-lowest rounded-3xl border border-dashed border-outline-variant/60 p-8 space-y-3">
                            <span className="material-symbols-outlined text-4xl text-error">cloud_off</span>
                            <p className="text-sm text-on-surface-variant max-w-sm mx-auto">{loadError}</p>
                        </div>
                    ) : pagePosts.length === 0 ? (
                        <div className="text-center py-16 bg-surface-container-lowest rounded-3xl border border-dashed border-outline-variant/60 p-8 space-y-3">
                            <span className="material-symbols-outlined text-4xl text-outline">search_off</span>
                            <h3 className="font-bold text-on-surface text-base">
                                {ar ? 'لا توجد إعلانات مطابقة' : 'No announcements found'}
                            </h3>
                            <p className="text-xs text-on-surface-variant max-w-sm mx-auto">
                                {debouncedSearch || selectedType !== 'all'
                                    ? (ar ? 'جرب البحث بكلمات أخرى أو اختر تصنيفاً مختلفاً من شريط الفلاتر أعلاه.' : 'Try adjusting your search query or select another category.')
                                    : (ar ? 'لم تنشر المنظمات أي إعلانات بعد.' : 'Organizations have not posted anything yet.')}
                            </p>
                        </div>
                    ) : (
                        pagePosts.map((post) => {
                            const isSaved = post.isSaved
                            const isExpanded = expandedIds.has(post.id)

                            return (
                                <article
                                    key={post.id}
                                    className="bg-surface-container-lowest rounded-3xl border border-outline-variant/40 p-6 sm:p-7 shadow-sm hover:border-outline-variant hover:shadow-md transition-all duration-200 space-y-4"
                                >
                                    {/* Header: Organization Identity + Badge + Timestamp */}
                                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                                        <div className="flex items-center gap-3.5 min-w-0">
                                            {/* Organization Avatar */}
                                            {(() => {
                                                const orgName = tr(typeof post.org === 'object' ? (ar ? post.org.ar : post.org.en) : post.org)
                                                return (
                                                    <>
                                                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary/15 to-primary/5 border border-primary/20 flex items-center justify-center font-bold text-primary text-base shrink-0 shadow-inner overflow-hidden">
                                                            {post.orgLogo
                                                                ? <img src={post.orgLogo} alt="" loading="lazy" className="w-full h-full object-cover" />
                                                                : orgName.substring(0, 2).toUpperCase()}
                                                        </div>

                                                        <div>
                                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                                <span className="font-bold text-on-surface text-base hover:text-primary transition-colors cursor-default">
                                                                    {orgName}
                                                                </span>
                                                                {post.verified && (
                                                                    <span
                                                                        className="material-symbols-outlined text-primary text-[17px] shrink-0"
                                                                        title={ar ? 'منظمة موثّقة رسمياً' : 'Verified Organization'}
                                                                        style={{ fontVariationSettings: '"FILL" 1' }}
                                                                    >
                                                                        verified
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div className="flex items-center gap-2 text-xs text-on-surface-variant/80 mt-0.5">
                                                                {post.orgType && (
                                                                    <>
                                                                        <span>{ar ? post.orgType.ar : post.orgType.en}</span>
                                                                        <span>•</span>
                                                                    </>
                                                                )}
                                                                <span>{ar ? post.time.ar : post.time.en}</span>
                                                            </div>
                                                        </div>
                                                    </>
                                                )
                                            })()}
                                        </div>

                                        {/* Announcement Category Badge */}
                                        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                                            <span className={`px-3 py-1 rounded-full text-[11px] font-bold border ${post.badge.color}`}>
                                                {ar ? post.badge.ar : post.badge.en}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Announcement Title & Content */}
                                    <div className="space-y-2">
                                        <h2 className="text-base sm:text-lg font-bold text-on-surface leading-snug">
                                            {tr(ar ? post.title.ar : post.title.en)}
                                        </h2>
                                        <p className="text-sm text-on-surface-variant leading-relaxed font-normal">
                                            {tr(ar ? post.text.ar : post.text.en)}
                                        </p>
                                        {post.details && isExpanded && (
                                            <p className="text-sm text-on-surface-variant/90 leading-relaxed pt-2 border-t border-outline-variant/30 animate-fadeIn">
                                                {tr(ar ? post.details.ar : post.details.en)}
                                            </p>
                                        )}
                                    </div>

                                    {/* Attached Poster / Image */}
                                    {post.image && (
                                        <div className="overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-low max-h-[380px] sm:max-h-[440px] shadow-sm">
                                            <img
                                                src={post.image}
                                                alt={ar ? post.title.ar : post.title.en}
                                                className="w-full h-full max-h-[380px] sm:max-h-[440px] object-cover hover:scale-[1.01] transition-transform duration-300"
                                                loading="lazy"
                                            />
                                        </div>
                                    )}

                                    {/* Attached Event Card (if connected to an opportunity) */}
                                    {post.attachedEvent && (
                                        <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/40 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                            <div className="space-y-1">
                                                <div className="flex items-center gap-1.5 text-xs font-bold text-primary">
                                                    <span className="material-symbols-outlined text-sm">link</span>
                                                    <span>{ar ? 'الفرصة المرتبطة بهذا الإعلان:' : 'Linked Opportunity:'}</span>
                                                </div>
                                                <h4 className="font-bold text-sm text-on-surface">
                                                    {tr(ar ? post.attachedEvent.title.ar : post.attachedEvent.title.en)}
                                                </h4>
                                                {(post.attachedEvent.date || post.attachedEvent.prize) && (
                                                    <div className="flex items-center gap-3 text-xs text-on-surface-variant">
                                                        {post.attachedEvent.date && <span>📅 {ar ? post.attachedEvent.date.ar : post.attachedEvent.date.en}</span>}
                                                        {post.attachedEvent.prize && <span>🎁 {tr(ar ? post.attachedEvent.prize.ar : post.attachedEvent.prize.en)}</span>}
                                                    </div>
                                                )}
                                            </div>

                                            <Link
                                                to={`/app/opportunity?event=${post.attachedEvent.slug}`}
                                                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary/90 active:scale-95 transition-all shrink-0 shadow-sm"
                                            >
                                                <span>{ar ? 'الانتقال للتسجيل' : 'View & Register'}</span>
                                                <span className="material-symbols-outlined text-sm">
                                                    {ar ? 'arrow_back' : 'arrow_forward'}
                                                </span>
                                            </Link>
                                        </div>
                                    )}

                                    {/* Action Bar Footer */}
                                    <div className="flex items-center justify-between pt-3 border-t border-outline-variant/30 text-xs text-on-surface-variant">
                                        <div>
                                            {post.details && (
                                                <button
                                                    type="button"
                                                    onClick={() => toggleExpand(post.id)}
                                                    className="font-bold text-primary hover:underline inline-flex items-center gap-1"
                                                >
                                                    <span>{isExpanded ? (ar ? 'عرض أقل' : 'Show less') : (ar ? 'قراءة تفاصيل إضافية' : 'Read details')}</span>
                                                    <span className="material-symbols-outlined text-sm">
                                                        {isExpanded ? 'expand_less' : 'expand_more'}
                                                    </span>
                                                </button>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-2">
                                            {/* Share Button */}
                                            <button
                                                type="button"
                                                onClick={() => handleShare(post)}
                                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg hover:bg-surface-container-high transition-colors text-on-surface-variant font-medium"
                                                title={ar ? 'مشاركة الإعلان' : 'Share announcement'}
                                            >
                                                <span className="material-symbols-outlined text-base">share</span>
                                                <span>{ar ? 'مشاركة' : 'Share'}</span>
                                            </button>

                                            {/* Bookmark / Save Button */}
                                            <button
                                                type="button"
                                                onClick={() => toggleSave(post)}
                                                disabled={savingIds.has(post.id)}
                                                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors font-medium ${
                                                    isSaved
                                                        ? 'text-primary bg-primary/10'
                                                        : 'hover:bg-surface-container-high text-on-surface-variant'
                                                }`}
                                                title={ar ? 'حفظ في المفضلة' : 'Save for later'}
                                            >
                                                <span
                                                    className="material-symbols-outlined text-base"
                                                    style={{ fontVariationSettings: isSaved ? '"FILL" 1' : '"FILL" 0' }}
                                                >
                                                    bookmark
                                                </span>
                                                <span>{isSaved ? (ar ? 'تم الحفظ' : 'Saved') : (ar ? 'حفظ' : 'Save')}</span>
                                            </button>
                                        </div>
                                    </div>
                                </article>
                            )
                        })
                    )}
                </div>

                {/* Page numbers */}
                {!loading && !loadError && effectiveTotalPages > 1 && (
                    <nav className="flex items-center justify-center gap-1.5 pt-2" aria-label={ar ? 'صفحات الإعلانات' : 'Announcement pages'}>
                        <button
                            type="button"
                            onClick={() => goToPage(safePage - 1)}
                            disabled={safePage === 1}
                            className="w-9 h-9 rounded-full border border-outline-variant/40 text-on-surface-variant flex items-center justify-center hover:bg-surface-container-low disabled:opacity-40 disabled:pointer-events-none"
                            aria-label={ar ? 'الصفحة السابقة' : 'Previous page'}
                        >
                            <span className="material-symbols-outlined text-base rtl:rotate-180">chevron_left</span>
                        </button>
                        {Array.from({ length: effectiveTotalPages }, (_, i) => i + 1).map(n => (
                            <button
                                key={n}
                                type="button"
                                onClick={() => goToPage(n)}
                                aria-current={n === safePage ? 'page' : undefined}
                                className={`w-9 h-9 rounded-full text-xs font-bold transition-colors border ${
                                    n === safePage
                                        ? 'bg-primary text-white border-primary shadow-sm shadow-primary/25'
                                        : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant/40 hover:bg-surface-container-low'
                                }`}
                            >
                                {n}
                            </button>
                        ))}
                        <button
                            type="button"
                            onClick={() => goToPage(safePage + 1)}
                            disabled={safePage === effectiveTotalPages}
                            className="w-9 h-9 rounded-full border border-outline-variant/40 text-on-surface-variant flex items-center justify-center hover:bg-surface-container-low disabled:opacity-40 disabled:pointer-events-none"
                            aria-label={ar ? 'الصفحة التالية' : 'Next page'}
                        >
                            <span className="material-symbols-outlined text-base rtl:rotate-180">chevron_right</span>
                        </button>
                    </nav>
                )}
            </main>
        </>
    )
}
