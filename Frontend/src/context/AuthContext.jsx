import { useCallback, useEffect, useMemo, useState } from 'react'
import { AuthContext } from './auth-context'
import { authService } from '../services/user/authService.js'
import { orgAuthService } from '../services/organization/orgAuthService.js'
import {
    getToken,
    getSession,
    saveSession,
    clearSession,
    clearLocalSession,
    saveVerificationToken,
    SESSION_CLEARED_EVENT,
} from '../services/api'

// role used by ProtectedRoute: 'participant' | 'organization' | 'admin'
const roleOfUser = (user) => (user?.role === 'admin' ? 'admin' : 'participant')

/**
 * AuthProvider — single source of truth for "who is logged in".
 *
 * - The Sanctum token + account type live in cookies (see services/api.js).
 * - On load, if a token cookie exists it is verified against /me (or /org/me);
 *   an invalid/expired token clears the session.
 * - status: 'loading' while verifying, then 'authenticated' or 'guest'.
 */
export function AuthProvider({ children }) {
    const [state, setState] = useState(() => {
        const session = getSession()
        return {
            status: getToken() && session ? 'loading' : 'guest',
            account: null, // user or organization object from the API
            accountType: session?.accountType ?? null, // 'user' | 'organization'
            role: session?.role ?? null,
        }
    })

    const setGuest = useCallback(() => {
        setState({ status: 'guest', account: null, accountType: null, role: null })
    }, [])

    // Verify the stored token once on start-up.
    useEffect(() => {
        if (state.status !== 'loading') return
        let cancelled = false
        const isOrg = state.accountType === 'organization'
        ;(isOrg ? orgAuthService.me() : authService.me())
            .then((res) => {
                if (cancelled) return
                const account = res.data
                setState({
                    status: 'authenticated',
                    account,
                    accountType: isOrg ? 'organization' : 'user',
                    role: isOrg ? 'organization' : roleOfUser(account),
                })
            })
            .catch((error) => {
                if (cancelled) return
                if (error?.status === 401 || error?.status === 403) {
                    clearLocalSession()
                    setGuest()
                } else {
                    // Server unreachable: keep the cookie session so a network blip
                    // doesn't log the user out; real calls will 401 if it's invalid.
                    setState((prev) => ({ ...prev, status: 'authenticated' }))
                }
            })
        return () => { cancelled = true }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    // Session cleared anywhere (logout button, 401, another tab) → reset state.
    useEffect(() => {
        const onCleared = () => setGuest()
        const onFocus = () => { if (!getToken()) setGuest() }
        window.addEventListener(SESSION_CLEARED_EVENT, onCleared)
        window.addEventListener('focus', onFocus)
        return () => {
            window.removeEventListener(SESSION_CLEARED_EVENT, onCleared)
            window.removeEventListener('focus', onFocus)
        }
    }, [setGuest])

    const startSession = useCallback((token, account, accountType, remember) => {
        const role = accountType === 'organization' ? 'organization' : roleOfUser(account)
        saveSession({ token, accountType, role, remember })
        setState({ status: 'authenticated', account, accountType, role })
        return role
    }, [])

    /** Student/admin login. `login` may be an email or a phone number. Returns the role. */
    // onDeletionCancelled (optional) runs when this login cancelled a scheduled account deletion.
    const loginUser = useCallback(async ({ login, password, remember = true, onDeletionCancelled }) => {
        const res = await authService.login({ login, password })
        const role = startSession(res.data.token, res.data.user, 'user', remember)
        if (res.data.deletion_cancelled) onDeletionCancelled?.()
        return role
    }, [startSession])

    const loginWithGoogle = useCallback(async (credential, { onDeletionCancelled } = {}) => {
        const res = await authService.googleLogin(credential)
        const role = startSession(res.data.token, res.data.user, 'user', true)
        if (res.data.deletion_cancelled) onDeletionCancelled?.()
        return { role, user: res.data.user }
    }, [startSession])

    /** Organization login. Returns 'organization'. */
    const loginOrganization = useCallback(async ({ email, password, remember = true }) => {
        const res = await orgAuthService.login({ email, password })
        return startSession(res.data.token, res.data.organization, 'organization', remember)
    }, [startSession])

    /** Student sign-up: { name, email, phone, password, password_confirmation } */
    const registerUser = useCallback(async (data) => {
        const res = await authService.register(data)
        return startSession(res.data.token, res.data.user, 'user', true)
    }, [startSession])

    /**
     * Organization sign-up step 1: { name, email, type?, phone?, password, password_confirmation }.
     * The returned token only works for the verification request (step 2), so it
     * is kept aside and the organization is NOT logged in; it can log in only
     * after an admin approves it.
     */
    const registerOrganization = useCallback(async (data) => {
        const res = await orgAuthService.register(data)
        if (getToken()) clearLocalSession() // drop any other account's session in this browser
        saveVerificationToken(res.data.token)
        return 'organization'
    }, [])

    const logout = useCallback(() => {
        clearSession() // revokes the token server-side + clears cookies + fires the event
    }, [])

    /** Re-fetch the current account (e.g. after editing the profile). */
    const refresh = useCallback(async () => {
        const isOrg = state.accountType === 'organization'
        const res = await (isOrg ? orgAuthService.me() : authService.me())
        setState((prev) => ({ ...prev, account: res.data }))
        return res.data
    }, [state.accountType])

    const value = useMemo(() => ({
        ...state,
        isAuthenticated: state.status === 'authenticated',
        isLoading: state.status === 'loading',
        loginUser,
        loginWithGoogle,
        loginOrganization,
        registerUser,
        registerOrganization,
        logout,
        refresh,
    }), [state, loginUser, loginWithGoogle, loginOrganization, registerUser, registerOrganization, logout, refresh])

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
