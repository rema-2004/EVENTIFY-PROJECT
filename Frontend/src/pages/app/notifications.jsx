import { motion } from 'framer-motion'
import AppLangToggle from '../../components/app/AppLangToggle'
import AppFooter from '../../components/app/AppFooter'
import AppPageHead from '../../components/app/AppPageHead'
import { MotionEmptyState } from '../../components/shared/MotionPrimitives'
import { Link, useNavigate } from 'react-router-dom'
import { useLanguage } from '../../hooks/useLanguage'
import { useNotificationFeed } from '../../hooks/useNotificationFeed.js'
import { relativeTime, opportunityUrl, apiErrorMessage, toastApiError } from './studentApi.js'
import { notificationText } from '../../utils/notificationText.js'

// How each notification "kind" sent by the API looks on this page.
const KIND_LOOK = {
    team_join_request: {
        category: 'team', icon: 'group_add', iconColor: 'text-primary', iconBg: 'bg-primary/10', iconBorder: 'border-primary/20',
        accent: 'var(--accent)', badge: { en: 'Join Request', ar: 'طلب انضمام' }, badgeColor: 'text-primary',
        action: { en: 'View request', ar: 'عرض الطلب' }, target: 'team',
    },
    team_invitation: {
        category: 'team', icon: 'mail', iconColor: 'text-primary', iconBg: 'bg-primary/10', iconBorder: 'border-primary/20',
        accent: 'var(--accent)', badge: { en: 'Team Invitation', ar: 'دعوة فريق' }, badgeColor: 'text-primary',
        action: { en: 'View invitation', ar: 'عرض الدعوة' }, target: 'invitations',
    },
    team_invitation_cancelled: {
        category: 'team', icon: 'cancel_schedule_send', iconColor: 'text-error', iconBg: 'bg-error/10', iconBorder: 'border-error/20',
        accent: 'var(--accent)', badge: { en: 'Team Invitation', ar: 'دعوة فريق' }, badgeColor: 'text-error', target: 'none',
    },
    team_invitation_accepted: {
        category: 'team', icon: 'how_to_reg', iconColor: 'text-primary', iconBg: 'bg-primary/10', iconBorder: 'border-primary/20',
        accent: 'var(--accent)', badge: { en: 'Team Update', ar: 'تحديث الفريق' }, badgeColor: 'text-primary',
        action: { en: 'View team dashboard', ar: 'عرض لوحة الفريق' }, target: 'team',
    },
    team_invitation_rejected: {
        category: 'team', icon: 'person_remove', iconColor: 'text-error', iconBg: 'bg-error/10', iconBorder: 'border-error/20',
        accent: 'var(--accent)', badge: { en: 'Team Update', ar: 'تحديث الفريق' }, badgeColor: 'text-error',
        action: { en: 'View team dashboard', ar: 'عرض لوحة الفريق' }, target: 'team',
    },
    team_join_approved: {
        category: 'team', icon: 'how_to_reg', iconColor: 'text-primary', iconBg: 'bg-primary/10', iconBorder: 'border-primary/20',
        accent: 'var(--accent)', badge: { en: 'Team Update', ar: 'تحديث الفريق' }, badgeColor: 'text-primary',
        action: { en: 'View team dashboard', ar: 'عرض لوحة الفريق' }, target: 'team',
    },
    team_join_rejected: {
        category: 'team', icon: 'person_remove', iconColor: 'text-error', iconBg: 'bg-error/10', iconBorder: 'border-error/20',
        accent: 'var(--accent)', badge: { en: 'Team Update', ar: 'تحديث الفريق' }, badgeColor: 'text-error', target: 'applications',
    },
    team_leader_changed: {
        category: 'team', icon: 'groups', iconColor: 'text-primary', iconBg: 'bg-primary/10', iconBorder: 'border-primary/20',
        accent: 'var(--accent)', badge: { en: 'Team Update', ar: 'تحديث الفريق' }, badgeColor: 'text-primary',
        action: { en: 'View team dashboard', ar: 'عرض لوحة الفريق' }, target: 'team',
    },
    team_member_joined: {
        category: 'team', icon: 'group_add', iconColor: 'text-primary', iconBg: 'bg-primary/10', iconBorder: 'border-primary/20',
        accent: 'var(--accent)', badge: { en: 'Team Update', ar: 'تحديث الفريق' }, badgeColor: 'text-primary',
        action: { en: 'View team dashboard', ar: 'عرض لوحة الفريق' }, target: 'team',
    },
    team_member_left: {
        category: 'team', icon: 'person_remove', iconColor: 'text-error', iconBg: 'bg-error/10', iconBorder: 'border-error/20',
        accent: 'var(--accent)', badge: { en: 'Team Update', ar: 'تحديث الفريق' }, badgeColor: 'text-error',
        action: { en: 'View team dashboard', ar: 'عرض لوحة الفريق' }, target: 'team',
    },
    team_below_minimum: {
        category: 'team', icon: 'warning', iconColor: 'text-error', iconBg: 'bg-error/10', iconBorder: 'border-error/20',
        accent: 'bg-error', badge: { en: 'Team Update', ar: 'تحديث الفريق' }, badgeColor: 'text-error',
        action: { en: 'View team dashboard', ar: 'عرض لوحة الفريق' }, target: 'team',
    },
    team_cancelled: {
        category: 'application', icon: 'cancel', iconColor: 'text-error', iconBg: 'bg-error/10', iconBorder: 'border-error/20',
        accent: 'bg-error', badge: { en: 'Application Update', ar: 'تحديث طلب' }, badgeColor: 'text-error', target: 'applications',
    },
    team_approved: {
        category: 'application', icon: 'check_circle', iconColor: 'text-primary', iconBg: 'bg-primary/10', iconBorder: 'border-primary/20',
        accent: null, badge: { en: 'Application Update', ar: 'تحديث طلب' }, badgeColor: 'text-primary', target: 'team',
    },
    team_rejected: {
        category: 'application', icon: 'cancel', iconColor: 'text-error', iconBg: 'bg-error/10', iconBorder: 'border-error/20',
        accent: 'bg-error', badge: { en: 'Application Update', ar: 'تحديث طلب' }, badgeColor: 'text-error', target: 'team',
    },
    registration_submitted: {
        category: 'application', icon: 'hourglass_top', iconColor: 'text-primary', iconBg: 'bg-primary/10', iconBorder: 'border-primary/20',
        accent: null, badge: { en: 'Application Update', ar: 'تحديث طلب' }, badgeColor: 'text-primary', target: 'applications',
    },
    registration_approved: {
        category: 'application', icon: 'check_circle', iconColor: 'text-primary', iconBg: 'bg-primary/10', iconBorder: 'border-primary/20',
        accent: null, badge: { en: 'Application Update', ar: 'تحديث طلب' }, badgeColor: 'text-primary', target: 'applications',
    },
    registration_rejected: {
        category: 'application', icon: 'cancel', iconColor: 'text-error', iconBg: 'bg-error/10', iconBorder: 'border-error/20',
        accent: 'bg-error', badge: { en: 'Application Update', ar: 'تحديث طلب' }, badgeColor: 'text-error', target: 'applications',
    },
    event_updated: {
        category: 'deadline', icon: 'event', iconColor: 'text-error', iconBg: 'bg-error/10', iconBorder: 'border-error/20',
        accent: 'bg-error', badge: { en: 'Event Update', ar: 'تحديث فعالية' }, badgeColor: 'text-error', target: 'event',
    },
    // The organizer called the event off during registration; the event is deleted right
    // after, so the card has no page to open (target 'none').
    event_cancelled: {
        category: 'application', icon: 'event_busy', iconColor: 'text-error', iconBg: 'bg-error/10', iconBorder: 'border-error/20',
        accent: 'bg-error', badge: { en: 'Event Cancelled', ar: 'إلغاء فعالية' }, badgeColor: 'text-error', target: 'none',
    },
    // The kind the API actually sends when the organization deletes a published event.
    cancelled_event: {
        category: 'application', icon: 'event_busy', iconColor: 'text-error', iconBg: 'bg-error/10', iconBorder: 'border-error/20',
        accent: 'bg-error', badge: { en: 'Event Cancelled', ar: 'إلغاء فعالية' }, badgeColor: 'text-error', target: 'none',
    },
    // A day before an event the student was accepted in.
    event_reminder: {
        category: 'deadline', icon: 'alarm', iconColor: 'text-primary', iconBg: 'bg-primary/10', iconBorder: 'border-primary/20',
        accent: 'var(--accent)', badge: { en: 'Event Reminder', ar: 'تذكير بموعد' }, badgeColor: 'text-primary',
        action: { en: 'View event', ar: 'عرض الفعالية' }, target: 'event',
    },
    // An organization the student registered with published a post.
    new_post: {
        category: null, icon: 'campaign', iconColor: 'text-primary', iconBg: 'bg-primary/10', iconBorder: 'border-primary/20',
        accent: null, badge: { en: 'New Post', ar: 'منشور جديد' }, badgeColor: 'text-primary',
        action: { en: 'View post', ar: 'عرض المنشور' }, target: 'post',
    },
}
const DEFAULT_LOOK = {
    category: null, icon: 'notifications', iconColor: 'text-primary', iconBg: 'bg-primary/10', iconBorder: 'border-primary/20',
    accent: null, badge: null, badgeColor: null, target: 'applications',
}

// The English sentence from the API ends with "Reason: …"; the reason is already
// shown on its own line under it, so it is cut from the sentence.
function withoutReason(text, reason) {
    if (!reason) return text
    const tail = ` Reason: ${reason}`
    return text.endsWith(tail) ? text.slice(0, -tail.length) : text
}

// API notification -> the card shape this page renders.
function toNotif(n) {
    const look = KIND_LOOK[n.kind] || DEFAULT_LOOK
    const data = n.data && !Array.isArray(n.data) ? n.data : {}
    const to = look.target === 'team' && data.team_id
        ? `/app/team-dashboard?team=${data.team_id}`
        : look.target === 'event' && data.event_slug
        ? opportunityUrl(data.event_slug)
        : look.target === 'post' && data.post_id
        ? `/app/posts?post=${encodeURIComponent(data.post_id)}`
        : look.target === 'post'
        ? '/app/posts'
        : look.target === 'invitations'
        ? `/app/my-applications?tab=pending${data.invitation_id ? `&invitation=${data.invitation_id}` : ''}`
        : look.target === 'none'
        ? null
        : '/app/my-applications'
    return {
        id: n.id,
        raw: n,
        status: n.is_read ? 'read' : 'unread',
        unread: !n.is_read,
        category: look.category,
        to,
        icon: look.icon,
        iconColor: look.iconColor,
        iconBg: look.iconBg,
        iconBorder: look.iconBorder,
        accent: look.accent,
        badge: look.badge,
        badgeColor: look.badgeColor,
        createdAt: n.created_at,
        bodyJsx: (ar, unread) => (
            <>
                <p className={`font-body-md text-body-md text-on-surface ${unread ? 'font-semibold' : ''}`}>{withoutReason(notificationText(n, ar), data.reason)}</p>
                {data.reason && (
                    // dir="auto": a reason written in English keeps its own direction inside the Arabic page.
                    <p dir="auto" className="text-on-surface-variant text-label-md line-clamp-2 mt-1">"{data.reason}"</p>
                )}
            </>
        ),
        tags: [],
        action: look.action ? { label: look.action, to, state: data.team_id ? { teamId: data.team_id } : undefined } : null,
    }
}

// Each tab is its own API request (GET /notifications?unread=1 / ?kind=…),
// the kinds of a tab come from KIND_LOOK's categories.
const kindsOf = (category) => Object.keys(KIND_LOOK).filter((k) => KIND_LOOK[k].category === category)

const TABS = [
    { key: 'all',          label: { en: 'All',          ar: 'الكل' },     params: {} },
    { key: 'unread',       label: { en: 'Unread',       ar: 'الجديدة' },  params: { unread: true } },
    { key: 'applications', label: { en: 'Applications', ar: 'الطلبات' },  params: { kind: kindsOf('application') } },
    { key: 'deadlines',    label: { en: 'Deadlines',    ar: 'المواعيد' }, params: { kind: kindsOf('deadline') } },
    { key: 'teams',        label: { en: 'Teams',        ar: 'الفرق' },    params: { kind: kindsOf('team') } },
]

export default function Notifications() {
    const { language } = useLanguage()
    const ar = language === 'ar'
    const navigate = useNavigate()

    const feed = useNotificationFeed({ filters: TABS })
    const filter = feed.active
    const setFilter = feed.setActive
    const NOTIFS = feed.items.map(toNotif)
    const loading = feed.loading
    const loadError = feed.error ? apiErrorMessage(feed.error, ar) : ''

    const markRead = (n) => {
        if (!n.unread) return
        feed.markRead(n.raw).catch(() => {})
    }

    const openNotif = (n, to, state) => {
        markRead(n)
        if (to) navigate(to, { state })
    }

    const markAllRead = async () => {
        try {
            await feed.markAll()
        } catch (err) {
            toastApiError(err, ar)
        }
    }

    // The API already filtered the list of the active tab.
    const visible = () => true

    return (
        <>
            <AppPageHead title={ar ? 'الإشعارات | EVENTIFY' : 'Notifications | EVENTIFY'} />

            <div dir={ar ? 'rtl' : 'ltr'}>
                {/* Header */}
                <header className="sticky top-0 w-full z-50 glass-nav border-b border-outline-variant/30 shadow-sm flex items-center justify-between px-4 sm:px-6 h-16">
                    <div className={`flex items-center gap-1 sm:gap-4`}>
                        <Link
                            className="material-symbols-outlined p-2 active:scale-95 transition-transform"
                            style={{ color: 'var(--accent)', fontVariationSettings: '"FILL" 0' }}
                            to="/app"
                        >
                            {ar ? 'arrow_forward' : 'arrow_back'}
                        </Link>
                        <h1 className="font-headline-lg text-headline-lg text-on-surface whitespace-nowrap">
                            {ar ? 'الإشعارات' : 'Notifications'}
                        </h1>
                    </div>
<div className="flex items-center gap-1 sm:gap-2">
<AppLangToggle />
                    <button
                        type="button"
                        className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-full border border-[color:var(--accent)]/30 hover:bg-[color:var(--accent)]/10 text-xs sm:text-sm font-semibold whitespace-nowrap active:scale-95 transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                        style={{ color: 'var(--accent)' }}
                        title={ar ? 'تعليم الكل كمقروء' : 'Mark all as read'}
                        aria-label={ar ? 'تعليم الكل كمقروء' : 'Mark all as read'}
                        disabled={feed.unreadCount === 0}
                        onClick={markAllRead}
                    >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">done_all</span>
                        <span className="hidden sm:inline">{ar ? 'تعليم الكل كمقروء' : 'Mark all as read'}</span>
                        <span className="sm:hidden">{ar ? 'قراءة الكل' : 'Read all'}</span>
                    </button>
                    <Link
                        className="material-symbols-outlined p-2 active:scale-95 transition-transform"
                        style={{ color: 'var(--accent)' }}
                        to="/app/profile"
                    >
                        settings
                    </Link>
</div>
                </header>

                <main className="max-w-[840px] mx-auto pb-40 px-4 sm:px-6">
                    {/* Filter Tabs */}
                    <section className="pt-4 pb-5">
                        <div className={`flex gap-3 overflow-x-auto py-1`} role="group" aria-label={ar ? 'تصفية الإشعارات' : 'Filter notifications'}>
                            {TABS.map(({ key, label }) => {
                                const isActive = filter === key
                                return (
                                    <button
                                        key={key}
                                        type="button"
                                        className={`relative flex-shrink-0 px-5 py-2 rounded-full font-label-md text-label-md transition-colors ${
                                            isActive
                                                ? 'text-white'
                                                : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                                        }`}
                                        aria-pressed={isActive}
                                        onClick={() => setFilter(key)}
                                    >
                                        {isActive && (
                                            <motion.span
                                                layoutId="notifications-filter-pill"
                                                transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                                                className="absolute inset-0 rounded-full z-0"
                                                style={{ backgroundColor: 'var(--accent)', boxShadow: '0 2px 8px rgb(var(--accent-rgb)/.25)' }}
                                            />
                                        )}
                                        <span className="relative z-10">{ar ? label.ar : label.en}</span>
                                    </button>
                                )
                            })}
                        </div>
                    </section>

                    {/* Notification Cards */}
                    <div key={filter} className="flex flex-col gap-4 fade-in">
                        {NOTIFS.filter(visible).map((n, idx) => {
                            return (
                                <div
                                    key={n.id}
                                    className={`group relative p-5 rounded-xl border flex gap-4 cursor-pointer row-animated hover:-translate-y-0.5 hover:shadow-md transition-all duration-200 overflow-hidden ${
                                        n.unread
                                            ? 'bg-[color:var(--accent)]/[0.06] border-[color:var(--accent)]/40 shadow-sm'
                                            : 'bg-surface-container-lowest border-outline-variant/50'
                                    }`}
                                    style={{ '--stagger-idx': idx }}
                                    onClick={() => openNotif(n, n.action?.to || n.to, n.action?.state)}
                                >
                                    <div className={`shrink-0 w-12 h-12 rounded-full flex items-center justify-center border ${n.iconBg} ${n.iconBorder}`}>
                                        <span className={`material-symbols-outlined ${n.iconColor}`} style={{ fontVariationSettings: '"FILL" 1' }}>{n.icon}</span>
                                    </div>
                                    <div className="flex-1 flex flex-col gap-1 min-w-0">
                                        <div className={`flex justify-between items-start`}>
                                            {n.badge && (
                                                <span className={`font-label-sm text-label-sm uppercase tracking-wider ${n.badgeColor}`}>
                                                    {ar ? n.badge.ar : n.badge.en}
                                                </span>
                                            )}
                                            <div className={`flex items-center gap-2`}>
                                                <span className="text-on-surface-variant font-label-sm text-label-sm">{relativeTime(n.createdAt, ar)}</span>
                                                {n.unread && (
                                                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: 'var(--accent)' }}>
                                                        <span className="sr-only">{ar ? 'غير مقروء' : 'Unread'}</span>
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        {n.bodyJsx && n.bodyJsx(ar, n.unread)}
                                        {n.tags.length > 0 && (
                                            <div className={`mt-2 flex gap-2 flex-wrap`}>
                                                {n.tags.map((tag, i) => (
                                                    <span key={i} className={`px-3 py-1 rounded-full text-label-sm font-label-sm ${tag.cls}`}>
                                                        {ar ? tag.label.ar : tag.label.en}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                        {n.action && (
                                            <div className={`mt-3 flex`}>
                                                <button
                                                    className="px-6 py-2 rounded-full font-label-md text-label-md active:scale-95 transition-transform"
                                                    style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
                                                    onClick={(e) => { e.stopPropagation(); openNotif(n, n.action.to, n.action.state) }}
                                                >
                                                    {ar ? n.action.label.ar : n.action.label.en}
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                    {n.accent && (
                                        <div
                                            className={`absolute ${ar ? 'right-0' : 'left-0'} top-0 bottom-0 w-1 ${n.accent.startsWith('#') ? '' : n.accent} ${ar ? 'rounded-r-xl' : 'rounded-l-xl'}`}
                                            style={n.accent.startsWith('#') ? { backgroundColor: n.accent } : {}}
                                        />
                                    )}
                                </div>
                            )
                        })}

                        {loading && (
                            <p className="text-center text-on-surface-variant py-10 font-body-md text-body-md">
                                <span className="material-symbols-outlined animate-spin">progress_activity</span>
                            </p>
                        )}

                        {!loading && loadError && (
                            <p className="text-center text-error py-10 font-body-md text-body-md">{loadError}</p>
                        )}

                        {!loading && !loadError && feed.hasMore && (
                            <div className="flex justify-center pt-2">
                                <button
                                    type="button"
                                    className="px-6 py-2 rounded-full font-label-md text-label-md border border-outline-variant text-on-surface-variant hover:border-[color:var(--accent)] hover:text-[color:var(--accent)] transition-colors disabled:opacity-50"
                                    disabled={feed.loadingMore}
                                    onClick={() => feed.loadMore().catch((err) => toastApiError(err, ar))}
                                >
                                    {feed.loadingMore ? (ar ? 'جارٍ التحميل...' : 'Loading...') : (ar ? 'عرض المزيد' : 'Load more')}
                                </button>
                            </div>
                        )}

                        {!loading && !loadError && NOTIFS.filter(visible).length === 0 && (
                            <MotionEmptyState className="py-12 flex flex-col items-center justify-center text-center gap-3">
                                <motion.span
                                    animate={{ y: [0, -5, 0] }}
                                    transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
                                    className="material-symbols-outlined text-5xl text-outline"
                                >notifications_off</motion.span>
                                <p className="text-on-surface-variant font-body-md text-body-md">
                                    {ar ? 'لا توجد إشعارات في هذا الفلتر.' : 'No notifications in this filter.'}
                                </p>
                            </MotionEmptyState>
                        )}
                    </div>
                </main>
                <AppFooter />
            </div>
        </>
    )
}
