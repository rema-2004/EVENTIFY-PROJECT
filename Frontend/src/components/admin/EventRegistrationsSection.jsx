import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { useLanguage } from '../../hooks/useLanguage'
import { APP_TIME_ZONE } from '../../utils/dateTime'
import { adminEventRegistrationsService } from '../../services/admin/adminEventRegistrationsService.js'
import { apiErrorMessage } from '../../pages/app/studentApi.js'
import { toast } from '../../utils/toast'

// Read-only list of the students registered in one event, for admin
// oversight (complaints, abuse checks, reports). Approve/reject stays
// with the organization, so this section has no action buttons.

// صف الباك (فردي أو فريق) بالشكل اللي بيعرضه الجدول
function toRegistration(row) {
    return {
        key: `${row.type}-${row.id}`,
        status: row.status,
        registered_at: row.registered_at,
        user: { type: row.type, name: row.name, email: row.email, membersCount: row.members_count },
        // leader_name و members بيجوا من الباك لصفوف الفرق (لو ما رجّعهم، الصف بيضل بدون تفاصيل)
        leaderName: row.leader_name || '',
        members: Array.isArray(row.members) ? row.members : [],
    }
}

// عدد أعضاء الفريق بالعربي: عضو واحد، عضوان، 3-10 أعضاء، 11 فأكثر عضواً
function membersAr(n) {
    const rest = n % 100
    if (n === 1) return 'عضو واحد'
    if (n === 2) return 'عضوان'
    if (rest >= 3 && rest <= 10) return `${n} أعضاء`
    if (rest >= 11 && rest <= 99) return `${n} عضواً`
    return `${n} عضو`
}

const STATUS_LABELS = {
    all: { en: 'All', ar: 'الكل' },
    confirmed: { en: 'Approved', ar: 'مقبول' },
    pending: { en: 'Pending', ar: 'قيد المراجعة' },
    rejected: { en: 'Rejected', ar: 'مرفوض' },
    // A cancelled registration is one the participant withdrew themselves.
    cancelled: { en: 'Withdrawn', ar: 'منسحب' },
}

const STATUS_FILTERS = ['all', 'confirmed', 'pending', 'rejected', 'cancelled']

// Matches the opacity transition on the list wrapper below.
const FADE_OUT_MS = 200

// Backend status -> existing badge class in admin.css.
const STATUS_BADGE = {
    confirmed: 'badge--approved',
    pending: 'badge--pending',
    rejected: 'badge--rejected',
    cancelled: 'badge--cancelled',
}

export default function EventRegistrationsSection({ eventId }) {
    const { language } = useLanguage()
    const ar = language === 'ar'
    const t = (en, arText) => (ar ? arText : en)
    const statusLabel = (status) => STATUS_LABELS[status]?.[ar ? 'ar' : 'en'] ?? status

    const [registrations, setRegistrations] = useState([])
    const [summary, setSummary] = useState(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(null)
    const total = summary?.total ?? registrations.length
    // selectedFilter updates the <select> right away; filter (what the table
    // shows) switches only after the old rows have faded out.
    const [selectedFilter, setSelectedFilter] = useState('all')
    const [filter, setFilter] = useState('all')
    // البحث بالاسم أو الإيميل من الباك (الفريق: اسمه أو إيميل القائد)، بعد ما يوقف الكتابة
    const [searchInput, setSearchInput] = useState('')
    const [query, setQuery] = useState('')
    useEffect(() => {
        const timer = setTimeout(() => setQuery(searchInput.trim()), 350)
        return () => clearTimeout(timer)
    }, [searchInput])
    const [fadingOut, setFadingOut] = useState(false)
    const fadeTimer = useRef(null)
    const [openTeams, setOpenTeams] = useState(() => new Set())
    const toggleTeam = (key) => setOpenTeams((prev) => {
        const next = new Set(prev)
        if (next.has(key)) next.delete(key); else next.add(key)
        return next
    })

    useEffect(() => () => clearTimeout(fadeTimer.current), [])

    // الباك بيرجّع المسجلين صفحات (15) وبيفلتر بالحالة، فبنجيب صفحة صفحة حسب الفلتر
    const [page, setPage] = useState(1)
    const [lastPage, setLastPage] = useState(1)
    const [loadingMore, setLoadingMore] = useState(false)
    const requestId = useRef(0)

    const loadRegistrations = useCallback(async (nextPage = 1) => {
        const myRequest = ++requestId.current
        // A new filter (or a retry) shows the loader instead of the old rows
        if (nextPage === 1) setLoading(true)
        try {
            const res = await adminEventRegistrationsService.list(eventId, { status: filter, search: query || undefined, page: nextPage })
            if (myRequest !== requestId.current) return
            const rows = (res?.data || []).map(toRegistration)
            setRegistrations((prev) => (nextPage === 1 ? rows : [...prev, ...rows]))
            setPage(nextPage)
            setLastPage(res?.meta?.last_page || 1)
            if (res?.meta?.summary) setSummary(res.meta.summary)
            setError(null)
        } catch (e) {
            if (myRequest !== requestId.current) return
            // الباك لسا ما بيدعم فلتر "منسحب" (cancelled → 422)، فبنعرضه فاضي بدل خطأ
            if (filter === 'cancelled' && e?.status === 422) {
                setRegistrations([])
                setLastPage(1)
                setError(null)
            } else if (nextPage > 1) {
                // "Load more" failed: keep the rows already shown and say so
                toast(apiErrorMessage(e, ar), 'error')
            } else {
                // 404 = الفعالية مش مقبولة (المسجّلين بس للفعاليات المنشورة أو المنتهية) أو مش موجودة
                setError(e?.status === 403 ? 'forbidden' : e?.status === 404 ? 'not-available' : (apiErrorMessage(e, ar) || 'error'))
            }
        } finally {
            if (myRequest === requestId.current) {
                setLoading(false)
                setLoadingMore(false)
            }
        }
    }, [eventId, ar, filter, query])

    useEffect(() => { loadRegistrations(1) }, [loadRegistrations])

    const loadMore = () => {
        setLoadingMore(true)
        loadRegistrations(page + 1)
    }

    const changeFilter = (value) => {
        setSelectedFilter(value)
        clearTimeout(fadeTimer.current)
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            setFilter(value)
            return
        }
        setFadingOut(true)
        fadeTimer.current = setTimeout(() => {
            setFilter(value)
            setFadingOut(false)
        }, FADE_OUT_MS)
    }

    const countBy = (status) => summary?.[status] ?? registrations.filter((r) => r.status === status).length
    const visible = registrations
    const thClass = `py-2 pe-4 font-semibold ${ar ? 'text-right' : 'text-left'}`

    return (
        <section className="section-card mt-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 className="text-title-lg font-semibold">{t('Registered Students', 'الطلاب المسجّلون')}</h3>
                    <p className="text-label-md text-on-surface-variant">
                        {t(
                            'View only. Approving or rejecting applicants is handled by the organization.',
                            'للعرض فقط. قبول المتقدّمين أو رفضهم من صلاحية المنظمة.',
                        )}
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                    <span className="material-symbols-outlined pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-outline" style={{ fontSize: 18 }} aria-hidden="true">search</span>
                    <input
                        type="search"
                        className="rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface ps-9 pe-3 py-2 text-label-md w-60 max-w-full"
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        maxLength={100}
                        placeholder={t('Search by name or email...', 'ابحث بالاسم أو البريد الإلكتروني...')}
                        aria-label={t('Search registrations', 'البحث في المسجّلين')}
                        disabled={error === 'forbidden' || error === 'not-available'}
                    />
                </div>
                <select
                    className="rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface px-3 py-2 text-label-md"
                    value={selectedFilter}
                    onChange={(e) => changeFilter(e.target.value)}
                    aria-label={t('Filter by status', 'تصفية حسب الحالة')}
                    disabled={loading || error === 'forbidden' || error === 'not-available'}
                >
                    {STATUS_FILTERS.map((status) => (
                        <option key={status} value={status}>
                            {statusLabel(status)}
                        </option>
                    ))}
                </select>
                </div>
            </div>

            {error ? (
                <div className="rounded-xl bg-surface-container-low p-4 text-label-md">
                    <p className="flex items-center gap-2 font-semibold text-error">
                        <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                            {error === 'forbidden' ? 'lock' : error === 'not-available' ? 'event_busy' : 'error'}
                        </span>
                        {error === 'forbidden'
                            ? t('You are not authorized to view these registrations.', 'ليس لديك صلاحية لعرض هؤلاء المسجّلين.')
                            : error === 'not-available'
                                ? t('Registrations are only shown for approved events, or this event link is no longer valid.', 'المسجّلون يظهرون فقط للفعاليات المقبولة، أو أن رابط الفعالية لم يعد صالحاً.')
                                : t('Could not load registrations.', 'تعذّر تحميل المسجّلين.')}
                    </p>
                    {error === 'forbidden' && (
                        <p className="mt-1 text-on-surface-variant">
                            {t('Please sign in again with an admin account.', 'يرجى تسجيل الدخول مجدداً بحساب أدمن.')}
                        </p>
                    )}
                    {error !== 'forbidden' && error !== 'not-available' && (
                        <button type="button" className="btn-secondary mt-3" onClick={() => loadRegistrations(1)}>
                            {t('Try again', 'إعادة المحاولة')}
                        </button>
                    )}
                </div>
            ) : (
                <>
                    <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
                        <div className="rounded-xl bg-surface-container-low p-4">
                            <p className="text-label-sm font-semibold text-on-surface-variant">{t('Total', 'المجموع')}</p>
                            <p className="text-title-lg font-semibold">{total}</p>
                        </div>
                        <div className="rounded-xl bg-surface-container-low p-4">
                            <p className="text-label-sm font-semibold text-on-surface-variant">{statusLabel('confirmed')}</p>
                            <p className="text-title-lg font-semibold text-success">{countBy('confirmed')}</p>
                        </div>
                        <div className="rounded-xl bg-surface-container-low p-4">
                            <p className="text-label-sm font-semibold text-on-surface-variant">{statusLabel('pending')}</p>
                            <p className="text-title-lg font-semibold">{countBy('pending')}</p>
                        </div>
                        <div className="rounded-xl bg-surface-container-low p-4">
                            <p className="text-label-sm font-semibold text-on-surface-variant">{statusLabel('rejected')}</p>
                            <p className="text-title-lg font-semibold text-error">{countBy('rejected')}</p>
                        </div>
                        <div className="rounded-xl bg-surface-container-low p-4">
                            <p className="text-label-sm font-semibold text-on-surface-variant">{statusLabel('cancelled')}</p>
                            <p className="text-title-lg font-semibold text-on-surface-variant">{countBy('cancelled')}</p>
                        </div>
                    </div>

                    <div className={`adm-fade-swap ${fadingOut ? 'is-fading-out' : ''}`}>
                    {loading ? (
                        <p className="text-on-surface-variant">{t('Loading registrations...', 'جاري تحميل المسجّلين...')}</p>
                    ) : visible.length === 0 ? (
                        <p key={filter} className="adm-row-in text-on-surface-variant">
                            {query
                                ? t('No registrations match your search.', 'لا يوجد مسجّلون يطابقون البحث.')
                                : t('No registrations to show.', 'لا يوجد مسجّلون لعرضهم.')}
                        </p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-label-md">
                                <thead>
                                    <tr className="border-b border-outline-variant/40 text-on-surface-variant">
                                        <th className={thClass}>{t('Name / Team', 'الاسم / الفريق')}</th>
                                        <th className={thClass}>{t('Type', 'نوع التسجيل')}</th>
                                        <th className={thClass}>{t('Contact Email', 'البريد الإلكتروني')}</th>
                                        <th className={thClass}>{t('Status', 'الحالة')}</th>
                                        <th className={thClass}>{t('Registered', 'تاريخ التسجيل')}</th>
                                    </tr>
                                </thead>
                                {/* key={filter} remounts the rows so each filter change fades them in again */}
                                <tbody key={filter}>
                                    {visible.map((r, index) => {
                                        const isTeam = r.user?.type === 'team'
                                        const canExpand = isTeam && r.members.length > 0
                                        const isOpen = canExpand && openTeams.has(r.key)
                                        return (
                                            <Fragment key={r.key}>
                                            <tr
                                                className="adm-row-in border-b border-outline-variant/20 hover:bg-surface-container-low/40 transition-colors"
                                                style={{ animationDelay: `${Math.min(index, 10) * 40}ms` }}
                                            >
                                                <td className="py-3 pe-4 font-semibold">
                                                    <div className="flex items-center gap-2">
                                                        <span className="material-symbols-outlined text-primary text-[18px]">
                                                            {isTeam ? 'groups' : 'person'}
                                                        </span>
                                                        <div>
                                                            <p className="font-semibold">{r.user?.name ?? '—'}</p>
                                                            {isTeam && (
                                                                <p className="text-xs text-on-surface-variant font-normal">
                                                                    {r.leaderName && <>{t('Leader', 'القائد')}: <bdi>{r.leaderName}</bdi>{' · '}</>}
                                                                    {ar ? membersAr(r.user?.membersCount ?? 0) : `${r.user?.membersCount} ${r.user?.membersCount === 1 ? 'member' : 'members'}`}
                                                                </p>
                                                            )}
                                                        </div>
                                                        {canExpand && (
                                                            <button
                                                                type="button"
                                                                onClick={() => toggleTeam(r.key)}
                                                                aria-expanded={isOpen}
                                                                aria-label={t('Show team members', 'عرض أعضاء الفريق')}
                                                                className="ms-1 rounded-lg p-1 text-on-surface-variant hover:bg-surface-container-low cursor-pointer"
                                                            >
                                                                <span className="material-symbols-outlined text-[20px] transition-transform" style={{ transform: isOpen ? 'rotate(180deg)' : 'none' }}>
                                                                    expand_more
                                                                </span>
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="py-3 pe-4">
                                                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                                        isTeam
                                                            ? 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300'
                                                            : 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300'
                                                    }`}>
                                                        {isTeam ? (ar ? 'تسجيل فريق' : 'Team') : (ar ? 'تسجيل فردي' : 'Individual')}
                                                    </span>
                                                </td>
                                                <td className="py-3 pe-4 text-on-surface-variant">{r.user?.email ?? '—'}</td>
                                                <td className="py-3 pe-4">
                                                    <span className={`badge ${STATUS_BADGE[r.status] ?? ''}`}>{statusLabel(r.status)}</span>
                                                </td>
                                                <td className="py-3 pe-4 text-on-surface-variant">
                                                    {r.registered_at
                                                        ? new Date(r.registered_at).toLocaleDateString(ar ? 'ar' : 'en', { timeZone: APP_TIME_ZONE })
                                                        : '—'}
                                                </td>
                                            </tr>
                                            {isOpen && (
                                                <tr className="border-b border-outline-variant/20 bg-surface-container-low/40">
                                                    <td colSpan={5} className="px-4 py-3">
                                                        <p className="mb-2 text-label-sm font-semibold text-on-surface-variant">
                                                            {t('Team members', 'أعضاء الفريق')}
                                                        </p>
                                                        <ul className="grid gap-2 sm:grid-cols-2">
                                                            {r.members.map((m, i) => (
                                                                <li key={m.email || i} className="flex items-center justify-between gap-3 rounded-xl bg-surface-container-lowest px-3 py-2">
                                                                    <div className="min-w-0">
                                                                        <p className="truncate font-semibold">{m.name ?? '—'}</p>
                                                                        <p className="truncate text-xs text-on-surface-variant font-normal">{m.email ?? '—'}</p>
                                                                    </div>
                                                                    {m.role && (
                                                                        <span className="shrink-0 rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-medium text-purple-800 dark:bg-purple-900/30 dark:text-purple-300">
                                                                            {m.role === 'leader' ? t('Leader', 'قائد') : t('Member', 'عضو')}
                                                                        </span>
                                                                    )}
                                                                </li>
                                                            ))}
                                                        </ul>
                                                    </td>
                                                </tr>
                                            )}
                                            </Fragment>
                                        )
                                    })}
                                </tbody>
                            </table>
                            {page < lastPage && (
                                <div className="mt-4 flex justify-center">
                                    <button
                                        type="button"
                                        onClick={loadMore}
                                        disabled={loadingMore}
                                        className="rounded-xl border border-outline-variant px-4 py-2 text-label-md font-semibold hover:bg-surface-container-low cursor-pointer disabled:opacity-60"
                                    >
                                        {loadingMore ? t('Loading...', 'جارٍ التحميل...') : t('Load more', 'تحميل المزيد')}
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                    </div>
                </>
            )}
        </section>
    )
}
