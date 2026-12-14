import { INITIAL_PROVIDERS } from '../../constants/aiHub'

/**
 * AI Hub service (persisted in localStorage; ready to swap with apiFetch endpoints).
 */

const STORAGE_KEY = 'eventify_ai_hub_state_v1'

function getInitialState() {
    const fallback = {
        providers: INITIAL_PROVIDERS.map((p) => ({ ...p, models: [...p.models] })),
        activeId: 'openai',
    }

    try {
        const raw = localStorage.getItem(STORAGE_KEY)
        if (!raw) return fallback
        const parsed = JSON.parse(raw)
        if (!Array.isArray(parsed?.providers)) return fallback

        const merged = INITIAL_PROVIDERS.map((base) => {
            const saved = parsed.providers.find((item) => item.id === base.id)
            return saved
                ? { ...base, ...saved, models: [...base.models] }
                : { ...base, models: [...base.models] }
        })

        return {
            providers: merged,
            activeId: parsed.activeId || 'openai',
        }
    } catch {
        return fallback
    }
}

function persistState(state) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
        // ignore storage errors
    }
}

export const aiHubService = {
    async loadState() {
        return getInitialState()
    },

    async saveState(state) {
        persistState(state)
        return state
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
