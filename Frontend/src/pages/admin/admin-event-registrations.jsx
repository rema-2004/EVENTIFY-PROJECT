import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import AppPageHead from '../../components/app/AppPageHead'
import AdminSidebar, { AdminMobileHeader } from '../../components/admin/AdminSidebar'
import AdminTopbar from '../../components/admin/AdminTopbar'
import EventRegistrationsSection from '../../components/admin/EventRegistrationsSection'
import { useLanguage } from '../../hooks/useLanguage'
import { adminEventRegistrationsService } from '../../services/admin/adminEventRegistrationsService.js'
import '../../styles/admin/admin.css'

// Registrations only exist once an event is approved and published, so this
// page is opened from approved events only (not from the review page).
export default function AdminEventRegistrations() {
    const { eventId } = useParams()
    const { state } = useLocation()
    const { language } = useLanguage()
    const ar = language === 'ar'
    // الاسم بيوصل من زر "عرض المسجّلين"؛ لو فتحنا الرابط مباشرة نجيبه من الباك
    const [fetchedTitle, setFetchedTitle] = useState(null)
    useEffect(() => {
        if (state?.title) return undefined
        let cancelled = false
        adminEventRegistrationsService.show(eventId)
            .then((res) => { if (!cancelled) setFetchedTitle(res?.data?.title || null) })
            .catch(() => {})
        return () => { cancelled = true }
    }, [eventId, state?.title])
    const eventTitle = state?.title ?? fetchedTitle ?? (ar ? 'الفعالية' : 'Event')

    return (
        <>
            <AppPageHead title={ar ? 'تسجيلات الفعالية | EVENTIFY' : 'Event Registrations | EVENTIFY'} />
            <AdminMobileHeader />
            <div className="flex min-h-screen">
                <AdminSidebar />
                <main className="w-full flex-1 px-4 pt-6 pb-24 md:px-10 lg:pb-8">
                    <AdminTopbar title={ar ? 'المسجّلون في الفعالية' : 'Event Registrations'} />
                    <div className="mb-6 flex items-center gap-2 text-label-md">
                        <Link className="text-on-surface-variant hover:text-primary" to="/admin/events">
                            {ar ? 'مراجعة الفعاليات' : 'Review Events'}
                        </Link>
                        <span className="text-outline">/</span>
                        <span>{eventTitle}</span>
                    </div>
                    <EventRegistrationsSection eventId={eventId} />
                </main>
            </div>
        </>
    )
}
