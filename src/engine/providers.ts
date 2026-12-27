export type ProviderId = 'groq' | 'gemini' | 'openai' | 'openrouter' | 'custom';

export interface ProviderPreset {
  id: ProviderId;
  name: string;
  description: string;
  baseUrl: string;
  defaultModel: string;
  defaultFastModel: string;
  defaultSmartModel: string;
  models: string[];
  keyPlaceholder: string;
  docsUrl: string;
  speedTag: string;
}

export type RoutingMode = 'auto' | 'fast' | 'smart';

export const PROVIDER_PRESETS: Record<ProviderId, ProviderPreset> = {
  groq: {
    id: 'groq',
    name: 'Groq',
    description: 'Ultra-low latency LPU inference (fastest TTFT)',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    defaultFastModel: 'llama-3.1-8b-instant',
    defaultSmartModel: 'llama-3.3-70b-versatile',
    models: [
      'llama-3.3-70b-versatile',
      'llama-3.1-8b-instant',
      'meta-llama/llama-4-scout-17b-16e-instruct',
      'qwen/qwen3-32b',
    ],
    keyPlaceholder: 'gsk_...',
    docsUrl: 'https://console.groq.com/keys',
    speedTag: 'Fastest',
  },
  gemini: {
    id: 'gemini',
    name: 'Google Gemini',
    description: 'Fast Flash models via OpenAI-compatible endpoint',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-3.5-flash-lite',
    defaultFastModel: 'gemini-3.5-flash-lite',
    defaultSmartModel: 'gemini-3.5-flash-lite',
    models: [
      'gemini-3.5-flash-lite',
      'gemini-2.5-flash',
      'gemini-2.5-flash-lite',
      'gemini-2.0-flash',
      'gemini-2.5-pro',
    ],
    keyPlaceholder: 'AIza...',
    docsUrl: 'https://aistudio.google.com/apikey',
    speedTag: 'Very Fast',
  },
  openai: {
    id: 'openai',
    name: 'OpenAI',
    description: 'GPT-4.1 / GPT-4o mini streaming API',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    defaultFastModel: 'gpt-4.1-nano',
    defaultSmartModel: 'gpt-4.1-mini',
    models: ['gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4.1-nano', 'gpt-4o'],
    keyPlaceholder: 'sk-...',
    docsUrl: 'https://platform.openai.com/api-keys',
    speedTag: 'Fast',
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter',
    description: 'One key for hundreds of fast models',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'google/gemini-2.5-flash',
    defaultFastModel: 'meta-llama/llama-3.1-8b-instruct',
    defaultSmartModel: 'google/gemini-2.5-flash',
    models: [
      'google/gemini-2.5-flash',
      'meta-llama/llama-3.1-8b-instruct',
      'anthropic/claude-3.5-haiku',
      'meta-llama/llama-3.3-70b-instruct',
      'openai/gpt-4o-mini',
    ],
    keyPlaceholder: 'sk-or-...',
    docsUrl: 'https://openrouter.ai/keys',
    speedTag: 'Flexible',
  },
  custom: {
    id: 'custom',
    name: 'Custom OpenAI-Compatible',
    description: 'Cerebras, Together, Ollama, vLLM, LM Studio, etc.',
    baseUrl: 'http://localhost:11434/v1',
    defaultModel: 'llama3.2',
    defaultFastModel: 'llama3.2',
    defaultSmartModel: 'llama3.2',
    models: [],
    keyPlaceholder: 'Optional for local servers',
    docsUrl: '',
    speedTag: 'Custom',
  },
};

export interface ApiSettings {
  provider: ProviderId;
  baseUrl: string;
  apiKey: string;
  model: string;
  fastModel: string;
  smartModel: string;
  routingMode: RoutingMode;
  temperature: number;
  maxTokens: number;
  autoNotes: boolean;
  wakeWordMode: boolean;
  useLocalWhisper: boolean;
  localWhisperUrl: string;
}

export const DEFAULT_SETTINGS: ApiSettings = {
  provider: 'groq',
  baseUrl: PROVIDER_PRESETS.groq.baseUrl,
  apiKey: '',
  model: PROVIDER_PRESETS.groq.defaultModel,
  fastModel: PROVIDER_PRESETS.groq.defaultFastModel,
  smartModel: PROVIDER_PRESETS.groq.defaultSmartModel,
  routingMode: 'auto',
  temperature: 0.3,
  maxTokens: 4096,
  autoNotes: false,
  wakeWordMode: true,
  useLocalWhisper: false,
  localWhisperUrl: 'http://localhost:8765',
};
