import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'

// The organization pages, loaded in the background once the console opens,
// so moving between them later never waits on a download (blank screen).
const preloadOrgPages = () => Promise.all([
    import('../pages/org/org-dashboard.jsx'),
    import('../pages/org/org-posts.jsx'),
    import('../pages/org/org-profile.jsx'),
    import('../pages/org/org-opportunities.jsx'),
    import('../pages/org/org-create-event.jsx'),
    import('../pages/org/org-applicants.jsx'),
    import('../pages/org/org-report-center.jsx'),
    import('../pages/org/org-settings.jsx'),
    import('../pages/org/org-notifications.jsx'),
]).catch(() => {})

/**
 * OrgLayout: Shared wrapper for all Organization routes (/org/*)
 */
export default function OrgLayout() {
    const location = useLocation()

    useEffect(() => {
        window.scrollTo(0, 0)
    }, [location.pathname])

    useEffect(() => {
        const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1200))
        const cancel = window.cancelIdleCallback || clearTimeout
        const id = idle(preloadOrgPages)
        return () => cancel(id)
    }, [])

    return (
        <div className="org-layout min-h-screen bg-[var(--surface)] text-[var(--text-main)]">
            {/* key={pathname}: a fresh mount per page. Only the page content (<main>) fades in;
                the sidebar and mobile header stay still between pages (see theme.css). */}
            <div key={location.pathname} className="org-page-transition">
                <Outlet />
            </div>
        </div>
    )
}
