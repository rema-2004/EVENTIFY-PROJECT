import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useMotion } from '../../hooks/useMotion'
import { orgAuthService } from '../../services/organization/orgAuthService.js'
import { getVerificationToken, clearVerificationToken } from '../../services/api'
import '../../styles/auth/auth-shell.css'
import '../../styles/auth/auth.css'
import { errorText } from '../../utils/errorText'

export default function OrganizationVerification() {
    const { t, i18n } = useTranslation()
    const isAr = Boolean(i18n.language?.startsWith('ar'))
    const navigate = useNavigate()
    useMotion([])

    const [confirmAccurate, setConfirmAccurate] = useState(false)
    const [confirmReview, setConfirmReview] = useState(false)
    const [confirmError, setConfirmError] = useState('')
    const [errors, setErrors] = useState({})
    const [submitting, setSubmitting] = useState(false)
    const [formError, setFormError] = useState('')
    // The sign-up token from step 1 (Signup). Without it the request can't be sent.
    const [token] = useState(() => getVerificationToken())

    // Core details the admin needs to review the organization (website, email, country, city and job
    // title stay optional). The description is required (the API requires it too, max 2000).
    const REQUIRED_FIELDS = ['orgType', 'repName', 'phone', 'document', 'description']

    const clearError = (name) => setErrors((prev) => (prev[name] ? { ...prev, [name]: '' } : prev))
    const fieldError = (name) =>
        errors[name] && <p id={`${name}-error`} className="text-sm text-error mt-2 fade-in" role="alert">{errorText(t, errors[name])}</p>
    const fieldProps = (name) => ({
        name,
        'aria-required': true,
        'aria-invalid': errors[name] ? true : undefined,
        'aria-describedby': errors[name] ? `${name}-error` : undefined,
        onChange: () => clearError(name),
    })
    // Optional fields: same wiring, so a server error can still be shown under them.
    const optionalProps = (name) => {
        const props = fieldProps(name)
        delete props['aria-required']
        return props
    }

    async function handleSubmit(e) {
        e.preventDefault()
        if (submitting) return
        setFormError('')
        const form = e.currentTarget
        const nextErrors = {}
        REQUIRED_FIELDS.forEach((name) => {
            const field = form.elements[name]
            const empty = field.type === 'file' ? !field.files.length : !field.value.trim()
            if (empty) nextErrors[name] = 'auth.common.required'
        })
        // Same rule as the backend: one PDF, up to 10MB.
        const file = form.elements.document.files[0]
        if (file && !nextErrors.document) {
            const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
            if (!isPdf) nextErrors.document = 'auth.orgVerification.pdfOnly'
            else if (file.size > 10 * 1024 * 1024) nextErrors.document = 'auth.orgVerification.fileTooLarge'
        }
        setErrors(nextErrors)
        const firstInvalid = REQUIRED_FIELDS.find((name) => nextErrors[name])
        if (firstInvalid) {
            form.elements[firstInvalid].focus()
            return
        }
        if (!confirmAccurate || !confirmReview) {
            setConfirmError('auth.orgVerification.confirmRequired')
            return
        }
        if (!token) {
            setFormError(t('auth.orgVerification.sessionMissing'))
            return
        }

        // POST /org/verification (multipart). Form field -> API field.
        const value = (name) => form.elements[name].value.trim()
        const body = new FormData()
        const add = (key, v) => { if (v) body.append(key, v) }
        add('type', value('orgType'))
        add('website', value('website'))
        add('country', value('country'))
        add('city', value('city'))
        add('representative_name', value('repName'))
        add('representative_title', value('jobTitle'))
        add('representative_phone', value('phone'))
        add('description', value('description'))
        body.append('document', form.elements.document.files[0])
        body.append('confirm_accuracy', '1')
        body.append('confirm_authority', '1')

        setSubmitting(true)
        try {
            await orgAuthService.submitVerification(body, token)
            // The server deletes the sign-up token; the organization waits for the admin.
            clearVerificationToken()
            navigate('/auth/organization-pending', { replace: true })
        } catch (error) {
            if (error?.status === 409) {
                // Already sent earlier: nothing more to do here.
                clearVerificationToken()
                navigate('/auth/organization-pending', { replace: true })
            } else if (error?.status === 401 || error?.status === 403) {
                clearVerificationToken()
                setFormError(t('auth.orgVerification.sessionMissing'))
            } else if (error?.status === 422 && error.errors) {
                const first = (key) => error.errors[key]?.[0] || ''
                const next = {
                    orgType: first('type'),
                    website: first('website'),
                    country: first('country'),
                    city: first('city'),
                    repName: first('representative_name'),
                    jobTitle: first('representative_title'),
                    phone: first('representative_phone'),
                    document: first('document'),
                    description: first('description'),
                }
                setErrors(next)
                const confirm = first('confirm_accuracy') || first('confirm_authority')
                if (confirm) setConfirmError(confirm)
                const firstInvalid = Object.keys(next).find((name) => next[name])
                if (firstInvalid) form.elements[firstInvalid]?.focus()
                else if (!confirm) setFormError(error.message)
            } else {
                setFormError(error?.message || t('auth.orgVerification.submitFailed'))
            }
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <div className="page-shell text-on-surface min-h-screen">
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
                <div className="absolute bottom-0 right-0 h-96 w-96 rounded-full bg-secondary/10 blur-3xl"></div>
            </div>

            <div className="relative min-h-screen py-12 px-6 overflow-hidden">
                <div className="relative z-10 max-w-4xl mx-auto">
                    <div className="text-center mb-10">
                        <Link to="/" className="inline-block">
                            <h1 className="font-title-lg text-title-lg font-black text-on-surface hover:opacity-80 transition-opacity">EVENTIFY</h1>
                        </Link>
                        <h2 className="font-headline-lg text-headline-lg mt-5">{t('auth.orgVerification.title')}</h2>
                        <p className="font-body-lg text-body-lg text-on-surface-variant mt-2">{t('auth.orgVerification.subtitle')}</p>
                    </div>

                    <div className="auth-card border border-white/40 rounded-[24px] p-6 sm:p-10">
                        <div className="mb-10">
                            <div className="flex justify-between font-label-md text-label-md mb-3">
                                <span className="text-success flex items-center gap-1">
                                    <span className="material-symbols-outlined text-[18px]">check_circle</span> {t('auth.orgVerification.stepAccountCreated')}
                                </span>
                                <span className="text-primary">{t('auth.orgVerification.stepOf')}</span>
                            </div>
                            <div className="h-2 rounded-full bg-surface-variant">
                                <div className="h-2 rounded-full w-full bg-primary"></div>
                            </div>
                        </div>

                        <form onSubmit={handleSubmit}>
                            <h3 className="font-headline-md text-headline-md mb-6">🏢 {t('auth.orgVerification.orgInfoTitle')}</h3>
                            <div className="grid md:grid-cols-2 gap-6">
                                <div>
                                    <label className="font-label-md text-label-md text-on-surface block mb-2">{t('auth.orgVerification.orgType')} *</label>
                                    <select aria-label={t('auth.orgVerification.orgType')} {...fieldProps('orgType')} defaultValue="" className="ev-input w-full h-12 px-4 bg-surface-container-lowest border border-outline-variant rounded-md transition-all text-on-surface">
                                        <option value="">{t('auth.orgVerification.selectType')}</option>
                                        <option value="University">{t('auth.orgVerification.typeUniversity')}</option>
                                        <option value="Company">{t('auth.orgVerification.typeCompany')}</option>
                                        <option value="NGO">{t('auth.orgVerification.typeNgo')}</option>
                                        <option value="Government">{t('auth.orgVerification.typeGovernment')}</option>
                                        <option value="Startup">{t('auth.orgVerification.typeStartup')}</option>
                                        <option value="Other">{t('auth.orgVerification.typeOther')}</option>
                                    </select>
                                    {fieldError('orgType')}
                                </div>
                                <div>
                                    <label className="font-label-md text-label-md text-on-surface block mb-2">{t('auth.orgVerification.website')}</label>
                                    <input type="url" placeholder="https://organization.com" maxLength={255} {...optionalProps('website')} className="ev-input w-full h-12 px-4 bg-surface-container-lowest border border-outline-variant rounded-md transition-all text-on-surface" />
                                    {fieldError('website')}
                                </div>
                                <div>
                                    <label className="font-label-md text-label-md text-on-surface block mb-2">{t('auth.orgVerification.country')}</label>
                                    <input type="text" placeholder={isAr ? 'الأردن' : 'Jordan'} maxLength={100} {...optionalProps('country')} className="ev-input w-full h-12 px-4 bg-surface-container-lowest border border-outline-variant rounded-md transition-all text-on-surface" />
                                    {fieldError('country')}
                                </div>
                                <div>
                                    <label className="font-label-md text-label-md text-on-surface block mb-2">{t('auth.orgVerification.city')}</label>
                                    <input type="text" placeholder={isAr ? 'عمّان' : 'Amman'} maxLength={100} {...optionalProps('city')} className="ev-input w-full h-12 px-4 bg-surface-container-lowest border border-outline-variant rounded-md transition-all text-on-surface" />
                                    {fieldError('city')}
                                </div>
                            </div>

                            <h3 className="font-headline-md text-headline-md mt-12 mb-6">👤 {t('auth.orgVerification.repTitle')}</h3>
                            <div className="grid md:grid-cols-2 gap-6">
                                <div>
                                    <label className="font-label-md text-label-md text-on-surface block mb-2">{t('auth.orgVerification.repName')} *</label>
                                    <input type="text" placeholder={isAr ? 'محمد أحمد' : 'John Smith'} maxLength={150} {...fieldProps('repName')} className="ev-input w-full h-12 px-4 bg-surface-container-lowest border border-outline-variant rounded-md transition-all text-on-surface" />
                                    {fieldError('repName')}
                                </div>
                                <div>
                                    <label className="font-label-md text-label-md text-on-surface block mb-2">{t('auth.orgVerification.jobTitle')}</label>
                                    <input type="text" placeholder={isAr ? 'المدير التنفيذي' : 'CEO'} maxLength={150} {...optionalProps('jobTitle')} className="ev-input w-full h-12 px-4 bg-surface-container-lowest border border-outline-variant rounded-md transition-all text-on-surface" />
                                    {fieldError('jobTitle')}
                                </div>
                                <div className="md:col-span-2">
                                    <label className="font-label-md text-label-md text-on-surface block mb-2">{t('auth.orgVerification.phone')} *</label>
                                    <input type="tel" placeholder="+962 7XXXXXXXX" maxLength={30} {...fieldProps('phone')} className="ev-input w-full h-12 px-4 bg-surface-container-lowest border border-outline-variant rounded-md transition-all text-on-surface" />
                                    {fieldError('phone')}
                                </div>
                            </div>

                            <h3 className="font-headline-md text-headline-md mt-12 mb-6">📄 {t('auth.orgVerification.docsTitle')}</h3>
                            <div className="upload-box border-2 border-dashed border-outline-variant rounded-2xl p-10 text-center cursor-pointer bg-surface-container-lowest">
                                <svg xmlns="http://www.w3.org/2000/svg" className="w-16 h-16 mx-auto text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1M16 8l-4-4m0 0L8 8m4-4v12" />
                                </svg>
                                <h4 className="font-title-md text-title-md mt-5">{t('auth.orgVerification.uploadTitle')}</h4>
                                <p className="font-body-md text-body-md text-on-surface-variant mt-2">{t('auth.orgVerification.uploadDesc')}</p>
                                <p className="font-body-sm text-body-sm text-on-surface-variant mt-2 opacity-75">PDF (Max 10MB)</p>
                                <input
                                    type="file"
                                    {...fieldProps('document')}
                                    aria-label="Upload verification document"
                                    className="mt-6 w-full max-w-full font-body-sm text-body-sm bg-transparent border-0 border-none outline-none shadow-none focus:outline-none focus:ring-0 focus:border-0 focus:shadow-none file:me-4 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-primary/10 file:text-primary hover:file:bg-primary/20 file:cursor-pointer transition-all cursor-pointer"
                                    accept=".pdf,application/pdf"
                                />
                            </div>
                            {fieldError('document')}

                            <h3 className="font-headline-md text-headline-md mt-12 mb-6">📝 {t('auth.orgVerification.descTitle')} *</h3>
                            <textarea rows="6" maxLength={2000} {...fieldProps('description')} className="ev-input w-full rounded-xl bg-surface-container-lowest border border-outline-variant transition-all text-on-surface p-4" placeholder={t('auth.orgVerification.descPlaceholder')}></textarea>
                            {fieldError('description')}

                            <div className="mt-10 space-y-5">
                                <label className="flex items-start gap-3">
                                    <input type="checkbox" className="mt-1 rounded border-outline-variant text-primary focus:ring-primary/20" checked={confirmAccurate} onChange={(e) => { setConfirmAccurate(e.target.checked); setConfirmError('') }} />
                                    <span className="font-body-sm text-body-sm text-on-surface leading-relaxed">{t('auth.orgVerification.confirmAccurate')}</span>
                                </label>
                                <label className="flex items-start gap-3">
                                    <input type="checkbox" className="mt-1 rounded border-outline-variant text-primary focus:ring-primary/20" checked={confirmReview} onChange={(e) => { setConfirmReview(e.target.checked); setConfirmError('') }} />
                                    <span className="font-body-sm text-body-sm text-on-surface leading-relaxed">{t('auth.orgVerification.confirmReview')}</span>
                                </label>
                                {confirmError && <p className="text-sm text-error mt-2 fade-in" role="alert">{errorText(t, confirmError)}</p>}
                            </div>

                            {(formError || !token) && (
                                <div className="mt-8 rounded-xl border border-error/30 bg-error/5 p-4 fade-in" role="alert">
                                    <p className="font-body-sm text-body-sm text-error">{formError || t('auth.orgVerification.sessionMissing')}</p>
                                    {(!token || !getVerificationToken()) && (
                                        <Link to="/auth/signup" className="inline-block mt-2 font-label-md text-label-md text-primary underline">
                                            {t('auth.orgVerification.registerAgain')}
                                        </Link>
                                    )}
                                </div>
                            )}

                            <div className="mt-12 flex flex-wrap justify-between items-center gap-3">
                                <Link to="/auth/signup" className="inline-flex items-center justify-center h-14 px-8 rounded-full border border-outline-variant font-label-lg text-label-lg text-on-surface hover:bg-surface-container transition-all">
                                    ← {t('auth.orgVerification.back')}
                                </Link>
                                <button type="submit" disabled={submitting} aria-busy={submitting} className="inline-flex items-center justify-center h-14 px-10 rounded-full bg-primary text-on-primary font-label-lg text-label-lg btn-primary transition-all shadow-accent disabled:opacity-60">
                                    {submitting ? t('auth.orgVerification.submitting') : `${t('auth.orgVerification.submit')} →`}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    )
}
