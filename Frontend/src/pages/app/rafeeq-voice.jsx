import AppLangToggle from '../../components/app/AppLangToggle'
import AppPageHead from '../../components/app/AppPageHead'
import AppFooter from '../../components/app/AppFooter'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLanguage } from '../../hooks/useLanguage'
import { sendChatMessage, playTTSAudio } from '../../services/aiService'

const RAFEEQ_GRADIENT = 'linear-gradient(135deg, #FF4D2E 0%, #0E1116 100%)'

export default function RafeeqVoice() {
    const { language } = useLanguage()
    const ar = language === 'ar'
    const navigate = useNavigate()

    const [isListening, setIsListening] = useState(false)
    const [isThinking, setIsThinking] = useState(false)
    const [isSpeaking, setIsSpeaking] = useState(false)
    const [transcript, setTranscript] = useState('')
    const [aiResponse, setAiResponse] = useState('')
    const [status, setStatus] = useState('')

    const recognitionRef = useRef(null)
    const currentAudioRef = useRef(null)

    useEffect(() => {
        return () => {
            recognitionRef.current?.abort()
            currentAudioRef.current?.pause()
        }
    }, [])

    function returnToText() {
        recognitionRef.current?.stop()
        currentAudioRef.current?.pause()
        navigate('/app/rafeeq', { state: transcript ? { transcript } : null })
    }

    async function handleProcessVoice(spokenText) {
        if (!spokenText.trim()) return
        setIsListening(false)
        setIsThinking(true)
        setStatus(ar ? 'رفيق يفكر في الرد...' : 'Rafeeq is thinking...')

        try {
            const result = await sendChatMessage({ message: spokenText })
            setAiResponse(result.content)
            setIsThinking(false)
            setIsSpeaking(true)
            setStatus(ar ? 'رفيق يتحدث...' : 'Rafeeq is speaking...')

            // Play voice reply
            const audio = await playTTSAudio(result.content)
            if (audio) {
                currentAudioRef.current = audio
                audio.onended = () => {
                    setIsSpeaking(false)
                    setStatus(ar ? 'اضغط على الميكروفون للتحدث مجدداً.' : 'Tap the mic to speak again.')
                }
            } else {
                setIsSpeaking(false)
                setStatus(ar ? 'تم إنتاج الرد.' : 'Response generated.')
            }
        } catch (e) {
            console.error(e)
            setIsThinking(false)
            setIsSpeaking(false)
            setStatus(ar ? 'تعذّر الاتصال بخدمة الذكاء الاصطناعي.' : 'Could not connect to AI service.')
        }
    }

    function toggleListening() {
        if (isSpeaking) {
            currentAudioRef.current?.pause()
            setIsSpeaking(false)
        }

        if (isListening) {
            recognitionRef.current?.stop()
            setIsListening(false)
            return
        }

        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
        if (!SpeechRecognition) {
            setStatus(
                ar
                    ? 'الإدخال الصوتي غير مدعوم في هذا المتصفح. جرّب Chrome أو Edge.'
                    : 'Voice input is not supported in this browser. Try Chrome or Edge.'
            )
            return
        }

        const recognition = new SpeechRecognition()
        recognition.lang = ar ? 'ar-SA' : (navigator.language || 'en-US')
        recognition.interimResults = false
        recognition.maxAlternatives = 1

        recognition.onstart = () => {
            setIsListening(true)
            setTranscript('')
            setStatus(ar ? 'جارٍ الاستماع… تحدث الآن.' : 'Listening… speak now.')
        }

        recognition.onresult = (e) => {
            const captured = e.results[0][0].transcript
            setTranscript(captured)
            handleProcessVoice(captured)
        }

        recognition.onerror = (e) => {
            setIsListening(false)
            const msgs = {
                'not-allowed': ar ? 'تم رفض الوصول إلى الميكروفون.' : 'Microphone access was denied.',
                'service-not-allowed': ar ? 'المتصفح منع التعرف على الكلام.' : 'The browser blocked speech recognition.',
                'no-speech': ar ? 'لم يُكتشف أي كلام. حاول مرة أخرى.' : 'No speech detected. Try again.',
            }
            setStatus(msgs[e.error] || (ar ? 'فشل الإدخال الصوتي.' : 'Voice input failed.'))
        }

        recognition.onend = () => setIsListening(false)
        recognitionRef.current = recognition

        try {
            recognition.start()
        } catch {
            setIsListening(false)
            setStatus(ar ? 'تعذّر بدء الميكروفون.' : 'Could not start microphone.')
        }
    }

    return (
        <div className="flex min-h-screen flex-col bg-surface text-on-surface" dir={ar ? 'rtl' : 'ltr'}>
            <AppPageHead title="Rafeeq Voice | EVENTIFY" />

            {/* Header */}
            <header className="sticky top-0 z-50 flex h-16 w-full items-center border-b border-outline-variant/30 bg-surface/90 px-4 md:px-8 backdrop-blur-md">
                <div className="mx-auto flex w-full max-w-[900px] items-center justify-between">
                    <button
                        className="flex items-center gap-2 text-on-surface-variant transition-colors hover:text-on-surface"
                        type="button"
                        onClick={returnToText}
                    >
                        <span className="material-symbols-outlined">{ar ? 'arrow_forward' : 'arrow_back'}</span>
                        <span className="font-label-md text-label-md">{ar ? 'رجوع' : 'Back'}</span>
                    </button>

                    <div className="flex items-center gap-2">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full text-white" style={{ background: RAFEEQ_GRADIENT }}>
                            <span className="material-symbols-outlined text-xl">smart_toy</span>
                        </div>
                        <span className="font-title-md text-title-md font-bold">{ar ? 'رفيق الصوتي' : 'Rafeeq Voice'}</span>
                    </div>

                    <div className="flex items-center gap-3">
                        <AppLangToggle />
                        <div className="flex rounded-full bg-surface-container p-1">
                            <button
                                className="rounded-full px-3 py-1 font-label-sm text-label-sm text-on-surface-variant hover:text-on-surface"
                                type="button"
                                onClick={() => navigate('/app/rafeeq')}
                            >
                                {ar ? 'نص' : 'Text'}
                            </button>
                            <button
                                className="rounded-full px-3 py-1 font-label-sm text-label-sm shadow-sm"
                                style={{ backgroundColor: '#FF4D2E', color: '#fff' }}
                                type="button"
                            >
                                {ar ? 'صوت' : 'Voice'}
                            </button>
                        </div>
                    </div>
                </div>
            </header>

            {/* Voice Main Section */}
            <section className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
                <div className="flex w-full max-w-md flex-col items-center gap-6">
                    {/* Glowing Mic / Speaker Ring */}
                    <div className="relative mb-4">
                        <span
                            className={`pointer-events-none absolute -inset-10 rounded-full transition-all duration-500 ${
                                isSpeaking
                                    ? 'bg-[#FF4D2E]/25 animate-pulse scale-110'
                                    : isListening
                                    ? 'bg-[#FF4D2E]/20 animate-ping'
                                    : 'bg-[#FF4D2E]/5'
                            }`}
                        />
                        <button
                            className={`relative flex h-48 w-48 items-center justify-center rounded-full text-white shadow-2xl transition-all duration-300 hover:scale-105 active:scale-95 ${
                                isThinking ? 'animate-pulse' : ''
                            }`}
                            type="button"
                            onClick={toggleListening}
                            style={{ background: RAFEEQ_GRADIENT }}
                        >
                            <span
                                className="material-symbols-outlined"
                                style={{ fontSize: 96, fontVariationSettings: '"FILL" 1, "wght" 500' }}
                            >
                                {isSpeaking ? 'volume_up' : isThinking ? 'hourglass_top' : isListening ? 'graphic_eq' : 'mic'}
                            </span>
                        </button>
                    </div>

                    {/* Status & Speech Content */}
                    <div className="w-full space-y-3">
                        <p className="font-body-md text-on-surface-variant font-medium">
                            {status || (ar ? 'اضغط على الميكروفون وتحدث مع رفيق بصوتك' : 'Tap the mic and speak with Rafeeq')}
                        </p>

                        {/* User Transcription */}
                        {transcript && (
                            <div className="rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-3.5 text-sm text-on-surface shadow-sm text-start">
                                <span className="font-semibold text-xs text-[#FF4D2E] block mb-1">
                                    {ar ? 'أنت قلت:' : 'You said:'}
                                </span>
                                {transcript}
                            </div>
                        )}

                        {/* Rafeeq Voice Response */}
                        {aiResponse && (
                            <div className="rounded-xl border border-[#FF4D2E]/30 bg-surface-container-lowest p-4 text-sm text-on-surface shadow-sm text-start">
                                <div className="flex items-center gap-1.5 font-semibold text-xs text-primary mb-1.5">
                                    <span className="material-symbols-outlined text-sm">smart_toy</span>
                                    <span>{ar ? 'رد رفيق الصوتي:' : "Rafeeq's voice reply:"}</span>
                                </div>
                                <p className="leading-relaxed">{aiResponse}</p>
                            </div>
                        )}
                    </div>

                    <button
                        className="rounded-full border border-outline-variant px-6 py-2.5 font-label-md text-label-md transition-colors hover:bg-surface-container"
                        type="button"
                        onClick={returnToText}
                    >
                        {ar ? 'الانتقال إلى المحادثة النصية' : 'Switch to text chat'}
                    </button>
                </div>
            </section>

            <AppFooter />
        </div>
    )
}
