// Student account: sign-up, sign-in, password reset, email confirmation — AuthController
// Admins sign in through the same /login (AuthContext tells the two apart by role).
// The organization has its own copy: services/organization/orgAuthService.js
import { http } from '../http.js'

export const authService = {
    // ── Sign up / sign in ─────────────────────────────────────
    register: (data) => http.post('/register', data),           // POST /register
    login: (data) => http.post('/login', data),                 // POST /login
    googleLogin: (credential) => http.post('/auth/google', { credential }), // POST /auth/google
    logout: () => http.post('/logout'),                         // POST /logout (api.js clearSession calls it directly)
    me: () => http.get('/me'),                                  // GET  /me

    // ── Password reset / email confirmation (links from emails) ──
    forgotPassword: (data) => http.post('/forgot-password', data), // POST /forgot-password
    resetPassword: (data) => http.post('/reset-password', data),   // POST /reset-password
    confirmEmail: (data) => http.post('/email/confirm', data),     // POST /email/confirm
}
