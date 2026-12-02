/* Organizer dashboard — data layer.
   Reads GET /api/v1/org/dashboard (Organization\DashboardController), whose
   response keys and value shapes are exactly what org-dashboard.js renders:
   kpis, applicantsSeries, registrationTrend, eventPerformance,
   applicationStatus, categories, myEvents, upcomingEvents, topEvents,
   recentApplicants, recentActivity.

   Category demand is not part of this response — it is computed on the
   frontend instead, from the organization's own events (see
   categoryDemandFromEvents in org-dashboard.js), so no backend change is
   needed for it. */
import { dashboardService } from '../../services/organization/dashboardService.js'

const RANGE_LABEL = { '7d': '7 Days', '30d': '30 Days', '3m': '3 Months', '6m': '6 Months', '1y': '1 Year' }

const EMPTY_SERIES = { labels: [], total: [], approved: [], pending: [] }

async function getOverview(range) {
    const res = await dashboardService.dashboard({ range })
    const d = res?.data || {}
    return {
        kpis: d.kpis || [],
        applicantsSeries: d.applicantsSeries || EMPTY_SERIES,
        registrationTrend: d.registrationTrend || { labels: [], daily: [], approved: [], pending: [] },
        eventPerformance: d.eventPerformance || [],
        applicationStatus: d.applicationStatus || { approved: 0, pending: 0, rejected: 0 },
        categories: d.categories || [],
        myEvents: d.myEvents || [],
        upcomingEvents: d.upcomingEvents || [],
        topEvents: d.topEvents || [],
        recentApplicants: d.recentApplicants || [],
        recentActivity: d.recentActivity || [],
    }
}

window.OrgDashboardAPI = { RANGE_LABEL, getOverview }
