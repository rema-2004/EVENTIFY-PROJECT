// Shared "saved" bookmark state between explore.jsx, opportunity.jsx, index.jsx and saved.jsx.
// Backed by the API (/my/saved-opportunities, POST|DELETE /events/{slug}/save); events are keyed by slug.
import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { loadSavedSlugs, subscribeSaved, toggleSavedSlug } from './studentApi.js'

let ownerId = null

/**
 * Returns [savedSlugs:Set, toggle(slug) => Promise<boolean>, loading].
 * toggle resolves to the new state (true = saved) and rejects with ApiError.
 */
export function useSavedSlugs() {
    const { account } = useAuth()
    const accountId = account?.id ?? null
    const [saved, setSaved] = useState(() => new Set())
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        let alive = true
        const unsubscribe = subscribeSaved((set) => { if (alive && set) setSaved(new Set(set)) })
        if (accountId) {
            const force = ownerId !== accountId
            ownerId = accountId
            loadSavedSlugs(force)
                .then((set) => { if (alive) setSaved(new Set(set)) })
                .catch(() => { /* list stays empty; actions still work */ })
                .finally(() => { if (alive) setLoading(false) })
        }
        return () => {
            alive = false
            unsubscribe()
        }
    }, [accountId])

    const toggle = useCallback((slug) => toggleSavedSlug(slug), [])

    return [saved, toggle, loading]
}
