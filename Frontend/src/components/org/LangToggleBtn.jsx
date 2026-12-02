import { useContext } from 'react'
import { LanguageContext } from '../../context/language-context'

export default function LangToggleBtn({ small = false }) {
    const ctx = useContext(LanguageContext)
    const isAr = Boolean(ctx?.language?.startsWith('ar'))
    const label = isAr ? 'AR' : 'EN'
    // التلميح يوصف اللغة اللي رح ينتقل لها الزر، بلغة الواجهة الحالية
    const hint = isAr ? 'التبديل إلى الإنجليزية' : 'Switch to Arabic'
    return (
        <button
            className="lang-toggle icon-btn"
            type="button"
            title={hint}
            aria-label={hint}
            style={small ? { width: 36, height: 36 } : undefined}
        >
            <span style={{ fontSize: 12, fontWeight: 700, fontFamily: 'var(--font-mono)', letterSpacing: '0.05em' }}>
                {label}
            </span>
        </button>
    )
}
