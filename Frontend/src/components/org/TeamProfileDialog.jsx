import { useEffect, useRef } from 'react'

// Team window on the organization's Applicants page: the team's details and
// its members. A member opens their full profile (ApplicantProfileDialog)
// through onOpenMember. Data: the team row (TeamResource) the page already has,
// plus `profiles` (user_id -> applicant) from the team members' registrations.
// Styled by .applicant-profile / .team-profile in styles/org/org-applicants.css.

const STATUS_LABEL = {
    submitted: { en: 'Awaiting review', ar: 'بانتظار المراجعة' },
    approved: { en: 'Approved', ar: 'مقبول' },
    rejected: { en: 'Rejected', ar: 'مرفوض' },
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

export default function TeamProfileDialog({ team, open, profiles, profilesLoading, isRtl, onOpenMember, onClose }) {
    const ref = useRef(null)
    const isOpen = Boolean(team) && open

    useEffect(() => {
        const dialog = ref.current
        if (!dialog) return
        if (isOpen && !dialog.open) dialog.showModal()
        if (!isOpen && dialog.open) dialog.close()
    }, [isOpen])

    const t = (en, ar) => (isRtl ? ar : en)
    const members = team?.members || []
    const skills = Array.isArray(team?.skills) ? team.skills : []
    const status = STATUS_LABEL[team?.submission_status]
    const count = team?.approved_members_count ?? members.length

    return (
        <dialog
            ref={ref}
            className="applicant-profile"
            dir={isRtl ? 'rtl' : 'ltr'}
            aria-labelledby="team-profile-name"
            onCancel={(e) => { e.preventDefault(); onClose() }}
            onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
        >
            {team && (
                <>
                    <button type="button" className="applicant-profile__close" aria-label={t('Close', 'إغلاق')} onClick={onClose}>
                        <span className="material-symbols-outlined" aria-hidden="true">close</span>
                    </button>

                    <div className="applicant-profile__scroll">
                        <div className="applicant-profile__cover" />

                        <div className="applicant-profile__body">
                            <div className="applicant-profile__identity">
                                <div className="applicant-profile__avatar">
                                    <span>{String(team.name || '?').trim().charAt(0).toUpperCase()}</span>
                                </div>
                                <div className="applicant-profile__who">
                                    <h3 id="team-profile-name" dir="auto">{team.name}</h3>
                                    <p className="applicant-profile__headline">
                                        {t('Leader', 'القائد')}: <span dir="auto">{team.leader?.name || '—'}</span>
                                    </p>
                                </div>
                            </div>

                            <div className="applicant-profile__chips">
                                {status && <span className="applicant-profile__chip">{isRtl ? status.ar : status.en}</span>}
                                <span className="applicant-profile__chip applicant-profile__chip--muted">
                                    {t('Members', 'الأعضاء')}: {count}{team.max_members ? ` / ${team.max_members}` : ''}
                                </span>
                            </div>

                            {team.rejection_reason && (
                                <p className="applicant-profile__reason">
                                    {t('Rejection reason', 'سبب الرفض')}: {team.rejection_reason}
                                </p>
                            )}

                            <Section icon="info" title={t('About the team', 'عن الفريق')}>
                                <p className="applicant-profile__text" dir="auto">
                                    {team.description || <span className="applicant-profile__empty">{t('No description added.', 'لم يضف الفريق وصفاً.')}</span>}
                                </p>
                            </Section>

                            <Section icon="psychology" title={t('Skills', 'المهارات')}>
                                {skills.length > 0
                                    ? <div className="skills-list">{skills.map(s => <span key={s} className="skill-chip">{s}</span>)}</div>
                                    : <p className="applicant-profile__empty">{t('No skills added.', 'لم يضف مهارات.')}</p>}
                            </Section>

                            <Section icon="groups" title={t('Members', 'الأعضاء')}>
                                <ul className="team-profile__members">
                                    {members.map((m) => {
                                        const profile = profiles?.[m.user_id]
                                        const u = profile?.user || {}
                                        const isLeader = m.role === 'leader' || m.user_id === team.leader?.id
                                        return (
                                            <li key={m.user_id}>
                                                <button
                                                    type="button"
                                                    className="team-profile__member"
                                                    disabled={!profile}
                                                    title={profile ? t('View profile', 'عرض الملف الشخصي') : undefined}
                                                    onClick={() => profile && onOpenMember(profile)}
                                                >
                                                    <span className="applicant-avatar" style={u.avatar ? { overflow: 'hidden' } : undefined}>
                                                        {u.avatar
                                                            ? <img src={u.avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                            : String(m.name || '?').trim().charAt(0).toUpperCase()}
                                                    </span>
                                                    <span className="team-profile__member-text">
                                                        <span className="team-profile__member-name" dir="auto">
                                                            {m.name}
                                                            {isLeader && <span className="team-profile__leader">{t('Leader', 'القائد')}</span>}
                                                        </span>
                                                        {u.headline && <span className="team-profile__member-meta" dir="auto">{u.headline}</span>}
                                                    </span>
                                                    {profile
                                                        ? <span className="material-symbols-outlined team-profile__chevron" aria-hidden="true">{isRtl ? 'chevron_left' : 'chevron_right'}</span>
                                                        : profilesLoading && <span className="team-profile__member-meta">{t('Loading…', 'جارٍ التحميل…')}</span>}
                                                </button>
                                            </li>
                                        )
                                    })}
                                </ul>
                            </Section>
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
