import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
// Chart with the app's language plugin registered (loaded only by chart pages)
import Chart from '../../i18n/chartLocalization'
import { Link, useSearchParams } from 'react-router-dom'
import AppPageHead from '../../components/app/AppPageHead'
import { toast } from '../../utils/toast.js'
import { downloadReport } from '../../utils/reportDownload.js'
import { useOrgPageControls } from './useOrgPageControls.js'
import { eventService } from '../../services/organization/eventService.js'
import { reportService } from '../../services/organization/reportService.js'
import { useMotion } from '../../hooks/useMotion'
import LangToggleBtn from '../../components/org/LangToggleBtn'
import '../../styles/org/sidebar.css'
import OrgSidebar, { OrgMobileHeader } from '../../components/org/OrgSidebar'
import { useAuth } from '../../hooks/useAuth'
import { useLanguage } from '../../hooks/useLanguage'
import { OrgNotifMenu, OrgProfileMenu } from '../../components/org/OrgTopbarMenus'
import '../../styles/admin/admin.css'
import '../../styles/org/org-dashboard.css'
import '../../styles/org/org-reports.css'

const PAGE_SIZE = 6

// زر "عرض التقرير" في صفحة الفرص يرسل ?event=<slug>؛ نحوّله لاسم الفعالية (GET /org/events/{slug})
function useEventNameFromId(eventId) {
    const [loaded, setLoaded] = useState({ id: null, name: null })
    useEffect(() => {
        if (!eventId) return
        let cancelled = false
        eventService.showEvent(eventId)
            .then(res => { if (!cancelled) setLoaded({ id: eventId, name: res.data?.title || null }) })
            .catch(() => { if (!cancelled) setLoaded({ id: eventId, name: null }) })
        return () => { cancelled = true }
    }, [eventId])
    return eventId && loaded.id === eventId ? loaded.name : null
}

function normalizeEventName(name) {
    return String(name || '').trim().toLowerCase()
}


// المصدر الوحيد لأنواع التقارير: أسماؤها وأوصافها تُستخدم في الإنشاء السريع والفلتر ونافذة الإنشاء والجدول
const REPORT_TYPES = [
    { type: 'Event Performance', icon: 'trophy', title: { en: 'Event Performance', ar: 'أداء الفعالية' }, desc: { en: 'How one event compares with your other events.', ar: 'مقارنة أداء فعالية واحدة بباقي فعاليات المنظمة.' } },
    { type: 'Registration Report', icon: 'how_to_reg', title: { en: 'Registration Report', ar: 'تقرير التسجيلات' }, desc: { en: 'Accepted, pending and rejected applications.', ar: 'الطلبات المقبولة وقيد المراجعة والمرفوضة لكل فعالية.' } },
    { type: 'Participant Report', icon: 'group', title: { en: 'Participant Report', ar: 'تقرير المشاركين' }, desc: { en: 'Accepted participants by specialization and location.', ar: 'توزيع المشاركين المقبولين حسب التخصص والمدينة.' } },
    { type: 'Engagement Report', icon: 'bolt', title: { en: 'Engagement Report', ar: 'تقرير التفاعل' }, desc: { en: 'Views, saves and shares vs. applications.', ar: 'المشاهدات والمحفوظات والمشاركات مقارنة بالتقديم.' } },
    { type: 'Overall Organization Report', icon: 'apartment', title: { en: 'Organization Report', ar: 'تقرير المنظمة الشامل' }, desc: { en: 'A full summary across all your events.', ar: 'ملخص شامل لجميع فعاليات المنظمة.' } },
]

// أنواع الواجهة ↔ أنواع الخادم (Report::TYPES / PERIOD_TYPES / FORMATS)
const TYPE_TO_API = {
    'Event Performance': 'event_performance',
    'Registration Report': 'registrations',
    'Participant Report': 'participants',
    'Engagement Report': 'engagement',
    'Overall Organization Report': 'comprehensive',
}
const invert = obj => Object.fromEntries(Object.entries(obj).map(([k, v]) => [v, k]))
const TYPE_FROM_API = invert(TYPE_TO_API)
const PERIOD_TO_API = { 'This Week': 'this_week', 'This Month': 'this_month', 'Last 3 Months': 'last_3_months', 'This Year': 'this_year', Custom: 'custom' }
const PERIOD_FROM_API = invert(PERIOD_TO_API)
const FORMAT_FROM_API = { pdf: 'PDF', excel: 'Excel' }

// الخادم يرسل أسماء المدن والتخصصات بالعربية فقط؛ للواجهة الإنجليزية نترجمها من المفتاح
const CITY_EN = { amman: 'Amman', irbid: 'Irbid', zarqa: 'Zarqa', balqa: 'Balqa', madaba: 'Madaba', karak: 'Karak', tafilah: 'Tafilah', maan: "Ma'an", aqaba: 'Aqaba', jerash: 'Jerash', ajloun: 'Ajloun', mafraq: 'Mafraq', unspecified: 'Unspecified' }
const MAJOR_EN = { it: 'IT & Programming', engineering: 'Engineering', data_ai: 'Data Science & AI', business: 'Business & Entrepreneurship', design: 'Design & UX', other: 'Other', unspecified: 'Unspecified' }
const distLabel = (item, dict, isAr) => (isAr ? item.label : (dict[item.key] || item.label))

// "2026-09-04" بتوقيت عمّان (مثل ما يحسب الخادم الفترات)
function ammanDate(iso) {
    if (!iso) return ''
    const d = new Date(iso)
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-CA', { timeZone: 'Asia/Amman' })
}

// شكل التقرير في الواجهة (مطابق لما كانت تتوقعه الصفحة) من استجابة الخادم
function reportFromApi(r) {
    return {
        id: r.id,
        name: r.name,
        type: TYPE_FROM_API[r.type] || r.type,
        // An event performance report whose event was deleted comes without its
        // event: it covered one event, not all of them.
        event: r.event?.title || (r.type === 'event_performance' ? DELETED_EVENT : 'All Events'),
        period: PERIOD_FROM_API[r.period?.type] || 'Custom',
        periodStart: r.period?.start_date || '',
        periodEnd: r.period?.end_date || '',
        date: ammanDate(r.generated_at),
        format: FORMAT_FROM_API[r.format] || r.format,
        snapshot: r.snapshot || null,
    }
}

function getLocalizedType(type, isAr) {
    const found = REPORT_TYPES.find(t => t.type === type)
    return found ? (isAr ? found.title.ar : found.title.en) : type
}

const DELETED_EVENT = 'Deleted event'

// The first field error of a 422 (e.g. "The report name is required."), else the general message.
function firstApiError(err) {
    const errors = err?.errors && typeof err.errors === 'object' ? Object.values(err.errors).flat() : []
    return errors.find(Boolean) || err?.message || ''
}

function getLocalizedEvent(ev, isAr) {
    if (ev === DELETED_EVENT) return isAr ? 'فعالية محذوفة' : 'Deleted event'
    if (!ev || ev === 'All Events') return isAr ? 'جميع الفعاليات' : 'All Events'
    return ev
}

// الفترة المخصصة تُعرض بتاريخيها؛ الباقي باسمه
function getLocalizedPeriod(r, isAr) {
    if (!r) return ''
    if (r.period === 'Custom') return r.periodStart && r.periodEnd ? `${r.periodStart} - ${r.periodEnd}` : (isAr ? 'فترة مخصصة' : 'Custom')
    const map = {
        'This Month': isAr ? 'هذا الشهر' : 'This Month',
        'Last 3 Months': isAr ? 'آخر 3 أشهر' : 'Last 3 Months',
        'This Week': isAr ? 'هذا الأسبوع' : 'This Week',
        'This Year': isAr ? 'هذا العام' : 'This Year',
    }
    return map[r.period] || r.period
}

// يحوّل الأرقام المحفوظة في التقرير (snapshot) إلى ما تعرضه المعاينة والتصدير: بطاقات + رسم + جدول.
// لا حسابات هنا: كل رقم جاهز من الخادم (النسب بخانة عشرية واحدة، والمقارنة والترتيب محسوبان).
function buildPreview(type, snap, isAr = false) {
    const s = snap || {}
    const num = v => Number(v || 0).toLocaleString('en-US')
    const rate = v => (Number(v) || 0) + '%'
    const title = row => row.event?.title || ''
    const L = {
        event: isAr ? 'الفعالية' : 'Event',
        views: isAr ? 'المشاهدات' : 'Views',
        applicants: isAr ? 'المتقدمين' : 'Applicants',
        accepted: isAr ? 'المقبولين' : 'Accepted',
        pending: isAr ? 'قيد المراجعة' : 'Pending',
        rejected: isAr ? 'المرفوضين' : 'Rejected',
        saves: isAr ? 'المحفوظات' : 'Saves',
        shares: isAr ? 'المشاركات' : 'Shares',
        conversion: isAr ? 'نسبة التحويل' : 'Conversion Rate',
        acceptance: isAr ? 'نسبة القبول' : 'Acceptance Rate',
    }

    switch (type) {
        case 'Registration Report': {
            const t = s.totals || {}
            const rows = s.events || []
            return {
                summary: [
                    { label: isAr ? 'إجمالي المتقدمين' : 'Total Applicants', value: num(t.applicants) },
                    { label: L.accepted, value: num(t.accepted) },
                    { label: L.pending, value: num(t.pending) },
                    { label: L.rejected, value: num(t.rejected) },
                ],
                chart: {
                    type: 'doughnut',
                    labels: [L.accepted, L.pending, L.rejected],
                    datasets: [{ data: [t.accepted || 0, t.pending || 0, t.rejected || 0], backgroundColor: ['#1E7A4F', '#8A5A00', '#FF4D2E'] }],
                },
                table: {
                    headers: [L.event, L.applicants, L.accepted, L.pending, L.rejected],
                    rows: rows.map(e => [title(e), e.applicants, e.accepted, e.pending, e.rejected]),
                },
            }
        }

        case 'Participant Report': {
            // المشاركون = المقبولون فقط
            const majors = s.by_major || []
            const cities = s.by_city || []
            const total = s.total || 0
            const topMajor = majors[0]
            const topCity = cities[0]
            return {
                summary: [
                    { label: isAr ? 'المشاركين المقبولين' : 'Accepted Participants', value: num(total) },
                    { label: isAr ? 'التخصص الأبرز' : 'Top Specialization', value: topMajor ? distLabel(topMajor, MAJOR_EN, isAr) : '—' },
                    { label: isAr ? 'المدينة الأكثر مشاركة' : 'Top Location', value: topCity ? distLabel(topCity, CITY_EN, isAr) : '—' },
                    { label: isAr ? 'عدد التخصصات' : 'Specializations', value: majors.length },
                ],
                chart: {
                    type: 'doughnut',
                    labels: majors.map(m => distLabel(m, MAJOR_EN, isAr)),
                    datasets: [{ data: majors.map(m => m.count) }],
                },
                table: {
                    headers: isAr ? ['المدينة / المحافظة', 'عدد المشاركين', 'النسبة'] : ['Location', 'Participants', 'Share'],
                    rows: cities.map(c => [distLabel(c, CITY_EN, isAr), c.count, rate(c.percent)]),
                },
            }
        }

        case 'Engagement Report': {
            const t = s.totals || {}
            const rows = s.events || []
            return {
                summary: [
                    { label: L.views, value: num(t.views) },
                    { label: L.saves, value: num(t.saves) },
                    { label: L.shares, value: num(t.shares) },
                    { label: L.conversion, value: rate(t.conversion_rate) },
                ],
                // كل القيم نسب من المشاهدات حتى تكون على نفس المقياس
                chart: {
                    type: 'bar',
                    percent: true,
                    labels: isAr ? ['نسبة الحفظ', 'نسبة المشاركة', 'نسبة التحويل'] : ['Save Rate', 'Share Rate', 'Conversion Rate'],
                    datasets: [{ label: isAr ? '% من المشاهدات' : '% of views', data: [t.save_rate || 0, t.share_rate || 0, t.conversion_rate || 0] }],
                },
                table: {
                    headers: [L.event, L.views, L.saves, L.shares, L.applicants, L.conversion],
                    rows: rows.map(e => [title(e), e.views, e.saves, e.shares, e.applicants, rate(e.conversion_rate)]),
                },
            }
        }

        case 'Overall Organization Report': {
            const t = s.totals || {}
            const rows = s.events || []
            return {
                summary: [
                    { label: isAr ? 'إجمالي الفعاليات' : 'Total Events', value: t.events_count || 0 },
                    { label: isAr ? 'إجمالي المتقدمين' : 'Total Applicants', value: num(t.applicants) },
                    { label: L.conversion, value: rate(t.conversion_rate) },
                    { label: L.acceptance, value: rate(t.acceptance_rate) },
                ],
                // حالة الطلبات لكل فعالية (معلومة غير موجودة في الجدول)
                chart: {
                    type: 'bar',
                    stacked: true,
                    legend: true,
                    horizontal: true,
                    labels: rows.map(title),
                    datasets: [
                        { label: L.accepted, data: rows.map(e => e.accepted), backgroundColor: 'rgba(30,122,79,0.8)', borderColor: '#1E7A4F' },
                        { label: L.pending, data: rows.map(e => e.pending), backgroundColor: 'rgba(138,90,0,0.7)', borderColor: '#8A5A00' },
                        { label: L.rejected, data: rows.map(e => e.rejected), backgroundColor: 'rgba(255,77,46,0.8)', borderColor: '#FF4D2E' },
                    ],
                },
                table: {
                    headers: [L.event, L.views, L.applicants, L.accepted, L.conversion, L.acceptance],
                    rows: rows.map(e => [title(e), e.views, e.applicants, e.accepted, rate(e.conversion_rate), rate(e.acceptance_rate)]),
                },
            }
        }

        default: {
            // أداء الفعالية: نسبة تحويلها مقارنة ببقية فعاليات المنظمة (الفعالية المختارة بلون مميز)
            const m = s.metrics || {}
            const cmp = s.comparison || {}
            const list = s.events || []
            const n = list.length
            // المقارنة بلغة بسيطة: "أعلى من المتوسط بـ 23%" / "أقل من المتوسط بـ 22%"
            // الرقم معزول (LRI/PDI) حتى لا تنقلب علامة % في الواجهة العربية
            const iso = t => String.fromCharCode(0x2066) + t + String.fromCharCode(0x2069)
            const compare = diff => {
                const p = Math.abs(diff || 0)
                if (p === 0) return isAr ? 'مساوٍ للمتوسط تقريباً' : 'About average'
                if (diff > 0) return isAr ? `أعلى من المتوسط بـ ${iso(p + '%')}` : `${p}% above average`
                return isAr ? `أقل من المتوسط بـ ${iso(p + '%')}` : `${p}% below average`
            }
            const ordinal = r => {
                if (isAr) return ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة', 'التاسعة', 'العاشرة'][r - 1] || `رقم ${r}`
                const sfx = r % 100 >= 11 && r % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[r % 10] || 'th')
                return r + sfx
            }
            const rankLabel = c => (c.rank ? (isAr ? `${ordinal(c.rank)} من ${c.out_of}` : `${ordinal(c.rank)} of ${c.out_of}`) : '—')
            const countRow = (label, key) => {
                const c = cmp[key] || {}
                return [label, Number(c.average || 0).toLocaleString('en-US', { maximumFractionDigits: 1 }), c.average ? compare(c.difference_percent) : '—', rankLabel(c)]
            }
            const rateRow = (label, key) => {
                const c = cmp[key] || {}
                return [label, rate(c.average), c.average ? compare(c.difference_percent) : '—', rankLabel(c)]
            }
            return {
                summary: [
                    { label: L.views, value: num(m.views) },
                    { label: L.applicants, value: num(m.applicants) },
                    { label: L.conversion, value: rate(m.conversion_rate) },
                    { label: L.acceptance, value: rate(m.acceptance_rate) },
                ],
                chart: {
                    type: 'bar',
                    percent: true,
                    horizontal: true,
                    labels: list.map(title),
                    datasets: [{
                        label: L.conversion,
                        data: list.map(e => e.conversion_rate),
                        backgroundColor: list.map(e => (e.selected ? 'rgba(255,77,46,0.85)' : 'rgba(128,128,128,0.25)')),
                        borderColor: list.map(e => (e.selected ? '#FF4D2E' : 'rgba(128,128,128,0.4)')),
                    }],
                },
                table: {
                    headers: isAr
                        ? ['المؤشر', 'متوسط كل فعالياتك', 'المقارنة', 'الترتيب بين فعالياتك']
                        : ['Metric', 'Average of all your events', 'Comparison', 'Rank among your events'],
                    note: isAr
                        ? `المتوسط هو الرقم العادي لفعالياتك الـ ${n}. الترتيب من الأعلى (الأولى) إلى الأقل.`
                        : `The average is the typical value across your ${n} events. Rank goes from highest (1st) to lowest.`,
                    rows: [
                        countRow(L.views, 'views'),
                        countRow(L.applicants, 'applicants'),
                        rateRow(L.conversion, 'conversion_rate'),
                        rateRow(L.acceptance, 'acceptance_rate'),
                    ],
                },
            }
        }
    }
}

// أرقام التقرير المحفوظة: من القائمة إن كانت موجودة، وإلا من الخادم (GET /org/reports/{id})
async function loadSnapshot(report) {
    if (report.snapshot) return report.snapshot
    const res = await reportService.showReport(report.id)
    return res.data?.snapshot || {}
}

async function exportReport(report, formatOverride, isAr = false) {
    const snapshot = await loadSnapshot(report)
    const content = buildPreview(report.type, snapshot, isAr)
    downloadReport({
        name: report.name,
        format: formatOverride || report.format,
        meta: [getLocalizedType(report.type, isAr), getLocalizedEvent(report.event, isAr), getLocalizedPeriod(report, isAr), `${isAr ? 'تاريخ التوليد' : 'Created'} ${formatDate(report.date, isAr)}`].join(' - '),
        summary: content.summary,
        headers: content.table.headers,
        rows: content.table.rows,
    })
}

function SortArrow({ dir }) {
    return <span className="sort-arrow" data-dir={dir} />
}

// عناوين أقسام المعاينة (الرسم والجدول) لكل نوع تقرير
const PREVIEW_SECTIONS = {
    'Event Performance': { chart: { ar: 'نسبة التحويل مقارنة بفعالياتك', en: 'Conversion rate vs. your events' }, table: { ar: 'مقارنة بمتوسط فعالياتك', en: 'Compared with your events average' } },
    'Registration Report': { chart: { ar: 'توزيع حالة الطلبات', en: 'Application status' }, table: { ar: 'الطلبات حسب الفعالية', en: 'Applications by event' } },
    'Participant Report': { chart: { ar: 'المشاركون حسب التخصص', en: 'Participants by specialization' }, table: { ar: 'المشاركون حسب المدينة', en: 'Participants by location' } },
    'Engagement Report': { chart: { ar: 'نسب التفاعل من المشاهدات', en: 'Engagement as % of views' }, table: { ar: 'التفاعل حسب الفعالية', en: 'Engagement by event' } },
    'Overall Organization Report': { chart: { ar: 'حالة الطلبات لكل فعالية', en: 'Application status by event' }, table: { ar: 'ملخص الفعاليات', en: 'Events summary' } },
}

const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// عدّاد يصعد من الصفر إلى القيمة (للأرقام فقط؛ النصوص تظهر كما هي)
function CountUp({ value }) {
    const str = String(value)
    const match = str.match(/^([\d,]+(?:\.\d+)?)(%?)$/)
    const [display, setDisplay] = useState(match && !prefersReducedMotion() ? '0' + match[2] : str)
    useEffect(() => {
        if (!match || prefersReducedMotion()) { setDisplay(str); return }
        const target = parseFloat(match[1].replace(/,/g, ''))
        const decimals = (match[1].split('.')[1] || '').length
        const grouped = match[1].includes(',')
        const start = performance.now()
        const duration = 900
        let raf
        const tick = now => {
            const p = Math.min(1, (now - start) / duration)
            const v = target * (1 - Math.pow(1 - p, 3))
            const text = grouped
                ? v.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
                : v.toFixed(decimals)
            setDisplay(text + match[2])
            if (p < 1) raf = requestAnimationFrame(tick)
        }
        raf = requestAnimationFrame(tick)
        return () => cancelAnimationFrame(raf)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [str])
    return <>{display}</>
}

const TREND_UP_RE = /^(أعلى من المتوسط|\d+% above average)/
const TREND_DOWN_RE = /^(أقل من المتوسط|\d+% below average)/
const TREND_EVEN_RE = /^(مساوٍ للمتوسط|About average)/
const RANK_RE = /^(الأولى|الثانية|الثالثة|الرابعة|الخامسة|السادسة|السابعة|الثامنة|التاسعة|العاشرة|رقم \d+|\d+(?:st|nd|rd|th)) (من|of) \d+$/
const PERCENT_RE = /^\d+(\.\d+)?%$/

// خلية جدول المعاينة: الفرق بسهم ملوّن، الترتيب بشارة، والنسب بشريط صغير
function PreviewCell({ value, barMax }) {
    const str = String(value)
    const trend = TREND_UP_RE.test(str) ? 'up' : TREND_DOWN_RE.test(str) ? 'down' : TREND_EVEN_RE.test(str) ? 'even' : null
    if (trend) {
        return (
            <span className={`report-trend report-trend--${trend}`}>
                <span className="material-symbols-outlined" aria-hidden="true">{{ up: 'arrow_upward', down: 'arrow_downward', even: 'drag_handle' }[trend]}</span>
                {str}
            </span>
        )
    }
    const rank = str.match(RANK_RE)
    if (rank) return <span className={`report-rank${rank[1] === 'الأولى' || rank[1] === '1st' ? ' report-rank--top' : ''}`}>{str}</span>
    if (barMax && PERCENT_RE.test(str)) {
        return (
            <span className="report-bar-cell">
                <span className="report-bar-cell__value">{str}</span>
                <span className="report-bar-cell__track"><span style={{ '--w': `${(parseFloat(str) / barMax) * 100}%` }} /></span>
            </span>
        )
    }
    return str
}

// "4 سبتمبر 2026" / "4 September 2026" بأرقام لاتينية مثل بقية الصفحة
function formatDate(iso, isAr) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || ''
    const d = new Date(iso + 'T00:00:00')
    return d.toLocaleDateString(isAr ? 'ar-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}

// شارة نوع التقرير بنفس أيقونة الإنشاء السريع
function TypeChip({ type, isAr }) {
    const meta = REPORT_TYPES.find(t => t.type === type)
    return (
        <span className="reports-type-chip" data-type={type}>
            {meta && <span className="material-symbols-outlined" aria-hidden="true">{meta.icon}</span>}
            {getLocalizedType(type, isAr)}
        </span>
    )
}

// قائمة "⋯" للإجراءات الأقل استخداماً. اللوحة position:fixed حتى لا يقصّها overflow الجدول
function RowMenu({ label, items }) {
    const [pos, setPos] = useState(null)
    const btnRef = useRef(null)
    const openedAt = useRef(null)
    useEffect(() => {
        if (!pos) return
        const close = () => setPos(null)
        // يُغلق فقط إذا تحرك الزر فعلاً (تمرير حقيقي)، لا مع أحداث تمرير صغيرة لحظة الفتح
        const onScroll = () => {
            const r = btnRef.current?.getBoundingClientRect()
            if (!r || !openedAt.current || Math.abs(r.top - openedAt.current.top) > 4 || Math.abs(r.left - openedAt.current.left) > 4) close()
        }
        const onKey = e => { if (e.key === 'Escape') close() }
        window.addEventListener('scroll', onScroll, true)
        window.addEventListener('resize', close)
        window.addEventListener('keydown', onKey)
        return () => {
            window.removeEventListener('scroll', onScroll, true)
            window.removeEventListener('resize', close)
            window.removeEventListener('keydown', onKey)
        }
    }, [pos])
    function toggle(e) {
        e.stopPropagation()
        if (pos) { setPos(null); return }
        const r = btnRef.current.getBoundingClientRect()
        openedAt.current = { top: r.top, left: r.left }
        const rtl = document.documentElement.dir === 'rtl' || btnRef.current.closest('[dir="rtl"]')
        // تفتح للأعلى إذا لم تكن هناك مساحة كافية تحت الزر
        const PANEL_HEIGHT = 110
        const vertical = r.bottom + 6 + PANEL_HEIGHT > window.innerHeight
            ? { bottom: window.innerHeight - r.top + 6 }
            : { top: r.bottom + 6 }
        setPos(rtl ? { ...vertical, left: Math.max(8, r.left), dir: 'rtl' } : { ...vertical, right: Math.max(8, window.innerWidth - r.right), dir: 'ltr' })
    }
    return (
        <span className="row-menu">
            <button ref={btnRef} type="button" title={label} aria-label={label} aria-haspopup="menu" aria-expanded={Boolean(pos)} onClick={toggle}>
                <span className="material-symbols-outlined text-[18px]">more_horiz</span>
            </button>
            {pos && createPortal(
                <>
                    <span className="row-menu__scrim" onClick={e => { e.stopPropagation(); setPos(null) }} />
                    <div className="row-menu__panel" role="menu" dir={pos.dir} style={{ position: 'fixed', zIndex: 70, top: pos.top ?? 'auto', bottom: pos.bottom ?? 'auto', left: pos.left ?? 'auto', right: pos.right ?? 'auto' }}>
                        {items.map(item => (
                            <button key={item.label} type="button" role="menuitem" className={item.danger ? 'is-danger' : ''}
                                onClick={e => { e.stopPropagation(); setPos(null); item.onClick() }}>
                                <span className="material-symbols-outlined" aria-hidden="true">{item.icon}</span>
                                {item.label}
                            </button>
                        ))}
                    </div>
                </>,
                document.body
            )}
        </span>
    )
}

export default function OrgReportCenter() {
    useOrgPageControls({ mobileNavigation: false })
    const { account } = useAuth()
    const { language, isRtl } = useLanguage()
    const isAr = Boolean(isRtl || language?.startsWith('ar'))
    const orgName = account?.name || ''
    useMotion([])

    const [reports, setReports] = useState([])
    const [summary, setSummary] = useState(null) // meta.summary من الخادم (البطاقات الأربع)
    const [loading, setLoading] = useState(true)
    const [options, setOptions] = useState({ events: [] }) // الفعاليات المتاحة للتقارير (منشورة/منتهية)
    const [search, setSearch] = useState('')
    const [filterType, setFilterType] = useState('all')
    const [searchParams] = useSearchParams()
    const requestedEventId = searchParams.get('event')
    const requestedEventName = useEventNameFromId(requestedEventId)
    const [filterEvent, setFilterEvent] = useState(() => requestedEventName || 'all')
    useEffect(() => {
        if (requestedEventName) setFilterEvent(requestedEventName)
    }, [requestedEventName])
    const eventNames = options.events.map(e => e.title)
    const eventFilterOptions = requestedEventName && !eventNames.some(o => normalizeEventName(o) === normalizeEventName(requestedEventName))
        ? [...eventNames, requestedEventName]
        : eventNames
    const [sortKey, setSortKey] = useState('date')
    const [sortDir, setSortDir] = useState('desc')
    const [page, setPage] = useState(1)
    const [refreshing, setRefreshing] = useState(false)
    // البحث والترتيب والفلاتر والصفحات كلها من الخادم؛ هنا الصفحة الحالية وعدّادها فقط
    const [listMeta, setListMeta] = useState({ total: 0, lastPage: 1 })
    const [optionsReady, setOptionsReady] = useState(false)
    const [debouncedSearch, setDebouncedSearch] = useState('')
    const [reloadTick, setReloadTick] = useState(0)
    const listRequest = useRef(0)

    const [createModal, setCreateModal] = useState({ open: false })
    const [creating, setCreating] = useState(false)
    // event = slug الفعالية ('' = كل الفعاليات)
    const [createForm, setCreateForm] = useState({ name: '', type: 'Event Performance', event: '', period: 'This Month', format: 'PDF' })
    const [deleteModal, setDeleteModal] = useState({ open: false, id: null, name: '' })
    const [renameModal, setRenameModal] = useState({ open: false, id: null, value: '' })
    const [previewModal, setPreviewModal] = useState({ open: false, report: null, snapshot: null })

    const chartRef = useRef(null)
    const chartInstance = useRef(null)

    // البطاقات من الخادم (غير متأثرة بالفلاتر)
    const kpi = {
        total: summary?.total_reports ?? 0,
        thisMonth: summary?.reports_this_month ?? 0,
        lastReport: summary?.last_report_at ? formatDate(ammanDate(summary.last_report_at), isAr) : '—',
        eventsCovered: summary?.events_with_reports?.count ?? 0,
        eventsTotal: summary?.events_with_reports?.total ?? 0,
        topType: summary?.most_used_type ? getLocalizedType(TYPE_FROM_API[summary.most_used_type.type] || summary.most_used_type.type, isAr) : '—',
        topTypeCount: summary?.most_used_type?.count ?? 0,
    }
    const KPI_CARDS = [
        { icon: 'description', value: kpi.total, label: isAr ? 'إجمالي التقارير' : 'Total Reports', hint: isAr ? `${REPORT_TYPES.length} أنواع تقارير متاحة` : `${REPORT_TYPES.length} report types available` },
        { icon: 'calendar_month', value: kpi.thisMonth, label: isAr ? 'تقارير هذا الشهر' : 'This Month', hint: isAr ? `آخر تقرير: ${kpi.lastReport}` : `Last report: ${kpi.lastReport}` },
        { icon: 'event', value: kpi.eventsCovered, label: isAr ? 'فعاليات لها تقارير' : 'Events Covered', hint: isAr ? `من أصل ${kpi.eventsTotal} فعاليات` : `Out of ${kpi.eventsTotal} events` },
        { icon: 'trending_up', value: kpi.topTypeCount, label: isAr ? 'النوع الأكثر استخداماً' : 'Most Used Type', hint: kpi.topType },
    ]

    // الفعالية المختارة (بالاسم) → slug لإرسالها للخادم
    const filterEventSlug = filterEvent === 'all'
        ? ''
        : (options.events.find(e => normalizeEventName(e.title) === normalizeEventName(filterEvent))?.slug || '')
    const apiSort = sortKey === 'name' ? 'name' : (sortDir === 'asc' ? 'oldest' : 'newest')
    const listParams = {
        page,
        per_page: PAGE_SIZE,
        sort: apiSort,
        ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
        ...(filterType !== 'all' ? { type: TYPE_TO_API[filterType] } : {}),
        ...(filterEventSlug ? { event: filterEventSlug } : {}),
    }
    const paramsRef = useRef(listParams)
    paramsRef.current = listParams

    const totalPages = Math.max(1, listMeta.lastPage)
    const currentPage = Math.min(page, totalPages)
    const pageItems = reports

    // الخادم يرتّب بالتاريخ (الأحدث/الأقدم) أو بالاسم (أ-ي)؛ الضغطة الثانية على الاسم ترجع للأحدث
    function handleSort(key) {
        if (key === 'name') {
            if (sortKey === 'name') { setSortKey('date'); setSortDir('desc') }
            else { setSortKey('name'); setSortDir('asc') }
        } else if (sortKey === 'date') setSortDir(d => d === 'asc' ? 'desc' : 'asc')
        else { setSortKey('date'); setSortDir('desc') }
        setPage(1)
    }

    // صفحة واحدة من القائمة حسب البحث/الترتيب/الفلاتر الحالية مع بطاقات الملخص
    async function fetchList(params) {
        const id = ++listRequest.current
        const res = await reportService.listReports(params)
        if (id !== listRequest.current) return // طلب أقدم وصل متأخراً
        setReports((res.data || []).map(reportFromApi))
        setListMeta({ total: res.meta?.total ?? 0, lastPage: res.meta?.last_page || 1 })
        setSummary(res.meta?.summary || null)
    }
    const loadReports = () => fetchList(paramsRef.current)

    useEffect(() => {
        let cancelled = false
        reportService.options()
            .then(res => { if (!cancelled) setOptions({ events: res.data?.events || [] }) })
            .catch(err => { if (!cancelled) toast(err?.message || (isAr ? 'تعذّر تحميل التقارير' : 'Could not load reports')) })
            .finally(() => { if (!cancelled) setOptionsReady(true) })
        return () => { cancelled = true }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    // تأخير بسيط للبحث حتى لا يُرسل طلب مع كل حرف
    useEffect(() => {
        const t = setTimeout(() => setDebouncedSearch(search), 300)
        return () => clearTimeout(t)
    }, [search])

    // أي تغيير بالبحث/النوع/الفعالية/الترتيب/الصفحة → طلب جديد للخادم
    useEffect(() => {
        if (!optionsReady) return
        let cancelled = false
        loadReports()
            .catch(err => { if (!cancelled) toast(err?.message || (isAr ? 'تعذّر تحميل التقارير' : 'Could not load reports')) })
            .finally(() => { if (!cancelled) setLoading(false) })
        return () => { cancelled = true }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [optionsReady, page, apiSort, debouncedSearch, filterType, filterEventSlug, reloadTick])

    // بعد حذف آخر عنصر بصفحة، نرجع لآخر صفحة موجودة
    useEffect(() => {
        if (!loading && page > listMeta.lastPage) setPage(listMeta.lastPage)
    }, [loading, page, listMeta.lastPage])

    function handleRefresh() {
        setRefreshing(true)
        Promise.all([loadReports(), reportService.options().then(res => setOptions({ events: res.data?.events || [] }))])
            .then(() => toast(isAr ? 'تم تحديث سجل التقارير' : 'Reports refreshed'))
            .catch(err => toast(err?.message || (isAr ? 'تعذّر تحديث التقارير' : 'Could not refresh reports')))
            .finally(() => setRefreshing(false))
    }

    // أداء الفعالية يحتاج فعالية محددة (أول واحدة افتراضياً)؛ الشامل دائماً لكل الفعاليات
    function eventForType(type, current) {
        if (type === 'Overall Organization Report') return ''
        if (type === 'Event Performance' && !current) return options.events[0]?.slug || ''
        return current
    }

    // لو فُتحت النافذة قبل وصول قائمة الفعاليات، نعبّي الفعالية المستهدفة عند وصولها
    useEffect(() => {
        if (!createModal.open || createForm.event || createForm.type === 'Overall Organization Report') return
        if (createForm.type !== 'Event Performance' && !requestedEventId) return
        const slug = options.events.find(ev => ev.slug === requestedEventId)?.slug || (createForm.type === 'Event Performance' ? options.events[0]?.slug : '')
        if (slug) setCreateForm(f => ({ ...f, event: slug, name: f.name || (slug === requestedEventId ? defaultReportName(createForm.type, slug) : '') }))
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [options.events, createModal.open])

    // اسم جاهز للتقرير لما نأتي من زر "عرض التقرير" (أداء الفعالية فقط)
    function defaultReportName(type, slug) {
        if (type !== 'Event Performance') return ''
        const title = options.events.find(ev => ev.slug === slug)?.title
        if (!title) return ''
        return isAr ? `تقرير أداء ${title}` : `${title} Performance Report`
    }

    function openCreateModal(prefillType) {
        const type = prefillType || 'Event Performance'
        // لو جاء المستخدم من زر "عرض التقرير" (?event=<slug>) نختار تلك الفعالية مسبقاً بدل أول فعالية
        const requested = options.events.find(ev => ev.slug === requestedEventId)?.slug || ''
        setCreateForm({ name: requested ? defaultReportName(type, requested) : '', type, event: eventForType(type, requested), period: 'This Month', format: 'PDF' })
        // The type is always fixed (never a dropdown) — it comes from the card you clicked.
        setCreateModal({ open: true, lockedType: true })
    }

    function handleCreate(e) {
        e.preventDefault()
        if (creating) return
        const { name, type, period, format, customStart, customEnd } = createForm
        const eventSlug = eventForType(type, createForm.event)
        if (type === 'Event Performance' && !eventSlug) {
            toast(isAr ? 'لا توجد فعالية منشورة أو منتهية لإنشاء تقرير أداء لها' : 'No published or completed event to report on')
            return
        }
        if (period === 'Custom' && customStart && customEnd && customEnd <= customStart) {
            toast(isAr ? 'تاريخ النهاية يجب أن يكون بعد تاريخ البداية' : 'End date must be after the start date')
            return
        }
        const body = {
            name: name.trim() || (isAr ? 'تقرير بدون عنوان' : 'Untitled Report'),
            type: TYPE_TO_API[type],
            period_type: PERIOD_TO_API[period],
            format: format === 'Excel' ? 'excel' : 'pdf',
            ...(eventSlug ? { event: eventSlug } : {}),
            ...(period === 'Custom' ? { start_date: customStart, end_date: customEnd } : {}),
        }
        setCreating(true)
        reportService.createReport(body)
            .then(res => {
                const newReport = reportFromApi(res.data)
                setSearch(''); setDebouncedSearch(''); setFilterType('all'); setFilterEvent('all'); setSortKey('date'); setSortDir('desc'); setPage(1)
                setReloadTick(t => t + 1)
                setCreateModal({ open: false })
                toast(isAr ? 'تم إنشاء التقرير بنجاح' : 'Report created successfully')
                setPreviewModal({ open: true, report: newReport, snapshot: newReport.snapshot })
            })
            .catch(err => toast(firstApiError(err) || (isAr ? 'تعذّر إنشاء التقرير' : 'Could not create the report'), 'error'))
            .finally(() => setCreating(false))
    }

    function openRenameModal(id) {
        const src = reports.find(r => r.id === id)
        if (!src) return
        setRenameModal({ open: true, id, value: src.name })
    }

    function closeRenameModal() {
        setRenameModal({ open: false, id: null, value: '' })
    }

    function handleRename(e) {
        e.preventDefault()
        const trimmed = renameModal.value.trim()
        if (!trimmed) return
        reportService.renameReport(renameModal.id, trimmed)
            .then(() => {
                setReports(prev => prev.map(r => (r.id === renameModal.id ? { ...r, name: trimmed } : r)))
                closeRenameModal()
                toast(isAr ? 'تمت إعادة تسمية التقرير' : 'Report renamed')
            })
            .catch(err => toast(firstApiError(err) || (isAr ? 'تعذّر تعديل الاسم' : 'Could not rename the report'), 'error'))
    }

    function handleDelete() {
        const id = deleteModal.id
        // النافذة تُغلق أولاً حتى تظهر الرسالة (وتبقى القائمة كما هي عند الفشل)
        setDeleteModal({ open: false, id: null, name: '' })
        reportService.deleteReport(id)
            .then(() => {
                toast(isAr ? 'تم حذف التقرير' : 'Report deleted')
                setReloadTick(t => t + 1)
            })
            .catch(err => toast(err?.message || (isAr ? 'تعذّر حذف التقرير' : 'Could not delete the report')))
    }

    useEffect(() => {
        if (!previewModal.open || !previewModal.report || !chartRef.current) return
        if (chartInstance.current) { chartInstance.current.destroy(); chartInstance.current = null }
        if (!previewModal.snapshot) return
        const content = buildPreview(previewModal.report.type, previewModal.snapshot, isAr)
        const chart = content.chart
        const isDoughnut = chart.type === 'doughnut'
        const isDark = document.documentElement.classList.contains('dark')
        const ink = o => isDark ? `rgba(245,244,241,${o})` : `rgba(14,17,22,${o})`
        // رسوم أسماء الفعاليات أفقية حتى تُقرأ الأسماء كاملة؛ في العربية تبدأ الأعمدة من اليمين
        const horizontal = Boolean(chart.horizontal)
        const valueAxis = horizontal ? 'x' : 'y'
        const categoryAxis = horizontal ? 'y' : 'x'
        chartInstance.current = new Chart(chartRef.current, {
            type: chart.type,
            data: {
                labels: chart.labels,
                datasets: chart.datasets.map(d => ({
                    // الدائري: فواصل بلون الخلفية بدل حدود حمراء على كل الأجزاء
                    borderColor: isDoughnut ? (getComputedStyle(document.documentElement).getPropertyValue('--surface').trim() || '#fff') : '#FF4D2E',
                    ...(isDoughnut ? { borderWidth: 3, hoverOffset: 10 } : {}),
                    backgroundColor: isDoughnut ? ['#FF4D2E', '#2A4FBE', '#1E7A4F', '#8A5A00', '#7C3AED'] : 'rgba(255,77,46,0.15)',
                    fill: !isDoughnut,
                    tension: 0.35,
                    borderRadius: chart.type === 'bar' ? 6 : 0,
                    ...d,
                })),
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                ...(horizontal ? { indexAxis: 'y' } : {}),
                // الأعمدة تنمو بالتتابع عند فتح التقرير
                animation: prefersReducedMotion() ? false : {
                    duration: 900,
                    easing: 'easeOutQuart',
                    delay: c => (c.type === 'data' && c.mode === 'default' ? 250 + c.dataIndex * 80 + c.datasetIndex * 40 : 0),
                },
                plugins: {
                    legend: { display: isDoughnut || Boolean(chart.legend), labels: { color: ink(0.7) } },
                    tooltip: chart.percent ? { callbacks: { label: c => `${c.dataset.label}: ${c.parsed[valueAxis]}%` } } : {},
                },
                scales: isDoughnut ? {} : {
                    [categoryAxis]: {
                        ticks: { color: ink(0.65) },
                        grid: { display: false },
                        stacked: Boolean(chart.stacked),
                        ...(horizontal && isAr ? { position: 'right' } : {}),
                    },
                    [valueAxis]: {
                        stacked: Boolean(chart.stacked),
                        ticks: { color: ink(0.55), ...(chart.percent ? { callback: v => v + '%' } : {}) },
                        grid: { color: ink(0.06) },
                        beginAtZero: true,
                        ...(horizontal && isAr ? { reverse: true } : {}),
                    },
                },
            },
        })
        return () => { if (chartInstance.current) { chartInstance.current.destroy(); chartInstance.current = null } }
    }, [previewModal.open, previewModal.report, previewModal.snapshot, isAr])

    const previewContent = previewModal.report && previewModal.snapshot ? buildPreview(previewModal.report.type, previewModal.snapshot, isAr) : null

    const reportName = r => r.name
    // الأرقام تأتي مع التقرير الجديد؛ للتقارير القديمة تُجلب عند الفتح
    function openPreview(r) {
        setPreviewModal({ open: true, report: r, snapshot: r.snapshot || null })
        if (r.snapshot) return
        loadSnapshot(r)
            .then(snapshot => setPreviewModal(m => (m.report?.id === r.id ? { ...m, snapshot } : m)))
            .catch(err => {
                setPreviewModal({ open: false, report: null, snapshot: null })
                toast(err?.message || (isAr ? 'تعذّر تحميل التقرير' : 'Could not load the report'))
            })
    }
    function handleDownload(r, format) {
        exportReport(r, format, isAr)
            .then(() => toast(isAr ? 'تم تجهيز ملف التقرير للتحميل' : 'Report ready for download'))
            .catch(err => toast(err?.message || (isAr ? 'تعذّر تجهيز الملف' : 'Could not prepare the file')))
    }

    // المعاينة والتحميل ظاهران، وتعديل الاسم والحذف داخل قائمة "⋯"
    function renderRowActions(r, displayName) {
        return (
            <div className="row-actions" onClick={e => e.stopPropagation()}>
                <button type="button" title={isAr ? 'معاينة' : 'View'} aria-label={`${isAr ? 'معاينة' : 'View'} ${displayName}`} onClick={() => openPreview(r)}>
                    <span className="material-symbols-outlined text-[18px]">visibility</span>
                </button>
                <button type="button" title={isAr ? 'تحميل' : 'Download'} aria-label={`${isAr ? 'تحميل' : 'Download'} ${displayName}`} onClick={() => handleDownload(r, null)}>
                    <span className="material-symbols-outlined text-[18px]">download</span>
                </button>
                <RowMenu
                    label={isAr ? 'إجراءات أخرى' : 'More actions'}
                    items={[
                        { icon: 'edit', label: isAr ? 'تعديل الاسم' : 'Rename', onClick: () => openRenameModal(r.id) },
                        { icon: 'delete', label: isAr ? 'حذف' : 'Delete', danger: true, onClick: () => setDeleteModal({ open: true, id: r.id, name: displayName }) },
                    ]}
                />
            </div>
        )
    }

    return (
        <>
            <AppPageHead title={isAr ? 'مركز التقارير والإحصائيات | EVENTIFY' : 'Reports & Analytics | EVENTIFY'} />
            <OrgMobileHeader />
            <div className="flex min-h-screen" dir={isAr ? 'rtl' : 'ltr'}>
                <OrgSidebar />
                <main className="flex-1 w-full px-4 md:px-10 pt-6 pb-24 lg:pb-8">
                    {/* Topbar */}
                    <div className="org-topbar">
                        <h1 className="org-topbar__title">{isAr ? 'التقارير' : 'Reports'}</h1>
                        <div className="org-topbar__right">
                            <OrgNotifMenu />
                            <LangToggleBtn />
                            <button className="theme-toggle icon-btn" type="button" title={isAr ? 'تبديل المظهر' : 'Switch theme'} aria-label={isAr ? 'تبديل المظهر' : 'Switch theme'}>
                                <span className="material-symbols-outlined icon-dark">dark_mode</span><span className="material-symbols-outlined icon-light">light_mode</span>
                            </button>
                            <OrgProfileMenu />
                        </div>
                    </div>

                    {/* مسار "عرض التقرير" من فعالية منتهية: الفعالية محددة، وزر واحد واضح لإنشاء تقرير أدائها */}
                    {requestedEventName && filterEvent !== 'all' && normalizeEventName(filterEvent) === normalizeEventName(requestedEventName) && (
                        <section className="reports-panel mb-8" data-no-reveal style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
                            <div>
                                <p className="reports-stat__label">{isAr ? 'تقارير الفعالية' : 'Event reports'}</p>
                                <h2 className="reports-section-title" style={{ margin: '4px 0' }}>{getLocalizedEvent(requestedEventName, isAr)}</h2>
                                <p className="reports-stat__hint">
                                    {(() => {
                                        const n = listMeta.total
                                        return n === 0
                                            ? (isAr ? 'لا توجد تقارير لهذه الفعالية بعد. أنشئ تقرير الأداء النهائي لها.' : 'No reports for this event yet. Create its final performance report.')
                                            : (isAr ? `${n} تقرير لهذه الفعالية في السجل أدناه.` : `${n} report(s) for this event are listed below.`)
                                    })()}
                                </p>
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                <button type="button" className="btn-primary" onClick={() => openCreateModal('Event Performance')}>
                                    {isAr ? 'إنشاء تقرير أداء لهذه الفعالية' : 'Create performance report'}
                                </button>
                                <button type="button" className="btn-secondary" onClick={() => { setFilterEvent('all'); setPage(1) }}>
                                    {isAr ? 'عرض كل التقارير' : 'Show all reports'}
                                </button>
                            </div>
                        </section>
                    )}

                    {/* KPI Cards */}
                    <div data-reveal-children className="reports-stats mb-8">
                        {KPI_CARDS.map(card => (
                            <div key={card.label} className="reports-stat">
                                <span className="reports-stat__icon"><span className="material-symbols-outlined" aria-hidden="true">{card.icon}</span></span>
                                <div className="reports-stat__body">
                                    <p className="reports-stat__label">{card.label}</p>
                                    <p className="reports-stat__value">{card.value}</p>
                                    {card.hint && <p className="reports-stat__hint">{card.hint}</p>}
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Quick Create */}
                    <section className="mb-8" data-no-reveal>
                        <h2 className="reports-section-title">{isAr ? 'الإنشاء السريع للتقارير' : 'Quick Create'}</h2>
                        <div data-reveal-children className="reports-quick-grid">
                            {REPORT_TYPES.map(q => (
                                <button key={q.type} type="button" className="reports-quick" onClick={() => openCreateModal(q.type)}>
                                    <span className="reports-quick__icon"><span className="material-symbols-outlined" aria-hidden="true">{q.icon}</span></span>
                                    <span className="reports-quick__title">{isAr ? q.title.ar : q.title.en}</span>
                                    <span className="reports-quick__desc">{isAr ? q.desc.ar : q.desc.en}</span>
                                    <span className="reports-quick__cta">
                                        {isAr ? 'إنشاء' : 'Create'}
                                        <span className="material-symbols-outlined" aria-hidden="true">{isAr ? 'arrow_back' : 'arrow_forward'}</span>
                                    </span>
                                </button>
                            ))}
                        </div>
                    </section>

                    {/* Reports Table */}
                    <section>
                        <h2 className="reports-section-title">{isAr ? 'سجل التقارير المنشأة' : 'Your Reports'}</h2>
                        <div className="reports-filters">
                            <div className="reports-filters__search">
                                <span className="material-symbols-outlined" aria-hidden="true">search</span>
                                <input
                                    type="search"
                                    className="input-primary"
                                    aria-label={isAr ? 'بحث' : 'Search'}
                                    placeholder={isAr ? 'ابحث باسم التقرير أو النوع أو الفعالية…' : 'Search by report, type or event...'}
                                    value={search}
                                    onChange={e => { setSearch(e.target.value); setPage(1) }}
                                />
                            </div>
                            <select className="reports-filter-select" aria-label={isAr ? 'نوع التقرير' : 'Report type'} value={filterType} onChange={e => { setFilterType(e.target.value); setPage(1) }}>
                                <option value="all">{isAr ? 'كل الأنواع' : 'All types'}</option>
                                {REPORT_TYPES.map(t => (
                                    <option key={t.type} value={t.type}>{isAr ? t.title.ar : t.title.en}</option>
                                ))}
                            </select>
                            <select className="reports-filter-select" aria-label={isAr ? 'الفعالية' : 'Event'} value={filterEvent} onChange={e => { setFilterEvent(e.target.value); setPage(1) }}>
                                <option value="all">{isAr ? 'جميع الفعاليات' : 'All Events'}</option>
                                {eventFilterOptions.map(name => (
                                    <option key={name} value={name}>{getLocalizedEvent(name, isAr)}</option>
                                ))}
                            </select>
                            <button type="button" className="btn-secondary" onClick={handleRefresh}>
                                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>refresh</span>
                                <span>{isAr ? 'تحديث' : 'Refresh'}</span>
                            </button>
                        </div>

                        {(refreshing || loading) && (
                            <div className="reports-panel">
                                <p className="mb-4 text-on-surface-variant">{isAr ? 'جارٍ تحديث التقارير…' : 'Refreshing reports...'}</p>
                                <div className="skeleton skeleton-line" />
                                <div className="skeleton skeleton-line" />
                                <div className="skeleton skeleton-line" />
                            </div>
                        )}

                        {!refreshing && !loading && reports.length === 0 && (
                            <div className="empty-state">
                                <span className="empty-state__icon"><span className="material-symbols-outlined" aria-hidden="true">inbox</span></span>
                                <h3>{isAr ? 'لا توجد تقارير مطابقة' : 'No reports yet'}</h3>
                                <p>{isAr ? 'ابدأ بإنشاء أول تقرير تحليلي لمتابعة أداء فعالياتك ومشاركاتك.' : 'Create your first report to track how your events are performing.'}</p>
                                <button type="button" className="btn-primary" onClick={() => openCreateModal()}>
                                    {isAr ? 'إنشاء تقرير جديد' : 'Create Report'}
                                </button>
                            </div>
                        )}

                        {!refreshing && !loading && reports.length > 0 && (
                            <>
                                {/* Desktop / tablet: table */}
                                <div className="reports-panel rounded-2xl reports-desktop-only" style={{ padding: 0, overflow: 'hidden' }}>
                                    <div className="reports-table-wrap" style={{ marginTop: 0 }}>
                                        <table className="reports-table reports-list-table">
                                            <caption className="sr-only">{isAr ? 'سجل التقارير' : 'Your reports'}</caption>
                                            <thead>
                                                <tr>
                                                    <th onClick={() => handleSort('name')} style={{ cursor: 'pointer' }}>
                                                        {isAr ? 'اسم التقرير' : 'Report'} <SortArrow dir={sortKey === 'name' ? sortDir : undefined} />
                                                    </th>
                                                    <th>{isAr ? 'النوع' : 'Type'}</th>
                                                    <th>{isAr ? 'الفعالية' : 'Event'}</th>
                                                    <th>{isAr ? 'الفترة' : 'Period'}</th>
                                                    <th onClick={() => handleSort('date')} style={{ cursor: 'pointer' }}>
                                                        {isAr ? 'تاريخ التوليد' : 'Created'} <SortArrow dir={sortKey === 'date' ? sortDir : undefined} />
                                                    </th>
                                                    <th>{isAr ? 'الصيغة' : 'Format'}</th>
                                                    <th style={{ textAlign: 'end' }}>{isAr ? 'الإجراءات' : 'Actions'}</th>
                                                </tr>
                                            </thead>
                                            <tbody key={currentPage + '-' + filterType + '-' + filterEvent} className="fade-in">
                                                {pageItems.map(r => {
                                                    const displayName = reportName(r)
                                                    return (
                                                        <tr key={r.id} className="is-clickable" onClick={() => openPreview(r)}>
                                                            <td className="font-semibold text-on-surface">{displayName}</td>
                                                            <td><TypeChip type={r.type} isAr={isAr} /></td>
                                                            <td>{getLocalizedEvent(r.event, isAr)}</td>
                                                            <td className="text-on-surface-variant">{getLocalizedPeriod(r, isAr)}</td>
                                                            <td className="whitespace-nowrap text-on-surface-variant">{formatDate(r.date, isAr)}</td>
                                                            <td><span className="reports-format">{r.format}</span></td>
                                                            <td style={{ textAlign: 'end' }}>
                                                                {renderRowActions(r, displayName)}
                                                            </td>
                                                        </tr>
                                                    )
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>

                                {/* Mobile: one card per report */}
                                <ul className="reports-cards reports-mobile-only" key={'m-' + currentPage + '-' + filterType + '-' + filterEvent}>
                                    {pageItems.map(r => {
                                        const displayName = reportName(r)
                                        return (
                                            <li key={r.id} className="reports-card">
                                                <button type="button" className="reports-card__main" onClick={() => openPreview(r)}>
                                                    <span className="reports-card__name">{displayName}</span>
                                                    <TypeChip type={r.type} isAr={isAr} />
                                                    <span className="reports-card__meta">
                                                        {getLocalizedEvent(r.event, isAr)} · {getLocalizedPeriod(r, isAr)}
                                                    </span>
                                                    <span className="reports-card__meta">
                                                        {formatDate(r.date, isAr)} · {r.format}
                                                    </span>
                                                </button>
                                                {renderRowActions(r, displayName)}
                                            </li>
                                        )
                                    })}
                                </ul>
                            </>
                        )}

                        {/* Pagination */}
                        {totalPages > 1 && (
                            <div className="reports-pagination">
                                <button type="button" disabled={currentPage === 1} onClick={() => setPage(p => p - 1)}>
                                    {isAr ? 'السابق' : 'Prev'}
                                </button>
                                {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                                    <button key={p} type="button" aria-current={p === currentPage ? 'true' : undefined} onClick={() => setPage(p)}>{p}</button>
                                ))}
                                <button type="button" disabled={currentPage === totalPages} onClick={() => setPage(p => p + 1)}>
                                    {isAr ? 'التالي' : 'Next'}
                                </button>
                            </div>
                        )}
                    </section>
                </main>
            </div>

            {/* Modals are portalled to <body>: the page wrapper keeps a CSS transform after its
                entry animation, which turns it into the containing block of position:fixed and
                made the dialogs centre on the whole page height instead of the screen. */}
            {createPortal(<>
            {/* Create Report Modal */}
            {createModal.open && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 org-report-backdrop fade-in"
                    onClick={e => { if (e.target === e.currentTarget) setCreateModal({ open: false }) }}>
                    <div className="confirm-dialog confirm-dialog--wide fade-in-up" style={{ position: 'static', margin: 0 }} dir={isAr ? 'rtl' : 'ltr'}>
                        <h3>{isAr ? 'إنشاء وتوليد تقرير جديد' : 'Create Report'}</h3>
                        <form onSubmit={handleCreate}>
                            <div style={{ marginBottom: 14 }}>
                                <label>
                                    {isAr ? 'اسم التقرير' : 'Report Name'}
                                    <input
                                        type="text"
                                        className="input-primary"
                                        placeholder={isAr ? 'مثال: تقرير الأداء الشهري لفعاليات الابتكار' : 'e.g. Monthly Event Performance'}
                                        required
                                        autoFocus
                                        maxLength={150}
                                        value={createForm.name}
                                        onInvalid={e => e.target.setCustomValidity(isAr ? 'اكتب اسم التقرير.' : 'Please enter a report name.')}
                                        onInput={e => e.target.setCustomValidity('')}
                                        onChange={e => setCreateForm(f => ({ ...f, name: e.target.value }))}
                                    />
                                </label>
                            </div>
                            <div className="form-row">
                                <label>
                                    {isAr ? 'نوع التقرير' : 'Report Type'}
                                    {createModal.lockedType ? (
                                        <input
                                            type="text"
                                            className="input-primary"
                                            readOnly
                                            tabIndex={-1}
                                            value={(() => { const t = REPORT_TYPES.find(x => x.type === createForm.type); return t ? (isAr ? t.title.ar : t.title.en) : createForm.type })()}
                                        />
                                    ) : (
                                        <select className="input-primary" value={createForm.type} onChange={e => setCreateForm(f => ({ ...f, type: e.target.value, event: eventForType(e.target.value, f.event) }))}>
                                            {REPORT_TYPES.map(t => (
                                                <option key={t.type} value={t.type}>{isAr ? t.title.ar : t.title.en}</option>
                                            ))}
                                        </select>
                                    )}
                                </label>
                                <label>
                                    {isAr ? 'الفعالية المستهدفة' : 'Event'}
                                    <select
                                        className="input-primary"
                                        value={createForm.event}
                                        disabled={createForm.type === 'Overall Organization Report'}
                                        style={createForm.type === 'Overall Organization Report' ? { opacity: 0.55, cursor: 'not-allowed' } : undefined}
                                        onChange={e => setCreateForm(f => ({ ...f, event: e.target.value }))}
                                    >
                                        {createForm.type !== 'Event Performance' && (
                                            <option value="">{isAr ? 'جميع الفعاليات' : 'All Events'}</option>
                                        )}
                                        {options.events.map(ev => (
                                            <option key={ev.slug} value={ev.slug}>{ev.title}</option>
                                        ))}
                                    </select>
                                    {createForm.type === 'Overall Organization Report' && (
                                        <small style={{ display: 'block', marginTop: 6, opacity: 0.75 }}>
                                            {isAr ? 'التقرير الشامل يغطي كل فعاليات المنظمة.' : 'The overall report covers all events.'}
                                        </small>
                                    )}
                                </label>
                            </div>
                            <div className="form-row">
                                <label>
                                    {isAr ? 'الفترة الزمنية' : 'Date Range'}
                                    <select className="input-primary" value={createForm.period} onChange={e => setCreateForm(f => ({ ...f, period: e.target.value }))}>
                                        <option value="This Week">{isAr ? 'هذا الأسبوع' : 'This Week'}</option>
                                        <option value="This Month">{isAr ? 'هذا الشهر' : 'This Month'}</option>
                                        <option value="Last 3 Months">{isAr ? 'آخر 3 أشهر' : 'Last 3 Months'}</option>
                                        <option value="This Year">{isAr ? 'هذا العام' : 'This Year'}</option>
                                        <option value="Custom">{isAr ? 'فترة مخصصة' : 'Custom'}</option>
                                    </select>
                                </label>
                                <div>
                                    <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 8 }}>
                                        {isAr ? 'صيغة التصدير' : 'Format'}
                                    </p>
                                    <div className="format-options">
                                        {['PDF', 'Excel'].map(fmt => (
                                            <label key={fmt}>
                                                <input type="radio" name="org-format" value={fmt} checked={createForm.format === fmt} onChange={() => setCreateForm(f => ({ ...f, format: fmt }))}/> {fmt}
                                            </label>
                                        ))}
                                    </div>
                                </div>
                            </div>
                            {createForm.period === 'Custom' && (
                                <div className="form-row">
                                    <label>
                                        {isAr ? 'تاريخ البداية' : 'Start Date'}
                                        <input
                                            type="date"
                                            className="input-primary"
                                            value={createForm.customStart || ''}
                                            onChange={e => setCreateForm(f => ({ ...f, customStart: e.target.value }))}
                                            required
                                        />
                                    </label>
                                    <label>
                                        {isAr ? 'تاريخ النهاية' : 'End Date'}
                                        <input
                                            type="date"
                                            className="input-primary"
                                            value={createForm.customEnd || ''}
                                            min={createForm.customStart || undefined}
                                            onChange={e => setCreateForm(f => ({ ...f, customEnd: e.target.value }))}
                                            required
                                        />
                                    </label>
                                </div>
                            )}
                            <div className="confirm-dialog__actions">
                                <button type="button" className="btn-secondary" onClick={() => setCreateModal({ open: false })}>
                                    {isAr ? 'إلغاء' : 'Cancel'}
                                </button>
                                <button type="submit" className="btn-primary" disabled={creating}>
                                    {creating ? (isAr ? 'جارٍ التوليد…' : 'Generating…') : (isAr ? 'توليد التقرير الآن' : 'Generate Report')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Rename Modal */}
            {renameModal.open && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 org-report-backdrop fade-in"
                    onClick={e => { if (e.target === e.currentTarget) closeRenameModal() }}>
                    <div className="confirm-dialog fade-in-up" style={{ position: 'static', margin: 0 }} dir={isAr ? 'rtl' : 'ltr'}>
                        <h3>{isAr ? 'تعديل اسم التقرير' : 'Rename Report'}</h3>
                        <form onSubmit={handleRename}>
                            <div style={{ marginBottom: 14 }}>
                                <label>
                                    {isAr ? 'اسم التقرير' : 'Report Name'}
                                    <input
                                        type="text"
                                        className="input-primary"
                                        required
                                        autoFocus
                                        onInvalid={e => e.target.setCustomValidity(isAr ? 'اكتب اسم التقرير.' : 'Please enter a report name.')}
                                        onInput={e => e.target.setCustomValidity('')}
                                        maxLength={150}
                                    value={renameModal.value}
                                        onChange={e => setRenameModal(m => ({ ...m, value: e.target.value }))}
                                    />
                                </label>
                            </div>
                            <div className="confirm-dialog__actions">
                                <button type="button" className="btn-secondary" onClick={closeRenameModal}>
                                    {isAr ? 'إلغاء' : 'Cancel'}
                                </button>
                                <button type="submit" className="btn-primary" disabled={!renameModal.value.trim()}>
                                    {isAr ? 'حفظ الاسم' : 'Save'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Delete Confirm Modal */}
            {deleteModal.open && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 org-report-backdrop fade-in"
                    onClick={e => { if (e.target === e.currentTarget) setDeleteModal({ open: false, id: null, name: '' }) }}>
                    <div className="confirm-dialog fade-in-up" style={{ position: 'static', margin: 0 }} dir={isAr ? 'rtl' : 'ltr'}>
                        <h3>{isAr ? 'هل أنت متأكد من حذف هذا التقرير نهائياً؟' : 'Are you sure you want to delete this report?'}</h3>
                        <p className="mt-1 font-semibold">{deleteModal.name}</p>
                        <div className="confirm-dialog__actions">
                            <button type="button" className="btn-secondary" onClick={() => setDeleteModal({ open: false, id: null, name: '' })}>
                                {isAr ? 'تراجع' : 'Cancel'}
                            </button>
                            <button type="button" className="btn-primary" style={{ background: 'var(--error, #B3261E)' }} onClick={handleDelete}>
                                {isAr ? 'تأكيد الحذف' : 'Delete Report'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Preview Modal */}
            {previewModal.open && previewModal.report && previewContent && (() => {
                const report = previewModal.report
                const sections = PREVIEW_SECTIONS[report.type] || PREVIEW_SECTIONS['Event Performance']
                const typeMeta = REPORT_TYPES.find(t => t.type === report.type)
                const { headers, rows } = previewContent.table
                // أعمدة كل قيمها نسب مئوية تحصل على شريط صغير (بالنسبة لأكبر قيمة في العمود)
                const barMax = headers.map((_, j) => {
                    const col = rows.map(r => String(r[j]))
                    return col.length && col.every(c => PERCENT_RE.test(c)) ? Math.max(...col.map(parseFloat)) : null
                })
                return (
                    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 org-report-backdrop fade-in"
                        onClick={e => { if (e.target === e.currentTarget) setPreviewModal({ open: false, report: null }) }}>
                        <div className="confirm-dialog confirm-dialog--wide report-view fade-in-up" style={{ position: 'static', margin: 0 }} dir={isAr ? 'rtl' : 'ltr'}
                            role="dialog" aria-modal="true" aria-label={reportName(report)}>
                            <div className="report-view__scroll">
                                {/* Header */}
                                <header className="report-view__head report-anim" style={{ '--i': 0 }}>
                                    <span className="report-view__icon"><span className="material-symbols-outlined" aria-hidden="true">{typeMeta?.icon || 'description'}</span></span>
                                    <div className="report-view__titles">
                                        {orgName && <p className="report-view__org">{orgName}</p>}
                                        <h3 className="report-view__title">{reportName(report)}</h3>
                                        <div className="report-view__chips">
                                            <TypeChip type={report.type} isAr={isAr} />
                                            <span className="report-meta-chip"><span className="material-symbols-outlined" aria-hidden="true">event</span>{getLocalizedEvent(report.event, isAr)}</span>
                                            <span className="report-meta-chip"><span className="material-symbols-outlined" aria-hidden="true">date_range</span>{getLocalizedPeriod(report, isAr)}</span>
                                            <span className="report-meta-chip"><span className="material-symbols-outlined" aria-hidden="true">schedule</span>{formatDate(report.date, isAr)}</span>
                                        </div>
                                    </div>
                                    <button type="button" className="report-view__close" aria-label={isAr ? 'إغلاق المعاينة' : 'Close preview'} onClick={() => setPreviewModal({ open: false, report: null })}>
                                        <span className="material-symbols-outlined">close</span>
                                    </button>
                                </header>

                                {/* KPIs */}
                                <div className="report-kpis">
                                    {previewContent.summary.map((s, i) => (
                                        <div key={s.label} className="report-kpi report-anim" style={{ '--i': i + 1 }}>
                                            <p className="report-kpi__label">{s.label}</p>
                                            <p className="report-kpi__value"><CountUp value={s.value} /></p>
                                        </div>
                                    ))}
                                </div>

                                {/* Chart */}
                                <section className="report-panel report-anim" style={{ '--i': 5 }}>
                                    <h4 className="report-panel__title">{isAr ? sections.chart.ar : sections.chart.en}</h4>
                                    <div className="reports-chart-shell">
                                        <canvas ref={chartRef} role="img" aria-label={isAr ? sections.chart.ar : sections.chart.en} />
                                    </div>
                                </section>

                                {/* Table */}
                                <section className="report-panel report-panel--flush report-anim" style={{ '--i': 6 }}>
                                    <h4 className="report-panel__title">{isAr ? sections.table.ar : sections.table.en}</h4>
                                    {previewContent.table.note && (
                                        <p className="report-panel__note max-w-none">
                                            <span className="material-symbols-outlined" aria-hidden="true">info</span>
                                            <span style={{ flex: 1 }}>{previewContent.table.note}</span>
                                        </p>
                                    )}
                                    <div className="reports-table-wrap" style={{ marginTop: 0 }}>
                                        <table className="reports-table report-view__table">
                                            <thead>
                                                <tr>{headers.map(h => <th key={h}>{h}</th>)}</tr>
                                            </thead>
                                            <tbody>
                                                {rows.map((row, i) => (
                                                    <tr key={i}>{row.map((c, j) => (
                                                        <td key={j} className={j === 0 ? 'report-view__first' : ''}><PreviewCell value={c} barMax={barMax[j]} /></td>
                                                    ))}</tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </section>
                            </div>

                            {/* Footer */}
                            <footer className="report-view__foot">
                                <button type="button" className="btn-secondary" onClick={() => handleDownload(report, 'Excel')}>
                                    <span className="material-symbols-outlined" style={{ fontSize: 18 }} aria-hidden="true">table_view</span>
                                    {isAr ? 'تحميل كملف Excel' : 'Download Excel'}
                                </button>
                                <button type="button" className="btn-primary" onClick={() => handleDownload(report, 'PDF')}>
                                    <span className="material-symbols-outlined" style={{ fontSize: 18 }} aria-hidden="true">picture_as_pdf</span>
                                    {isAr ? 'تحميل كملف PDF' : 'Download PDF'}
                                </button>
                            </footer>
                        </div>
                    </div>
                )
            })()}
            </>, document.body)}
        </>
    )
}
