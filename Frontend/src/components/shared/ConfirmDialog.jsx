import { useEffect, useRef } from 'react'
import { useLanguage } from '../../hooks/useLanguage'

// Shared "are you sure?" dialog for delete actions (admin + organization pages).
// Styled by .confirm-dialog in styles/admin/admin.css, which those pages already load.
export default function ConfirmDialog({ open, title, message, confirmLabel, busy = false, onConfirm, onCancel }) {
    const { language } = useLanguage()
    const ar = language === 'ar'
    const ref = useRef(null)

    useEffect(() => {
        const dialog = ref.current
        if (!dialog) return
        if (open && !dialog.open) dialog.showModal()
        if (!open && dialog.open) dialog.close()
    }, [open])

    return (
        <dialog
            ref={ref}
            className="confirm-dialog"
            dir={ar ? 'rtl' : 'ltr'}
            style={{ position: 'fixed', inset: 0, margin: 'auto' }}
            aria-labelledby="confirm-dialog-title"
            // Esc key or a click on the dark backdrop cancels.
            onCancel={(e) => { e.preventDefault(); if (!busy) onCancel() }}
            onClick={(e) => { if (e.target === e.currentTarget && !busy) onCancel() }}
        >
            <h3 id="confirm-dialog-title">{title}</h3>
            {message && <p>{message}</p>}
            <div className="confirm-dialog__actions">
                <button type="button" className="btn-secondary" onClick={onCancel} disabled={busy}>
                    {ar ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                    type="button"
                    className="btn-primary"
                    style={{ background: 'var(--error, #B3261E)' }}
                    onClick={onConfirm}
                    disabled={busy}
                >
                    {confirmLabel || (ar ? 'حذف' : 'Delete')}
                </button>
            </div>
        </dialog>
    )
}
