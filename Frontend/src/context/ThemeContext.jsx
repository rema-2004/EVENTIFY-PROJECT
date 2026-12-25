import { useCallback, useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { ThemeContext } from './theme-context'
import { MOTION_CONFIG } from '../motion/motionConfig'

// Both keys have historically been used across the static pages; keep them
// in sync so a preference saved by either code path still applies.
const LEGACY_KEY = 'eventify-theme'
const KEY = 'theme'

function readInitialTheme() {
    if (typeof window === 'undefined') return 'light'
    const saved = window.localStorage.getItem(KEY) || window.localStorage.getItem(LEGACY_KEY)
    if (saved === 'dark' || saved === 'light') return saved
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function applyThemeToDocument(theme) {
    const root = document.documentElement
    const isDark = theme === 'dark'
    root.classList.toggle('dark', isDark)
    root.classList.toggle('light', !isDark)
    if (isDark) root.setAttribute('data-theme', 'dark')
    else root.removeAttribute('data-theme')

    document.body.style.setProperty('background-color', `var(--bgp-page, ${isDark ? '#0b0c0e' : '#fafaf8'})`, 'important')
    document.body.style.setProperty('color', isDark ? '#fafaf8' : '#0b0c0e', 'important')
}

// Profile page background preset ('default' keeps the original neutral surfaces).
export const BACKGROUNDS = ['default', 'sky', 'mint', 'lavender', 'rose']
const BG_KEY = 'eventify-bg'

function readInitialBg() {
    if (typeof window === 'undefined') return 'default'
    const saved = window.localStorage.getItem(BG_KEY)
    return BACKGROUNDS.includes(saved) ? saved : 'default'
}

export function ThemeProvider({ children }) {
    const [theme, setThemeState] = useState(readInitialTheme)
    const [bg, setBgState] = useState(readInitialBg)
    const setBg = useCallback((next) => {
        if (!BACKGROUNDS.includes(next)) return
        setBgState(next)
        window.localStorage.setItem(BG_KEY, next)
    }, [])

    useEffect(() => {
        applyThemeToDocument(theme)
        window.localStorage.setItem(KEY, theme)
        window.localStorage.setItem(LEGACY_KEY, theme)
    }, [theme])

    const setTheme = useCallback((next) => setThemeState(next), [])
    const toggleTheme = useCallback((origin) => {
        const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
        const canCircularReveal = (
            typeof document !== 'undefined'
            && typeof document.startViewTransition === 'function'
            && MOTION_CONFIG.enabled
            && MOTION_CONFIG.effects.themeCircularReveal
            && !reduced
        )

        const switchState = () => {
            setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'))
        }

        if (!canCircularReveal) {
            if (typeof document !== 'undefined') {
                document.documentElement.classList.add('ev-theme-fade-fallback')
                window.setTimeout(() => document.documentElement.classList.remove('ev-theme-fade-fallback'), 360)
            }
            switchState()
            return
        }

        const x = typeof origin?.clientX === 'number' ? origin.clientX : window.innerWidth * 0.5
        const y = typeof origin?.clientY === 'number' ? origin.clientY : 40
        const maxRadius = Math.hypot(
            Math.max(x, window.innerWidth - x),
            Math.max(y, window.innerHeight - y),
        )

        const root = document.documentElement
        root.style.setProperty('--vt-x', `${x}px`)
        root.style.setProperty('--vt-y', `${y}px`)
        root.style.setProperty('--vt-r', `${maxRadius}px`)

        const transition = document.startViewTransition(() => {
            flushSync(switchState)
        })
        transition.finished.finally(() => {
            root.style.removeProperty('--vt-x')
            root.style.removeProperty('--vt-y')
            root.style.removeProperty('--vt-r')
        }).catch(() => {})
    }, [])

    // Delegated listener so any element with the ".theme-toggle" class works without
    // per-instance wiring — mirrors the original theme.js click-delegation pattern.
    useEffect(() => {
        const handler = (e) => {
            if (e.target?.closest('.theme-toggle')) {
                toggleTheme({ clientX: e.clientX, clientY: e.clientY })
            }
        }
        document.body.addEventListener('click', handler)
        return () => document.body.removeEventListener('click', handler)
    }, [toggleTheme])

    return (
        <ThemeContext.Provider value={{ theme, isDark: theme === 'dark', toggleTheme, setTheme, bg, setBg }}>
            {children}
        </ThemeContext.Provider>
    )
}
