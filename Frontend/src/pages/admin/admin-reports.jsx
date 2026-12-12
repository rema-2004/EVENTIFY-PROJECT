import { useEffect } from 'react'
import AppPageHead from '../../components/app/AppPageHead'
import { useLanguage } from '../../hooks/useLanguage'
import './admin-reports-data.js'
import { initAdminReports } from './admin-reports.js'
import AdminSidebar, { AdminMobileHeader } from '../../components/admin/AdminSidebar'
import AdminTopbar from '../../components/admin/AdminTopbar'
import '../../styles/admin/admin.css'
import '../../styles/admin/admin-reports.css'

export default function AdminReports() {
    const { language } = useLanguage()
    const ar = language === 'ar'

    useEffect(() => initAdminReports(), [])

    return (
        <>
            <AppPageHead title={ar ? 'التقارير | EVENTIFY' : 'Reports | EVENTIFY'} />
            <AdminMobileHeader />
            <div className="flex min-h-screen">
                <AdminSidebar />
                <main className="w-full flex-1 px-4 pt-6 pb-24 md:px-10 lg:pb-8">
                    <AdminTopbar title={{ en: 'Reports', ar: 'التقارير' }} />
                    {/* Modern Stat Cards (Custom styled matching user design) */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-8">
                        {/* Card 1: Total Reports (Solid Brand Background) */}
                        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#FF4D2E] to-[#E53E1F] text-white p-6 shadow-md shadow-orange-500/10 flex flex-col justify-between min-h-[148px]">
                            <div className="flex items-start justify-between">
                                <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center text-white order-last">
                                    <span className="material-symbols-outlined text-2xl">description</span>
                                </div>
                            </div>
                            <div className="mt-3 text-start">
                                <p className="text-4xl font-extrabold text-white tracking-tight" id="stat-total">
                                    23
                                </p>
                                <p className="text-sm font-medium text-white/90 mt-1">
                                    {ar ? 'إجمالي التقارير' : 'Total Reports'}
                                </p>
                            </div>
                            <div className="mt-4 w-full bg-white/25 h-1.5 rounded-full overflow-hidden">
                                <div className="bg-white h-full rounded-full" style={{ width: '78%' }} />
                            </div>
                        </div>

                        {/* Card 2: Reports This Month (White with Radial Progress) */}
                        <div className="rounded-3xl bg-surface border border-border p-6 shadow-sm flex items-center justify-between min-h-[148px]">
                            {/* Stat Content (Numbers on the right in RTL) */}
                            <div className="flex flex-col items-start text-start">
                                <div className="w-10 h-10 rounded-2xl bg-primary/10 flex items-center justify-center text-primary mb-2">
                                    <span className="material-symbols-outlined text-2xl">event</span>
                                </div>
                                <p className="text-4xl font-extrabold text-on-surface tracking-tight" id="stat-month">
                                    10
                                </p>
                                <p className="text-sm font-medium text-on-surface-variant mt-1">
                                    {ar ? 'تقارير هذا الشهر' : 'Reports This Month'}
                                </p>
                            </div>

                            {/* Circular Percentage Ring (On the left in RTL) */}
                            <div className="relative w-20 h-20 flex items-center justify-center flex-shrink-0">
                                <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                                    <path
                                        className="text-gray-100 dark:text-white/10"
                                        strokeWidth="3.5"
                                        stroke="currentColor"
                                        fill="none"
                                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                                    />
                                    <path
                                        id="stat-month-circle"
                                        style={{ stroke: "var(--primary, #FF4D2E)" }}
                                        strokeDasharray="43, 100"
                                        strokeWidth="3.5"
                                        strokeLinecap="round"
                                        fill="none"
                                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                                    />
                                </svg>
                                <span id="stat-month-pct" className="absolute text-sm font-bold text-on-surface">
                                    43%
                                </span>
                            </div>
                        </div>
                    </div>
                    <section>
                        <h2 className="mb-4 text-title-lg font-semibold">{ar ? 'أحدث التقارير' : 'Recent Reports'}</h2>
                        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                            <input
                                type="text"
                                id="report-search"
                                className="input-primary md:max-w-xs"
                                placeholder={ar ? 'ابحث عن تقرير...' : 'Search for a report...'}
                            />
                            <div className="flex flex-wrap items-center gap-2">
                                <select
                                    id="filter-type"
                                    className="reports-filter-select"
                                    aria-label={ar ? 'نوع التقرير' : 'Report type'}
                                >
                                    <option value="all">{ar ? 'الكل — نوع التقرير' : 'All — Report Type'}</option>
                                    <option value="Users">{ar ? 'المستخدمون' : 'Users'}</option>
                                    <option value="Events">{ar ? 'الفعاليات' : 'Events'}</option>
                                    <option value="Registration">{ar ? 'التسجيلات' : 'Registrations'}</option>
                                    <option value="Organizations">{ar ? 'المنظمات' : 'Organizations'}</option>
                                    <option value="Platform Performance">{ar ? 'أداء المنصة' : 'Platform Performance'}</option>
                                </select>
                                <button
                                    type="button"
                                    id="btn-apply-filters"
                                    className="btn-secondary"
                                >
                                    {ar ? 'تطبيق الفلاتر' : 'Apply Filters'}
                                </button>
                                <button type="button" id="btn-refresh" className="btn-secondary">
                                    <span
                                        className="material-symbols-outlined"
                                        style={{ fontSize: 18 }}
                                    >
                                        refresh
                                    </span>{" "}
                                    {ar ? 'تحديث' : 'Refresh'}
                                </button>
                                <button type="button" id="btn-create-report" className="btn-primary">
                                    <span
                                        className="material-symbols-outlined"
                                        style={{ fontSize: 18 }}
                                    >
                                        add
                                    </span>{" "}
                                    {ar ? 'إنشاء تقرير' : 'Create Report'}
                                </button>
                            </div>
                        </div>
                        <div id="reports-skeleton" className="panel" hidden={true} style={{ display: "none" }}>
                            <p className="mb-4 text-on-surface-variant">{ar ? 'جارٍ تحديث التقارير...' : 'Refreshing reports...'}</p>
                            <div className="skeleton skeleton-line" />
                            <div className="skeleton skeleton-line" />
                            <div className="skeleton skeleton-line" />
                        </div>
                        <div id="reports-empty" className="empty-state fade-in" hidden={true}>
                            <span className="empty-state__icon">
                                <span className="material-symbols-outlined" aria-hidden="true">
                                    inbox
                                </span>
                            </span>
                            <h3>{ar ? 'لا توجد تقارير' : 'No reports found'}</h3>
                            <p>{ar ? 'لا توجد تقارير مطابقة لبحثك أو الفلاتر الحالية.' : 'No reports match your current search or filters.'}</p>
                            <button type="button" id="empty-create-btn" className="btn-primary">
                                {ar ? 'إنشاء تقرير جديد' : 'Create New Report'}
                            </button>
                        </div>
                        <article className="panel panel--flush" id="reports-table-wrap">
                            <div className="table-scroll">
                                <table className="dash-table">
                                    <caption className="sr-only">{ar ? 'أحدث التقارير' : 'Recent Reports'}</caption>
                                    <thead>
                                        <tr>
                                            <th data-sort="name">
                                                {ar ? 'التقرير' : 'Report'} <span className="sort-arrow" />
                                            </th>
                                            <th data-sort="type">
                                                {ar ? 'النوع' : 'Type'} <span className="sort-arrow" />
                                            </th>
                                            <th>{ar ? 'الفترة' : 'Period'}</th>
                                            <th>{ar ? 'أُنشئ بواسطة' : 'Created By'}</th>
                                            <th data-sort="date" data-dir="desc">
                                                {ar ? 'التاريخ' : 'Date'} <span className="sort-arrow" />
                                            </th>
                                            <th>{ar ? 'الصيغة' : 'Format'}</th>
                                            <th style={{ textAlign: "right" }}>{ar ? 'الإجراءات' : 'Actions'}</th>
                                        </tr>
                                    </thead>
                                    <tbody id="reports-tbody" />
                                </table>
                            </div>
                        </article>
                        <div className="pagination" id="pagination" />
                    </section>
                </main>
            </div>
            {/* Create Report */}
            <dialog
                className="confirm-dialog confirm-dialog--wide"
                id="create-report-dialog"
            >
                <h3>{ar ? 'إنشاء تقرير' : 'Create Report'}</h3>
                <form id="create-report-form">
                    <div style={{ marginBottom: 14 }}>
                        <label
                            style={{
                                display: "flex",
                                flexDirection: "column",
                                gap: 6,
                                fontSize: 13,
                                fontWeight: 600,
                                color: "var(--text-muted)"
                            }}
                        >
                            {ar ? 'اسم التقرير' : 'Report Name'}
                            <input
                                type="text"
                                id="new-report-name"
                                className="input-primary"
                                placeholder={ar ? 'مثال: تقرير الفعاليات الشهري' : 'e.g. Monthly Events Report'}
                                required=""
                            />
                        </label>
                    </div>
                    <div className="form-row">
                        <label>
                            {ar ? 'نوع التقرير' : 'Report Type'}
                            <select id="new-report-type" className="input-primary">
                                <option value="Users">{ar ? 'تقرير المستخدمين' : 'User Report'}</option>
                                <option value="Events">{ar ? 'تقرير الفعاليات' : 'Events Report'}</option>
                                <option value="Registration">{ar ? 'تقرير التسجيلات' : 'Registration Report'}</option>
                                <option value="Organizations">{ar ? 'تقرير المنظمات' : 'Organizations Report'}</option>
                                <option value="Platform Performance">{ar ? 'أداء المنصة' : 'Platform Performance'}</option>
                            </select>
                        </label>
                        <label>
                            {ar ? 'الفترة الزمنية' : 'Time Period'}
                            <select id="period-select" className="input-primary" defaultValue="month">
                                <option value="today">{ar ? 'اليوم' : 'Today'}</option>
                                <option value="week">{ar ? 'هذا الأسبوع' : 'This Week'}</option>
                                <option value="month">
                                    {ar ? 'هذا الشهر' : 'This Month'}
                                </option>
                                <option value="3m">{ar ? 'آخر 3 أشهر' : 'Last 3 Months'}</option>
                                <option value="year">{ar ? 'هذا العام' : 'This Year'}</option>
                                <option value="custom">{ar ? 'نطاق مخصص' : 'Custom Range'}</option>
                            </select>
                        </label>
                    </div>
                    <div className="form-row" id="custom-date-range" hidden={true}>
                        <label>
                            {ar ? 'تاريخ البداية' : 'Start Date'}{" "}
                            <input type="date" className="input-primary" id="custom-start" />
                        </label>
                        <label>
                            {ar ? 'تاريخ النهاية' : 'End Date'}{" "}
                            <input type="date" className="input-primary" id="custom-end" />
                        </label>
                    </div>
                    <div style={{ marginBottom: 18 }}>
                        <p
                            style={{
                                fontSize: 13,
                                fontWeight: 600,
                                color: "var(--text-muted)",
                                marginBottom: 8
                            }}
                        >
                            {ar ? 'الصيغة' : 'Format'}
                        </p>
                        <div className="format-options">
                            <label>
                                <input
                                    type="radio"
                                    name="format"
                                    value="PDF"
                                    defaultChecked={true}
                                />{" "}
                                PDF
                            </label>
                            <label>
                                <input type="radio" name="format" value="Excel" /> Excel
                            </label>
                        </div>
                    </div>
                    <div className="confirm-dialog__actions">
                        <button type="button" className="btn-secondary" id="btn-create-cancel">
                            {ar ? 'إلغاء' : 'Cancel'}
                        </button>
                        <button type="submit" className="btn-primary">
                            {ar ? 'إنشاء تقرير' : 'Create Report'}
                        </button>
                    </div>
                </form>
            </dialog>
            {/* Delete confirm */}
            <dialog className="confirm-dialog" id="delete-report-dialog" style={{ position: "fixed", inset: 0, margin: "auto" }}>
                <h3>{ar ? 'هل أنت متأكد من حذف هذا التقرير؟' : 'Are you sure you want to delete this report?'}</h3>
                <p id="delete-report-name" />
                <div className="confirm-dialog__actions">
                    <button type="button" className="btn-secondary" id="btn-delete-cancel">
                        {ar ? 'إلغاء' : 'Cancel'}
                    </button>
                    <button
                        type="button"
                        className="btn-primary"
                        id="btn-delete-confirm"
                        style={{ background: "var(--error, #B3261E)" }}
                    >
                        {ar ? 'حذف' : 'Delete'}
                    </button>
                </div>
            </dialog>
            {/* Report preview */}
            <dialog
                className="confirm-dialog confirm-dialog--wide"
                id="report-preview-dialog"
            >
                <div className="flex items-start justify-between gap-4">
                    <div>
                        <h3 id="preview-name">{ar ? 'تقرير' : 'Report'}</h3>
                        <p
                            id="preview-meta"
                            style={{ color: "var(--text-muted)", fontSize: 13, marginTop: 2 }}
                        />
                    </div>
                    <button
                        type="button"
                        id="btn-preview-close"
                        className="rounded-full p-2"
                        aria-label={ar ? 'إغلاق المعاينة' : 'Close preview'}
                    >
                        <span className="material-symbols-outlined">close</span>
                    </button>
                </div>
                <div className="stat-grid" id="preview-summary" style={{ marginTop: 18 }} />
                <div className="chart-shell" style={{ marginTop: 18 }}>
                    <canvas id="preview-chart" role="img" aria-label={ar ? 'مخطط التقرير' : 'Report chart'} />
                </div>
                <div className="table-scroll" style={{ marginTop: 18 }}>
                    <table className="dash-table">
                        <thead id="preview-table-head" />
                        <tbody id="preview-table-body" />
                    </table>
                </div>
                <div className="confirm-dialog__actions" style={{ marginTop: 18 }}>
                    <button type="button" className="btn-secondary" id="btn-download-excel">
                        {ar ? 'تنزيل Excel' : 'Download Excel'}
                    </button>
                    <button type="button" className="btn-primary" id="btn-download-pdf">
                        {ar ? 'تنزيل PDF' : 'Download PDF'}
                    </button>
                </div>
            </dialog>
            
        </>
    )
}
