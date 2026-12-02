// Organization dashboard — DashboardController
import { http } from '../http.js'

export const dashboardService = {
    dashboard: (params) => http.get('/org/dashboard', params),
}
