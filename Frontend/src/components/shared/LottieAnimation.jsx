import { Lottie } from 'lottie-react'

/**
 * Reusable Lottie animation wrapper with reduced-motion awareness.
 */
export default function LottieAnimation({ animationData, loop = false, className = '', style }) {
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    return (
        <Lottie
            animationData={animationData}
            loop={reduced ? false : loop}
            autoplay={!reduced}
            className={className}
            style={style}
        />
    )
}
