import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import AppPageHead from '../../components/app/AppPageHead'
import './dashboard.js'
import AdminSidebar, { AdminMobileHeader } from '../../components/admin/AdminSidebar'
import AdminTopbar from '../../components/admin/AdminTopbar'
import '../../styles/admin/admin.css'
import { useLanguage } from '../../hooks/useLanguage'

export default function AdminDashboard() {
    const { language } = useLanguage()
    const ar = language === 'ar'
    useEffect(() => window.initAdminDashboard(), [])

    return (
        <>
            <AppPageHead title={ar ? 'نظرة عامة | EVENTIFY' : 'Overview | EVENTIFY'} />
            <AdminMobileHeader />
            <div className="flex min-h-screen">
                <AdminSidebar />
                <main className="flex-1 w-full px-4 md:px-10 py-6 pb-24 lg:pb-10 admin-dash-glass">
                    <AdminTopbar title={{ en: 'Overview', ar: 'نظرة عامة' }} />
                    {/* Page content: description + page-specific actions (unchanged data/behavior) */}
                    <div
                        className="flex flex-wrap items-center justify-start gap-4"
                        style={{ marginBottom: 16 }}
                    >
                        <span id="dash-updated" className="mono sr-only" />
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <label className="sr-only" htmlFor="range-select">
                                {ar ? 'النطاق الزمني' : 'Date range'}
                            </label>
                            <select
                                className="input-primary"
                                id="range-select"
                                defaultValue="month"
                                style={{ width: "auto" }}
                            >
                                <option value="today">{ar ? 'اليوم' : 'Today'}</option>
                                <option value="week">{ar ? 'هذا الأسبوع' : 'This week'}</option>
                                <option value="month">
                                    {ar ? 'هذا الشهر' : 'This month'}
                                </option>
                                <option value="quarter">{ar ? 'آخر 3 أشهر' : 'Last 3 months'}</option>
                                <option value="year">{ar ? 'هذا العام' : 'This year'}</option>
                            </select>
                            <button className="btn-secondary" type="button" id="btn-dash-refresh">
                                <span
                                    className="material-symbols-outlined"
                                    style={{ fontSize: 18 }}
                                >
                                    refresh
                                </span>{" "}
                                {ar ? 'تحديث' : 'Refresh'}
                            </button>
                        </div>
                    </div>
                    <div className="state-error" id="dash-error" hidden>
                        <span
                            className="material-symbols-outlined"
                            style={{ fontSize: 32, color: "#B3261E" }}
                            aria-hidden="true"
                        >
                            cloud_off
                        </span>
                        <h3 style={{ fontFamily: "var(--font-display)", fontWeight: 700 }}>
                            {ar ? 'تعذّر تحميل لوحة التحكم' : 'The dashboard could not load'}
                        </h3>
                        <p
                            id="dash-error-message"
                            style={{ color: "var(--text-muted)", fontSize: 14 }}
                        />
                        <button className="btn-primary" type="button" id="dash-retry">
                            {ar ? 'حاول مرة أخرى' : 'Try again'}
                        </button>
                    </div>
                    <div
                        className="seg"
                        id="dashboard-tabs"
                        role="tablist"
                        aria-label={ar ? 'أقسام لوحة التحكم' : 'Dashboard sections'}
                        style={{ marginBottom: 16 }}
                    >
                        <button type="button" role="tab" data-tab="overview" aria-pressed="true">
                            {ar ? 'نظرة عامة' : 'Overview'}
                        </button>
                        <button type="button" role="tab" data-tab="analytics" aria-pressed="false">
                            {ar ? 'التحليلات' : 'Analytics'}
                        </button>
                    </div>
                    <div data-tab-panel="overview">
                    {/* 1. PRIMARY KPIs */}
                    <section id="stat-blocks" aria-live="polite" style={{ marginTop: 8 }} />
                    {/* 2. PLATFORM GROWTH */}
                    <section className="dash-section">
                        <article className="panel">
                            <div className="panel__head">
                                <div>
                                    <h3>{ar ? 'نمو المنصة' : 'Platform Growth'}</h3>
                                    <p>{ar ? 'المستخدمون والمؤسسات والفعاليات والتسجيلات عبر الزمن' : 'Users, organizations, events and registrations over time'}</p>
                                </div>
                                <div
                                    className="seg"
                                    id="platform-growth-range"
                                    role="group"
                                    aria-label={ar ? 'نطاق نمو المنصة' : 'Platform growth range'}
                                >
                                    <button type="button" data-range="7d" aria-pressed="false">
                                        7D
                                    </button>
                                    <button type="button" data-range="30d" aria-pressed="true">
                                        30D
                                    </button>
                                    <button type="button" data-range="3m" aria-pressed="false">
                                        3M
                                    </button>
                                    <button type="button" data-range="1y" aria-pressed="false">
                                        1Y
                                    </button>
                                </div>
                            </div>
                            <div className="chart-shell">
                                <canvas
                                    id="chart-platform-growth"
                                    role="img"
                                    aria-label={ar ? 'نمو المنصة' : 'Platform growth'}
                                />
                            </div>
                        </article>
                    </section>
                    </div>
                    <div data-tab-panel="analytics" hidden>
                    {/* 3. CORE ANALYTICS */}
                    <section className="dash-section">
                        <div className="chart-grid chart-grid--split">
                            <article className="panel">
                                <div className="panel__head">
                                    <div>
                                        <h3>{ar ? 'المسابقات عبر الزمن' : 'Competitions over time'}</h3>
                                        <p>{ar ? 'تم إنشاؤها، نشطة ومكتملة' : 'Created, active and completed'}</p>
                                    </div>
                                </div>
                                <div className="chart-shell">
                                    <canvas
                                        id="chart-competitions"
                                        role="img"
                                        aria-label={ar ? 'المسابقات عبر الزمن' : 'Competitions over time'}
                                    />
                                </div>
                            </article>
                            <article className="panel">
                                <div className="panel__head">
                                    <div>
                                        <h3>{ar ? 'حسب الفئة' : 'By category'}</h3>
                                        <p id="categories-total" className="mono" />
                                    </div>
                                </div>
                                <div className="chart-shell chart-shell--doughnut">
                                    <canvas
                                        id="chart-categories"
                                        role="img"
                                        aria-label={ar ? 'المسابقات حسب الفئة' : 'Competitions by category'}
                                    />
                                </div>
                            </article>
                        </div>
                    </section>
                    {/* 4. PARTICIPATION FUNNEL & TOP COMPETITIONS (Side by Side) */}
                    <section className="dash-section">
                        <div className="chart-grid chart-grid--half">
                            <article className="panel">
                                <div className="panel__head">
                                    <div>
                                        <h3>{ar ? 'قمع المشاركة' : 'Participation Funnel'}</h3>
                                        <p>{ar ? 'من مشاهدة الفعالية إلى المشاركة الفعلية' : 'From event views to actual participation'}</p>
                                    </div>
                                </div>
                                <div id="funnel" />
                            </article>
                            <article className="panel">
                                <div className="panel__head">
                                    <div>
                                        <h3>{ar ? 'أفضل المسابقات' : 'Top competitions'}</h3>
                                    </div>
                                    <Link
                                        className="btn-secondary"
                                        style={{ padding: ".4rem .8rem" }}
                                        to="/admin/events"
                                    >
                                        {ar ? 'كل المسابقات' : 'All competitions'}
                                    </Link>
                                </div>
                                <div id="top-competitions" />
                            </article>
                        </div>
                    </section>
                    <section className="dash-section">
                        <div className="chart-grid chart-grid--half">
                            <article className="panel">
                                <div className="panel__head">
                                    <div>
                                        <h3>{ar ? 'نظرة عامة على المستخدمين' : 'Users Overview'}</h3>
                                        <p>{ar ? 'النمو وتوزيع الأدوار' : 'Growth and role distribution'}</p>
                                    </div>
                                </div>
                                <div id="users-overview" style={{ marginBottom: 14 }} />
                                <div className="chart-shell chart-shell--sm">
                                    <canvas
                                        id="chart-users-growth"
                                        role="img"
                                        aria-label={ar ? 'نمو المستخدمين' : 'User growth'}
                                    />
                                </div>
                            </article>
                            <article className="panel panel--flush">
                                <div className="panel__head" style={{ padding: "20px 20px 0" }}>
                                    <div>
                                        <h3>{ar ? 'أداء المؤسسات' : 'Organization Performance'}</h3>
                                        <p>{ar ? 'أفضل المؤسسات من حيث النشاط' : 'Top organizations by activity'}</p>
                                    </div>
                                    <Link
                                        className="btn-secondary"
                                        style={{ padding: ".4rem .8rem" }}
                                        to="/admin/verify-organizations"
                                    >
                                        {ar ? 'كل المؤسسات' : 'All organizations'}
                                    </Link>
                                </div>
                                <div className="table-scroll">
                                    <table className="dash-table">
                                        <caption className="sr-only">{ar ? 'أفضل المؤسسات' : 'Top organizations'}</caption>
                                        <thead>
                                            <tr>
                                                <th scope="col">{ar ? 'المؤسسة' : 'Organization'}</th>
                                                <th scope="col">{ar ? 'الفعاليات' : 'Events'}</th>
                                                <th scope="col">{ar ? 'التسجيلات' : 'Registrations'}</th>
                                                <th scope="col">{ar ? 'المشاركون' : 'Participants'}</th>
                                                <th scope="col">{ar ? 'الحالة' : 'Status'}</th>
                                            </tr>
                                        </thead>
                                        <tbody id="top-organizations" />
                                    </table>
                                </div>
                            </article>
                        </div>
                    </section>
                    </div>
                </main>
            </div>
        </>
    )
}

