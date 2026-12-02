import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

const MIN = 5
const MAX = 1000

/**
 * Asks for a rejection reason (up to 1000 characters; at least 5 unless `optional`) using the
 * same overlay + .confirm-dialog markup as the other confirmations
 * (.confirm-dialog lives in styles/admin/admin.css, loaded by admin and org pages).
 * `note` is an optional line under the box, e.g. "this reason is emailed to …".
 * `optional` lets the reason be left empty (the org applicant/team reject
 * endpoints accept no reason); `noteIcon` is the Material icon of the note.
 */
export default function ReasonDialog({ open, title, subtitle, note, noteIcon = 'mail', optional = false, confirmLabel, busy = false, isRtl = false, onCancel, onConfirm }) {
    const [reason, setReason] = useState('')

    // Every opening starts empty (a failed earlier attempt may have left text).
    useEffect(() => { if (open) setReason('') }, [open])

    const close = () => { if (busy) return; setReason(''); onCancel() }

    // Escape closes it, like the other dialogs.
    useEffect(() => {
        if (!open) return undefined
        const onKey = (e) => { if (e.key === 'Escape') close() }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, busy])

    if (!open) return null

    const length = reason.trim().length
    const tooShort = optional ? false : length < MIN
    const submit = async () => {
        if (tooShort || busy) return
        const ok = await onConfirm(reason.trim())
        if (ok !== false) setReason('')
    }

    return createPortal(
        <div
            className="flex items-center justify-center p-4 fade-in"
            style={{
                // Above every page modal (the admin license preview sits at 99999).
                position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 100000,
                background: 'rgba(14, 17, 22, 0.45)', backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)',
            }}
            onClick={(e) => { if (e.target === e.currentTarget) close() }}
        >
            <div
                className="confirm-dialog fade-in-up"
                style={{ position: 'static', margin: 0, maxWidth: 480 }}
                dir={isRtl ? 'rtl' : 'ltr'}
                role="dialog"
                aria-modal="true"
                aria-labelledby="reason-dialog-title"
            >
                <h3 id="reason-dialog-title">{title}</h3>
                {subtitle && <p style={{ marginBottom: 12 }}>{subtitle}</p>}
                <textarea
                    style={{
                        display: 'block', width: '100%', minHeight: 110, resize: 'vertical',
                        padding: '10px 12px', borderRadius: 'var(--radius, 10px)',
                        border: '1px solid var(--border-strong, var(--border))',
                        background: 'var(--bg, transparent)', color: 'var(--text)',
                        fontFamily: 'inherit', fontSize: 14, lineHeight: 1.5,
                    }}
                    maxLength={MAX}
                    value={reason}
                    autoFocus
                    dir="auto"
                    disabled={busy}
                    placeholder={optional
                        ? (isRtl ? 'سبب الرفض (اختياري)' : 'Reason (optional)')
                        : (isRtl ? 'اكتب سبب الرفض (5 أحرف على الأقل)' : 'Write the reason (at least 5 characters)')}
                    aria-label={isRtl ? 'سبب الرفض' : 'Reason'}
                    onChange={(e) => setReason(e.target.value)}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginTop: 6, fontSize: 12, color: 'var(--text-muted)' }}>
                    <span>{tooShort && length > 0 ? (isRtl ? `أضف ${MIN - length} أحرف على الأقل` : `Add at least ${MIN - length} more characters`) : ''}</span>
                    <span dir="ltr">{reason.length} / {MAX}</span>
                </div>
                {note && (
                    <div
                        role="note"
                        style={{
                            display: 'flex', alignItems: 'flex-start', gap: 8, marginTop: 12, padding: '10px 12px',
                            // Translucent accent: readable on both light and dark surfaces.
                            borderRadius: 'var(--radius, 10px)', background: 'rgba(255, 77, 46, 0.10)',
                            border: '1px solid rgba(255, 77, 46, 0.35)',
                            color: 'var(--text)', fontSize: 13, lineHeight: 1.6,
                        }}
                    >
                        <span className="material-symbols-outlined" style={{ fontSize: 18, color: 'var(--accent)' }} aria-hidden="true">{noteIcon}</span>
                        <span>{note}</span>
                    </div>
                )}
                <div className="confirm-dialog__actions" style={{ marginTop: 20 }}>
                    <button type="button" className="btn-secondary" onClick={close} disabled={busy}>
                        {isRtl ? 'إلغاء' : 'Cancel'}
                    </button>
                    <button
                        type="button"
                        className="btn-primary"
                        style={{ background: 'var(--error, #B3261E)' }}
                        disabled={tooShort || busy}
                        onClick={submit}
                    >
                        {busy ? (isRtl ? 'جارٍ الرفض...' : 'Rejecting...') : (confirmLabel || (isRtl ? 'رفض' : 'Reject'))}
                    </button>
                </div>
            </div>
        </div>,
        document.body
    )
}
