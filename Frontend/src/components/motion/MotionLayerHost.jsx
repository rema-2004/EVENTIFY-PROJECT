import { useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { useTheme } from '../../hooks/useTheme'
import { useAuth } from '../../hooks/useAuth'
import { detectEventifyRole, resolveMotionFlags } from '../../motion/motionConfig'
import AuroraParticles from './AuroraParticles'
import CursorSpotlight from './CursorSpotlight'
import MotionInteractionBridge from './MotionInteractionBridge'
import ConfettiBurst from './ConfettiBurst'
import PublishRipple from './PublishRipple'

/**
 * Top-level animation layer host: reads existing ThemeContext & AuthContext,
 * syncs role/capability flags on <html>, and mounts non-blocking effects.
 */
export default function MotionLayerHost({ children }) {
    const { isDark } = useTheme()
    const auth = useAuth()
    const { pathname } = useLocation()

    const [reducedMotion, setReducedMotion] = useState(() => (
        typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ))
    const [isMobile, setIsMobile] = useState(() => (
        typeof window !== 'undefined' && window.matchMedia('(max-width: 767px), (hover: none)').matches
    ))

    useEffect(() => {
        const rmq = window.matchMedia('(prefers-reduced-motion: reduce)')
        const mq = window.matchMedia('(max-width: 767px), (hover: none)')
        const sync = () => {
            setReducedMotion(rmq.matches)
            setIsMobile(mq.matches)
        }
        rmq.addEventListener('change', sync)
        mq.addEventListener('change', sync)
        return () => {
            rmq.removeEventListener('change', sync)
            mq.removeEventListener('change', sync)
        }
    }, [])

    const role = detectEventifyRole(pathname, auth)
    const flags = useMemo(
        () => resolveMotionFlags({ role, isMobile, reducedMotion }),
        [role, isMobile, reducedMotion],
    )

    useEffect(() => {
        const root = document.documentElement
        root.setAttribute('data-motion-role', role)
        root.setAttribute('data-motion-glow', flags.cardGlow ? 'on' : 'off')
        root.setAttribute('data-motion-tilt', flags.cardTilt ? 'on' : 'off')
        root.setAttribute('data-motion-shine', flags.buttonShine ? 'on' : 'off')
        root.setAttribute('data-motion-reveal', flags.scrollReveal ? 'on' : 'off')
    }, [role, flags])

    return (
        <MotionConfig reducedMotion="user">
            <AuroraParticles
                showAurora={flags.aurora}
                auroraOpacity={flags.auroraOpacity}
                showParticles={flags.particles}
                particleCount={flags.particleCount}
                isDark={isDark}
            />
            <CursorSpotlight enabled={flags.spotlight} isDark={isDark} />
            <MotionInteractionBridge
                pathname={pathname}
                enableTilt={flags.cardTilt}
                enableReveal={flags.scrollReveal}
            />
            <ConfettiBurst enabled={flags.participantConfetti} />
            <PublishRipple enabled={flags.orgPublishRipple} />
            {children}
        </MotionConfig>
    )
}
