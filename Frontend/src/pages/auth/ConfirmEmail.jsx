import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import AuthLayout from '../../layouts/AuthLayout'
import { authService } from '../../services/user/authService.js'
import { orgAuthService } from '../../services/organization/orgAuthService.js'
import { ApiError } from '../../services/http'

// Landing page for the "confirm your new email" link sent after an email
// change: /auth/confirm-email?token=… (students) or /org/confirm-email?token=…
export default function ConfirmEmail() {
    const { t } = useTranslation()
    const [searchParams] = useSearchParams()
    const { pathname } = useLocation()
    const token = searchParams.get('token') || ''
    const isOrg = pathname.startsWith('/org/')

    const [state, setState] = useState(token ? 'loading' : 'error')
    const [message, setMessage] = useState('')
    // The token is single-use: StrictMode runs effects twice in dev, so
    // remember which token was already sent.
    const sentFor = useRef(null)

    useEffect(() => {
        if (!token || sentFor.current === token) return
        sentFor.current = token
        const service = isOrg ? orgAuthService : authService
        service.confirmEmail({ token })
            .then(() => setState('success'))
            .catch((error) => {
                setMessage(error instanceof ApiError ? error.message : t('auth.common.serverUnreachable'))
                setState('error')
            })
    }, [token, isOrg, t])

    const icon = state === 'success' ? 'mark_email_read' : state === 'error' ? 'error' : 'progress_activity'
    const title = state === 'success'
        ? t('auth.confirmEmail.successTitle')
        : state === 'error' ? t('auth.confirmEmail.errorTitle') : t('auth.confirmEmail.loadingTitle')

    return (
        <AuthLayout visual={null}>
            <div className="relative z-10 max-w-md w-full mx-auto auth-card border border-white/40 rounded-[20px] p-6 sm:p-8 text-center fade-in" role="status" aria-live="polite">
                <div className={`mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full ${state === 'error' ? 'bg-error/10 text-error' : 'bg-success/10 text-success'}`}>
                    <span className={`material-symbols-outlined text-3xl ${state === 'loading' ? 'animate-spin' : ''}`} style={{ fontVariationSettings: "'FILL' 1" }}>{icon}</span>
                </div>
                <h1 className="font-headline-lg text-headline-lg mb-2">{title}</h1>
                {state !== 'loading' && (
                    <p className="font-body-md text-body-md text-on-surface-variant mb-8">
                        {state === 'success' ? t('auth.confirmEmail.successDesc') : (message || t('auth.resetPassword.invalidLink'))}
                    </p>
                )}
                {state !== 'loading' && (
                    <Link
                        className="w-full h-12 bg-primary text-on-primary rounded-full font-label-lg text-label-lg btn-primary flex items-center justify-center"
                        to="/auth/login"
                    >
                        {t('auth.confirmEmail.goToLogin')}
                    </Link>
                )}
            </div>
        </AuthLayout>
    )
}
