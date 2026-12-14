// Public page of an approved organization, as a signed-in student sees it — OrganizationDirectoryController
// Its posts come from postService (list with { organization: slug }).
import { http } from '../http.js'

export const organizationService = {
    // GET /organizations/{slug} → { name, logo, type, description, website, city, country,
    // is_verified, joined_at, events: [...published events] }. No email or phone (private).
    show: (slug) => http.get(`/organizations/${encodeURIComponent(slug)}`),
}
