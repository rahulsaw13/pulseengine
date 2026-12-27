import type { ApiSettings } from './providers';

export interface SttResult {
  text: string;
  latencyMs: number;
  provider: string;
  skippedSilence?: boolean;
}

const SILENCE_HALLUCINATIONS = new Set([
  'thank you.',
  'thank you for watching.',
  'thanks for watching.',
  'you',
  'bye.',
  'subtitles by',
]);

function isLikelyHallucination(text: string): boolean {
  const clean = text.trim().toLowerCase();
  if (!clean || clean.length < 2) return true;
  if (SILENCE_HALLUCINATIONS.has(clean)) return true;
  if (/^\[.*\]$/.test(clean) || /^\(.*\)$/.test(clean)) return true;
  return false;
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Ultra-fast Speech-to-Text for short (3-4s) compressed audio chunks.
 * Automatically picks the fastest endpoint for the user's connected API key:
 * - Groq: whisper-large-v3-turbo (~200-400ms per chunk)
 * - OpenAI: whisper-1 / gpt-4o-mini-transcribe
 * - Gemini: native generateContent inlineData audio (uses existing Gemini key!)
 */
export async function transcribeAudioChunk(
  blob: Blob,
  settings: ApiSettings,
  signal?: AbortSignal,
  options?: { fullRecording?: boolean },
): Promise<SttResult> {
  const start = performance.now();

  if (blob.size < 800) {
    return { text: '', latencyMs: 0, provider: settings.provider, skippedSilence: true };
  }

  // ---- Local Offline Whisper (100% FREE, zero API calls) ----
  if (settings.useLocalWhisper) {
    const base = (settings.localWhisperUrl || 'http://localhost:8765').replace(/\/+$/, '');
    const form = new FormData();
    const ext = blob.type.includes('mp4')
      ? 'm4a'
      : blob.type.includes('mpeg') || blob.type.includes('mp3')
        ? 'mp3'
        : blob.type.includes('wav')
          ? 'wav'
          : 'webm';
    form.append('file', blob, `chunk.${ext}`);

    const res = await fetch(`${base}/v1/audio/transcriptions`, {
      method: 'POST',
      body: form,
      signal,
    });
    if (!res.ok) {
      throw new Error(`Local Whisper HTTP ${res.status} — make sure scripts/local_whisper_server.py is running.`);
    }
    const data = (await res.json()) as { text?: string };
    const text = (data.text || '').trim();
    return {
      text: isLikelyHallucination(text) ? '' : text,
      latencyMs: Math.round(performance.now() - start),
      provider: 'local-whisper-free',
    };
  }

  // ---- Groq or OpenAI Whisper endpoint ----
  if (settings.provider === 'groq' || settings.provider === 'openai') {
    if (!settings.apiKey.trim()) {
      throw new Error('Missing API key for transcription. Click Connect API first.');
    }
    const base = settings.baseUrl.replace(/\/+$/, '');
    const url = `${base}/audio/transcriptions`;
    const form = new FormData();
    const ext = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('mpeg') || blob.type.includes('mp3') ? 'mp3' : blob.type.includes('wav') ? 'wav' : 'webm';
    form.append('file', blob, `chunk.${ext}`);
    form.append('model', settings.provider === 'groq' ? 'whisper-large-v3-turbo' : 'gpt-4o-mini-transcribe');
    form.append('response_format', 'json');
    form.append('temperature', '0');

    const res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${settings.apiKey.trim()}` },
      body: form,
      signal,
    });

    if (!res.ok) {
      let msg = `STT HTTP ${res.status}`;
      try {
        const body = await res.json();
        msg = body?.error?.message || msg;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }

    const data = (await res.json()) as { text?: string };
    const text = (data.text || '').trim();
    return {
      text: isLikelyHallucination(text) ? '' : text,
      latencyMs: Math.round(performance.now() - start),
      provider: settings.provider === 'groq' ? 'groq-whisper' : 'openai-stt',
    };
  }

  // ---- Google Gemini native inline audio transcription ----
  if (settings.provider === 'gemini') {
    if (!settings.apiKey.trim()) {
      throw new Error('Missing Gemini API key for transcription.');
    }
    const model = (settings.fastModel || 'gemini-3.5-flash-lite').replace(/^models\//, '');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      settings.apiKey.trim(),
    )}`;
    const mimeType = (blob.type || 'audio/webm').split(';')[0] === 'audio/mpeg' ? 'audio/mp3' : (blob.type || 'audio/webm').split(';')[0];
    const base64 = await blobToBase64(blob);

    const isFull = options?.fullRecording === true;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: isFull
                  ? 'Transcribe the ENTIRE audio recording verbatim from beginning to end in plain text. Include speaker turns if clear (e.g. "Speaker 1:", "Speaker 2:"). Do NOT summarize, skip sections, or stop early.'
                  : 'Transcribe ONLY the spoken words verbatim in plain text. If there is only silence, background noise, or no clear speech, output an empty string. Do not add timestamps, labels, or commentary.',
              },
              {
                inlineData: {
                  mimeType,
                  data: base64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          maxOutputTokens: isFull ? 8192 : 256,
        },
      }),
    });

    if (!res.ok) {
      let msg = `Gemini STT HTTP ${res.status}`;
      try {
        const body = await res.json();
        const first = Array.isArray(body) ? body[0] : body;
        msg = first?.error?.message || msg;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }

    const data = await res.json();
    const rawText: string =
      data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') ?? '';
    const text = rawText.trim();
    return {
      text: isLikelyHallucination(text) ? '' : text,
      latencyMs: Math.round(performance.now() - start),
      provider: 'gemini-audio',
    };
  }

  throw new Error(
    `Provider "${settings.provider}" does not have a built-in STT endpoint configured. Switch to Groq (fastest Whisper) or Google Gemini.`,
  );
}
