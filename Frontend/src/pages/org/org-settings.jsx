import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import AppPageHead from '../../components/app/AppPageHead'
import { toast } from '../../utils/toast.js'
import { useOrgPageControls } from './useOrgPageControls.js'
import LangToggleBtn from '../../components/org/LangToggleBtn'
import '../../styles/org/sidebar.css'
import OrgSidebar, { OrgMobileHeader } from '../../components/org/OrgSidebar'
import { OrgNotifMenu, OrgProfileMenu } from '../../components/org/OrgTopbarMenus'
import { orgInitials } from '../../components/org/orgFormat'
import { useAuth } from '../../hooks/useAuth'
import { useLanguage } from '../../hooks/useLanguage'
import { profileService } from '../../services/organization/profileService.js'
import { APP_TIME_ZONE } from '../../utils/dateTime'
import '../../styles/admin/admin.css'
import '../../styles/org/org-create-event.css'

// Form fields <-> organization fields (OrganizationResource / UpdateProfileRequest).
// The sign-in email is changed from its own dialog (Security & sign-in), not from this form.
const FIELD_MAP = { name: 'name', type: 'type', website: 'website', city: 'city', country: 'country', desc: 'description' }

const ORG_TYPES = [
    { value: 'University', ar: 'جامعة' },
    { value: 'Company', ar: 'شركة' },
    { value: 'NGO', ar: 'منظمة غير ربحية' },
    { value: 'Government', ar: 'جهة حكومية' },
    { value: 'Startup', ar: 'شركة ناشئة' },
    { value: 'Other', ar: 'أخرى' },
]

function formFromAccount(a) {
    return {
        name: a?.name || '',
        type: a?.type || '',
        website: a?.website || '',
        city: a?.city || '',
        country: a?.country || '',
        desc: a?.description || '',
    }
}

function firstError(err, fallback) {
    const msgs = err?.errors ? Object.values(err.errors).flat().filter(Boolean) : []
    return msgs[0] || err?.message || fallback
}

const EMPTY_PW = { current_password: '', password: '', password_confirmation: '' }
const EMPTY_EMAIL = { email: '', current_password: '' }

// Same dialog look as the student profile (change password / change email).
const PRESS = 'transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-95 active:brightness-90'
const INPUT = 'w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-on-surface outline-none transition-shadow focus:border-primary focus:ring-2 focus:ring-primary/20'
const LABEL = 'flex flex-col gap-1 font-label-md text-label-md text-on-surface'
const CARD = 'rounded-2xl border border-outline-variant/50 bg-surface-container-lowest row-animated'

export default function OrgSettings() {
    useOrgPageControls()
    const { account, refresh } = useAuth()
    const { language, isRtl } = useLanguage()
    const ar = Boolean(isRtl || language?.startsWith('ar'))
    const t = (arText, enText) => (ar ? arText : enText)

    const [form, setForm] = useState(() => formFromAccount(account))
    const [saving, setSaving] = useState(false)
    const [logoBusy, setLogoBusy] = useState(false)
    const logoInputRef = useRef(null)
    const licenseInputRef = useRef(null)

    // Change password dialog — PATCH /org/password
    const [pwOpen, setPwOpen] = useState(false)
    const [pw, setPw] = useState(EMPTY_PW)
    const [pwErrors, setPwErrors] = useState({})
    const [pwBusy, setPwBusy] = useState(false)

    // Change email dialog — PATCH /org/profile { email, current_password }. The new
    // address is kept as pending_email until the owner opens the confirmation link
    // (/org/confirm-email); the current email keeps working until then.
    const [emailOpen, setEmailOpen] = useState(false)
    const [emailForm, setEmailForm] = useState(EMPTY_EMAIL)
    const [emailErrors, setEmailErrors] = useState({})
    const [emailBusy, setEmailBusy] = useState(false)

    // Fill the form once the account arrives from /org/me (the first render may come before it).
    const filledFor = useRef(account ? account.id : null)
    useEffect(() => {
        if (account && filledFor.current !== account.id) {
            filledFor.current = account.id
            setForm(formFromAccount(account))
        }
    }, [account])

    // Escape closes an open dialog (unless it is saving)
    useEffect(() => {
        if (!pwOpen && !emailOpen) return
        const onKey = e => {
            if (e.key !== 'Escape') return
            if (pwOpen && !pwBusy) setPwOpen(false)
            if (emailOpen && !emailBusy) setEmailOpen(false)
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [pwOpen, emailOpen, pwBusy, emailBusy])

    function handleField(e) {
        const { id, value } = e.target
        const key = id.replace('org-', '')
        setForm(prev => ({ ...prev, [key]: value }))
    }

    // PATCH /org/profile with the fields that changed.
    async function handleSave(e) {
        e.preventDefault()
        const original = formFromAccount(account)
        // The description can be edited but not emptied (the API rejects an empty one).
        if (form.desc.trim() === '' && original.desc !== '') {
            toast(t('وصف المنظمة مطلوب ولا يمكن تركه فارغًا.', 'The organization description is required.'), 'error')
            return
        }
        const body = {}
        Object.entries(FIELD_MAP).forEach(([key, apiKey]) => {
            const value = form[key].trim()
            if (value !== original[key]) body[apiKey] = value === '' ? null : value
        })
        if (!Object.keys(body).length) {
            toast(t('لا توجد تغييرات لحفظها', 'No changes to save'))
            return
        }
        setSaving(true)
        try {
            const res = await profileService.updateProfile(body)
            await refresh().catch(() => {})
            setForm(formFromAccount(res.data))
            toast(res.message || t('تم حفظ الإعدادات', 'Settings saved successfully'))
        } catch (err) {
            toast(firstError(err, t('تعذّر حفظ الإعدادات.', 'Could not save your settings.')), 'error')
        } finally {
            setSaving(false)
        }
    }

    // POST /org/profile/logo (multipart "image") and DELETE /org/profile/logo
    async function handleLogo(file) {
        if (!file) return
        setLogoBusy(true)
        try {
            const res = await profileService.uploadLogo(file)
            await refresh().catch(() => {})
            toast(res.message || t('تم حفظ الشعار', 'Logo saved'))
        } catch (err) {
            toast(firstError(err, t('تعذّر رفع الشعار.', 'Could not upload the logo.')), 'error')
        } finally {
            setLogoBusy(false)
            if (logoInputRef.current) logoInputRef.current.value = ''
        }
    }

    async function handleRemoveLogo() {
        setLogoBusy(true)
        try {
            const res = await profileService.deleteLogo()
            await refresh().catch(() => {})
            toast(res.message || t('تم حذف الشعار', 'Logo removed'))
        } catch (err) {
            toast(firstError(err, t('تعذّر حذف الشعار.', 'Could not remove the logo.')), 'error')
        } finally {
            setLogoBusy(false)
        }
    }

    // ----- Change password (dialog)
    function openPw() {
        setPw(EMPTY_PW)
        setPwErrors({})
        setPwOpen(true)
    }
    const closePw = () => { if (!pwBusy) setPwOpen(false) }

    function handlePwField(e) {
        const { name, value } = e.target
        setPw(prev => ({ ...prev, [name]: value }))
        if (pwErrors[name]) setPwErrors(prev => ({ ...prev, [name]: '' }))
    }

    // PATCH /org/password — the server checks the current password and signs
    // out every other device; this session's token stays valid.
    async function handleChangePassword(e) {
        e.preventDefault()
        const next = {}
        if (!pw.current_password) next.current_password = t('أدخل كلمة المرور الحالية', 'Enter your current password.')
        if (pw.password.length < 8) next.password = t('استخدم 8 أحرف على الأقل', 'Use at least 8 characters.')
        if (pw.password_confirmation !== pw.password) next.password_confirmation = t('كلمتا المرور غير متطابقتين', 'The passwords do not match.')
        setPwErrors(next)
        if (Object.keys(next).length) return
        setPwBusy(true)
        try {
            const res = await profileService.changePassword(pw)
            setPw(EMPTY_PW)
            setPwOpen(false)
            toast(res.message || t('تم تغيير كلمة المرور', 'Password changed successfully'))
        } catch (err) {
            if (err?.errors) {
                setPwErrors(Object.fromEntries(Object.entries(err.errors).map(([k, v]) => [k, v?.[0]])))
            } else {
                toast(firstError(err, t('تعذّر تغيير كلمة المرور.', 'Could not change the password.')), 'error')
            }
        } finally {
            setPwBusy(false)
        }
    }

    // ----- Change email (dialog)
    function openEmail() {
        setEmailForm(EMPTY_EMAIL)
        setEmailErrors({})
        setEmailOpen(true)
    }
    const closeEmail = () => { if (!emailBusy) setEmailOpen(false) }

    function handleEmailField(e) {
        const { name, value } = e.target
        setEmailForm(prev => ({ ...prev, [name]: value }))
        if (emailErrors[name]) setEmailErrors(prev => ({ ...prev, [name]: '' }))
    }

    async function handleChangeEmail(e) {
        e.preventDefault()
        const email = emailForm.email.trim().toLowerCase()
        const next = {}
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = t('أدخل بريداً إلكترونياً صحيحاً', 'Enter a valid email address')
        else if (email === (account?.email || '').toLowerCase()) next.email = t('هذا هو بريدك الحالي', 'This is already your email')
        if (!emailForm.current_password) next.current_password = t('أدخل كلمة المرور الحالية', 'Enter your current password')
        setEmailErrors(next)
        if (Object.keys(next).length) return
        setEmailBusy(true)
        try {
            await profileService.updateProfile({ email, current_password: emailForm.current_password })
            await refresh().catch(() => {})
            setEmailOpen(false)
            setEmailForm(EMPTY_EMAIL)
            toast(t(
                `أرسلنا رابط تأكيد إلى ${email}. افتحه لإكمال تغيير البريد.`,
                `We sent a confirmation link to ${email}. Open it to finish changing your email.`,
            ))
        } catch (err) {
            if (err?.errors) {
                setEmailErrors(Object.fromEntries(Object.entries(err.errors).map(([k, v]) => [k, v?.[0]])))
            } else {
                toast(firstError(err, t('تعذّر تغيير البريد الإلكتروني.', 'Could not change the email.')), 'error')
            }
        } finally {
            setEmailBusy(false)
        }
    }

    // License document: replaceable only while the organization is pending review.
    async function handleLicense(file) {
        if (!file) return
        try {
            const res = await profileService.uploadLicense(file)
            await refresh().catch(() => {})
            toast(res.message || t('تم حفظ الترخيص', 'License saved'))
        } catch (err) {
            toast(firstError(err, t('تعذّر رفع الترخيص.', 'Could not upload the license.')), 'error')
        } finally {
            if (licenseInputRef.current) licenseInputRef.current.value = ''
        }
    }

    async function handleDownloadLicense() {
        try {
            const blob = await profileService.downloadLicense()
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = `license-${account?.slug || 'organization'}.pdf`
            a.click()
            setTimeout(() => URL.revokeObjectURL(url), 1000)
        } catch (err) {
            toast(firstError(err, t('تعذّر تحميل الترخيص.', 'Could not download the license.')), 'error')
        }
    }

    const status = account?.status
    const verifiedOn = account?.verified_at
        ? new Date(account.verified_at).toLocaleDateString(ar ? 'ar-u-nu-latn' : 'en-US', { timeZone: APP_TIME_ZONE, month: 'long', day: 'numeric', year: 'numeric' })
        : null
    const statusBox = status === 'approved'
        ? { cls: 'bg-success/10 text-success', icon: 'verified', title: t('جهة منظمة موثّقة', 'Verified organizer'), text: verifiedOn ? t(`راجعها فريق Eventify بتاريخ ${verifiedOn}.`, `Reviewed by Eventify Admin on ${verifiedOn}.`) : t('راجعها فريق Eventify.', 'Reviewed by Eventify Admin.') }
        : status === 'pending'
            ? { cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-400', icon: 'hourglass_top', title: t('بانتظار التحقق', 'Pending verification'), text: t('يراجع فريق Eventify بيانات منظمتك.', 'An Eventify admin is reviewing your organization.') }
            : status === 'suspended'
                ? { cls: 'bg-error/10 text-error', icon: 'error', title: t('الحساب موقوف', 'Account suspended'), text: t('تواصل مع فريق Eventify لمعرفة التفاصيل.', 'Contact the Eventify team for details.') }
                : status === 'rejected'
                    ? { cls: 'bg-error/10 text-error', icon: 'error', title: t('تم رفض التحقق', 'Verification rejected'), text: t('تواصل مع فريق Eventify لمعرفة التفاصيل.', 'Contact the Eventify team for details.') }
                    // status missing/unrecognized (e.g. account not loaded yet) — neutral, not a false "rejected" claim
                    : { cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-400', icon: 'hourglass_top', title: t('جارٍ التحقق من الحالة', 'Checking verification status'), text: t('يرجى الانتظار قليلاً.', 'Please wait a moment.') }
    const licenseBadge = !account?.has_license_document
        ? { cls: 'badge badge--pending', label: t('غير مرفوع', 'Missing') }
        : status === 'approved'
            ? { cls: 'badge badge--approved', label: t('معتمد', 'Approved') }
            : status === 'pending'
                ? { cls: 'badge badge--pending', label: t('قيد المراجعة', 'In review') }
                : status === 'rejected' || status === 'suspended'
                    ? { cls: 'badge badge--rejected', label: t('مرفوض', 'Rejected') }
                    : { cls: 'badge badge--pending', label: t('قيد المراجعة', 'In review') }

    const securityRows = [
        {
            icon: 'alternate_email',
            label: t('البريد الإلكتروني', 'Email'),
            value: account?.email || '',
            ltr: true,
            pending: account?.pending_email || null,
            action: t('تغيير البريد', 'Change email'),
            onClick: openEmail,
        },
        {
            icon: 'lock',
            label: t('كلمة المرور', 'Password'),
            value: '••••••••',
            hint: t('سيتم تسجيل الخروج من الأجهزة الأخرى عند التغيير.', 'Other devices are signed out when you change it.'),
            action: t('تغيير كلمة المرور', 'Change password'),
            onClick: openPw,
        },
    ]

    return (
        <>
            <AppPageHead title={t('إعدادات المنظمة | EVENTIFY', 'Organization Settings | EVENTIFY')} />
            <OrgMobileHeader />
            <div className="flex min-h-screen" dir={ar ? 'rtl' : 'ltr'}>
                <OrgSidebar />
                <main className="w-full flex-1 px-4 pt-6 pb-8 md:px-10">
                    <div className="org-topbar">
                        <h1 className="org-topbar__title">{t('إعدادات المنظمة', 'Organization Settings')}</h1>
                        <div className="org-topbar__right">
                            <OrgNotifMenu />
                            <LangToggleBtn />
                            <button className="theme-toggle icon-btn" type="button" title={t('تبديل المظهر', 'Switch theme')} aria-label={t('تبديل المظهر', 'Switch theme')}>
                                <span className="material-symbols-outlined icon-dark">dark_mode</span><span className="material-symbols-outlined icon-light">light_mode</span>
                            </button>
                            <OrgProfileMenu />
                        </div>
                    </div>

                    <div className="org-page-header">
                        <div className="flex items-center gap-2 text-sm mb-2">
                            <Link className="text-on-surface-variant hover:text-primary transition-colors" to="/org/dashboard">{t('لوحة التحكم', 'Dashboard')}</Link>
                            <span className="text-outline">/</span>
                            <span className="font-semibold text-on-surface">{t('الإعدادات', 'Settings')}</span>
                        </div>
                        <p className="profile-page-desc">{t('إدارة بيانات المنظمة الرسمية، وبيانات تسجيل الدخول، ووثائق التحقق.', 'Manage your official profile, sign-in details and verification documents.')}</p>
                    </div>

                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                        {/* Main column */}
                        <div className="space-y-6 lg:col-span-2">
                            {/* Official information */}
                            <section className={`${CARD} p-6 md:p-8`} style={{ '--stagger-idx': 0 }}>
                                <div className="mb-6 flex items-start gap-3">
                                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><span className="material-symbols-outlined" style={{ fontSize: 22 }} aria-hidden="true">apartment</span></span>
                                    <div>
                                        <h3 className="text-title-lg font-semibold">{t('المعلومات الرسمية', 'Official Information')}</h3>
                                        <p className="text-label-md text-on-surface-variant">{t('تظهر هذه البيانات في صفحة منظمتك وفعالياتها.', 'Shown on your organization page and events.')}</p>
                                    </div>
                                </div>
                                <form className="grid grid-cols-1 gap-5 md:grid-cols-2" onSubmit={handleSave}>
                                    <div className="form-group">
                                        <label className="form-label" htmlFor="org-name">{t('اسم المنظمة', 'Organization name')}</label>
                                        <input className="form-input" id="org-name" type="text" dir="auto" required value={form.name} onChange={handleField} />
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label" htmlFor="org-type">{t('نوع المنظمة', 'Organization type')}</label>
                                        <select className="form-input" id="org-type" style={{ minHeight: 48.4 }} value={form.type} onChange={handleField}>
                                            {!form.type && <option value="">{t('اختر النوع', 'Select a type')}</option>}
                                            {ORG_TYPES.map(o => <option key={o.value} value={o.value}>{ar ? o.ar : o.value}</option>)}
                                        </select>
                                    </div>
                                    <div className="form-group md:col-span-2">
                                        <label className="form-label" htmlFor="org-website">{t('الموقع الإلكتروني', 'Website')}</label>
                                        <input className="form-input" id="org-website" type="url" dir="ltr" placeholder="https://" value={form.website} onChange={handleField} />
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label" htmlFor="org-city">{t('المدينة', 'City')}</label>
                                        <input className="form-input" id="org-city" type="text" dir="auto" value={form.city} onChange={handleField} />
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label" htmlFor="org-country">{t('الدولة', 'Country')}</label>
                                        <input className="form-input" id="org-country" type="text" dir="auto" value={form.country} onChange={handleField} />
                                    </div>
                                    <div className="form-group md:col-span-2">
                                        <label className="form-label" htmlFor="org-desc">{t('الوصف العام', 'Public description')} <span className="text-error" aria-hidden="true">*</span></label>
                                        <textarea className="form-textarea" id="org-desc" dir="auto" rows={4} value={form.desc} onChange={handleField} />
                                    </div>
                                    <div className="md:col-span-2 flex justify-end">
                                        <button type="submit" className="btn-primary" disabled={saving || !account}>{saving ? t('جارٍ الحفظ...', 'Saving...') : t('حفظ التغييرات', 'Save changes')}</button>
                                    </div>
                                </form>
                            </section>
                        </div>

                        {/* Side column */}
                        <aside className="flex flex-col gap-6">
                            {/* Logo */}
                            <section className={`${CARD} p-6`} style={{ '--stagger-idx': 1 }}>
                                <h3 className="mb-4 text-title-lg font-semibold">{t('الشعار', 'Logo')}</h3>
                                <div className="flex items-center gap-4">
                                    <span className="dash-profile__avatar shrink-0" translate="no" style={{ width: 64, height: 64, fontSize: 20, overflow: 'hidden' }}>
                                        {account?.logo
                                            ? <img src={account.logo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                            : orgInitials(account?.name)}
                                    </span>
                                    <div className="flex flex-wrap gap-2">
                                        <button type="button" className="btn-secondary" disabled={logoBusy} onClick={() => logoInputRef.current?.click()}>
                                            {logoBusy ? t('جارٍ الحفظ...', 'Saving...') : account?.logo ? t('تغيير الشعار', 'Change logo') : t('رفع شعار', 'Upload logo')}
                                        </button>
                                        {account?.logo && (
                                            <button type="button" className="btn-secondary" disabled={logoBusy} onClick={handleRemoveLogo}>{t('حذف', 'Remove')}</button>
                                        )}
                                    </div>
                                    <input ref={logoInputRef} id="org-logo-input" className="sr-only" type="file" accept="image/png,image/jpeg,image/webp" onChange={e => handleLogo(e.target.files?.[0])} />
                                </div>
                                <p className="text-label-md text-on-surface-variant mt-3">{t('JPG أو PNG أو WEBP، بحد أقصى 2 ميغابايت.', 'JPG, PNG or WEBP, up to 2 MB.')}</p>
                            </section>

                            {/* Verification */}
                            <section className={`${CARD} p-6 lg:flex-1`} style={{ '--stagger-idx': 2 }}>
                                <h3 className="mb-4 text-title-lg font-semibold">{t('التحقق', 'Verification')}</h3>
                                <div className={`mb-4 flex items-start gap-3 rounded-xl p-4 ${statusBox.cls}`}>
                                    <span className="material-symbols-outlined">{statusBox.icon}</span>
                                    <div>
                                        <p className="font-semibold">{statusBox.title}</p>
                                        <p className="text-label-md">{statusBox.text}</p>
                                    </div>
                                </div>
                                <div className="space-y-3 text-label-md">
                                    <p className="flex items-center justify-between">
                                        <span>{t('الترخيص التجاري', 'Business license')}</span>
                                        <span className={licenseBadge.cls}>{licenseBadge.label}</span>
                                    </p>
                                    <div className="flex flex-wrap gap-2">
                                        {account?.has_license_document && (
                                            <button type="button" className="btn-secondary" onClick={handleDownloadLicense}>{t('تحميل الترخيص', 'Download license')}</button>
                                        )}
                                        {account?.can_change_license && (
                                            <>
                                                <button type="button" className="btn-secondary" onClick={() => licenseInputRef.current?.click()}>
                                                    {account?.has_license_document ? t('استبدال الترخيص (PDF)', 'Replace license (PDF)') : t('رفع الترخيص (PDF)', 'Upload license (PDF)')}
                                                </button>
                                                <input ref={licenseInputRef} className="sr-only" type="file" accept="application/pdf" onChange={e => handleLicense(e.target.files?.[0])} />
                                            </>
                                        )}
                                    </div>
                                </div>
                            </section>
                        </aside>
                    </div>
                    {/* Security & sign-in */}
                    <section className={`${CARD} mt-6 p-6 md:p-8`} style={{ '--stagger-idx': 1 }}>
                        <div className="mb-5 flex items-start gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><span className="material-symbols-outlined" style={{ fontSize: 22 }} aria-hidden="true">shield_lock</span></span>
                            <div>
                                <h3 className="text-title-lg font-semibold">{t('الأمان وتسجيل الدخول', 'Security & Sign-in')}</h3>
                                <p className="text-label-md text-on-surface-variant">{t('البريد وكلمة المرور اللذان تدخل بهما إلى حساب المنظمة.', 'The email and password you use to sign in to your organization.')}</p>
                            </div>
                        </div>
                        <ul className="divide-y divide-outline-variant/40 rounded-xl border border-outline-variant/60">
                            {securityRows.map(row => (
                                <li key={row.label} className="flex flex-wrap items-center gap-3 p-4 sm:flex-nowrap">
                                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-container text-on-surface-variant"><span className="material-symbols-outlined" style={{ fontSize: 22 }} aria-hidden="true">{row.icon}</span></span>
                                    <div className="min-w-0 flex-1">
                                        <p className="font-label-md text-label-md text-on-surface-variant">{row.label}</p>
                                        <p className="truncate font-semibold text-on-surface"><bdi dir={row.ltr ? 'ltr' : undefined}>{row.value}</bdi></p>
                                        {row.pending && (
                                            <p className="mt-1 inline-flex max-w-full items-center gap-1 rounded-full bg-amber-500/10 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                                                <span className="material-symbols-outlined text-[14px]">schedule</span>
                                                <span className="truncate">{t('بانتظار تأكيد: ', 'Waiting for confirmation: ')}<bdi>{row.pending}</bdi></span>
                                            </p>
                                        )}
                                        {row.hint && <p className="mt-0.5 text-xs text-on-surface-variant">{row.hint}</p>}
                                    </div>
                                    <button type="button" className={`${PRESS} btn-secondary w-full shrink-0 justify-center sm:w-auto`} onClick={row.onClick} disabled={!account}>
                                        {row.action}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </section>
                </main>
            </div>

            {/* Change Password Modal */}
            {pwOpen && (
                <div className="fixed inset-0 z-[9998] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 fade-in" onMouseDown={e => { if (e.target === e.currentTarget) closePw() }}>
                    <form
                        className="fade-in-up bg-white dark:bg-slate-800 rounded-2xl max-w-md w-full flex flex-col overflow-hidden shadow-2xl border border-gray-100 dark:border-white/10"
                        dir={ar ? 'rtl' : 'ltr'}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="org-change-password-title"
                        onSubmit={handleChangePassword}
                        noValidate
                    >
                        <header className="flex items-start justify-between gap-4 px-6 py-4 border-b border-outline-variant/40">
                            <div>
                                <h3 id="org-change-password-title" className="text-lg font-bold text-gray-900 dark:text-white">{t('تغيير كلمة المرور', 'Change Password')}</h3>
                                <p className="text-sm text-on-surface-variant">{t('سيتم تسجيل خروجك من الأجهزة الأخرى.', 'You will be signed out on your other devices.')}</p>
                            </div>
                            <button type="button" className={`${PRESS} w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container`} aria-label={t('إغلاق', 'Close')} onClick={closePw}>
                                <span className="material-symbols-outlined text-[20px]">close</span>
                            </button>
                        </header>
                        <div className="px-6 py-5 space-y-4">
                            {[
                                { name: 'current_password', label: t('كلمة المرور الحالية', 'Current password'), auto: 'current-password' },
                                { name: 'password', label: t('كلمة المرور الجديدة', 'New password'), auto: 'new-password' },
                                { name: 'password_confirmation', label: t('تأكيد كلمة المرور الجديدة', 'Confirm new password'), auto: 'new-password' },
                            ].map(({ name, label, auto }, i) => (
                                <label key={name} className={LABEL}>
                                    {label}
                                    <input
                                        className={INPUT}
                                        name={name}
                                        type="password"
                                        autoComplete={auto}
                                        autoFocus={i === 0}
                                        value={pw[name]}
                                        onChange={handlePwField}
                                        aria-invalid={pwErrors[name] ? true : undefined}
                                    />
                                    {pwErrors[name] && <span className="text-sm text-error font-normal" role="alert">{pwErrors[name]}</span>}
                                </label>
                            ))}
                            <p className="text-sm text-on-surface-variant">{t('8 أحرف على الأقل، وفيها حرف كبير وحرف صغير ورقم.', 'At least 8 characters, with upper and lower case letters and a number.')}</p>
                        </div>
                        <footer className="flex justify-end gap-3 px-6 py-4 border-t border-outline-variant/40">
                            <button type="button" className={`${PRESS} px-5 py-2.5 rounded-full border border-outline-variant font-label-md text-on-surface hover:bg-surface-container`} onClick={closePw}>
                                {t('إلغاء', 'Cancel')}
                            </button>
                            <button type="submit" className={`${PRESS} px-6 py-2.5 rounded-full font-semibold hover:shadow-lg disabled:opacity-60`} style={{ backgroundColor: '#FF4D2E', color: '#ffffff' }} disabled={pwBusy}>
                                {pwBusy ? t('جارٍ الحفظ...', 'Saving...') : t('تغيير', 'Update')}
                            </button>
                        </footer>
                    </form>
                </div>
            )}

            {/* Change Email Modal */}
            {emailOpen && (
                <div className="fixed inset-0 z-[9998] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 fade-in" onMouseDown={e => { if (e.target === e.currentTarget) closeEmail() }}>
                    <form
                        className="fade-in-up bg-white dark:bg-slate-800 rounded-2xl max-w-md w-full flex flex-col overflow-hidden shadow-2xl border border-gray-100 dark:border-white/10"
                        dir={ar ? 'rtl' : 'ltr'}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="org-change-email-title"
                        onSubmit={handleChangeEmail}
                        noValidate
                    >
                        <header className="flex items-start justify-between gap-4 px-6 py-4 border-b border-outline-variant/40">
                            <div>
                                <h3 id="org-change-email-title" className="text-lg font-bold text-gray-900 dark:text-white">{t('تغيير البريد الإلكتروني', 'Change Email')}</h3>
                                <p className="text-sm text-on-surface-variant">{t('سنرسل رابط تأكيد إلى البريد الجديد، ويبقى بريدك الحالي فعّالاً حتى تأكيده.', 'We will send a confirmation link to the new email. Your current email keeps working until then.')}</p>
                            </div>
                            <button type="button" className={`${PRESS} w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container`} aria-label={t('إغلاق', 'Close')} onClick={closeEmail}>
                                <span className="material-symbols-outlined text-[20px]">close</span>
                            </button>
                        </header>
                        <div className="px-6 py-5 space-y-4">
                            <div className="text-sm">
                                <span className="text-on-surface-variant">{t('البريد الحالي: ', 'Current email: ')}</span>
                                <bdi className="font-semibold text-on-surface dark:text-white">{account?.email}</bdi>
                            </div>
                            {account?.pending_email && (
                                <p className="text-sm rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 px-3 py-2" role="status">
                                    {t('بانتظار تأكيد: ', 'Waiting for confirmation: ')}<bdi className="font-semibold">{account.pending_email}</bdi>
                                    {t(' — افتح الرابط المرسل إليه، أو أدخل بريداً آخر أدناه.', ' — open the link we sent there, or enter another email below.')}
                                </p>
                            )}
                            {[
                                { name: 'email', type: 'email', label: t('البريد الإلكتروني الجديد', 'New email'), auto: 'email' },
                                { name: 'current_password', type: 'password', label: t('كلمة المرور الحالية', 'Current password'), auto: 'current-password' },
                            ].map(({ name, type, label, auto }, i) => (
                                <label key={name} className={LABEL}>
                                    {label}
                                    <input
                                        className={INPUT}
                                        name={name}
                                        type={type}
                                        dir={type === 'email' ? 'ltr' : undefined}
                                        autoComplete={auto}
                                        autoFocus={i === 0}
                                        value={emailForm[name]}
                                        onChange={handleEmailField}
                                        aria-invalid={emailErrors[name] ? true : undefined}
                                    />
                                    {emailErrors[name] && <span className="text-sm text-error font-normal" role="alert">{emailErrors[name]}</span>}
                                </label>
                            ))}
                        </div>
                        <footer className="flex justify-end gap-3 px-6 py-4 border-t border-outline-variant/40">
                            <button type="button" className={`${PRESS} px-5 py-2.5 rounded-full border border-outline-variant font-label-md text-on-surface hover:bg-surface-container`} onClick={closeEmail}>
                                {t('إلغاء', 'Cancel')}
                            </button>
                            <button type="submit" className={`${PRESS} px-6 py-2.5 rounded-full font-semibold hover:shadow-lg disabled:opacity-60`} style={{ backgroundColor: '#FF4D2E', color: '#ffffff' }} disabled={emailBusy}>
                                {emailBusy ? t('جارٍ الإرسال...', 'Sending...') : t('إرسال رابط التأكيد', 'Send confirmation link')}
                            </button>
                        </footer>
                    </form>
                </div>
            )}
        </>
    )
}
