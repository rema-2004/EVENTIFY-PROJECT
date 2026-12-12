import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AppPageHead from '../../components/app/AppPageHead'
import AdminSidebar, { AdminMobileHeader } from '../../components/admin/AdminSidebar'
import AdminTopbar from '../../components/admin/AdminTopbar'
import { useLanguage } from '../../hooks/useLanguage'
import {
    markAdminNotificationRead,
    markAllAdminNotificationsRead,
    useAdminNotifications,
} from '../../components/admin/adminNotifications'
import '../../styles/admin/admin.css'

const FILTERS = [
    { key: 'all', en: 'All', ar: 'الكل' },
    { key: 'unread', en: 'Unread', ar: 'غير المقروءة' },
    { key: 'verification', en: 'Verification', ar: 'التحقق' },
    { key: 'events', en: 'Events', ar: 'الفعاليات' },
    { key: 'users', en: 'Users', ar: 'المستخدمين' },
]

export default function AdminNotifications() {
    const { isRtl: ar } = useLanguage()
    const navigate = useNavigate()
    const { items, unreadCount } = useAdminNotifications()
    const [filter, setFilter] = useState('all')

    const visible = items.filter((n) =>
        filter === 'all' ? true : filter === 'unread' ? !n.isRead : n.kind === filter
    )

    const open = (n) => {
        markAdminNotificationRead(n.id)
        navigate(n.to)
    }

    return (
        <>
            <AppPageHead title={ar ? 'الإشعارات | EVENTIFY' : 'Notifications | EVENTIFY'} />
            <AdminMobileHeader />
            <div className="flex">
                <AdminSidebar />
                <main className="flex-1 w-full px-4 md:px-10 pt-6 pb-24 lg:pb-8">
                    <AdminTopbar title={{ en: 'Notifications', ar: 'الإشعارات' }} />

                    <div className="max-w-3xl">
                        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                            <div className="flex flex-wrap gap-2" role="group" aria-label={ar ? 'تصفية الإشعارات' : 'Filter notifications'}>
                                {FILTERS.map((f) => (
                                    <button
                                        key={f.key}
                                        type="button"
                                        aria-pressed={filter === f.key}
                                        onClick={() => setFilter(f.key)}
                                        className={`px-4 py-1.5 rounded-full text-sm font-semibold border transition-colors ${
                                            filter === f.key
                                                ? 'text-white border-transparent'
                                                : 'border-outline-variant text-on-surface-variant hover:border-[#FF4D2E] hover:text-[#FF4D2E]'
                                        }`}
                                        style={filter === f.key ? { background: '#FF4D2E' } : undefined}
                                    >
                                        {ar ? f.ar : f.en}{f.key === 'unread' && unreadCount > 0 && <span className="opacity-80"> ({unreadCount})</span>}
                                    </button>
                                ))}
                            </div>
                            <button
                                type="button"
                                onClick={markAllAdminNotificationsRead}
                                disabled={unreadCount === 0}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#FF4D2E]/30 hover:bg-[#FF4D2E]/10 text-sm font-semibold whitespace-nowrap transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                                style={{ color: '#FF4D2E' }}
                            >
                                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">done_all</span>
                                {ar ? 'تعليم الكل كمقروء' : 'Mark all as read'}
                            </button>
                        </div>

                        {visible.length === 0 && (
                            <div className="py-12 text-center rounded-xl border border-dashed border-outline-variant">
                                <span className="material-symbols-outlined text-4xl text-outline" aria-hidden="true">notifications_off</span>
                                <p className="text-on-surface-variant text-sm mt-2">
                                    {filter === 'all'
                                        ? (ar ? 'لا توجد إشعارات بعد.' : 'No notifications yet.')
                                        : (ar ? 'لا توجد إشعارات في هذا الفلتر.' : 'No notifications in this filter.')}
                                </p>
                            </div>
                        )}

                        <div className="flex flex-col gap-3">
                            {visible.map((n) => (
                                <button
                                    key={n.id}
                                    type="button"
                                    onClick={() => open(n)}
                                    className={`w-full text-start flex gap-4 p-4 rounded-xl border transition-all hover:-translate-y-0.5 hover:shadow-md ${
                                        n.isRead
                                            ? 'bg-surface-container-lowest border-outline-variant/50'
                                            : 'bg-[#FF4D2E]/[0.06] border-[#FF4D2E]/40 shadow-sm'
                                    }`}
                                >
                                    <span
                                        className="w-11 h-11 rounded-full flex items-center justify-center shrink-0"
                                        style={{ background: 'var(--surface-2)', color: 'var(--accent)' }}
                                    >
                                        <span className="material-symbols-outlined" aria-hidden="true">{n.icon}</span>
                                    </span>
                                    <span className="flex-1 min-w-0">
                                        <span className="flex items-center justify-end gap-2 mb-1 text-xs text-on-surface-variant">
                                            {ar ? n.time.ar : n.time.en}
                                            {!n.isRead && (
                                                <span className="w-2.5 h-2.5 rounded-full" style={{ background: '#FF4D2E' }}>
                                                    <span className="sr-only">{ar ? 'غير مقروء' : 'Unread'}</span>
                                                </span>
                                            )}
                                        </span>
                                        <span className={`block text-sm text-on-surface ${n.isRead ? '' : 'font-semibold'}`}>
                                            {ar ? n.text.ar : n.text.en}
                                        </span>
                                    </span>
                                </button>
                            ))}
                        </div>
                    </div>
                </main>
            </div>
        </>
    )
}
