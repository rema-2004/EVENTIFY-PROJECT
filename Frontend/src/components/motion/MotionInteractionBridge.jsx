import { useEffect } from 'react'

const CARD_SELECTOR = [
    '.ev-card',
    '.opp-card',
    '.why-card',
    '.cat-card',
    '.audience-card',
    '.comparison-card',
    '.bento-card',
    '.step-card',
    '.kpi-card',
    '.testimonial-card',
    '.stat-card',
    '.ev-motion-glow-card',
].join(', ')

const REVEAL_SELECTOR = `main h1, main h2, ${CARD_SELECTOR}`

/**
 * Clean GPU interaction bridge:
 * - Effect 6: Responsive 3D card tilt (±7.5deg) on hover.
 * - Effect 5: Staggered entrance cascade + IntersectionObserver scroll reveal without double-hiding .reveal trees.
 */
export default function MotionInteractionBridge({
    pathname,
    enableTilt = true,
    enableReveal = true,
}) {
    useEffect(() => {
        if (!enableTilt) return
        let activeCard = null
        let rafId = null
        let nextX = 0
        let nextY = 0

        const clearCard = (card) => {
            if (!card) return
            card.removeAttribute('data-ev-tilted')
            card.style.removeProperty('--ev-tilt-x')
            card.style.removeProperty('--ev-tilt-y')
        }

        const applyTilt = () => {
            rafId = null
            if (!activeCard) return
            activeCard.setAttribute('data-ev-tilted', 'true')
            activeCard.style.setProperty('--ev-tilt-x', `${nextX.toFixed(2)}deg`)
            activeCard.style.setProperty('--ev-tilt-y', `${nextY.toFixed(2)}deg`)
        }

        const onPointerMove = (e) => {
            const card = e.target?.closest?.(CARD_SELECTOR)
            if (activeCard && activeCard !== card) {
                clearCard(activeCard)
                activeCard = null
            }
            if (!card || card.closest('[role="dialog"]')) return

            const rect = card.getBoundingClientRect()
            if (!rect.width || !rect.height) return

            const px = (e.clientX - rect.left) / rect.width - 0.5
            const py = (e.clientY - rect.top) / rect.height - 0.5

            activeCard = card
            nextX = -py * 7.5
            nextY = px * 7.5
            if (!rafId) {
                rafId = requestAnimationFrame(applyTilt)
            }
        }

        const onPointerOut = (e) => {
            if (!activeCard) return
            if (!e.relatedTarget || !activeCard.contains(e.relatedTarget)) {
                clearCard(activeCard)
                activeCard = null
            }
        }

        document.addEventListener('pointermove', onPointerMove, { passive: true })
        document.addEventListener('pointerout', onPointerOut, { passive: true })

        return () => {
            if (rafId) cancelAnimationFrame(rafId)
            clearCard(activeCard)
            document.removeEventListener('pointermove', onPointerMove)
            document.removeEventListener('pointerout', onPointerOut)
        }
    }, [enableTilt, pathname])

    useEffect(() => {
        if (!enableReveal) {
            document.querySelectorAll('.ev-scroll-reveal').forEach((el) => {
                el.classList.add('is-revealed')
            })
            return
        }

        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (!entry.isIntersecting) return
                    entry.target.classList.add('is-revealed')
                    observer.unobserve(entry.target)
                })
            },
            { threshold: 0.06, rootMargin: '0px 0px -20px 0px' },
        )

        const scanAndObserve = () => {
            const vh = window.innerHeight || 800
            let cascadeIdx = 0
            document.querySelectorAll(REVEAL_SELECTOR).forEach((el) => {
                if (
                    el.dataset.evRevealDone === '1'
                    || el.classList.contains('reveal')
                    || el.classList.contains('reveal-stagger')
                    || el.hasAttribute('data-reveal')
                    || el.hasAttribute('data-no-reveal')
                    || el.closest('.hero, [role="dialog"], .reveal, .reveal-stagger, [data-reveal], [data-reveal-children]')
                ) {
                    return
                }
                el.dataset.evRevealDone = '1'
                const rect = el.getBoundingClientRect()
                if (rect.top < vh * 0.96) {
                    el.style.setProperty('--ev-cascade-idx', String(Math.min(cascadeIdx, 10)))
                    el.classList.add('ev-cascade-in')
                    el.addEventListener('animationend', () => el.classList.remove('ev-cascade-in'), { once: true })
                    cascadeIdx += 1
                    return
                }
                el.classList.add('ev-scroll-reveal')
                observer.observe(el)
            })
        }

        const initTimer = window.setTimeout(scanAndObserve, 40)
        const mo = new MutationObserver(() => scanAndObserve())
        mo.observe(document.body, { childList: true, subtree: true })

        return () => {
            window.clearTimeout(initTimer)
            mo.disconnect()
            observer.disconnect()
        }
    }, [enableReveal, pathname])

    return null
}
