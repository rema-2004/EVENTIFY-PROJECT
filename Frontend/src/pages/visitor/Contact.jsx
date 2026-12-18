import { useState } from 'react'
import { useTranslation } from 'react-i18next'

// The platform's official address, the same one the footer and the legal pages give.
const OFFICIAL_EMAIL = 'eventify.jo@gmail.com'

// A card hidden behind a door. The door swings open on hover, on keyboard
// focus (CSS :hover / :focus-within) and on tap (isOpen, for touch screens),
// and closes again when the pointer leaves.
function DoorCard({ icon, title, hint, index, children }) {
    const [isOpen, setIsOpen] = useState(false)

    return (
        <section
            className={`contact-panel door-card${isOpen ? ' is-open' : ''}`}
            style={{ '--stagger-idx': index }}
            onMouseLeave={() => setIsOpen(false)}
        >
            <div className="door-inner">{children}</div>

            <button
                type="button"
                className="door"
                aria-expanded={isOpen}
                onClick={() => setIsOpen(true)}
            >
                <span className="door-frame" aria-hidden="true"></span>
                <span className="door-knob" aria-hidden="true"></span>
                <span className="door-icon" aria-hidden="true"><i className={`fa-solid ${icon}`}></i></span>
                <span className="door-title">{title}</span>
                <span className="door-hint"><i className="fa-solid fa-hand-pointer" aria-hidden="true"></i> {hint}</span>
            </button>
        </section>
    )
}

export default function Contact() {
    const { t } = useTranslation()
    const hint = t('contact.doorHint')

    return (
        <>
            <header className="page-hero">
                <div className="container">
                    <span className="section-tag"><i className="fa-solid fa-envelope"></i> {t('contact.tag')}</span>
                    <h1>{t('contact.title')}</h1>
                    <p>{t('contact.intro')}</p>
                </div>
            </header>

            <main id="main" className="section-pad contact-main">
                <div className="container contact-wrap">
                    <div className="contact-panels reveal-stagger">
                        <DoorCard icon="fa-envelope" title={t('contact.emailTitle')} hint={hint} index={0}>
                            <span className="contact-panel-icon"><i className="fa-solid fa-envelope"></i></span>
                            <span className="contact-panel-label">{t('contact.emailTitle')}</span>
                            <a className="contact-panel-value" href={`mailto:${OFFICIAL_EMAIL}`} dir="ltr">{OFFICIAL_EMAIL}</a>
                            <p className="contact-panel-desc">{t('contact.emailDesc')}</p>
                            <div className="contact-panel-actions">
                                <a className="btn btn-primary" href={`mailto:${OFFICIAL_EMAIL}`}>
                                    <i className="fa-solid fa-paper-plane"></i> {t('contact.sendEmail')}
                                </a>
                            </div>
                        </DoorCard>

                        <DoorCard icon="fa-location-dot" title={t('contact.locationTitle')} hint={hint} index={1}>
                            <span className="contact-panel-icon"><i className="fa-solid fa-location-dot"></i></span>
                            <span className="contact-panel-label">{t('contact.locationTitle')}</span>
                            <span className="contact-panel-value">{t('contact.locationValue')}</span>
                            <p className="contact-panel-desc">{t('contact.locationDesc')}</p>
                        </DoorCard>
                    </div>
                </div>
            </main>
        </>
    )
}
