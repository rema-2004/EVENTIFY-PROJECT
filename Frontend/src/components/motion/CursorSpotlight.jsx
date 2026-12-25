import { useEffect, useRef } from 'react'

/**
 * Effect 2: Clearly visible cursor spotlight using EVENTIFY accent hues.
 * Dark mode: crisp neon glow; Light mode: soft warm colored aura visible on white.
 */
export default function CursorSpotlight({ enabled = true, isDark = false }) {
    const spotRef = useRef(null)

    useEffect(() => {
        if (!enabled) return
        const el = spotRef.current
        if (!el) return

        let rafId = null
        let targetX = -999
        let targetY = -999

        const updatePosition = () => {
            rafId = null
            const glow = isDark
                ? `radial-gradient(460px circle at ${targetX}px ${targetY}px, rgba(255, 77, 46, 0.28), rgba(255, 139, 118, 0.11) 42%, transparent 72%)`
                : `radial-gradient(440px circle at ${targetX}px ${targetY}px, rgba(255, 77, 46, 0.18), rgba(255, 139, 118, 0.08) 44%, transparent 72%)`
            el.style.background = glow
        }

        const onPointerMove = (e) => {
            targetX = e.clientX
            targetY = e.clientY
            el.classList.add('is-active')
            if (!rafId) {
                rafId = requestAnimationFrame(updatePosition)
            }
        }

        const onMouseLeave = () => {
            el.classList.remove('is-active')
        }

        window.addEventListener('pointermove', onPointerMove, { passive: true })
        document.addEventListener('mouseleave', onMouseLeave)

        return () => {
            if (rafId) cancelAnimationFrame(rafId)
            window.removeEventListener('pointermove', onPointerMove)
            document.removeEventListener('mouseleave', onMouseLeave)
        }
    }, [enabled, isDark])

    if (!enabled) return null

    return <div ref={spotRef} className="ev-motion-spotlight-layer" aria-hidden="true" />
}
