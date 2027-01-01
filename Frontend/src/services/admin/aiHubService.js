import { INITIAL_PROVIDERS } from '../../constants/aiHub'
import { http } from '../http.js'

/**
 * AI Hub service:
 * Talks strictly to Laravel Admin API (/api/v1/admin/ai-hub/*) backed by database + Python ai-service.
 */

try {
    localStorage.removeItem('eventify_ai_hub_state_v1')
} catch {
    // ignore storage errors
}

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

export const aiHubService = {
    async loadState() {
        try {
            const json = await http.get('/admin/ai-hub/providers')
            return mergeWithBase(json?.data?.providers, json?.data?.activeId)
        } catch {
            return null
        }
    },

    async saveState(state) {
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

        const json = await http.put('/admin/ai-hub/providers', payload)
        return mergeWithBase(json?.data?.providers, json?.data?.activeId)
    },

    async syncModels(provider) {
        const payload = {
            id: provider.id,
            key: provider.key,
            url: provider.url,
        }
        const json = await http.post(`/admin/ai-hub/providers/${provider.id}/models`, payload)
        return json?.data || json
    },

    async testProvider(provider) {
        const payload = {
            id: provider.id,
            key: provider.key,
            url: provider.url,
        }
        const json = await http.post('/admin/ai-hub/test', payload)
        return json?.data || json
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
