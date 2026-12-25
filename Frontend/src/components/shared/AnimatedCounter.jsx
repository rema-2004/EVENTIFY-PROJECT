import { useState, useEffect, useRef } from 'react'
import { MOTION_CONFIG } from '../../motion/motionConfig'

export default function AnimatedCounter({
    value = 0,
    duration = 750,
    prefix = '',
    suffix = '',
    className = '',
}) {
    const target = typeof value === 'number' ? value : parseInt(value, 10) || 0
    const [displayVal, setDisplayVal] = useState(0)
    const [hasEntered, setHasEntered] = useState(false)
    const spanRef = useRef(null)
    const startValRef = useRef(0)
    const animFrameRef = useRef(null)

    useEffect(() => {
        const el = spanRef.current
        if (!el || typeof IntersectionObserver === 'undefined') {
            const id = requestAnimationFrame(() => setHasEntered(true))
            return () => cancelAnimationFrame(id)
        }
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((entry) => entry.isIntersecting)) {
                    setHasEntered(true)
                    observer.disconnect()
                }
            },
            { threshold: 0.15 },
        )
        observer.observe(el)
        return () => observer.disconnect()
    }, [])

    useEffect(() => {
        if (!hasEntered) return

        const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
        if (!MOTION_CONFIG.enabled || !MOTION_CONFIG.effects.countUp || reduced) {
            startValRef.current = target
            const id = requestAnimationFrame(() => setDisplayVal(target))
            return () => cancelAnimationFrame(id)
        }

        let startTime = null
        const from = startValRef.current
        const to = target

        if (from === to) {
            setDisplayVal(to)
            return
        }

        const step = (timestamp) => {
            if (!startTime) startTime = timestamp
            const elapsed = timestamp - startTime
            const progress = Math.min(elapsed / duration, 1)
            const ease = 1 - Math.pow(1 - progress, 3)
            const current = Math.round(from + (to - from) * ease)

            setDisplayVal(current)

            if (progress < 1) {
                animFrameRef.current = requestAnimationFrame(step)
            } else {
                startValRef.current = to
            }
        }

        animFrameRef.current = requestAnimationFrame(step)

        return () => {
            if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current)
        }
    }, [target, duration, hasEntered])

    return (
        <span ref={spanRef} className={className}>
            {prefix}{displayVal.toLocaleString()}{suffix}
        </span>
    )
}
