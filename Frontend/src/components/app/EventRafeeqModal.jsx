import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { MotionModal } from '../shared/MotionPrimitives'
import { useAuth } from '../../hooks/useAuth'
import { rafeeqService } from '../../services/rafeeqService'
import {
    detectTextLanguage,
    speakRafeeqText,
    startBilingualVoiceCapture,
    stopRafeeqSpeech,
} from '../../services/rafeeqSpeech'

const RAFEEQ_GRADIENT = 'linear-gradient(135deg, #FF7A3D 0%, #FF4D2E 58%, #E23B1C 100%)'
const AUTO_SUMMARY_TRIGGER = '__AUTO_EVENT_SUMMARY__'

function renderScopedContent(text, onClose) {
    const parts = String(text || '').split(/(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*)/g)
    return parts.map((part, idx) => {
        const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part)
        if (linkMatch) {
            const [, label, href] = linkMatch
            if (href.startsWith('/')) {
                return (
                    <Link
                        key={`lnk-${idx}`}
                        to={href}
                        onClick={() => onClose?.()}
                        className="underline font-semibold text-[color:var(--accent)] hover:opacity-80"
                    >
                        {label}
                    </Link>
                )
            }
        }
        const boldMatch = /^\*\*([^*]+)\*\*$/.exec(part)
        if (boldMatch) {
            return <strong key={`b-${idx}`} className="font-bold">{boldMatch[1]}</strong>
        }
        return <span key={`t-${idx}`}>{part}</span>
    })
}

function EventRafeeqInner({ open, onClose, eventScope, ar }) {
    const { refresh: refreshAuth } = useAuth()
    const [mode, setMode] = useState(null) // null | 'voice' | 'text'
    const [messages, setMessages] = useState([])
    const [streamText, setStreamText] = useState('')
    const [loading, setLoading] = useState(false)
    const [input, setInput] = useState('')
    const [isListening, setIsListening] = useState(false)
    const [isSpeaking, setIsSpeaking] = useState(false)
    const [voiceStatus, setVoiceStatus] = useState('')
    const [lastSpokenText, setLastSpokenText] = useState('')

    const listRef = useRef(null)
    const voiceCaptureRef = useRef(null)
    const epochRef = useRef(0)
    const msgIdRef = useRef(1)

    const nextMsgId = (prefix) => {
        msgIdRef.current += 1
        return `${prefix}-${msgIdRef.current}`
    }

    const stopSpeech = () => {
        stopRafeeqSpeech()
        setIsSpeaking(false)
    }

    const stopListening = () => {
        voiceCaptureRef.current?.stop?.()
        voiceCaptureRef.current = null
        setIsListening(false)
    }

    const speakText = (text) => {
        speakRafeeqText(text, ar ? 'ar' : 'en', {
            onStart: () => setIsSpeaking(true),
            onEnd: () => setIsSpeaking(false),
        })
    }

    useEffect(() => {
        const onKeyDown = (e) => {
            if (e.key === 'Escape') onClose?.()
        }
        window.addEventListener('keydown', onKeyDown)
        return () => {
            window.removeEventListener('keydown', onKeyDown)
            stopRafeeqSpeech()
            voiceCaptureRef.current?.stop?.()
        }
    }, [onClose])

    useEffect(() => {
        if (listRef.current) {
            listRef.current.scrollTop = listRef.current.scrollHeight
        }
    }, [messages, streamText, loading])

    const title = eventScope?.title || (ar ? 'هذه الفعالية' : 'this opportunity')
    const uiLang = ar ? 'ar' : 'en'

    const runTurn = async ({ rawMessage, displayUserText = null, selectedMode }) => {
        if (loading) return
        const turnEpoch = ++epochRef.current
        const historySnapshot = messages
        const nextMessages = displayUserText
            ? [...historySnapshot, { id: nextMsgId('u'), role: 'user', content: displayUserText }]
            : [...historySnapshot]

        if (displayUserText) {
            setMessages(nextMessages)
        }
        setLoading(true)
        setStreamText('')

        const scopedPayload = { ...eventScope, mode: selectedMode }
        const isVoice = selectedMode === 'voice'
        const turnLanguage = detectTextLanguage(rawMessage, uiLang)

        const res = await rafeeqService.streamTurn({
            message: rawMessage,
            history: historySnapshot.map((m) => ({ role: m.role, content: m.content })),
            eventScope: scopedPayload,
            ephemeral: true,
            language: turnLanguage,
            voiceMode: isVoice,
            onDelta: !isVoice ? (partial) => {
                if (epochRef.current === turnEpoch) setStreamText(partial)
            } : null,
        })

        if (epochRef.current !== turnEpoch) return

        const reply = (res?.reply || '').trim() || (
            turnLanguage === 'en'
                ? 'Could not reach Rafeeq right now. Please try again in a moment.'
                : 'تعذّر الوصول لرفيق حالياً، حاول مرة ثانية بعد لحظات.'
        )

        setStreamText('')
        setLoading(false)
        setMessages((prev) => [...prev, { id: nextMsgId('ai'), role: 'ai', content: reply }])

        if (res?.fromServer && Array.isArray(res?.actions) && res.actions.some((a) => a.ok)) {
            refreshAuth().catch(() => {})
        }

        if (isVoice) {
            const ttsBody = res?.voice?.tts_text || reply
            setLastSpokenText(ttsBody)
            speakText(ttsBody)
        }
    }

    const handlePickMode = (pickedMode) => {
        stopSpeech()
        stopListening()
        if (pickedMode === 'voice' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
            try { window.speechSynthesis.getVoices() } catch { /* warm up voices inside click */ }
        }
        setMode(pickedMode)
        setMessages([])
        setStreamText('')
        setVoiceStatus('')
        setLastSpokenText('')
        runTurn({
            rawMessage: AUTO_SUMMARY_TRIGGER,
            displayUserText: null,
            selectedMode: pickedMode,
        })
    }

    const handleSendText = (e) => {
        e?.preventDefault?.()
        const text = input.trim()
        if (!text || loading || !mode) return
        setInput('')
        runTurn({ rawMessage: text, displayUserText: text, selectedMode: mode })
    }

    const handleQuickAsk = (questionText) => {
        if (loading || !mode) return
        runTurn({ rawMessage: questionText, displayUserText: questionText, selectedMode: mode })
    }

    const toggleMic = () => {
        if (isListening) {
            stopListening()
            setVoiceStatus('')
            return
        }
        if (loading) return
        stopSpeech()

        voiceCaptureRef.current = startBilingualVoiceCapture({
            ar,
            onListeningChange: (val) => setIsListening(val),
            onStatus: (msg) => setVoiceStatus(msg),
            onError: (msg) => setVoiceStatus(msg),
            onTranscript: (transcript) => {
                voiceCaptureRef.current = null
                runTurn({ rawMessage: transcript, displayUserText: transcript, selectedMode: 'voice' })
            },
        })
    }

    const isTeamEvent = eventScope?.type === 'competition' || eventScope?.participation_type === 'team'
    const quickPrompts = ar
        ? [
              'هل تناسب الـ CV ومهاراتي؟',
              'اقترح لي أفكار مشاريع لها',
              ...(isTeamEvent ? ['اقترح لي أفرقة مناسبة'] : []),
              'سجّلني فيها',
              'شو الشروط المطلوبة؟',
          ]
        : [
              'Does this fit my CV & skills?',
              'Suggest project/prep ideas',
              ...(isTeamEvent ? ['Suggest open teams'] : []),
              'Register me for this',
              'What are the requirements?',
          ]

    return (
        <MotionModal
            open={open}
            onBackdropClick={onClose}
            overlayClassName="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-3 sm:p-4"
            panelClassName="w-full max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant/40 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
            dir={ar ? 'rtl' : 'ltr'}
            ariaLabel={ar ? `اسأل رفيق عن ${title}` : `Ask Rafeeq about ${title}`}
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
                                {ar ? 'رفيق — مساعد الفعالية' : 'Rafeeq — Event Assistant'}
                            </div>
                            <div className="text-[11px] text-white/90 truncate">{title}</div>
                        </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                        {mode && (
                            <button
                                type="button"
                                onClick={() => handlePickMode(mode === 'voice' ? 'text' : 'voice')}
                                className="px-2 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-[11px] font-semibold flex items-center gap-1 transition-colors"
                                title={ar ? 'تبديل الوضع' : 'Switch mode'}
                            >
                                <span className="material-symbols-outlined text-[15px]">
                                    {mode === 'voice' ? 'chat' : 'graphic_eq'}
                                </span>
                                {mode === 'voice' ? (ar ? 'نصي' : 'Text') : (ar ? 'صوتي' : 'Voice')}
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={onClose}
                            className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/30 flex items-center justify-center transition-colors"
                            aria-label={ar ? 'إغلاق' : 'Close'}
                        >
                            <span className="material-symbols-outlined text-[18px]">close</span>
                        </button>
                    </div>
                </div>

                {/* Scope Lock Banner */}
                <div className="px-4 py-2 bg-surface-container/60 border-b border-outline-variant/25 flex items-center justify-between gap-2 text-[11px] text-on-surface-variant">
                    <span className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[14px]" style={{ color: 'var(--accent)' }}>lock</span>
                        {ar
                            ? 'الأسئلة هنا مخصّصة لهذه الفعالية فقط'
                            : 'Questions here are scoped strictly to this event'}
                    </span>
                    {isSpeaking && (
                        <button
                            type="button"
                            onClick={stopSpeech}
                            className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-red-500/10 text-red-600 hover:bg-red-500/20 flex items-center gap-1"
                        >
                            <span className="material-symbols-outlined text-[13px]">stop_circle</span>
                            {ar ? 'إيقاف الصوت' : 'Stop audio'}
                        </button>
                    )}
                </div>

                {/* Body */}
                {!mode ? (
                    <div className="p-5 space-y-4">
                        <div className="text-center space-y-1.5">
                            <p className="text-sm font-bold text-on-surface">
                                {ar ? 'كيف بتحب رفيق يشرحلك هالفعالية؟' : 'How would you like Rafeeq to brief you?'}
                            </p>
                            <p className="text-xs text-on-surface-variant">
                                {ar
                                    ? 'اختار صوتي أو نصي وراح يعطيك الملخص فوراً بأسلوب عفوي وبسيط.'
                                    : 'Pick Voice or Text to get an instant, casual friend-style summary right away.'}
                            </p>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <button
                                type="button"
                                onClick={() => handlePickMode('voice')}
                                className="group rounded-xl border border-outline-variant/50 hover:border-[color:var(--accent)] hover:bg-[color:var(--accent)]/5 p-4 text-center space-y-2 transition-all"
                            >
                                <div
                                    className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center text-white shadow-sm group-hover:scale-105 transition-transform"
                                    style={{ background: RAFEEQ_GRADIENT }}
                                >
                                    <span className="material-symbols-outlined text-[24px]">record_voice_over</span>
                                </div>
                                <div className="font-bold text-sm text-on-surface">
                                    {ar ? 'صوتي' : 'Voice'}
                                </div>
                                <p className="text-[11px] text-on-surface-variant leading-relaxed">
                                    {ar ? 'يقرأ لك الملخص بصوته وتقدر تسأله بالمايك' : 'Speaks the summary aloud & listens via mic'}
                                </p>
                            </button>

                            <button
                                type="button"
                                onClick={() => handlePickMode('text')}
                                className="group rounded-xl border border-outline-variant/50 hover:border-[color:var(--accent)] hover:bg-[color:var(--accent)]/5 p-4 text-center space-y-2 transition-all"
                            >
                                <div className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center bg-surface-container-high text-on-surface group-hover:scale-105 transition-transform">
                                    <span className="material-symbols-outlined text-[24px]" style={{ color: 'var(--accent)' }}>chat_bubble</span>
                                </div>
                                <div className="font-bold text-sm text-on-surface">
                                    {ar ? 'نصي' : 'Text'}
                                </div>
                                <p className="text-[11px] text-on-surface-variant leading-relaxed">
                                    {ar ? 'يعرضلك الملخص فوراً وتكمل دردشة كتابة' : 'Instant readable summary & text Q&A'}
                                </p>
                            </button>
                        </div>
                    </div>
                ) : mode === 'voice' ? (
                    <div className="p-6 flex flex-col items-center justify-center text-center min-h-[300px] space-y-5">
                        {/* Voice Orb */}
                        <div className="relative flex items-center justify-center">
                            {(isSpeaking || isListening || loading) && (
                                <span
                                    className={`absolute w-28 h-28 rounded-full animate-ping opacity-20 ${
                                        isListening ? 'bg-red-500' : 'bg-[color:var(--accent)]'
                                    }`}
                                />
                            )}
                            <button
                                type="button"
                                onClick={isSpeaking ? stopSpeech : toggleMic}
                                disabled={loading}
                                className={`relative w-22 h-22 rounded-full text-white shadow-xl flex items-center justify-center transition-transform active:scale-95 disabled:opacity-60 ${
                                    isListening ? 'bg-red-500 scale-105' : ''
                                }`}
                                style={!isListening ? { background: RAFEEQ_GRADIENT } : undefined}
                                aria-label={
                                    isSpeaking
                                        ? (ar ? 'إيقاف الصوت' : 'Stop audio')
                                        : isListening
                                            ? (ar ? 'إيقاف وإرسال' : 'Stop & send')
                                            : (ar ? 'تحدث بالمايك' : 'Speak via mic')
                                }
                            >
                                <span className="material-symbols-outlined text-[36px]">
                                    {loading
                                        ? 'graphic_eq'
                                        : isSpeaking
                                            ? 'volume_up'
                                            : isListening
                                                ? 'mic_off'
                                                : 'mic'}
                                </span>
                            </button>
                        </div>

                        {/* Minimal Voice State Label (Voice-Only, no written transcript) */}
                        <div className="space-y-1.5 max-w-xs">
                            <p className="text-sm font-bold text-on-surface">
                                {loading
                                    ? (ar ? 'رفيق يجهّزلك الرد الصوتي...' : 'Preparing voice response...')
                                    : isListening
                                        ? (ar ? 'أسمعك الآن — تكلّم عن الفعالية' : 'Listening... speak about this event')
                                        : isSpeaking
                                            ? (ar ? 'رفيق يتحدث معك الآن...' : 'Rafeeq is speaking...')
                                            : (ar ? 'المحادثة الصوتية جاهزة' : 'Voice conversation ready')}
                            </p>
                            <p className="text-xs text-on-surface-variant">
                                {voiceStatus
                                    ? voiceStatus
                                    : isListening
                                        ? (ar ? 'اضغط على الزر عند الانتهاء للإرسال فوراً' : 'Tap the button when done to send')
                                        : (ar ? 'اضغط على المايك واسأل بصوتك بالعربي أو الإنجليزي' : 'Tap the mic and ask aloud in Arabic or English')}
                            </p>
                        </div>

                        {/* Voice Controls */}
                        <div className="flex flex-wrap items-center justify-center gap-2">
                            <button
                                type="button"
                                onClick={toggleMic}
                                disabled={loading}
                                className={`px-4 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 shadow-sm transition-all disabled:opacity-50 ${
                                    isListening ? 'bg-red-500' : ''
                                }`}
                                style={!isListening ? { background: RAFEEQ_GRADIENT } : undefined}
                            >
                                <span className="material-symbols-outlined text-[16px]">
                                    {isListening ? 'stop_circle' : 'mic'}
                                </span>
                                {isListening
                                    ? (ar ? 'إيقاف وإرسال' : 'Stop & send')
                                    : (ar ? 'اسأل بصوتك' : 'Ask aloud')}
                            </button>

                            {isSpeaking && (
                                <button
                                    type="button"
                                    onClick={stopSpeech}
                                    className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-red-500/30 bg-red-500/10 text-red-600 hover:bg-red-500/20 flex items-center gap-1.5 transition-colors"
                                >
                                    <span className="material-symbols-outlined text-[16px]">stop</span>
                                    {ar ? 'إيقاف الصوت' : 'Mute'}
                                </button>
                            )}

                            {!loading && !isListening && !isSpeaking && lastSpokenText && (
                                <button
                                    type="button"
                                    onClick={() => speakText(lastSpokenText)}
                                    className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-outline-variant/50 bg-surface-container text-on-surface hover:border-[color:var(--accent)] hover:text-[color:var(--accent)] flex items-center gap-1.5 transition-colors"
                                >
                                    <span className="material-symbols-outlined text-[16px]">replay</span>
                                    {ar ? 'إعادة السماع' : 'Replay'}
                                </button>
                            )}
                        </div>
                    </div>
                ) : (
                    <>
                        <div ref={listRef} className="p-4 space-y-3 overflow-y-auto min-h-[220px] max-h-[48vh]">
                            {messages.map((m) => {
                                const msgLang = detectTextLanguage(m.content, uiLang)
                                return (
                                    <div
                                        key={m.id}
                                        className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                                    >
                                        <div
                                            dir={msgLang === 'ar' ? 'rtl' : 'ltr'}
                                            className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                                                m.role === 'user'
                                                    ? 'text-white rounded-be-sm'
                                                    : 'bg-surface-container text-on-surface rounded-bs-sm border border-outline-variant/25'
                                            }`}
                                            style={m.role === 'user' ? { background: RAFEEQ_GRADIENT } : undefined}
                                        >
                                            {m.role === 'ai' ? renderScopedContent(m.content, onClose) : m.content}
                                            {m.role === 'ai' && (
                                                <div className="mt-1.5 flex items-center justify-end">
                                                    <button
                                                        type="button"
                                                        onClick={() => speakText(m.content)}
                                                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-on-surface-variant hover:text-[color:var(--accent)]"
                                                    >
                                                        <span className="material-symbols-outlined text-[13px]">volume_up</span>
                                                        {msgLang === 'en' ? 'Listen' : 'استماع'}
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )
                            })}

                            {loading && (
                                <div className="flex justify-start">
                                    <div className="max-w-[88%] rounded-2xl rounded-bs-sm px-3.5 py-2.5 text-xs leading-relaxed bg-surface-container text-on-surface border border-outline-variant/25 whitespace-pre-wrap">
                                        {streamText || (
                                            <span className="inline-flex items-center gap-2 text-on-surface-variant">
                                                <span className="w-2 h-2 rounded-full animate-pulse" style={{ background: 'var(--accent)' }} />
                                                {ar ? 'رفيق يجهّزلك الملخص...' : 'Rafeeq is preparing your summary...'}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>

                        {!loading && messages.length > 0 && (
                            <div className="px-4 pb-2 flex flex-wrap gap-1.5">
                                {quickPrompts.map((q) => (
                                    <button
                                        key={q}
                                        type="button"
                                        onClick={() => handleQuickAsk(q)}
                                        className="text-[11px] px-2.5 py-1 rounded-full border border-outline-variant/40 bg-surface-container/50 hover:border-[color:var(--accent)] hover:text-[color:var(--accent)] transition-colors"
                                    >
                                        {q}
                                    </button>
                                ))}
                            </div>
                        )}

                        <div className="p-3 border-t border-outline-variant/25 bg-surface-container-lowest space-y-2">
                            {(isListening || voiceStatus) && (
                                <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[color:var(--accent)]/8 border border-[color:var(--accent)]/20 text-[11px]">
                                    <span className="font-medium truncate" style={{ color: 'var(--accent)' }}>
                                        {voiceStatus || (ar ? 'جارٍ التسجيل...' : 'Recording...')}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => (isListening ? stopListening() : setVoiceStatus(''))}
                                        className="shrink-0 font-bold px-2 py-0.5 rounded-lg bg-white text-[color:var(--accent)] border border-[color:var(--accent)]/30 hover:bg-[color:var(--accent)] hover:text-white transition-colors"
                                    >
                                        {isListening ? (ar ? 'إيقاف وإرسال' : 'Stop & send') : (ar ? 'إخفاء' : 'Dismiss')}
                                    </button>
                                </div>
                            )}
                            <form onSubmit={handleSendText} className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={toggleMic}
                                    disabled={loading}
                                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-all ${
                                        isListening
                                            ? 'bg-red-500 text-white animate-pulse'
                                            : (mode === 'voice'
                                                ? 'text-white shadow-sm'
                                                : 'border border-outline-variant/50 text-on-surface-variant hover:text-[color:var(--accent)]')
                                    }`}
                                    style={!isListening && mode === 'voice' ? { background: RAFEEQ_GRADIENT } : undefined}
                                    title={ar ? 'اسأل بالصوت (عربي أو إنجليزي)' : 'Ask by voice (Arabic or English)'}
                                    aria-label={ar ? 'اسأل بالصوت' : 'Ask by voice'}
                                >
                                    <span className="material-symbols-outlined text-[20px]">
                                        {isListening ? 'mic_off' : 'mic'}
                                    </span>
                                </button>
                                <input
                                    type="text"
                                    value={input}
                                    onChange={(e) => setInput(e.target.value)}
                                    disabled={loading}
                                    placeholder={ar ? 'اسأل بالعربي أو الإنجليزي عن هذه الفعالية...' : 'Ask in English or Arabic about this event...'}
                                    className="flex-1 h-10 px-3 rounded-xl border border-outline-variant/50 bg-surface text-xs text-on-surface focus:outline-none focus:border-[color:var(--accent)]"
                                />
                                <button
                                    type="submit"
                                    disabled={loading || !input.trim()}
                                    className="w-10 h-10 rounded-xl text-white flex items-center justify-center shrink-0 disabled:opacity-45 transition-opacity"
                                    style={{ background: RAFEEQ_GRADIENT }}
                                    aria-label={ar ? 'إرسال' : 'Send'}
                                >
                                    <span className="material-symbols-outlined text-[19px]">send</span>
                                </button>
                            </form>
                        </div>
                    </>
                )}
        </MotionModal>
    )
}

export default function EventRafeeqModal({ open, onClose, eventScope, ar = true }) {
    return (
        <EventRafeeqInner
            key={eventScope?.slug || eventScope?.title || 'event'}
            open={Boolean(open && eventScope)}
            onClose={onClose}
            eventScope={eventScope}
            ar={ar}
        />
    )
}
