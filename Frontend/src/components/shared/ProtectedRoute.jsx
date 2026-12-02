import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'

/**
 * ProtectedRoute: Enforces client-side role authorization for the 3 areas:
 * - 'participant': Student/App area (/app/*)
 * - 'organization': Organization area (/org/*)
 * - 'admin': Platform operations (/admin/*)
 *
 * The role comes from AuthContext (verified against the API on load).
 * The real protection is server-side: every API call checks the token/role.
 */
export default function ProtectedRoute({ allowedRoles, children }) {
    const location = useLocation()
    const { status, role } = useAuth()

    const wrongRole = role && allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(role)

    // Still verifying the token cookie with the server. If the stored role
    // already can't open this area, redirect now instead of waiting.
    if (status === 'loading' && !wrongRole) {
        return (
            <div className="min-h-screen flex items-center justify-center" role="status" aria-live="polite">
                <span className="material-symbols-outlined text-[32px] text-primary animate-spin">progress_activity</span>
            </div>
        )
    }

    // Not authenticated at all
    if (status === 'guest' || !role) {
        return <Navigate to="/auth/login" state={{ from: location }} replace />
    }

    // If roles are specified and user role doesn't match
    if (wrongRole) {
        if (role === 'admin') return <Navigate to="/admin/dashboard" replace />
        if (role === 'organization') return <Navigate to="/org/dashboard" replace />
        return <Navigate to="/app" replace />
    }

    return children
}
