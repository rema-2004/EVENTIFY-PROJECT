import { toast as sonnerToast } from 'sonner'

/**
 * Unified animated toast notification powered by Sonner.
 * Keeps full backward compatibility with (message, tone, duration) and window.EventifyUI.toast.
 */
export function toast(message, tone = 'success', duration = 2800) {
    if (!message) return
    const opts = { duration }
    if (tone === 'error') {
        sonnerToast.error(message, opts)
    } else if (tone === 'info' || tone === 'warning') {
        sonnerToast(message, opts)
    } else {
        sonnerToast.success(message, opts)
    }
}

// Older plain-JS page scripts call window.EventifyUI.toast(...); point them here.
if (typeof window !== 'undefined') {
    window.EventifyUI = window.EventifyUI || {}
    window.EventifyUI.toast = toast
}
