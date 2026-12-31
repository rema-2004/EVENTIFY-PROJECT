import { AnimatePresence, motion } from 'framer-motion'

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

/**
 * Animated modal backdrop + dialog container with smooth enter/exit transitions.
 */
export function MotionModal({
    open,
    onBackdropClick,
    overlayClassName = 'fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm',
    panelClassName = '',
    dir,
    role = 'dialog',
    ariaModal = true,
    ariaLabel,
    children,
}) {
    return (
        <AnimatePresence>
            {open && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className={overlayClassName}
                    role={role}
                    aria-modal={ariaModal}
                    aria-label={ariaLabel}
                    onClick={(e) => {
                        if (e.target === e.currentTarget) onBackdropClick?.()
                    }}
                >
                    <motion.div
                        dir={dir}
                        initial={{ opacity: 0, scale: 0.95, y: 14 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.96, y: 10 }}
                        transition={SPRING_SMOOTH}
                        className={panelClassName}
                    >
                        {children}
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    )
}

/**
 * Animated empty state container with gentle icon entrance.
 */
export function MotionEmptyState({ className = '', children }) {
    return (
        <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={SPRING_SMOOTH}
            className={className}
        >
            {children}
        </motion.div>
    )
}
