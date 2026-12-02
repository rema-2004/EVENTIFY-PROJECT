import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppPageHead from '../../components/app/AppPageHead'
import { useOrgPageControls } from './useOrgPageControls.js'
import LangToggleBtn from '../../components/org/LangToggleBtn'
import AnimatedCounter from '../../components/shared/AnimatedCounter'
import '../../styles/org/sidebar.css'
import OrgSidebar, { OrgMobileHeader } from '../../components/org/OrgSidebar'
import { OrgNotifMenu, OrgProfileMenu } from '../../components/org/OrgTopbarMenus'
import '../../styles/admin/admin.css'
import '../../styles/org/org-dashboard.css'
import '../../styles/org/org-profile.css'
import { useAuth } from '../../hooks/useAuth'
import { useLanguage } from '../../hooks/useLanguage'
import { dashboardService } from '../../services/organization/dashboardService.js'
import { orgInitials } from '../../components/org/orgFormat'
import { loadOrgOpportunities } from './org-events-api.js'
import { ammanYear } from '../../utils/dateTime'
import { formatMetaCategory } from './org-opportunities-data.js'

// Program status line, same look as the original static rows.
const PROGRAM_STATUS = {
    live: { cls: 'text-primary', en: '● Live', ar: '● مباشرة' },
    upcoming: { cls: 'text-primary', en: '● Upcoming', ar: '● قادمة' },
    pending: { cls: 'text-amber-500', en: '⏳ Pending approval', ar: '⏳ بانتظار الاعتماد' },
    draft: { cls: 'text-on-surface-variant', en: '📝 Draft', ar: '📝 مسودة' },
    rejected: { cls: 'text-error', en: '✕ Rejected', ar: '✕ مرفوضة' },
    ended: { cls: 'text-on-surface-variant', en: '✓ Ended', ar: '✓ منتهية' },
    cancelled: { cls: 'text-on-surface-variant', en: '✕ Cancelled', ar: '✕ ملغاة' },
}

const ORG_TYPE_AR = { University: 'جامعة', Company: 'شركة', NGO: 'منظمة غير ربحية', Government: 'جهة حكومية', Startup: 'شركة ناشئة', Other: 'أخرى' }

const PUBLISHED = ['live', 'upcoming', 'ended']

export default function OrgProfile() {
    useOrgPageControls()
    const { account } = useAuth()
    const { language, isRtl } = useLanguage()
    const ar = Boolean(isRtl || language?.startsWith('ar'))
    const t = (arText, enText) => (ar ? arText : enText)

    const [programs, setPrograms] = useState(null) // null while loading
    const [applicantsReached, setApplicantsReached] = useState(null)
    const [acceptedCount, setAcceptedCount] = useState(null)

    // The organization's events (GET /org/events) and its dashboard numbers.
    useEffect(() => {
        let cancelled = false
        loadOrgOpportunities({ withApplicants: false })
            .then(list => { if (!cancelled) setPrograms(list) })
            .catch(() => { if (!cancelled) setPrograms([]) })
        dashboardService.dashboard()
            .then(res => {
                if (cancelled) return
                const status = res.data?.applicationStatus
                if (status) {
                    setApplicantsReached((status.approved || 0) + (status.pending || 0) + (status.rejected || 0))
                    setAcceptedCount(status.approved || 0)
                } else {
                    const total = (res.data?.kpis || []).find(k => k.icon === 'group')
                    setApplicantsReached(total ? Number(total.value) || 0 : 0)
                    setAcceptedCount(0)
                }
            })
            .catch(() => { if (!cancelled) { setApplicantsReached(0); setAcceptedCount(0) } })
        return () => { cancelled = true }
    }, [])

    const name = account?.name || ''
    const location = [account?.city, account?.country].filter(Boolean).join(ar ? '، ' : ', ')
    const joinedYear = account?.joined_at ? ammanYear(account.joined_at) : null
    const status = account?.status
    const verified = status === 'approved'
    const websiteLabel = account?.website ? account.website.replace(/^https?:\/\//, '').replace(/\/$/, '') : ''
    // "Active" = running right now (live) — the same meaning as the dashboard's Active Events.
    const activePrograms = (programs || []).filter(p => p.status === 'live').length
    const publicPrograms = (programs || []).filter(p => PUBLISHED.includes(p.status))
    const featured = publicPrograms.slice(0, 3)
    const typeLabel = account?.type ? (ar ? ORG_TYPE_AR[account.type] || account.type : account.type) : ''

    // Program types the organization actually runs (from its events), with counts
    const programTypes = Object.values(publicPrograms.reduce((acc, p) => {
        const key = p.type || p.category
        if (!key) return acc
        acc[key] = acc[key] || { label: formatMetaCategory(key, ar), count: 0 }
        acc[key].count += 1
        return acc
    }, {})).sort((a, b) => b.count - a.count)

    // Verification status (approved / pending / suspended / rejected)
    const trust = verified
        ? null
        : status === 'pending'
            ? { text: t('بانتظار مراجعة فريق Eventify', 'Waiting for the Eventify review'), badge: 'badge--pending', label: t('قيد المراجعة', 'Pending') }
            : status === 'suspended'
                ? { text: t('الحساب موقوف', 'Account suspended'), badge: 'badge--rejected', label: t('موقوف', 'Suspended') }
                : status === 'rejected'
                    ? { text: t('تم رفض طلب التوثيق', 'Your verification request was rejected'), badge: 'badge--rejected', label: t('مرفوضة', 'Rejected') }
                    // status missing/unrecognized (e.g. account not loaded yet) — neutral, not a false "rejected" claim
                    : { text: t('غير موثّقة بعد', 'Not verified yet'), badge: 'badge--pending', label: t('غير موثّقة', 'Not verified') }

    return (
        <>
            <AppPageHead title={t('الملف التعريفي للمنظمة | EVENTIFY', 'Organization Profile | EVENTIFY')} />
            {/* Mobile Header */}
            <OrgMobileHeader />
            <div className="flex min-h-screen" dir={ar ? 'rtl' : 'ltr'}>
                {/* Desktop Sidebar */}
                <OrgSidebar />
                {/* Main Content */}
                <main className="w-full flex-1 px-4 pt-6 pb-24 md:px-10 lg:pb-8">
                    {/* Global Top Header: page title + global controls */}
                    <div className="org-topbar">
                        <h1 className="org-topbar__title">{t('الملف التعريفي للمنظمة', 'Organization Profile')}</h1>
                        <div className="org-topbar__right">
                            <OrgNotifMenu />
                            <LangToggleBtn />
                            <button className="theme-toggle icon-btn" type="button" title={t('تبديل المظهر', 'Switch theme')} aria-label={t('تبديل المظهر', 'Switch theme')}>
                                <span className="material-symbols-outlined icon-dark">dark_mode</span><span className="material-symbols-outlined icon-light">light_mode</span>
                            </button>
                            <OrgProfileMenu />
                        </div>
                    </div>
                    {/* Page Header: breadcrumb, description, page actions */}
                    <div className="org-page-header">
                        <div className="flex items-center gap-2 text-sm mb-2">
                            <Link className="text-on-surface-variant hover:text-primary transition-colors" to="/org/dashboard">{t('لوحة التحكم', 'Dashboard')}</Link>
                            <span className="text-outline">/</span>
                            <span className="font-semibold text-on-surface">{t('الملف التعريفي', 'Organization Profile')}</span>
                        </div>
                        <p className="profile-page-desc">
                            {t(
                                'هكذا يظهر ملف منظمتك للطلاب والشركاء.',
                                'This is how your organization appears to students and partners.',
                            )}
                        </p>
                    </div>
                    {/* Organization Showcase Hero */}
                    <section className="org-showcase-card row-animated" style={{ '--stagger-idx': 0 }}>
                        <div className="org-showcase-banner" />
                        <div className="org-showcase-body">
                            <div className="org-identity-bar">
                                <div className="org-avatar-box" translate="no" style={account?.logo ? { overflow: 'hidden', padding: 0 } : undefined}>
                                    {account?.logo
                                        ? <img src={account.logo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                        : orgInitials(name)}
                                </div>
                                <div className="org-identity-info">
                                    <div className="flex flex-wrap items-center gap-2.5">
                                        <h2 className="org-identity-title" dir="auto">{name}</h2>
                                        {verified && <span className="org-badge-verified">
                                            <span className="material-symbols-outlined" style={{ fontSize: 14 }}>verified</span>{' '}
                                            {t('مؤسسة موثّقة', 'Verified institution')}
                                        </span>}
                                        {typeLabel && <span className="org-badge-type">{typeLabel}</span>}
                                    </div>
                                </div>
                                <div className="org-pills-row">
                                    <span className="org-pill">
                                        <span className="material-symbols-outlined">calendar_month</span>{' '}
                                        {joinedYear ? t(`على Eventify منذ ${joinedYear}`, `On Eventify since ${joinedYear}`) : t('على Eventify', 'On Eventify')}
                                    </span>
                                    {location && <span className="org-pill">
                                        <span className="material-symbols-outlined">location_on</span>{' '}
                                        <bdi>{location}</bdi>
                                    </span>}
                                </div>
                            </div>
                            {/* 3 Key Metric Stats */}
                            <div className="org-metrics-grid">
                                <div className="org-metric-card row-animated" style={{ '--stagger-idx': 0 }}>
                                    <div className="org-metric-num">{programs === null ? '…' : <AnimatedCounter value={activePrograms} />}</div>
                                    <div className="org-metric-label">{t('البرامج النشطة', 'Active programs')}</div>
                                </div>
                                <div className="org-metric-card row-animated" style={{ '--stagger-idx': 1 }}>
                                    <div className="org-metric-num">{applicantsReached === null ? '…' : <AnimatedCounter value={applicantsReached} suffix="" />}</div>
                                    <div className="org-metric-label">{t('عدد المتقدمين', 'Applicants reached')}</div>
                                </div>
                                <div className="org-metric-card row-animated" style={{ '--stagger-idx': 2 }}>
                                    <div className="org-metric-num">{acceptedCount === null ? '…' : <AnimatedCounter value={acceptedCount} suffix="" />}</div>
                                    <div className="org-metric-label">{t('المشاركون المقبولون', 'Accepted participants')}</div>
                                </div>
                            </div>
                        </div>
                    </section>
                    {/* 2-Column Content Layout */}
                    <div className="org-content-grid">
                        {/* Main Column */}
                        <div className="space-y-6">
                            {/* About Organization — real data only */}
                            <section className="org-section-card row-animated" style={{ '--stagger-idx': 1 }}>
                                <div className="mb-4">
                                    <span className="org-section-eyebrow">{t('نبذة عن المنظمة', 'About the organization')}</span>
                                    <h3 className="org-section-title">{t('من نحن وماذا نقدّم', 'Who we are and what we offer')}</h3>
                                </div>
                                <div className="grid gap-4 md:grid-cols-2">
                                    <div className="org-info-block">
                                        <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                                            {t('الوصف', 'Description')}
                                        </p>
                                        {account?.description ? (
                                            <p className="mt-2 text-body-md text-on-surface whitespace-pre-line" dir="auto">{account.description}</p>
                                        ) : (
                                            <p className="mt-2 text-body-md text-on-surface-variant">
                                                {t('لم تُضف المنظمة وصفاً بعد.', 'This organization has not added a description yet.')}
                                            </p>
                                        )}
                                    </div>
                                    <div className="org-info-block">
                                        <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                                            {t('أنواع البرامج', 'Program types')}
                                        </p>
                                        {programs === null ? (
                                            <p className="mt-2 text-body-md text-on-surface-variant">{t('جارٍ التحميل...', 'Loading...')}</p>
                                        ) : programTypes.length === 0 ? (
                                            <p className="mt-2 text-body-md text-on-surface-variant">{t('لا توجد برامج منشورة بعد.', 'No published programs yet.')}</p>
                                        ) : (
                                            <ul className="mt-2 space-y-2 text-body-md text-on-surface-variant">
                                                {programTypes.map(pt => (
                                                    <li key={pt.label} className="flex items-center gap-2">
                                                        <span className="text-primary font-bold">•</span>
                                                        <span className="flex-1">{pt.label}</span>
                                                        <span className="font-semibold text-on-surface">{pt.count}</span>
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </div>
                                </div>
                            </section>
                            {/* Featured Programs */}
                            <section className="org-section-card row-animated" style={{ '--stagger-idx': 2 }}>
                                <div className="mb-4">
                                    <span className="org-section-eyebrow">{t('البرامج المميزة', 'Featured programs')}</span>
                                    <h3 className="org-section-title">{t('البرامج والمبادرات', 'Programs and initiatives')}</h3>
                                </div>
                                <div className="space-y-3">
                                    {programs === null && (
                                        <p className="text-label-md text-on-surface-variant">{t('جارٍ تحميل البرامج...', 'Loading programs...')}</p>
                                    )}
                                    {programs !== null && featured.length === 0 && (
                                        <p className="text-label-md text-on-surface-variant">{t('لا توجد برامج منشورة بعد.', 'No published programs yet.')}</p>
                                    )}
                                    {featured.map(p => {
                                        const st = PROGRAM_STATUS[p.status] || PROGRAM_STATUS.draft
                                        return (
                                            <div className="org-program-item" key={p.id}>
                                                <div>
                                                    <p className="font-semibold text-on-surface" dir="auto">{p.name}</p>
                                                    <p className="text-label-md text-on-surface-variant">
                                                        <span className={`inline-flex items-center gap-1 ${st.cls} font-semibold`}>
                                                            {ar ? st.ar : st.en}
                                                        </span>{' '}
                                                        · {ar ? p.metaAr : p.meta}
                                                    </p>
                                                </div>
                                            </div>
                                        )
                                    })}
                                </div>
                            </section>
                        </div>
                        {/* Side Column */}
                        <div className="space-y-6">
                            {/* Institutional Details */}
                            <section className="org-section-card row-animated" style={{ '--stagger-idx': 3 }}>
                                <span className="org-section-eyebrow">{t('التفاصيل المؤسسية', 'Institutional details')}</span>
                                <h3 className="org-section-title mb-4">{t('التواصل والموقع', 'Contact and location')}</h3>
                                <div className="space-y-3">
                                    <div className="org-info-block">
                                        <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">{t('الموقع الإلكتروني', 'Website')}</p>
                                        {account?.website ? (
                                            <a className="org-info-link mt-1" href={account.website} target="_blank" rel="noopener noreferrer">
                                                <bdi>{websiteLabel}</bdi>{' '}
                                                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>open_in_new</span>
                                            </a>
                                        ) : <p className="mt-1 text-body-md text-on-surface-variant">—</p>}
                                    </div>
                                    <div className="org-info-block">
                                        <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">{t('البريد الإلكتروني للعمل', 'Work email')}</p>
                                        <a className="org-info-link mt-1" href={`mailto:${account?.email || ''}`}>
                                            <bdi>{account?.email}</bdi>{' '}
                                            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>mail</span>
                                        </a>
                                    </div>
                                    <div className="org-info-block">
                                        <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">{t('الموقع', 'Location')}</p>
                                        <p className="mt-1 text-body-md font-medium text-on-surface">{location || '—'}</p>
                                    </div>
                                </div>
                            </section>
                            {/* Verification Status */}
                            <section className="org-section-card row-animated" style={{ '--stagger-idx': 4 }}>
                                <span className="org-section-eyebrow">{t('التحقق', 'Verification')}</span>
                                <h3 className="org-section-title mb-4">{t('حالة الموثوقية', 'Trust status')}</h3>
                                <div className="space-y-3">
                                    {verified ? (
                                        <div className="org-trust-highlight">
                                            <p className="font-semibold text-success flex items-center gap-1.5">
                                                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>verified</span>{' '}
                                                {t('مؤسسة موثّقة', 'Verified institution')}
                                            </p>
                                            <p className="mt-1 text-label-md text-success/90">
                                                {t('تمت المراجعة والموافقة من فريق إدارة Eventify', 'Reviewed and approved by the Eventify administration team')}
                                            </p>
                                        </div>
                                    ) : (
                                        <div className="org-trust-item">
                                            <span className="font-medium text-on-surface text-sm">{trust.text}</span>
                                            <span className={`badge ${trust.badge}`}>{trust.label}</span>
                                        </div>
                                    )}
                                    {verified && account?.has_license_document && (
                                        <div className="org-trust-item">
                                            <span className="font-medium text-on-surface text-sm">{t('الترخيص التجاري', 'Business license')}</span>
                                            <span className="badge badge--approved">{t('معتمد', 'Approved')}</span>
                                        </div>
                                    )}
                                </div>
                            </section>
                        </div>
                    </div>
                </main>
            </div>
        </>
    )
}
