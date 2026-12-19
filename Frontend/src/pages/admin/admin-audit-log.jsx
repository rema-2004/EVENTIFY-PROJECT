import { useEffect } from 'react'
import AppPageHead from '../../components/app/AppPageHead'
import { initAdminAuditLog } from './admin-audit-log.js'
import AdminSidebar, { AdminMobileHeader } from '../../components/admin/AdminSidebar'
import AdminTopbar from '../../components/admin/AdminTopbar'
import { useLanguage } from '../../hooks/useLanguage'
import '../../styles/admin/admin.css'
import '../../styles/admin/admin-audit-log.css'

export default function AdminAuditLog() {
    const { language } = useLanguage()
    const ar = language === 'ar'
    // السكربت بيرسم الجدول؛ بيرجع يشتغل لما تتغيّر اللغة عشان النصوص
    useEffect(() => initAdminAuditLog(ar), [ar])

    return (
        <>
            <AppPageHead title={ar ? 'سجل العمليات | EVENTIFY' : 'Audit Log | EVENTIFY'} />
            <AdminMobileHeader />
            <div className="flex min-h-screen">
                <AdminSidebar />
                <main className="w-full flex-1 px-4 pt-6 pb-24 md:px-10 lg:pb-8">
                    <AdminTopbar title={{ en: 'Audit Log', ar: 'سجل التدقيق' }} />
                    <div className="stat-grid mb-8">
                        <div className="stat-card">
                            <div className="stat-card__top">
                                <span className="stat-card__icon">
                                    <span className="material-symbols-outlined">list_alt</span>
                                </span>
                            </div>
                            <p className="stat-card__value" id="audit-stat-total">
                                0
                            </p>
                            <p className="stat-card__label">{ar ? 'إجمالي النشاطات' : 'Total Activities'}</p>
                        </div>
                        <div className="stat-card">
                            <div className="stat-card__top">
                                <span className="stat-card__icon">
                                    <span className="material-symbols-outlined">today</span>
                                </span>
                            </div>
                            <p className="stat-card__value" id="audit-stat-today">
                                0
                            </p>
                            <p className="stat-card__label">{ar ? 'نشاطات اليوم' : "Today's Activities"}</p>
                        </div>
                        <div className="stat-card">
                            <div className="stat-card__top">
                                <span className="stat-card__icon">
                                    <span className="material-symbols-outlined">gpp_maybe</span>
                                </span>
                            </div>
                            <p className="stat-card__value" id="audit-stat-sensitive">
                                0
                            </p>
                            <p className="stat-card__label">{ar ? 'العمليات الحساسة' : 'Sensitive Operations'}</p>
                        </div>
                        <div className="stat-card">
                            <div className="stat-card__top">
                                <span className="stat-card__icon">
                                    <span className="material-symbols-outlined">error</span>
                                </span>
                            </div>
                            <p className="stat-card__value" id="audit-stat-failed">
                                0
                            </p>
                            <p className="stat-card__label">{ar ? 'النشاطات الفاشلة' : 'Failed Activities'}</p>
                        </div>
                    </div>
                    <section className="mb-8" data-no-reveal="">
                        <div className="mb-4 flex flex-col gap-3">
                            <div className="audit-filter-grid">
                                <input
                                    type="text"
                                    id="audit-search"
                                    className="input-primary"
                                    placeholder={ar ? 'ابحث في سجل التدقيق...' : 'Search the audit log...'}
                                />
                                <select
                                    id="audit-filter-type"
                                    className="input-primary"
                                    aria-label={ar ? 'نوع النشاط' : 'Activity type'}
                                >
                                    <option value="all">{ar ? 'الكل — نوع النشاط' : 'All — Activity Type'}</option>
                                </select>
                                <select
                                    id="audit-filter-role"
                                    className="input-primary"
                                    aria-label={ar ? 'الدور' : 'Role'}
                                >
                                    <option value="all">{ar ? 'الكل — الدور' : 'All — Role'}</option>
                                </select>
                                <select
                                    id="audit-filter-status"
                                    className="input-primary"
                                    aria-label={ar ? 'الحالة' : 'Status'}
                                >
                                    <option value="all">{ar ? 'الكل — الحالة' : 'All — Status'}</option>
                                </select>
                                <select
                                    id="audit-filter-location"
                                    className="input-primary"
                                    aria-label={ar ? 'الموقع' : 'Location'}
                                >
                                    <option value="all">{ar ? 'الكل — الموقع' : 'All — Location'}</option>
                                </select>
                            </div>
                            <div className="audit-filter-row">
                                <select
                                    id="audit-filter-range"
                                    className="input-primary"
                                    style={{ maxWidth: 180 }}
                                    aria-label={ar ? 'الفترة الزمنية' : 'Time period'}
                                >
                                    <option value="all">{ar ? 'كل الأوقات' : 'All Time'}</option>
                                    <option value="today">{ar ? 'اليوم' : 'Today'}</option>
                                    <option value="yesterday">{ar ? 'أمس' : 'Yesterday'}</option>
                                    <option value="7d">{ar ? 'آخر 7 أيام' : 'Last 7 Days'}</option>
                                    <option value="30d">{ar ? 'آخر 30 يوم' : 'Last 30 Days'}</option>
                                    <option value="custom">{ar ? 'نطاق مخصص' : 'Custom Range'}</option>
                                </select>
                                <div
                                    className="audit-custom-range"
                                    id="audit-custom-range"
                                    hidden={true}
                                >
                                    <input
                                        type="date"
                                        id="audit-range-start"
                                        className="input-primary"
                                        aria-label={ar ? 'تاريخ البداية' : 'Start date'}
                                    />
                                    <span className="text-on-surface-variant">–</span>
                                    <input
                                        type="date"
                                        id="audit-range-end"
                                        className="input-primary"
                                        aria-label={ar ? 'تاريخ النهاية' : 'End date'}
                                    />
                                </div>
                                <button
                                    type="button"
                                    id="btn-reset-filters"
                                    className="btn-secondary"
                                >
                                    <span
                                        className="material-symbols-outlined"
                                        style={{ fontSize: 18 }}
                                    >
                                        filter_alt_off
                                    </span>{" "}
                                    {ar ? 'مسح الفلاتر' : 'Clear Filters'}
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
                                <button type="button" id="btn-export" className="btn-secondary">
                                    <span
                                        className="material-symbols-outlined"
                                        style={{ fontSize: 18 }}
                                    >
                                        download
                                    </span>{" "}
                                    {ar ? 'تصدير CSV' : 'Export CSV'}
                                </button>
                            </div>
                        </div>
                        <div className="mb-4 flex items-center justify-between">
                            <h2 className="text-title-lg font-semibold">{ar ? 'سجل النشاطات' : 'Activity Log'}</h2>
                            <span className="live-dot-wrap">
                                <span className="live-dot" /> {ar ? 'مباشر' : 'Live'}
                            </span>
                        </div>
                        <div id="audit-skeleton" className="panel" hidden={true} style={{ display: "none" }}>
                            <p className="mb-4 text-on-surface-variant">
                                {ar ? 'جارٍ تحديث سجل التدقيق...' : 'Refreshing audit log...'}
                            </p>
                            <div className="skeleton skeleton-line" />
                            <div className="skeleton skeleton-line" />
                            <div className="skeleton skeleton-line" />
                        </div>
                        <div id="audit-empty" className="empty-state fade-in" hidden={true}>
                            <span className="empty-state__icon">
                                <span className="material-symbols-outlined" aria-hidden="true">
                                    history_toggle_off
                                </span>
                            </span>
                            <h3>{ar ? 'لا توجد نشاطات' : 'No activities found'}</h3>
                            <p>{ar ? 'لا يوجد نشاط مطابق للفلاتر الحالية.' : 'No activity matches the current filters.'}</p>
                            <button type="button" id="empty-reset-btn" className="btn-primary">
                                {ar ? 'مسح الفلاتر' : 'Clear Filters'}
                            </button>
                        </div>
                        <article className="panel panel--flush" id="audit-table-wrap">
                            <div className="table-scroll">
                                <table className="dash-table">
                                    <caption className="sr-only">{ar ? 'سجل التدقيق' : 'Audit Log'}</caption>
                                    <thead>
                                        <tr>
                                            <th data-sort="timestamp" data-dir="desc">
                                                {ar ? 'التاريخ والوقت' : 'Date & Time'} <span className="sort-arrow" />
                                            </th>
                                            <th data-sort="user">
                                                {ar ? 'المستخدم' : 'User'} <span className="sort-arrow" />
                                            </th>
                                            <th data-sort="action">
                                                {ar ? 'النشاط' : 'Activity'} <span className="sort-arrow" />
                                            </th>
                                            <th data-sort="type">
                                                {ar ? 'النوع' : 'Type'} <span className="sort-arrow" />
                                            </th>
                                            <th>{ar ? 'الموقع' : 'Location'}</th>
                                            <th data-sort="status">
                                                {ar ? 'الحالة' : 'Status'} <span className="sort-arrow" />
                                            </th>
                                            <th style={{ textAlign: "right" }}>{ar ? 'الإجراءات' : 'Actions'}</th>
                                        </tr>
                                    </thead>
                                    <tbody id="audit-tbody" />
                                </table>
                            </div>
                        </article>
                        <div className="mt-4 flex flex-col items-center gap-3 md:flex-row md:justify-between md:px-2">
                            <label
                                className="flex items-center gap-2 text-label-sm text-on-surface-variant"
                                style={{ whiteSpace: "nowrap" }}
                            >
                                {ar ? 'عدد الصفوف لكل صفحة' : 'Rows per page'}
                                <select
                                    id="audit-rows-per-page"
                                    className="input-primary"
                                    defaultValue={20}
                                    style={{ padding: "6px 10px", width: "auto" }}
                                >
                                    <option value={10}>10</option>
                                    <option value={20}>
                                        20
                                    </option>
                                    <option value={50}>50</option>
                                    <option value={100}>100</option>
                                </select>
                            </label>
                            <div className="pagination" id="audit-pagination" />
                        </div>
                    </section>
                </main>
            </div>
            {/* Activity Details */}
            <dialog
                className="confirm-dialog confirm-dialog--wide"
                id="audit-details-dialog"
            >
                <div
                    className="flex items-start justify-between gap-4"
                    style={{
                        position: "sticky",
                        top: 0,
                        background: "var(--surface)",
                        paddingBottom: 8,
                        zIndex: 1
                    }}
                >
                    <div>
                        <h3>{ar ? 'تفاصيل النشاط' : 'Activity Details'}</h3>
                        <p
                            id="audit-detail-id"
                            style={{ color: "var(--text-muted)", fontSize: 13, marginTop: 2 }}
                            className="mono"
                        />
                    </div>
                    <button
                        type="button"
                        id="btn-details-close"
                        className="rounded-full p-2"
                        aria-label={ar ? 'إغلاق التفاصيل' : 'Close details'}
                    >
                        <span className="material-symbols-outlined">close</span>
                    </button>
                </div>
                <div
                    className="stat-grid"
                    style={{
                        gridTemplateColumns: "1fr 1fr",
                        marginTop: 18,
                        marginBottom: 18
                    }}
                >
                    <div>
                        <p className="stat-card__label">{ar ? 'التاريخ والوقت' : 'Date & Time'}</p>
                        <p
                            id="audit-detail-time"
                            className="mono"
                            style={{ fontSize: 14, marginTop: 2 }}
                        />
                    </div>
                    <div>
                        <p className="stat-card__label">{ar ? 'المستخدم' : 'User'}</p>
                        <div
                            id="audit-detail-user"
                            style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 8,
                                marginTop: 4
                            }}
                        />
                    </div>
                    <div>
                        <p className="stat-card__label">{ar ? 'الإجراء' : 'Action'}</p>
                        <p id="audit-detail-action" style={{ marginTop: 2 }} />
                    </div>
                    <div>
                        <p className="stat-card__label">{ar ? 'الموقع' : 'Location'}</p>
                        <p id="audit-detail-location" style={{ marginTop: 2 }} />
                    </div>
                    <div>
                        <p className="stat-card__label">{ar ? 'الحالة' : 'Status'}</p>
                        <div id="audit-detail-status" style={{ marginTop: 4 }} />
                    </div>
                    <div>
                        <p className="stat-card__label">{ar ? 'عنوان IP' : 'IP Address'}</p>
                        <p id="audit-detail-ip" className="mono" style={{ marginTop: 2 }} />
                    </div>
                    <div>
                        <p className="stat-card__label">{ar ? 'معرّف الجلسة' : 'Session ID'}</p>
                        <p id="audit-detail-session" className="mono" style={{ marginTop: 2 }} />
                    </div>
                    <div>
                        <p className="stat-card__label">{ar ? 'الجهاز / المتصفح' : 'Device / Browser'}</p>
                        <p id="audit-detail-device" style={{ marginTop: 2 }} />
                    </div>
                    <div>
                        <p className="stat-card__label">{ar ? 'نظام التشغيل' : 'Operating System'}</p>
                        <p id="audit-detail-os" style={{ marginTop: 2 }} />
                    </div>
                </div>
                <div style={{ marginBottom: 18, padding: 14, background: "var(--surface-container-high, rgba(0,0,0,0.03))", borderRadius: 8 }}>
                    <p className="stat-card__label" style={{ fontWeight: 600 }}>{ar ? 'شرح العملية وتأثيرها على التدقيق' : 'Operation Explanation & Audit Impact'}</p>
                    <p id="audit-detail-notes" style={{ marginTop: 6, fontSize: 14, lineHeight: 1.6 }} />
                </div>
                <p className="stat-card__label" style={{ marginBottom: 6 }}>
                    {ar ? 'وقت التسجيل' : 'Recorded at'}
                </p>
                <div className="timeline" id="audit-detail-timeline" />
            </dialog>
            
        </>
    )
}
