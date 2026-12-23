import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import AppPageHead from '../../components/app/AppPageHead'
import AdminSidebar, { AdminMobileHeader } from '../../components/admin/AdminSidebar'
import AdminTopbar from '../../components/admin/AdminTopbar'
import { INITIAL_PROVIDERS, PROVIDER_ICONS } from '../../constants/aiHub'
import { useMotion } from '../../hooks/useMotion'
import { aiHubService } from '../../services/admin/aiHubService'
import { toast } from '../../utils/toast'
import '../../styles/admin/admin.css'
import '../../styles/admin/admin-ai-hub.css'

export default function AdminAiHub() {
    const { t } = useTranslation()

    useMotion([])

    const [providers, setProviders] = useState(() =>
        INITIAL_PROVIDERS.map((p) => ({ ...p, models: [...p.models] })),
    )
    const [activeId, setActiveId] = useState('ollama')
    const [reveal, setReveal] = useState({})
    const [errors, setErrors] = useState({})
    const [statusInfo, setStatusInfo] = useState({})
    const [busySync, setBusySync] = useState({})
    const [busyTest, setBusyTest] = useState({})
    const [customModels, setCustomModels] = useState({})
    const [flashingId, setFlashingId] = useState(null)
    const [loaded, setLoaded] = useState(false)

    const triggerFlash = (id) => {
        setFlashingId(id)
        window.setTimeout(() => {
            setFlashingId((curr) => (curr === id ? null : curr))
        }, 720)
    }

    useEffect(() => {
        let mounted = true
        aiHubService.loadState()
            .then((state) => {
                if (!mounted || !state) return
                setProviders(state.providers)
                setActiveId(state.activeId)
            })
            .finally(() => {
                if (mounted) setLoaded(true)
            })
        return () => { mounted = false }
    }, [])

    const persistNext = async (nextProviders, nextActiveId = activeId) => {
        try {
            await aiHubService.saveState({ providers: nextProviders, activeId: nextActiveId })
            return true
        } catch (err) {
            const msg = err?.message || 'Failed to save provider settings'
            toast(msg, 'error')
            return false
        }
    }

    const patch = (id, updates) => {
        setProviders((prev) => prev.map((p) => (p.id === id ? { ...p, ...updates } : p)))
        setErrors((prev) => (prev[id] ? { ...prev, [id]: null } : prev))
    }

    const enabled = providers.filter((p) => p.on)
    const current = enabled.find((p) => p.id === activeId) ? activeId : enabled[0]?.id || ''

    const handleChangeDefault = async (nextId) => {
        setActiveId(nextId)
        await persistNext(providers, nextId)
    }

    const handleToggle = async (provider) => {
        if (!loaded) return
        const nextOn = !provider.on
        if (nextOn && !provider.local && !String(provider.key || '').trim() && !provider.hasKey && !provider.saved) {
            const msg = t('adminAiHub.errKeyRequired')
            setErrors((prev) => ({ ...prev, [provider.id]: msg }))
            toast(msg, 'error')
            return
        }
        const nextProviders = providers.map((p) => (p.id === provider.id ? { ...p, on: nextOn } : p))
        const nextActive = nextOn
            ? (!provider.local ? provider.id : (activeId || provider.id))
            : (activeId === provider.id ? (nextProviders.find((p) => p.on)?.id || '') : activeId)

        setProviders(nextProviders)
        setActiveId(nextActive)
        const ok = await persistNext(nextProviders, nextActive)
        if (!ok) return
        triggerFlash(provider.id)
        toast(
            nextOn
                ? t('adminAiHub.msgEnabled', { name: provider.name })
                : t('adminAiHub.msgDisabled', { name: provider.name }),
            'success',
        )
    }

    const enableAndSave = async (providerId, updates) => {
        const target = providers.find((p) => p.id === providerId)
        const nextProviders = providers.map((p) =>
            p.id === providerId ? { ...p, ...updates, on: true, saved: true, hasKey: !p.local || p.hasKey } : p,
        )
        const nextActive = target && !target.local ? providerId : (activeId || providerId)
        setProviders(nextProviders)
        setActiveId(nextActive)
        setErrors((prev) => (prev[providerId] ? { ...prev, [providerId]: null } : prev))
        return await persistNext(nextProviders, nextActive)
    }

    const handleSave = async (event, provider) => {
        event.preventDefault()
        const errorCode = aiHubService.validateProvider(provider)
        if (errorCode) {
            const msg = errorCode === 'URL_REQUIRED'
                ? t('adminAiHub.errUrlRequired')
                : t('adminAiHub.errKeyRequired')
            setErrors((prev) => ({ ...prev, [provider.id]: msg }))
            toast(msg, 'error')
            return
        }

        const ok = await enableAndSave(provider.id, {})
        if (!ok) return
        triggerFlash(provider.id)
        toast(t('adminAiHub.msgSaved', { name: provider.name }), 'success')
    }

    const handleSyncModels = async (provider) => {
        setBusySync((prev) => ({ ...prev, [provider.id]: true }))
        setErrors((prev) => ({ ...prev, [provider.id]: null }))
        try {
            const res = await aiHubService.syncModels(provider)
            const fetched = Array.isArray(res?.models) && res.models.length ? res.models : provider.models
            const nextModel = fetched.includes(provider.model) ? provider.model : fetched[0]
            const nextProviders = providers.map((p) =>
                p.id === provider.id ? { ...p, models: fetched, model: nextModel } : p,
            )
            setProviders(nextProviders)
            await persistNext(nextProviders)
            setStatusInfo((prev) => ({ ...prev, [provider.id]: res?.detail || t('adminAiHub.msgSynced', { name: provider.name, count: fetched.length }) }))
            toast(t('adminAiHub.msgSynced', { name: provider.name, count: fetched.length }), 'success')
        } catch (err) {
            const msg = err?.message || 'Failed to sync models'
            setErrors((prev) => ({ ...prev, [provider.id]: msg }))
            toast(msg, 'error')
        } finally {
            setBusySync((prev) => ({ ...prev, [provider.id]: false }))
        }
    }

    const handleTest = async (provider) => {
        setBusyTest((prev) => ({ ...prev, [provider.id]: true }))
        setErrors((prev) => ({ ...prev, [provider.id]: null }))
        try {
            const res = await aiHubService.testProvider(provider)
            const nextModels = Array.isArray(res?.models) && res.models.length ? res.models : provider.models
            const nextModel = nextModels.includes(provider.model) ? provider.model : nextModels[0]
            const nextProviders = providers.map((p) =>
                p.id === provider.id ? { ...p, models: nextModels, model: nextModel, on: true, saved: true, hasKey: !p.local || p.hasKey } : p,
            )
            const nextActive = !provider.local ? provider.id : (activeId || provider.id)
            setProviders(nextProviders)
            setActiveId(nextActive)
            const msg = res?.detail || t('adminAiHub.msgTested', { name: provider.name })
            setStatusInfo((prev) => ({ ...prev, [provider.id]: msg }))
            triggerFlash(provider.id)
            toast(msg, 'success')
        } catch (err) {
            const msg = err?.message || 'Connection failed'
            setErrors((prev) => ({ ...prev, [provider.id]: msg }))
            toast(msg, 'error')
        } finally {
            setBusyTest((prev) => ({ ...prev, [provider.id]: false }))
        }
    }

    const handleAddCustomModel = (provider) => {
        const name = String(customModels[provider.id] || '').trim()
        if (!name) return
        const nextModels = Array.from(new Set([name, ...provider.models]))
        patch(provider.id, { models: nextModels, model: name })
        setCustomModels((prev) => ({ ...prev, [provider.id]: '' }))
    }

    return (
        <>
            <AppPageHead title={t('adminAiHub.pageTitle')} />
            <AdminMobileHeader />
            <div className="flex min-h-screen">
                <AdminSidebar />
                <main className="flex-1 w-full px-4 md:px-10 py-6 pb-24 lg:pb-10">
                    <AdminTopbar title={{ en: 'AI HUB', ar: 'AI HUB' }} />

                    <div className="aih">
                        {/* Header */}
                        <div className="aih-head">
                            <h2 className="aih-title" translate="no">
                                <span className="aih-ico" aria-hidden="true">
                                    <span className="material-symbols-outlined text-[24px]">smart_toy</span>
                                </span>
                                {t('adminAiHub.heading')}
                            </h2>

                            <span className="aih-pill">
                                <span
                                    className={`aih-dot ${enabled.length > 0 ? 'on' : ''}`}
                                    aria-hidden="true"
                                />
                                <span>
                                    {t('adminAiHub.enabledSummary', {
                                        count: enabled.length,
                                        total: providers.length,
                                    })}
                                </span>
                            </span>
                        </div>

                        {/* Default Platform Provider Bar */}
                        <div className="aih-bar">
                            <label className="aih-bar__label" htmlFor="aih-default-provider">
                                <span
                                    className={`aih-signal ${enabled.length > 0 ? '' : 'off'}`}
                                    aria-hidden="true"
                                >
                                    <span />
                                    <span />
                                    <span />
                                </span>
                                {t('adminAiHub.defaultProviderLabel')}
                            </label>
                            <select
                                id="aih-default-provider"
                                className="aih-sel"
                                aria-label={t('adminAiHub.defaultProviderAria')}
                                value={current}
                                onChange={(e) => handleChangeDefault(e.target.value)}
                                disabled={!enabled.length}
                            >
                                {enabled.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.name} — {p.model}
                                    </option>
                                ))}
                                {!enabled.length && (
                                    <option value="">{t('adminAiHub.enableProviderFirst')}</option>
                                )}
                            </select>
                        </div>

                        {/* 3 Provider Cards */}
                        <section
                            className="aih-cards"
                            data-no-reveal
                            aria-label={t('adminAiHub.cardsAria')}
                        >
                            {providers.map((p) => {
                                const iconName = PROVIDER_ICONS[p.id] || 'hub'
                                const cardError = errors[p.id]
                                const okInfo = statusInfo[p.id]

                                return (
                                    <form
                                        key={p.id}
                                        className={`aih-pc spotlight ${p.on ? 'on' : ''} ${flashingId === p.id ? 'is-flashing' : ''}`}
                                        onSubmit={(e) => handleSave(e, p)}
                                        noValidate
                                    >
                                        <div className="aih-ph">
                                            <span className="aih-pi" aria-hidden="true">
                                                <span className="material-symbols-outlined text-[22px]">
                                                    {iconName}
                                                </span>
                                            </span>
                                            <div className="aih-pn">
                                                <b translate="no">{p.name}</b>
                                                <span>{t(`adminAiHub.providers.${p.id}`)}</span>
                                            </div>
                                            <span className="aih-st">
                                                {p.on ? t('adminAiHub.statusEnabled') : t('adminAiHub.statusOff')}
                                            </span>
                                            <button
                                                type="button"
                                                className={`aih-sw ${p.on ? 'on' : ''}`}
                                                role="switch"
                                                aria-checked={p.on}
                                                aria-label={t('adminAiHub.enableAria', { name: p.name })}
                                                onClick={() => handleToggle(p)}
                                            />
                                        </div>

                                        <div className="aih-pb">
                                            {p.local ? (
                                                <div>
                                                    <label className="aih-lb" htmlFor={`aih-url-${p.id}`}>
                                                        {t('adminAiHub.serverUrlLabel')}
                                                    </label>
                                                    <div className="aih-fld">
                                                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                                            link
                                                        </span>
                                                        <input
                                                            id={`aih-url-${p.id}`}
                                                            type="url"
                                                            value={p.url || ''}
                                                            placeholder="http://localhost:11434"
                                                            onChange={(e) => patch(p.id, { url: e.target.value, saved: false })}
                                                        />
                                                    </div>
                                                </div>
                                            ) : (
                                                <div>
                                                    <label className="aih-lb" htmlFor={`aih-key-${p.id}`}>
                                                        {t('adminAiHub.apiKeyLabel')}
                                                    </label>
                                                    <div className="aih-fld">
                                                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                                            key
                                                        </span>
                                                        <input
                                                            id={`aih-key-${p.id}`}
                                                            type={reveal[p.id] ? 'text' : 'password'}
                                                            autoComplete="off"
                                                            value={p.key || ''}
                                                            placeholder={t('adminAiHub.keyPlaceholder')}
                                                            onChange={(e) => patch(p.id, { key: e.target.value, saved: false })}
                                                        />
                                                        <button
                                                            type="button"
                                                            aria-label={reveal[p.id] ? t('adminAiHub.hideKey') : t('adminAiHub.showKey')}
                                                            onClick={() => setReveal((prev) => ({ ...prev, [p.id]: !prev[p.id] }))}
                                                        >
                                                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                                                {reveal[p.id] ? 'visibility_off' : 'visibility'}
                                                            </span>
                                                        </button>
                                                    </div>
                                                </div>
                                            )}

                                            {/* Improved LLM Selector + Live Sync + Visual Model Chips */}
                                            <div>
                                                <div className="aih-llm-head">
                                                    <label className="aih-lb" htmlFor={`aih-model-${p.id}`}>
                                                        {t('adminAiHub.modelLabel')}
                                                        <span className="aih-llm-count" translate="no">
                                                            {t('adminAiHub.modelsCount', { count: p.models.length })}
                                                        </span>
                                                    </label>
                                                    <button
                                                        type="button"
                                                        className="aih-sync-btn"
                                                        onClick={() => handleSyncModels(p)}
                                                        disabled={Boolean(busySync[p.id])}
                                                    >
                                                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                                            sync
                                                        </span>
                                                        {busySync[p.id] ? t('adminAiHub.syncing') : t('adminAiHub.syncModels')}
                                                    </button>
                                                </div>

                                                <select
                                                    id={`aih-model-${p.id}`}
                                                    className="aih-sel"
                                                    value={p.model}
                                                    onChange={(e) => patch(p.id, { model: e.target.value })}
                                                >
                                                    {p.models.map((m) => (
                                                        <option key={m} value={m}>{m}</option>
                                                    ))}
                                                </select>

                                                <div className="aih-custom-model">
                                                    <input
                                                        type="text"
                                                        value={customModels[p.id] || ''}
                                                        placeholder={t('adminAiHub.customModelPlaceholder')}
                                                        onChange={(e) => setCustomModels((prev) => ({ ...prev, [p.id]: e.target.value }))}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter') {
                                                                e.preventDefault()
                                                                handleAddCustomModel(p)
                                                            }
                                                        }}
                                                    />
                                                    <button type="button" onClick={() => handleAddCustomModel(p)}>
                                                        {t('adminAiHub.addModel')}
                                                    </button>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="aih-pf">
                                            {cardError && (
                                                <span className="aih-hint err" role="alert">
                                                    <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                                        error
                                                    </span>
                                                    {cardError}
                                                </span>
                                            )}
                                            {!cardError && okInfo && (
                                                <span className="aih-hint ok" role="status">
                                                    <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                                        check_circle
                                                    </span>
                                                    {okInfo}
                                                </span>
                                            )}

                                            <div className="aih-pf-actions">
                                                <button
                                                    type="button"
                                                    className="aih-test-btn"
                                                    onClick={() => handleTest(p)}
                                                    disabled={Boolean(busyTest[p.id])}
                                                >
                                                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                                        network_check
                                                    </span>
                                                    {busyTest[p.id] ? t('adminAiHub.testing') : t('adminAiHub.testConnection')}
                                                </button>
                                                <button type="submit" className="aih-save btn-primary">
                                                    <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                                        save
                                                    </span>
                                                    {t('adminAiHub.save')}
                                                </button>
                                            </div>
                                        </div>
                                    </form>
                                )
                            })}
                        </section>
                    </div>
                </main>
            </div>
        </>
    )
}
