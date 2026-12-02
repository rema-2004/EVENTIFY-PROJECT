import { useCallback, useEffect, useRef, useState } from 'react'
import { notificationService, notifyUnreadChanged } from '../services/notificationService.js'

// A notifications page filtered by the API itself, the way NotificationController
// is built: the open tab is ONE request (GET /notifications?unread=1 or
// ?kind=a,b — 15 per page), sent when the tab is opened, and "load more" asks
// for the next page of the same tab. The only number the API gives is
// meta.unread_count (shown on the "unread" tab and used by "mark all as read").
//
// `filters`: [{ key, params }], e.g. { key: 'review', params: { kind: ['team_submitted'] } }.
// `params.kind` is a list of kinds (sent comma-separated), `params.unread` true/false.

const toQuery = (params = {}, page = 1) => ({
    page,
    unread: params.unread ? 1 : undefined,
    kind: params.kind?.length ? params.kind.join(',') : undefined,
})

export function useNotificationFeed({ org = false, filters }) {
    const filtersRef = useRef(filters)
    filtersRef.current = filters

    const [active, setActive] = useState(filters[0].key)
    const [feed, setFeed] = useState({ items: [], page: 0, lastPage: 1 })
    const [unreadCount, setUnreadCount] = useState(0)
    const [state, setState] = useState({ loading: true, error: null })
    const [loadingMore, setLoadingMore] = useState(false)

    const fetchPage = useCallback(async (key, page) => {
        const f = filtersRef.current.find((x) => x.key === key) || filtersRef.current[0]
        const res = await notificationService.list(toQuery(f.params, page), { org })
        setUnreadCount(res.meta?.unread_count ?? 0)
        return {
            items: res.data || [],
            page: res.meta?.current_page || page,
            lastPage: res.meta?.last_page || 1,
        }
    }, [org])

    // Opening a tab = one request for its first page.
    useEffect(() => {
        let alive = true
        setState({ loading: true, error: null })
        setFeed({ items: [], page: 0, lastPage: 1 })
        fetchPage(active, 1)
            .then((res) => { if (alive) { setFeed(res); setState({ loading: false, error: null }) } })
            .catch((err) => { if (alive) setState({ loading: false, error: err }) })
        return () => { alive = false }
    }, [active, fetchPage])

    const loadMore = async () => {
        if (loadingMore || feed.page >= feed.lastPage) return
        setLoadingMore(true)
        try {
            const res = await fetchPage(active, feed.page + 1)
            setFeed((cur) => {
                const seen = new Set(cur.items.map((n) => n.id))
                return { ...res, items: [...cur.items, ...res.items.filter((n) => !seen.has(n.id))] }
            })
        } finally {
            setLoadingMore(false)
        }
    }

    const setRead = (id, read) => setFeed((cur) => ({
        ...cur,
        items: cur.items.map((x) => (x.id === id ? { ...x, is_read: read } : x)),
    }))

    // PATCH /{id}/read — shown as read right away, undone if the request fails.
    const markRead = (n) => {
        if (n.is_read) return Promise.resolve()
        setRead(n.id, true)
        setUnreadCount((c) => Math.max(0, c - 1))
        return notificationService.markAsRead(n.id, { org })
            .then(notifyUnreadChanged)
            .catch((err) => {
                setRead(n.id, false)
                setUnreadCount((c) => c + 1)
                throw err
            })
    }

    // PATCH /read-all
    const markAll = async () => {
        await notificationService.markAllAsRead({ org })
        setFeed((cur) => ({ ...cur, items: cur.items.map((x) => ({ ...x, is_read: true })) }))
        setUnreadCount(0)
        notifyUnreadChanged()
    }

    return {
        active,
        setActive,
        items: feed.items,
        hasMore: feed.page < feed.lastPage,
        loadMore,
        loadingMore,
        unreadCount,
        loading: state.loading,
        error: state.error,
        markRead,
        markAll,
    }
}
