import { Link } from 'react-router-dom'
import AnimatedCounter from '../shared/AnimatedCounter'
import { orgInitials } from './orgFormat'

// The organization profile as one view, shared by:
//  - the organization itself (/org/profile): program tiles are view-only;
//  - a student (/app/organization/:slug): each tile opens its opportunity (program.href).
// Styles: styles/org/org-profile.css (op-* classes).

const PROGRAM_ICON = { competition: 'emoji_events', workshop: 'construction', course: 'school', event: 'event' }

/**
 * org:      { name, logo, verified, typeLabel, location, joinedYear, description, website, email }
 * hideEmail: true on the student's view, where the organization's email is private
 * stats:    [{ icon, value (null = loading), label }]
 * programs: null while loading, else [{ key, name, meta, type, href? }]
 */
// `extra`: optional cards shown after Programs (the student view adds the organization's posts).
export default function OrgProfileView({ ar, org, stats, programs, emptyProgramsText, hideEmail = false, extra = null }) {
    const t = (arText, enText) => (ar ? arText : enText)
    const websiteLabel = org.website ? org.website.replace(/^https?:\/\//, '').replace(/\/$/, '') : ''

    const tileContent = (p) => (
        <>
            <span className="op-program__icon material-symbols-outlined" aria-hidden="true">{PROGRAM_ICON[p.type] || 'event'}</span>
            <div className="op-program__text">
                <p className="op-program__name"><bdi>{p.name}</bdi></p>
                <p className="op-program__meta">{p.meta}</p>
            </div>
        </>
    )

    return (
        <>
            {/* Identity: cover, logo, name, facts, key numbers */}
            <section className="op-hero row-animated" style={{ '--stagger-idx': 0 }}>
                <div className="op-hero__cover" aria-hidden="true" />
                <div className="op-hero__main">
                    <div className="op-hero__logo" translate="no">
                        {org.logo ? <img src={org.logo} alt="" /> : orgInitials(org.name)}
                    </div>
                    <div className="op-hero__identity">
                        <div className="op-hero__name-row">
                            <h2 className="op-hero__name" dir="auto">{org.name}</h2>
                            {org.verified && (
                                <span className="op-verified" title={t('مؤسسة موثّقة', 'Verified institution')}>
                                    <span className="material-symbols-outlined" aria-hidden="true">verified</span>
                                    {t('موثّقة', 'Verified')}
                                </span>
                            )}
                        </div>
                        <ul className="op-hero__facts">
                            {org.typeLabel && (
                                <li><span className="material-symbols-outlined" aria-hidden="true">apartment</span>{org.typeLabel}</li>
                            )}
                            {org.location && (
                                <li><span className="material-symbols-outlined" aria-hidden="true">location_on</span><bdi>{org.location}</bdi></li>
                            )}
                            <li>
                                <span className="material-symbols-outlined" aria-hidden="true">calendar_month</span>
                                {org.joinedYear ? t(`على Eventify منذ ${org.joinedYear}`, `On Eventify since ${org.joinedYear}`) : t('على Eventify', 'On Eventify')}
                            </li>
                        </ul>
                    </div>
                </div>

                {/* Key numbers */}
                <dl className="op-stats">
                    {stats.map(stat => (
                        <div className="op-stat" key={stat.icon}>
                            <span className="op-stat__icon material-symbols-outlined" aria-hidden="true">{stat.icon}</span>
                            <div>
                                <dd className="op-stat__num">{stat.value === null ? '—' : <AnimatedCounter value={stat.value} suffix="" />}</dd>
                                <dt className="op-stat__label">{stat.label}</dt>
                            </div>
                        </div>
                    ))}
                </dl>
            </section>

            {/* Sections, one column: about, contact, programs */}
            <div className="op-grid">
                <div className="op-col">
                    {/* About */}
                    <section className="op-card row-animated" style={{ '--stagger-idx': 1 }}>
                        <header className="op-card__head">
                            <span className="op-card__icon material-symbols-outlined" aria-hidden="true">info</span>
                            <h3 className="op-card__title">{t('نبذة عن المنظمة', 'About the organization')}</h3>
                        </header>
                        <div className="op-card__body">
                            {org.description ? (
                                <p className="op-about"><bdi>{org.description}</bdi></p>
                            ) : (
                                <p className="op-empty">{t('لم تُضف المنظمة وصفاً بعد.', 'This organization has not added a description yet.')}</p>
                            )}
                        </div>
                    </section>

                    {/* Contact */}
                    <section className="op-card row-animated" style={{ '--stagger-idx': 3 }}>
                        <header className="op-card__head">
                            <span className="op-card__icon material-symbols-outlined" aria-hidden="true">contact_mail</span>
                            <h3 className="op-card__title">{t('التواصل والموقع', 'Contact and location')}</h3>
                        </header>
                        <dl className="op-list op-list--cols">
                            <div className="op-field">
                                <span className="op-field__icon material-symbols-outlined" aria-hidden="true">language</span>
                                <div className="op-field__text">
                                    <dt>{t('الموقع الإلكتروني', 'Website')}</dt>
                                    <dd>
                                        {org.website ? (
                                            <a className="op-field__link" href={org.website} target="_blank" rel="noopener noreferrer"><bdi>{websiteLabel}</bdi></a>
                                        ) : '—'}
                                    </dd>
                                </div>
                            </div>
                            {!hideEmail && <div className="op-field">
                                <span className="op-field__icon material-symbols-outlined" aria-hidden="true">mail</span>
                                <div className="op-field__text">
                                    <dt>{t('البريد الإلكتروني للعمل', 'Work email')}</dt>
                                    <dd>
                                        {org.email ? (
                                            <a className="op-field__link" href={`mailto:${org.email}`}><bdi>{org.email}</bdi></a>
                                        ) : '—'}
                                    </dd>
                                </div>
                            </div>}
                            <div className="op-field">
                                <span className="op-field__icon material-symbols-outlined" aria-hidden="true">location_on</span>
                                <div className="op-field__text">
                                    <dt>{t('الموقع', 'Location')}</dt>
                                    <dd><bdi>{org.location || '—'}</bdi></dd>
                                </div>
                            </div>
                        </dl>
                    </section>

                    {/* Programs */}
                    <section className="op-card row-animated" style={{ '--stagger-idx': 2 }}>
                        <header className="op-card__head">
                            <span className="op-card__icon material-symbols-outlined" aria-hidden="true">event_note</span>
                            <h3 className="op-card__title">{t('البرامج والمبادرات', 'Programs and initiatives')}</h3>
                        </header>
                        <div className="op-card__body op-card__body--flush">
                            {programs === null && <p className="op-empty op-pad">{t('جارٍ تحميل البرامج...', 'Loading programs...')}</p>}
                            {programs !== null && programs.length === 0 && (
                                <p className="op-empty op-pad">{emptyProgramsText || t('لا توجد برامج منشورة بعد.', 'No published programs yet.')}</p>
                            )}
                            {programs?.length > 0 && (
                                <ul className="op-programs">
                                    {programs.map(p => (p.href ? (
                                        <li key={p.key}>
                                            <Link className="op-program op-program--link" to={p.href} aria-label={t(`عرض الفرصة: ${p.name}`, `View opportunity: ${p.name}`)}>
                                                {tileContent(p)}
                                                <span className="op-program__cta">
                                                    {t('عرض الفرصة', 'View')}
                                                    <span className="material-symbols-outlined" aria-hidden="true">{ar ? 'arrow_back' : 'arrow_forward'}</span>
                                                </span>
                                            </Link>
                                        </li>
                                    ) : (
                                        <li className="op-program" key={p.key}>{tileContent(p)}</li>
                                    )))}
                                </ul>
                            )}
                        </div>
                    </section>

                    {extra}
                </div>
            </div>
        </>
    )
}
