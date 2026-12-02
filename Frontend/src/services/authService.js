// Student / admin authentication — AuthController
import { http } from './http.js'

export const authService = {
    register: (data) => http.post('/register', data),
    login: (data) => http.post('/login', data),
    logout: () => http.post('/logout'),
    me: () => http.get('/me'),
    forgotPassword: (data) => http.post('/forgot-password', data),
    resetPassword: (data) => http.post('/reset-password', data),
    confirmEmail: (data) => http.post('/email/confirm', data),
}
