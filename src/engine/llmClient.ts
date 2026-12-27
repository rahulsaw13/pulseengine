import type { ApiSettings } from './providers';
import { SYSTEM_PROMPT } from './prompts';
import type { ModelTier } from './router';
import type { BlockType } from './blockParser';

export interface StreamMetrics {
  ttftMs: number | null;
  elapsedMs: number;
  tokens: number;
  tokensPerSec: number;
  status: 'idle' | 'connecting' | 'streaming' | 'done' | 'aborted' | 'error';
  tier?: ModelTier;
  modelUsed?: string;
  routeReason?: string;
  error?: string;
}

export interface StreamCallbacks {
  onChunk: (fullText: string, delta: string, metrics: StreamMetrics) => void;
  onComplete: (fullText: string, metrics: StreamMetrics) => void;
  onError: (error: string, metrics: StreamMetrics) => void;
}

function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.round(text.length / 4));
}

function normalizeEndpoint(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (trimmed.endsWith('/chat/completions')) return trimmed;
  return `${trimmed}/chat/completions`;
}

export async function streamChatCompletion(
  settings: ApiSettings,
  userPrompt: string,
  contextSummary: string,
  signal: AbortSignal,
  callbacks: StreamCallbacks,
  route?: { model: string; tier: ModelTier; reason: string; allowedTypes?: BlockType[] },
  imageDataUrls?: string[],
): Promise<void> {
  const startTime = performance.now();
  let ttftMs: number | null = null;
  let fullText = '';
  const modelToUse = route?.model || settings.model;

  const metrics = (status: StreamMetrics['status'], error?: string): StreamMetrics => {
    const elapsedMs = Math.max(1, Math.round(performance.now() - startTime));
    const tokens = estimateTokens(fullText);
    const generationSeconds = Math.max(0.05, (elapsedMs - (ttftMs ?? 0)) / 1000);
    return {
      ttftMs,
      elapsedMs,
      tokens,
      tokensPerSec: ttftMs === null ? 0 : Math.round(tokens / generationSeconds),
      status,
      tier: route?.tier,
      modelUsed: modelToUse,
      routeReason: route?.reason,
      error,
    };
  };

  if (!settings.apiKey.trim() && settings.provider !== 'custom') {
    callbacks.onError('Missing API key. Click Settings to connect a provider or use Demo Mode.', metrics('error'));
    return;
  }

  const endpoint = normalizeEndpoint(settings.baseUrl);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (settings.apiKey.trim()) {
    headers.Authorization = `Bearer ${settings.apiKey.trim()}`;
  }
  if (settings.provider === 'openrouter') {
    headers['HTTP-Referer'] = window.location.origin;
    headers['X-Title'] = 'PulseEngine Live Meeting Copilot';
  }

  const scopeLine =
    route?.allowedTypes && route.allowedTypes.length > 0
      ? `TASK SCOPE: Emit ONLY ${route.allowedTypes.map((t) => `type="${t}"`).join(', ')}. Do NOT emit any other block type.`
      : '';

  const userContent = [
    scopeLine,
    contextSummary ? `CURRENT WORKSPACE CONTEXT:\n${contextSummary}` : '',
    `USER REQUEST / NEW MEETING INPUT:\n${userPrompt}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const supportsVision = settings.provider !== 'groq';
  const usableImages = supportsVision && imageDataUrls ? imageDataUrls.slice(-8) : [];
  const finalUserText =
    usableImages.length > 0
      ? `${userContent}\n\nATTACHED PRESENTATION FRAMES (${usableImages.length}): Use any slides, diagrams, code, tables, or numbers visible in these frames alongside the meeting transcript.`
      : userContent;

  const userMessageContent =
    usableImages.length > 0
      ? [
          { type: 'text', text: finalUserText },
          ...usableImages.map((url) => ({
            type: 'image_url',
            image_url: { url },
          })),
        ]
      : finalUserText;

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      signal,
      body: JSON.stringify({
        model: modelToUse,
        temperature: settings.temperature,
        max_tokens: settings.maxTokens,
        stream: true,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userMessageContent },
        ],
      }),
    });

    if (!res.ok) {
      let detail = `HTTP ${res.status} ${res.statusText}`;
      try {
        const body = await res.json();
        const first = Array.isArray(body) ? body[0] : body;
        detail = first?.error?.message || first?.message || detail;
      } catch {
        // ignore JSON parse failure
      }
      callbacks.onError(detail, metrics('error', detail));
      return;
    }

    if (!res.body) {
      callbacks.onError('Provider returned an empty response stream.', metrics('error'));
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let sseBuffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      sseBuffer += decoder.decode(value, { stream: true });
      const lines = sseBuffer.split(/\r?\n/);
      sseBuffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || !line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (payload === '[DONE]') continue;

        try {
          const json = JSON.parse(payload);
          const delta: string =
            json?.choices?.[0]?.delta?.content ??
            json?.choices?.[0]?.message?.content ??
            '';
          if (delta) {
            if (ttftMs === null) {
              ttftMs = Math.round(performance.now() - startTime);
            }
            fullText += delta;
            callbacks.onChunk(fullText, delta, metrics('streaming'));
          }
        } catch {
          // Ignore partial SSE JSON chunks
        }
      }
    }

    callbacks.onComplete(fullText, metrics('done'));
  } catch (err: unknown) {
    if (signal.aborted) {
      callbacks.onComplete(fullText, metrics('aborted'));
      return;
    }
    const message = err instanceof Error ? err.message : 'Network error while streaming';
    callbacks.onError(message, metrics('error', message));
  }
}
