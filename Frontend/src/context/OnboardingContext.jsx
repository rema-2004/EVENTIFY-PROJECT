import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { removeKeys } from '../utils/storage'
import { useAuth } from '../hooks/useAuth'
import { profileService } from '../services/user/profileService.js'
import { challengeService } from '../services/user/challengeService.js'
import { toast } from '../utils/toast'

const OnboardingContext = createContext(null)

// Clean up legacy local-only profile/onboarding keys from older builds.
removeKeys(
    'eventify:participant-profile',
    'eventify_userProfile',
    'eventify_current_participant',
    'eventify_completed_participants',
    'eventify_org_name',
)

// Transient in-memory onboarding preferences during this session.
const INITIAL_PREFS = {
    experienceLevel: 'junior',
    participationPreference: 'Both',
    setupMethod: 'resume', // 'resume' | 'wizard'
}

// Onboarding experience item { title, org, period, desc } -> API { title, organization, period, description }
function toApiExperience(list) {
    return (list || [])
        .filter((e) => e && String(e.title || '').trim())
        .slice(0, 10)
        .map((e) => ({
            title: String(e.title).trim().slice(0, 150),
            organization: String(e.org ?? e.organization ?? '').trim().slice(0, 150) || null,
            period: String(e.period ?? '').trim().slice(0, 100) || null,
            description: String(e.desc ?? e.description ?? '').trim().slice(0, 500) || null,
        }))
}

function uniqueStrings(list, max, maxLen) {
    const seen = new Set()
    const out = []
    for (const raw of list || []) {
        const v = String(raw || '').trim().slice(0, maxLen)
        const key = v.toLowerCase()
        if (!v || seen.has(key)) continue
        seen.add(key)
        out.push(v)
        if (out.length >= max) break
    }
    return out
}

/** Onboarding/profile data -> PATCH /profile payload (only the fields that were given). */
function toApiProfile(data) {
    const payload = {}
    const name = data.name ?? data.fullName
    if (name !== undefined && String(name).trim()) payload.name = String(name).trim().slice(0, 150)
    const headline = data.headline ?? data.education
    if (headline !== undefined) payload.headline = String(headline || '').trim().slice(0, 150) || null
    if (data.location !== undefined) payload.location = String(data.location || '').trim().slice(0, 150) || null
    if (data.major !== undefined) payload.major = data.major || null
    if (data.city !== undefined) payload.city = data.city || null
    if (data.about !== undefined) payload.about = String(data.about || '').trim().slice(0, 600) || null
    if (Array.isArray(data.skills)) payload.skills = uniqueStrings(data.skills, 30, 100)
    if (Array.isArray(data.interests)) payload.interests = uniqueStrings(data.interests, 20, 60)
    if (Array.isArray(data.experience)) payload.experience = toApiExperience(data.experience)
    return payload
}

export function OnboardingProvider({ children }) {
    const { account, accountType, role, refresh } = useAuth()
    const isParticipant = accountType === 'user' && role === 'participant'
    const accountId = isParticipant ? account?.id ?? null : null

    // "Reset Flow" (home page test button) re-locks the dashboard for this session only.
    const [forcedIncomplete, setForcedIncomplete] = useState(false)

    // The login response has no skills, so profile_complete is missing until /me is fetched once.
    const refreshedFor = useRef(null)
    useEffect(() => {
        if (!accountId) {
            setForcedIncomplete(false)
            return
        }
        setForcedIncomplete(false)
        if (account?.profile_complete !== undefined || refreshedFor.current === accountId) return
        refreshedFor.current = accountId
        refresh().catch(() => {})
    }, [accountId, account?.profile_complete, refresh])

    // Server says the profile is complete (headline + at least one skill) → unlocked.
    const isProfileComplete = !forcedIncomplete && Boolean(isParticipant && account?.profile_complete)

    const [prefs, setPrefs] = useState(() => ({ ...INITIAL_PREFS }))

    // The profile shown across the app comes strictly from the API account (/me).
    const userProfile = useMemo(() => ({
        ...prefs,
        fullName: account?.name || '',
        name: account?.name || '',
        email: account?.email || '',
        education: account?.headline || '',
        headline: account?.headline || '',
        location: account?.location || '',
        major: account?.major || '',
        city: account?.city || '',
        about: account?.about || '',
        skills: Array.isArray(account?.skills) ? account.skills : [],
        interests: Array.isArray(account?.interests) ? account.interests : [],
        experience: Array.isArray(account?.experience) ? account.experience : [],
        resumeFileName: account?.cv_name || prefs.resumeFileName || '',
        avatar: account?.avatar || null,
    }), [account, prefs])

    const setIsProfileComplete = useCallback((status) => {
        const flag = Boolean(status)
        if (!flag) {
            setForcedIncomplete(true)
            return
        }
        setForcedIncomplete(false)
        refresh().catch(() => {})
    }, [refresh])

    const savePrefs = (data) => {
        setPrefs((prev) => {
            const next = { ...prev }
            ;['experienceLevel', 'participationPreference', 'setupMethod', 'resumeFileName'].forEach((k) => {
                if (data[k] !== undefined) next[k] = data[k]
            })
            return next
        })
    }

    /** Saves the profile fields to the API (PATCH /profile) and refreshes /me. Resolves to the new account. */
    const syncToServer = async (data) => {
        if (!accountId) return null
        const payload = toApiProfile(data)
        if (Object.keys(payload).length === 0) return account
        await profileService.update(payload)
        return refresh()
    }

    // Onboarding "projects" are saved as challenge submissions (title + description), skipping ones already there.
    const syncProjects = async (projects) => {
        const wanted = (projects || []).filter((p) => p && String(p.title || '').trim())
        if (!accountId || wanted.length === 0) return
        const existing = await challengeService.list()
        const titles = new Set((existing.data || []).map((x) => String(x.title).toLowerCase()))
        for (const p of wanted) {
            const title = String(p.title).trim().slice(0, 150)
            if (titles.has(title.toLowerCase())) continue
            const description = [p.context, p.desc].filter(Boolean).join(' — ').slice(0, 1000) || null
            await challengeService.create({ title, description })
        }
    }

    const updateProfile = (data) => {
        savePrefs(data)
        return syncToServer(data).catch((error) => {
            toast(error?.message || 'Could not save your profile', 'error')
            throw error
        })
    }

    // Unlocks the app only after the server accepted the profile. Resolves to true on success, false on failure.
    const completeProfile = async (data = {}) => {
        savePrefs(data)
        try {
            await Promise.all([syncToServer(data), syncProjects(data.projects)])
        } catch (error) {
            const first = error?.errors ? Object.values(error.errors).flat()[0] : null
            toast(first || error?.message || 'Could not save your profile', 'error')
            return false
        }
        setForcedIncomplete(false)
        return true
    }

    const resetProfile = () => {
        setPrefs(INITIAL_PREFS)
        setForcedIncomplete(true)
    }

    return (
        <OnboardingContext.Provider
            value={{
                isProfileComplete,
                setIsProfileComplete,
                userProfile,
                updateProfile,
                completeProfile,
                resetProfile,
            }}
        >
            {children}
        </OnboardingContext.Provider>
    )
}

export function useOnboarding() {
    const context = useContext(OnboardingContext)
    if (!context) {
        throw new Error('useOnboarding must be used within an OnboardingProvider')
    }
    return context
}
