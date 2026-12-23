import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import AuthLayout from '../../layouts/AuthLayout'
import { useOnboarding } from '../../context/OnboardingContext'
import { useAuth } from '../../hooks/useAuth'
import { ApiError } from '../../services/http'
import { errorText } from '../../utils/errorText'
import { toast } from '../../utils/toast'
import { VISUAL_BADGE, VisualRow, VisualShell } from './AuthVisual'

const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
const isPhone = (v) => /^[+]?([0-9][\s-()]*){7,15}$/.test(v)
const ROLE_HOME = { admin: '/admin/dashboard', organization: '/org/dashboard', participant: '/app' }

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || ''

function getPasswordStrength(value) {
    if (value.length < 8) return 'weak'
    const score = [/[a-zA-Z]/.test(value), /\d/.test(value), /[^a-zA-Z\d]/.test(value)].filter(Boolean).length
    return score <= 1 ? 'medium' : 'strong'
}

function LoginVisual({ t }) {
    return (
        <VisualShell
            t={t}
            badge={(
                <span className={VISUAL_BADGE}>
                    <span className="material-symbols-outlined text-[16px]">shield</span>
                    {t('auth.login.visualBadge')}
                </span>
            )}
            title={t('auth.login.visualTitle')}
            desc={t('auth.login.visualDesc')}
        >
            <VisualRow icon="verified">{t('auth.login.visualPoint1')}</VisualRow>
            <VisualRow icon="schedule">{t('auth.login.visualPoint2')}</VisualRow>
        </VisualShell>
    )
}

function SignupVisual({ t }) {
    return (
        <VisualShell
            t={t}
            badge={(
                <span className={VISUAL_BADGE}>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping"></span>
                    {t('auth.signup.visualLive')}
                </span>
            )}
            title={t('auth.signup.visualTitle')}
            desc={t('auth.signup.visualDesc')}
        >
                        <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-4 shadow-2xl hover:bg-white/15 transition-all duration-300 transform hover:-translate-y-1">
                            <div className="flex items-center justify-between mb-3">
                                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-semibold">{t('auth.signup.mockHackathon')}</span>
                                <span className="text-white/60 text-xs flex items-center gap-1"><span className="material-symbols-outlined text-xs">schedule</span> {t('auth.signup.mockDaysLeft')}</span>
                            </div>
                            <h4 className="text-white font-semibold text-body-md mb-1">{t('auth.signup.mockEventTitle')}</h4>
                            <p className="text-white/70 text-body-sm mb-3">{t('auth.signup.mockEventDesc')}</p>
                            <div className="flex items-center justify-between">
                                <div className="flex -space-x-2">
                                    <img className="w-7 h-7 rounded-full border-2 border-primary bg-white/20" src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=64&h=64&q=80" alt="Avatar" />
                                    <img className="w-7 h-7 rounded-full border-2 border-primary bg-white/20" src="https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=64&h=64&q=80" alt="Avatar" />
                                    <span className="w-7 h-7 rounded-full border-2 border-primary bg-secondary/80 flex items-center justify-center text-[10px] font-bold text-white">+14</span>
                                </div>
                                <button className="bg-white text-primary text-xs font-bold px-3 py-1.5 rounded-lg hover:bg-opacity-90 transition-all flex items-center gap-1 shadow-sm">
                                    {t('auth.signup.mockJoinTeam')} <span className="material-symbols-outlined text-[14px] rtl:-scale-x-100">arrow_forward</span>
                                </button>
                            </div>
                        </div>

                        <div className="bg-gradient-to-r from-amber-500/20 to-orange-500/20 backdrop-blur-md border border-amber-500/25 rounded-2xl p-4 flex items-center gap-3">
                            <span className="material-symbols-outlined text-amber-400 text-3xl">psychology</span>
                            <div>
                                <h5 className="text-white text-body-sm font-semibold">{t('auth.signup.mockAiTitle')}</h5>
                                <p className="text-white/75 text-body-sm">{t('auth.signup.mockAiDesc')}</p>
                            </div>
                        </div>
        </VisualShell>
    )
}

const LOGIN_ROLES = [
    { id: 'participant', icon: 'person', field: { type: 'text', autoComplete: 'username', icon: 'contact_mail' } },
    { id: 'organization', icon: 'apartment', field: { type: 'email', autoComplete: 'username', icon: 'business' } },
]

const emptySignupErrors = { fullName: '', phone: '', email: '', password: '', confirmPassword: '' }

export default function AuthGate({ initialMode = 'login' }) {
    const { t, i18n } = useTranslation()
    const navigate = useNavigate()
    const { setIsProfileComplete } = useOnboarding()
    const { loginUser, loginWithGoogle, loginOrganization, registerUser, registerOrganization } = useAuth()
    const googleLoginBtnRef = useRef(null)
    const googleSignupBtnRef = useRef(null)

    const [mode, setMode] = useState(initialMode)
    const [swapCount, setSwapCount] = useState(0)

    function switchMode(next) {
        if (next === mode) return
        setMode(next)
        setSwapCount((n) => n + 1)
        try {
            window.history.replaceState(null, '', next === 'login' ? '/auth/login' : '/auth/signup')
        } catch {
            // SSR / restricted environments: the URL just won't reflect the mode, no functional loss.
        }
    }

    // ---- login state ----
    const [role, setRole] = useState('participant')
    const [identifier, setIdentifier] = useState('')
    const [password, setPassword] = useState('')
    const [identifierError, setIdentifierError] = useState('')
    const [passwordError, setPasswordError] = useState('')
    const [authError, setAuthError] = useState('')
    const [showPassword, setShowPassword] = useState(false)
    const [submitting, setSubmitting] = useState(false)

    const roleConfig = LOGIN_ROLES.find((r) => r.id === role)

    function validateIdentifier(value) {
        const v = value.trim()
        if (!v) return 'auth.common.required'
        if (role === 'participant') {
            if (!isEmail(v) && !isPhone(v)) return 'auth.common.invalidEmailOrPhone'
            return ''
        }
        if (!isEmail(v)) return 'auth.common.invalidEmail'
        return ''
    }

    function validatePassword(value) {
        return value.trim() ? '' : 'auth.common.required'
    }

    function handleRoleChange(nextRole) {
        setRole(nextRole)
        setIdentifier('')
        setIdentifierError('')
        setAuthError('')
    }

    async function handleLoginSubmit(e) {
        e.preventDefault()
        if (submitting) return
        const idErr = validateIdentifier(identifier)
        const pwErr = validatePassword(password)
        setIdentifierError(idErr)
        setPasswordError(pwErr)
        setAuthError('')
        if (idErr || pwErr) return

        const idValue = identifier.trim().toLowerCase()
        setSubmitting(true)
        try {
            const userRole = roleConfig.id === 'organization'
                ? await loginOrganization({ email: idValue, password })
                : await loginUser({
                    login: idValue,
                    password,
                    onDeletionCancelled: () => toast(
                        i18n.language?.startsWith('ar')
                            ? 'أهلاً بعودتك! تم إلغاء حذف حسابك وأصبح نشطاً من جديد.'
                            : 'Welcome back! Your account deletion was cancelled and your account is active again.',
                        'success',
                        10000,
                    ),
                })

            if (userRole === 'organization') {
                localStorage.setItem('eventify_org_name', idValue.split('@')[0])
            }

            if (userRole === 'participant') {
                localStorage.setItem('eventify_current_participant', idValue)
                try {
                    const completedUsers = JSON.parse(localStorage.getItem('eventify_completed_participants') || '[]')
                    setIsProfileComplete(completedUsers.includes(idValue))
                } catch {
                    setIsProfileComplete(false)
                }
            }

            navigate(ROLE_HOME[userRole] ?? '/app', { replace: true })
        } catch (error) {
            setPassword('')
            if (error instanceof ApiError && (error.status === 401 || error.status === 422)) {
                setAuthError(t('auth.login.invalidCredentials'))
            } else if (error instanceof ApiError && error.status === 429) {
                setAuthError(error.message || t('auth.login.tooManyAttempts'))
            } else if (error instanceof ApiError) {
                setAuthError(error.message)
            } else {
                setAuthError(t('auth.login.serverUnreachable'))
            }
        } finally {
            setSubmitting(false)
        }
    }

    async function handleGoogleCredential(response) {
        if (!response?.credential || submitting) return
        setAuthError('')
        setSubmitting(true)
        try {
            const { role: userRole, user } = await loginWithGoogle(response.credential, {
                onDeletionCancelled: () => toast(
                    i18n.language?.startsWith('ar')
                        ? 'أهلاً بعودتك! تم إلغاء حذف حسابك وأصبح نشطاً من جديد.'
                        : 'Welcome back! Your account deletion was cancelled and your account is active again.',
                    'success',
                    10000,
                ),
            })

            if (userRole === 'participant' && user?.email) {
                const emailKey = user.email.trim().toLowerCase()
                localStorage.setItem('eventify_current_participant', emailKey)
                setIsProfileComplete(Boolean(user.profile_complete))
            }

            navigate(ROLE_HOME[userRole] ?? '/app', { replace: true })
        } catch (error) {
            const msg = error instanceof ApiError
                ? error.message
                : t('auth.login.serverUnreachable')
            setAuthError(msg)
            toast(msg, 'error')
        } finally {
            setSubmitting(false)
        }
    }

    // ---- signup state ----
    const [accountType, setAccountType] = useState('personal')

    useEffect(() => {
        if (!GOOGLE_CLIENT_ID) return
        const target = mode === 'login' && role === 'participant'
            ? googleLoginBtnRef.current
            : mode === 'signup' && accountType === 'personal'
                ? googleSignupBtnRef.current
                : null
        if (!target) return

        const renderGoogleButton = () => {
            if (!window.google?.accounts?.id || !target) return false
            window.google.accounts.id.initialize({
                client_id: GOOGLE_CLIENT_ID,
                callback: handleGoogleCredential,
            })
            target.innerHTML = ''
            window.google.accounts.id.renderButton(target, {
                theme: 'outline',
                size: 'large',
                shape: 'pill',
                text: 'continue_with',
                locale: i18n.language?.startsWith('ar') ? 'ar' : 'en',
                width: Math.min(target.offsetWidth || 380, 400),
            })
            return true
        }

        if (renderGoogleButton()) return
        const timer = setInterval(() => {
            if (renderGoogleButton()) clearInterval(timer)
        }, 300)
        return () => clearInterval(timer)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mode, role, accountType, i18n.language])
    const [fullName, setFullName] = useState('')
    const [phone, setPhone] = useState('')
    const [email, setEmail] = useState('')
    const [suPassword, setSuPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [showSuPassword, setShowSuPassword] = useState(false)
    const [showConfirmPassword, setShowConfirmPassword] = useState(false)
    const [terms, setTerms] = useState(false)
    const [termsError, setTermsError] = useState('')
    const [suErrors, setSuErrors] = useState(emptySignupErrors)
    const [suSubmitting, setSuSubmitting] = useState(false)
    const [suFormError, setSuFormError] = useState('')

    const isOrg = accountType === 'organization'
    const strength = getPasswordStrength(suPassword)

    function validateSuField(field, value) {
        if (field === 'phone' && isOrg) return ''
        const v = value.trim()
        if (!v) return 'auth.common.required'
        if (field === 'phone' && !isPhone(v)) return 'auth.common.invalidPhone'
        if (field === 'email' && !isEmail(v)) return 'auth.common.invalidEmail'
        if (field === 'password' && v.length < 8) return 'auth.signup.passwordTooShort'
        if (field === 'confirmPassword' && v !== suPassword) return 'auth.signup.passwordMismatch'
        return ''
    }

    function handleSuBlur(field, value) {
        setSuErrors((prev) => ({ ...prev, [field]: validateSuField(field, value) }))
    }

    async function handleSignupSubmit(e) {
        e.preventDefault()
        if (suSubmitting) return
        setSuFormError('')
        const next = {
            fullName: validateSuField('fullName', fullName),
            phone: validateSuField('phone', phone),
            email: validateSuField('email', email),
            password: validateSuField('password', suPassword),
            confirmPassword: validateSuField('confirmPassword', confirmPassword),
        }
        setSuErrors(next)
        setTermsError(terms ? '' : 'auth.signup.termsRequired')
        if (Object.values(next).some(Boolean) || !terms) return

        setSuSubmitting(true)
        const idValue = email.trim().toLowerCase()
        const payload = {
            name: fullName.trim(),
            email: idValue,
            password: suPassword,
            password_confirmation: confirmPassword,
        }
        try {
            if (isOrg) {
                await registerOrganization(payload)
            } else {
                const cleanPhone = phone.replace(/[\s\-()]/g, '')
                await registerUser({ ...payload, phone: cleanPhone || undefined })
                localStorage.setItem('eventify_current_participant', idValue)
                setIsProfileComplete(false)
                try {
                    const existing = JSON.parse(localStorage.getItem('eventify_userProfile') || '{}')
                    localStorage.setItem('eventify_userProfile', JSON.stringify({ ...existing, fullName: fullName.trim() }))
                } catch { /* storage blocked */ }
            }
            navigate(isOrg ? '/auth/organization-verification' : '/app', { replace: true })
        } catch (error) {
            if (error instanceof ApiError && error.status === 422 && error.errors) {
                const first = (key) => error.errors[key]?.[0] || ''
                setSuErrors((prev) => ({
                    ...prev,
                    fullName: first('name'),
                    email: first('email'),
                    phone: first('phone'),
                    password: first('password'),
                }))
            } else if (error instanceof ApiError) {
                setSuFormError(error.message)
            } else {
                setSuFormError(t('auth.common.serverUnreachable'))
            }
        } finally {
            setSuSubmitting(false)
        }
    }

    return (
        <AuthLayout
            swapped={mode === 'signup'}
            swapCount={swapCount}
            visual={(
                <div key={mode} className="auth-visual-fade">
                    {mode === 'login' ? <LoginVisual t={t} /> : <SignupVisual t={t} />}
                </div>
            )}
        >
            <div
                key={mode}
                className="auth-card border border-white/40 rounded-[20px] p-6 sm:p-8 auth-mode-slide auth-stagger"
            >
                {mode === 'login' ? (
                    <>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-sm font-semibold mb-5">
                            <span className="material-symbols-outlined text-[18px]">lock</span>
                            {t('auth.common.secureAccess')}
                        </div>
                        <h1 className="font-headline-lg text-headline-lg mb-2">{t('auth.login.title')}</h1>
                        <p className="font-body-md text-body-md text-on-surface-variant mb-6">{t('auth.login.subtitle')}</p>

                        <div className="mb-6">
                            <span className="font-label-md text-label-md block mb-2">{t('auth.login.roleLabel')}</span>
                            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('auth.login.roleLabel')}>
                                {LOGIN_ROLES.map((r) => (
                                    <button
                                        key={r.id}
                                        aria-checked={role === r.id}
                                        className={`flex flex-col items-center gap-1.5 py-3 px-1 rounded-md border-2 transition-all duration-300 transform hover:-translate-y-1 hover:shadow-sm active:translate-y-0 active:scale-95 ${role === r.id ? 'border-primary bg-primary/5' : 'border-outline-variant'}`}
                                        role="radio"
                                        type="button"
                                        onClick={() => handleRoleChange(r.id)}
                                    >
                                        <span className={`material-symbols-outlined text-[22px] ${role === r.id ? 'text-primary' : 'text-on-surface-variant'}`} style={role === r.id ? { fontVariationSettings: "'FILL' 1" } : undefined}>{r.icon}</span>
                                        <span className="font-label-sm text-label-sm text-on-surface font-semibold text-center">{t(`auth.login.role${r.id.charAt(0).toUpperCase()}${r.id.slice(1)}`)}</span>
                                    </button>
                                ))}
                            </div>
                        </div>

                        <form className="space-y-5" onSubmit={handleLoginSubmit} noValidate>
                            <div key={role} className="flex flex-col gap-2 fade-in">
                                <label className="font-label-md text-label-md" htmlFor="identifier">{t(`auth.login.identifierLabel${role.charAt(0).toUpperCase()}${role.slice(1)}`)}</label>
                                <div className="relative">
                                    <span className="material-symbols-outlined absolute start-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[20px]">{roleConfig.field.icon}</span>
                                    <input
                                        className="ev-input h-12 ps-11 pe-4 w-full bg-surface-container-lowest border border-outline-variant rounded-md transition-all"
                                        autoComplete={roleConfig.field.autoComplete}
                                        id="identifier"
                                        placeholder={t(`auth.login.identifierPlaceholder${role.charAt(0).toUpperCase()}${role.slice(1)}`)}
                                        type={roleConfig.field.type}
                                        value={identifier}
                                        onChange={(e) => { setIdentifier(e.target.value); setAuthError('') }}
                                        onBlur={(e) => setIdentifierError(validateIdentifier(e.target.value))}
                                    />
                                </div>
                                {identifierError && <p className="text-sm text-error fade-in" role="alert">{t(identifierError)}</p>}
                            </div>

                            <div className="flex flex-col gap-2">
                                <label className="font-label-md text-label-md" htmlFor="password">{t('auth.login.passwordLabel')}</label>
                                <div className="relative">
                                    <span className="material-symbols-outlined absolute start-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[20px]">key</span>
                                    <input
                                        className="ev-input h-12 ps-11 pe-12 w-full bg-surface-container-lowest border border-outline-variant rounded-md transition-all"
                                        autoComplete="current-password"
                                        id="password"
                                        placeholder="••••••••"
                                        type={showPassword ? 'text' : 'password'}
                                        value={password}
                                        onChange={(e) => { setPassword(e.target.value); setAuthError('') }}
                                        onBlur={(e) => setPasswordError(validatePassword(e.target.value))}
                                    />
                                    <button
                                        aria-label={t('auth.common.showPassword')}
                                        className="absolute end-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface transition-colors"
                                        type="button"
                                        onClick={() => setShowPassword((s) => !s)}
                                    >
                                        <span className="material-symbols-outlined text-[20px]">{showPassword ? 'visibility' : 'visibility_off'}</span>
                                    </button>
                                </div>
                                {passwordError && <p className="text-sm text-error fade-in" role="alert">{t(passwordError)}</p>}
                                {authError && <p className="text-sm text-error fade-in" role="alert">{authError}</p>}
                            </div>

                            <div className="flex items-center justify-between gap-4">
                                <label className="flex items-center gap-2 font-body-sm text-body-sm text-on-surface-variant">
                                    <input className="rounded border-outline-variant text-primary" type="checkbox" /> {t('auth.login.rememberMe')}
                                </label>
                                <Link className="font-label-md text-label-md text-primary hover:underline" to="/auth/forgot-password">{t('auth.login.forgotPassword')}</Link>
                            </div>

                            <button
                                className="w-full h-12 bg-primary text-on-primary rounded-full font-label-lg text-label-lg btn-primary disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                                type="submit"
                                disabled={submitting}
                            >
                                {submitting ? (
                                    <>
                                        <span className="material-symbols-outlined text-[20px] animate-spin">progress_activity</span> {t('auth.login.submitting')}
                                    </>
                                ) : t('auth.login.submit')}
                            </button>
                        </form>

                        {role === 'participant' && (
                            <div className="fade-in">
                                <div className="flex items-center gap-4 my-8">
                                    <div className="flex-1 h-px bg-outline-variant"></div>
                                    <span className="font-label-sm text-on-surface-variant">{t('auth.common.or')}</span>
                                    <div className="flex-1 h-px bg-outline-variant"></div>
                                </div>

                                <div ref={googleLoginBtnRef} className="w-full flex justify-center min-h-[44px]" />
                            </div>
                        )}

                        <p className="text-center font-body-sm text-body-sm text-on-surface-variant mt-8">
                            {t('auth.login.noAccount')}{' '}
                            <button className="text-primary font-semibold hover:underline" type="button" onClick={() => switchMode('signup')}>
                                {t('auth.login.createAccount')}
                            </button>
                        </p>
                    </>
                ) : (
                    <>
                        <button
                            className="flex w-fit items-center gap-1 text-on-surface-variant hover:text-primary font-label-md text-label-md mb-5 transition-colors"
                            type="button"
                            onClick={() => switchMode('login')}
                        >
                            <span className="material-symbols-outlined text-[18px] rtl:-scale-x-100">arrow_back</span> {t('auth.forgotPassword.backToLogin')}
                        </button>

                        <div className="flex w-fit items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-sm font-semibold mb-5">
                            <span className="material-symbols-outlined text-[18px]">lock</span>
                            {t('auth.common.secureAccess')}
                        </div>

                        <h1 className="font-headline-lg text-headline-lg mb-2">{t('auth.signup.title')}</h1>
                        <p className="font-body-md text-body-md text-on-surface-variant mb-6">
                            {isOrg ? t('auth.signup.subtitleOrg') : t('auth.signup.subtitlePersonal')}
                        </p>

                        <div className="grid grid-cols-2 gap-3 mb-6" role="radiogroup" aria-label="Account type">
                            <button
                                aria-checked={!isOrg}
                                className={`flex flex-col items-center gap-2 py-4 rounded-md border-2 transition-all duration-300 transform hover:-translate-y-1 hover:shadow-sm active:translate-y-0 active:scale-95 ${!isOrg ? 'border-primary bg-primary/5' : 'border-outline-variant'}`}
                                role="radio"
                                type="button"
                                onClick={() => setAccountType('personal')}
                            >
                                <span className={`material-symbols-outlined ${!isOrg ? 'text-primary' : 'text-on-surface-variant'}`} style={!isOrg ? { fontVariationSettings: "'FILL' 1" } : undefined}>person</span>
                                <span className="font-label-md text-label-md text-on-surface font-semibold">{t('auth.signup.personalAccount')}</span>
                                <span className="font-body-sm text-body-sm text-on-surface-variant">{t('auth.signup.personalAccountDesc')}</span>
                            </button>
                            <button
                                aria-checked={isOrg}
                                className={`flex flex-col items-center gap-2 py-4 rounded-md border-2 transition-all duration-300 transform hover:-translate-y-1 hover:shadow-sm active:translate-y-0 active:scale-95 ${isOrg ? 'border-primary bg-primary/5' : 'border-outline-variant'}`}
                                role="radio"
                                type="button"
                                onClick={() => setAccountType('organization')}
                            >
                                <span className={`material-symbols-outlined ${isOrg ? 'text-primary' : 'text-on-surface-variant'}`}>apartment</span>
                                <span className="font-label-md text-label-md text-on-surface">{t('auth.signup.organizationAccount')}</span>
                                <span className="font-body-sm text-body-sm text-on-surface-variant">{t('auth.signup.organizationAccountDesc')}</span>
                            </button>
                        </div>

                        <form className="space-y-5" onSubmit={handleSignupSubmit} noValidate>
                            <div className="flex flex-col gap-2">
                                <label className="font-label-md text-label-md" htmlFor="full-name">
                                    {isOrg ? t('auth.signup.orgNameLabel') : t('auth.signup.fullNameLabel')}
                                </label>
                                <input
                                    className="ev-input h-12 px-4 bg-surface-container-lowest border border-outline-variant rounded-md transition-all"
                                    id="full-name"
                                    placeholder={isOrg ? t('auth.signup.orgNamePlaceholder') : t('auth.signup.fullNamePlaceholder')}
                                    type="text"
                                    value={fullName}
                                    onChange={(e) => setFullName(e.target.value)}
                                    onBlur={(e) => handleSuBlur('fullName', e.target.value)}
                                />
                                {suErrors.fullName && <p className="text-sm text-error fade-in" role="alert">{errorText(t, suErrors.fullName)}</p>}
                            </div>

                            {!isOrg && (
                                <div className="flex flex-col gap-2 fade-in">
                                    <label className="font-label-md text-label-md" htmlFor="phone">{t('auth.signup.phoneLabel')}</label>
                                    <input
                                        className="ev-input h-12 px-4 bg-surface-container-lowest border border-outline-variant rounded-md transition-all"
                                        id="phone"
                                        placeholder="+962 7 9012 3456"
                                        type="tel"
                                        value={phone}
                                        onChange={(e) => setPhone(e.target.value)}
                                        onBlur={(e) => handleSuBlur('phone', e.target.value)}
                                    />
                                    {suErrors.phone && <p className="text-sm text-error fade-in" role="alert">{errorText(t, suErrors.phone)}</p>}
                                </div>
                            )}

                            <div className="flex flex-col gap-2">
                                <label className="font-label-md text-label-md" htmlFor="email">
                                    {isOrg ? t('auth.signup.workEmailLabel') : t('auth.signup.emailLabel')}
                                </label>
                                <input
                                    className="ev-input h-12 px-4 bg-surface-container-lowest border border-outline-variant rounded-md transition-all"
                                    autoComplete="email"
                                    id="email"
                                    placeholder={isOrg ? 'contact@yourorganization.com' : 'you@example.com'}
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    onBlur={(e) => handleSuBlur('email', e.target.value)}
                                />
                                {suErrors.email && <p className="text-sm text-error fade-in" role="alert">{errorText(t, suErrors.email)}</p>}
                            </div>

                            <div className="flex flex-col gap-2">
                                <label className="font-label-md text-label-md" htmlFor="su-password">{t('auth.signup.passwordLabel')}</label>
                                <div className="relative">
                                    <input
                                        className="ev-input h-12 ps-4 pe-12 w-full bg-surface-container-lowest border border-outline-variant rounded-md transition-all"
                                        autoComplete="new-password"
                                        id="su-password"
                                        placeholder={t('auth.signup.passwordPlaceholder')}
                                        type={showSuPassword ? 'text' : 'password'}
                                        value={suPassword}
                                        onChange={(e) => setSuPassword(e.target.value)}
                                        onBlur={(e) => handleSuBlur('password', e.target.value)}
                                    />
                                    <button
                                        aria-label={t('auth.common.showPassword')}
                                        className="absolute end-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface transition-colors"
                                        type="button"
                                        onClick={() => setShowSuPassword((s) => !s)}
                                    >
                                        <span className="material-symbols-outlined text-[20px]">{showSuPassword ? 'visibility' : 'visibility_off'}</span>
                                    </button>
                                </div>
                                {suErrors.password && <p className="text-sm text-error fade-in" role="alert">{errorText(t, suErrors.password)}</p>}
                                {suPassword && (
                                    <p className="text-sm text-on-surface-variant fade-in">
                                        {t('auth.signup.strengthLabel')}{' '}
                                        <span className={`font-semibold ${strength === 'weak' ? 'text-error' : strength === 'medium' ? 'text-amber-600' : 'text-emerald-600'}`}>
                                            {t(`auth.signup.strength.${strength}`)}
                                        </span>
                                    </p>
                                )}
                            </div>

                            <div className="flex flex-col gap-2">
                                <label className="font-label-md text-label-md" htmlFor="confirm-password">{t('auth.signup.confirmPasswordLabel')}</label>
                                <div className="relative">
                                    <input
                                        className="ev-input h-12 ps-4 pe-12 w-full bg-surface-container-lowest border border-outline-variant rounded-md transition-all"
                                        autoComplete="new-password"
                                        id="confirm-password"
                                        placeholder={t('auth.signup.confirmPasswordPlaceholder')}
                                        type={showConfirmPassword ? 'text' : 'password'}
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        onBlur={(e) => handleSuBlur('confirmPassword', e.target.value)}
                                    />
                                    <button
                                        aria-label={t('auth.common.showPassword')}
                                        className="absolute end-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface transition-colors"
                                        type="button"
                                        onClick={() => setShowConfirmPassword((s) => !s)}
                                    >
                                        <span className="material-symbols-outlined text-[20px]">{showConfirmPassword ? 'visibility' : 'visibility_off'}</span>
                                    </button>
                                </div>
                                {suErrors.confirmPassword && <p className="text-sm text-error" role="alert">{errorText(t, suErrors.confirmPassword)}</p>}
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="flex items-start gap-2 font-body-sm text-body-sm text-on-surface-variant cursor-pointer">
                                    <input
                                        className="rounded border-outline-variant text-primary mt-0.5 focus:ring-primary"
                                        type="checkbox"
                                        checked={terms}
                                        onChange={(e) => { setTerms(e.target.checked); if (e.target.checked) setTermsError('') }}
                                    />
                                    <span className="select-none">
                                        {t('auth.signup.agreeTo')}{' '}
                                        <Link className="text-primary hover:underline font-semibold" to="/auth/terms">{t('footer.terms')}</Link>
                                        {' '}{t('auth.common.and')}{' '}
                                        <Link className="text-primary hover:underline font-semibold" to="/auth/privacy">{t('footer.privacy')}</Link>
                                    </span>
                                </label>
                                {termsError && <p className="text-sm text-error" role="alert">{errorText(t, termsError)}</p>}
                            </div>

                            {suFormError && <p className="text-sm text-error fade-in" role="alert">{suFormError}</p>}

                            <button
                                className="w-full h-12 bg-primary text-on-primary rounded-full font-label-lg text-label-lg btn-primary disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                                type="submit"
                                disabled={suSubmitting}
                            >
                                {suSubmitting ? (
                                    <>
                                        <span className="material-symbols-outlined text-[20px] animate-spin">progress_activity</span> {t('auth.signup.submitting')}
                                    </>
                                ) : (isOrg ? t('auth.signup.submitOrg') : t('auth.signup.submitPersonal'))}
                            </button>
                        </form>

                        {!isOrg && (
                            <>
                                <div className="flex items-center gap-4 my-6">
                                    <div className="flex-1 h-px bg-outline-variant"></div>
                                    <span className="font-label-sm text-on-surface-variant">{t('auth.common.or')}</span>
                                    <div className="flex-1 h-px bg-outline-variant"></div>
                                </div>

                                <div ref={googleSignupBtnRef} className="w-full flex justify-center min-h-[44px]" />
                            </>
                        )}

                        <p className="text-center font-body-sm text-body-sm text-on-surface-variant mt-6">
                            {t('auth.signup.haveAccount')}{' '}
                            <button className="text-primary font-semibold hover:underline" type="button" onClick={() => switchMode('login')}>
                                {t('auth.forgotPassword.logIn')}
                            </button>
                        </p>
                    </>
                )}
            </div>
        </AuthLayout>
    )
}
