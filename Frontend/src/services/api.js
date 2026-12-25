// Single place for talking to the Laravel API: the base URL and the auth
// header live here instead of being repeated in every page.
//
// Set VITE_API_URL in Frontend/.env to point at another server, e.g.
//   VITE_API_URL=https://api.eventify.example/api/v1
import { getCookie, setCookie, removeCookie } from '../utils/cookies.js'

export const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://eventify.local/api/v1'
// Cookie names. The token is a Sanctum personal access token.
const TOKEN_COOKIE = 'eventify_token'
const ACCOUNT_COOKIE = 'eventify_account'
const SESSION_DAYS = 7 // "remember me" lifetime; without it the cookie dies with the browser

// Fired on window whenever the session is cleared (logout, expired token),
// so AuthContext can reset its state even when cleared from plain JS.
export const SESSION_CLEARED_EVENT = 'eventify:session-cleared'

// Older builds kept the (mock) token in localStorage — drop it once.
;['eventify_token', 'token', 'eventify_account'].forEach((key) => {
    try { localStorage.removeItem(key) } catch { /* storage blocked */ }
})

export function getToken() {
    return getCookie(TOKEN_COOKIE)
}

function clearRafeeqLocalCache() {
    try {
        for (let i = localStorage.length - 1; i >= 0; i -= 1) {
            const k = localStorage.key(i)
            if (k && (k.startsWith('eventify_rafeeq_chats_') || k.startsWith('eventify_rafeeq_memories_'))) {
                localStorage.removeItem(k)
            }
        }
    } catch { /* storage blocked */ }
}

// Saves the Sanctum token returned by /login or /org/login, plus who it
// belongs to ('user' covers students and admins, 'organization' is separate).
export function saveSession({ token, accountType, role, remember = true }) {
    clearRafeeqLocalCache()
    const options = remember ? { days: SESSION_DAYS } : {}
    setCookie(TOKEN_COOKIE, token, options)
    setCookie(ACCOUNT_COOKIE, JSON.stringify({ accountType, role }), options)
}

export function getSession() {
    try {
        const raw = getCookie(ACCOUNT_COOKIE)
        return raw ? JSON.parse(raw) : null
    } catch {
        return null
    }
}

// Organization sign-up step 1 returns a token that only works for step 2
// (POST /org/verification). It is NOT a login: it is kept apart from the
// session cookies (sessionStorage = this tab only, survives a refresh) so the
// app never treats the organization as logged in.
const VERIFICATION_TOKEN_KEY = 'eventify_org_verification_token'

export function saveVerificationToken(token) {
    try { sessionStorage.setItem(VERIFICATION_TOKEN_KEY, token) } catch { /* storage blocked */ }
}

export function getVerificationToken() {
    try { return sessionStorage.getItem(VERIFICATION_TOKEN_KEY) } catch { return null }
}

export function clearVerificationToken() {
    try { sessionStorage.removeItem(VERIFICATION_TOKEN_KEY) } catch { /* storage blocked */ }
}

// Removes the session from this browser only (no server call).
export function clearLocalSession() {
    removeCookie(TOKEN_COOKIE)
    removeCookie(ACCOUNT_COOKIE)
    clearRafeeqLocalCache()
    try { localStorage.removeItem('eventify_current_participant') } catch { /* storage blocked */ }
    window.dispatchEvent(new Event(SESSION_CLEARED_EVENT))
}

// Logout: revokes the token on the server (fire-and-forget, keepalive so it
// survives the page navigating away) and clears the local session.
// Kept synchronous so existing `onClick={clearSession}` handlers keep working.
export function clearSession() {
    const token = getToken()
    const session = getSession()
    if (token) {
        const path = session?.accountType === 'organization' ? '/org/logout' : '/logout'
        fetch(`${API_BASE_URL}${path}`, {
            method: 'POST',
            keepalive: true,
            headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
        }).catch(() => { /* token is dropped locally anyway */ })
    }
    // The unfinished "create event" form is kept in this browser for the
    // organization that wrote it: logging out drops it, so the next account
    // signing in here doesn't get it. (An expired session keeps it.)
    try { localStorage.removeItem('eventify:event-draft') } catch { /* storage blocked */ }
    clearLocalSession()
}

// fetch() wrapper: prefixes the base URL and adds the JSON Accept header and
// the Bearer token (when logged in). Returns the raw Response so each caller
// keeps handling status codes / JSON / blobs the way it needs.
// A 401 on an authenticated request means the token is expired/revoked →
// the local session is cleared so the app sends the user back to login.
export async function apiFetch(path, { headers, ...options } = {}) {
    const token = getToken()
    const response = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        headers: {
            Accept: 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...headers,
        },
    })
    if (response.status === 401 && token && getToken() === token) {
        clearLocalSession()
    }
    return response
}
