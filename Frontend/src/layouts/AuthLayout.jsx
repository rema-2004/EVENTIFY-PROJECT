import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLanguage } from '../hooks/useLanguage'
import { useMotion } from '../hooks/useMotion'
import '../styles/auth/auth-shell.css'
import '../styles/auth/auth.css'

// Two-column shell shared by login / signup / forgot-password. `visual`
// renders inside the side-gradient panel on the end side. With `swapped`
// (AuthGate's signup mode) the two halves slide across and trade places —
// see .auth-split in auth.css. `swapCount` changes on every toggle and
// restarts the panel's mid-crossing pulse; 0 means no toggle yet, so nothing
// pulses on first load.
export default function AuthLayout({ visual, children, swapped = false, swapCount = 0 }) {
    useMotion([])
    const { t } = useTranslation()
    const { language } = useLanguage()

    // The panel's leading edge differs by direction: heading to `swapped` it
    // moves toward the inline-start side, heading back toward inline-end.
    // Toggles always alternate direction, so the name always changes, which is
    // what restarts the animation without remounting the panel.
    const pulse = swapCount
        ? { animation: `${swapped ? 'authPanelSweepStart' : 'authPanelSweepEnd'} 700ms linear` }
        : undefined
    const sweep = swapCount ? (swapped ? 'start' : 'end') : undefined
    const logoSpin = swapCount
        ? { animation: `${swapCount % 2 ? 'authLogoSpinA' : 'authLogoSpinB'} 700ms cubic-bezier(0.77, 0, 0.175, 1)` }
        : undefined

    return (
        <div className="page-shell text-on-surface min-h-screen">
            <div className="auth-split min-h-screen grid grid-cols-1 lg:grid-cols-2 overflow-x-clip" data-swapped={swapped ? 'true' : 'false'}>
                <div className="auth-split__form flex flex-col justify-start lg:justify-center px-6 sm:px-12 xl:px-16 py-10 sm:py-16 relative min-h-screen">
                    <Link className="auth-logo flex items-center gap-2" to="/">
                        <span className="material-symbols-outlined text-primary text-3xl" style={{ fontVariationSettings: "'FILL' 1", ...logoSpin }}>hub</span>
                        <span className="font-title-lg text-title-lg font-black text-primary">EVENTIFY</span>
                    </Link>
                    <button className="lang-toggle auth-lang-toggle" type="button" aria-label={t('nav.toggleLanguage')}>
                        {language === 'ar' ? 'AR' : 'EN'}
                    </button>
                    <div className="absolute inset-0 pointer-events-none overflow-hidden">
                        <div className="absolute -top-20 -left-20 h-64 w-64 rounded-full bg-primary/10 blur-3xl"></div>
                        <div className="absolute bottom-0 right-0 h-72 w-72 rounded-full bg-secondary/10 blur-3xl"></div>
                    </div>

                    <div className="relative z-10 max-w-md w-full mx-auto my-auto">
                        {children}
                    </div>
                </div>

                {/* No items-center here: the visual's own root (LoginVisual/SignupVisual in
                    AuthGate.jsx) is h-full flex flex-col justify-between, so it needs the
                    default align-items: stretch to actually fill this panel's height instead
                    of shrink-wrapping and sitting centered as one short block. */}
                <div className="auth-split__visual hidden lg:flex side-gradient justify-center p-16 relative overflow-hidden lg:sticky lg:top-0 lg:h-screen" style={pulse} data-sweep={sweep}>
                    {visual}
                </div>
            </div>
        </div>
    )
}
