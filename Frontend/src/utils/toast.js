// A modal <dialog> sits in the browser's top layer, above any z-index, so a
// toast shown while one was open stayed hidden behind its backdrop. The stack
// is a popover: showing it again puts it in the top layer, above the dialog.
function raise(stack) {
    if (typeof stack.showPopover !== 'function') return
    if (stack.matches(':popover-open')) stack.hidePopover()
    stack.showPopover()
}

// duration (ms) is optional; most toasts stay 2.6s, long messages can ask for more.
export function toast(message, tone = 'success', duration = 2600) {
    let stack = document.getElementById('toast-stack')
    if (!stack) {
        stack = document.createElement('div')
        stack.id = 'toast-stack'
        stack.setAttribute('role', 'status')
        stack.setAttribute('aria-live', 'polite')
        stack.setAttribute('popover', 'manual')
        document.body.appendChild(stack)
    }

    const el = document.createElement('div')
    el.className = `toast toast-${tone}`
    const icon = document.createElement('span')
    icon.className = 'material-symbols-outlined'
    icon.setAttribute('aria-hidden', 'true')
    icon.style.cssText = 'font-size:18px;display:inline-flex;align-items:center;'
    icon.textContent = tone === 'error' ? 'cancel' : 'check_circle'
    const text = document.createElement('span')
    text.textContent = message
    el.append(icon, text)
    stack.appendChild(el)
    raise(stack)

    requestAnimationFrame(() => el.classList.add('is-visible'))
    setTimeout(() => {
        el.classList.remove('is-visible')
        setTimeout(() => {
            el.remove()
            if (!stack.children.length && stack.matches?.(':popover-open')) stack.hidePopover()
        }, 300)
    }, duration)
}

// Older plain-JS page scripts call window.EventifyUI.toast(...); point them here.
window.EventifyUI = window.EventifyUI || {}
window.EventifyUI.toast = toast
