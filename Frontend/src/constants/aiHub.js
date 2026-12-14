/**
 * Initial AI Hub providers configuration (OpenAI, Google Gemini, Ollama).
 */
export const PROVIDER_ICONS = {
    openai: 'bolt',
    gemini: 'auto_awesome',
    ollama: 'terminal',
}

export const INITIAL_PROVIDERS = [
    {
        id: 'openai',
        name: 'OpenAI',
        on: true,
        key: 'sk-proj-••••••••',
        saved: true,
        model: 'gpt-4o',
        models: ['gpt-4o', 'gpt-4o-mini'],
        local: false,
    },
    {
        id: 'gemini',
        name: 'Google Gemini',
        on: false,
        key: 'AIza••••••••',
        saved: true,
        model: 'gemini-2.5-flash',
        models: ['gemini-2.5-pro', 'gemini-2.5-flash'],
        local: false,
    },
    {
        id: 'ollama',
        name: 'Ollama',
        on: true,
        url: 'http://localhost:11434',
        saved: true,
        model: 'llama3.1:8b',
        models: ['llama3.1:8b', 'qwen2.5:7b'],
        local: true,
    },
]
