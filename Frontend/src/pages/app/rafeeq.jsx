import AppLangToggle from '../../components/app/AppLangToggle'
import AppPageHead from '../../components/app/AppPageHead'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../../hooks/useLanguage'
import { rafeeqService } from '../../services/rafeeqService'

const RAFEEQ_GRADIENT = 'linear-gradient(135deg, #FF7A3D 0%, #FF4D2E 58%, #E23B1C 100%)'
const CHATS_STORAGE_KEY = 'eventify_rafeeq_chats_v1'
const MEMORIES_STORAGE_KEY = 'eventify_rafeeq_memories_v1'
const SESSION_SEED = Date.now().toString(36)

function loadMemories() {
    try {
        const raw = localStorage.getItem(MEMORIES_STORAGE_KEY)
        if (!raw) return []
        const parsed = JSON.parse(raw)
        return Array.isArray(parsed) ? parsed : []
    } catch {
        return []
    }
}

function saveMemories(memories) {
    try {
        localStorage.setItem(MEMORIES_STORAGE_KEY, JSON.stringify(memories))
    } catch {
        // Ignore storage quota errors
    }
}

function sortChats(list) {
    return [...list].sort((a, b) => {
        const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))
        if (pinDiff !== 0) return pinDiff
        return (b.updatedAt || 0) - (a.updatedAt || 0)
    })
}

function loadChats() {
    try {
        const raw = localStorage.getItem(CHATS_STORAGE_KEY)
        if (!raw) return []
        const parsed = JSON.parse(raw)
        return Array.isArray(parsed) ? sortChats(parsed) : []
    } catch {
        return []
    }
}

function saveChats(chats) {
    try {
        localStorage.setItem(CHATS_STORAGE_KEY, JSON.stringify(chats))
    } catch {
        // Ignore storage quota errors
    }
}

function formatChatTitle(text) {
    const clean = String(text || '').trim().replace(/\s+/g, ' ')
    if (clean.length <= 36) return clean
    return `${clean.slice(0, 36)}…`
}

function formatChatTime(timestamp, ar) {
    try {
        return new Intl.DateTimeFormat(ar ? 'ar' : 'en', {
            hour: '2-digit',
            minute: '2-digit',
        }).format(new Date(timestamp))
    } catch {
        return ''
    }
}

function renderInlineRich(text, keyPrefix) {
    const tokenRe = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g
    const parts = String(text || '').split(tokenRe)
    return parts.map((part, idx) => {
        if (!part) return null
        const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part)
        if (linkMatch) {
            const [, label, href] = linkMatch
            const cleanHref = href.trim()
            if (cleanHref.startsWith('/')) {
                return (
                    <Link
                        key={`${keyPrefix}-l-${idx}`}
                        to={cleanHref}
                        className="rfq-msg-link"
                    >
                        <span>{label}</span>
                        <span className="material-symbols-outlined" style={{ fontSize: 12 }} aria-hidden="true">open_in_new</span>
                    </Link>
                )
            }
            if (/^https?:\/\//i.test(cleanHref)) {
                return (
                    <a
                        key={`${keyPrefix}-a-${idx}`}
                        href={cleanHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rfq-msg-link"
                    >
                        <span>{label}</span>
                        <span className="material-symbols-outlined" style={{ fontSize: 12 }} aria-hidden="true">open_in_new</span>
                    </a>
                )
            }
        }
        const boldMatch = /^\*\*([^*]+)\*\*$/.exec(part)
        if (boldMatch) {
            return (
                <strong key={`${keyPrefix}-b-${idx}`} className="font-bold text-on-surface">
                    {renderInlineRich(boldMatch[1], `${keyPrefix}-bi-${idx}`)}
                </strong>
            )
        }
        return <span key={`${keyPrefix}-t-${idx}`}>{part}</span>
    })
}

function RichMessageContent({ text }) {
    const blocks = String(text || '')
        .split(/\n{2,}/)
        .map((b) => b.trim())
        .filter(Boolean)

    if (blocks.length <= 1 && !String(text || '').includes('\n')) {
        return <div className="leading-relaxed">{renderInlineRich(text, 'single')}</div>
    }

    return (
        <div className="space-y-2.5 leading-relaxed">
            {blocks.map((block, bIdx) => {
                const lines = block.split('\n').map((l) => l.trim()).filter(Boolean)
                return (
                    <div key={`blk-${bIdx}`} className="space-y-1">
                        {lines.map((line, lIdx) => (
                            <p key={`ln-${bIdx}-${lIdx}`} className="m-0">
                                {renderInlineRich(line, `p-${bIdx}-${lIdx}`)}
                            </p>
                        ))}
                    </div>
                )
            })}
        </div>
    )
}

function buildDemoReply(promptText, ar) {
    const q = promptText.toLowerCase()
    if (q.includes('cv') || q.includes('سير')) {
        return {
            text: ar
                ? 'اطّلعت على ملفك: مهاراتك في الذكاء الاصطناعي وتطوير الويب قوية جداً، وإضافة مشروع تطبيقي حديث سترفع نسبة تطابقك في الفرص التقنية إلى أكثر من 92%.'
                : 'I checked your profile: your AI and web development skills are strong. Adding one recent applied project can boost your match score past 92%.',
        }
    }
    if (q.includes('team') || q.includes('فريق')) {
        return {
            text: ar
                ? 'يوجد حالياً 3 فرق تبحث عن أعضاء بمهارات برمجية وتحليل بيانات للمشاركة في تحديات هذا الشهر. يمكنك استعراضها وطلب الانضمام فوراً.'
                : 'There are currently 3 active teams looking for software and data members for this month’s challenges. You can review them and send a join request right away.',
        }
    }
    return {
        text: ar
            ? 'بناءً على اهتماماتك، أنصحك باستكشاف تحدي الابتكار العالمي وورش العمل التفاعلية القادمة هذا الأسبوع.'
            : 'Based on your interests, I recommend checking out the Global AI Innovation Challenge and this week’s interactive workshops.',
    }
}

function PeekingRobot({ phase, typingLength, ar }) {
    const scanOffset = ((typingLength % 12) - 6) * 0.45
    const pupilX = phase === 'watching'
        ? (ar ? 3.4 - scanOffset : 3.4 + scanOffset)
        : 2.2
    const pupilY = phase === 'watching' ? 4.4 : 1.5

    return (
        <>
            {/* Giant Orange Robot Head & Broad Shoulders Towering Behind Upper-Left of the Chat Box */}
            <div className={`rfq-peeker is-${phase}`} aria-hidden="true">
                <svg viewBox="0 0 340 204" className="w-full h-full overflow-visible">
                    <defs>
                        <linearGradient id="rfqOrangeShell" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stopColor="#FF8A3D" />
                            <stop offset="55%" stopColor="#FF5A1F" />
                            <stop offset="100%" stopColor="#E63E11" />
                        </linearGradient>
                        <linearGradient id="rfqOrangeShoulder" x1="0%" y1="0%" x2="0%" y2="100%">
                            <stop offset="0%" stopColor="#FF7A2F" />
                            <stop offset="100%" stopColor="#D9380D" />
                        </linearGradient>
                    </defs>

                    {/* Antenna */}
                    <line x1="170" y1="16" x2="170" y2="38" stroke="#FF6B2C" strokeWidth="7" strokeLinecap="round" />
                    <circle className="rfq-peeker-bulb" cx="170" cy="12" r="10" fill="#FF6B2C" />
                    <circle cx="166.5" cy="9" r="3" fill="#FFF4EC" opacity="0.85" />

                    {/* Broad Giant Orange Shoulders */}
                    <path
                        d="M16 202 C18 144 68 130 170 130 C272 130 322 144 324 202 Z"
                        fill="url(#rfqOrangeShoulder)"
                    />

                    {/* Side Robot Ears */}
                    <rect x="86" y="70" width="16" height="36" rx="8" fill="#E63E11" />
                    <rect x="238" y="70" width="16" height="36" rx="8" fill="#E63E11" />

                    {/* Giant Orange Head */}
                    <rect x="98" y="34" width="144" height="106" rx="34" fill="url(#rfqOrangeShell)" />
                    <path
                        d="M122 44 H218"
                        stroke="#FFF4EC"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        opacity="0.35"
                    />

                    {/* Dark Visor Screen */}
                    <rect x="114" y="52" width="112" height="66" rx="22" fill="#13161C" />
                    <path
                        d="M128 60 H208"
                        stroke="#FFFFFF"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        opacity="0.16"
                    />

                    {/* Big Expressive Glowing Eyes */}
                    <g className="rfq-peeker-eyes">
                        <circle cx="146" cy="85" r="14" fill="#FFF7F0" />
                        <circle cx="194" cy="85" r="14" fill="#FFF7F0" />
                        <g
                            className="rfq-peeker-pupil"
                            style={{ transform: `translate(${pupilX}px, ${pupilY}px)` }}
                        >
                            <circle cx="146" cy="85" r="7.5" fill="#FF5A1F" />
                            <circle cx="194" cy="85" r="7.5" fill="#FF5A1F" />
                            <circle cx="148.8" cy="82" r="2.6" fill="#FFFFFF" />
                            <circle cx="196.8" cy="82" r="2.6" fill="#FFFFFF" />
                        </g>
                    </g>
                </svg>
            </div>

            {/* Left Hand Firmly Holding the Left Edge of the Chat Box */}
            <div className={`rfq-bot-hand rfq-bot-hand--side is-${phase}`} aria-hidden="true">
                <svg viewBox="0 0 64 118" className="w-full h-full overflow-visible">
                    {/* Wrist & Palm Wrapping Around the Left Border */}
                    <path d="M0 32 C10 18 28 16 34 30 L34 88 C28 102 10 100 0 86 Z" fill="#E63E11" />
                    <rect x="18" y="22" width="18" height="74" rx="9" fill="#FF5A1F" />
                    {/* 4 Chunky Orange Fingers Gripping Tightly Over the Left Bezel */}
                    <rect x="26" y="14" width="32" height="18" rx="9" fill="#FF6B2C" stroke="#FFF7F0" strokeWidth="2.5" />
                    <rect x="28" y="37" width="34" height="19" rx="9.5" fill="#FF6B2C" stroke="#FFF7F0" strokeWidth="2.5" />
                    <rect x="28" y="61" width="34" height="19" rx="9.5" fill="#FF6B2C" stroke="#FFF7F0" strokeWidth="2.5" />
                    <rect x="26" y="84" width="30" height="17" rx="8.5" fill="#FF6B2C" stroke="#FFF7F0" strokeWidth="2.5" />
                    {/* Knuckle Highlights */}
                    <line x1="34" y1="20" x2="46" y2="20" stroke="#FFE4D6" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
                    <line x1="36" y1="43" x2="49" y2="43" stroke="#FFE4D6" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
                    <line x1="36" y1="67" x2="49" y2="67" stroke="#FFE4D6" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
                </svg>
            </div>

            {/* Right Hand Firmly Holding the Top Edge Beside His Head */}
            <div className={`rfq-bot-hand rfq-bot-hand--top is-${phase}`} aria-hidden="true">
                <svg viewBox="0 0 118 58" className="w-full h-full overflow-visible">
                    {/* Wrist & Palm Wrapping Over the Top Border */}
                    <path d="M24 0 C14 10 14 26 24 30 L94 30 C104 26 104 10 94 0 Z" fill="#E63E11" />
                    <rect x="20" y="16" width="78" height="18" rx="9" fill="#FF5A1F" />
                    {/* 4 Chunky Orange Fingers Gripping Down Over the Top Bezel */}
                    <rect x="14" y="22" width="18" height="31" rx="9" fill="#FF6B2C" stroke="#FFF7F0" strokeWidth="2.5" />
                    <rect x="38" y="23" width="19" height="33" rx="9.5" fill="#FF6B2C" stroke="#FFF7F0" strokeWidth="2.5" />
                    <rect x="62" y="23" width="19" height="33" rx="9.5" fill="#FF6B2C" stroke="#FFF7F0" strokeWidth="2.5" />
                    <rect x="86" y="22" width="17" height="30" rx="8.5" fill="#FF6B2C" stroke="#FFF7F0" strokeWidth="2.5" />
                    {/* Knuckle Highlights */}
                    <line x1="20" y1="31" x2="20" y2="42" stroke="#FFE4D6" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
                    <line x1="44" y1="32" x2="44" y2="45" stroke="#FFE4D6" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
                    <line x1="68" y1="32" x2="68" y2="45" stroke="#FFE4D6" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
                </svg>
            </div>
        </>
    )
}

export default function Rafeeq() {
    const { language } = useLanguage()
    const ar = language === 'ar'

    const [chats, setChats] = useState(loadChats)
    const [memories, setMemories] = useState(loadMemories)
    const [sidebarTab, setSidebarTab] = useState('chats')
    const [memoryDraft, setMemoryDraft] = useState('')
    const [activeChatId, setActiveChatId] = useState(null)
    const [sidebarOpen, setSidebarOpen] = useState(() => (
        typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
    ))
    const [message, setMessage] = useState('')
    const [replyTarget, setReplyTarget] = useState(null)
    const [copiedMsgId, setCopiedMsgId] = useState(null)
    const [isInputFocused, setIsInputFocused] = useState(false)
    const [isThinking, setIsThinking] = useState(false)
    const [streamingId, setStreamingId] = useState(null)
    const [streamedText, setStreamedText] = useState('')
    const [isReturning, setIsReturning] = useState(false)
    const [isListening, setIsListening] = useState(false)
    const [voiceReplyOn, setVoiceReplyOn] = useState(false)
    const [voiceStatus, setVoiceStatus] = useState('')
    const endRef = useRef(null)
    const inputRef = useRef(null)
    const copyTimerRef = useRef(null)
    const returnTimerRef = useRef(null)
    const timersRef = useRef([])
    const recognitionRef = useRef(null)
    const mediaRecorderRef = useRef(null)
    const audioChunksRef = useRef([])
    const spokenRef = useRef('')
    const sendPromptRef = useRef(null)
    const requestEpochRef = useRef(0)
    const nextIdRef = useRef(1)

    const activeChat = chats.find((c) => c.id === activeChatId) || null
    const messages = activeChat?.messages ?? []
    const shortTermWindowCount = Math.min(messages.length, 10)
    const isReplying = isThinking || Boolean(streamingId)
    const isTyping = !isListening && (isInputFocused || message.trim().length > 0)
    const robotPhase = isReplying ? 'hidden' : (isReturning ? 'returning' : (isTyping ? 'watching' : 'idle'))

    const speakText = (text) => {
        if (!text || typeof window === 'undefined' || !('speechSynthesis' in window)) return
        try {
            window.speechSynthesis.cancel()
            const utter = new SpeechSynthesisUtterance(text)
            utter.lang = ar ? 'ar-SA' : 'en-US'
            utter.rate = 1.02
            window.speechSynthesis.speak(utter)
        } catch {
            // ignore TTS errors
        }
    }

    const triggerRobotReturn = () => {
        setIsReturning(true)
        clearTimeout(returnTimerRef.current)
        returnTimerRef.current = window.setTimeout(() => {
            setIsReturning(false)
        }, 740)
    }

    useEffect(() => {
        let mounted = true
        rafeeqService.loadState().then((remote) => {
            if (!mounted || !remote) return
            if (Array.isArray(remote.conversations) && remote.conversations.length > 0) {
                setChats(sortChats(remote.conversations))
            }
            if (Array.isArray(remote.memories)) {
                setMemories(remote.memories)
            }
        })
        return () => { mounted = false }
    }, [])

    useEffect(() => {
        saveChats(chats)
    }, [chats])

    useEffect(() => {
        saveMemories(memories)
    }, [memories])

    useEffect(() => {
        endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
    }, [messages.length, isThinking, streamedText])

    const clearPendingTimers = () => {
        const wasActive = isThinking || Boolean(streamingId)
        requestEpochRef.current += 1
        timersRef.current.forEach((id) => {
            clearTimeout(id)
            clearInterval(id)
        })
        timersRef.current = []
        setIsThinking(false)
        setStreamingId(null)
        setStreamedText('')
        if (wasActive) triggerRobotReturn()
    }

    useEffect(() => () => {
        requestEpochRef.current += 1
        recognitionRef.current?.abort()
        if (mediaRecorderRef.current?.state === 'recording') {
            mediaRecorderRef.current.stop()
        }
        window.speechSynthesis?.cancel()
        clearTimeout(copyTimerRef.current)
        clearTimeout(returnTimerRef.current)
        timersRef.current.forEach((id) => {
            clearTimeout(id)
            clearInterval(id)
        })
    }, [])

    const closeSidebarOnMobile = () => {
        if (typeof window !== 'undefined' && window.innerWidth < 1024) {
            setSidebarOpen(false)
        }
    }

    const startNewChat = () => {
        clearPendingTimers()
        setReplyTarget(null)
        setActiveChatId(null)
        closeSidebarOnMobile()
    }

    const selectChat = (chatId) => {
        if (chatId === activeChatId) {
            closeSidebarOnMobile()
            return
        }
        clearPendingTimers()
        setReplyTarget(null)
        setActiveChatId(chatId)
        closeSidebarOnMobile()
    }

    const togglePinChat = (chatId, e) => {
        e?.stopPropagation()
        setChats((prev) => sortChats(
            prev.map((c) => (c.id === chatId ? { ...c, pinned: !c.pinned } : c)),
        ))
        rafeeqService.togglePin(chatId)
    }

    const handleCopyMessage = (msgId, text) => {
        if (!text) return
        navigator.clipboard?.writeText(text).catch(() => {})
        setCopiedMsgId(msgId)
        clearTimeout(copyTimerRef.current)
        copyTimerRef.current = window.setTimeout(() => setCopiedMsgId(null), 1600)
    }

    const handleReplyMessage = (msg, bodyText) => {
        setReplyTarget({
            id: msg.id,
            role: msg.role,
            text: bodyText,
        })
        inputRef.current?.focus()
    }

    const deleteChat = (chatId, e) => {
        e.stopPropagation()
        if (chatId === activeChatId) {
            clearPendingTimers()
            setReplyTarget(null)
            setActiveChatId(null)
        }
        setChats((prev) => prev.filter((c) => c.id !== chatId))
        rafeeqService.deleteConversation(chatId)
    }

    const clearAllChats = () => {
        clearPendingTimers()
        setReplyTarget(null)
        setActiveChatId(null)
        setChats([])
        rafeeqService.clearConversations()
    }

    const handleAddMemory = async (e) => {
        e.preventDefault()
        const clean = memoryDraft.trim()
        if (!clean) return
        setMemoryDraft('')
        const saved = await rafeeqService.addMemory({
            content: clean,
            category: 'preference',
            label: ar ? 'معلومة محفوظة' : 'Saved Note',
        })
        const nextItem = saved || {
            id: `mem-${Date.now()}`,
            category: 'preference',
            label: ar ? 'معلومة محفوظة' : 'Saved Note',
            content: clean,
            pinned: true,
        }
        setMemories((prev) => [nextItem, ...prev])
    }

    const handleDeleteMemory = (memId) => {
        setMemories((prev) => prev.filter((m) => m.id !== memId))
        rafeeqService.deleteMemory(memId)
    }

    const stopVoiceCapture = () => {
        recognitionRef.current?.stop()
        if (mediaRecorderRef.current?.state === 'recording') {
            mediaRecorderRef.current.stop()
        }
    }

    const toggleListening = async () => {
        if (isListening) {
            stopVoiceCapture()
            return
        }
        if (isThinking || streamingId) return

        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
        if (SpeechRecognition) {
            const recognition = new SpeechRecognition()
            recognition.lang = ar ? 'ar-SA' : (navigator.language || 'en-US')
            recognition.interimResults = false
            recognition.maxAlternatives = 1
            spokenRef.current = ''

            recognition.onstart = () => {
                setIsListening(true)
                setVoiceStatus(ar ? 'جارٍ تسجيل الصوت (Pipecat STT)… تحدّث الآن' : 'Recording voice (Pipecat STT)… speak now')
            }
            recognition.onresult = (e) => {
                const spoken = e.results?.[0]?.[0]?.transcript?.trim()
                if (spoken) {
                    spokenRef.current = spoken
                }
            }
            recognition.onerror = (e) => {
                spokenRef.current = ''
                const msgs = {
                    'not-allowed': ar ? 'تم رفض الوصول إلى الميكروفون.' : 'Microphone access was denied.',
                    'service-not-allowed': ar ? 'المتصفح منع التعرف على الكلام.' : 'The browser blocked speech recognition.',
                    'no-speech': ar ? 'لم يُكتشف أي كلام. حاول مرة أخرى.' : 'No speech detected. Try again.',
                }
                setVoiceStatus(msgs[e.error] || (ar ? 'تعذّر التقاط الصوت. حاول مرة أخرى.' : 'Voice input failed. Please try again.'))
            }
            recognition.onend = () => {
                setIsListening(false)
                const captured = spokenRef.current
                spokenRef.current = ''
                if (captured) {
                    setVoiceStatus('')
                    sendPromptRef.current?.(captured, { voiceMode: true })
                }
            }
            recognitionRef.current = recognition

            try {
                recognition.start()
                return
            } catch {
                setIsListening(false)
            }
        }

        // Pipecat server-side MediaRecorder fallback when Web Speech API is unavailable
        if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
            setVoiceStatus(
                ar
                    ? 'الإدخال الصوتي غير مدعوم في هذا المتصفح. جرّب Chrome أو Edge.'
                    : 'Voice input is not supported in this browser. Try Chrome or Edge.',
            )
            return
        }

        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
            const recorder = new MediaRecorder(stream)
            audioChunksRef.current = []
            recorder.ondataavailable = (ev) => {
                if (ev.data.size > 0) audioChunksRef.current.push(ev.data)
            }
            recorder.onstart = () => {
                setIsListening(true)
                setVoiceStatus(ar ? 'جارٍ تسجيل الصوت لباك اند Pipecat…' : 'Recording audio for Pipecat voice pipeline…')
            }
            recorder.onstop = async () => {
                setIsListening(false)
                stream.getTracks().forEach((t) => t.stop())
                const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' })
                setVoiceStatus(ar ? 'جارٍ تحويل الصوت إلى نص عبر Pipecat…' : 'Transcribing via Pipecat…')
                const res = await rafeeqService.transcribeAudio(blob, ar ? 'ar' : 'en')
                if (res?.ok && res?.text) {
                    setVoiceStatus('')
                    sendPromptRef.current?.(res.text, { voiceMode: true })
                } else {
                    setVoiceStatus(ar ? 'لم يتم تفعيل Whisper على السيرفر بعد؛ جرّب متصفح Chrome/Edge للإدخال الفوري.' : 'Server Whisper key is not configured; use Chrome/Edge for browser STT.')
                }
            }
            mediaRecorderRef.current = recorder
            recorder.start()
        } catch {
            setIsListening(false)
            setVoiceStatus(ar ? 'تعذّر الوصول إلى الميكروفون.' : 'Could not access microphone.')
        }
    }

    const sendPrompt = async (rawText, opts = {}) => {
        const clean = String(rawText || '').trim()
        if (!clean || isThinking || streamingId) return

        const myEpoch = ++requestEpochRef.current
        const targetChatId = activeChatId || `chat-${SESSION_SEED}-${nextIdRef.current++}`
        if (!activeChatId) {
            setActiveChatId(targetChatId)
        }

        const activeReply = replyTarget
            ? { role: replyTarget.role, snippet: formatChatTitle(replyTarget.text) }
            : null

        const userMsg = {
            id: `u-${nextIdRef.current++}`,
            role: 'user',
            text: { en: clean, ar: clean },
            ...(activeReply ? { replyTo: activeReply } : {}),
        }

        const priorMessages = activeChat?.messages ?? []

        setChats((prev) => {
            const exists = prev.some((c) => c.id === targetChatId)
            const now = Date.now()
            if (!exists) {
                return sortChats([
                    {
                        id: targetChatId,
                        title: formatChatTitle(clean),
                        pinned: false,
                        updatedAt: now,
                        messages: [userMsg],
                    },
                    ...prev,
                ])
            }
            const updated = prev.map((c) =>
                c.id === targetChatId
                    ? { ...c, updatedAt: now, messages: [...c.messages, userMsg] }
                    : c,
            )
            return sortChats(updated)
        })

        clearTimeout(returnTimerRef.current)
        setIsReturning(false)
        setReplyTarget(null)
        setMessage('')
        setIsThinking(true)

        const apiRes = await rafeeqService.sendTurn({
            message: clean,
            conversationId: activeChatId,
            history: priorMessages,
            longTermMemories: memories,
            replyTo: activeReply,
            language: ar ? 'ar' : 'en',
            voiceMode: Boolean(opts.voiceMode),
        })

        if (requestEpochRef.current !== myEpoch) return

        const replyText = apiRes?.reply || buildDemoReply(clean, ar).text
        const replyId = `ai-${nextIdRef.current++}`
        const delayMs = apiRes?.reply ? 90 : 520

        const thinkTimer = window.setTimeout(() => {
            if (requestEpochRef.current !== myEpoch) return
            setIsThinking(false)

            if (apiRes?.fromServer && apiRes?.conversation) {
                const serverChat = apiRes.conversation
                setActiveChatId(serverChat.id)
                setChats((prev) => {
                    const withoutTemp = prev.filter((c) => c.id !== targetChatId && c.id !== serverChat.id)
                    return sortChats([serverChat, ...withoutTemp])
                })
                if (Array.isArray(apiRes.memories)) {
                    setMemories(apiRes.memories)
                }
            } else {
                const aiMsg = {
                    id: replyId,
                    role: 'ai',
                    text: { en: replyText, ar: replyText },
                }
                setChats((prev) =>
                    prev.map((c) =>
                        c.id === targetChatId
                            ? { ...c, updatedAt: Date.now(), messages: [...c.messages, aiMsg] }
                            : c,
                    ),
                )
            }

            if (voiceReplyOn || opts.voiceMode) {
                speakText(replyText)
            }

            const renderedReplyId = apiRes?.ai_message?.id || replyId
            const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
            if (reduced) {
                triggerRobotReturn()
                return
            }

            setStreamingId(renderedReplyId)
            setStreamedText('')
            const words = replyText.split(' ')
            let idx = 0

            const streamInterval = window.setInterval(() => {
                idx = Math.min(words.length, idx + 3)
                setStreamedText(words.slice(0, idx).join(' '))
                if (idx >= words.length) {
                    clearInterval(streamInterval)
                    setStreamingId(null)
                    setStreamedText('')
                    triggerRobotReturn()
                }
            }, 26)
            timersRef.current.push(streamInterval)
        }, delayMs)

        timersRef.current.push(thinkTimer)
    }

    useEffect(() => {
        sendPromptRef.current = sendPrompt
    })

    return (
        <div className="rfq-shell" dir={ar ? 'rtl' : 'ltr'}>
            <AppPageHead title={ar ? 'رفيق AI | EVENTIFY' : 'Rafeeq AI | EVENTIFY'} />

            {/* Mobile Drawer Backdrop */}
            {sidebarOpen && (
                <div
                    className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] lg:hidden"
                    onClick={() => setSidebarOpen(false)}
                    aria-hidden="true"
                />
            )}

            {/* Collapsible Conversation History Sidebar */}
            <aside
                className={`rfq-sidebar flex flex-col h-full ${sidebarOpen ? '' : 'is-collapsed'}`}
                aria-label={ar ? 'سجل المحادثات' : 'Conversation history'}
                aria-hidden={!sidebarOpen}
            >
                {/* Platform Logo + Close Button */}
                <div className="rfq-sidebar-head">
                    <Link
                        className="flex items-center gap-2 shrink-0"
                        to="/app"
                        aria-label="EVENTIFY home"
                    >
                        <span
                            className="material-symbols-outlined text-[color:var(--accent)] text-[22px]"
                            style={{ fontVariationSettings: '"FILL" 1' }}
                        >
                            hub
                        </span>
                        <span className="font-headline-md text-base font-black text-[color:var(--accent)] tracking-tight">
                            EVENTIFY
                        </span>
                    </Link>

                    <button
                        type="button"
                        onClick={() => setSidebarOpen(false)}
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
                        aria-label={ar ? 'إغلاق سجل المحادثات' : 'Close conversation history'}
                        title={ar ? 'إغلاق السجل' : 'Close history'}
                    >
                        <span className="material-symbols-outlined lg:hidden" style={{ fontSize: 18 }}>close</span>
                        <span className="material-symbols-outlined hidden lg:inline" style={{ fontSize: 18 }}>
                            {ar ? 'chevron_right' : 'chevron_left'}
                        </span>
                    </button>
                </div>

                {/* New Chat Action + Sidebar Mode Switch (Chats vs Short/Long-Term Memory) */}
                <div className="px-3 pt-3 pb-2 shrink-0 flex flex-col gap-2">
                    <button
                        type="button"
                        onClick={() => {
                            setSidebarTab('chats')
                            startNewChat()
                        }}
                        className="w-full h-10 px-3.5 rounded-xl border border-outline-variant/70 bg-surface hover:border-[color:var(--accent)] hover:text-[color:var(--accent)] text-on-surface font-label-md text-label-md flex items-center justify-center gap-2 transition-colors shadow-xs"
                    >
                        <span className="material-symbols-outlined" style={{ fontSize: 18 }}>add</span>
                        <span>{ar ? 'محادثة جديدة' : 'New chat'}</span>
                    </button>

                    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-surface-container/70 border border-outline-variant/40">
                        <button
                            type="button"
                            onClick={() => setSidebarTab('chats')}
                            className={`h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                                sidebarTab === 'chats'
                                    ? 'bg-surface text-[color:var(--accent)] shadow-xs'
                                    : 'text-on-surface-variant hover:text-on-surface'
                            }`}
                        >
                            <span className="material-symbols-outlined" style={{ fontSize: 15 }}>forum</span>
                            <span>{ar ? 'المحادثات' : 'Chats'}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setSidebarTab('memory')}
                            className={`h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                                sidebarTab === 'memory'
                                    ? 'bg-surface text-[color:var(--accent)] shadow-xs'
                                    : 'text-on-surface-variant hover:text-on-surface'
                            }`}
                        >
                            <span className="material-symbols-outlined" style={{ fontSize: 15 }}>psychology</span>
                            <span>{ar ? 'الذاكرة' : 'Memory'}</span>
                        </button>
                    </div>
                </div>

                {sidebarTab === 'memory' ? (
                    <div className="flex-1 overflow-y-auto rfq-sidebar-scroll px-3 pb-4 flex flex-col gap-3">
                        {/* Short-Term Memory Section */}
                        <div className="rounded-xl border border-outline-variant/50 bg-surface p-3 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-[color:var(--accent)] flex items-center gap-1.5">
                                    <span className="material-symbols-outlined" style={{ fontSize: 15 }}>bolt</span>
                                    {ar ? 'الذاكرة قصيرة المدى' : 'Short-Term Memory'}
                                </span>
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[color:var(--accent)]/10 text-[color:var(--accent)]">
                                    {shortTermWindowCount}/10
                                </span>
                            </div>
                            <p className="text-[11px] text-on-surface-variant leading-relaxed">
                                {activeChat
                                    ? (ar
                                        ? `سياق الجلسة الحالية: «${activeChat.title}» (${shortTermWindowCount} رسائل نشطة في نافذة الحوار).`
                                        : `Active session: "${activeChat.title}" (${shortTermWindowCount} recent turns in buffer).`)
                                    : (ar ? 'لا توجد جلسة نشطة حالياً؛ تبدأ مع أول رسالة.' : 'No active session yet; starts with your first message.')}
                            </p>
                        </div>

                        {/* Long-Term Memory Section */}
                        <div className="rounded-xl border border-outline-variant/50 bg-surface p-3 flex flex-col gap-2.5">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-on-surface flex items-center gap-1.5">
                                    <span className="material-symbols-outlined text-[color:var(--accent)]" style={{ fontSize: 15 }}>database</span>
                                    {ar ? 'الذاكرة طويلة المدى' : 'Long-Term Memory'}
                                </span>
                                <span className="text-[10px] text-on-surface-variant">{memories.length}</span>
                            </div>

                            <form onSubmit={handleAddMemory} className="flex items-center gap-1.5">
                                <input
                                    type="text"
                                    value={memoryDraft}
                                    onChange={(e) => setMemoryDraft(e.target.value)}
                                    placeholder={ar ? 'أضف معلومة يتذكرها رفيق...' : 'Add fact to remember...'}
                                    className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border border-outline-variant/70 bg-surface-container-lowest text-[11px] text-on-surface focus:outline-none focus:border-[color:var(--accent)]"
                                />
                                <button
                                    type="submit"
                                    className="h-8 px-2.5 rounded-lg text-[11px] font-bold text-white shrink-0"
                                    style={{ background: RAFEEQ_GRADIENT }}
                                    aria-label={ar ? 'حفظ بالذاكرة' : 'Save memory'}
                                >
                                    +
                                </button>
                            </form>

                            {memories.length === 0 ? (
                                <p className="text-[11px] text-on-surface-variant/80 py-2 text-center">
                                    {ar ? 'يتعلم رفيق مهاراتك وأهدافك تلقائياً أثناء الحوار، أو يمكنك إضافتها هنا.' : 'Rafeeq learns your skills and goals automatically or you can add notes here.'}
                                </p>
                            ) : (
                                <div className="flex flex-col gap-1.5">
                                    {memories.map((mem) => (
                                        <div
                                            key={mem.id}
                                            className="group flex items-start justify-between gap-2 rounded-lg border border-outline-variant/40 bg-surface-container-lowest px-2.5 py-2"
                                        >
                                            <div className="min-w-0">
                                                <span className="block text-[10px] font-semibold text-[color:var(--accent)]">
                                                    {mem.label || mem.category}
                                                </span>
                                                <p className="text-[11px] text-on-surface leading-snug break-words">
                                                    {mem.content}
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteMemory(mem.id)}
                                                className="w-6 h-6 rounded flex items-center justify-center text-on-surface-variant hover:text-red-500 shrink-0"
                                                aria-label={ar ? 'حذف المعلومة' : 'Delete memory'}
                                            >
                                                <span className="material-symbols-outlined" style={{ fontSize: 14 }}>close</span>
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                ) : (
                <>
                {/* History Header */}
                <div className="px-4 pt-1 pb-1.5 flex items-center justify-between shrink-0">
                    <span className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
                        {ar ? 'سجل المحادثات' : 'History'}
                    </span>
                    {chats.length > 0 && (
                        <button
                            type="button"
                            onClick={clearAllChats}
                            className="font-label-sm text-label-sm text-on-surface-variant hover:text-red-500 transition-colors"
                        >
                            {ar ? 'مسح الكل' : 'Clear'}
                        </button>
                    )}
                </div>

                {/* History List */}
                <div className="flex-1 overflow-y-auto rfq-sidebar-scroll px-3 pb-4 flex flex-col gap-1.5">
                    {chats.length === 0 ? (
                        <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-8 gap-2 text-on-surface-variant">
                            <span className="material-symbols-outlined opacity-55" style={{ fontSize: 26 }}>
                                chat_bubble_outline
                            </span>
                            <p className="font-body-sm text-body-sm font-medium text-on-surface">
                                {ar ? 'لا توجد محادثات بعد' : 'No conversations yet'}
                            </p>
                            <p className="font-body-sm text-xs opacity-75">
                                {ar ? 'ابدأ محادثتك الأولى وستُحفظ هنا تلقائياً.' : 'Start a conversation and it will be saved here.'}
                            </p>
                        </div>
                    ) : (
                        chats.map((chat) => {
                            const isActive = chat.id === activeChatId
                            return (
                                <div
                                    key={chat.id}
                                    role="button"
                                    tabIndex={0}
                                    onClick={() => selectChat(chat.id)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault()
                                            selectChat(chat.id)
                                        }
                                    }}
                                    className={`rfq-chat-item group w-full text-start px-3 py-2.5 rounded-xl border border-transparent flex items-center gap-2.5 cursor-pointer ${isActive ? 'is-active' : ''}`}
                                >
                                    <span
                                        className={`material-symbols-outlined shrink-0 ${(isActive || chat.pinned) ? 'text-[color:var(--accent)]' : 'text-on-surface-variant'}`}
                                        style={{ fontSize: 17, fontVariationSettings: chat.pinned ? '"FILL" 1' : '"FILL" 0' }}
                                    >
                                        {chat.pinned ? 'push_pin' : 'chat_bubble_outline'}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <p className="font-body-sm text-[13px] font-medium text-on-surface truncate">
                                            {chat.title}
                                        </p>
                                        <p className="text-[11px] text-on-surface-variant flex items-center gap-1.5 mt-0.5">
                                            {chat.pinned && (
                                                <>
                                                    <span className="text-[color:var(--accent)] font-semibold">
                                                        {ar ? 'مثبتة' : 'Pinned'}
                                                    </span>
                                                    <span aria-hidden="true">·</span>
                                                </>
                                            )}
                                            <span>{chat.messages.length} {ar ? 'رسائل' : 'msgs'}</span>
                                            <span aria-hidden="true">·</span>
                                            <span>{formatChatTime(chat.updatedAt, ar)}</span>
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-0.5 shrink-0">
                                        <button
                                            type="button"
                                            onClick={(e) => togglePinChat(chat.id, e)}
                                            className={`rfq-chat-pin w-7 h-7 rounded-lg flex items-center justify-center hover:bg-surface-container ${
                                                chat.pinned ? 'is-pinned text-[color:var(--accent)]' : 'text-on-surface-variant hover:text-[color:var(--accent)]'
                                            }`}
                                            aria-label={chat.pinned ? (ar ? 'إلغاء تثبيت المحادثة' : 'Unpin conversation') : (ar ? 'تثبيت المحادثة' : 'Pin conversation')}
                                            title={chat.pinned ? (ar ? 'إلغاء التثبيت' : 'Unpin') : (ar ? 'تثبيت المحادثة' : 'Pin chat')}
                                        >
                                            <span
                                                className="material-symbols-outlined"
                                                style={{ fontSize: 15, fontVariationSettings: chat.pinned ? '"FILL" 1' : '"FILL" 0' }}
                                            >
                                                push_pin
                                            </span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={(e) => deleteChat(chat.id, e)}
                                            className="rfq-chat-delete w-7 h-7 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-red-500 hover:bg-surface-container"
                                            aria-label={ar ? 'حذف المحادثة' : 'Delete conversation'}
                                            title={ar ? 'حذف' : 'Delete'}
                                        >
                                            <span className="material-symbols-outlined" style={{ fontSize: 15 }}>delete_outline</span>
                                        </button>
                                    </div>
                                </div>
                            )
                        })
                    )}
                </div>
                </>
                )}
            </aside>

            {/* Main Chat Column */}
            <div className="rfq-chat-col">
                {/* Top Bar */}
                <header className="rfq-topbar">
                    <div className="flex items-center gap-2 justify-self-start">
                        <button
                            type="button"
                            onClick={() => setSidebarOpen((v) => !v)}
                            className="w-8 h-8 rounded-lg border border-outline-variant bg-surface-container-lowest flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:border-[color:var(--accent)] transition-colors shrink-0"
                            aria-expanded={sidebarOpen}
                            aria-label={sidebarOpen ? (ar ? 'إغلاق سجل المحادثات' : 'Close conversation history') : (ar ? 'فتح سجل المحادثات' : 'Open conversation history')}
                            title={sidebarOpen ? (ar ? 'إخفاء السجل' : 'Hide history') : (ar ? 'سجل المحادثات' : 'History')}
                        >
                            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                                {sidebarOpen ? 'menu_open' : 'menu'}
                            </span>
                        </button>

                        <Link
                            className="flex items-center gap-1 text-on-surface-variant hover:text-on-surface transition-colors px-1.5 py-1 rounded-lg text-sm"
                            to="/app"
                        >
                            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                                {ar ? 'arrow_forward' : 'arrow_back'}
                            </span>
                            <span className="hidden sm:inline font-label-md text-xs font-semibold">{ar ? 'رجوع' : 'Back'}</span>
                        </Link>
                    </div>

                    <div className={`rfq-brand-logo ${isReplying ? 'is-active' : ''}`}>
                        <span className="rfq-brand-title">
                            {ar ? 'رفيق' : 'Rafeeq'}
                        </span>
                        <span className="rfq-brand-bar" aria-hidden="true" />
                    </div>

                    <div className="flex items-center gap-2 justify-self-end">
                        <button
                            type="button"
                            onClick={() => {
                                const next = !voiceReplyOn
                                setVoiceReplyOn(next)
                                if (!next) window.speechSynthesis?.cancel()
                            }}
                            className={`h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                                voiceReplyOn
                                    ? 'border-[color:var(--accent)] bg-[color:var(--accent)]/10 text-[color:var(--accent)]'
                                    : 'border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:text-on-surface hover:border-[color:var(--accent)]'
                            }`}
                            aria-pressed={voiceReplyOn}
                            title={voiceReplyOn ? (ar ? 'إيقاف القراءة الصوتية للردود' : 'Disable voice replies') : (ar ? 'تشغيل الرد الصوتي' : 'Enable voice replies')}
                        >
                            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                                {voiceReplyOn ? 'volume_up' : 'volume_off'}
                            </span>
                            <span className="hidden sm:inline">{ar ? 'صوت الرد' : 'Voice'}</span>
                        </button>
                        {activeChat && (
                            <button
                                type="button"
                                onClick={() => togglePinChat(activeChat.id)}
                                className={`h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                                    activeChat.pinned
                                        ? 'border-[color:var(--accent)] bg-[color:var(--accent)]/10 text-[color:var(--accent)]'
                                        : 'border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:text-on-surface hover:border-[color:var(--accent)]'
                                }`}
                                aria-pressed={Boolean(activeChat.pinned)}
                                title={activeChat.pinned ? (ar ? 'إلغاء تثبيت المحادثة' : 'Unpin conversation') : (ar ? 'تثبيت المحادثة' : 'Pin conversation')}
                            >
                                <span
                                    className="material-symbols-outlined"
                                    style={{ fontSize: 15, fontVariationSettings: activeChat.pinned ? '"FILL" 1' : '"FILL" 0' }}
                                >
                                    push_pin
                                </span>
                                <span className="hidden sm:inline">
                                    {activeChat.pinned ? (ar ? 'مثبتة' : 'Pinned') : (ar ? 'تثبيت' : 'Pin')}
                                </span>
                            </button>
                        )}
                        <AppLangToggle className="!h-8 !px-3 !text-xs !rounded-lg" />
                    </div>
                </header>

                {/* Framed Chat Workspace + Peeking Robot Outside Frame */}
                <div className="rfq-stage">
                    <div className="rfq-frame-wrap">
                        <PeekingRobot
                            phase={robotPhase}
                            typingLength={message.length}
                            ar={ar}
                        />

                        <div className="rfq-chat-frame">
                            {/* Scrollable Chat Area */}
                            <main className="rfq-main">
                                <div className="rfq-main-inner">
                {messages.length === 0 && !isThinking && (
                    <div className="flex-1 flex flex-col items-center justify-center text-center py-8 gap-3">
                        <div
                            className="rfq-orb w-12 h-12 rounded-full flex items-center justify-center"
                            style={{ background: RAFEEQ_GRADIENT, boxShadow: '0 8px 22px -6px rgba(255, 77, 46, 0.5)' }}
                        >
                            <span className="material-symbols-outlined text-white" style={{ fontSize: 24 }}>smart_toy</span>
                        </div>
                        <div className="space-y-1 max-w-sm">
                            <h1 className="text-lg font-bold text-on-surface tracking-tight">
                                {ar ? 'مرحباً، أنا رفيق' : "Hi, I'm Rafeeq"}
                            </h1>
                            <p className="text-xs sm:text-[13px] leading-relaxed text-on-surface-variant">
                                {ar
                                    ? 'اكتب رسالتك أو اضغط على المايك لبدء محادثة جديدة.'
                                    : 'Type a message or tap the mic to start a new conversation.'}
                            </p>
                        </div>
                    </div>
                )}

                {messages.map((msg, i) => {
                    const isStreaming = streamingId === msg.id
                    const bodyText = isStreaming ? streamedText : (ar ? msg.text.ar : msg.text.en)
                    const isCopied = copiedMsgId === msg.id

                    return (
                        <div
                            key={msg.id}
                            className={`flex gap-2 max-w-[82%] sm:max-w-[68%] ${
                                msg.role === 'user' ? 'self-end flex-row-reverse rfq-msg-user' : 'rfq-msg-ai'
                            }`}
                            style={{ '--stagger-idx': i }}
                        >
                            {msg.role === 'ai' && (
                                <div
                                    className={`rfq-orb w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${isStreaming ? 'rfq-orb--active' : ''}`}
                                    style={{ background: RAFEEQ_GRADIENT }}
                                >
                                    <span className="material-symbols-outlined text-white" style={{ fontSize: 13 }}>smart_toy</span>
                                </div>
                            )}

                            <div className={`flex flex-col gap-0.5 min-w-0 ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                                {msg.role === 'ai' ? (
                                    <div
                                        className={`rounded-xl px-3.5 py-2.5 text-[12.5px] leading-relaxed bg-surface-container-lowest border border-outline-variant text-on-surface shadow-xs ${ar ? 'rounded-tr-sm' : 'rounded-tl-sm'}`}
                                    >
                                        <RichMessageContent text={bodyText} />
                                        {isStreaming && <span className="rfq-cursor" aria-hidden="true" />}
                                    </div>
                                ) : (
                                    <div
                                        className={`rounded-lg px-2.5 py-1.5 text-xs leading-normal shadow-sm ${ar ? 'rounded-tl-sm' : 'rounded-tr-sm'}`}
                                        style={{ backgroundColor: 'var(--accent)', color: '#ffffff' }}
                                    >
                                        {msg.replyTo && (
                                            <div className="mb-1 px-1.5 py-0.5 rounded bg-black/20 border-s-2 border-white/75 text-[10px] leading-snug opacity-95">
                                                <span className="font-semibold block">
                                                    {msg.replyTo.role === 'ai' ? (ar ? 'رفيق' : 'Rafeeq') : (ar ? 'أنت' : 'You')}
                                                </span>
                                                <span className="truncate block max-w-[210px]">{msg.replyTo.snippet}</span>
                                            </div>
                                        )}
                                        <span>{ar ? msg.text.ar : msg.text.en}</span>
                                    </div>
                                )}

                                {!isStreaming && (
                                    <div className="flex items-center gap-0.5 px-0.5">
                                        <button
                                            type="button"
                                            onClick={() => handleCopyMessage(msg.id, bodyText)}
                                            className={`rfq-msg-action-btn px-1.5 py-0.5 rounded text-[10px] font-medium flex items-center gap-1 ${
                                                isCopied
                                                    ? 'is-done text-[color:var(--accent)] bg-[color:var(--accent)]/10'
                                                    : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                                            }`}
                                            title={ar ? 'نسخ الرسالة' : 'Copy message'}
                                        >
                                            <span className="material-symbols-outlined" style={{ fontSize: 11 }}>
                                                {isCopied ? 'check' : 'content_copy'}
                                            </span>
                                            <span>{isCopied ? (ar ? 'تم النسخ' : 'Copied') : (ar ? 'نسخ' : 'Copy')}</span>
                                        </button>
                                        {msg.role === 'ai' && (
                                            <button
                                                type="button"
                                                onClick={() => handleReplyMessage(msg, bodyText)}
                                                className="rfq-msg-action-btn px-1.5 py-0.5 rounded text-[10px] font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-container flex items-center gap-1"
                                                title={ar ? 'رد على هذه الرسالة' : 'Reply to message'}
                                            >
                                                <span className="material-symbols-outlined" style={{ fontSize: 11 }}>reply</span>
                                                <span>{ar ? 'رد' : 'Reply'}</span>
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    )
                })}

                {isThinking && (
                    <div className="flex gap-2 max-w-[56%] items-center" role="status" aria-live="polite">
                        <div
                            className="rfq-orb rfq-orb--active w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0"
                            style={{ background: RAFEEQ_GRADIENT }}
                        >
                            <span className="material-symbols-outlined text-white" style={{ fontSize: 13 }}>auto_awesome</span>
                        </div>
                        <div className="rfq-thinking !px-2.5 !py-1.5 !rounded-lg">
                            <span className="rfq-dots" aria-hidden="true">
                                <span />
                                <span />
                                <span />
                            </span>
                            <span className="text-[11px] font-medium text-on-surface-variant">
                                {ar ? 'رفيق يحلّل طلبك...' : 'Rafeeq is thinking...'}
                            </span>
                        </div>
                    </div>
                )}

                    <div ref={endRef} />
                    </div>
                </main>

                {/* Input Bar */}
                <div className="rfq-composer">
                    <div className="rfq-composer-inner">
                    {(isListening || voiceStatus) && (
                        <div className="rfq-voice-bar" role="status" aria-live="polite">
                            <div className="flex items-center gap-3 min-w-0">
                                <div className={`rfq-voice-eq ${isListening ? 'is-active' : ''}`} aria-hidden="true">
                                    <span />
                                    <span />
                                    <span />
                                    <span />
                                    <span />
                                </div>
                                <span className="text-xs font-medium text-on-surface truncate">
                                    {voiceStatus}
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    if (isListening) stopVoiceCapture()
                                    setVoiceStatus('')
                                }}
                                className="text-xs font-semibold text-on-surface-variant hover:text-on-surface px-2 py-1 rounded-md"
                            >
                                {isListening ? (ar ? 'إيقاف' : 'Stop') : (ar ? 'إخفاء' : 'Dismiss')}
                            </button>
                        </div>
                    )}

                    {replyTarget && (
                        <div className="rfq-reply-banner">
                            <div className="min-w-0 flex items-center gap-2 text-xs">
                                <span className="material-symbols-outlined text-[color:var(--accent)] shrink-0" style={{ fontSize: 16 }}>
                                    reply
                                </span>
                                <div className="min-w-0">
                                    <span className="font-semibold text-[color:var(--accent)] me-1.5">
                                        {replyTarget.role === 'ai' ? (ar ? 'الرد على رفيق:' : 'Replying to Rafeeq:') : (ar ? 'الرد على رسالتك:' : 'Replying to you:')}
                                    </span>
                                    <span className="text-on-surface-variant truncate inline-block max-w-[360px] align-bottom">
                                        {replyTarget.text}
                                    </span>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setReplyTarget(null)}
                                className="w-6 h-6 rounded-md flex items-center justify-center text-on-surface-variant hover:text-on-surface shrink-0"
                                aria-label={ar ? 'إلغاء الرد' : 'Cancel reply'}
                            >
                                <span className="material-symbols-outlined" style={{ fontSize: 15 }}>close</span>
                            </button>
                        </div>
                    )}

                    <form
                        className="flex items-center gap-2"
                        onSubmit={(e) => {
                            e.preventDefault()
                            if (isListening) stopVoiceCapture()
                            setVoiceStatus('')
                            sendPrompt(message)
                        }}
                    >
                        <input
                            ref={inputRef}
                            className="rfq-input flex-1 min-w-0 h-10 px-4 bg-surface-container-lowest border border-outline-variant rounded-full focus:outline-none focus:border-[color:var(--accent)] transition-all text-[13px]"
                            placeholder={
                                isListening
                                    ? (ar ? 'جارٍ تسجيل الصوت… الكتابة معطّلة مؤقتاً' : 'Recording voice… typing is disabled')
                                    : (ar ? 'اكتب سؤالك أو اضغط على المايك للتحدث...' : 'Ask Rafeeq or tap the mic to speak…')
                            }
                            type="text"
                            disabled={isListening}
                            value={message}
                            onFocus={() => setIsInputFocused(true)}
                            onBlur={() => setIsInputFocused(false)}
                            onChange={(e) => setMessage(e.target.value)}
                        />
                        <button
                            type="button"
                            onClick={toggleListening}
                            disabled={isThinking || Boolean(streamingId)}
                            className={`rfq-mic-btn w-10 h-10 rounded-full flex items-center justify-center border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:text-on-surface flex-shrink-0 disabled:opacity-50 ${isListening ? 'is-listening' : ''}`}
                            aria-pressed={isListening}
                            aria-label={isListening ? (ar ? 'إيقاف الميكروفون' : 'Stop voice input') : (ar ? 'التحدث بالصوت' : 'Speak with voice')}
                            title={isListening ? (ar ? 'إيقاف الاستماع' : 'Stop listening') : (ar ? 'إدخال صوتي' : 'Voice input')}
                        >
                            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                                {isListening ? 'graphic_eq' : 'mic'}
                            </span>
                        </button>
                        <button
                            className="w-10 h-10 rounded-full flex items-center justify-center text-white shadow-sm hover:scale-105 active:scale-95 transition-transform flex-shrink-0 disabled:opacity-50"
                            style={{ background: RAFEEQ_GRADIENT }}
                            type="submit"
                            disabled={isListening || !message.trim() || isThinking || Boolean(streamingId)}
                            aria-label={ar ? 'إرسال' : 'Send message'}
                        >
                            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>send</span>
                        </button>
                    </form>
                </div>
            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}
