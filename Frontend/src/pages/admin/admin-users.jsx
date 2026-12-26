import { motion } from 'framer-motion'
import { useCallback, useEffect, useRef, useState } from 'react'
import AppPageHead from '../../components/app/AppPageHead'
import AdminSidebar, { AdminMobileHeader } from '../../components/admin/AdminSidebar'
import AdminTopbar from '../../components/admin/AdminTopbar'
import ConfirmDialog from '../../components/shared/ConfirmDialog'
import { useLanguage } from '../../hooks/useLanguage'
import { toast } from '../../utils/toast'
import { adminUsersService } from '../../services/admin/adminUsersService.js'
import { apiErrorMessage } from '../app/studentApi.js'
import '../../styles/admin/admin.css'

// تبويب الواجهة → قيمة role عند الباك
const ROLE_TABS = [
    { role: 'all', api: undefined, en: 'All', ar: 'الكل' },
    { role: 'organizer', api: 'organization', en: 'Organizers', ar: 'المنظمون' },
    { role: 'participant', api: 'student', en: 'Participants', ar: 'المشاركون' },
]

// role من الباك: student | organization
const ROLE_LABELS = {
    organization: { en: 'Organizer', ar: 'منظم' },
    student: { en: 'Participant', ar: 'مشارك' },
}

// حالات الطالب (active/suspended/banned) وحالات المنظمة (pending/approved/rejected)
const STATUS_LABELS = {
    active: { en: 'active', ar: 'نشط' },
    suspended: { en: 'suspended', ar: 'معلّق' },
    banned: { en: 'banned', ar: 'محظور' },
    pending: { en: 'pending', ar: 'قيد المراجعة' },
    approved: { en: 'verified', ar: 'موثّقة' },
    rejected: { en: 'rejected', ar: 'مرفوضة' },
}

const STATUS_BADGE = {
    active: 'badge--approved',
    approved: 'badge--approved',
    pending: 'badge--pending',
    suspended: 'badge--rejected',
    banned: 'badge--rejected',
    rejected: 'badge--rejected',
}

// تاريخ الانضمام بأرقام إنجليزية، مثل: 12 ديسمبر 2026
const formatJoined = (iso, ar) => {
    if (!iso) return ''
    const date = new Date(iso)
    if (Number.isNaN(date.getTime())) return ''
    return new Intl.DateTimeFormat(ar ? 'ar-u-nu-latn' : 'en', { day: 'numeric', month: 'long', year: 'numeric' }).format(date)
}

export default function AdminUsers() {
    const { language } = useLanguage()
    const ar = language === 'ar'
    const t = (en, arText) => (ar ? arText : en)
    const label = (map, key) => map[key]?.[ar ? 'ar' : 'en'] ?? key

    const [users, setUsers] = useState([])
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState(null)
    const [roleFilter, setRoleFilter] = useState('all')
    const [search, setSearch] = useState('')
    // البحث بيروح للباك بعد ما الأدمن يوقف كتابة شوي
    const [query, setQuery] = useState('')
    const [page, setPage] = useState(1)
    const [lastPage, setLastPage] = useState(1)
    const [busyId, setBusyId] = useState(null)
    const [pendingDelete, setPendingDelete] = useState(null)
    const [suspendTarget, setSuspendTarget] = useState(null)
    const [suspendReason, setSuspendReason] = useState('')
    const suspendDialog = useRef(null)
    const requestId = useRef(0)
    // أعداد التبويبات: الباك ما بيبعتها، فبناخدها من total تبع كل فلتر (المنظمات الموثّقة + الطلاب)
    const [counts, setCounts] = useState(null)
    const countsRequestId = useRef(0)

    useEffect(() => {
        const timer = setTimeout(() => setQuery(search.trim()), 350)
        return () => clearTimeout(timer)
    }, [search])

    const loadUsers = useCallback(async () => {
        const myRequest = ++requestId.current
        setLoading(true)
        try {
            const role = ROLE_TABS.find((tab) => tab.role === roleFilter)?.api
            // تبويب المنظمون يعرض الموثّقة والمعلّقة (حتى يقدر الأدمن يعيد تفعيل أو يحذف المعلّقة)؛ المرفوضة والمنتظرة مكانها صفحة توثيق المنظمات
            const res = await adminUsersService.list({ role, search: query || undefined, page })
            if (myRequest !== requestId.current) return
            setUsers((res?.data || []).filter((u) => u.role !== 'organization' || ['approved', 'suspended'].includes(u.status)))
            setLastPage(res?.meta?.last_page || 1)
            setLoadError(null)
        } catch (error) {
            if (myRequest !== requestId.current) return
            // The old filter's rows must not stay clickable next to the error
            setUsers([])
            setLoadError(apiErrorMessage(error, ar))
        } finally {
            if (myRequest === requestId.current) setLoading(false)
        }
    }, [roleFilter, query, page, ar])

    useEffect(() => { loadUsers() }, [loadUsers])

    // الأعداد بتتبع البحث: كل تبويب بيبيّن كم واحد رح يطلع فيه
    const loadCounts = useCallback(async () => {
        const myRequest = ++countsRequestId.current
        try {
            const search = query || undefined
            const [orgs, students] = await Promise.all([
                adminUsersService.list({ role: 'organization', status: 'approved', search, page: 1 }),
                adminUsersService.list({ role: 'student', search, page: 1 }),
            ])
            if (myRequest !== countsRequestId.current) return
            const organizer = orgs?.meta?.total ?? 0
            const participant = students?.meta?.total ?? 0
            setCounts({ all: organizer + participant, organizer, participant })
        } catch {
            // لو فشلت الأعداد، التبويبات بتطلع بدون أرقام
            if (myRequest === countsRequestId.current) setCounts(null)
        }
    }, [query])

    useEffect(() => { loadCounts() }, [loadCounts])

    const totalPages = Math.max(1, lastPage)
    const currentPage = Math.min(page, totalPages)

    const changeRole = (role) => {
        setRoleFilter(role)
        setPage(1)
    }

    const changeSearch = (value) => {
        setSearch(value)
        setPage(1)
    }

    // نافذة سبب التعليق (الباك بيطلب سبب 5 أحرف على الأقل وبيبعته للطالب بالإيميل)
    useEffect(() => {
        const dialog = suspendDialog.current
        if (!dialog) return
        if (suspendTarget && !dialog.open) dialog.showModal()
        if (!suspendTarget && dialog.open) dialog.close()
    }, [suspendTarget])

    const openSuspend = (user) => {
        setSuspendReason('')
        setSuspendTarget(user)
    }

    const closeSuspend = () => {
        if (busyId) return
        setSuspendTarget(null)
    }

    const confirmSuspend = async () => {
        const user = suspendTarget
        const reason = suspendReason.trim()
        if (!user) return
        if (reason.length < 5) {
            toast(t('The reason must be at least 5 characters', 'السبب يجب أن يكون 5 أحرف على الأقل'), 'error')
            return
        }
        setBusyId(`${user.role}-${user.id}`)
        try {
            await adminUsersService.suspend(user.id, { reason }, user.role)
            toast(t(`${user.name} suspended`, `تم تعليق حساب ${user.name}`), 'error')
            setSuspendTarget(null)
            await loadUsers()
        } catch (error) {
            toast(apiErrorMessage(error, ar), 'error')
        } finally {
            setBusyId(null)
        }
    }

    const reinstate = async (user) => {
        setBusyId(`${user.role}-${user.id}`)
        try {
            await adminUsersService.activate(user.id, user.role)
            toast(t(`${user.name} reinstated`, `تمت إعادة تفعيل حساب ${user.name}`), 'success')
            await loadUsers()
        } catch (error) {
            toast(apiErrorMessage(error, ar), 'error')
        } finally {
            setBusyId(null)
        }
    }

    const deleteUser = (user) => { setPendingDelete(user) }

    const cancelDelete = () => { if (!busyId) setPendingDelete(null) }

    const confirmDelete = async () => {
        const user = pendingDelete
        if (!user) return
        setBusyId(`${user.role}-${user.id}`)
        try {
            await adminUsersService.remove(user.id, undefined, user.role)
            toast(t(`${user.name} deleted`, `تم حذف ${user.name}`), 'error')
            setPendingDelete(null)
            loadCounts()
            // لو كان آخر واحد بالصفحة، ارجع صفحة لورا
            if (users.length === 1 && page > 1) setPage(page - 1)
            else await loadUsers()
        } catch (error) {
            toast(apiErrorMessage(error, ar), 'error')
        } finally {
            setBusyId(null)
        }
    }

    return (
        <>
            <AppPageHead title={ar ? 'إدارة المستخدمين | EVENTIFY' : 'User Management | EVENTIFY'} />
            <AdminMobileHeader />
            <div className="flex">
                <AdminSidebar />
                <main className="flex-1 w-full px-4 md:px-10 pt-6 pb-24 lg:pb-8">
                    <AdminTopbar title={t('Manage Users', 'إدارة المستخدمين')} />
                    <div className="flex flex-col md:flex-row gap-4 mb-6">
                        <div className="flex-1 relative">
                            <span className="material-symbols-outlined absolute start-4 top-1/2 -translate-y-1/2 text-outline">
                                search
                            </span>
                            <input
                                className="w-full ps-12 pe-4 py-3 rounded-2xl border border-outline-variant bg-surface-container-lowest focus:ring-2 focus:ring-primary focus:border-transparent transition-all outline-none text-body-md"
                                placeholder={t('Search by name or email...', 'ابحث بالاسم أو البريد الإلكتروني...')}
                                type="text"
                                value={search}
                                onChange={(e) => changeSearch(e.target.value)}
                            />
                        </div>
                        <div className="flex flex-wrap gap-2" role="tablist" aria-label={t('Filter users by role', 'تصفية المستخدمين حسب الدور')}>
                            {ROLE_TABS.map((tab) => {
                                const active = tab.role === roleFilter
                                return (
                                    <button
                                        key={tab.role}
                                        type="button"
                                        className={`relative px-5 py-2 rounded-full font-label-md text-label-md whitespace-nowrap transition-colors ${
                                            active
                                                ? 'text-on-primary'
                                                : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                                        }`}
                                        aria-pressed={active}
                                        onClick={() => changeRole(tab.role)}
                                    >
                                        {active && (
                                            <motion.span
                                                layoutId="admin-users-role-pill"
                                                transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                                                className="absolute inset-0 rounded-full bg-primary shadow-sm z-0"
                                            />
                                        )}
                                        <span className="relative z-10">
                                            {ar ? tab.ar : tab.en}
                                            {counts && ` (${counts[tab.role]})`}
                                        </span>
                                    </button>
                                )
                            })}
                        </div>
                    </div>
                    <div className="section-card" style={{ padding: 0, overflow: "hidden" }}>
                        <div className="grid grid-cols-12 gap-4 px-6 py-3 bg-surface-container-low text-on-surface-variant font-label-sm text-label-sm uppercase tracking-wide hidden md:grid">
                            <span className="col-span-4">{t('User', 'المستخدم')}</span>
                            <span className="col-span-3">{t('Role', 'الدور')}</span>
                            <span className="col-span-2">{t('Status', 'الحالة')}</span>
                            <span className="col-span-3 text-center">{t('Actions', 'الإجراءات')}</span>
                        </div>
                        {/* id is a styling hook only (staggered entrance + row hover in admin.css) */}
                        {/* أثناء تحميل فلتر أو بحث جديد، القائمة القديمة باهتة وما بتنكبس، عشان ما ينضغط على الشخص الغلط */}
                        <div
                            className={`divide-y divide-outline-variant/30 transition-opacity ${loading && users.length > 0 ? 'opacity-50 pointer-events-none' : ''}`}
                            id="users-list"
                            aria-busy={loading}
                        >
                            {users.map((user) => (
                                <div
                                    key={`${user.role}-${user.id}`}
                                    className="grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4 px-6 py-4 items-center fade-in"
                                >
                                    <div className="md:col-span-4 flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-full bg-primary-fixed flex items-center justify-center font-label-md text-primary">
                                            {(user.name || '?').charAt(0).toUpperCase()}
                                        </div>
                                        <div>
                                            <p className="font-label-md text-label-md text-on-surface">
                                                {user.name}
                                            </p>
                                            <p className="text-label-sm font-label-sm text-on-surface-variant">
                                                {user.email}
                                            </p>
                                            {user.joined_at && (
                                                <p className="text-label-sm font-label-sm text-outline">
                                                    {t('Joined:', 'تاريخ الانضمام:')} {formatJoined(user.joined_at, ar)}
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                    <div className="md:col-span-3 font-label-md text-label-md text-on-surface-variant">
                                        {label(ROLE_LABELS, user.role)}
                                    </div>
                                    <div className="md:col-span-2">
                                        <span className={`badge ${STATUS_BADGE[user.status] ?? ''}`}>
                                            {label(STATUS_LABELS, user.status)}
                                        </span>
                                    </div>
                                    <div className="md:col-span-3 flex justify-center gap-2">
                                        <>
                                                {!['suspended', 'banned'].includes(user.status) ? (
                                                    <button
                                                        type="button"
                                                        className="btn-danger-outline"
                                                        disabled={busyId === `${user.role}-${user.id}`}
                                                        onClick={() => openSuspend(user)}
                                                    >
                                                        {t('Suspend', 'تعليق')}
                                                    </button>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        className="btn-success"
                                                        disabled={busyId === `${user.role}-${user.id}`}
                                                        onClick={() => reinstate(user)}
                                                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                                                    >
                                                        {busyId === `${user.role}-${user.id}` ? (
                                                            <>
                                                                <span className="material-symbols-outlined animate-spin" style={{ fontSize: 16 }}>progress_activity</span>
                                                                {t('Reinstating...', 'جارٍ التفعيل...')}
                                                            </>
                                                        ) : t('Reinstate', 'إعادة تفعيل')}
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    className="btn-danger-outline"
                                                    disabled={busyId === `${user.role}-${user.id}`}
                                                    onClick={() => deleteUser(user)}
                                                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                                                >
                                                    {busyId === `${user.role}-${user.id}` ? (
                                                        <>
                                                            <span className="material-symbols-outlined animate-spin" style={{ fontSize: 16 }}>progress_activity</span>
                                                            {t('Deleting...', 'جارٍ الحذف...')}
                                                        </>
                                                    ) : t('Delete', 'حذف')}
                                                </button>
                                        </>
                                    </div>
                                </div>
                            ))}
                        </div>
                        {loading && users.length === 0 && (
                            <div className="empty-state fade-in"><h3>{t('Loading...', 'جارٍ التحميل...')}</h3></div>
                        )}
                        {!loading && loadError && (
                            <div className="empty-state fade-in">
                                <h3>{t('Could not load users', 'تعذّر تحميل المستخدمين')}</h3>
                                <p>{loadError}</p>
                                <button type="button" className="btn-secondary cursor-pointer mt-3" onClick={loadUsers}>
                                    {t('Retry', 'إعادة المحاولة')}
                                </button>
                            </div>
                        )}
                        {!loading && !loadError && users.length === 0 && (
                            <div className="empty-state fade-in">
                                <span className="empty-state__icon">
                                    <span className="material-symbols-outlined" aria-hidden="true">
                                        person_search
                                    </span>
                                </span>
                                <h3>{t('No users found', 'لا يوجد مستخدمون')}</h3>
                                <p>{t('No users match your search or filters.', 'لا يوجد مستخدمون مطابقون للبحث أو الفلتر.')}</p>
                            </div>
                        )}
                        {!loadError && users.length > 0 && totalPages > 1 && (
                            <div className="pagination">
                                <button
                                    type="button"
                                    disabled={currentPage === 1}
                                    onClick={() => setPage(currentPage - 1)}
                                >
                                    {t('Prev', 'السابق')}
                                </button>
                                {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                                    <button
                                        key={p}
                                        type="button"
                                        aria-current={p === currentPage}
                                        onClick={() => setPage(p)}
                                    >
                                        {p}
                                    </button>
                                ))}
                                <button
                                    type="button"
                                    disabled={currentPage === totalPages}
                                    onClick={() => setPage(currentPage + 1)}
                                >
                                    {t('Next', 'التالي')}
                                </button>
                            </div>
                        )}
                    </div>
                </main>
            </div>
            <ConfirmDialog
                open={Boolean(pendingDelete)}
                title={t(`Delete ${pendingDelete?.name || 'this account'}?`, `حذف حساب ${pendingDelete?.name || ''}؟`)}
                message={pendingDelete?.role === 'organization'
                    ? t(
                        'The organization will be signed out and cannot log in again. This cannot be undone.',
                        'رح ينسجّل خروج المنظمة، وما رح تقدر تدخل مرة ثانية. لا يمكن التراجع عن ذلك.',
                    )
                    : t(
                        'The account will be signed out, its registrations in upcoming events cancelled, and it cannot log in again. This cannot be undone.',
                        'رح ينسجّل خروج الحساب، وتنلغى تسجيلاته بالفعاليات اللي لسا ما خلصت، وما رح يقدر يدخل مرة ثانية. لا يمكن التراجع عن ذلك.',
                    )}
                confirmLabel={t('Delete', 'حذف')}
                busy={Boolean(busyId)}
                onConfirm={confirmDelete}
                onCancel={cancelDelete}
            />
            <dialog
                ref={suspendDialog}
                className="confirm-dialog"
                dir={ar ? 'rtl' : 'ltr'}
                style={{ position: 'fixed', inset: 0, margin: 'auto' }}
                aria-labelledby="suspend-dialog-title"
                onCancel={(e) => { e.preventDefault(); closeSuspend() }}
                onClick={(e) => { if (e.target === e.currentTarget) closeSuspend() }}
            >
                <h3 id="suspend-dialog-title">{t(`Suspend ${suspendTarget?.name || ''}?`, `تعليق حساب ${suspendTarget?.name || ''}؟`)}</h3>
                <p>
                    {suspendTarget?.role === 'organization'
                        ? t('The organization will be signed out and receive the reason by email.', 'رح ينسجّل خروج المنظمة، ويوصلها السبب على الإيميل.')
                        : t('The student will be signed out and receive the reason by email.', 'رح ينسجّل خروج الطالب، ويوصله السبب على الإيميل.')}
                </p>
                <textarea
                    className="input-primary w-full mt-3"
                    rows={3}
                    value={suspendReason}
                    onChange={(e) => setSuspendReason(e.target.value)}
                    maxLength={1000}
                    placeholder={t('Write the reason (at least 5 characters)...', 'اكتب السبب (5 أحرف على الأقل)...')}
                    aria-label={t('Suspension reason', 'سبب التعليق')}
                />
                {suspendReason.trim().length < 5 && (
                    <p
                        className="text-xs mt-1.5"
                        style={{ color: suspendReason.trim().length > 0 ? 'var(--error, #B3261E)' : 'var(--on-surface-variant)' }}
                    >
                        {t(
                            `Please enter at least 5 characters (${suspendReason.trim().length}/5).`,
                            `يجب كتابة 5 أحرف على الأقل (${suspendReason.trim().length}/5).`,
                        )}
                    </p>
                )}
                <div className="confirm-dialog__actions">
                    <button type="button" className="btn-secondary" onClick={closeSuspend} disabled={Boolean(busyId)}>
                        {t('Cancel', 'إلغاء')}
                    </button>
                    <button
                        type="button"
                        className="btn-primary"
                        style={{ background: 'var(--error, #B3261E)', opacity: Boolean(busyId) || suspendReason.trim().length < 5 ? 0.5 : 1, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                        onClick={confirmSuspend}
                        disabled={Boolean(busyId) || suspendReason.trim().length < 5}
                    >
                        {busyId ? (
                            <>
                                <span className="material-symbols-outlined animate-spin" style={{ fontSize: 16 }}>progress_activity</span>
                                {t('Suspending...', 'جارٍ التعليق...')}
                            </>
                        ) : t('Suspend', 'تعليق')}
                    </button>
                </div>
            </dialog>
        </>
    )
}
