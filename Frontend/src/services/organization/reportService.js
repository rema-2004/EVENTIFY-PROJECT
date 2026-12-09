// Organization reports — Organization\ReportController
// A report is generated once on the server and keeps its numbers ("snapshot"):
//   list  -> no numbers (+ meta.summary for the 4 cards)
//   show / create -> with `snapshot`
import { http } from '../http.js'

export const reportService = {
    listReports: (params) => http.get('/org/reports', params),
    options: () => http.get('/org/reports/options'),
    createReport: (data) => http.post('/org/reports', data),
    showReport: (id) => http.get(`/org/reports/${id}`),
    renameReport: (id, name) => http.patch(`/org/reports/${id}`, { name }),
    deleteReport: (id) => http.delete(`/org/reports/${id}`),
}
