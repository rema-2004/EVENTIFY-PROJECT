import { useEffect, useRef, useState } from 'react'
import { rafeeqService } from '../../../services/rafeeqService'
import {
    detectTextLanguage,
    speakRafeeqText,
    startBilingualVoiceCapture,
    stopRafeeqSpeech,
} from '../../../services/rafeeqSpeech'

const RAFEEQ_GRADIENT = 'linear-gradient(135deg, #FF7A3D 0%, #FF4D2E 58%, #E23B1C 100%)'

// Rafeeq's replies mark key words as **bold**; show them bold instead of printing the stars.
function renderBold(text) {
    return String(text || '').split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))
}

export default function RafeeqOnboardingAssistant({
    ar = true,
    profileDraft = {},
    initialGreeting = '',
    questions = [],
    onFieldsUpdated,
    onAllComplete,
    autoApply = true,
    compact = false,
}) {
    const [messages, setMessages] = useState([])
    const [questionsOverride, setQuestionsOverride] = useState(null)
    const [input, setInput] = useState('')
    const [loading, setLoading] = useState(false)
    const [isListening, setIsListening] = useState(false)
    const [voiceReplyOn, setVoiceReplyOn] = useState(false)
    const [voiceStatus, setVoiceStatus] = useState('')

    const listRef = useRef(null)
    const voiceCaptureRef = useRef(null)
    const msgIdRef = useRef(2)

    const currentQuestions = questionsOverride ?? questions
    const renderedMessages = initialGreeting
        ? [{ id: 'init-1', role: 'ai', content: initialGreeting }, ...messages]
        : messages

    useEffect(() => {
        if (listRef.current) {
            listRef.current.scrollTop = listRef.current.scrollHeight
        }
    }, [messages.length, initialGreeting, loading])

    useEffect(() => () => {
        voiceCaptureRef.current?.stop?.()
        stopRafeeqSpeech()
    }, [])

    const nextId = (prefix) => {
        msgIdRef.current += 1
        return `${prefix}-${msgIdRef.current}`
    }

    const activeQuestion = currentQuestions[0] || null
    const missingFields = currentQuestions.map((q) => q.field)

    const submitAnswer = async (text, fromVoice = false) => {
        const clean = String(text || '').trim()
        if (!clean || loading) return

        setMessages((prev) => [...prev, { id: nextId('u'), role: 'user', content: clean }])
        setLoading(true)

        const lang = detectTextLanguage(clean, ar ? 'ar' : 'en')
        const res = await rafeeqService.completeProfileGaps({
            message: clean,
            profileDraft,
            missingFields,
            language: lang,
            autoApply,
        })

        setLoading(false)

        if (!res) {
            const fallback = ar
                ? 'تعذّر الاتصال برفيق الآن، يمكنك إكمال الحقول يدوياً من التبويبات أعلاه.'
                : 'Could not reach Rafeeq right now; you can also edit the fields directly above.'
            setMessages((prev) => [...prev, { id: nextId('ai'), role: 'ai', content: fallback }])
            return
        }

        const reply = res.rafeeq_reply || ''
        if (reply) {
            setMessages((prev) => [...prev, { id: nextId('ai'), role: 'ai', content: reply }])
            if (voiceReplyOn || fromVoice) {
                speakRafeeqText(reply, lang)
            }
        }

        if (Array.isArray(res.questions)) {
            setQuestionsOverride(res.questions)
        }
        if (res.updated_fields && Object.keys(res.updated_fields).length > 0) {
            onFieldsUpdated?.(res.updated_fields, res.updated_profile || {}, res.questions || [])
        }
        if (Array.isArray(res.missing_fields) && res.missing_fields.length === 0) {
            onAllComplete?.(res.updated_profile || profileDraft, res.user || null)
        }
    }

    const handleFormSubmit = (e) => {
        e?.preventDefault?.()
        const text = input.trim()
        if (!text || loading) return
        setInput('')
        submitAnswer(text, false)
    }

    const toggleMic = () => {
        if (isListening) {
            voiceCaptureRef.current?.stop?.()
            voiceCaptureRef.current = null
            setVoiceStatus('')
            return
        }
        if (loading) return
        stopRafeeqSpeech()

        voiceCaptureRef.current = startBilingualVoiceCapture({
            ar,
            onListeningChange: (val) => setIsListening(val),
            onStatus: (msg) => setVoiceStatus(msg),
            onError: (msg) => setVoiceStatus(msg),
            onTranscript: (transcript) => {
                voiceCaptureRef.current = null
                submitAnswer(transcript, true)
            },
        })
    }

    return (
        <div
            dir={ar ? 'rtl' : 'ltr'}
            className={`rounded-2xl border border-[color:var(--accent)]/30 bg-white dark:bg-slate-900/80 shadow-md overflow-hidden ${compact ? '' : 'p-0'}`}
        >
            {/* Header */}
            <div
                className="px-4 py-3 text-white flex items-center justify-between gap-3"
                style={{ background: RAFEEQ_GRADIENT }}
            >
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[20px]" style={{ fontVariationSettings: '"FILL" 1' }}>
                            smart_toy
                        </span>
                    </div>
                    <div className="min-w-0">
                        <div className="text-sm font-bold leading-tight">
                            {ar ? 'رفيق — استكمال بياناتك تلقائياً' : 'Rafeeq — Profile Gap Assistant'}
                        </div>
                        <div className="text-[11px] text-white/90 truncate">
                            {currentQuestions.length > 0
                                ? (ar ? `متبقي ${currentQuestions.length} حقول ناقصة يسألك عنها رفيق` : `${currentQuestions.length} missing details Rafeeq can fill for you`)
                                : (ar ? 'ملفك مكتمل وجاهز!' : 'Your profile details are complete!')}
                        </div>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={() => {
                        const next = !voiceReplyOn
                        setVoiceReplyOn(next)
                        if (!next) stopRafeeqSpeech()
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                        voiceReplyOn ? 'bg-white text-[color:var(--accent)]' : 'bg-white/20 text-white hover:bg-white/30'
                    }`}
                >
                    <span className="material-symbols-outlined text-[14px]">
                        {voiceReplyOn ? 'volume_up' : 'volume_off'}
                    </span>
                    {ar ? 'صوت الرد' : 'Voice'}
                </button>
            </div>

            {/* Chat history */}
            <div ref={listRef} className="p-4 space-y-2.5 max-h-56 overflow-y-auto bg-[#FAFAF8] dark:bg-slate-950/60">
                {renderedMessages.map((m) => (
                    <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div
                            className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                                m.role === 'user'
                                    ? 'text-white rounded-be-sm'
                                    : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-gray-100 border border-black/10 dark:border-white/10 rounded-bs-sm shadow-xs'
                            }`}
                            style={m.role === 'user' ? { background: RAFEEQ_GRADIENT } : undefined}
                        >
                            {m.role === 'ai' ? renderBold(m.content) : m.content}
                        </div>
                    </div>
                ))}
                {loading && (
                    <div className="flex justify-start">
                        <div className="rounded-2xl rounded-bs-sm px-3.5 py-2 text-xs bg-white dark:bg-slate-900 border border-black/10 dark:border-white/10 text-gray-500">
                            {ar ? 'رفيق يعبّئ بياناتك...' : 'Rafeeq is filling in your details...'}
                        </div>
                    </div>
                )}
            </div>

            {/* Quick Select Options for active missing question (e.g. City / Major) */}
            {activeQuestion?.options?.length > 0 && !loading && (
                <div className="px-4 py-2.5 bg-white dark:bg-slate-900 border-t border-black/5 dark:border-white/10 flex flex-wrap gap-1.5">
                    {activeQuestion.options.map((opt) => (
                        <button
                            key={opt.key}
                            type="button"
                            onClick={() => submitAnswer(opt.label, false)}
                            className="text-[11px] font-semibold px-2.5 py-1 rounded-full border border-[color:var(--accent)]/35 bg-[color:var(--accent)]/5 text-slate-800 dark:text-gray-200 hover:bg-[color:var(--accent)] hover:text-white transition-colors cursor-pointer"
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>
            )}

            {/* Input / Voice Composer */}
            <div className="p-3 bg-white dark:bg-slate-900 border-t border-black/10 dark:border-white/10 space-y-2">
                {(isListening || voiceStatus) && (
                    <div className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-[color:var(--accent)]/10 text-[11px]">
                        <span className="font-medium truncate text-[color:var(--accent)]">
                            {voiceStatus || (ar ? 'جارٍ التسجيل...' : 'Recording...')}
                        </span>
                        <button
                            type="button"
                            onClick={toggleMic}
                            className="font-bold text-[color:var(--accent)] underline shrink-0"
                        >
                            {isListening ? (ar ? 'إيقاف وإرسال' : 'Stop & send') : (ar ? 'إخفاء' : 'Dismiss')}
                        </button>
                    </div>
                )}
                <form onSubmit={handleFormSubmit} className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={toggleMic}
                        disabled={loading}
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                            isListening
                                ? 'bg-red-500 text-white animate-pulse'
                                : 'border border-black/15 dark:border-white/15 text-gray-600 dark:text-gray-300 hover:text-[color:var(--accent)]'
                        }`}
                        title={ar ? 'أجب بالصوت' : 'Answer by voice'}
                    >
                        <span className="material-symbols-outlined text-[18px]">{isListening ? 'mic_off' : 'mic'}</span>
                    </button>
                    <input
                        type="text"
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        disabled={loading}
                        placeholder={activeQuestion?.prompt || (ar ? 'اكتب إجابتك لرفيق...' : 'Type your answer to Rafeeq...')}
                        className="flex-1 h-9 px-3 rounded-xl border border-black/15 dark:border-white/15 bg-[#FAFAF8] dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[color:var(--accent)]"
                    />
                    <button
                        type="submit"
                        disabled={loading || !input.trim()}
                        className="w-9 h-9 rounded-xl text-white flex items-center justify-center shrink-0 disabled:opacity-45 cursor-pointer"
                        style={{ background: RAFEEQ_GRADIENT }}
                        aria-label={ar ? 'إرسال' : 'Send'}
                    >
                        <span className="material-symbols-outlined text-[18px]">send</span>
                    </button>
                </form>
            </div>
        </div>
    )
}
