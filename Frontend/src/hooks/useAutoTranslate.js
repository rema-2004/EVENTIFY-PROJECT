import { useCallback, useEffect, useState } from 'react'
import { getCachedTranslation, needsAutoTranslation, requestTranslations } from '../services/translationService.js'

/**
 * Translates an array of dynamic database texts into `language` ('ar' | 'en')
 * using persistent client + server + SQLite caching, returning a fast `tr(text)` helper.
 */
export function useAutoTranslate(texts = [], language = 'ar') {
    const target = language === 'en' ? 'en' : 'ar'
    const [tick, setTick] = useState(0)

    const cleanList = []
    const seen = new Set()
    for (const t of texts) {
        const s = String(t ?? '').trim()
        if (s && !seen.has(s) && needsAutoTranslation(s, target)) {
            seen.add(s)
            cleanList.push(s)
        }
    }
    const batchKey = `${target}::${cleanList.join('\u0001')}`

    useEffect(() => {
        if (cleanList.length === 0) return undefined
        let alive = true
        requestTranslations(cleanList, target).then((didFetch) => {
            if (alive && didFetch) setTick((n) => n + 1)
        })
        return () => {
            alive = false
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [batchKey])

    const tr = useCallback(
        (text) => getCachedTranslation(text, target),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [target, tick],
    )

    return tr
}
