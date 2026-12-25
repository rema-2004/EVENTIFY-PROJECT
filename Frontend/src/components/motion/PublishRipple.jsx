import { useEffect, useState } from 'react'
import { PUBLISH_RIPPLE_EVENT } from '../../motion/motionConfig'

/**
 * Organization Role Effect: 4 expanding concentric ripple rings when publishing an event.
 */
export default function PublishRipple({ enabled = true }) {
    const [waves, setWaves] = useState([])

    useEffect(() => {
        if (!enabled) return

        const onTrigger = (e) => {
            const x = e?.detail?.x ?? window.innerWidth * 0.5
            const y = e?.detail?.y ?? window.innerHeight * 0.5
            const baseId = Date.now()
            const batch = [0, 1, 2, 3].map((idx) => ({
                id: `${baseId}-${idx}`,
                x,
                y,
                delay: idx * 120,
            }))

            setWaves((prev) => [...prev, ...batch])
            window.setTimeout(() => {
                setWaves((prev) => prev.filter((w) => !batch.some((b) => b.id === w.id)))
            }, 1700)
        }

        window.addEventListener(PUBLISH_RIPPLE_EVENT, onTrigger)
        return () => window.removeEventListener(PUBLISH_RIPPLE_EVENT, onTrigger)
    }, [enabled])

    if (!enabled || waves.length === 0) return null

    return (
        <>
            {waves.map((w) => (
                <span
                    key={w.id}
                    className="ev-publish-ripple-wave"
                    style={{
                        left: `${w.x}px`,
                        top: `${w.y}px`,
                        width: '130px',
                        height: '130px',
                        animationDelay: `${w.delay}ms`,
                    }}
                    aria-hidden="true"
                />
            ))}
        </>
    )
}
