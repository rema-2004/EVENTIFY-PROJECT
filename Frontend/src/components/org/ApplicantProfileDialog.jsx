import { useEffect, useRef } from 'react'
import { APP_TIME_ZONE } from '../../utils/dateTime'

// Applicant profile window on the organization's Applicants page.
// Everything shown comes from the registration's `user` (UserResource) that
// GET /org/events/{slug}/registrations already returns — no extra request.
// Styled by .applicant-profile in styles/org/org-applicants.css.

const STATUS_LABEL = {
    pending: { en: 'Pending', ar: 'قيد المراجعة' },
    accepted: { en: 'Accepted', ar: 'مقبول' },
    rejected: { en: 'Rejected', ar: 'مرفوض' },
    cancelled: { en: 'Cancelled', ar: 'ملغى' },
}

function formatDate(iso, isRtl) {
    if (!iso) return ''
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    return d.toLocaleDateString(isRtl ? 'ar' : 'en', { timeZone: APP_TIME_ZONE, year: 'numeric', month: 'short', day: 'numeric' })
}

function Section({ icon, title, children }) {
    return (
        <section className="applicant-profile__section">
            <h4 className="applicant-profile__heading">
                <span className="material-symbols-outlined" aria-hidden="true">{icon}</span>
                {title}
            </h4>
            {children}
        </section>
    )
}

export default function ApplicantProfileDialog({ applicant, isRtl, onClose }) {
    const ref = useRef(null)
    const open = Boolean(applicant)

    useEffect(() => {
        const dialog = ref.current
        if (!dialog) return
        if (open && !dialog.open) dialog.showModal()
        if (!open && dialog.open) dialog.close()
    }, [open])

    const t = (en, ar) => (isRtl ? ar : en)
    const u = applicant?.user || {}
    const skills = Array.isArray(u.skills) ? u.skills : []
    const interests = Array.isArray(u.interests) ? u.interests : []
    const experience = Array.isArray(u.experience) ? u.experience.filter(x => x && x.title) : []
    const status = STATUS_LABEL[applicant?.status]

    return (
        <dialog
            ref={ref}
            className="applicant-profile"
            dir={isRtl ? 'rtl' : 'ltr'}
            aria-labelledby="applicant-profile-name"
            // Esc key or a click on the dark backdrop closes it.
            onCancel={(e) => { e.preventDefault(); onClose() }}
            onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
        >
            {applicant && (
                <>
                    <button type="button" className="applicant-profile__close" aria-label={t('Close', 'إغلاق')} onClick={onClose}>
                        <span className="material-symbols-outlined" aria-hidden="true">close</span>
                    </button>

                    {/* Cover + content scroll together, so the avatar overlapping the cover is never clipped. */}
                    <div className="applicant-profile__scroll">
                    <div
                        className="applicant-profile__cover"
                        style={u.cover_image ? { backgroundImage: `url("${u.cover_image}")` } : undefined}
                    />

                    <div className="applicant-profile__body">
                        <div className="applicant-profile__identity">
                            <div className="applicant-profile__avatar">
                                {u.avatar
                                    ? <img src={u.avatar} alt="" />
                                    : <span>{String(u.name || '?').trim().charAt(0).toUpperCase()}</span>}
                            </div>
                            <div className="applicant-profile__who">
                                <h3 id="applicant-profile-name">{u.name || applicant.name}</h3>
                                {u.headline && <p className="applicant-profile__headline" dir="auto">{u.headline}</p>}
                                {u.location && (
                                    <p className="applicant-profile__meta">
                                        <span className="material-symbols-outlined" aria-hidden="true">location_on</span>
                                        <span dir="auto">{u.location}</span>
                                    </p>
                                )}
                            </div>
                        </div>

                        <div className="applicant-profile__chips">
                            {status && <span className="applicant-profile__chip">{isRtl ? status.ar : status.en}</span>}
                            {applicant.registeredAt && (
                                <span className="applicant-profile__chip applicant-profile__chip--muted">
                                    {t('Applied', 'تقدّم')} {formatDate(applicant.registeredAt, isRtl)}
                                </span>
                            )}
                            {applicant.teamName && (
                                <span className="applicant-profile__chip applicant-profile__chip--muted">
                                    {t('Team', 'الفريق')}: {applicant.teamName}
                                </span>
                            )}
                        </div>

                        {applicant.rejectionReason && (
                            <p className="applicant-profile__reason">
                                {t('Rejection reason', 'سبب الرفض')}: {applicant.rejectionReason}
                            </p>
                        )}

                        <Section icon="person" title={t('About', 'نبذة')}>
                            <p className="applicant-profile__text" dir="auto">
                                {u.about || <span className="applicant-profile__empty">{t('No bio added.', 'لم يضف نبذة.')}</span>}
                            </p>
                        </Section>

                        <Section icon="psychology" title={t('Skills', 'المهارات')}>
                            {skills.length > 0
                                ? <div className="skills-list">{skills.map(s => <span key={s} className="skill-chip">{s}</span>)}</div>
                                : <p className="applicant-profile__empty">{t('No skills added.', 'لم يضف مهارات.')}</p>}
                        </Section>

                        <Section icon="interests" title={t('Interests', 'الاهتمامات')}>
                            {interests.length > 0
                                ? <div className="skills-list">{interests.map(s => <span key={s} className="skill-chip">{s}</span>)}</div>
                                : <p className="applicant-profile__empty">{t('No interests added.', 'لم يضف اهتمامات.')}</p>}
                        </Section>

                        <Section icon="work" title={t('Experience', 'الخبرات')}>
                            {experience.length > 0 ? (
                                <ul className="applicant-profile__list">
                                    {experience.map((x, i) => (
                                        <li key={`${x.title}-${i}`}>
                                            <p className="applicant-profile__item-title" dir="auto">{x.title}</p>
                                            {(x.organization || x.period) && (
                                                <p className="applicant-profile__meta" dir="auto">
                                                    {[x.organization, x.period].filter(Boolean).join(' · ')}
                                                </p>
                                            )}
                                            {x.description && <p className="applicant-profile__text" dir="auto">{x.description}</p>}
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="applicant-profile__empty">{t('No experience added.', 'لم يضف خبرات.')}</p>}
                        </Section>

                        <Section icon="description" title={t('CV', 'السيرة الذاتية')}>
                            {u.has_cv ? (
                                <p className="applicant-profile__text">
                                    <span dir="auto">{u.cv_name || 'CV'}</span>
                                    <span className="applicant-profile__note">
                                        {t(' — downloading the file is not available yet.', ' — تنزيل الملف غير متاح بعد.')}
                                    </span>
                                </p>
                            ) : <p className="applicant-profile__empty">{t('No CV uploaded.', 'لم يرفع سيرة ذاتية.')}</p>}
                        </Section>

                        {(u.email || u.phone) && (
                            <Section icon="contact_mail" title={t('Contact', 'التواصل')}>
                                <div className="applicant-profile__contact">
                                    {u.email && (
                                        <a href={`mailto:${u.email}`} dir="ltr">
                                            <span className="material-symbols-outlined" aria-hidden="true">mail</span>{u.email}
                                        </a>
                                    )}
                                    {u.phone && (
                                        <a href={`tel:${u.phone}`} dir="ltr">
                                            <span className="material-symbols-outlined" aria-hidden="true">call</span>{u.phone}
                                        </a>
                                    )}
                                </div>
                            </Section>
                        )}
                    </div>
                    </div>

                    <div className="applicant-profile__footer">
                        <button type="button" className="btn-secondary" onClick={onClose}>{t('Close', 'إغلاق')}</button>
                    </div>
                </>
            )}
        </dialog>
    )
}
