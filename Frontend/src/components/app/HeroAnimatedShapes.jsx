import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'

const ORBIT_NODES = [
    {
        icon: 'emoji_events',
        ar: 'مسابقات',
        en: 'Competitions',
        color: 'text-amber-300',
        border: 'border-amber-400/50',
        activeBorder: 'border-amber-300',
        bg: 'bg-amber-500/20',
        glow: '0 0 28px rgba(251, 191, 36, 0.6)',
        angle: 0,
    },
    {
        icon: 'construction',
        ar: 'ورشات',
        en: 'Workshops',
        color: 'text-purple-300',
        border: 'border-purple-400/50',
        activeBorder: 'border-purple-300',
        bg: 'bg-purple-500/20',
        glow: '0 0 28px rgba(192, 132, 252, 0.6)',
        angle: 72,
    },
    {
        icon: 'celebration',
        ar: 'فعاليات',
        en: 'Events',
        color: 'text-[#FF8566]',
        border: 'border-[#FF4D2E]/50',
        activeBorder: 'border-[#FF6B4A]',
        bg: 'bg-[#FF4D2E]/20',
        glow: '0 0 28px rgba(255, 77, 46, 0.65)',
        angle: 144,
    },
    {
        icon: 'groups',
        ar: 'فرق',
        en: 'Teams',
        color: 'text-emerald-300',
        border: 'border-emerald-400/50',
        activeBorder: 'border-emerald-300',
        bg: 'bg-emerald-500/20',
        glow: '0 0 28px rgba(52, 211, 153, 0.6)',
        angle: 216,
    },
    {
        icon: 'school',
        ar: 'دورات',
        en: 'Courses',
        color: 'text-sky-300',
        border: 'border-sky-400/50',
        activeBorder: 'border-sky-300',
        bg: 'bg-sky-500/20',
        glow: '0 0 28px rgba(56, 189, 248, 0.6)',
        angle: 288,
    },
]

/**
 * Animated geometric & orbiting wheel background for the Student Home Hero banner.
 */
export default function HeroAnimatedShapes({ ar = false }) {
    const sideClass = ar ? 'left-4 md:left-12 xl:left-16' : 'right-4 md:right-12 xl:right-16'
    const wheelDuration = 42
    const [activeIdx, setActiveIdx] = useState(0)

    useEffect(() => {
        const timer = setInterval(() => {
            setActiveIdx((prev) => (prev + 1) % ORBIT_NODES.length)
        }, 2200)
        return () => clearInterval(timer)
    }, [])

    return (
        <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 mb-0 z-[1] overflow-hidden select-none"
        >
            {/* Subtle dotted tech mesh */}
            <div
                className="absolute inset-0 opacity-[0.14]"
                style={{
                    backgroundImage: 'radial-gradient(rgba(255, 255, 255, 0.35) 1px, transparent 1px)',
                    backgroundSize: '26px 26px',
                }}
            />

            {/* Soft drifting ambient glows */}
            <motion.div
                animate={{ x: [0, 22, -12, 0], y: [0, -18, 14, 0], scale: [1, 1.08, 0.96, 1] }}
                transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
                className={`absolute -top-16 ${ar ? '-left-10' : '-right-10'} w-80 h-80 rounded-full blur-3xl opacity-30`}
                style={{ background: 'radial-gradient(circle, #FF4D2E 0%, transparent 70%)' }}
            />
            <motion.div
                animate={{ x: [0, -20, 14, 0], y: [0, 16, -12, 0], scale: [1, 0.94, 1.06, 1] }}
                transition={{ duration: 17, repeat: Infinity, ease: 'easeInOut' }}
                className={`absolute -bottom-20 ${ar ? 'left-1/4' : 'right-1/4'} w-72 h-72 rounded-full blur-3xl opacity-20`}
                style={{ background: 'radial-gradient(circle, #8455EF 0%, transparent 70%)' }}
            />

            {/* Slowly Rotating Wheel with Orbiting Circles (desktop/tablet) */}
            <div className={`hidden md:block absolute top-1/2 -translate-y-1/2 ${sideClass} w-[380px] h-[380px] xl:scale-125`}>
                {/* Inner counter-rotating wireframe rings & hexagon */}
                <motion.svg
                    viewBox="0 0 240 240"
                    className="absolute inset-[60px] w-[260px] h-[260px] opacity-30"
                    animate={{ rotate: -360 }}
                    transition={{ duration: 55, repeat: Infinity, ease: 'linear' }}
                >
                    <circle
                        cx="120"
                        cy="120"
                        r="96"
                        fill="none"
                        stroke="rgba(255, 255, 255, 0.25)"
                        strokeWidth="1"
                        strokeDasharray="3 7"
                    />
                    <polygon
                        points="120,34 194,77 194,163 120,206 46,163 46,77"
                        fill="none"
                        stroke="rgba(255, 77, 46, 0.45)"
                        strokeWidth="1.2"
                    />
                </motion.svg>

                {/* Center glowing AI core */}
                <motion.div
                    animate={{ scale: [1, 1.08, 1], opacity: [0.85, 1, 0.85] }}
                    transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full border border-[#FF4D2E]/50 bg-[#FF4D2E]/15 backdrop-blur-md flex items-center justify-center shadow-[0_0_32px_rgba(255,77,46,0.35)]"
                >
                    <span className="material-symbols-outlined text-[#FF6B4A]" style={{ fontSize: 30 }}>
                        auto_awesome
                    </span>
                </motion.div>

                {/* Slowly rotating wheel carrying the 5 circular nodes */}
                <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ duration: wheelDuration, repeat: Infinity, ease: 'linear' }}
                    className="absolute inset-0"
                >
                    {/* Main dashed wheel track */}
                    <svg viewBox="0 0 380 380" className="absolute inset-0 w-full h-full opacity-55">
                        <circle
                            cx="190"
                            cy="190"
                            r="150"
                            fill="none"
                            stroke="rgba(255, 77, 46, 0.5)"
                            strokeWidth="1.5"
                            strokeDasharray="7 10"
                        />
                        <circle
                            cx="190"
                            cy="190"
                            r="116"
                            fill="none"
                            stroke="rgba(255, 255, 255, 0.16)"
                            strokeWidth="1"
                        />
                    </svg>

                    {/* 5 Expressive Circular Nodes positioned evenly around the wheel */}
                    {ORBIT_NODES.map((node, idx) => {
                        const rad = (node.angle * Math.PI) / 180
                        const r = 150
                        const cx = 190 + r * Math.cos(rad)
                        const cy = 190 + r * Math.sin(rad)
                        const isActive = idx === activeIdx
                        return (
                            <div
                                key={node.icon}
                                className="absolute -translate-x-1/2 -translate-y-1/2"
                                style={{ left: `${cx}px`, top: `${cy}px` }}
                            >
                                {/* Counter-rotate each circle so icon + label stay upright */}
                                <motion.div
                                    animate={{ rotate: -360 }}
                                    transition={{ duration: wheelDuration, repeat: Infinity, ease: 'linear' }}
                                >
                                    <motion.div
                                        animate={{
                                            scale: isActive ? 1.55 : 1,
                                            opacity: isActive ? 1 : 0.78,
                                        }}
                                        transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                                        className={`w-[66px] h-[66px] px-1 rounded-full border-2 ${isActive ? node.activeBorder : node.border} ${node.bg} backdrop-blur-md flex flex-col items-center justify-center text-center`}
                                        style={{
                                            boxShadow: isActive ? node.glow : '0 0 18px rgba(0,0,0,0.35)',
                                        }}
                                    >
                                        <span
                                            className={`material-symbols-outlined ${node.color}`}
                                            style={{ fontSize: isActive ? 22 : 19, fontVariationSettings: '"FILL" 1' }}
                                        >
                                            {node.icon}
                                        </span>
                                        <span
                                            className={`${isActive ? 'text-[8.5px]' : 'text-[7px]'} font-bold text-white/95 leading-tight mt-0.5 tracking-tight transition-all duration-200`}
                                        >
                                            {ar ? node.ar : node.en}
                                        </span>
                                    </motion.div>
                                </motion.div>
                            </div>
                        )
                    })}
                </motion.div>
            </div>
        </div>
    )
}
