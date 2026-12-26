import { motion } from 'framer-motion'

export const SPRING_SMOOTH = { type: 'spring', stiffness: 320, damping: 26, mass: 0.8 }

/**
 * Spring-animated card with layout transitions for filterable grids.
 */
export function MotionCard({ children, index = 0, className = '', onClick, style }) {
    return (
        <motion.div
            layout
            initial={{ opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{
                ...SPRING_SMOOTH,
                delay: Math.min(index * 0.035, 0.28),
            }}
            whileHover={{ y: -4, transition: { duration: 0.18 } }}
            whileTap={{ scale: 0.985 }}
            className={className}
            style={style}
            onClick={onClick}
        >
            {children}
        </motion.div>
    )
}
