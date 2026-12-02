import AppLangToggle from '../../components/app/AppLangToggle'
import AppFooter from '../../components/app/AppFooter'
import AppPageHead from '../../components/app/AppPageHead'
import { useState, useEffect, useRef } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useLanguage } from '../../hooks/useLanguage'
import {
    fetchAIProviders,
    switchAIProvider,
    fetchSessions,
    createSession,
    deleteSession,
    fetchSessionMessages,
    fetchUserMemory,
    sendChatMessage,
    playTTSAudio
} from '../../services/aiService'

const RAFEEQ_GRADIENT = 'linear-gradient(135deg, #FF4D2E 0%, #0E1116 100%)'

export default function Rafeeq() {
    const { language } = useLanguage()
    const ar = language === 'ar'
    const navigate = useNavigate()
    const location = useLocation()

    // State
    const [sidebarOpen, setSidebarOpen] = useState(false)
    const [providers, setProviders] = useState([])
    const [selectedProvider, setSelectedProvider] = useState('gemini')
    const [selectedModel, setSelectedModel] = useState('gemini-2.5-flash')
    const [sessions, setSessions] = useState([])
    const [currentSessionId, setCurrentSessionId] = useState(null)
    const [messages, setMessages] = useState([])
    const [inputMessage, setInputMessage] = useState(location.state?.transcript || '')
    const [isLoading, setIsLoading] = useState(false)
    const [userMemories, setUserMemories] = useState({})
    const [playingMsgIndex, setPlayingMsgIndex] = useState(null)

    const chatEndRef = useRef(null)

    // Scroll to bottom
    const scrollToBottom = () => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }

    useEffect(() => {
        scrollToBottom()
    }, [messages, isLoading])

    // Load AI Hub Providers & Sessions on Mount
    useEffect(() => {
        async function loadInitial() {
            // Load Providers
            const provs = await fetchAIProviders()
            setProviders(provs)

            // Load User Memory
            const mem = await fetchUserMemory()
            setUserMemories(mem)

            // Load Sessions
            const sess = await fetchSessions()
            setSessions(sess)

            if (sess.length > 0) {
                const latest = sess[0].id
                setCurrentSessionId(latest)
                const msgs = await fetchSessionMessages(latest)
                setMessages(msgs.length > 0 ? msgs : getWelcomeMessage())
            } else {
                startNewChat()
            }
        }
        loadInitial()
    }, [])

    function getWelcomeMessage() {
        return [{
            role: 'assistant',
            content: ar
                ? 'مرحباً بك! أنا رفيق، مرافقك الذكي في EVENTIFY. أنا متصل الآن بنظام LangChain وقاعدة المعرفة، ومستعد لمساعدتك في استكشاف المسابقات، وتكوين الفرق، وفحص مدى توافق مهاراتك مع الفرص!'
                : "Hello! I'm Rafeeq, your AI companion in EVENTIFY. Connected via LangChain & RAG, ready to help you discover hackathons, evaluate your skills, and build teams!",
            actions: [
                { icon: 'explore', iconColor: 'text-primary', to: '/app/explore', label: { en: 'Explore Hackathons', ar: 'استعراض المسابقات' } },
                { icon: 'psychology', iconColor: 'text-secondary', to: '/app/opportunity', label: { en: 'Check Skills Match', ar: 'فحص مهاراتي' } },
                { icon: 'group', iconColor: 'text-tertiary', to: '/app/teams', label: { en: 'Find Teams', ar: 'البحث عن فريق' } },
            ]
        }]
    }

    async function startNewChat() {
        try {
            const newSess = await createSession(ar ? 'محادثة جديدة' : 'New Chat')
            setCurrentSessionId(newSess.id)
            setSessions(prev => [newSess, ...prev])
            setMessages(getWelcomeMessage())
            setSidebarOpen(false)
        } catch (e) {
            console.error('Failed to start new chat:', e)
        }
    }

    async function selectSession(sessionId) {
        setCurrentSessionId(sessionId)
        setIsLoading(true)
        const msgs = await fetchSessionMessages(sessionId)
        setMessages(msgs.length > 0 ? msgs : getWelcomeMessage())
        setIsLoading(false)
        setSidebarOpen(false)
    }

    async function handleDeleteSession(e, sessionId) {
        e.stopPropagation()
        await deleteSession(sessionId)
        const updated = sessions.filter(s => s.id !== sessionId)
        setSessions(updated)
        if (currentSessionId === sessionId) {
            if (updated.length > 0) {
                selectSession(updated[0].id)
            } else {
                startNewChat()
            }
        }
    }

    async function handleProviderChange(providerId, modelId) {
        setSelectedProvider(providerId)
        setSelectedModel(modelId)
        await switchAIProvider(providerId, modelId)
    }

    async function handleSendMessage(e) {
        e?.preventDefault()
        const text = inputMessage.trim()
        if (!text || isLoading) return

        setInputMessage('')
        const userMsg = { role: 'user', content: text }
        setMessages(prev => [...prev, userMsg])
        setIsLoading(true)

        try {
            const response = await sendChatMessage({
                message: text,
                sessionId: currentSessionId,
                provider: selectedProvider,
                model: selectedModel
            })

            const botMsg = {
                role: 'assistant',
                content: response.content,
                actions: response.actions || []
            }
            setMessages(prev => [...prev, botMsg])

            // Refresh user memory in background
            fetchUserMemory().then(setUserMemories)
            fetchSessions().then(setSessions)
        } catch (err) {
            setMessages(prev => [
                ...prev,
                {
                    role: 'assistant',
                    content: ar
                        ? 'عذراً، حدث خطأ أثناء الاتصال بسيرفر الذكاء الاصطناعي. تأكد من تشغيل خدمة الذكاء الاصطناعي (ai_service).'
                        : 'Sorry, could not reach the AI service. Please ensure ai_service is running.',
                    actions: []
                }
            ])
        } finally {
            setIsLoading(false)
        }
    }

    async function handleSpeak(text, index) {
        setPlayingMsgIndex(index)
        const audio = await playTTSAudio(text)
        if (audio) {
            audio.onended = () => setPlayingMsgIndex(null)
        } else {
            setPlayingMsgIndex(null)
        }
    }

    return (
        <div className="min-h-screen flex flex-col bg-surface">
            <AppPageHead title="Rafeeq AI | EVENTIFY" />

            {/* Top Bar */}
            <header className="sticky top-0 z-40 w-full h-16 bg-surface/90 border-b border-outline-variant/30 backdrop-blur-md flex items-center px-4 md:px-8">
                <div className="flex justify-between items-center w-full max-w-[1200px] mx-auto gap-3">
                    {/* Left: Sidebar Toggle + Back */}
                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            onClick={() => setSidebarOpen(!sidebarOpen)}
                            className="p-2 rounded-lg bg-surface-container hover:bg-surface-container-highest transition-colors flex items-center gap-1.5 text-on-surface"
                            title={ar ? 'سجل المحادثات' : 'Chat History'}
                        >
                            <span className="material-symbols-outlined">menu</span>
                            <span className="hidden sm:inline font-label-sm text-label-sm">{ar ? 'المحادثات' : 'Chats'}</span>
                        </button>

                        <Link
                            className="flex items-center gap-1 text-on-surface-variant hover:text-on-surface transition-colors"
                            to="/app"
                        >
                            <span className="material-symbols-outlined">{ar ? 'arrow_forward' : 'arrow_back'}</span>
                            <span className="hidden sm:inline font-label-md text-label-md">{ar ? 'رجوع' : 'Back'}</span>
                        </Link>
                    </div>

                    {/* Middle: Brand + AI HUB Selector */}
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full flex items-center justify-center shadow-md flex-shrink-0" style={{ background: RAFEEQ_GRADIENT }}>
                            <span className="material-symbols-outlined text-white" style={{ fontSize: 20 }}>smart_toy</span>
                        </div>
                        <span className="font-title-md text-title-md font-bold hidden sm:inline">{ar ? 'رفيق AI' : 'Rafeeq AI'}</span>

                        {/* AI HUB Provider Selector */}
                        <div className="flex items-center bg-surface-container border border-outline-variant/50 rounded-full px-2.5 py-1 text-xs">
                            <span className="material-symbols-outlined text-[#FF4D2E] mr-1.5" style={{ fontSize: 16 }}>hub</span>
                            <select
                                value={`${selectedProvider}:${selectedModel}`}
                                onChange={(e) => {
                                    const [p, m] = e.target.value.split(':')
                                    handleProviderChange(p, m)
                                }}
                                className="bg-transparent text-on-surface font-label-sm focus:outline-none cursor-pointer"
                            >
                                <option value="gemini:gemini-2.5-flash">✨ Google Gemini 2.5 Flash</option>
                                <option value="gemini:gemini-1.5-pro">💎 Google Gemini 1.5 Pro</option>
                                <option value="openai:gpt-4o">🧠 OpenAI GPT-4o</option>
                                <option value="openai:gpt-4o-mini">⚡ OpenAI GPT-4o Mini</option>
                                <option value="ollama:llama3">💻 Ollama Llama 3 (Local)</option>
                                <option value="ollama:qwen2.5">💻 Ollama Qwen 2.5 (Local)</option>
                            </select>
                        </div>
                    </div>

                    {/* Right: Voice Mode & Language */}
                    <div className="flex items-center gap-3">
                        <AppLangToggle />
                        <div className="flex bg-surface-container rounded-full p-1">
                            <button
                                type="button"
                                className="px-3 py-1 rounded-full font-label-sm text-label-sm transition-all shadow-sm"
                                style={{ backgroundColor: '#fff', color: '#FF4D2E' }}
                            >
                                {ar ? 'نص' : 'Text'}
                            </button>
                            <button
                                type="button"
                                className="px-3 py-1 rounded-full font-label-sm text-label-sm text-on-surface-variant transition-all hover:text-on-surface"
                                onClick={() => navigate('/app/rafeeq/voice')}
                            >
                                {ar ? 'صوت' : 'Voice'}
                            </button>
                        </div>
                    </div>
                </div>
            </header>

            {/* Layout Body with Sidebar */}
            <div className="flex-1 flex max-w-[1200px] w-full mx-auto relative overflow-hidden" dir={ar ? 'rtl' : 'ltr'}>
                {/* ─── CHAT SIDEBAR (Short-term + Long-term Memory) ─── */}
                <aside
                    className={`fixed md:static top-16 bottom-0 z-30 w-72 bg-surface-container-lowest border-e border-outline-variant/30 flex flex-col p-4 transition-transform duration-300 ${
                        sidebarOpen ? 'translate-x-0' : ar ? 'translate-x-full md:translate-x-0' : '-translate-x-full md:translate-x-0'
                    }`}
                >
                    {/* New Chat Button */}
                    <button
                        type="button"
                        onClick={startNewChat}
                        className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-white font-label-md font-medium shadow hover:opacity-95 transition-all"
                        style={{ background: RAFEEQ_GRADIENT }}
                    >
                        <span className="material-symbols-outlined" style={{ fontSize: 18 }}>add</span>
                        {ar ? 'محادثة جديدة' : 'New Chat'}
                    </button>

                    {/* Session History Header */}
                    <div className="mt-5 mb-2 px-1 flex items-center justify-between text-on-surface-variant font-label-sm text-label-sm">
                        <span>{ar ? 'سجل الجلسات (Short-term)' : 'Chat Sessions'}</span>
                        <span className="text-xs bg-surface-container px-2 py-0.5 rounded-full">{sessions.length}</span>
                    </div>

                    {/* Sessions List */}
                    <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                        {sessions.length === 0 ? (
                            <p className="text-xs text-on-surface-variant text-center py-4">
                                {ar ? 'لا توجد محادثات سابقة' : 'No previous chats'}
                            </p>
                        ) : (
                            sessions.map((sess) => {
                                const isActive = currentSessionId === sess.id
                                return (
                                    <div
                                        key={sess.id}
                                        onClick={() => selectSession(sess.id)}
                                        className={`group flex items-center justify-between p-2.5 rounded-lg cursor-pointer transition-all ${
                                            isActive
                                                ? 'bg-[#FF4D2E]/10 border border-[#FF4D2E]/30 text-[#FF4D2E]'
                                                : 'hover:bg-surface-container text-on-surface'
                                        }`}
                                    >
                                        <div className="flex items-center gap-2 truncate text-sm">
                                            <span className="material-symbols-outlined text-base">chat_bubble_outline</span>
                                            <span className="truncate">{sess.title || (ar ? 'محادثة' : 'Chat')}</span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={(e) => handleDeleteSession(e, sess.id)}
                                            className="opacity-0 group-hover:opacity-100 hover:text-red-500 transition-opacity p-1"
                                            title={ar ? 'حذف' : 'Delete'}
                                        >
                                            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>delete</span>
                                        </button>
                                    </div>
                                )
                            })
                        )}
                    </div>

                    {/* Long-term Memory Badge */}
                    <div className="mt-auto pt-4 border-t border-outline-variant/30">
                        <div className="flex items-center gap-1.5 text-xs text-on-surface-variant mb-2">
                            <span className="material-symbols-outlined text-primary" style={{ fontSize: 16 }}>neurology</span>
                            <span className="font-semibold">{ar ? 'ذاكرة رفيق (Long-term Memory)' : 'Long-term Memory'}</span>
                        </div>
                        <div className="bg-surface-container/60 p-2.5 rounded-lg text-xs space-y-1">
                            <p className="text-on-surface-variant">
                                {ar ? 'يتذكر رفيق مهاراتك واهتماماتك عبر المحادثات:' : 'Rafeeq remembers your profile:'}
                            </p>
                            <div className="flex flex-wrap gap-1 mt-1">
                                {userMemories.skills && Object.keys(userMemories.skills).length > 0 ? (
                                    Object.keys(userMemories.skills).map((skill) => (
                                        <span key={skill} className="px-2 py-0.5 rounded-md bg-[#FF4D2E]/10 text-[#FF4D2E] font-medium text-[11px]">
                                            {skill}
                                        </span>
                                    ))
                                ) : (
                                    <span className="text-[11px] text-on-surface-variant italic">
                                        {ar ? 'أخبر رفيق بمهاراتك ليحفظها!' : 'Share skills to save them!'}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                </aside>

                {/* ─── MAIN CHAT AREA ─── */}
                <main className="flex-1 flex flex-col h-[calc(100vh-4rem)] max-w-[850px] mx-auto px-4 py-6 relative">
                    <div className="flex-1 overflow-y-auto space-y-5 pb-24">
                        {messages.map((msg, i) => {
                            const isUser = msg.role === 'user'
                            const isPlaying = playingMsgIndex === i

                            return (
                                <div
                                    key={i}
                                    className={`flex gap-3 max-w-[85%] ${isUser ? 'self-end flex-row-reverse ml-auto' : 'mr-auto'}`}
                                >
                                    {!isUser && (
                                        <div
                                            className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 shadow-md"
                                            style={{ background: RAFEEQ_GRADIENT }}
                                        >
                                            <span className="material-symbols-outlined text-white" style={{ fontSize: 18 }}>smart_toy</span>
                                        </div>
                                    )}

                                    <div className="space-y-2.5">
                                        <div
                                            className={`rounded-2xl px-5 py-3.5 text-sm md:text-base leading-relaxed ${
                                                isUser
                                                    ? 'bg-[#FF4D2E] text-white shadow-md rounded-tr-none'
                                                    : 'bg-surface-container-lowest border border-outline-variant text-on-surface shadow-sm rounded-tl-none'
                                            }`}
                                        >
                                            {msg.content}
                                        </div>

                                        {/* Audio Playback Button for AI reply */}
                                        {!isUser && (
                                            <div className="flex items-center gap-2 px-1">
                                                <button
                                                    type="button"
                                                    onClick={() => handleSpeak(msg.content, i)}
                                                    className={`flex items-center gap-1 text-xs py-1 px-2.5 rounded-full transition-colors ${
                                                        isPlaying
                                                            ? 'bg-primary text-white animate-pulse'
                                                            : 'bg-surface-container hover:bg-surface-container-highest text-on-surface-variant'
                                                    }`}
                                                    title={ar ? 'استمع للرد الصوتي' : 'Listen with Voice'}
                                                >
                                                    <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                                                        {isPlaying ? 'volume_up' : 'play_arrow'}
                                                    </span>
                                                    <span>{isPlaying ? (ar ? 'جارٍ التشغيل...' : 'Playing...') : (ar ? 'استماع' : 'Listen')}</span>
                                                </button>
                                            </div>
                                        )}

                                        {/* Dynamic Action Pills */}
                                        {!isUser && msg.actions && msg.actions.length > 0 && (
                                            <div className="flex flex-wrap gap-2 pt-1">
                                                {msg.actions.map((act, actIdx) => (
                                                    <Link
                                                        key={actIdx}
                                                        to={act.to}
                                                        className="px-3.5 py-1.5 bg-surface-container border border-outline-variant rounded-lg text-xs hover:border-[#FF4D2E]/50 hover:-translate-y-0.5 active:scale-95 transition-all flex items-center gap-1.5 shadow-sm"
                                                    >
                                                        <span className={`material-symbols-outlined ${act.iconColor || 'text-primary'}`} style={{ fontSize: 16 }}>
                                                            {act.icon}
                                                        </span>
                                                        <span>{typeof act.label === 'object' ? (ar ? act.label.ar : act.label.en) : act.label}</span>
                                                    </Link>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )
                        })}

                        {/* Loading Indicator */}
                        {isLoading && (
                            <div className="flex gap-3 max-w-[80%] items-center">
                                <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 animate-pulse" style={{ background: RAFEEQ_GRADIENT }}>
                                    <span className="material-symbols-outlined text-white" style={{ fontSize: 16 }}>smart_toy</span>
                                </div>
                                <div className="bg-surface-container-lowest border border-outline-variant px-4 py-2.5 rounded-2xl rounded-tl-none flex items-center gap-2 text-xs text-on-surface-variant">
                                    <span className="inline-block w-2 h-2 rounded-full bg-[#FF4D2E] animate-bounce"></span>
                                    <span className="inline-block w-2 h-2 rounded-full bg-[#FF4D2E] animate-bounce [animation-delay:0.2s]"></span>
                                    <span className="inline-block w-2 h-2 rounded-full bg-[#FF4D2E] animate-bounce [animation-delay:0.4s]"></span>
                                    <span>{ar ? 'رفيق يفكر ويبحث في الفعاليات...' : 'Rafeeq is thinking & searching...'}</span>
                                </div>
                            </div>
                        )}

                        <div ref={chatEndRef} />
                    </div>

                    {/* Chat Input Floating Box */}
                    <div className="absolute bottom-4 left-4 right-4 bg-surface/95 backdrop-blur-md border border-outline-variant/40 rounded-2xl p-2 shadow-lg">
                        <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                            <input
                                type="text"
                                className="flex-1 bg-transparent px-4 py-2.5 focus:outline-none text-sm md:text-base text-on-surface placeholder:text-on-surface-variant/60"
                                placeholder={ar ? 'اسأل رفيق عن أي فرصة، هاكاثون، أو اطلب فحص مهاراتك...' : 'Ask Rafeeq about opportunities, hackathons, or match your skills...'}
                                value={inputMessage}
                                onChange={(e) => setInputMessage(e.target.value)}
                                disabled={isLoading}
                            />
                            <button
                                type="submit"
                                disabled={isLoading || !inputMessage.trim()}
                                className="w-11 h-11 rounded-xl flex items-center justify-center text-white shadow hover:scale-105 active:scale-95 disabled:opacity-50 transition-all flex-shrink-0"
                                style={{ background: RAFEEQ_GRADIENT }}
                            >
                                <span className="material-symbols-outlined">{ar ? 'arrow_back' : 'send'}</span>
                            </button>
                        </form>
                    </div>
                </main>
            </div>
        </div>
    )
}
