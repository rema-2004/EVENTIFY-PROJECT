/**
 * EVENTIFY Motion Layer Configuration
 * Toggle individual motion/lighting effects globally or customize per user role.
 */
export const MOTION_CONFIG = {
    enabled: true,

    effects: {
        auroraParticles: true,
        cursorSpotlight: false,
        cardGlowBorder: true,
        buttonShine: true,
        scrollReveal: true,
        cardTilt: true,
        countUp: true,
        themeCircularReveal: true,

        // Per-role signature effects
        visitorHeroRich: true,
        participantConfetti: true,
        participantProgress: true,
        orgPublishRipple: true,
        adminCalm: true,
    },

    roles: {
        visitor: {
            aurora: true,
            auroraOpacity: 1,
            particles: true,
            particleCount: 52,
            spotlight: true,
            cardGlow: true,
            cardTilt: true,
            buttonShine: true,
            scrollReveal: true,
        },
        participant: {
            aurora: true,
            auroraOpacity: 0.9,
            particles: true,
            particleCount: 36,
            spotlight: true,
            cardGlow: true,
            cardTilt: true,
            buttonShine: true,
            scrollReveal: true,
        },
        organization: {
            aurora: true,
            auroraOpacity: 0.72,
            particles: false,
            particleCount: 0,
            spotlight: true,
            cardGlow: true,
            cardTilt: false,
            buttonShine: true,
            scrollReveal: true,
        },
        admin: {
            aurora: false,
            auroraOpacity: 0,
            particles: false,
            particleCount: 0,
            spotlight: false,
            cardGlow: false,
            cardTilt: false,
            buttonShine: false,
            scrollReveal: true,
        },
    },
}

export const CONFETTI_EVENT = 'eventify:motion-confetti'
export const PUBLISH_RIPPLE_EVENT = 'eventify:motion-publish-ripple'

/**
 * Trigger celebratory confetti particles for participant milestones.
 */
export function triggerParticipantConfetti(detail = {}) {
    if (typeof window === 'undefined' || !MOTION_CONFIG.enabled || !MOTION_CONFIG.effects.participantConfetti) {
        return
    }
    window.dispatchEvent(new CustomEvent(CONFETTI_EVENT, { detail }))
}

/**
 * Trigger outward publish ripple waves when an organization publishes an event.
 */
export function triggerOrgPublishRipple(detail = {}) {
    if (typeof window === 'undefined' || !MOTION_CONFIG.enabled || !MOTION_CONFIG.effects.orgPublishRipple) {
        return
    }
    window.dispatchEvent(new CustomEvent(PUBLISH_RIPPLE_EVENT, { detail }))
}

/**
 * Derive current platform role from route path and authenticated AuthContext state.
 */
export function detectEventifyRole(pathname, authState) {
    if (pathname?.startsWith('/admin') || authState?.role === 'admin') {
        return 'admin'
    }
    if (pathname?.startsWith('/org') || authState?.accountType === 'organization' || authState?.role === 'organization') {
        return 'organization'
    }
    if (pathname?.startsWith('/app') || authState?.status === 'authenticated') {
        return 'participant'
    }
    return 'visitor'
}

/**
 * Compute active feature flags for the current role, device viewport, and accessibility settings.
 */
export function resolveMotionFlags({ role, isMobile, reducedMotion }) {
    if (!MOTION_CONFIG.enabled || reducedMotion) {
        return {
            aurora: false,
            auroraOpacity: 0,
            particles: false,
            particleCount: 0,
            spotlight: false,
            cardGlow: false,
            cardTilt: false,
            buttonShine: false,
            scrollReveal: false,
            themeCircularReveal: false,
            visitorHeroRich: false,
            participantConfetti: false,
            participantProgress: false,
            orgPublishRipple: false,
            calm: true,
        }
    }

    const base = MOTION_CONFIG.roles[role] || MOTION_CONFIG.roles.visitor
    const fx = MOTION_CONFIG.effects

    return {
        aurora: fx.auroraParticles && base.aurora,
        auroraOpacity: isMobile ? base.auroraOpacity * 0.55 : base.auroraOpacity,
        particles: fx.auroraParticles && base.particles && !isMobile,
        particleCount: isMobile ? 0 : base.particleCount,
        spotlight: fx.cursorSpotlight && base.spotlight && !isMobile,
        cardGlow: fx.cardGlowBorder && base.cardGlow && !isMobile,
        cardTilt: fx.cardTilt && base.cardTilt && !isMobile,
        buttonShine: fx.buttonShine && base.buttonShine,
        scrollReveal: fx.scrollReveal && base.scrollReveal,
        themeCircularReveal: fx.themeCircularReveal,
        visitorHeroRich: fx.visitorHeroRich && role === 'visitor',
        participantConfetti: fx.participantConfetti && role === 'participant',
        participantProgress: fx.participantProgress && role === 'participant',
        orgPublishRipple: fx.orgPublishRipple && role === 'organization',
        calm: fx.adminCalm && role === 'admin',
    }
}
