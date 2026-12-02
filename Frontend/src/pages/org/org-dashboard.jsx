import AppPageHead from '../../components/app/AppPageHead'
import { useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import LangToggleBtn from '../../components/org/LangToggleBtn'
import '../../styles/org/sidebar.css'
import OrgSidebar, { OrgMobileHeader } from '../../components/org/OrgSidebar'
import { OrgNotifMenu, OrgProfileMenu } from '../../components/org/OrgTopbarMenus'
import '../../styles/admin/admin.css'
import '../../styles/org/org-dashboard.css'
import './org-dashboard-data.js'
import './org-dashboard.js'
import { useOrgPageControls } from './useOrgPageControls.js'
import { useLanguage } from '../../hooks/useLanguage'

export default function OrgDashboard() {
    useOrgPageControls({ mobileNavigation: false })
    const { language, isRtl } = useLanguage()
    const isAr = Boolean(isRtl || language?.startsWith('ar'))
    const navigate = useNavigate()
    // Links written by org-dashboard.js (tables) route in-app instead of reloading the page
    useEffect(() => {
        window.orgDashboardNavigate = navigate
        return () => { if (window.orgDashboardNavigate === navigate) delete window.orgDashboardNavigate }
    }, [navigate])
    useEffect(() => window.initOrgDashboard(), [])

    return (
        <>
            <AppPageHead title="Organizer Dashboard | EVENTIFY" />
            <OrgMobileHeader />
            <div className="flex min-h-screen">
                <OrgSidebar />
                <main className="flex-1 w-full px-4 md:px-10 pt-6 pb-24 lg:pb-8 org-dash-glass mesh-glow-bg">
                    {/* Global Top Header */}
                    <div className="org-topbar">
                        <h1 className="org-topbar__title">Dashboard</h1>
                        <div className="org-topbar__right">
                            <OrgNotifMenu />
                            <LangToggleBtn />
                            <button
                                className="theme-toggle icon-btn"
                                type="button"
                                title="Switch theme"
                                aria-label="Switch theme"
                            >
                                <span className="material-symbols-outlined icon-dark">dark_mode</span><span className="material-symbols-outlined icon-light">light_mode</span>
                            </button>
                            <OrgProfileMenu />
                        </div>
                    </div>
                    {/* Page Header */}
                    <div className="org-page-header">
                        <p className="profile-page-desc">Here's how your events are performing.</p>
                    </div>
                    {/* 1. KPI Cards */}
                    <section id="org-stat-grid" className="stat-grid" aria-live="polite" />
                    {/* 2. Needs your attention */}
                    <section className="dash-section">
                        <article className="panel">
                            <div className="panel__head">
                                <div>
                                    <h3 className="flex items-center gap-2">
                                        {isAr ? 'يحتاج انتباهك' : 'Needs your attention'}
                                        <span id="org-attention-count" className="attention-count" hidden />
                                    </h3>
                                    <p>{isAr ? 'ما يجب التعامل معه الآن في فعالياتك' : 'What to act on now across your events'}</p>
                                </div>
                            </div>
                            <div id="org-attention" className="attention-list" aria-live="polite" />
                        </article>
                    </section>
                    {/* 3. Applicants Overview & Application Status */}
                    <section className="dash-section">
                        <div className="chart-grid chart-grid--split">
                            <article className="panel">
                                <div className="panel__head">
                                    <div>
                                        <h3>{isAr ? 'نظرة عامة على المتقدمين' : 'Applicants Overview'}</h3>
                                        <p>{isAr ? 'تتبّع نمو المتقدمين عبر فعالياتك' : 'Track applicant growth across your events'}</p>
                                    </div>
                                    <div className="seg" id="org-applicants-range" role="group" aria-label="Applicants chart range">
                                        <button type="button" data-range="7d" aria-pressed="false">7 {isAr ? 'أيام' : 'Days'}</button>
                                        <button type="button" data-range="30d" aria-pressed="true">30 {isAr ? 'يوماً' : 'Days'}</button>
                                        <button type="button" data-range="3m" aria-pressed="false">3 {isAr ? 'أشهر' : 'Months'}</button>
                                        <button type="button" data-range="6m" aria-pressed="false">6 {isAr ? 'أشهر' : 'Months'}</button>
                                        <button type="button" data-range="1y" aria-pressed="false">{isAr ? 'سنة' : '1 Year'}</button>
                                    </div>
                                </div>
                                <div className="chart-shell">
                                    <canvas id="org-chart-applicants" role="img" aria-label="Applicants over time" />
                                </div>
                            </article>
                            <article className="panel">
                                <div className="panel__head">
                                    <div>
                                        <h3>{isAr ? 'حالة الطلبات' : 'Application Status'}</h3>
                                        <p id="org-status-total" style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 2 }} />
                                    </div>
                                </div>
                                <div className="chart-shell">
                                    <canvas id="org-chart-status" role="img" aria-label="Application status breakdown" />
                                </div>
                            </article>
                        </div>
                    </section>
                    {/* 4. Event Performance (ranked) & Events by Category */}
                    <section className="dash-section">
                        <div className="chart-grid chart-grid--split">
                            <article className="panel">
                                <div className="panel__head">
                                    <div>
                                        <h3>{isAr ? 'أداء الفعاليات' : 'Event Performance'}</h3>
                                        <p>{isAr ? 'الفعاليات مرتبة حسب عدد المتقدمين (مقبول وبالانتظار)' : 'Your events ranked by applicants (approved and pending)'}</p>
                                    </div>
                                </div>
                                <div className="chart-shell">
                                    <canvas id="org-chart-performance" role="img" aria-label="Event performance comparison" />
                                </div>
                            </article>
                            <article className="panel">
                                <div className="panel__head">
                                    <div>
                                        <h3>{isAr ? 'الفعاليات حسب الفئة' : 'Events by Category'}</h3>
                                        <p id="org-categories-total" />
                                    </div>
                                </div>
                                <div className="chart-shell">
                                    <canvas id="org-chart-categories" role="img" aria-label="Events by category" />
                                </div>
                            </article>
                        </div>
                    </section>
                    {/* 5. Demand by Category */}
                    <section className="dash-section">
                        <article className="panel">
                            <div className="panel__head">
                                <div>
                                    <h3>{isAr ? 'الفئة الأكثر طلباً' : 'Demand by Category'}</h3>
                                    <p>{isAr ? 'عدد المتقدمين الفعلي بكل فئة، وليس عدد الفعاليات فقط' : 'Applicants per category, not just how many events you ran'}</p>
                                </div>
                            </div>
                            <div id="org-category-demand" className="category-demand-list" aria-live="polite" />
                        </article>
                    </section>
                </main>
            </div>
            {/* Mobile Navigation Drawer */}
            </>
    )
}
