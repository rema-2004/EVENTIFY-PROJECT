import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
// Chart with the app's language plugin registered (loaded only by chart pages)
import Chart from '../../i18n/chartLocalization'
import { useSearchParams } from 'react-router-dom'
import AppPageHead from '../../components/app/AppPageHead'
import { toast } from '../../utils/toast.js'
import { downloadReport } from '../../utils/reportDownload.js'
import { useOrgPageControls } from './useOrgPageControls.js'
import { eventService } from '../../services/organization/eventService.js'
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

const SEED_REPORTS = [
    { id: 'ORPT-001', name: { en: 'Global AI Challenge — Performance', ar: 'تحدي الذكاء الاصطناعي — تقرير الأداء' }, type: 'Event Performance', event: 'Global AI Innovation Challenge', period: 'Sep 2026', date: '2026-09-04', format: 'PDF' },
    { id: 'ORPT-002', name: { en: 'Monthly Registration Summary', ar: 'ملخص التسجيلات الشهري' }, type: 'Registration Report', event: 'All Events', period: 'Sep 2026', date: '2026-09-04', format: 'Excel' },
    { id: 'ORPT-003', name: { en: 'Applicant Demographics — Q3', ar: 'تحليل توزيع المتقدمين — الربع الثالث' }, type: 'Participant Report', event: 'All Events', period: '3 Months', date: '2026-09-03', format: 'PDF' },
    { id: 'ORPT-004', name: { en: 'Frontend Wizards — Engagement', ar: 'معالجو الواجهة — تفاعل وزيارات' }, type: 'Engagement Report', event: 'Frontend Wizards', period: 'Aug 2026', date: '2026-09-02', format: 'Excel' },
    { id: 'ORPT-005', name: { en: 'Overall Organization Report — August', ar: 'تقرير المنظمة الإجمالي — أغسطس' }, type: 'Overall Organization Report', event: 'All Events', period: 'Aug 2026', date: '2026-09-01', format: 'PDF' },
    { id: 'ORPT-006', name: { en: 'Startup Challenge — Performance', ar: 'تحدي الشركات الناشئة — أداء المتقدمين' }, type: 'Event Performance', event: 'Startup Challenge', period: 'Sep 2026', date: '2026-08-30', format: 'PDF' },
    { id: 'ORPT-007', name: { en: 'DevOps Masterclass — Registrations', ar: 'معسكر DevOps — تقرير التسجيل' }, type: 'Registration Report', event: 'DevOps Masterclass', period: 'Sep 2026', date: '2026-08-29', format: 'Excel' },
    { id: 'ORPT-008', name: { en: 'Cloud Native Bootcamp — Performance', ar: 'معسكر الحوسبة السحابية — الأداء' }, type: 'Event Performance', event: 'Cloud Native Bootcamp', period: 'Aug 2026', date: '2026-08-27', format: 'PDF' },
    { id: 'ORPT-009', name: { en: 'Participant Skills Report', ar: 'تحليل المهارات التقنية للمشاركين' }, type: 'Participant Report', event: 'All Events', period: 'This Year', date: '2026-08-24', format: 'Excel' },
    { id: 'ORPT-010', name: { en: 'Global AI Challenge — Engagement', ar: 'تحدي الذكاء الاصطناعي — مؤشرات التفاعل' }, type: 'Engagement Report', event: 'Global AI Innovation Challenge', period: 'Sep 2026', date: '2026-08-22', format: 'Excel' },
    { id: 'ORPT-011', name: { en: 'Weekly Registration Pulse', ar: 'النبض الأسبوعي لتسجيل الفرق' }, type: 'Registration Report', event: 'All Events', period: 'This Week', date: '2026-08-20', format: 'Excel' },
    { id: 'ORPT-012', name: { en: 'Frontend Wizards — Performance', ar: 'معالجو الواجهة — تقرير التحكيم والنتائج' }, type: 'Event Performance', event: 'Frontend Wizards', period: 'Aug 2026', date: '2026-08-18', format: 'PDF' },
    { id: 'ORPT-013', name: { en: 'Overall Organization Report — July', ar: 'تقرير المنظمة الإجمالي — يوليو' }, type: 'Overall Organization Report', event: 'All Events', period: 'Jul 2026', date: '2026-08-01', format: 'PDF' },
    { id: 'ORPT-014', name: { en: 'Startup Challenge — Engagement', ar: 'تحدي الشركات — الزيارات والمشاركات' }, type: 'Engagement Report', event: 'Startup Challenge', period: 'Aug 2026', date: '2026-07-28', format: 'Excel' },
    { id: 'ORPT-015', name: { en: 'Applicant Location Breakdown', ar: 'التوزيع الجغرافي للطلبة المسجلين' }, type: 'Participant Report', event: 'All Events', period: 'This Year', date: '2026-07-20', format: 'Excel' },
]

// المصدر الوحيد لأنواع التقارير: أسماؤها وأوصافها تُستخدم في الإنشاء السريع والفلتر ونافذة الإنشاء والجدول
const REPORT_TYPES = [
    { type: 'Event Performance', icon: 'trophy', title: { en: 'Event Performance', ar: 'أداء الفعالية' }, desc: { en: 'How one event compares with your other events.', ar: 'مقارنة أداء فعالية واحدة بباقي فعاليات المنظمة.' } },
    { type: 'Registration Report', icon: 'how_to_reg', title: { en: 'Registration Report', ar: 'تقرير التسجيلات' }, desc: { en: 'Accepted, pending and rejected applications.', ar: 'الطلبات المقبولة وقيد المراجعة والمرفوضة لكل فعالية.' } },
    { type: 'Participant Report', icon: 'group', title: { en: 'Participant Report', ar: 'تقرير المشاركين' }, desc: { en: 'Accepted participants by specialization and location.', ar: 'توزيع المشاركين المقبولين حسب التخصص والمدينة.' } },
    { type: 'Engagement Report', icon: 'bolt', title: { en: 'Engagement Report', ar: 'تقرير التفاعل' }, desc: { en: 'Views, saves and shares vs. applications.', ar: 'المشاهدات والمحفوظات والمشاركات مقارنة بالتقديم.' } },
    { type: 'Overall Organization Report', icon: 'apartment', title: { en: 'Organization Report', ar: 'تقرير المنظمة الشامل' }, desc: { en: 'A full summary across all your events.', ar: 'ملخص شامل لجميع فعاليات المنظمة.' } },
]

const DETAILED_EVENTS = [
    { name: 'Global AI Innovation Challenge', nameAr: 'تحدي الابتكار بالذكاء الاصطناعي', views: 6420, applicants: 98, approved: 82, pending: 16 },
    { name: 'Frontend Wizards', nameAr: 'معالجو الواجهة الأمامية', views: 5890, applicants: 150, approved: 140, pending: 0 },
    { name: 'Startup Challenge', nameAr: 'تحدي الشركات الناشئة', views: 3100, applicants: 84, approved: 61, pending: 23 },
    { name: 'DevOps Masterclass', nameAr: 'معسكر الـ DevOps الاحترافي', views: 2450, applicants: 72, approved: 55, pending: 17 },
    { name: 'Cloud Native Bootcamp', nameAr: 'معسكر الحوسبة السحابية', views: 1980, applicants: 42, approved: 38, pending: 0 },
]

const DOMAINS = [
    { label: 'Technology', labelAr: 'تكنولوجيا المعلومات والبرمجة', count: 152 },
    { label: 'Engineering', labelAr: 'الهندسة والتقنية', count: 98 },
    { label: 'Data Science', labelAr: 'علوم البيانات والذكاء الاصطناعي', count: 88 },
    { label: 'Business', labelAr: 'إدارة الأعمال والريادة', count: 61 },
    { label: 'Design', labelAr: 'التصميم وتجربة المستخدم', count: 47 }
]

const LOCATIONS = [
    { label: 'Amman', labelAr: 'عمّان', count: 210 },
    { label: 'Irbid', labelAr: 'إربد', count: 96 },
    { label: 'Zarqa', labelAr: 'الزرقاء', count: 68 },
    { label: 'Aqaba', labelAr: 'العقبة', count: 42 },
    { label: 'Karak', labelAr: 'الكرك', count: 30 }
]

function getLocalizedType(type, isAr) {
    const found = REPORT_TYPES.find(t => t.type === type)
    return found ? (isAr ? found.title.ar : found.title.en) : type
}

function getLocalizedEvent(ev, isAr) {
    if (!ev || ev === 'All Events') return isAr ? 'جميع الفعاليات' : 'All Events'
    const found = DETAILED_EVENTS.find(e => e.name === ev)
    if (found) return isAr ? found.nameAr : found.name
    return ev
}

// يوزّع المجموع على الفئات بنفس نسبها مع الحفاظ على أن مجموع الأرقام الصحيحة = المجموع المطلوب
function scaleCounts(items, total) {
    const base = items.reduce((s, i) => s + i.count, 0)
    if (!base) return items.map(i => ({ ...i, count: 0 }))
    const raw = items.map(i => (i.count * total) / base)
    const floored = raw.map(Math.floor)
    let left = total - floored.reduce((s, n) => s + n, 0)
    raw.map((r, idx) => ({ idx, frac: r - floored[idx] }))
        .sort((a, b) => b.frac - a.frac)
        .forEach(({ idx }) => { if (left > 0) { floored[idx] += 1; left -= 1 } })
    return items.map((i, idx) => ({ ...i, count: floored[idx] }))
}

function getLocalizedPeriod(p, isAr) {
    if (!p) return ''
    const map = {
        'Sep 2026': isAr ? 'سبتمبر 2026' : 'Sep 2026',
        'Aug 2026': isAr ? 'أغسطس 2026' : 'Aug 2026',
        'Jul 2026': isAr ? 'يوليو 2026' : 'Jul 2026',
        '3 Months': isAr ? '3 أشهر' : '3 Months',
        'Last 3 Months': isAr ? 'آخر 3 أشهر' : 'Last 3 Months',
        'This Month': isAr ? 'هذا الشهر' : 'This Month',
        'This Week': isAr ? 'هذا الأسبوع' : 'This Week',
        'This Year': isAr ? 'هذا العام' : 'This Year',
        'Custom': isAr ? 'فترة مخصصة' : 'Custom',
    }
    return map[p] || p
}

// نسبة مئوية بخانة عشرية واحدة (0% عند عدم وجود مقام)
function pct(part, whole) {
    return whole ? Math.round((part / whole) * 1000) / 10 : 0
}
const pctLabel = (part, whole) => pct(part, whole) + '%'

// أرقام كل فعالية: المرفوضون = المتقدمون - المقبولون - قيد المراجعة
function eventStats(e) {
    return { ...e, rejected: Math.max(0, e.applicants - e.approved - e.pending) }
}

function buildPreview(type, eventName, isAr = false) {
    const scoped = (eventName && eventName !== 'All Events' ? DETAILED_EVENTS.filter(e => e.name === eventName) : DETAILED_EVENTS).map(eventStats)
    const sum = key => scoped.reduce((s, e) => s + e[key], 0)
    const totalViews = sum('views')
    const totalApplicants = sum('applicants')
    const totalApproved = sum('approved')
    const totalPending = sum('pending')
    const totalRejected = sum('rejected')
    const evName = e => (isAr ? e.nameAr : e.name)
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
        case 'Registration Report':
            return {
                summary: [
                    { label: isAr ? 'إجمالي المتقدمين' : 'Total Applicants', value: totalApplicants.toLocaleString() },
                    { label: L.accepted, value: totalApproved.toLocaleString() },
                    { label: L.pending, value: totalPending.toLocaleString() },
                    { label: L.rejected, value: totalRejected.toLocaleString() },
                ],
                chart: {
                    type: 'doughnut',
                    labels: [L.accepted, L.pending, L.rejected],
                    datasets: [{ data: [totalApproved, totalPending, totalRejected], backgroundColor: ['#1E7A4F', '#8A5A00', '#FF4D2E'] }],
                },
                table: {
                    headers: [L.event, L.applicants, L.accepted, L.pending, L.rejected],
                    rows: scoped.map(e => [evName(e), e.applicants, e.approved, e.pending, e.rejected]),
                },
            }

        case 'Participant Report': {
            // المشاركون = المقبولون فقط. التوزيع بنفس نسب المنظمة لحين توفر بيانات كل فعالية
            const domains = scaleCounts(DOMAINS, totalApproved)
            const locations = scaleCounts(LOCATIONS, totalApproved)
            const top = list => list.reduce((a, b) => (b.count > a.count ? b : a), list[0])
            const topDomain = top(domains)
            const topLocation = top(locations)
            return {
                summary: [
                    { label: isAr ? 'المشاركين المقبولين' : 'Accepted Participants', value: totalApproved.toLocaleString() },
                    { label: isAr ? 'التخصص الأبرز' : 'Top Specialization', value: isAr ? topDomain.labelAr : topDomain.label },
                    { label: isAr ? 'المدينة الأكثر مشاركة' : 'Top Location', value: isAr ? topLocation.labelAr : topLocation.label },
                    { label: isAr ? 'عدد التخصصات' : 'Specializations', value: domains.filter(d => d.count > 0).length },
                ],
                chart: {
                    type: 'doughnut',
                    labels: domains.map(d => (isAr ? d.labelAr : d.label)),
                    datasets: [{ data: domains.map(d => d.count) }],
                },
                table: {
                    headers: isAr ? ['المدينة / المحافظة', 'عدد المشاركين', 'النسبة'] : ['Location', 'Participants', 'Share'],
                    rows: locations.map(l => [isAr ? l.labelAr : l.label, l.count, pctLabel(l.count, totalApproved)]),
                },
            }
        }

        case 'Engagement Report': {
            // المحفوظات والمشاركات تقديرية لحين توفرها من الخادم
            const savesOf = e => Math.round(e.views * 0.175)
            const sharesOf = e => Math.round(e.views * 0.04)
            const totalSaves = scoped.reduce((s, e) => s + savesOf(e), 0)
            const totalShares = scoped.reduce((s, e) => s + sharesOf(e), 0)
            return {
                summary: [
                    { label: L.views, value: totalViews.toLocaleString() },
                    { label: L.saves, value: totalSaves.toLocaleString() },
                    { label: L.shares, value: totalShares.toLocaleString() },
                    { label: L.conversion, value: pctLabel(totalApplicants, totalViews) },
                ],
                // كل القيم نسب من المشاهدات حتى تكون على نفس المقياس
                chart: {
                    type: 'bar',
                    percent: true,
                    labels: isAr ? ['نسبة الحفظ', 'نسبة المشاركة', 'نسبة التحويل'] : ['Save Rate', 'Share Rate', 'Conversion Rate'],
                    datasets: [{ label: isAr ? '% من المشاهدات' : '% of views', data: [pct(totalSaves, totalViews), pct(totalShares, totalViews), pct(totalApplicants, totalViews)] }],
                },
                table: {
                    headers: [L.event, L.views, L.saves, L.shares, L.applicants, L.conversion],
                    rows: scoped.map(e => [evName(e), e.views, savesOf(e), sharesOf(e), e.applicants, pctLabel(e.applicants, e.views)]),
                },
            }
        }

        case 'Overall Organization Report': {
            // التقرير الشامل دائماً لكل فعاليات المنظمة
            const all = DETAILED_EVENTS.map(eventStats)
            const allViews = all.reduce((s, e) => s + e.views, 0)
            const allApplicants = all.reduce((s, e) => s + e.applicants, 0)
            const allApproved = all.reduce((s, e) => s + e.approved, 0)
            return {
                summary: [
                    { label: isAr ? 'إجمالي الفعاليات' : 'Total Events', value: all.length },
                    { label: isAr ? 'إجمالي المتقدمين' : 'Total Applicants', value: allApplicants.toLocaleString() },
                    { label: L.conversion, value: pctLabel(allApplicants, allViews) },
                    { label: L.acceptance, value: pctLabel(allApproved, allApplicants) },
                ],
                // حالة الطلبات لكل فعالية (معلومة غير موجودة في الجدول)
                chart: {
                    type: 'bar',
                    stacked: true,
                    legend: true,
                    horizontal: true,
                    labels: all.map(evName),
                    datasets: [
                        { label: L.accepted, data: all.map(e => e.approved), backgroundColor: 'rgba(30,122,79,0.8)', borderColor: '#1E7A4F' },
                        { label: L.pending, data: all.map(e => e.pending), backgroundColor: 'rgba(138,90,0,0.7)', borderColor: '#8A5A00' },
                        { label: L.rejected, data: all.map(e => e.rejected), backgroundColor: 'rgba(255,77,46,0.8)', borderColor: '#FF4D2E' },
                    ],
                },
                table: {
                    headers: [L.event, L.views, L.applicants, L.accepted, L.conversion, L.acceptance],
                    rows: all.map(e => [evName(e), e.views, e.applicants, e.approved, pctLabel(e.applicants, e.views), pctLabel(e.approved, e.applicants)]),
                },
            }
        }

        default: {
            // أداء الفعالية: نسبة تحويلها مقارنة ببقية فعاليات المنظمة (الفعالية المختارة بلون مميز)
            const all = DETAILED_EVENTS
            const selected = new Set(scoped.map(e => e.name))
            // جدول المقارنة: لا يكرر قيم البطاقات، بل يعطي متوسط المنظمة والفرق والترتيب
            const orgViews = all.reduce((s, e) => s + e.views, 0)
            const orgApplicants = all.reduce((s, e) => s + e.applicants, 0)
            const orgApproved = all.reduce((s, e) => s + e.approved, 0)
            const n = all.length
            // المقارنة بلغة بسيطة: "أعلى من المعدّل بـ 23%" / "أقل من المعدّل بـ 22%"
            // الرقم معزول (LRI/PDI) حتى لا تنقلب علامة % في الواجهة العربية
            const iso = t => String.fromCharCode(0x2066) + t + String.fromCharCode(0x2069)
            const compare = diff => {
                const p = Math.round(Math.abs(diff))
                if (p === 0) return isAr ? 'مساوٍ للمعدّل تقريباً' : 'About average'
                if (diff > 0) return isAr ? `أعلى من المعدّل بـ ${iso(p + '%')}` : `${p}% above average`
                return isAr ? `أقل من المعدّل بـ ${iso(p + '%')}` : `${p}% below average`
            }
            const rankOf = metric => {
                const own = metric(scoped[0])
                return all.filter(e => metric(e) > own).length + 1
            }
            const ordinal = r => {
                if (isAr) return ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة', 'التاسعة', 'العاشرة'][r - 1] || `رقم ${r}`
                const s = r % 100 >= 11 && r % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[r % 10] || 'th')
                return r + s
            }
            const rankLabel = metric => (scoped.length === 1 ? (isAr ? `${ordinal(rankOf(metric))} من ${n}` : `${ordinal(rankOf(metric))} of ${n}`) : '—')
            const countRow = (label, own, orgTotal, metric) => {
                const avg = orgTotal / n
                return [label, Math.round(avg).toLocaleString(), compare(((own - avg) / avg) * 100), rankLabel(metric)]
            }
            const rateRow = (label, own, orgRate, metric) => [label, orgRate + '%', orgRate ? compare(((own - orgRate) / orgRate) * 100) : '—', rankLabel(metric)]
            return {
                summary: [
                    { label: L.views, value: totalViews.toLocaleString() },
                    { label: L.applicants, value: totalApplicants.toLocaleString() },
                    { label: L.conversion, value: pctLabel(totalApplicants, totalViews) },
                    { label: L.acceptance, value: pctLabel(totalApproved, totalApplicants) },
                ],
                chart: {
                    type: 'bar',
                    percent: true,
                    horizontal: true,
                    labels: all.map(evName),
                    datasets: [{
                        label: L.conversion,
                        data: all.map(e => pct(e.applicants, e.views)),
                        backgroundColor: all.map(e => (selected.has(e.name) ? 'rgba(255,77,46,0.85)' : 'rgba(128,128,128,0.25)')),
                        borderColor: all.map(e => (selected.has(e.name) ? '#FF4D2E' : 'rgba(128,128,128,0.4)')),
                    }],
                },
                table: {
                    headers: isAr
                        ? ['المؤشر', 'معدّل فعالياتك', 'المقارنة', 'الترتيب بين فعالياتك']
                        : ['Metric', 'Your events average', 'Comparison', 'Rank among your events'],
                    note: isAr
                        ? `المعدّل هو الرقم العادي لفعالياتك الـ ${n}. الترتيب من الأعلى (الأولى) إلى الأقل.`
                        : `The average is the typical value across your ${n} events. Rank goes from highest (1st) to lowest.`,
                    rows: [
                        countRow(L.views, totalViews, orgViews, e => e.views),
                        countRow(L.applicants, totalApplicants, orgApplicants, e => e.applicants),
                        rateRow(L.conversion, pct(totalApplicants, totalViews), pct(orgApplicants, orgViews), e => pct(e.applicants, e.views)),
                        rateRow(L.acceptance, pct(totalApproved, totalApplicants), pct(orgApproved, orgApplicants), e => pct(e.approved, e.applicants)),
                    ],
                },
            }
        }
    }
}

// أداء الفعالية لفعالية واحدة فقط، والتقرير الشامل دائماً لكل الفعاليات
function eventForType(type, event) {
    if (type === 'Overall Organization Report') return 'All Events'
    if (type === 'Event Performance' && (!event || event === 'All Events')) return DETAILED_EVENTS[0].name
    return event
}

function nextId(reports) {
    const nums = reports.map(r => parseInt(r.id.replace('ORPT-', ''), 10) || 0)
    return 'ORPT-' + String(Math.max(0, ...nums) + 1).padStart(3, '0')
}

function exportReport(report, formatOverride, isAr = false) {
    const content = buildPreview(report.type, report.event, isAr)
    const reportName = typeof report.name === 'object' ? (isAr ? report.name.ar : report.name.en) : report.name
    downloadReport({
        name: reportName,
        format: formatOverride || report.format,
        meta: [getLocalizedType(report.type, isAr), getLocalizedEvent(report.event, isAr), getLocalizedPeriod(report.period, isAr), `${isAr ? 'تاريخ التوليد' : 'Created'} ${formatDate(report.date, isAr)}`].join(' - '),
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
    'Event Performance': { chart: { ar: 'نسبة التحويل مقارنة بفعالياتك', en: 'Conversion rate vs. your events' }, table: { ar: 'مقارنة بمعدّل فعالياتك', en: 'Compared with your events average' } },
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

const TREND_UP_RE = /^(أعلى من المعدّل|\d+% above average)/
const TREND_DOWN_RE = /^(أقل من المعدّل|\d+% below average)/
const TREND_EVEN_RE = /^(مساوٍ للمعدّل|About average)/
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

    const [reports, setReports] = useState(SEED_REPORTS)
    const [search, setSearch] = useState('')
    const [filterType, setFilterType] = useState('all')
    const [searchParams] = useSearchParams()
    const requestedEventId = searchParams.get('event')
    const requestedEventName = useEventNameFromId(requestedEventId)
    const [filterEvent, setFilterEvent] = useState(() => requestedEventName || 'all')
    useEffect(() => {
        if (requestedEventName) setFilterEvent(requestedEventName)
    }, [requestedEventName])
    const eventNames = DETAILED_EVENTS.map(e => e.name)
    const eventFilterOptions = requestedEventName && !eventNames.some(o => normalizeEventName(o) === normalizeEventName(requestedEventName))
        ? [...eventNames, requestedEventName]
        : eventNames
    const [sortKey, setSortKey] = useState('date')
    const [sortDir, setSortDir] = useState('desc')
    const [page, setPage] = useState(1)
    const [refreshing, setRefreshing] = useState(false)

    const [createModal, setCreateModal] = useState({ open: false })
    const [createForm, setCreateForm] = useState({ name: '', type: 'Event Performance', event: 'All Events', period: 'This Month', format: 'PDF' })
    const [deleteModal, setDeleteModal] = useState({ open: false, id: null, name: '' })
    const [renameModal, setRenameModal] = useState({ open: false, id: null, value: '' })
    const [previewModal, setPreviewModal] = useState({ open: false, report: null })

    const chartRef = useRef(null)
    const chartInstance = useRef(null)

    const currentMonth = new Date().toISOString().slice(0, 7)
    const typeCounts = reports.reduce((acc, r) => { acc[r.type] = (acc[r.type] || 0) + 1; return acc }, {})
    const topType = Object.keys(typeCounts).sort((a, b) => typeCounts[b] - typeCounts[a])[0]
    const latestDate = reports.reduce((max, r) => (r.date > max ? r.date : max), '')
    const kpi = {
        total: reports.length,
        thisMonth: reports.filter(r => r.date.startsWith(currentMonth)).length,
        lastReport: latestDate ? formatDate(latestDate, isAr) : '—',
        eventsCovered: new Set(reports.filter(r => r.event && r.event !== 'All Events').map(r => normalizeEventName(r.event))).size,
        topType: topType ? getLocalizedType(topType, isAr) : '—',
        topTypeCount: topType ? typeCounts[topType] : 0,
    }
    const KPI_CARDS = [
        { icon: 'description', value: kpi.total, label: isAr ? 'إجمالي التقارير' : 'Total Reports', hint: isAr ? `${REPORT_TYPES.length} أنواع تقارير متاحة` : `${REPORT_TYPES.length} report types available` },
        { icon: 'calendar_month', value: kpi.thisMonth, label: isAr ? 'تقارير هذا الشهر' : 'This Month', hint: isAr ? `آخر تقرير: ${kpi.lastReport}` : `Last report: ${kpi.lastReport}` },
        { icon: 'event', value: kpi.eventsCovered, label: isAr ? 'فعاليات لها تقارير' : 'Events Covered', hint: isAr ? `من أصل ${DETAILED_EVENTS.length} فعاليات` : `Out of ${DETAILED_EVENTS.length} events` },
        { icon: 'trending_up', value: kpi.topTypeCount, label: isAr ? 'النوع الأكثر استخداماً' : 'Most Used Type', hint: kpi.topType },
    ]

    const q = search.toLowerCase()
    const filtered = reports.filter(r => {
        const rName = typeof r.name === 'object' ? (isAr ? r.name.ar : r.name.en).toLowerCase() : r.name.toLowerCase()
        const rType = getLocalizedType(r.type, isAr).toLowerCase()
        const rEvent = getLocalizedEvent(r.event, isAr).toLowerCase()
        if (q && !rName.includes(q) && !rType.includes(q) && !rEvent.includes(q)) return false
        if (filterType !== 'all' && r.type !== filterType) return false
        if (filterEvent !== 'all' && normalizeEventName(r.event) !== normalizeEventName(filterEvent)) return false
        return true
    }).sort((a, b) => {
        const dir = sortDir === 'asc' ? 1 : -1
        // الترتيب على النص المعروض بلغة الواجهة
        const sortValue = r => {
            if (sortKey === 'name') return typeof r.name === 'object' ? (isAr ? r.name.ar : r.name.en) : r.name
            if (sortKey === 'type') return getLocalizedType(r.type, isAr)
            return r[sortKey]
        }
        const valA = sortValue(a)
        const valB = sortValue(b)
        if (sortKey === 'date') return (valA < valB ? -1 : valA > valB ? 1 : 0) * dir
        return String(valA).localeCompare(String(valB), isAr ? 'ar' : 'en') * dir
    })

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
    const currentPage = Math.min(page, totalPages)
    const pageItems = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

    function handleSort(key) {
        if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
        else { setSortKey(key); setSortDir('asc') }
        setPage(1)
    }

    function handleRefresh() {
        setRefreshing(true)
        setTimeout(() => {
            setRefreshing(false)
            toast(isAr ? 'تم تحديث سجل التقارير' : 'Reports refreshed')
        }, 600)
    }

    function openCreateModal(prefillType) {
        const type = prefillType || 'Event Performance'
        setCreateForm({ name: '', type, event: eventForType(type, 'All Events'), period: 'This Month', format: 'PDF' })
        // Opened from a type card → the type is already chosen, so it is shown fixed.
        setCreateModal({ open: true, lockedType: Boolean(prefillType) })
    }

    function handleCreate(e) {
        e.preventDefault()
        const { name, type, period, format, customStart, customEnd } = createForm
        const event = eventForType(type, createForm.event)
        if (period === 'Custom' && customStart && customEnd && customEnd < customStart) {
            toast(isAr ? 'تاريخ النهاية يجب أن يكون بعد تاريخ البداية' : 'End date must be after the start date')
            return
        }
        let periodLabel = period
        if (period === 'Custom') {
            if (customStart && customEnd) periodLabel = `${customStart} - ${customEnd}`
            else if (customStart) periodLabel = isAr ? `من ${customStart}` : `From ${customStart}`
            else if (customEnd) periodLabel = isAr ? `حتى ${customEnd}` : `Until ${customEnd}`
        }
        const enteredName = name.trim() || (isAr ? 'تقرير بدون عنوان' : 'Untitled Report')
        const newReport = {
            id: nextId(reports),
            name: { en: enteredName, ar: enteredName },
            type,
            event,
            period: periodLabel,
            date: new Date().toISOString().slice(0, 10),
            format,
        }
        setReports(prev => [newReport, ...prev])
        setSearch(''); setFilterType('all'); setFilterEvent('all'); setPage(1)
        setCreateModal({ open: false })
        toast(isAr ? 'تم إنشاء التقرير بنجاح' : 'Report created successfully')
        setPreviewModal({ open: true, report: newReport })
    }

    function openRenameModal(id) {
        const src = reports.find(r => r.id === id)
        if (!src) return
        const currentName = typeof src.name === 'object' ? (isAr ? src.name.ar : src.name.en) : src.name
        setRenameModal({ open: true, id, value: currentName })
    }

    function closeRenameModal() {
        setRenameModal({ open: false, id: null, value: '' })
    }

    function handleRename(e) {
        e.preventDefault()
        const trimmed = renameModal.value.trim()
        if (!trimmed) return
        // الاسم الجديد يُعتمد للّغتين حتى لا يرجع الاسم القديم عند تبديل اللغة
        setReports(prev => prev.map(r => (r.id === renameModal.id ? { ...r, name: { en: trimmed, ar: trimmed } } : r)))
        closeRenameModal()
        toast(isAr ? 'تمت إعادة تسمية التقرير' : 'Report renamed')
    }

    function handleDelete() {
        setReports(prev => prev.filter(r => r.id !== deleteModal.id))
        setDeleteModal({ open: false, id: null, name: '' })
        toast(isAr ? 'تم حذف التقرير' : 'Report deleted')
    }

    useEffect(() => {
        if (!previewModal.open || !previewModal.report || !chartRef.current) return
        if (chartInstance.current) { chartInstance.current.destroy(); chartInstance.current = null }
        const content = buildPreview(previewModal.report.type, previewModal.report.event, isAr)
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
    }, [previewModal.open, previewModal.report, isAr])

    const previewContent = previewModal.report ? buildPreview(previewModal.report.type, previewModal.report.event, isAr) : null

    const reportName = r => (typeof r.name === 'object' ? (isAr ? r.name.ar : r.name.en) : r.name)
    const openPreview = r => setPreviewModal({ open: true, report: r })

    // المعاينة والتحميل ظاهران، وتعديل الاسم والحذف داخل قائمة "⋯"
    function renderRowActions(r, displayName) {
        return (
            <div className="row-actions" onClick={e => e.stopPropagation()}>
                <button type="button" title={isAr ? 'معاينة' : 'View'} aria-label={`${isAr ? 'معاينة' : 'View'} ${displayName}`} onClick={() => openPreview(r)}>
                    <span className="material-symbols-outlined text-[18px]">visibility</span>
                </button>
                <button type="button" title={isAr ? 'تحميل' : 'Download'} aria-label={`${isAr ? 'تحميل' : 'Download'} ${displayName}`} onClick={() => { exportReport(r, null, isAr); toast(isAr ? 'تم تجهيز ملف التقرير للتحميل' : 'Report ready for download') }}>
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
                <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-8">
                    {/* Topbar */}
                    <div className="org-topbar">
                        <h1 className="org-topbar__title">{isAr ? 'مركز التقارير والإحصائيات' : 'Reports & Analytics'}</h1>
                        <div className="org-topbar__right">
                            <OrgNotifMenu />
                            <LangToggleBtn />
                            <button className="theme-toggle icon-btn" type="button" title={isAr ? 'تبديل المظهر' : 'Switch theme'} aria-label={isAr ? 'تبديل المظهر' : 'Switch theme'}>
                                <span className="material-symbols-outlined icon-dark">dark_mode</span><span className="material-symbols-outlined icon-light">light_mode</span>
                            </button>
                            <OrgProfileMenu />
                        </div>
                    </div>

                    {/* Toolbar */}
                    <div className="org-report-toolbar">
                        <p className="org-report-toolbar__description">
                            {isAr
                                ? 'إنشاء وتوليد ومعاينة تقارير الفعاليات وأداء المنظمة وتصديرها بصيغ PDF و Excel.'
                                : 'Create, preview, and download reports for your events and organization.'}
                        </p>
                        <div className="org-report-toolbar__actions">
                            <button type="button" className="btn-secondary" onClick={handleRefresh}>
                                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>refresh</span>
                                <span>{isAr ? 'تحديث' : 'Refresh'}</span>
                            </button>
                        </div>
                    </div>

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
                        </div>

                        {refreshing && (
                            <div className="reports-panel">
                                <p className="mb-4 text-on-surface-variant">{isAr ? 'جارٍ تحديث التقارير…' : 'Refreshing reports...'}</p>
                                <div className="skeleton skeleton-line" />
                                <div className="skeleton skeleton-line" />
                                <div className="skeleton skeleton-line" />
                            </div>
                        )}

                        {!refreshing && filtered.length === 0 && (
                            <div className="empty-state">
                                <span className="empty-state__icon"><span className="material-symbols-outlined" aria-hidden="true">inbox</span></span>
                                <h3>{isAr ? 'لا توجد تقارير مطابقة' : 'No reports yet'}</h3>
                                <p>{isAr ? 'ابدأ بإنشاء أول تقرير تحليلي لمتابعة أداء فعالياتك ومشاركاتك.' : 'Create your first report to track how your events are performing.'}</p>
                                <button type="button" className="btn-primary" onClick={() => openCreateModal()}>
                                    {isAr ? 'إنشاء تقرير جديد' : 'Create Report'}
                                </button>
                            </div>
                        )}

                        {!refreshing && filtered.length > 0 && (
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
                                                    <th onClick={() => handleSort('type')} style={{ cursor: 'pointer' }}>
                                                        {isAr ? 'النوع' : 'Type'} <SortArrow dir={sortKey === 'type' ? sortDir : undefined} />
                                                    </th>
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
                                                            <td className="text-on-surface-variant">{getLocalizedPeriod(r.period, isAr)}</td>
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
                                                        {getLocalizedEvent(r.event, isAr)} · {getLocalizedPeriod(r.period, isAr)}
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
                                        onChange={e => setCreateForm(f => ({ ...f, event: e.target.value }))}
                                    >
                                        {createForm.type !== 'Event Performance' && (
                                            <option value="All Events">{isAr ? 'جميع الفعاليات' : 'All Events'}</option>
                                        )}
                                        {DETAILED_EVENTS.map(ev => (
                                            <option key={ev.name} value={ev.name}>{isAr ? ev.nameAr : ev.name}</option>
                                        ))}
                                    </select>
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
                                <button type="submit" className="btn-primary">
                                    {isAr ? 'توليد التقرير الآن' : 'Generate Report'}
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
                                            <span className="report-meta-chip"><span className="material-symbols-outlined" aria-hidden="true">date_range</span>{getLocalizedPeriod(report.period, isAr)}</span>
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
                                <button type="button" className="btn-secondary" onClick={() => { exportReport(report, 'Excel', isAr); toast(isAr ? 'تم تجهيز ملف الـ Excel' : 'Report file is ready') }}>
                                    <span className="material-symbols-outlined" style={{ fontSize: 18 }} aria-hidden="true">table_view</span>
                                    {isAr ? 'تحميل كملف Excel' : 'Download Excel'}
                                </button>
                                <button type="button" className="btn-primary" onClick={() => { exportReport(report, 'PDF', isAr); toast(isAr ? 'تم تجهيز ملف الـ PDF' : 'Report file is ready') }}>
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
