import { useEffect, useState } from 'react'
import AppPageHead from '../../components/app/AppPageHead'
import { useOrgPageControls } from './useOrgPageControls.js'
import LangToggleBtn from '../../components/org/LangToggleBtn'
import '../../styles/org/sidebar.css'
import OrgSidebar, { OrgMobileHeader } from '../../components/org/OrgSidebar'
import { OrgNotifMenu, OrgProfileMenu } from '../../components/org/OrgTopbarMenus'
import '../../styles/admin/admin.css'
import '../../styles/org/org-dashboard.css'
import '../../styles/org/org-profile.css'
import { useAuth } from '../../hooks/useAuth'
import { useLanguage } from '../../hooks/useLanguage'
import { dashboardService } from '../../services/organization/dashboardService.js'
import OrgProfileView from '../../components/org/OrgProfileView'
import { sortPrograms } from '../../components/org/programOrder.js'
import { loadOrgOpportunities } from './org-events-api.js'
import { formatMetaCategory } from './org-opportunities-data.js'
import { ammanYear } from '../../utils/dateTime'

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
            // Unknown, not zero: the stat shows "—" rather than a wrong 0 when the dashboard can't load
            .catch(() => {})
        return () => { cancelled = true }
    }, [])

    const name = account?.name || ''
    // Arabic comma only between Arabic place names ("Amman, Jordan" stays Latin).
    const placeParts = [account?.city, account?.country].filter(Boolean)
    const location = placeParts.join(placeParts.some(x => /[\u0600-\u06FF]/.test(x)) ? '، ' : ', ')
    const joinedYear = account?.joined_at ? ammanYear(account.joined_at) : null
    const status = account?.status
    const verified = status === 'approved'
    // "Active" = running right now (live) — the same meaning as the dashboard's Active Events.
    const activePrograms = (programs || []).filter(p => p.status === 'live').length
    const publicPrograms = (programs || []).filter(p => PUBLISHED.includes(p.status))
    // Live first, then upcoming, then ended (see programOrder.js).
    const featured = sortPrograms(publicPrograms, p => ({ status: p.status, start: p.startDate, end: p.endDate, name: p.name })).slice(0, 3)
    const typeLabel = account?.type ? (ar ? ORG_TYPE_AR[account.type] || account.type : account.type) : ''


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
                    <OrgProfileView
                        ar={ar}
                        org={{ name, logo: account?.logo, verified, typeLabel, location, joinedYear, description: account?.description, website: account?.website, email: account?.email }}
                        stats={[
                            { icon: 'rocket_launch', value: programs === null ? null : activePrograms, label: t('البرامج النشطة', 'Active programs') },
                            { icon: 'group', value: applicantsReached, label: t('عدد المتقدمين', 'Applicants reached') },
                            { icon: 'how_to_reg', value: acceptedCount, label: t('المشاركون المقبولون', 'Accepted participants') },
                        ]}
                        programs={programs === null ? null : featured.map(p => ({ key: p.id, name: p.name, meta: formatMetaCategory(p.type, ar), type: p.type }))}
                    />
                </main>
            </div>
        </>
    )
}
