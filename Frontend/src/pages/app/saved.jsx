import AppFooter from '../../components/app/AppFooter'
import AppPageHead from '../../components/app/AppPageHead'
import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLanguage } from '../../hooks/useLanguage'
import { eventService } from '../../services/user/eventService.js'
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
        img: ev.cover_image || null,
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

    // GET /my/saved-opportunities
    useEffect(() => {
        let alive = true
        fetchAllPages(eventService.savedOpportunities)
            .then(({ items: rows }) => { if (alive) setItems(rows.filter((r) => r.event).map(savedToItem)) })
            .catch((err) => { if (alive) setLoadError(apiErrorMessage(err, false)) })
            .finally(() => { if (alive) setLoading(false) })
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
                    <div className={`mb-6 flex items-center gap-3 text-label-md ${ar ? 'flex-row-reverse' : ''}`}>
                        <Link
                            className={`inline-flex items-center gap-2 rounded-full px-3 py-2 text-on-surface-variant hover:bg-surface-container-high transition-colors ${ar ? 'flex-row-reverse' : ''}`}
                            to="/app/profile"
                        >
                            <span className="material-symbols-outlined" style={{ transform: ar ? 'scaleX(-1)' : 'none' }}>arrow_back</span>
                            <span>{ar ? 'العودة للملف الشخصي' : 'Back to profile'}</span>
                        </Link>
                    </div>

                    {/* Breadcrumb */}
                    <div className={`mb-6 flex items-center gap-2 text-label-md ${ar ? 'flex-row-reverse' : ''}`}>
                        <Link className="text-on-surface-variant hover:text-primary transition-colors" to="/app/profile">
                            {ar ? 'الملف الشخصي' : 'Profile'}
                        </Link>
                        <span className="text-outline">/</span>
                        <span>{ar ? 'المحفوظات' : 'Saved'}</span>
                    </div>

                    {/* Header */}
                    <div className={`mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between ${ar ? 'md:flex-row-reverse' : ''}`}>
                        <div className={ar ? 'text-right' : ''}>
                            <h1 className="font-headline-lg text-headline-lg">
                                {ar ? 'الفرص المحفوظة' : 'Saved opportunities'}
                            </h1>
                            <p className="mt-1 text-on-surface-variant font-body-md text-body-md">
                                {ar
                                    ? 'مسابقاتك وفرصك المحفوظة مخزّنة هنا للوصول السريع.'
                                    : 'Your saved competitions and opportunities are stored here for quick access.'}
                            </p>
                        </div>
                        <button
                            className="rounded-full px-6 py-3 font-label-md text-label-md transition-opacity hover:opacity-85 shrink-0"
                            style={{ backgroundColor: 'var(--accent)', color: '#ffffff' }}
                        >
                            {ar ? 'إدارة العناصر المحفوظة' : 'Manage saved items'}
                        </button>
                    </div>

                    {/* Cards or Empty state */}
                    {loading ? (
                        <div className="flex flex-col items-center justify-center py-24 gap-4 text-center fade-in">
                            <span className="material-symbols-outlined text-6xl text-outline animate-spin">progress_activity</span>
                        </div>
                    ) : loadError ? (
                        <div className="flex flex-col items-center justify-center py-24 gap-4 text-center fade-in">
                            <span className="material-symbols-outlined text-6xl text-error">cloud_off</span>
                            <p className="font-body-md text-body-md text-on-surface-variant max-w-sm">{loadError}</p>
                        </div>
                    ) : items.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-24 gap-4 text-center fade-in">
                            <span className="material-symbols-outlined text-6xl text-outline">bookmark</span>
                            <h3 className="font-title-lg text-title-lg">
                                {ar ? 'لا يوجد شيء محفوظ بعد' : 'Nothing saved yet'}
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
                        </div>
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
                                            />
                                        ) : (
                                            <div className={`w-full h-full ${item.bgClass} flex items-center justify-center`}>
                                                <span className={`material-symbols-outlined ${item.iconColor} text-6xl transition-transform duration-300 group-hover:scale-110`}>{item.icon}</span>
                                            </div>
                                        )}
                                        <div
                                            className={`absolute top-3 ${ar ? 'right-3' : 'left-3'} rounded-full text-white px-3 py-1 font-label-sm text-label-sm uppercase ${item.catColor.startsWith('#') ? '' : item.catColor}`}
                                            style={item.catColor.startsWith('#') ? { backgroundColor: item.catColor } : {}}
                                        >
                                            {ar ? item.cat.ar : item.cat.en}
                                        </div>
                                        <div className={`absolute top-3 ${ar ? 'left-3' : 'right-3'} rounded-full bg-primary/95 text-white px-3 py-1 font-label-sm text-label-sm uppercase`}>
                                            {ar ? 'محفوظ' : 'Saved'}
                                        </div>
                                    </div>
                                    <div className="p-5 space-y-4">
                                        <h3 className={`font-title-md text-title-md line-clamp-2 ${ar ? 'text-right' : ''}`}>
                                            {ar ? item.title.ar : item.title.en}
                                        </h3>
                                        <p className={`font-body-sm text-body-sm text-on-surface-variant ${ar ? 'text-right' : ''}`}>
                                            {ar ? item.sub.ar : item.sub.en}
                                        </p>
                                        <div className={`flex flex-wrap gap-2 ${ar ? 'flex-row-reverse' : ''}`}>
                                            {item.tags.map((tag, i) => (
                                                <span key={i} className={`rounded-full px-3 py-1 font-label-sm text-label-sm uppercase ${tag.cls}`}>
                                                    {ar ? tag.label.ar : tag.label.en}
                                                </span>
                                            ))}
                                        </div>
                                        <div className={`flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-center ${ar ? 'sm:flex-row-reverse' : ''}`}>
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
                <AppFooter />
            </div>
        </>
    )
}
