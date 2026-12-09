import { useEffect, useState } from 'react'
import AppPageHead from '../../components/app/AppPageHead'
import AdminSidebar, { AdminMobileHeader } from '../../components/admin/AdminSidebar'
import AdminTopbar from '../../components/admin/AdminTopbar'
import { useLanguage } from '../../hooks/useLanguage'
import { toast } from '../../utils/toast'
import { adminService } from '../../services/admin/adminService.js'
import '../../styles/admin/admin.css'

const ROLE_TABS = [
    { role: 'all', en: 'All', ar: 'الكل' },
    { role: 'organizer', en: 'Organizers', ar: 'المنظمون' },
    { role: 'participant', en: 'Participants', ar: 'المشاركون' },
]

const ROLE_LABELS = {
    organizer: { en: 'Organizer', ar: 'منظم' },
    participant: { en: 'Participant', ar: 'مشارك' },
}

const STATUS_LABELS = {
    active: { en: 'active', ar: 'نشط' },
    suspended: { en: 'suspended', ar: 'معلّق' },
    banned: { en: 'banned', ar: 'محظور' },
    // organization account statuses (Organizers tab)
    approved: { en: 'approved', ar: 'موثّقة' },
    pending: { en: 'pending', ar: 'قيد المراجعة' },
    rejected: { en: 'rejected', ar: 'مرفوضة' },
}

// GET /admin/users lists students AND organizations together; each row has
// role = 'student' | 'organization', and a student and an organization can
// share the same id (the pair role + id identifies a row). Organizations are
// read-only here (no suspend/delete for them in the API), so they get an
// 'org-' prefixed id: it keeps row keys unique and no action can hit a student.
// The Organizers tab uses GET /admin/organizations.
const toParticipant = (user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    role: 'participant',
    status: user.status,
})

// A row of GET /admin/users: a student or an organization.
const toAccount = (row) => (row.role === 'organization' ? toOrganizer(row) : toParticipant(row))

const toOrganizer = (org) => ({
    id: `org-${org.id}`,
    name: org.name,
    email: org.email,
    role: 'organizer',
    status: org.status,
})

export default function AdminUsers() {
    const { language } = useLanguage()
    const ar = language === 'ar'
    const t = (en, arText) => (ar ? arText : en)
    const label = (map, key) => map[key]?.[ar ? 'ar' : 'en'] ?? key

    const [users, setUsers] = useState([])
    const [meta, setMeta] = useState(null)
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState(null)
    const [roleFilter, setRoleFilter] = useState('all')
    const [search, setSearch] = useState('')
    // Search sent to the API, debounced so typing doesn't fire a request per key.
    const [query, setQuery] = useState('')
    const [page, setPage] = useState(1)
    const [busyId, setBusyId] = useState(null)
    const [suspendingUser, setSuspendingUser] = useState(null)
    const [suspendReason, setSuspendReason] = useState('')
    const [deletingUser, setDeletingUser] = useState(null)
    const [deleteReason, setDeleteReason] = useState('')

    useEffect(() => {
        const timer = setTimeout(() => {
            const next = search.trim()
            if (next === query) return
            setLoading(true)
            setQuery(next)
        }, 350)
        return () => clearTimeout(timer)
    }, [search, query])

    // Bumped to load the current page again (retry, after a delete).
    const [reloadKey, setReloadKey] = useState(0)

    useEffect(() => {
        let cancelled = false
        const request = roleFilter === 'organizer'
            // The organizations endpoint has no search: its page is filtered here.
            ? adminService.listOrganizations({ status: 'all', page }).then((res) => {
                const q = query.toLowerCase()
                return {
                    rows: res.data.map(toOrganizer).filter((u) => !q || `${u.name} ${u.email}`.toLowerCase().includes(q)),
                    meta: res.meta,
                }
            })
            // Participants tab asks for students only; "All" gets both kinds.
            : adminService.listUsers({ search: query, page, ...(roleFilter === 'participant' ? { role: 'student' } : {}) }).then((res) => ({ rows: res.data.map(toAccount), meta: res.meta }))
        request
            .then((result) => {
                if (cancelled) return
                setUsers(result.rows)
                setMeta(result.meta)
                setLoadError(null)
            })
            .catch((error) => { if (!cancelled) setLoadError(error.message) })
            .finally(() => { if (!cancelled) setLoading(false) })
        return () => { cancelled = true }
    }, [roleFilter, query, page, reloadKey])

    const reloadUsers = () => {
        setLoading(true)
        setReloadKey((k) => k + 1)
    }

    const totalPages = Math.max(1, meta?.last_page ?? 1)
    const currentPage = Math.min(page, totalPages)
    const start = ((meta?.current_page ?? 1) - 1) * (meta?.per_page ?? 15)
    const pageUsers = users
    const totalCount = loading ? 0 : roleFilter === 'organizer' && query ? users.length : meta?.total ?? users.length

    const goToPage = (p) => {
        if (p === page) return
        setLoading(true)
        setPage(p)
    }

    const changeRole = (role) => {
        if (role === roleFilter) return
        setLoading(true)
        setRoleFilter(role)
        setPage(1)
    }

    const changeSearch = (value) => {
        setSearch(value)
        setPage(1)
    }

    const runAction = async (user, action, successMessage, tone) => {
        if (busyId) return
        setBusyId(user.id)
        try {
            const res = await action()
            if (res?.data) setUsers((prev) => prev.map((u) => (u.id === user.id ? toParticipant(res.data) : u)))
            toast(successMessage, tone)
            return true
        } catch (error) {
            toast(error.message, 'error')
            return false
        } finally {
            setBusyId(null)
        }
    }

    // Suspending needs a reason (5-1000 characters, required by the API).
    const setStatus = async (user, status) => {
        if (status === 'suspended') {
            setSuspendReason('')
            setSuspendingUser(user)
            return
        }
        await runAction(user, () => adminService.activateUser(user.id), t(`${user.name} reinstated`, `تمت إعادة تفعيل حساب ${user.name}`), 'success')
    }

    const confirmSuspend = async () => {
        const reason = suspendReason.trim()
        if (reason.length < 5) {
            toast(t('The reason must be at least 5 characters', 'السبب يجب أن يكون 5 أحرف على الأقل'), 'error')
            return
        }
        const user = suspendingUser
        setSuspendingUser(null)
        await runAction(user, () => adminService.suspendUser(user.id, { reason }), t(`${user.name} suspended`, `تم تعليق حساب ${user.name}`), 'error')
    }

    const confirmDelete = async () => {
        const user = deletingUser
        const reason = deleteReason.trim() || undefined
        setDeletingUser(null)
        const ok = await runAction(user, () => adminService.deleteUser(user.id, { reason }), t(`${user.name} deleted`, `تم حذف ${user.name}`), 'error')
        if (ok) reloadUsers()
    }

    const countLabel = loading
        ? t('Loading users...', 'جاري تحميل المستخدمين...')
        : totalCount === 0
        ? t('0 users', '0 مستخدم')
        : t(
            `Showing ${start + 1}–${start + pageUsers.length} of ${totalCount} users`,
            `عرض ${start + 1}–${start + pageUsers.length} من ${totalCount} مستخدم`,
        )

    return (
        <>
            <AppPageHead title="Manage Users | EVENTIFY" />
            <AdminMobileHeader />
            <div className="flex">
                <AdminSidebar />
                <main className="flex-1 w-full px-4 md:px-10 pt-6 pb-24 lg:pb-8">
                    <AdminTopbar title={t('Manage Users', 'إدارة المستخدمين')} />
                    <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
                        <div>
                            <p className="text-on-surface-variant font-body-md mt-1">
                                {t(
                                    'Search, filter, and moderate participant and organizer accounts.',
                                    'ابحث في حسابات المشاركين والمنظمين وصنّفها وأدِرها.',
                                )}{" "}
                                <span className="font-semibold text-on-surface">{countLabel}</span>
                            </p>
                        </div>
                    </div>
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
                                        className={`px-5 py-2 rounded-full font-label-md text-label-md whitespace-nowrap ${
                                            active
                                                ? 'bg-primary text-on-primary'
                                                : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high transition-colors'
                                        }`}
                                        aria-pressed={active}
                                        onClick={() => changeRole(tab.role)}
                                    >
                                        {ar ? tab.ar : tab.en}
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
                            <span className="col-span-3 text-end">{t('Actions', 'الإجراءات')}</span>
                        </div>
                        {/* id is a styling hook only (staggered entrance + row hover in admin.css) */}
                        <div className="divide-y divide-outline-variant/30" id="users-list">
                            {!loading && !loadError && pageUsers.map((user) => (
                                <div
                                    key={user.id}
                                    className="grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4 px-6 py-4 items-center fade-in"
                                >
                                    <div className="md:col-span-4 flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-full bg-primary-fixed flex items-center justify-center font-label-md text-primary">
                                            {user.name.charAt(0)}
                                        </div>
                                        <div>
                                            <p className="font-label-md text-label-md text-on-surface">
                                                {user.name}
                                            </p>
                                            <p className="text-label-sm font-label-sm text-on-surface-variant">
                                                {user.email}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="md:col-span-3 font-label-md text-label-md text-on-surface-variant">
                                        {label(ROLE_LABELS, user.role)}
                                    </div>
                                    <div className="md:col-span-2">
                                        <span className={`badge ${user.status === 'active' || user.status === 'approved' ? 'badge--approved' : user.status === 'pending' ? 'badge--pending' : 'badge--rejected'}`}>
                                            {label(STATUS_LABELS, user.status)}
                                        </span>
                                    </div>
                                    <div className="md:col-span-3 flex justify-end gap-2">
                                        {user.role === 'organizer' ? null : user.status === 'active' ? (
                                            <button
                                                type="button"
                                                className="btn-danger-outline"
                                                onClick={() => setStatus(user, 'suspended')}
                                            >
                                                {t('Suspend', 'تعليق')}
                                            </button>
                                        ) : (
                                            <button
                                                type="button"
                                                className="btn-success"
                                                onClick={() => setStatus(user, 'active')}
                                            >
                                                {t('Reinstate', 'إعادة تفعيل')}
                                            </button>
                                        )}
                                        {user.role !== 'organizer' && (
                                        <button
                                            type="button"
                                            className="btn-danger-outline"
                                            onClick={() => { setDeleteReason(''); setDeletingUser(user) }}
                                            disabled={busyId === user.id}
                                        >
                                            {t('Delete', 'حذف')}
                                        </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                        {!loading && loadError && (
                            <div className="empty-state fade-in">
                                <span className="empty-state__icon">
                                    <span className="material-symbols-outlined" aria-hidden="true">
                                        cloud_off
                                    </span>
                                </span>
                                <h3>{t('Could not load users', 'تعذّر تحميل المستخدمين')}</h3>
                                <p>{loadError}</p>
                                <button type="button" className="btn-secondary" onClick={reloadUsers}>
                                    {t('Try again', 'إعادة المحاولة')}
                                </button>
                            </div>
                        )}
                        {!loading && !loadError && totalCount === 0 && (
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
                        {!loadError && totalCount > 0 && (
                            <div className="pagination">
                                <button
                                    type="button"
                                    disabled={currentPage === 1}
                                    onClick={() => goToPage(currentPage - 1)}
                                >
                                    {t('Prev', 'السابق')}
                                </button>
                                {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                                    <button
                                        key={p}
                                        type="button"
                                        aria-current={p === currentPage}
                                        onClick={() => goToPage(p)}
                                    >
                                        {p}
                                    </button>
                                ))}
                                <button
                                    type="button"
                                    disabled={currentPage === totalPages}
                                    onClick={() => goToPage(currentPage + 1)}
                                >
                                    {t('Next', 'التالي')}
                                </button>
                            </div>
                        )}
                    </div>
                </main>
            </div>

            {/* Suspend Reason Dialog */}
            {suspendingUser && (
                <div
                    className="fixed inset-0 z-[100000] overflow-y-auto bg-black/75 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 min-h-screen"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="suspend-dialog-title"
                    dir={ar ? 'rtl' : 'ltr'}
                    onClick={() => setSuspendingUser(null)}
                >
                    <div
                        className="relative my-auto w-full max-w-md bg-white dark:bg-[#16181c] rounded-3xl shadow-2xl border border-gray-200/90 dark:border-white/10 p-6 space-y-4"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div>
                            <h3 id="suspend-dialog-title" className="text-lg font-bold text-gray-900 dark:text-white">
                                {t(`Suspend "${suspendingUser.name}"`, `تعليق حساب "${suspendingUser.name}"`)}
                            </h3>
                            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                                {t(
                                    'Reason for suspending this account (at least 5 characters):',
                                    'سبب تعليق الحساب (5 أحرف على الأقل):',
                                )}
                            </p>
                        </div>
                        <textarea
                            className="input-primary w-full"
                            rows={4}
                            value={suspendReason}
                            onChange={(e) => setSuspendReason(e.target.value)}
                            placeholder={t('Write the reason here...', 'اكتبي السبب هون...')}
                            autoFocus
                        />
                        <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                                type="button"
                                onClick={() => setSuspendingUser(null)}
                                className="px-4 py-2.5 rounded-2xl text-xs font-semibold text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
                            >
                                {t('Cancel', 'إلغاء')}
                            </button>
                            <button
                                type="button"
                                onClick={confirmSuspend}
                                disabled={busyId === suspendingUser.id}
                                className="px-4 py-2.5 rounded-2xl text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 dark:text-red-300 dark:bg-red-500/10 dark:hover:bg-red-500/20 dark:border-red-500/30 transition-colors cursor-pointer"
                            >
                                {t('Confirm Suspension', 'تأكيد التعليق')}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Confirm Dialog */}
            {deletingUser && (
                <div
                    className="fixed inset-0 z-[100000] overflow-y-auto bg-black/75 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 min-h-screen"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="delete-dialog-title"
                    dir={ar ? 'rtl' : 'ltr'}
                    onClick={() => setDeletingUser(null)}
                >
                    <div
                        className="relative my-auto w-full max-w-md bg-white dark:bg-[#16181c] rounded-3xl shadow-2xl border border-gray-200/90 dark:border-white/10 p-6 space-y-4"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div>
                            <h3 id="delete-dialog-title" className="text-lg font-bold text-gray-900 dark:text-white">
                                {t(`Delete "${deletingUser.name}"?`, `حذف "${deletingUser.name}"؟`)}
                            </h3>
                            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                                {t('This record will be deleted. This cannot be undone.', 'هذا السجل رح يتحذف. لا يمكن التراجع عن ذلك.')}
                            </p>
                        </div>
                        <textarea
                            className="input-primary w-full"
                            rows={3}
                            value={deleteReason}
                            onChange={(e) => setDeleteReason(e.target.value)}
                            placeholder={t('Reason for deleting (optional)...', 'سبب الحذف (اختياري)...')}
                            autoFocus
                        />
                        <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                                type="button"
                                onClick={() => setDeletingUser(null)}
                                className="px-4 py-2.5 rounded-2xl text-xs font-semibold text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
                            >
                                {t('Cancel', 'إلغاء')}
                            </button>
                            <button
                                type="button"
                                onClick={confirmDelete}
                                disabled={busyId === deletingUser.id}
                                className="px-4 py-2.5 rounded-2xl text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 dark:text-red-300 dark:bg-red-500/10 dark:hover:bg-red-500/20 dark:border-red-500/30 transition-colors cursor-pointer"
                            >
                                {t('Confirm Delete', 'تأكيد الحذف')}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    )
}
