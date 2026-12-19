/* Admin Reports page — labels + turning a backend snapshot into what the
   preview shows (summary cards, chart, table) and what the download uses. */

// قيم الفورم (من التصميم) → قيم الباك
export const TYPE_KEYS = { Users: 'users', Events: 'events', Registration: 'registrations', Organizations: 'organizations' };
export const PERIOD_KEYS = { today: 'today', week: 'this_week', month: 'this_month', '3m': 'last_3_months', year: 'this_year', custom: 'custom' };

const TYPE_LABELS = {
    users: { en: 'Users', ar: 'المستخدمون' },
    events: { en: 'Events', ar: 'الفعاليات' },
    registrations: { en: 'Registrations', ar: 'التسجيلات' },
    organizations: { en: 'Organizations', ar: 'المنظمات' },
};
const PERIOD_LABELS = {
    today: { en: 'Today', ar: 'اليوم' },
    this_week: { en: 'This Week', ar: 'هذا الأسبوع' },
    this_month: { en: 'This Month', ar: 'هذا الشهر' },
    last_3_months: { en: 'Last 3 Months', ar: 'آخر 3 أشهر' },
    this_year: { en: 'This Year', ar: 'هذا العام' },
};
const VALUE_LABELS = {
    // الأدوار والحالات
    student: { en: 'Participant', ar: 'مشارك' }, organization: { en: 'Organization', ar: 'منظمة' },
    active: { en: 'Active', ar: 'نشط' }, suspended: { en: 'Suspended', ar: 'معلّق' }, banned: { en: 'Banned', ar: 'محظور' },
    pending: { en: 'Pending', ar: 'قيد المراجعة' }, approved: { en: 'Verified', ar: 'موثّقة' }, rejected: { en: 'Rejected', ar: 'مرفوض' },
    confirmed: { en: 'Accepted', ar: 'مقبول' }, cancelled: { en: 'Withdrawn', ar: 'منسحب' },
    // أنواع الفعاليات
    event: { en: 'Event', ar: 'فعالية' }, workshop: { en: 'Workshop', ar: 'ورشة عمل' },
    competition: { en: 'Competition', ar: 'مسابقة' }, course: { en: 'Course', ar: 'دورة' },
    // أنواع المنظمات
    University: { en: 'University', ar: 'جامعة' }, Company: { en: 'Company', ar: 'شركة' }, NGO: { en: 'NGO', ar: 'منظمة غير ربحية' },
    Government: { en: 'Government', ar: 'جهة حكومية' }, Startup: { en: 'Startup', ar: 'شركة ناشئة' }, Other: { en: 'Other', ar: 'أخرى' },
};

const pick = (map, key, isAr) => map[key]?.[isAr ? 'ar' : 'en'] ?? key ?? '—';
export const typeLabel = (type, isAr) => pick(TYPE_LABELS, type, isAr);
const valueLabel = (v, isAr) => pick(VALUE_LABELS, v, isAr);

const num = (n, isAr) => Number(n ?? 0).toLocaleString(isAr ? 'ar-u-nu-latn' : 'en');
const pct = (n) => `${Number(n ?? 0)}%`;

// تاريخ بتوقيت عمّان (YYYY-MM-DD)
const ammanDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Amman', year: 'numeric', month: '2-digit', day: '2-digit' });
export function dayOf(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '—' : ammanDay.format(d);
}

export function periodLabel(period, isAr) {
    if (!period) return '—';
    if (period.type === 'custom') return `${period.start_date} – ${period.end_date}`;
    return pick(PERIOD_LABELS, period.type, isAr);
}

// صف من GET /admin/reports → صف الجدول
export function toReportRow(r, isAr) {
    return {
        id: r.id,
        name: r.name,
        type: r.type,
        typeText: typeLabel(r.type, isAr),
        period: periodLabel(r.period, isAr),
        createdBy: r.created_by?.name || '—',
        date: dayOf(r.generated_at),
        format: r.format === 'excel' ? 'Excel' : 'PDF',
    };
}

const t = (isAr, en, ar) => (isAr ? ar : en);

// snapshot من الباك → { summary, chart, table: { headers, rows, note } }
export function buildPreview(snapshot, isAr) {
    const s = snapshot || {};
    const totals = s.totals || {};
    const table = s.table || { rows: [], total: 0, truncated: false };
    const note = table.truncated
        ? t(isAr, `Showing the first ${table.rows.length} of ${table.total} rows.`, `معروض أول ${table.rows.length} من أصل ${table.total} صف.`)
        : '';

    switch (s.type) {
        case 'users':
            return {
                summary: [
                    { label: t(isAr, 'Total Users', 'إجمالي المستخدمين'), value: num(totals.total_users, isAr) },
                    { label: t(isAr, 'New This Period', 'جدد بهذه الفترة'), value: num(totals.new_users, isAr) },
                    { label: t(isAr, 'Active Users', 'المستخدمون النشطون'), value: num(totals.active_users, isAr) },
                    { label: t(isAr, 'Suspended Accounts', 'الحسابات المعلّقة'), value: num(totals.suspended_users, isAr) },
                ],
                chart: {
                    type: 'line',
                    labels: (s.series || []).map(b => b.label),
                    datasets: [{ label: t(isAr, 'New users', 'مستخدمون جدد'), data: (s.series || []).map(b => (b.students || 0) + (b.organizations || 0)) }],
                },
                table: {
                    headers: [t(isAr, 'User', 'المستخدم'), t(isAr, 'Role', 'الدور'), t(isAr, 'Status', 'الحالة'), t(isAr, 'Joined', 'تاريخ الانضمام')],
                    rows: table.rows.map(r => [r.name, valueLabel(r.role, isAr), valueLabel(r.status, isAr), dayOf(r.joined_at)]),
                    note,
                },
            };
        case 'events':
            return {
                summary: [
                    { label: t(isAr, 'Total Events', 'إجمالي الفعاليات'), value: num(totals.total_events, isAr) },
                    { label: t(isAr, 'Active Events', 'الفعاليات النشطة'), value: num(totals.active_events, isAr) },
                    { label: t(isAr, 'Registrations', 'التسجيلات'), value: num(totals.registrations, isAr) },
                    { label: t(isAr, 'Acceptance Rate', 'نسبة القبول'), value: pct(totals.acceptance_rate) },
                ],
                chart: {
                    type: 'doughnut',
                    labels: (s.by_type || []).map(x => valueLabel(x.type, isAr)),
                    datasets: [{ data: (s.by_type || []).map(x => x.count) }],
                },
                table: {
                    headers: [t(isAr, 'Event', 'الفعالية'), t(isAr, 'Type', 'النوع'), t(isAr, 'Applicants', 'المتقدّمون')],
                    rows: table.rows.map(r => [r.event?.title || '—', valueLabel(r.event?.type, isAr), r.applicants ?? 0]),
                    note,
                },
            };
        case 'registrations':
            return {
                summary: [
                    { label: t(isAr, 'Total Registrations', 'إجمالي التسجيلات'), value: num(totals.total, isAr) },
                    { label: t(isAr, 'Accepted', 'المقبولة'), value: num(totals.accepted, isAr) },
                    { label: t(isAr, 'Pending', 'قيد المراجعة'), value: num(totals.pending, isAr) },
                    { label: t(isAr, 'Rejected', 'المرفوضة'), value: num(totals.rejected, isAr) },
                ],
                chart: {
                    type: 'bar',
                    labels: [t(isAr, 'Accepted', 'المقبولة'), t(isAr, 'Pending', 'قيد المراجعة'), t(isAr, 'Rejected', 'المرفوضة')],
                    datasets: [{ label: t(isAr, 'Registrations', 'التسجيلات'), data: [totals.accepted || 0, totals.pending || 0, totals.rejected || 0] }],
                },
                table: {
                    headers: [t(isAr, 'Target', 'الفعالية'), t(isAr, 'Type', 'النوع'), t(isAr, 'Application Status', 'حالة الطلب'), t(isAr, 'Date', 'التاريخ')],
                    rows: table.rows.map(r => [r.event?.title || '—', valueLabel(r.event?.type, isAr), valueLabel(r.status, isAr), dayOf(r.applied_at)]),
                    note,
                },
            };
        case 'organizations':
        default:
            return {
                summary: [
                    { label: t(isAr, 'Total Organizations', 'إجمالي المنظمات'), value: num(totals.total_organizations, isAr) },
                    { label: t(isAr, 'Verified', 'الموثّقة'), value: num(totals.verified, isAr) },
                    { label: t(isAr, 'Opportunities Published', 'الفرص المنشورة'), value: num(totals.published_opportunities, isAr) },
                    { label: t(isAr, 'Pending Verification', 'بانتظار التوثيق'), value: num(totals.awaiting_verification, isAr) },
                ],
                chart: {
                    type: 'bar',
                    labels: (s.top_organizations || []).map(o => o.name),
                    datasets: [{ label: t(isAr, 'Opportunities published', 'الفرص المنشورة'), data: (s.top_organizations || []).map(o => o.published_events) }],
                },
                table: {
                    headers: [t(isAr, 'Organization', 'المنظمة'), t(isAr, 'Type', 'النوع'), t(isAr, 'Verified', 'موثّقة'), t(isAr, 'Events', 'الفعاليات')],
                    rows: table.rows.map(r => [r.name, valueLabel(r.type, isAr), r.verified ? t(isAr, 'Yes', 'نعم') : t(isAr, 'No', 'لا'), r.published_events ?? 0]),
                    note,
                },
            };
    }
}
