import { useEffect, useRef } from 'react'
import { CONFETTI_EVENT } from '../../motion/motionConfig'

const COLORS = ['#ff4d2e', '#ff8b76', '#e23b1c', '#10b981', '#f59e0b', '#38bdf8', '#a855f7']

/**
 * Participant Milestone Effect: High-impact triple-cannon Canvas confetti burst.
 */
export default function ConfettiBurst({ enabled = true }) {
    const canvasRef = useRef(null)

    useEffect(() => {
        if (!enabled) return
        const canvas = canvasRef.current
        if (!canvas) return
        const ctx = canvas.getContext('2d')
        if (!ctx) return

        let animId = null
        let pieces = []
        let endTime = 0

        const resize = () => {
            const dpr = Math.min(window.devicePixelRatio || 1, 2)
            canvas.width = Math.floor(window.innerWidth * dpr)
            canvas.height = Math.floor(window.innerHeight * dpr)
            canvas.style.width = `${window.innerWidth}px`
            canvas.style.height = `${window.innerHeight}px`
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        }

        const render = () => {
            const now = performance.now()
            ctx.clearRect(0, 0, window.innerWidth, window.innerHeight)

            let alive = 0
            for (const p of pieces) {
                p.x += p.vx
                p.y += p.vy
                p.vy += 0.24
                p.vx *= 0.99
                p.rot += p.vRot
                const lifeRatio = Math.max(0, (endTime - now) / 2900)
                if (lifeRatio <= 0 || p.y > window.innerHeight + 40) continue
                alive += 1

                ctx.save()
                ctx.translate(p.x, p.y)
                ctx.rotate(p.rot)
                ctx.globalAlpha = Math.min(1, lifeRatio * 1.5)
                ctx.fillStyle = p.color
                if (p.circle) {
                    ctx.beginPath()
                    ctx.arc(0, 0, p.w * 0.48, 0, Math.PI * 2)
                    ctx.fill()
                } else {
                    ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h)
                }
                ctx.restore()
            }

            if (alive > 0 && now < endTime) {
                animId = requestAnimationFrame(render)
            } else {
                ctx.clearRect(0, 0, window.innerWidth, window.innerHeight)
                animId = null
                pieces = []
            }
        }

        const spawnCannon = (ox, oy, count, biasVx = 0) => (
            Array.from({ length: count }, (_, i) => {
                const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45
                const speed = 4 + Math.random() * 10
                return {
                    x: ox,
                    y: oy,
                    vx: Math.cos(angle) * speed + biasVx,
                    vy: Math.sin(angle) * speed - 5.2,
                    w: 7 + Math.random() * 6,
                    h: 5 + Math.random() * 5,
                    rot: Math.random() * Math.PI * 2,
                    vRot: (Math.random() - 0.5) * 0.3,
                    circle: i % 4 === 0,
                    color: COLORS[i % COLORS.length],
                }
            })
        )

        const onTrigger = (e) => {
            resize()
            const w = window.innerWidth
            const h = window.innerHeight
            const cx = e?.detail?.x ?? w * 0.5
            const cy = e?.detail?.y ?? h * 0.34

            pieces = [
                ...pieces,
                ...spawnCannon(cx, cy, 80, 0),
                ...spawnCannon(w * 0.18, h * 0.55, 35, 3.2),
                ...spawnCannon(w * 0.82, h * 0.55, 35, -3.2),
            ]
            endTime = performance.now() + 2900
            if (!animId) {
                animId = requestAnimationFrame(render)
            }
        }

        window.addEventListener(CONFETTI_EVENT, onTrigger)
        return () => {
            if (animId) cancelAnimationFrame(animId)
            window.removeEventListener(CONFETTI_EVENT, onTrigger)
        }
    }, [enabled])

    if (!enabled) return null

    return (
        <canvas
            ref={canvasRef}
            style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 96 }}
            aria-hidden="true"
        />
    )
}
