import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

export default function Footer() {
    const { t } = useTranslation()
    return (
        <footer className="footer">
            <div className="container">
                <div className="footer-grid">
                    <div>
                        <Link className="footer-logo" to="/" aria-label="EVENTIFY home">
                            <span className="material-symbols-outlined logo-icon" style={{ fontVariationSettings: "'FILL' 1" }}>
                                hub
                            </span>
                            <span className="wordmark">EVENTIFY</span>
                        </Link>
                        <p className="desc">{t('footer.desc')}</p>
                    </div>
                    <div>
                        <h4>{t('footer.product')}</h4>
                        <ul>
                            <li><Link to="/#opportunities">{t('nav.opportunities')}</Link></li>
                            <li><Link to="/#categories">{t('nav.categories')}</Link></li>
                            <li><Link to="/#rafeeq">{t('nav.rafeeq')}</Link></li>
                            <li><Link to="/auth/organization-verification">{t('footer.forOrganizations')}</Link></li>
                        </ul>
                    </div>
                    <div>
                        <h4>{t('footer.company')}</h4>
                        <ul>
                            <li><Link to="/about">{t('nav.about')}</Link></li>
                            <li><Link to="/#faq">{t('nav.faq')}</Link></li>
                            <li><Link to="/auth/login">{t('nav.login')}</Link></li>
                        </ul>
                    </div>
                    <div>
                        <h4>{t('footer.getInTouch')}</h4>
                        <ul>
                            <li>
                                <a
                                    href="https://mail.google.com/mail/?view=cm&fs=1&to=eventify.jo@gmail.com"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                                >
                                    <span className="material-symbols-outlined" aria-hidden="true" style={{ fontSize: '18px', color: '#FF4D2E' }}>
                                        mail
                                    </span>
                                    <span dir="ltr">eventify.jo@gmail.com</span>
                                </a>
                            </li>
                        </ul>
                    </div>
                </div>
                <div className="footer-bottom">
                    <p>
                        {t('footer.rights').replace(/\b202\d\b/, String(new Date().getFullYear()))} &middot;{' '}
                        <Link to="/auth/privacy" style={{ color: 'inherit', textDecoration: 'underline' }}>{t('footer.privacy')}</Link> &middot;{' '}
                        <Link to="/auth/terms" style={{ color: 'inherit', textDecoration: 'underline' }}>{t('footer.terms')}</Link>
                    </p>
                </div>
            </div>
        </footer>
    )
}
