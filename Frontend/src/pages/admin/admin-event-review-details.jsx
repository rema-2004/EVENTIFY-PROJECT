import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import AppPageHead from '../../components/app/AppPageHead'
import AdminSidebar, { AdminMobileHeader } from '../../components/admin/AdminSidebar'
import AdminTopbar from '../../components/admin/AdminTopbar'
import { useLanguage } from '../../hooks/useLanguage'
import { toast } from '../../utils/toast'
import { adminEventReviewDetailsService } from '../../services/admin/adminEventReviewDetailsService.js'
import { apiErrorMessage } from '../app/studentApi.js'
import '../../styles/admin/admin.css'

const DECISION_BADGES = {
    pending: { className: 'badge--pending', en: 'Pending approval', ar: 'بانتظار الموافقة' },
    approved: { className: 'badge--approved', icon: 'check_circle', en: 'Approved', ar: 'مقبول' },
    rejected: { className: 'badge--rejected', icon: 'cancel', en: 'Rejected', ar: 'مرفوض' },
    // Not under review: no decision buttons are shown (the backend would refuse them)
    draft: { className: 'badge--cancelled', icon: 'edit_note', en: 'Draft — not submitted for review', ar: 'مسودة — لم تُرسل للمراجعة' },
    cancelled: { className: 'badge--cancelled', icon: 'block', en: 'Cancelled by the organizer', ar: 'ألغتها الجهة المنظمة' },
}

// نوع الفعالية من الباك (type) → اسمه بالواجهة
const TYPE_LABELS = {
    event: { en: 'Event', ar: 'فعالية' },
    workshop: { en: 'Workshop', ar: 'ورشة عمل' },
    competition: { en: 'Competition', ar: 'مسابقة' },
    course: { en: 'Course', ar: 'دورة' },
}

// حالات الباك: pending_review → بانتظار الموافقة، published/completed → مقبول، rejected → مرفوض،
// draft → مسودة، cancelled → ملغاة. القبول والرفض بس للي بانتظار المراجعة.
function toDecision(status) {
    if (status === 'published' || status === 'completed') return 'approved'
    if (status === 'rejected') return 'rejected'
    if (status === 'draft' || status === 'cancelled') return status
    return 'pending'
}

function formatDay(value, ar) {
    if (!value) return ''
    const d = new Date(value)
    if (Number.isNaN(d.getTime())) return ''
    return new Intl.DateTimeFormat(ar ? 'ar-u-nu-latn' : 'en-US', { day: 'numeric', month: ar ? 'long' : 'short', year: 'numeric' }).format(d)
}

function formatRange(start, end, ar) {
    const a = formatDay(start, ar)
    const b = formatDay(end, ar)
    if (!a) return b
    if (!b || a === b) return a
    return `${a} - ${b}`
}

// السعة بالعربي: 1 مشارك، 2 مشاركان، 3-10 مشاركين، 11-99 مشاركاً، 100 فأكثر حسب آخر خانتين
function participantsAr(n) {
    const rest = n % 100
    if (n === 1) return 'مشارك واحد'
    if (n === 2) return 'مشاركان'
    if (rest >= 3 && rest <= 10) return `${n} مشاركين`
    if (rest >= 11 && rest <= 99) return `${n} مشاركاً`
    return `${n} مشارك`
}

// قائمة المراجعة محسوبة من بيانات الفعالية نفسها
function buildChecklist(event) {
    const pass = { result: { en: 'Pass', ar: 'ناجح' }, className: 'text-success' }
    const fail = { result: { en: 'Check', ar: 'يحتاج تدقيق' }, className: 'text-error' }
    const start = event.start_date ? new Date(event.start_date) : null
    const end = event.end_date ? new Date(event.end_date) : null
    const deadline = event.registration_deadline ? new Date(event.registration_deadline) : null
    const datesOk = Boolean(start) && (!end || end >= start) && (!deadline || !start || deadline <= start)
    return [
        { en: 'Verified organizer', ar: 'جهة منظمة موثّقة', ...(event.organization?.status === 'approved' ? pass : fail) },
        { en: 'Clear description', ar: 'وصف واضح', ...((event.description || '').trim().length >= 30 ? pass : fail) },
        { en: 'Valid dates', ar: 'تواريخ صحيحة', ...(datesOk ? pass : fail) },
        // ما في فحص آلي لهاي من الباك، الأدمن بيقرّرها بنفسه
        { en: 'Policy risk', ar: 'مخاطر السياسات', result: { en: 'Manual review', ar: 'مراجعة يدوية' }, className: 'text-tertiary' },
    ]
}

export default function AdminEventReviewDetails() {
    const { language } = useLanguage()
    const ar = language === 'ar'
    const t = (en, arText) => (ar ? arText : en)
    const tr = (text) => (ar ? text.ar : text.en)
    const { eventId } = useParams()

    const [event, setEvent] = useState(null)
    const [loading, setLoading] = useState(Boolean(eventId))
    const [loadError, setLoadError] = useState(null)
    const [busy, setBusy] = useState(false)
    const [reason, setReason] = useState('')
    const reasonInput = useRef(null)
    const requestId = useRef(0)

    // Only the latest request may fill the page, so moving between two events
    // (e.g. from two notifications) never shows the older one.
    const load = useCallback(async () => {
        if (!eventId) return
        const myRequest = ++requestId.current
        setLoading(true)
        try {
            const res = await adminEventReviewDetailsService.show(eventId)
            if (myRequest !== requestId.current) return
            setEvent(res?.data || null)
            setLoadError(null)
        } catch (error) {
            if (myRequest !== requestId.current) return
            setLoadError(apiErrorMessage(error, ar))
        } finally {
            if (myRequest === requestId.current) setLoading(false)
        }
    }, [eventId, ar])

    // Another event: drop the old one and its typed reason
    useEffect(() => {
        setEvent(null)
        setReason('')
        setLoadError(null)
    }, [eventId])

    useEffect(() => { load() }, [load])

    const decision = event ? toDecision(event.status) : 'pending'
    const badge = DECISION_BADGES[decision]
    const title = event?.title || ''

    const approve = async () => {
        setBusy(true)
        try {
            const res = await adminEventReviewDetailsService.approve(event.slug)
            if (res?.data) setEvent(res.data)
            toast(t(`${title} approved`, `تمت الموافقة على ${title}`), 'success')
        } catch (error) {
            toast(apiErrorMessage(error, ar), 'error')
        } finally {
            setBusy(false)
        }
    }

    // الرفض بدّه سبب مكتوب (5 أحرف على الأقل، زي الباك)
    const reject = async () => {
        const text = reason.trim()
        if (text.length < 5) {
            reasonInput.current?.focus()
            toast(t('The rejection reason must be at least 5 characters', 'سبب الرفض يجب أن يكون 5 أحرف على الأقل'), 'error')
            return
        }
        setBusy(true)
        try {
            const res = await adminEventReviewDetailsService.reject(event.slug, { admin_notes: text })
            if (res?.data) setEvent(res.data)
            setReason('')
            toast(t(`${title} rejected`, `تم رفض ${title}`), 'error')
        } catch (error) {
            toast(apiErrorMessage(error, ar), 'error')
        } finally {
            setBusy(false)
        }
    }

    const details = event ? [
        { label: t('Organizer', 'الجهة المنظمة'), value: event.organization?.name || t('Event organizer', 'جهة منظمة') },
        { label: t('Dates', 'التواريخ'), value: formatRange(event.start_date, event.end_date, ar) || t('Not set', 'غير محدد') },
        { label: t('Capacity', 'السعة'), value: event.capacity != null ? t(`${event.capacity} participants`, participantsAr(event.capacity)) : t('Unlimited', 'غير محدودة') },
    ] : []
    const requirements = String(event?.requirements || '').split('\n').map((line) => line.trim()).filter(Boolean)
    const checklist = event ? buildChecklist(event) : []
    const typeText = tr(TYPE_LABELS[event?.type] || TYPE_LABELS.event)

    return (
        <>
            <AppPageHead title={ar ? 'تفاصيل مراجعة الفعالية | EVENTIFY' : 'Event Review Details | EVENTIFY'} />
            <AdminMobileHeader />
            <div className="flex min-h-screen">
                <AdminSidebar />
                <main className="w-full flex-1 px-4 pt-6 pb-24 md:px-10 lg:pb-8">
                    <AdminTopbar title={t('Event Review Details', 'تفاصيل مراجعة الفعالية')} />
                    <div className="mb-6 flex items-center gap-2 text-label-md">
                        <Link
                            className="text-on-surface-variant hover:text-primary"
                            to="/admin/events"
                        >
                            {t('Review Events', 'مراجعة الفعاليات')}
                        </Link>
                        <span className="text-outline">/</span>
                        <span>{title}</span>
                    </div>
                    {!eventId && (
                        <div className="empty-state fade-in max-w-4xl">
                            <h3>{t('No event selected', 'لم يتم اختيار فعالية')}</h3>
                            <p>{t('Open an event from the Review Events page.', 'افتح فعالية من صفحة مراجعة الفعاليات.')}</p>
                            <Link to="/admin/events" className="btn-secondary mt-3">{t('Review Events', 'مراجعة الفعاليات')}</Link>
                        </div>
                    )}
                    {eventId && loading && !event && (
                        <div className="empty-state fade-in max-w-4xl"><h3>{t('Loading...', 'جارٍ التحميل...')}</h3></div>
                    )}
                    {eventId && !loading && loadError && !event && (
                        <div className="empty-state fade-in max-w-4xl">
                            <h3>{t('Could not load the event', 'تعذّر تحميل الفعالية')}</h3>
                            <p>{loadError}</p>
                            <button type="button" className="btn-secondary cursor-pointer mt-3" onClick={load}>{t('Retry', 'إعادة المحاولة')}</button>
                        </div>
                    )}
                    {event && (<>
                    <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
                        <div>
                            <p className="mt-1 text-on-surface-variant">
                                {t(
                                    'Validate content quality, organizer trust, dates, and publishing readiness.',
                                    'تحقق من جودة المحتوى وموثوقية الجهة المنظمة والتواريخ وجاهزية النشر.',
                                )}
                            </p>
                        </div>
                        <div className="flex gap-3">
                            <span className={`badge ${badge.className}`}>
                                <span
                                    className="material-symbols-outlined"
                                    style={{ fontSize: 14, verticalAlign: 'middle', marginInlineEnd: 4 }}
                                >
                                    {badge.icon || 'info'}
                                </span>
                                {tr(badge)}
                            </span>
                        </div>
                    </div>
                    <div className="max-w-4xl">
                        <section className="section-card">
                            <div className="mb-6 flex flex-wrap items-center gap-2">
                                <span className={`badge ${badge.className}`}>{tr(badge)}</span>
                                <span className="rounded-full bg-primary/10 px-3 py-1 text-label-sm font-semibold text-primary">
                                    {typeText}
                                </span>
                                {event.location && (
                                    <span className="rounded-full bg-surface-container px-3 py-1 text-label-sm font-semibold text-on-surface-variant">
                                        {event.location}
                                    </span>
                                )}
                            </div>
                            <h2 className="text-headline-md font-semibold">{title}</h2>
                            <p className="mt-2 text-on-surface-variant whitespace-pre-line">{event.description}</p>
                            {decision === 'rejected' && event.admin_notes && (
                                <div className="mt-4 rounded-xl px-4 py-3 bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300">
                                    <p className="text-label-sm font-semibold">{t('Rejection reason', 'سبب الرفض')}</p>
                                    <p className="mt-0.5">{event.admin_notes}</p>
                                </div>
                            )}
                            <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
                                {details.map((item) => (
                                    <div key={item.label} className="rounded-xl bg-surface-container-low p-4">
                                        <p className="text-label-sm font-semibold text-on-surface-variant">
                                            {item.label}
                                        </p>
                                        <p className="font-semibold">{item.value}</p>
                                    </div>
                                ))}
                            </div>
                            {requirements.length > 0 && (
                                <div className="mt-8">
                                    <h3 className="mb-4 text-title-lg font-semibold">{t('Requirements', 'المتطلبات')}</h3>
                                    <ul className="space-y-2 text-on-surface-variant">
                                        {requirements.map((item, i) => (
                                            <li key={i}>{item}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            <div className="mt-8">
                                <h3 className="mb-4 text-title-lg font-semibold">{t('Review Checklist', 'قائمة المراجعة')}</h3>
                                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                    {checklist.map((item) => (
                                        <div
                                            key={item.en}
                                            className="flex items-center justify-between rounded-xl bg-surface-container-low p-4"
                                        >
                                            <span>{tr(item)}</span>
                                            <span className={`font-semibold ${item.className}`}>{tr(item.result)}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                            {decision === 'pending' && (
                                <div className="mt-8">
                                    <label className="mb-2 block text-label-sm font-semibold text-on-surface-variant">
                                        {t('Rejection reason (required to reject)', 'سبب الرفض (مطلوب عند الرفض)')}
                                    </label>
                                    <textarea
                                        ref={reasonInput}
                                        className="input-primary w-full"
                                        rows={3}
                                        value={reason}
                                        onChange={(e) => setReason(e.target.value)}
                                        maxLength={1000}
                                        placeholder={t('Write the rejection reason...', 'اكتب سبب الرفض…')}
                                    />
                                    <div className="mt-4 flex justify-end gap-3">
                                        <button type="button" className="btn-danger-outline" onClick={reject} disabled={busy}>
                                            {t('Reject', 'رفض')}
                                        </button>
                                        <button type="button" className="btn-success" onClick={approve} disabled={busy}>
                                            {t('Approve', 'موافقة')}
                                        </button>
                                    </div>
                                </div>
                            )}
                        </section>
                    </div>
                    </>)}
                </main>
            </div>
        </>
    )
}
