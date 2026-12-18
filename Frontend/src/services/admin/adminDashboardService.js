// صفحة admin-dashboard.jsx — AdminDashboardController
// period: today | this_week | this_month | last_3_months | this_year
// range (رسم نمو المنصة): 7d | 30d | 3m | 1y
import { http } from '../http.js'

export const adminDashboardService = {
    get: (params) => http.get('/admin/dashboard', params),
}
