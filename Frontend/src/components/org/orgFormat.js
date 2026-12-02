// Small display helpers shared by the organization topbar, sidebar and pages.
import { APP_TIME_ZONE, ammanYear } from '../../utils/dateTime'

export function orgInitials(name) {
    const words = String(name || '').trim().split(/\s+/).filter(Boolean)
    if (!words.length) return '··'
    return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0]).toUpperCase()
}

// "Verified organizer since 2024" / pending / rejected line under the name.
export function orgStatusLine(account, ar = false) {
    if (!account) return ''
    if (account.status === 'approved') {
        const at = account.verified_at || account.joined_at
        const year = at ? ammanYear(at) : ''
        if (ar) return year ? `منظمة موثقة منذ ${year}` : 'منظمة موثقة'
        return year ? `Verified organizer since ${year}` : 'Verified organizer'
    }
    if (account.status === 'pending') return ar ? 'بانتظار التوثيق' : 'Pending verification'
    if (account.status === 'rejected') return ar ? 'طلب التوثيق مرفوض' : 'Verification rejected'
    if (account.status === 'suspended') return ar ? 'الحساب موقوف' : 'Account suspended'
    return ''
}

export function timeAgo(iso, ar = false) {
    if (!iso) return ''
    const diff = Math.max(0, Date.now() - new Date(iso).getTime())
    const min = Math.floor(diff / 60000)
    const hr = Math.floor(min / 60)
    const day = Math.floor(hr / 24)
    if (ar) {
        if (min < 1) return 'الآن'
        if (min < 60) return `منذ ${min} دقيقة`
        if (hr < 24) return `منذ ${hr} ساعة`
        if (day === 1) return 'أمس'
        if (day < 30) return `منذ ${day} يوم`
        return new Date(iso).toLocaleDateString('ar', { timeZone: APP_TIME_ZONE })
    }
    if (min < 1) return 'Just now'
    if (min < 60) return `${min} minute${min === 1 ? '' : 's'} ago`
    if (hr < 24) return `${hr} hour${hr === 1 ? '' : 's'} ago`
    if (day === 1) return 'Yesterday'
    if (day < 30) return `${day} days ago`
    return new Date(iso).toLocaleDateString('en-US', { timeZone: APP_TIME_ZONE, month: 'short', day: 'numeric', year: 'numeric' })
}
