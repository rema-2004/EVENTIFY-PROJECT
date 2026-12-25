import { motion } from 'framer-motion'

/**
 * Reusable Framer Motion scroll-reveal wrapper using transform & opacity only.
 */
export default function ScrollReveal({
    children,
    delay = 0,
    y = 18,
    className = '',
    as = 'div',
}) {
    const Component = motion[as] || motion.div

    return (
        <Component
            className={className}
            initial={{ opacity: 0, y }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.48, delay, ease: [0.16, 1, 0.3, 1] }}
        >
            {children}
        </Component>
    )
}
