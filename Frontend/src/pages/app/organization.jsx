import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import AppPageHead from '../../components/app/AppPageHead'
import OrgProfileView from '../../components/org/OrgProfileView'
import { sortPrograms } from '../../components/org/programOrder.js'
import '../../styles/org/org-profile.css'
import { useLanguage } from '../../hooks/useLanguage'
import { useAutoTranslate } from '../../hooks/useAutoTranslate'
import { organizationService } from '../../services/user/organizationService.js'
import { ammanYear } from '../../utils/dateTime'
import { opportunityUrl, typeMeta } from './studentApi.js'

// A student's view of an organization profile: the same look as /org/profile,
// but every program tile opens its opportunity.
// Data: GET /organizations/{slug} — the organization's public details and its published events;
// Its posts: a link to the posts page filtered on this organization (/app/posts?organization={slug}).
// Its email and phone are private, so the page shows no work email.

const ORG_TYPE_AR = { University: 'جامعة', Company: 'شركة', NGO: 'منظمة غير ربحية', Government: 'جهة حكومية', Startup: 'شركة ناشئة', Other: 'أخرى' }

export default function OrganizationProfile() {
    const { slug } = useParams()
    const navigate = useNavigate()
    const { language, isRtl } = useLanguage()
    const ar = Boolean(isRtl || language?.startsWith('ar'))
    const t = (arText, enText) => (ar ? arText : enText)

    // Result tagged with the slug it belongs to, so switching organizations shows loading again.
    const [loaded, setLoaded] = useState({ slug: null, org: null, failed: false })
    const current = loaded.slug === slug
    const orgInfo = current ? loaded.org : null
    const events = orgInfo ? orgInfo.events || [] : current ? [] : null // null while loading
    const failed = current && loaded.failed

    useEffect(() => {
        let alive = true
        organizationService.show(slug)
            .then((res) => { if (alive) setLoaded({ slug, org: res?.data || null, failed: false }) })
            // 404 = no such (approved) organization; anything else = could not load.
            .catch((err) => { if (alive) setLoaded({ slug, org: null, failed: err?.status !== 404 }) })
        return () => { alive = false }
    }, [slug])

    const notFound = current && !orgInfo

    // Arabic comma only between Arabic place names ("Amman, Jordan" stays Latin).
    const trDb = useAutoTranslate(
        [
            orgInfo?.name,
            orgInfo?.description,
            orgInfo?.city,
            orgInfo?.country,
            ...(events || []).flatMap((ev) => [ev.title, ev.location]),
        ],
        language,
    )
    const placeParts = [trDb(orgInfo?.city), trDb(orgInfo?.country)].filter(Boolean)
    const location = placeParts.join(placeParts.some(x => /[\u0600-\u06FF]/.test(x)) ? '، ' : ', ')
    const typeLabel = orgInfo?.type ? (ar ? ORG_TYPE_AR[orgInfo.type] || orgInfo.type : orgInfo.type) : ''

    // Live first, then upcoming, then ended (see programOrder.js).
    const programs = events === null ? null : sortPrograms(events, ev => ({ status: ev.display_status, start: ev.start_date, end: ev.end_date, name: ev.title })).map(ev => {
        const typeLabel = typeMeta(ev.type).label[ar ? 'ar' : 'en']
        return {
            key: ev.slug,
            name: trDb(ev.title),
            meta: [ar ? typeLabel : typeLabel.charAt(0) + typeLabel.slice(1).toLowerCase(), trDb(ev.location)].filter(Boolean).join(' · '),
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
                                    : t('قد يكون الرابط غير صحيح، أو أن المنظمة غير متاحة حالياً.', 'The link may be wrong, or the organization is not available right now.')}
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
                            org={{
                                name: trDb(orgInfo.name),
                                logo: orgInfo.logo,
                                verified: Boolean(orgInfo.is_verified),
                                typeLabel,
                                location,
                                joinedYear: orgInfo.joined_at ? ammanYear(orgInfo.joined_at) : null,
                                description: trDb(orgInfo.description),
                                website: orgInfo.website,
                            }}
                            hideEmail
                            stats={[
                                { icon: 'rocket_launch', value: liveCount, label: t('البرامج النشطة', 'Active programs') },
                                { icon: 'event_available', value: events.length, label: t('البرامج المنشورة', 'Published programs') },
                                { icon: 'how_to_reg', value: acceptedTotal, label: t('المشاركون المقبولون', 'Accepted participants') },
                            ]}
                            programs={programs}
                            extra={(
                                <section className="op-card row-animated" style={{ '--stagger-idx': 3 }}>
                                    <div className="op-card__body op-card__body--flush">
                                        <Link
                                            className="op-program op-program--link"
                                            style={{ flexDirection: 'row', alignItems: 'center', gap: '12px', margin: '16px' }}
                                            to={`/app/posts?organization=${encodeURIComponent(slug)}&name=${encodeURIComponent(orgInfo.name || '')}`}
                                        >
                                            <span className="op-card__icon material-symbols-outlined" aria-hidden="true">campaign</span>
                                            <span className="op-card__title" style={{ flex: 1 }}>{t('منشورات المنظمة', 'Organization posts')}</span>
                                            <span className="op-program__cta" style={{ marginTop: 0 }}>
                                                {t('عرض المنشورات', 'View posts')}
                                                <span className="material-symbols-outlined" aria-hidden="true">{ar ? 'arrow_back' : 'arrow_forward'}</span>
                                            </span>
                                        </Link>
                                    </div>
                                </section>
                            )}
                        />
                    )}
                </main>
            </div>
        </>
    )
}
