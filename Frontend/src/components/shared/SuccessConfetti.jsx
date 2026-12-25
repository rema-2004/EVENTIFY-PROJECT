import { useEffect, useRef } from 'react'

const COLORS = ['#ff4d2e', '#ff8b76', '#e23b1c', '#10b981', '#f59e0b', '#38bdf8', '#a855f7']

/**
 * Lightweight Canvas confetti burst used on registration success without external animation libraries.
 */
export default function SuccessConfetti() {
    const canvasRef = useRef(null)

    useEffect(() => {
        if (typeof window === 'undefined') return
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
        const canvas = canvasRef.current
        if (!canvas) return
        const ctx = canvas.getContext('2d')
        if (!ctx) return

        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        const w = window.innerWidth
        const h = window.innerHeight
        canvas.width = Math.floor(w * dpr)
        canvas.height = Math.floor(h * dpr)
        canvas.style.width = `${w}px`
        canvas.style.height = `${h}px`
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

        const pieces = Array.from({ length: 75 }, (_, i) => {
            const fromLeft = i % 2 === 0
            return {
                x: fromLeft ? w * 0.2 : w * 0.8,
                y: h * 0.35,
                vx: (fromLeft ? 1 : -1) * (2 + Math.random() * 5.5) + (Math.random() - 0.5) * 4,
                vy: -(4 + Math.random() * 6.5),
                w: 6 + Math.random() * 5,
                h: 4 + Math.random() * 4,
                rot: Math.random() * Math.PI * 2,
                vRot: (Math.random() - 0.5) * 0.2,
                color: COLORS[i % COLORS.length],
                circle: i % 4 === 0,
            }
        })

        const endTime = performance.now() + 2600
        let animId = null

        const render = () => {
            const now = performance.now()
            ctx.clearRect(0, 0, w, h)
            let alive = 0
            for (const p of pieces) {
                p.x += p.vx
                p.y += p.vy
                p.vy += 0.22
                p.vx *= 0.99
                p.rot += p.vRot
                const lifeRatio = Math.max(0, (endTime - now) / 2600)
                if (lifeRatio <= 0 || p.y > h + 40) continue
                alive += 1
                ctx.save()
                ctx.translate(p.x, p.y)
                ctx.rotate(p.rot)
                ctx.globalAlpha = Math.min(1, lifeRatio * 1.4)
                ctx.fillStyle = p.color
                if (p.circle) {
                    ctx.beginPath()
                    ctx.arc(0, 0, p.w * 0.45, 0, Math.PI * 2)
                    ctx.fill()
                } else {
                    ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h)
                }
                ctx.restore()
            }
            if (alive > 0) {
                animId = requestAnimationFrame(render)
            } else {
                ctx.clearRect(0, 0, w, h)
            }
        }

        animId = requestAnimationFrame(render)
        return () => {
            if (animId) cancelAnimationFrame(animId)
        }
    }, [])

    return (
        <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="fixed inset-0 pointer-events-none z-[9998]"
        />
    )
}
