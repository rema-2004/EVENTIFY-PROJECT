// Eventify Rafeeq AI Service Client
export const AI_BASE_URL = import.meta.env.VITE_AI_URL ?? 'http://127.0.0.1:8001/api'
export const AI_WS_URL = import.meta.env.VITE_AI_WS_URL ?? 'ws://127.0.0.1:8001/ws/voice'

export async function fetchAIProviders() {
    try {
        const res = await fetch(`${AI_BASE_URL}/ai/hub/providers`)
        if (!res.ok) throw new Error('Failed to load AI providers')
        return await res.json()
    } catch (e) {
        console.warn('AI Hub offline or unreachable:', e)
        return []
    }
}

export async function switchAIProvider(provider, model) {
    const res = await fetch(`${AI_BASE_URL}/ai/hub/select`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, model })
    })
    return await res.json()
}

export async function fetchSessions(userId = 'default_user') {
    try {
        const res = await fetch(`${AI_BASE_URL}/sessions?user_id=${userId}`)
        if (!res.ok) throw new Error('Failed to load sessions')
        return await res.json()
    } catch {
        return []
    }
}

export async function createSession(title = 'محادثة جديدة', userId = 'default_user') {
    const res = await fetch(`${AI_BASE_URL}/sessions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, user_id: userId })
    })
    return await res.json()
}

export async function deleteSession(sessionId) {
    const res = await fetch(`${AI_BASE_URL}/sessions/${sessionId}`, { method: 'DELETE' })
    return await res.json()
}

export async function fetchSessionMessages(sessionId) {
    try {
        const res = await fetch(`${AI_BASE_URL}/sessions/${sessionId}/messages`)
        if (!res.ok) throw new Error('Failed to load messages')
        return await res.json()
    } catch {
        return []
    }
}

export async function fetchUserMemory(userId = 'default_user') {
    try {
        const res = await fetch(`${AI_BASE_URL}/memory/user?user_id=${userId}`)
        if (!res.ok) throw new Error('Failed to load memory')
        return await res.json()
    } catch {
        return {}
    }
}

export async function sendChatMessage({ message, sessionId, userId = 'default_user', provider, model }) {
    const res = await fetch(`${AI_BASE_URL}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            message,
            session_id: sessionId,
            user_id: userId,
            provider,
            model
        })
    })
    if (!res.ok) throw new Error('AI Server error')
    return await res.json()
}

export async function playTTSAudio(text, voice) {
    try {
        const res = await fetch(`${AI_BASE_URL}/tts`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text, voice })
        })
        if (!res.ok) throw new Error('TTS failed')
        const blob = await res.blob()
        const audioUrl = URL.createObjectURL(blob)
        const audio = new Audio(audioUrl)
        await audio.play()
        return audio
    } catch (e) {
        console.error('Audio playback failed:', e)
        return null
    }
}
