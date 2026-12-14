import { useState, useRef, useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import AppLangToggle from './AppLangToggle'
import { useOnboarding } from '../../context/OnboardingContext'
import { useTheme } from '../../hooks/useTheme'
import { toast } from '../../utils/toast'
import { useAuth } from '../../hooks/useAuth'
import { notificationService, NOTIFICATIONS_CHANGED_EVENT } from '../../services/notificationService.js'
import { initialsAvatar } from '../../pages/app/studentApi.js'

const NAV_LINKS = [
    { to: '/app', label: 'Home', labelAr: 'الرئيسية' },
    { to: '/app/explore', label: 'Explore', labelAr: 'استكشاف' },
    { to: '/app/posts', label: 'Posts', labelAr: 'المنشورات' },
    { to: '/app/my-applications', label: 'My Applications', labelAr: 'طلباتي' },
    { to: '/app/notifications', label: 'Notifications', labelAr: 'الإشعارات' },
]

export default function AppNavbar() {
    const { pathname } = useLocation()
    const navigate = useNavigate()
    const { t, i18n } = useTranslation()
    const { isProfileComplete, userProfile } = useOnboarding()
    const { isDark, toggleTheme } = useTheme()
    const isAr = i18n.language === 'ar'
    const isProfilePage = pathname === '/app/profile'
    const { account, logout } = useAuth()
    const profileImage = account?.avatar || initialsAvatar(account?.name || userProfile?.fullName)
    const onNotificationsPage = pathname === '/app/notifications'

    // Unread notifications count (meta.unread_count of GET /notifications).
    const [unreadCount, setUnreadCount] = useState(0)
    useEffect(() => {
        if (!account?.id || !isProfileComplete) return undefined
        let alive = true
        const load = () => notificationService.list({ unread: 1 })
            .then((res) => { if (alive) setUnreadCount(res.meta?.unread_count ?? res.meta?.total ?? 0) })
            .catch(() => {})
        load()
        // The notifications page marks items as read: refresh the badge at once.
        window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, load)
        return () => {
            alive = false
            window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, load)
        }
    }, [account?.id, isProfileComplete, onNotificationsPage])

    const [dropdownOpen, setDropdownOpen] = useState(false)
    const dropdownRef = useRef(null)

    // Close dropdown on click outside
    useEffect(() => {
        const handleClickOutside = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setDropdownOpen(false)
            }
        }
        document.addEventListener('mousedown', handleClickOutside)
        return () => document.removeEventListener('mousedown', handleClickOutside)
    }, [])

    const isActive = (to) => {
        if (to === '/app') return pathname === '/app'
        return pathname.startsWith(to)
    }

    return (
        <nav className="fixed top-0 w-full z-50 glass-nav border-b border-slate-200/90 dark:border-white/10 shadow-[0_2px_12px_rgba(0,0,0,0.04)] dark:shadow-none h-16 flex items-center">
            <div className="flex justify-between items-center px-container-margin-mobile md:px-container-margin-desktop w-full max-w-[1280px] mx-auto">
                {/* Far Left: Eventify Logo */}
                <div className="flex items-center shrink-0">
                    <Link
                        className="flex items-center gap-2.5"
                        to="/app"
                        aria-label="EVENTIFY home"
                    >
                        <span
                            className="material-symbols-outlined text-[color:var(--accent)] text-3xl"
                            style={{ fontVariationSettings: '"FILL" 1' }}
                        >
                            hub
                        </span>
                        <span className="font-headline-md text-xl md:text-2xl font-black text-[color:var(--accent)] tracking-tight">
                            EVENTIFY
                        </span>
                    </Link>
                </div>

                {/* Center: Navigation Links (hidden on profile page where AppSidebar is present) */}
                {!isProfilePage && (
                    <div className="hidden md:flex gap-6 items-center">
                        {NAV_LINKS.map(({ to, label, labelAr }) => {
                            const active = isActive(to)
                            const isLocked = !isProfileComplete && to !== '/app'

                            if (isLocked) {
                                return (
                                    <button
                                        key={to}
                                        type="button"
                                        onClick={() => {
                                            toast(
                                                isAr
                                                    ? 'يرجى إكمال ملفك الشخصي أو رفع السيرة لفتح باقي الأقسام والتنقل'
                                                    : 'Please complete your profile to unlock navigation and opportunities',
                                                'warning'
                                            )
                                        }}
                                        className="flex items-center gap-1.5 text-sm font-medium text-slate-400 dark:text-gray-500 cursor-not-allowed opacity-60 hover:opacity-90 transition-opacity py-1 select-none"
                                        title={
                                            isAr
                                                ? 'مغلق حتى إكمال الملف الشخصي'
                                                : 'Locked until profile is completed'
                                        }
                                    >
                                        <span>{isAr ? labelAr : label}</span>
                                        <span className="material-symbols-outlined text-[14px] text-slate-400 dark:text-gray-500">
                                            lock
                                        </span>
                                    </button>
                                )
                            }

                            return (
                                <Link
                                    key={to}
                                    to={to}
                                    className={
                                        active
                                            ? 'text-sm font-bold text-[color:var(--accent)] border-b-2 border-[color:var(--accent)] pb-1 transition-all'
                                            : 'text-sm font-medium text-slate-600 hover:text-[color:var(--accent)] dark:text-gray-300 dark:hover:text-[color:var(--accent)] transition-colors'
                                    }
                                >
                                    {isAr ? labelAr : label}
                                    {to === '/app/notifications' && unreadCount > 0 && (
                                        <span className="ms-1 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[color:var(--accent)] text-white text-[10px] font-bold align-top">
                                            {unreadCount > 99 ? '99+' : unreadCount}
                                        </span>
                                    )}
                                </Link>
                            )
                        })}
                    </div>
                )}

                {/* Far Right: Utility Actions */}
                <div className="flex items-center gap-3 shrink-0">
                    {/* Rafeeq AI Robot Shortcut */}
                    <button
                        type="button"
                        onClick={() => {
                            if (!isProfileComplete) {
                                toast(
                                    isAr
                                        ? 'يرجى إكمال ملفك الشخصي أو رفع السيرة لفتح رفيق AI'
                                        : 'Please complete your profile to unlock Rafeeq AI',
                                    'warning',
                                )
                                return
                            }
                            navigate('/app/rafeeq')
                        }}
                        className={`rfq-nav-bot rfq-nav-bot--labeled cursor-pointer ${!isProfileComplete ? 'opacity-65' : ''}`}
                        title={isAr ? 'رفيق AI' : 'Rafeeq AI'}
                        aria-label={isAr ? 'فتح مساعد رفيق الذكي' : 'Open Rafeeq AI assistant'}
                    >
                        <svg
                            viewBox="0 0 24 24"
                            className="w-[21px] h-[21px]"
                            fill="none"
                            xmlns="http://www.w3.org/2000/svg"
                            aria-hidden="true"
                        >
                            <path d="M12 2.5V5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                            <circle cx="12" cy="2" r="1.25" fill="currentColor" />
                            <rect x="4.5" y="6" width="15" height="12" rx="4.5" stroke="currentColor" strokeWidth="1.8" fill="rgba(255,255,255,0.12)" />
                            <path d="M2.5 11V13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                            <path d="M21.5 11V13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                            <circle cx="9.25" cy="11.5" r="1.25" fill="currentColor" />
                            <circle cx="14.75" cy="11.5" r="1.25" fill="currentColor" />
                            <path d="M9.5 14.8C10.2 15.4 13.8 15.4 14.5 14.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                        </svg>
                        <span className="rfq-nav-bot__label">{isAr ? 'رفيق' : 'Rafeeq'}</span>
                    </button>

                    {/* Language toggle */}
                    <AppLangToggle />

                    {/* Theme toggle */}
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation()
                            toggleTheme()
                        }}
                        className="theme-toggle w-9 h-9 rounded-full flex items-center justify-center text-slate-700 hover:text-primary hover:bg-slate-100 dark:text-gray-200 dark:hover:text-white dark:hover:bg-white/10 transition-colors border border-slate-200/80 dark:border-white/10 cursor-pointer shadow-sm"
                        title={t('nav.toggleTheme')}
                        aria-label={t('nav.toggleTheme')}
                    >
                        {isDark ? (
                            <i className="fa-solid fa-sun text-[15px] text-amber-400"></i>
                        ) : (
                            <i className="fa-solid fa-moon text-[15px] text-slate-700"></i>
                        )}
                    </button>

                    {/* User Avatar with Dropdown Menu */}
                    <div className="relative" ref={dropdownRef}>
                        <button
                            type="button"
                            onClick={() => setDropdownOpen((prev) => !prev)}
                            className="relative h-10 w-10 rounded-full overflow-visible block focus:outline-none cursor-pointer group"
                            aria-expanded={dropdownOpen}
                            aria-label={isAr ? 'قائمة الحساب' : 'User account menu'}
                        >
                            <div className={`h-10 w-10 rounded-full overflow-hidden border-2 transition-all ${!isProfileComplete
                                    ? 'border-[color:var(--accent)]/80 ring-2 ring-[color:var(--accent)]/20'
                                    : 'border-slate-200 dark:border-white/20'
                                }`}>
                                <img
                                    className="w-full h-full object-cover"
                                    alt={isAr ? 'الملف الشخصي' : 'Profile'}
                                    src={profileImage}
                                />
                            </div>
                            {!isProfileComplete && (
                                <span
                                    className="absolute -bottom-0.5 -end-0.5 w-4 h-4 bg-[color:var(--accent)] text-white rounded-full flex items-center justify-center border-2 border-white dark:border-slate-900 shadow-sm"
                                    title={isAr ? 'الملف غير مكتمل' : 'Incomplete profile'}
                                >
                                    <i className="fa-solid fa-lock text-[8px]"></i>
                                </span>
                            )}
                        </button>

                        {/* Dropdown Menu */}
                        {dropdownOpen && (
                            <div
                                className={`absolute top-full mt-2.5 ${isAr ? 'left-0' : 'right-0'} w-64 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 shadow-2xl p-3 z-50 transition-all fade-in-up`}
                                dir={isAr ? 'rtl' : 'ltr'}
                            >
                                {/* Current User Info */}
                                <div className="px-3 py-2 border-b border-slate-100 dark:border-white/10">
                                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                        {account?.name || userProfile?.fullName || (isAr ? 'مشارك جديد' : 'New participant')}
                                    </p>
                                    <p className="text-xs text-slate-500 dark:text-gray-400 truncate mt-0.5">
                                        {account?.email || userProfile?.email || ''}
                                    </p>

                                </div>

                                {/* Profile Link */}
                                {isProfileComplete && (
                                    <div className="py-1 border-b border-slate-100 dark:border-white/10">
                                        <Link
                                            to="/app/profile"
                                            onClick={() => setDropdownOpen(false)}
                                            className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-gray-200 hover:bg-slate-50 dark:hover:bg-white/5 rounded-xl transition-colors"
                                        >
                                            <i className="fa-regular fa-user text-[13px] text-slate-500"></i>
                                            <span>{isAr ? 'الملف الشخصي' : 'My Profile'}</span>
                                        </Link>
                                    </div>
                                )}

                                {/* Sign Out Button */}
                                <div className="pt-1.5">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setDropdownOpen(false)
                                            logout()
                                            navigate('/auth/login')
                                        }}
                                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-xl transition-colors text-start"
                                    >
                                        <i className="fa-solid fa-arrow-right-from-bracket text-[13px]"></i>
                                        <span>{isAr ? 'تسجيل الخروج' : 'Sign Out'}</span>
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </nav>
    )
}
