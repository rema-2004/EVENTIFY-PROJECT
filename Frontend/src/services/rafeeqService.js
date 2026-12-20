import { http } from './http.js'

const AI_DIRECT_URL = (import.meta.env.VITE_AI_SERVICE_URL || 'http://127.0.0.1:8001').replace(/\/$/, '')

/**
 * Rafeeq AI Service:
 * Primary: Laravel API (/api/v1/ai/*) backed by MySQL (short-term + long-term memory)
 *          and the dedicated Python LangChain + RAG + Pipecat service.
 * Fallback: Direct Python ai-service when running unauthenticated/offline preview.
 */
export const rafeeqService = {
    async loadState() {
        try {
            const res = await http.get('/ai/conversations')
            return {
                conversations: res?.data?.conversations || [],
                memories: res?.data?.memories || [],
                fromServer: true,
            }
        } catch {
            return null
        }
    },

    async togglePin(conversationId) {
        if (!Number.isInteger(Number(conversationId))) return null
        try {
            const res = await http.patch(`/ai/conversations/${conversationId}/pin`)
            return res?.data || null
        } catch {
            return null
        }
    },

    async deleteConversation(conversationId) {
        if (!Number.isInteger(Number(conversationId))) return
        try {
            await http.delete(`/ai/conversations/${conversationId}`)
        } catch {
            // ignore offline error
        }
    },

    async clearConversations() {
        try {
            await http.delete('/ai/conversations')
        } catch {
            // ignore offline error
        }
    },

    async addMemory({ content, category = 'preference', label = 'Student Note' }) {
        try {
            const res = await http.post('/ai/memories', { content, category, label })
            return res?.data?.memory || null
        } catch {
            return null
        }
    },

    async deleteMemory(memoryId) {
        if (!Number.isInteger(Number(memoryId))) return
        try {
            await http.delete(`/ai/memories/${memoryId}`)
        } catch {
            // ignore offline error
        }
    },

    async transcribeAudio(blob, language = 'ar') {
        const form = new FormData()
        form.append('file', blob, 'voice.webm')
        form.append('language', language)
        try {
            const res = await http.post('/ai/voice/transcribe', form)
            return res?.data || null
        } catch {
            try {
                const res = await fetch(`${AI_DIRECT_URL}/api/voice/transcribe`, {
                    method: 'POST',
                    body: form,
                })
                if (res.ok) return await res.json()
            } catch {
                // ignore offline
            }
            return null
        }
    },

    async sendTurn({
        message,
        conversationId = null,
        history = [],
        longTermMemories = [],
        replyTo = null,
        language = 'ar',
        voiceMode = false,
    }) {
        const serverId = Number.isInteger(Number(conversationId)) ? Number(conversationId) : null
        const laravelPath = voiceMode ? '/ai/voice/chat' : '/ai/chat'

        try {
            const res = await http.post(laravelPath, {
                message,
                conversation_id: serverId,
                language,
                reply_to: replyTo ? { role: replyTo.role, snippet: replyTo.snippet } : null,
            })
            return { ...(res?.data || {}), fromServer: true }
        } catch (err) {
            // Do not re-run a slow LLM request a second time if Laravel hit a 500 timeout;
            // only fall back directly when unauthenticated (401/403) or Laravel is offline.
            if (err?.status && err.status >= 500) {
                return null
            }
            const controller = new AbortController()
            const timeoutId = window.setTimeout(() => controller.abort(), 60000)
            try {
                const directPath = voiceMode ? '/api/voice/chat' : '/api/agent/chat'
                const res = await fetch(`${AI_DIRECT_URL}${directPath}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    signal: controller.signal,
                    body: JSON.stringify({
                        message,
                        history: history.map((m) => ({
                            role: m.role === 'ai' ? 'assistant' : 'user',
                            content: language === 'ar' ? (m.text?.ar || m.text?.en || '') : (m.text?.en || m.text?.ar || ''),
                        })),
                        long_term_memories: longTermMemories,
                        reply_to: replyTo ? { role: replyTo.role, snippet: replyTo.snippet } : null,
                        language,
                        top_k: 3,
                    }),
                })
                if (!res.ok) return null
                return await res.json()
            } catch {
                return null
            } finally {
                clearTimeout(timeoutId)
            }
        }
    },
}
