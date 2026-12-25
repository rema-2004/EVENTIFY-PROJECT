import { useEffect, useRef } from 'react'

/**
 * Effect 1: Ambient Aurora blobs underneath content + gentle autonomous particles canvas.
 * Pointer-events: none; throttled cleanly via requestAnimationFrame.
 */
export default function AuroraParticles({
    showAurora = true,
    auroraOpacity = 1,
    showParticles = true,
    particleCount = 48,
    isDark = false,
}) {
    const canvasRef = useRef(null)

    useEffect(() => {
        if (!showParticles || particleCount <= 0) return
        const canvas = canvasRef.current
        if (!canvas) return
        const ctx = canvas.getContext('2d')
        if (!ctx) return

        let animId = null
        let width = window.innerWidth
        let height = window.innerHeight
        const dpr = Math.min(window.devicePixelRatio || 1, 2)

        const resize = () => {
            width = window.innerWidth
            height = window.innerHeight
            canvas.width = Math.floor(width * dpr)
            canvas.height = Math.floor(height * dpr)
            canvas.style.width = `${width}px`
            canvas.style.height = `${height}px`
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        }
        resize()

        const particles = Array.from({ length: particleCount }, () => ({
            x: Math.random() * width,
            y: Math.random() * height,
            vx: (Math.random() - 0.5) * 0.55,
            vy: (Math.random() - 0.5) * 0.55,
            r: 1.6 + Math.random() * 2.1,
        }))

        window.addEventListener('resize', resize, { passive: true })

        const dotColor = isDark ? 'rgba(255, 139, 118, 0.55)' : 'rgba(255, 77, 46, 0.34)'
        const lineRgb = isDark ? '255, 139, 118' : '255, 77, 46'
        const maxDist = 148

        const tick = () => {
            ctx.clearRect(0, 0, width, height)

            for (let i = 0; i < particles.length; i += 1) {
                const p = particles[i]
                p.x += p.vx
                p.y += p.vy

                if (p.x < 0) p.x = width
                else if (p.x > width) p.x = 0
                if (p.y < 0) p.y = height
                else if (p.y > height) p.y = 0

                ctx.beginPath()
                ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
                ctx.fillStyle = dotColor
                ctx.fill()

                for (let j = i + 1; j < particles.length; j += 1) {
                    const q = particles[j]
                    const dist = Math.hypot(p.x - q.x, p.y - q.y)
                    if (dist < maxDist) {
                        const alpha = (1 - dist / maxDist) * (isDark ? 0.28 : 0.18)
                        ctx.beginPath()
                        ctx.moveTo(p.x, p.y)
                        ctx.lineTo(q.x, q.y)
                        ctx.strokeStyle = `rgba(${lineRgb}, ${alpha.toFixed(3)})`
                        ctx.lineWidth = 1.05
                        ctx.stroke()
                    }
                }
            }

            animId = requestAnimationFrame(tick)
        }

        animId = requestAnimationFrame(tick)

        return () => {
            if (animId) cancelAnimationFrame(animId)
            window.removeEventListener('resize', resize)
        }
    }, [showParticles, particleCount, isDark])

    if (!showAurora && !showParticles) return null

    return (
        <>
            {showAurora && (
                <div className="ev-motion-aurora-blobs" style={{ opacity: auroraOpacity }} aria-hidden="true">
                    <div className="ev-motion-aurora-blob ev-motion-aurora-blob--a" />
                    <div className="ev-motion-aurora-blob ev-motion-aurora-blob--b" />
                    <div className="ev-motion-aurora-blob ev-motion-aurora-blob--c" />
                </div>
            )}
            {showParticles && (
                <canvas
                    ref={canvasRef}
                    className="ev-motion-particles-canvas"
                    style={{ opacity: auroraOpacity }}
                    aria-hidden="true"
                />
            )}
        </>
    )
}
