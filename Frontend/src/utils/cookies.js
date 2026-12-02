// Small cookie helper (no dependency).
// Defaults are the safest a JS-set cookie can get:
//   - SameSite=Strict  → never sent on cross-site requests (CSRF protection)
//   - Secure on HTTPS  → never sent over plain HTTP in production
//   - Path=/           → readable from every route
// Note: a cookie written from JavaScript cannot be HttpOnly — that flag can
// only be set by the server in a Set-Cookie header.

const isHttps = () => typeof window !== 'undefined' && window.location.protocol === 'https:'

export function setCookie(name, value, { days, sameSite = 'Strict' } = {}) {
    let cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; Path=/; SameSite=${sameSite}`
    if (days) cookie += `; Max-Age=${Math.round(days * 24 * 60 * 60)}`
    if (isHttps()) cookie += '; Secure'
    document.cookie = cookie
}

export function getCookie(name) {
    const prefix = `${encodeURIComponent(name)}=`
    const match = document.cookie.split('; ').find((part) => part.startsWith(prefix))
    if (!match) return null
    try {
        return decodeURIComponent(match.slice(prefix.length))
    } catch {
        return null
    }
}

export function removeCookie(name, { sameSite = 'Strict' } = {}) {
    let cookie = `${encodeURIComponent(name)}=; Path=/; Max-Age=0; SameSite=${sameSite}`
    if (isHttps()) cookie += '; Secure'
    document.cookie = cookie
}
