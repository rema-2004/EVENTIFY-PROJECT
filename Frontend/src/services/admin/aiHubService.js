import { INITIAL_PROVIDERS } from '../../constants/aiHub'
import { http } from '../http.js'

/**
 * AI Hub service:
 * 1. Primary: Laravel Admin API (/api/v1/admin/ai-hub/*) backed by MySQL + Python ai-service.
 * 2. Fallback: Direct Python ai-service (http://localhost:8001) or localStorage offline cache.
 */

const STORAGE_KEY = 'eventify_ai_hub_state_v1'
const AI_DIRECT_URL = (import.meta.env.VITE_AI_SERVICE_URL || 'http://127.0.0.1:8001').replace(/\/$/, '')

function mergeWithBase(providers, activeId) {
    const merged = INITIAL_PROVIDERS.map((base) => {
        const saved = Array.isArray(providers)
            ? providers.find((item) => item.id === base.id)
            : null
        if (!saved) {
            return { ...base, models: [...base.models] }
        }
        const savedModels = Array.isArray(saved.models) && saved.models.length ? saved.models : base.models
        const mergedModels = Array.from(new Set([...savedModels, ...base.models]))
        return {
            ...base,
            ...saved,
            models: mergedModels,
            model: saved.model || mergedModels[0] || base.model,
        }
    })

    return {
        providers: merged,
        activeId: activeId || 'ollama',
    }
}

function getLocalState() {
    const fallback = mergeWithBase(INITIAL_PROVIDERS, 'ollama')
    try {
        const raw = localStorage.getItem(STORAGE_KEY)
        if (!raw) return fallback
        const parsed = JSON.parse(raw)
        if (!Array.isArray(parsed?.providers)) return fallback
        return mergeWithBase(parsed.providers, parsed.activeId)
    } catch {
        return fallback
    }
}

function persistLocalState(state) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
        // ignore storage errors
    }
}

export const aiHubService = {
    async loadState() {
        const local = getLocalState()
        try {
            const json = await http.get('/admin/ai-hub/providers')
            const merged = mergeWithBase(json?.data?.providers, json?.data?.activeId)
            persistLocalState(merged)
            return merged
        } catch {
            try {
                const res = await fetch(`${AI_DIRECT_URL}/api/ai-hub/providers`)
                if (!res.ok) return local
                const remote = await res.json()
                const merged = mergeWithBase(remote?.providers, remote?.activeId)
                persistLocalState(merged)
                return merged
            } catch {
                return local
            }
        }
    },

    async saveState(state) {
        persistLocalState(state)
        const payload = {
            activeId: state.activeId,
            providers: state.providers.map((p) => {
                const entry = {
                    id: p.id,
                    on: Boolean(p.on),
                    url: p.url,
                    model: p.model,
                    models: p.models,
                }
                const rawKey = String(p.key || '').trim()
                if (rawKey && !rawKey.includes('•')) {
                    entry.key = rawKey
                }
                return entry
            }),
        }

        try {
            const json = await http.put('/admin/ai-hub/providers', payload)
            const merged = mergeWithBase(json?.data?.providers, json?.data?.activeId)
            persistLocalState(merged)
            return merged
        } catch (err) {
            if (err?.status && err.status < 500) {
                throw err
            }
            try {
                const res = await fetch(`${AI_DIRECT_URL}/api/ai-hub/providers`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                })
                if (res.ok) {
                    const remote = await res.json()
                    const merged = mergeWithBase(remote?.providers, remote?.activeId)
                    persistLocalState(merged)
                    return merged
                }
            } catch {
                // fallback handled below
            }
            throw err
        }
    },

    async syncModels(provider) {
        const payload = {
            id: provider.id,
            key: provider.key,
            url: provider.url,
        }
        try {
            const json = await http.post(`/admin/ai-hub/providers/${provider.id}/models`, payload)
            return json?.data || json
        } catch (err) {
            if (err?.status && err.status < 500) {
                throw err
            }
            const res = await fetch(`${AI_DIRECT_URL}/api/ai-hub/providers/${provider.id}/models`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            })
            const body = await res.json().catch(() => ({}))
            if (!res.ok) {
                throw new Error(body?.detail || 'Failed to sync models')
            }
            return body
        }
    },

    async testProvider(provider) {
        const payload = {
            id: provider.id,
            key: provider.key,
            url: provider.url,
        }
        try {
            const json = await http.post('/admin/ai-hub/test', payload)
            return json?.data || json
        } catch (err) {
            if (err?.status && err.status < 500) {
                throw err
            }
            const res = await fetch(`${AI_DIRECT_URL}/api/ai-hub/test`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            })
            const body = await res.json().catch(() => ({}))
            if (!res.ok) {
                throw new Error(body?.detail || 'Connection test failed')
            }
            return body
        }
    },

    validateProvider(provider) {
        if (provider.local) {
            const url = String(provider.url || '').trim()
            try {
                const parsed = new URL(url)
                if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
                    return 'URL_REQUIRED'
                }
            } catch {
                return 'URL_REQUIRED'
            }
            return null
        }

        if (!String(provider.key || '').trim()) {
            return 'KEY_REQUIRED'
        }
        return null
    },
}
