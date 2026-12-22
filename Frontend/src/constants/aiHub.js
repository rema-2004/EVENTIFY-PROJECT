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
        on: false,
        key: '',
        hasKey: false,
        saved: false,
        model: 'gpt-4o',
        models: [
            'gpt-4o',
            'gpt-4o-mini',
            'gpt-4.1',
            'gpt-4.1-mini',
            'gpt-4.1-nano',
            'o3-mini',
            'o4-mini',
            'gpt-4-turbo',
            'gpt-3.5-turbo',
        ],
        local: false,
    },
    {
        id: 'gemini',
        name: 'Google Gemini',
        on: false,
        key: '',
        hasKey: false,
        saved: false,
        model: 'gemini-2.5-flash',
        models: [
            'gemini-2.5-flash',
            'gemini-2.5-pro',
            'gemini-2.5-flash-lite',
            'gemini-2.0-flash',
            'gemini-2.0-flash-lite',
            'gemini-1.5-pro',
            'gemini-1.5-flash',
        ],
        local: false,
    },
    {
        id: 'ollama',
        name: 'Ollama',
        on: true,
        url: 'http://localhost:11434',
        saved: true,
        model: 'qwen2.5:0.5b',
        models: [
            'qwen2.5:0.5b',
            'qwen2.5:3b',
            'qwen2.5:7b',
            'llama3.1:8b',
            'llama3.2:3b',
            'llama3.2:1b',
            'mistral:7b',
            'gemma2:9b',
            'deepseek-r1:7b',
        ],
        local: true,
    },
]
