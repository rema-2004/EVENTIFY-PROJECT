import { apiFetch } from './api.js'
import { http } from './http.js'

function aiBase() {
    return '/ai'
}

/**
 * Rafeeq AI Service:
 * Uses Laravel API (/api/v1/ai/*) backed by DB + Python ai-service.
 */
export const rafeeqService = {
    async loadState() {
        try {
            const res = await http.get(`${aiBase()}/conversations`)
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
            const res = await http.patch(`${aiBase()}/conversations/${conversationId}/pin`)
            return res?.data || null
        } catch {
            return null
        }
    },

    async deleteConversation(conversationId) {
        if (!Number.isInteger(Number(conversationId))) return
        try {
            await http.delete(`${aiBase()}/conversations/${conversationId}`)
        } catch {
            // ignore offline error
        }
    },

    async clearConversations() {
        try {
            await http.delete(`${aiBase()}/conversations`)
        } catch {
            // ignore offline error
        }
    },

    async addMemory({ content, category = 'preference', label = 'Student Note' }) {
        try {
            const res = await http.post(`${aiBase()}/memories`, { content, category, label })
            return res?.data?.memory || null
        } catch {
            return null
        }
    },

    async deleteMemory(memoryId) {
        if (!Number.isInteger(Number(memoryId))) return
        try {
            await http.delete(`${aiBase()}/memories/${memoryId}`)
        } catch {
            // ignore offline error
        }
    },

    async transcribeAudio(blob, language = 'ar') {
        const isWav = String(blob?.type || '').includes('wav')
        const form = new FormData()
        form.append('file', blob, isWav ? 'voice.wav' : 'voice.webm')
        form.append('language', language)
        try {
            const res = await http.post(`${aiBase()}/voice/transcribe`, form)
            return res?.data || null
        } catch {
            return null
        }
    },

    async sendTurn({
        message,
        conversationId = null,
        history = [],
        replyTo = null,
        imageB64 = null,
        imageMime = null,
        eventScope = null,
        ephemeral = false,
        language = 'ar',
        voiceMode = false,
    }) {
        const serverId = Number.isInteger(Number(conversationId)) ? Number(conversationId) : null
        const laravelPath = `${aiBase()}${voiceMode ? '/voice/chat' : '/chat'}`
        const formattedHistory = history.map((m) => ({
            role: m.role === 'ai' ? 'assistant' : 'user',
            content: typeof m.content === 'string'
                ? m.content
                : (language === 'ar' ? (m.text?.ar || m.text?.en || '') : (m.text?.en || m.text?.ar || '')),
        }))

        try {
            const res = await http.post(laravelPath, {
                message,
                conversation_id: serverId,
                language,
                reply_to: replyTo ? { role: replyTo.role, snippet: replyTo.snippet } : null,
                ...(eventScope ? { event_scope: eventScope, ephemeral: true, history: formattedHistory } : (ephemeral ? { ephemeral: true, history: formattedHistory } : {})),
                ...(imageB64 ? { image_b64: imageB64, image_mime: imageMime || 'image/png' } : {}),
            })
            return { ...(res?.data || {}), fromServer: true }
        } catch {
            return null
        }
    },

    async streamTurn({
        message,
        conversationId = null,
        history = [],
        replyTo = null,
        imageB64 = null,
        imageMime = null,
        eventScope = null,
        ephemeral = false,
        language = 'ar',
        voiceMode = false,
        onDelta = null,
    }) {
        if (voiceMode) {
            return this.sendTurn({
                message,
                conversationId,
                history,
                replyTo,
                imageB64,
                imageMime,
                eventScope,
                ephemeral,
                language,
                voiceMode: true,
            })
        }

        const formattedHistory = history.map((m) => ({
            role: m.role === 'ai' ? 'assistant' : 'user',
            content: typeof m.content === 'string'
                ? m.content
                : (language === 'ar' ? (m.text?.ar || m.text?.en || '') : (m.text?.en || m.text?.ar || '')),
        }))
        const serverId = Number.isInteger(Number(conversationId)) ? Number(conversationId) : null
        const bodyPayload = {
            message,
            conversation_id: serverId,
            language,
            reply_to: replyTo ? { role: replyTo.role, snippet: replyTo.snippet } : null,
            ...(eventScope ? { event_scope: eventScope, ephemeral: true, history: formattedHistory } : (ephemeral ? { ephemeral: true, history: formattedHistory } : {})),
            ...(imageB64 ? { image_b64: imageB64, image_mime: imageMime || 'image/png' } : {}),
        }

        const consumeSse = async (response, isServer) => {
            if (!response?.ok || !response.body) return null
            const reader = response.body.getReader()
            const decoder = new TextDecoder()
            let buffer = ''
            let finalEvent = null
            let fullText = ''

            while (true) {
                const { value, done } = await reader.read()
                if (done) break
                buffer += decoder.decode(value, { stream: true })
                let idx
                while ((idx = buffer.indexOf('\n\n')) !== -1) {
                    const frame = buffer.slice(0, idx)
                    buffer = buffer.slice(idx + 2)
                    for (const line of frame.split('\n')) {
                        if (!line.startsWith('data: ')) continue
                        try {
                            const evt = JSON.parse(line.slice(6))
                            if (evt.type === 'delta' && evt.text) {
                                fullText += evt.text
                                onDelta?.(fullText)
                            } else if (evt.type === 'saved' || evt.type === 'done') {
                                finalEvent = evt
                            }
                        } catch {
                            // skip malformed frame
                        }
                    }
                }
            }

            if (finalEvent) {
                return {
                    ...finalEvent,
                    reply: finalEvent.reply || fullText,
                    fromServer: isServer,
                }
            }
            return fullText ? { reply: fullText, fromServer: isServer } : null
        }

        try {
            const resp = await apiFetch(`${aiBase()}/chat/stream`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
                body: JSON.stringify(bodyPayload),
            })
            if (resp.ok && (resp.headers.get('content-type') || '').includes('text/event-stream')) {
                const streamed = await consumeSse(resp, true)
                if (streamed) return streamed
            }
            if (resp.status >= 500) {
                return null
            }
        } catch {
            // Fall through to standard authenticated turn
        }

        return this.sendTurn({
            message,
            conversationId,
            history,
            replyTo,
            imageB64,
            imageMime,
            eventScope,
            ephemeral,
            language,
            voiceMode,
        })
    },

    async analyzeCv(file, language = 'ar', autoApply = true) {
        const form = new FormData()
        form.append('file', file)
        form.append('language', language)
        form.append('auto_apply', autoApply ? '1' : '0')
        try {
            const res = await http.post('/ai/cv/analyze', form)
            return res?.data || null
        } catch (err) {
            return { ok: false, error: err?.message || 'CV analysis failed' }
        }
    },

    async completeProfileGaps({
        message,
        profileDraft = {},
        missingFields = [],
        language = 'ar',
        autoApply = true,
    }) {
        try {
            const res = await http.post('/ai/cv/complete-gaps', {
                message,
                profile_draft: profileDraft,
                missing_fields: missingFields,
                language,
                auto_apply: autoApply,
            })
            return res?.data || null
        } catch {
            return null
        }
    },

    async getMatchedFeed(language = 'ar') {
        try {
            const res = await http.get('/ai/match-feed', { params: { language } })
            return res?.data || null
        } catch {
            return null
        }
    },
}
