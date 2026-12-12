import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import AppFooter from '../../components/app/AppFooter'
import AppPageHead from '../../components/app/AppPageHead'
import OrgProfileView from '../../components/org/OrgProfileView'
import { sortPrograms } from '../../components/org/programOrder.js'
import '../../styles/org/org-profile.css'
import { useLanguage } from '../../hooks/useLanguage'
import { eventService } from '../../services/user/eventService.js'
import { fetchAllPages, opportunityUrl, typeMeta } from './studentApi.js'

// A student's view of an organization profile: the same look as /org/profile,
// but every program tile opens its opportunity.
// Data today: the organization's published events from GET /events (each one
// carries organization { id, name, slug, logo }). The about / type / contact
// fields fill in once a public GET /organizations/{slug} exists.

export default function OrganizationProfile() {
    const { slug } = useParams()
    const navigate = useNavigate()
    const { language, isRtl } = useLanguage()
    const ar = Boolean(isRtl || language?.startsWith('ar'))
    const t = (arText, enText) => (ar ? arText : enText)

    // Result tagged with the slug it belongs to, so switching organizations shows loading again.
    const [loaded, setLoaded] = useState({ slug: null, events: null, failed: false })
    const events = loaded.slug === slug ? loaded.events : null // null while loading
    const failed = loaded.slug === slug && loaded.failed

    useEffect(() => {
        let alive = true
        fetchAllPages(eventService.list)
            .then(({ items }) => { if (alive) setLoaded({ slug, events: items.filter(ev => ev.organization?.slug === slug), failed: false }) })
            .catch(() => { if (alive) setLoaded({ slug, events: [], failed: true }) })
        return () => { alive = false }
    }, [slug])

    const orgInfo = events?.[0]?.organization || null
    const notFound = events !== null && !orgInfo

    // Live first, then upcoming, then ended (see programOrder.js).
    const programs = events === null ? null : sortPrograms(events, ev => ({ status: ev.display_status, start: ev.start_date, end: ev.end_date, name: ev.title })).map(ev => {
        const typeLabel = typeMeta(ev.type).label[ar ? 'ar' : 'en']
        return {
            key: ev.slug,
            name: ev.title,
            meta: [ar ? typeLabel : typeLabel.charAt(0) + typeLabel.slice(1).toLowerCase(), ev.location].filter(Boolean).join(' · '),
            type: ev.type,
            href: opportunityUrl(ev.slug),
        }
    })

    const liveCount = events === null ? null : events.filter(ev => ev.display_status === 'live').length
    const acceptedTotal = events === null ? null : events.reduce((sum, ev) => sum + (Number(ev.approved_count) || 0), 0)

    return (
        <>
            <AppPageHead title={`${orgInfo?.name || t('ملف المنظمة', 'Organization')} | EVENTIFY`} />
            <div className="min-h-screen" dir={ar ? 'rtl' : 'ltr'}>
                <main className="mx-auto w-full max-w-6xl px-4 py-8 pb-24 md:px-12 lg:pb-8">
                    {/* Back */}
                    <div className="mb-6">
                        <button
                            type="button"
                            className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-label-md text-on-surface-variant hover:bg-surface-container-high transition-colors"
                            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/app/explore'))}
                        >
                            <span className="material-symbols-outlined" style={{ transform: ar ? 'scaleX(-1)' : 'none' }}>arrow_back</span>
                            <span>{t('رجوع', 'Back')}</span>
                        </button>
                    </div>

                    {events === null && (
                        <div className="flex flex-col items-center justify-center py-24 gap-3 text-center text-on-surface-variant">
                            <span className="material-symbols-outlined text-5xl animate-spin">progress_activity</span>
                            <p>{t('جارٍ تحميل ملف المنظمة...', 'Loading organization profile...')}</p>
                        </div>
                    )}

                    {notFound && (
                        <div className="flex flex-col items-center justify-center py-24 gap-4 text-center fade-in">
                            <span className="material-symbols-outlined text-6xl text-outline">{failed ? 'cloud_off' : 'domain_disabled'}</span>
                            <h1 className="font-title-lg text-title-lg">
                                {failed ? t('تعذّر تحميل ملف المنظمة', 'Could not load this organization') : t('لم نجد هذه المنظمة', 'Organization not found')}
                            </h1>
                            <p className="font-body-md text-body-md text-on-surface-variant max-w-sm">
                                {failed
                                    ? t('تحقق من اتصالك وحاول مرة أخرى.', 'Check your connection and try again.')
                                    : t('قد لا تملك هذه المنظمة فرصاً منشورة حالياً.', 'This organization may have no published opportunities right now.')}
                            </p>
                            <Link
                                className="mt-2 inline-flex items-center justify-center rounded-full px-6 py-3 font-label-md text-label-md transition-opacity hover:opacity-85"
                                style={{ backgroundColor: 'var(--accent)', color: '#ffffff' }}
                                to="/app/explore"
                            >
                                {t('استكشف الفرص', 'Explore opportunities')}
                            </Link>
                        </div>
                    )}

                    {orgInfo && (
                        <OrgProfileView
                            ar={ar}
                            org={{ name: orgInfo.name, logo: orgInfo.logo }}
                            stats={[
                                { icon: 'rocket_launch', value: liveCount, label: t('البرامج النشطة', 'Active programs') },
                                { icon: 'event_available', value: events.length, label: t('البرامج المنشورة', 'Published programs') },
                                { icon: 'how_to_reg', value: acceptedTotal, label: t('المشاركون المقبولون', 'Accepted participants') },
                            ]}
                            programs={programs}
                        />
                    )}
                </main>
                <AppFooter />
            </div>
        </>
    )
}
