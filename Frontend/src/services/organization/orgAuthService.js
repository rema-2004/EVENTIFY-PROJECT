// Organization authentication — OrgAuthController
import { http } from '../http.js'

export const orgAuthService = {
    register: (data) => http.post('/org/register', data), // pass FormData if it includes a file
    login: (data) => http.post('/org/login', data),
    logout: () => http.post('/org/logout'),
    me: () => http.get('/org/me'),
    forgotPassword: (data) => http.post('/org/forgot-password', data),
    resetPassword: (data) => http.post('/org/reset-password', data),
    confirmEmail: (data) => http.post('/org/email/confirm', data),
    // Sign-up step 2 (multipart, with the PDF document). Uses the sign-up
    // token, not the login session.
    submitVerification: (form, token) =>
        http.post('/org/verification', form, { headers: { Authorization: `Bearer ${token}` } }),
}
