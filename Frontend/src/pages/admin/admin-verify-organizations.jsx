import { motion } from 'framer-motion'
import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import AdminPager from '../../components/admin/AdminPager'
import AppPageHead from '../../components/app/AppPageHead'
import { useLanguage } from '../../hooks/useLanguage'
import { toast } from '../../utils/toast'
import AnimatedCounter from '../../components/shared/AnimatedCounter'
import { adminVerifyOrganizationsService } from '../../services/admin/adminVerifyOrganizationsService.js'
import { fetchAllPages, apiErrorMessage } from '../app/studentApi.js'
import AdminSidebar, { AdminMobileHeader } from '../../components/admin/AdminSidebar'
import AdminTopbar from '../../components/admin/AdminTopbar'
import '../../styles/admin/admin.css'

const STATUS_ORDER = { pending: 0, approved: 1, suspended: 2, rejected: 3 }
const PAGE_SIZE = 8
const STATUS_TABS = [
    { status: 'all', en: 'All', ar: 'الكل' },
    { status: 'pending', en: 'Pending', ar: 'بانتظار المراجعة' },
    { status: 'accepted', en: 'Verified', ar: 'موثّقة' },
    { status: 'rejected', en: 'Rejected', ar: 'مرفوضة' },
]

// The backend sends the organization type as an English constant
const ORG_TYPE_AR = { University: 'جامعة', Company: 'شركة', NGO: 'منظمة غير ربحية', Government: 'جهة حكومية', Startup: 'شركة ناشئة', Other: 'أخرى' }
const orgTypeLabel = (type, ar) => (ar && ORG_TYPE_AR[type]) || type || ''
const REASON_MAX = 1000 // RejectOrganizationRequest: max:1000

const formatDate = (iso, ar) => (iso ? new Date(iso).toLocaleDateString(ar ? 'ar-JO' : 'en-GB') : '—')
const formatSize = (bytes) => {
    if (!bytes) return ''
    return bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

// One row of GET /admin/organizations -> what this page shows.
function toOrg(row) {
    const docs = Array.isArray(row.documents) ? row.documents : []
    const first = docs[0] || null
    return {
        id: row.id,
        slug: row.slug,
        name: row.name,
        email: row.email,
        // The API has a single "approved" status; the page calls it "accepted".
        status: row.status === 'approved' ? 'accepted' : row.status,
        rejectionReason: row.admin_notes || '',
        city: row.city,
        country: row.country,
        orgType: row.type,
        docsCount: row.documents_count ?? docs.length,
        hasLicense: !!row.has_license_document,
        // بيانات الرخصة المكتوبة: لسا ما بيرجعها الباك، فالكروت بتظهر لما توصل
        licenseNumber: row.license_number || '',
        licenseIssuer: row.license_issuer || '',
        licenseIssuedAt: row.license_issued_at || '',
        representative: [row.representative_name, row.representative_title].filter(Boolean).join(' - '),
        phone: row.representative_phone,
        submittedAt: row.verification_submitted_at,
        file: first,
    }
}

export default function AdminVerifyOrganizations() {
    const { language } = useLanguage()
    const ar = language === 'ar'

    const [organizations, setOrganizations] = useState([])
    const [summary, setSummary] = useState({ pending: 0, approved: 0, rejected: 0 })
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState(null)
    const [busyId, setBusyId] = useState(null)
    const [viewingOrg, setViewingOrg] = useState(null)
    const [downloadingLicense, setDownloadingLicense] = useState(false)
    const [rejectingOrg, setRejectingOrg] = useState(null)
    const [rejectReason, setRejectReason] = useState('')
    const [statusFilter, setStatusFilter] = useState('all')
    const [search, setSearch] = useState('')
    const [page, setPage] = useState(1)

    // All organizations that finished registration, pending first. The backend
    // has no search, so every page is loaded (15 each, up to 1500 orgs);
    // a cap of 5 pages used to hide the oldest requests, often pending ones.
    const loadOrganizations = useCallback(async () => {
        try {
            const { items, meta } = await fetchAllPages(adminVerifyOrganizationsService.list, { status: 'all' }, 100)
            setOrganizations(items.map(toOrg).sort((x, y) => STATUS_ORDER[x.status === 'accepted' ? 'approved' : x.status] - STATUS_ORDER[y.status === 'accepted' ? 'approved' : y.status]))
            if (meta?.summary) setSummary(meta.summary)
            setLoadError(null)
        } catch (error) {
            setLoadError(apiErrorMessage(error, ar))
        } finally {
            setLoading(false)
        }
    }, [ar])

    useEffect(() => { loadOrganizations() }, [loadOrganizations])

    // ?org=<id> (من إشعار طلب التوثيق): بتنفتح نافذة هاي المنظمة مباشرة
    const [searchParams, setSearchParams] = useSearchParams()
    const orgParam = searchParams.get('org')
    useEffect(() => {
        if (!orgParam || loading) return
        setSearchParams((prev) => { prev.delete('org'); return prev }, { replace: true })
        const target = organizations.find((o) => String(o.id) === orgParam)
        if (target) { setViewingOrg(target); return }
        if (loadError) return
        // Not in the loaded list: ask the backend for this one organization
        adminVerifyOrganizationsService.show(orgParam)
            .then((res) => { if (res?.data) setViewingOrg(toOrg(res.data)) })
            .catch(() => toast(ar ? 'هذه المنظمة غير موجودة.' : 'This organization was not found.', 'error'))
    }, [orgParam, loading, organizations, loadError, ar, setSearchParams])

    // Escape closes the top window: the reject dialog first, then the license window.
    useEffect(() => {
        if (!viewingOrg && !rejectingOrg) return
        const onKey = (e) => {
            if (e.key !== 'Escape') return
            if (rejectingOrg) setRejectingOrg(null)
            else setViewingOrg(null)
        }
        document.addEventListener('keydown', onKey)
        return () => document.removeEventListener('keydown', onKey)
    }, [viewingOrg, rejectingOrg])

    const retryLoad = () => {
        setLoading(true)
        loadOrganizations()
    }

    const openRejectDialog = (org) => {
        setRejectReason('')
        setRejectingOrg(org)
    }

    const confirmReject = async () => {
        const org = rejectingOrg
        const reason = rejectReason.trim()
        if (reason.length < 5) {
            toast(ar ? 'سبب الرفض يجب أن يكون 5 أحرف على الأقل' : 'The rejection reason must be at least 5 characters', 'error')
            return
        }
        setBusyId(org.id)
        try {
            await adminVerifyOrganizationsService.reject(org.id, { admin_notes: reason })
            toast(ar ? `تم رفض طلب "${org.name}"، وأُرسل السبب لها عبر الإيميل` : `Application for "${org.name}" rejected, reason emailed to them`, 'error')
            if (viewingOrg?.id === org.id) setViewingOrg(null)
            setRejectingOrg(null)
            await loadOrganizations()
        } catch (error) {
            toast(apiErrorMessage(error, ar), 'error')
        } finally {
            setBusyId(null)
        }
    }

    const handleAccept = async (orgId) => {
        const org = organizations.find((o) => o.id === orgId)
        setBusyId(orgId)
        try {
            await adminVerifyOrganizationsService.approve(orgId)
            toast(ar ? `تم قبول وتوثيق "${org?.name}" بنجاح` : `Application for "${org?.name}" verified successfully`, 'success')
            if (viewingOrg?.id === orgId) setViewingOrg(null)
            await loadOrganizations()
        } catch (error) {
            toast(apiErrorMessage(error, ar), 'error')
        } finally {
            setBusyId(null)
        }
    }

    const handleDownloadLicense = async (org) => {
        setDownloadingLicense(true)
        toast(ar ? `جاري تحميل رخصة ${org.name}...` : `Fetching license for ${org.name}...`, 'info')
        try {
            const blob = await adminVerifyOrganizationsService.downloadLicense(org.id)
            const url = window.URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            // Keep the uploaded file's own name and type (PDF or image)
            a.download = org.file?.name || `license-${org.slug || org.id}`
            document.body.appendChild(a)
            a.click()
            a.remove()
            window.URL.revokeObjectURL(url)
            toast(ar ? 'تم تحميل نسخة الوثيقة الرسمية' : 'Official license copy downloaded', 'success')
        } catch (error) {
            toast(apiErrorMessage(error, ar), 'error')
        } finally {
            setDownloadingLicense(false)
        }
    }

    const query = search.trim().toLowerCase()
    const matching = organizations.filter((o) =>
        (statusFilter === 'all' || o.status === statusFilter) &&
        (!query || [o.name, o.email, o.city, o.country].some((v) => String(v || '').toLowerCase().includes(query))))
    const totalPages = Math.max(1, Math.ceil(matching.length / PAGE_SIZE))
    const currentPage = Math.min(page, totalPages)
    const visibleOrgs = matching.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
    // Tab counts are the backend's platform totals, like the stat cards
    const SUMMARY_KEY = { pending: 'pending', accepted: 'approved', rejected: 'rejected' }
    const countFor = (status) => (status === 'all'
        ? (summary.pending || 0) + (summary.approved || 0) + (summary.rejected || 0)
        : summary[SUMMARY_KEY[status]] || 0)
    const changePage = (p) => { setPage(p); window.scrollTo({ top: 0, behavior: 'smooth' }) }

    const pendingCount = summary.pending
    const acceptedCount = summary.approved
    const rejectedCount = summary.rejected

    return (
        <>
            <AppPageHead title={ar ? 'توثيق الجهات المنظمة | EVENTIFY' : 'Verify Organizations | EVENTIFY'} />
            <AdminMobileHeader />
            <div className="flex min-h-screen">
                <AdminSidebar />
                <main className="w-full flex-1 px-4 pt-6 pb-24 md:px-10 lg:pb-8">
                    <AdminTopbar title={ar ? 'توثيق المنظمات' : 'Verify Organizations'} />

                    {/* Stats Grid */}
                    <div className="stat-grid stat-grid--3 mb-6">
                        <div className="stat-card">
                            <div className="stat-card__top">
                                <span className="stat-card__icon"><span className="material-symbols-outlined">hourglass_top</span></span>
                            </div>
                            <p className="stat-card__value"><AnimatedCounter value={pendingCount} /></p>
                            <p className="stat-card__label">{ar ? 'بانتظار المراجعة' : 'Pending review'}</p>
                            <p className="stat-card__hint">{ar ? 'الإجمالي حالياً' : 'Right now'}</p>
                        </div>
                        <div className="stat-card">
                            <div className="stat-card__top">
                                <span className="stat-card__icon"><span className="material-symbols-outlined">verified</span></span>
                            </div>
                            <p className="stat-card__value"><AnimatedCounter value={acceptedCount} /></p>
                            <p className="stat-card__label">{ar ? 'منظمات تم توثيقها' : 'Verified organizations'}</p>
                            <p className="stat-card__hint">{ar ? 'الإجمالي' : 'All time'}</p>
                        </div>
                        <div className="stat-card">
                            <div className="stat-card__top">
                                <span className="stat-card__icon"><span className="material-symbols-outlined">block</span></span>
                            </div>
                            <p className="stat-card__value"><AnimatedCounter value={rejectedCount} /></p>
                            <p className="stat-card__label">{ar ? 'طلبات مرفوضة' : 'Rejected requests'}</p>
                            <p className="stat-card__hint">{ar ? 'الإجمالي' : 'All time'}</p>
                        </div>
                    </div>

                    {/* Search + status tabs */}
                    <div className="flex flex-col md:flex-row gap-4 mb-6">
                        <div className="flex-1 relative">
                            <span className="material-symbols-outlined absolute start-4 top-1/2 -translate-y-1/2 text-outline">search</span>
                            <input
                                className="w-full ps-12 pe-4 py-3 rounded-2xl border border-outline-variant bg-surface-container-lowest focus:ring-2 focus:ring-primary focus:border-transparent transition-all outline-none text-body-md"
                                placeholder={ar ? 'ابحث باسم المنظمة أو البريد أو المدينة...' : 'Search by name, email or city...'}
                                type="text"
                                value={search}
                                onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                            />
                        </div>
                        <div className="flex flex-wrap gap-2" role="tablist" aria-label={ar ? 'تصفية المنظمات حسب الحالة' : 'Filter organizations by status'}>
                            {STATUS_TABS.map((tab) => {
                                const active = tab.status === statusFilter
                                return (
                                    <button
                                        key={tab.status}
                                        type="button"
                                        className={`relative px-5 py-2 rounded-full font-label-md text-label-md whitespace-nowrap transition-colors ${
                                            active
                                                ? 'text-on-primary'
                                                : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                                        }`}
                                        aria-pressed={active}
                                        onClick={() => { setStatusFilter(tab.status); setPage(1) }}
                                    >
                                        {active && (
                                            <motion.span
                                                layoutId="admin-verify-orgs-pill"
                                                transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                                                className="absolute inset-0 rounded-full bg-primary shadow-sm z-0"
                                            />
                                        )}
                                        <span className="relative z-10">{ar ? tab.ar : tab.en} <span>({countFor(tab.status)})</span></span>
                                    </button>
                                )
                            })}
                        </div>
                    </div>

                    {/* Organizations List */}
                    <section className="space-y-4">
                        {loading && (
                            <p className="py-10 text-center text-on-surface-variant">{ar ? 'جاري التحميل...' : 'Loading...'}</p>
                        )}
                        {!loading && loadError && (
                            <div className="section-card text-center space-y-3">
                                <p className="text-on-surface-variant">{loadError}</p>
                                <button type="button" className="btn-success cursor-pointer text-xs py-2 px-4" onClick={retryLoad}>{ar ? 'إعادة المحاولة' : 'Retry'}</button>
                            </div>
                        )}
                        {!loading && !loadError && organizations.length === 0 && (
                            <p className="py-10 text-center text-on-surface-variant">{ar ? 'لا توجد طلبات توثيق حالياً' : 'No verification requests yet'}</p>
                        )}
                        {!loading && !loadError && organizations.length > 0 && matching.length === 0 && (
                            <p className="py-10 text-center text-on-surface-variant">{ar ? 'لا توجد منظمات مطابقة للبحث أو الفلتر.' : 'No organizations match your search or filter.'}</p>
                        )}
                        {!loading && !loadError && visibleOrgs.map((org, idx) => (
                            <article 
                                key={org.id} 
                                className="section-card row-animated transition-all duration-200 hover:shadow-md"
                                style={{ '--stagger-idx': idx }}
                            >
                                <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start">
                                    <div className="flex-1">
                                        <div className="mb-2 flex flex-wrap items-center gap-2">
                                            <h3 className="text-title-lg font-semibold">{org.name}</h3>
                                            {org.status === 'pending' && <span className="badge badge--pending">{ar ? 'قيد المراجعة' : 'Pending'}</span>}
                                            {org.status === 'accepted' && (
                                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30 shadow-sm">
                                                    <span className="material-symbols-outlined text-[16px]">check_circle</span>
                                                    {ar ? 'تم التحقق' : 'Verified'}
                                                </span>
                                            )}
                                            {org.status === 'rejected' && (
                                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-red-50 text-red-700 border border-red-200 dark:bg-red-500/10 dark:text-red-300 dark:border-red-500/30 shadow-sm">
                                                    <span className="material-symbols-outlined text-[16px]">cancel</span>
                                                    {ar ? 'مرفوض' : 'Rejected'}
                                                </span>
                                            )}
                                            {org.status === 'suspended' && (
                                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-red-50 text-red-700 border border-red-200 dark:bg-red-500/10 dark:text-red-300 dark:border-red-500/30 shadow-sm">
                                                    <span className="material-symbols-outlined text-[16px]">block</span>
                                                    {ar ? 'معلّقة' : 'Suspended'}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-on-surface-variant text-sm">{[orgTypeLabel(org.orgType, ar), [org.city, org.country].filter(Boolean).join(', '), org.docsCount ? (ar ? (org.docsCount === 1 ? 'وثيقة مرفقة' : `${org.docsCount} وثائق مرفقة`) : `${org.docsCount} document${org.docsCount === 1 ? '' : 's'} attached`) : null].filter(Boolean).join(' · ')}</p>
                                        {org.status === 'rejected' && org.rejectionReason && (
                                            <p className="mt-1 text-xs text-red-600 dark:text-red-300">{ar ? 'سبب الرفض: ' : 'Rejection reason: '}{org.rejectionReason}</p>
                                        )}
                                        
                                        <div className="mt-4 grid grid-cols-1 gap-3 text-label-md md:grid-cols-2">
                                            {[
                                                { label: 'Email', labelAr: 'البريد الإلكتروني', value: org.email, valueAr: org.email },
                                                { label: 'License', labelAr: 'الترخيص', value: org.hasLicense ? 'attached' : 'missing', valueAr: org.hasLicense ? 'مرفق' : 'غير مرفق' },
                                            ].map((detail, dIdx) => (
                                                <span key={dIdx} className="rounded-lg bg-surface-container-low p-3 flex items-center justify-between gap-2 text-xs">
                                                    <span className="text-on-surface-variant font-medium">{ar ? detail.labelAr : detail.label}</span>
                                                    <span className="font-semibold text-primary truncate" dir="ltr">{ar ? detail.valueAr : detail.value}</span>
                                                </span>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Action Buttons: View License + Accept/Reject */}
                                    <div className="flex flex-wrap items-center gap-2.5 pt-1 lg:pt-0">
                                        <button
                                            type="button"
                                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-primary bg-primary/10 hover:bg-primary/20 border border-primary/25 transition-all cursor-pointer shadow-sm active:scale-95 hover:shadow-primary/10 hover:shadow-md"
                                            onClick={() => setViewingOrg(org)}
                                            title={ar ? 'معاينة رخصة ووثيقة التوثيق الرسمية' : 'View official license / document'}
                                        >
                                            <span className="material-symbols-outlined text-[18px]">{org.hasLicense ? 'verified' : 'info'}</span>
                                            <span>{org.hasLicense ? (ar ? 'عرض الرخصة' : 'View License') : (ar ? 'عرض التفاصيل' : 'View details')}</span>
                                        </button>

                                        {org.status === 'pending' ? (
                                            <>
                                                <button
                                                    type="button"
                                                    className="btn-danger-outline hover:bg-red-50 transition-colors cursor-pointer text-xs py-2 px-3.5"
                                                    onClick={() => openRejectDialog(org)}
                                                    disabled={busyId === org.id}
                                                >
                                                    {ar ? 'رفض' : 'Reject'}
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn-success hover:brightness-105 transition-all cursor-pointer text-xs py-2 px-4 shadow-sm inline-flex items-center gap-1.5"
                                                    onClick={() => handleAccept(org.id)}
                                                    disabled={busyId === org.id}
                                                >
                                                    {busyId === org.id ? (
                                                        <>
                                                            <span className="material-symbols-outlined animate-spin" style={{ fontSize: 16 }}>progress_activity</span>
                                                            {ar ? 'جارٍ القبول...' : 'Accepting...'}
                                                        </>
                                                    ) : (ar ? 'قبول' : 'Accept')}
                                                </button>
                                            </>
                                        ) : (
                                            <span className="text-xs text-on-surface-variant self-center font-medium px-3.5 py-2 rounded-xl bg-surface-container-low border border-outline-variant/30">
                                                {ar ? 'تم تسجيل القرار' : 'Decision recorded'}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </article>
                        ))}
                        {!loading && !loadError && <AdminPager page={currentPage} totalPages={totalPages} onChange={changePage} ar={ar} />}
                    </section>
                </main>
            </div>

            {/* License Viewer Modal — High Z-Index, Perfectly Centered on Viewport */}
            {viewingOrg && (
                <div
                    className="fixed inset-0 z-[99999] overflow-y-auto bg-black/75 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 min-h-screen"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="license-modal-title"
                    dir={ar ? 'rtl' : 'ltr'}
                    onClick={() => setViewingOrg(null)}
                >
                    <div
                        className="relative my-auto w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-gray-200/90 dark:border-white/10 p-6 md:p-8 space-y-5 animate-in zoom-in-95 duration-200 flex flex-col"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Modal Header */}
                        <div className="flex items-start justify-between gap-4 border-b border-gray-100 dark:border-white/10 pb-4">
                            <div className="flex items-center gap-3">
                                <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center flex-shrink-0 border border-primary/20 shadow-inner">
                                    <span className="material-symbols-outlined text-2xl">verified_user</span>
                                </div>
                                <div>
                                    <h3 id="license-modal-title" className="text-lg md:text-xl font-bold text-gray-900 dark:text-white leading-snug">
                                        {ar ? 'وثيقة التوثيق والرخصة الرسمية' : 'Official License & Verification Document'}
                                    </h3>
                                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                                        {ar ? 'الجهة المنظمة: ' : 'Organization: '}
                                        <strong className="text-primary font-semibold">{viewingOrg.name}</strong>
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setViewingOrg(null)}
                                className="text-gray-400 hover:text-gray-700 dark:hover:text-white p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-[#23262c] transition-colors cursor-pointer"
                                aria-label="Close modal"
                            >
                                <span className="material-symbols-outlined text-xl">close</span>
                            </button>
                        </div>

                        {/* License Certificate Simulated Preview */}
                        <div className="relative rounded-2xl border-2 border-dashed border-primary/30 bg-gradient-to-br from-amber-50/40 via-white to-primary/5 dark:from-[#FF4D2E]/10 dark:via-[#16181c] dark:to-[#16181c] p-5 md:p-6 shadow-sm overflow-hidden">
                            {/* Watermark Emblem */}
                            <div className="absolute right-4 bottom-4 opacity-5 pointer-events-none select-none">
                                <span className="material-symbols-outlined text-[160px]">verified</span>
                            </div>

                            <div className="flex justify-between items-start gap-4 mb-4">
                                <div>
                                    <span className="text-[10px] font-bold tracking-widest text-primary uppercase block">
                                        {ar ? 'شهادة اعتماد وتوثيق منصة EVENTIFY' : 'EVENTIFY OFFICIAL VERIFICATION CERTIFICATE'}
                                    </span>
                                    <h4 className="text-base md:text-lg font-bold text-gray-900 dark:text-white mt-1">
                                        {viewingOrg.file?.name || (ar ? 'وثيقة الترخيص' : 'License document')}
                                    </h4>
                                </div>
                                <div className="text-end flex-shrink-0">
                                    <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold border ${
                                        viewingOrg.status === 'accepted'
                                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                                            : viewingOrg.status === 'rejected'
                                                ? 'bg-red-100 text-red-800 border-red-300 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30'
                                                : 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                                    }`}>
                                        <span className="material-symbols-outlined text-[14px]">{viewingOrg.status === 'accepted' ? 'check' : viewingOrg.status === 'rejected' ? 'close' : 'schedule'}</span>
                                        {viewingOrg.status === 'accepted' ? (ar ? 'موثّقة' : 'Verified') : viewingOrg.status === 'rejected' ? (ar ? 'مرفوضة' : 'Rejected') : (ar ? 'قيد المراجعة' : 'Pending review')}
                                    </span>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                                {[
                                    [ar ? 'رقم السجل / الترخيص' : 'License / Registration No.', viewingOrg.licenseNumber, true],
                                    [ar ? 'الجهة المصدرة' : 'Issuing Authority', viewingOrg.licenseIssuer, false],
                                    [ar ? 'تاريخ إصدار الرخصة' : 'License issue date', viewingOrg.licenseIssuedAt ? formatDate(viewingOrg.licenseIssuedAt, ar) : '', false],
                                ].filter(([, value]) => value).map(([label, value, mono]) => (
                                    <div key={label} className="bg-white/85 backdrop-blur-sm p-3 rounded-xl border border-gray-100 dark:border-white/10 shadow-2xs">
                                        <p className="text-gray-500 dark:text-gray-400 font-medium">{label}</p>
                                        <p className={`${mono ? 'font-mono font-bold text-sm' : 'font-semibold'} text-gray-900 dark:text-white mt-0.5`} dir={mono ? 'ltr' : undefined}>{value}</p>
                                    </div>
                                ))}
                                <div className="bg-white/85 backdrop-blur-sm p-3 rounded-xl border border-gray-100 dark:border-white/10 shadow-2xs">
                                    <p className="text-gray-500 dark:text-gray-400 font-medium">{ar ? 'البريد الإلكتروني' : 'Email'}</p>
                                    <p className="font-mono font-bold text-sm text-gray-900 dark:text-white mt-0.5" dir="ltr">{viewingOrg.email}</p>
                                </div>
                                <div className="bg-white/85 backdrop-blur-sm p-3 rounded-xl border border-gray-100 dark:border-white/10 shadow-2xs">
                                    <p className="text-gray-500 dark:text-gray-400 font-medium">{ar ? 'الجهة والموقع' : 'Organization & location'}</p>
                                    <p className="font-semibold text-gray-900 dark:text-white mt-0.5">
                                        {[orgTypeLabel(viewingOrg.orgType, ar), [viewingOrg.city, viewingOrg.country].filter(Boolean).join(', ')].filter(Boolean).join(' · ') || '—'}
                                    </p>
                                </div>
                                <div className="bg-white/85 backdrop-blur-sm p-3 rounded-xl border border-gray-100 dark:border-white/10 shadow-2xs">
                                    <p className="text-gray-500 dark:text-gray-400 font-medium">{ar ? 'الممثل المفوّض' : 'Authorized Representative'}</p>
                                    <p className="font-semibold text-gray-900 dark:text-white mt-0.5">
                                        {viewingOrg.representative || '—'}{viewingOrg.phone ? ` · ${viewingOrg.phone}` : ''}
                                    </p>
                                </div>
                                <div className="bg-white/85 backdrop-blur-sm p-3 rounded-xl border border-gray-100 dark:border-white/10 shadow-2xs">
                                    <p className="text-gray-500 dark:text-gray-400 font-medium">{ar ? 'تاريخ إرسال الطلب والملف' : 'Request date & file'}</p>
                                    <p className="font-semibold text-gray-900 dark:text-white mt-0.5">
                                        {formatDate(viewingOrg.submittedAt, ar)}{viewingOrg.file ? ` • ${viewingOrg.file.name} (${formatSize(viewingOrg.file.size)})` : ''}
                                    </p>
                                </div>
                            </div>

                            <div className="mt-4 pt-3 border-t border-gray-200/60 dark:border-white/10 flex flex-wrap items-center justify-between text-[11px] text-gray-500 dark:text-gray-400 font-mono">
                                <span>{viewingOrg.slug}</span>
                                <span className={`font-semibold ${viewingOrg.status === 'accepted' ? 'text-emerald-700 dark:text-emerald-400' : viewingOrg.status === 'rejected' ? 'text-red-700 dark:text-red-400' : 'text-amber-700 dark:text-amber-400'}`}>
                                    {viewingOrg.status === 'accepted'
                                        ? (ar ? 'موثّقة من الإدارة' : 'Verified by Platform Administrator')
                                        : viewingOrg.status === 'rejected'
                                            ? (ar ? 'تم رفضها من الإدارة' : 'Rejected by Platform Administrator')
                                            : (ar ? 'بانتظار قرار الإدارة' : 'Awaiting administrator decision')}
                                </span>
                            </div>
                        </div>

                        {/* Modal Footer / Actions */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-gray-100 dark:border-white/10">
                            <button
                                type="button"
                                onClick={() => handleDownloadLicense(viewingOrg)}
                                disabled={downloadingLicense || !viewingOrg.hasLicense}
                                className="flex items-center gap-2 px-5 py-2.5 rounded-2xl text-xs font-bold text-gray-800 bg-gray-100 hover:bg-gray-200 dark:text-white dark:bg-[#23262c] dark:hover:bg-[#2b2f36] transition-all cursor-pointer active:scale-95"
                            >
                                <span className="material-symbols-outlined text-[18px]">download</span>
                                <span>{downloadingLicense ? (ar ? 'جاري التحميل...' : 'Downloading...') : (ar ? 'تحميل الوثيقة الأصلية' : 'Download Original File')}</span>
                            </button>

                            <div className="flex items-center gap-2">
                                {viewingOrg.status === 'pending' && (
                                    <>
                                        <button
                                            type="button"
                                            onClick={() => openRejectDialog(viewingOrg)}
                                            disabled={busyId === viewingOrg.id}
                                            className="px-4 py-2.5 rounded-2xl text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 dark:text-red-300 dark:bg-red-500/10 dark:hover:bg-red-500/20 dark:border-red-500/30 transition-colors cursor-pointer"
                                        >
                                            {ar ? 'رفض الطلب' : 'Reject'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleAccept(viewingOrg.id)}
                                            disabled={busyId === viewingOrg.id}
                                            className="px-5 py-2.5 rounded-2xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-md shadow-emerald-600/20 transition-all cursor-pointer active:scale-95"
                                        >
                                            {ar ? 'قبول وتوثيق المنظمة' : 'Accept & Verify'}
                                        </button>
                                    </>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setViewingOrg(null)}
                                    className="px-4 py-2.5 rounded-2xl text-xs font-semibold text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/10 transition-colors cursor-pointer"
                                >
                                    {ar ? 'إغلاق' : 'Close'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Reject Reason Dialog */}
            {rejectingOrg && (
                <div
                    className="fixed inset-0 z-[100000] overflow-y-auto bg-black/75 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 min-h-screen"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="reject-dialog-title"
                    dir={ar ? 'rtl' : 'ltr'}
                    onClick={() => setRejectingOrg(null)}
                >
                    <div
                        className="relative my-auto w-full max-w-md bg-white dark:bg-[#16181c] rounded-3xl shadow-2xl border border-gray-200/90 dark:border-white/10 p-6 space-y-4"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div>
                            <h3 id="reject-dialog-title" className="text-lg font-bold text-gray-900 dark:text-white">
                                {ar ? `رفض طلب "${rejectingOrg.name}"` : `Reject "${rejectingOrg.name}"`}
                            </h3>
                            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                                {ar
                                    ? 'سبب الرفض لازم يكون 5 أحرف على الأقل، وح يُرسل للمنظمة عبر الإيميل.'
                                    : 'The reason must be at least 5 characters, and will be emailed to the organization.'}
                            </p>
                        </div>
                        <textarea
                            className="input-primary w-full"
                            rows={4}
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            maxLength={REASON_MAX}
                            placeholder={ar ? 'اكتب سبب الرفض…' : 'Write the rejection reason here...'}
                            autoFocus
                        />
                        <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                                type="button"
                                onClick={() => setRejectingOrg(null)}
                                className="px-4 py-2.5 rounded-2xl text-xs font-semibold text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/10 transition-colors cursor-pointer"
                            >
                                {ar ? 'إلغاء' : 'Cancel'}
                            </button>
                            <button
                                type="button"
                                onClick={confirmReject}
                                disabled={busyId === rejectingOrg.id}
                                className="px-4 py-2.5 rounded-2xl text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 dark:text-red-300 dark:bg-red-500/10 dark:hover:bg-red-500/20 dark:border-red-500/30 transition-colors cursor-pointer"
                            >
                                {ar ? 'تأكيد الرفض' : 'Confirm Rejection'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    )
}
