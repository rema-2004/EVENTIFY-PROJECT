import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLanguage } from '../../hooks/useLanguage'

/**
 * Shared footer for participant pages — uses the Visitor Footer visual layout
 * with links tailored to signed-in participants.
 */
export default function AppFooter() {
    const { t } = useTranslation()
    const { language } = useLanguage()
    const ar = language === 'ar'

    return (
        <footer className="footer">
            <div className="container">
                <div className="footer-grid">
                    <div>
                        <Link className="footer-logo" to="/app" aria-label="EVENTIFY home">
                            <span className="material-symbols-outlined logo-icon" style={{ fontVariationSettings: "'FILL' 1" }}>
                                hub
                            </span>
                            <span className="wordmark">EVENTIFY</span>
                        </Link>
                        <p className="desc">{t('footer.desc')}</p>
                    </div>
                    <div>
                        <h4>{ar ? 'المنصة' : 'Platform'}</h4>
                        <ul>
                            <li><Link to="/app">{ar ? 'الرئيسية' : 'Home'}</Link></li>
                            <li><Link to="/app/explore">{ar ? 'استكشاف الفرص' : 'Explore'}</Link></li>
                            <li><Link to="/app/teams">{ar ? 'الفرق' : 'Teams'}</Link></li>
                            <li><Link to="/app/rafeeq">{ar ? 'رفيق AI' : 'Rafeeq AI'}</Link></li>
                        </ul>
                    </div>
                    <div>
                        <h4>{ar ? 'حسابي' : 'My Account'}</h4>
                        <ul>
                            <li><Link to="/app/my-applications">{ar ? 'طلباتي' : 'My Applications'}</Link></li>
                            <li><Link to="/app/saved">{ar ? 'المحفوظات' : 'Saved'}</Link></li>
                            <li><Link to="/app/profile">{ar ? 'الملف الشخصي' : 'Profile'}</Link></li>
                            <li><Link to="/about">{ar ? 'عن المنصة' : 'About'}</Link></li>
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
