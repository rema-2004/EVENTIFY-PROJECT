import { Link } from 'react-router-dom'

// Shared structure for the gradient side panel on every auth page, so they all
// read as one system: the same badge, heading and description styles, the
// pitch block centred in the panel's height, and the same footer pinned to the
// bottom. No background of its own: the panel's animated glow
// (.side-gradient::before) shows through untouched.

export const VISUAL_BADGE = 'inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 backdrop-blur-md text-white/90 text-xs font-semibold'
export const VISUAL_ROW = 'flex items-center gap-3 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 px-4 py-3'

export function VisualFooter({ t }) {
    return (
        <div className="text-white/60 text-xs flex justify-between items-center">
            <span>{t('footer.rights')}</span>
            <div className="flex gap-4">
                <a className="hover:text-white transition-colors" href="#">{t('auth.signup.visualSupport')}</a>
                <Link className="hover:text-white transition-colors" to="/auth/terms">{t('footer.terms')}</Link>
            </div>
        </div>
    )
}

export function VisualRow({ icon, children }) {
    return (
        <div className={VISUAL_ROW}>
            <span className="material-symbols-outlined text-[20px]">{icon}</span>
            <span className="text-sm font-medium">{children}</span>
        </div>
    )
}

export function VisualShell({ badge, title, desc, children, t }) {
    return (
        <div className="relative z-10 h-full w-full flex flex-col text-white">
            <div className="flex-1 flex flex-col justify-center">
                <div className="max-w-lg space-y-8">
                    <div className="space-y-4 auth-stagger">
                        {badge}
                        <h2 className="font-headline-lg text-headline-lg text-white">{title}</h2>
                        <p className="font-body-md text-body-md text-white/80 max-w-md">{desc}</p>
                    </div>
                    {children && <div className="space-y-3 max-w-md auth-stagger auth-stagger--late">{children}</div>}
                </div>
            </div>
            <VisualFooter t={t} />
        </div>
    )
}
