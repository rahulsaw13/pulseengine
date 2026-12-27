import { create } from 'zustand';
import type { ApiSettings } from '../engine/providers';
import { DEFAULT_SETTINGS } from '../engine/providers';
import type { ArtifactBlock, BlockType } from '../engine/blockParser';
import { mergeBlocks, parseStreamBlocks } from '../engine/blockParser';
import type { StreamMetrics } from '../engine/llmClient';
import { streamChatCompletion } from '../engine/llmClient';
import { runDemoStream } from '../engine/demoStream';
import { extractWakeCommand, selectModelForPrompt } from '../engine/router';

const SETTINGS_KEY = 'pulseengine_settings_v1';

function loadSettings(): ApiSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const merged: ApiSettings = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    // Auto-migrate retired Gemini 2.5 defaults to the current active model
    if (merged.provider === 'gemini') {
      const retired = new Set(['gemini-2.5-flash', 'gemini-2.5-flash-lite']);
      if (retired.has(merged.model)) merged.model = 'gemini-3.5-flash-lite';
      if (retired.has(merged.fastModel)) merged.fastModel = 'gemini-3.5-flash-lite';
      if (retired.has(merged.smartModel)) merged.smartModel = 'gemini-3.5-flash-lite';
    }
    return merged;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export interface SlideFrame {
  id: string;
  dataUrl: string;
  timestamp: string;
}

export interface TranscriptEntry {
  id: string;
  source: 'user' | 'mic' | 'system';
  text: string;
  timestamp: string;
}

const INITIAL_METRICS: StreamMetrics = {
  ttftMs: null,
  elapsedMs: 0,
  tokens: 0,
  tokensPerSec: 0,
  status: 'idle',
};

let activeController: AbortController | null = null;
let rafId: number | null = null;
let pendingFullText: string | null = null;
let pendingMetrics: StreamMetrics | null = null;
let snapshotBlocks: Record<string, ArtifactBlock> = {};

function formatNow(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

interface MeetingState {
  settings: ApiSettings;
  settingsOpen: boolean;
  activeFilter: 'all' | BlockType;
  blocks: Record<string, ArtifactBlock>;
  transcript: TranscriptEntry[];
  frames: SlideFrame[];
  metrics: StreamMetrics;
  rawStream: string;

  setSettingsOpen: (open: boolean) => void;
  updateSettings: (patch: Partial<ApiSettings>) => void;
  setActiveFilter: (filter: 'all' | BlockType) => void;
  addTranscript: (text: string, source: TranscriptEntry['source']) => void;
  addFrame: (dataUrl: string) => void;
  clearWorkspace: () => void;
  removeBlock: (id: string) => void;
  abortStream: () => void;
  submitPrompt: (prompt: string, source?: TranscriptEntry['source']) => Promise<void>;
  runDemo: () => void;
}

export const useMeetingStore = create<MeetingState>((set, get) => {
  const buildContextSummary = (allowedTypes?: BlockType[]): string => {
    const { blocks, transcript } = get();
    const blockList = Object.values(blocks);
    const blockSummaries = blockList.map(
      (b) => `- [${b.type}] id="${b.id}" title="${b.title}" (${b.content.length} chars)`,
    );

    // Include full source ONLY for blocks matching the requested type(s)
    // so live in-place edits (e.g. updating a flowchart or chart) are exact
    // while keeping context tiny and ultra-fast.
    const targetSet = allowedTypes && allowedTypes.length > 0 ? new Set(allowedTypes) : null;
    const activeSnapshots: string[] = [];
    let snapshotBudget = 3200;

    const sortedByRecent = [...blockList].sort((a, b) => b.updatedAt - a.updatedAt);
    for (const b of sortedByRecent) {
      if (targetSet && !targetSet.has(b.type)) continue;
      if (snapshotBudget <= 0) break;
      const cap = Math.min(1800, snapshotBudget);
      const snippet =
        b.content.length > cap ? `${b.content.slice(0, cap)}\n...(truncated)` : b.content;
      activeSnapshots.push(
        `CURRENT ${b.type.toUpperCase()} (id="${b.id}", title="${b.title}"):\n${snippet}`,
      );
      snapshotBudget -= snippet.length;
    }

    // Keep recent meeting context fast for live calls, while preserving longer
    // uploaded transcripts (up to 18k chars) so full meeting summaries stay complete.
    const recentEntries = transcript.slice(-20);
    let transcriptBudget = 18000;
    const recentTranscript: string[] = [];
    for (let i = recentEntries.length - 1; i >= 0; i--) {
      const t = recentEntries[i];
      const line = `[${t.timestamp} ${t.source}] ${t.text}`;
      if (line.length > transcriptBudget && recentTranscript.length > 0) break;
      recentTranscript.unshift(line);
      transcriptBudget -= line.length;
    }

    const parts: string[] = [];
    if (blockSummaries.length > 0) {
      parts.push(`Existing canvas blocks:\n${blockSummaries.join('\n')}`);
    }
    if (activeSnapshots.length > 0) {
      parts.push(`Active block content to update in place if relevant:\n${activeSnapshots.join('\n\n')}`);
    }
    if (recentTranscript.length > 0) {
      parts.push(`Recent meeting context:\n${recentTranscript.join('\n')}`);
    }
    return parts.join('\n\n');
  };

  const scheduleFlush = () => {
    if (rafId !== null) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = null;
      if (pendingFullText === null || pendingMetrics === null) return;
      const parsed = parseStreamBlocks(pendingFullText);
      const merged = mergeBlocks(snapshotBlocks, parsed, false);
      set({
        blocks: merged,
        rawStream: pendingFullText,
        metrics: pendingMetrics,
      });
    });
  };

  const beginStream = () => {
    if (activeController) {
      activeController.abort();
    }
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    activeController = new AbortController();
    snapshotBlocks = { ...get().blocks };
    pendingFullText = '';
    pendingMetrics = { ...INITIAL_METRICS, status: 'connecting' };
    set({ metrics: pendingMetrics, rawStream: '' });
    return activeController.signal;
  };

  const finishStream = (fullText: string, metrics: StreamMetrics) => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    const parsed = parseStreamBlocks(fullText);
    const merged = fullText ? mergeBlocks(snapshotBlocks, parsed, true) : snapshotBlocks;
    set({ blocks: merged, rawStream: fullText, metrics });
    activeController = null;
  };

  return {
    settings: loadSettings(),
    settingsOpen: false,
    activeFilter: 'all',
    blocks: {},
    transcript: [],
    frames: [],
    metrics: INITIAL_METRICS,
    rawStream: '',

    setSettingsOpen: (open) => set({ settingsOpen: open }),

    updateSettings: (patch) =>
      set((state) => {
        const next = { ...state.settings, ...patch };
        try {
          localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        return { settings: next };
      }),

    setActiveFilter: (filter) => set({ activeFilter: filter }),

    addTranscript: (text, source) =>
      set((state) => ({
        transcript: [
          ...state.transcript,
          { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, source, text, timestamp: formatNow() },
        ],
      })),

    addFrame: (dataUrl) =>
      set((state) => ({
        // Keep up to the last 10 distinct slide/screen frames for walkthrough vision context
        frames: [
          ...state.frames.slice(-9),
          { id: `${Date.now()}`, dataUrl, timestamp: formatNow() },
        ],
      })),

    clearWorkspace: () => {
      if (activeController) activeController.abort();
      set({ blocks: {}, transcript: [], frames: [], rawStream: '', metrics: INITIAL_METRICS });
    },

    removeBlock: (id) =>
      set((state) => {
        const next = { ...state.blocks };
        delete next[id];
        return { blocks: next };
      }),

    abortStream: () => {
      if (activeController) {
        activeController.abort();
        activeController = null;
      }
    },

    submitPrompt: async (prompt, source = 'user') => {
      const raw = prompt.trim();
      if (!raw) return;
      // Allow typed "Pulse, do this..." just like spoken wake word
      const cleaned = source === 'user' ? extractWakeCommand(raw) ?? raw : raw;
      get().addTranscript(raw, source);

      const { settings } = get();
      const route = selectModelForPrompt(cleaned, settings);
      const contextSummary = buildContextSummary(route.allowedTypes);
      const signal = beginStream();
      set({
        metrics: {
          ...INITIAL_METRICS,
          status: 'connecting',
          tier: route.tier,
          modelUsed: route.model,
          routeReason: route.reason,
        },
      });

      await streamChatCompletion(
        settings,
        cleaned,
        contextSummary,
        signal,
        {
          onChunk: (fullText, _delta, metrics) => {
            pendingFullText = fullText;
            pendingMetrics = metrics;
            scheduleFlush();
          },
          onComplete: (fullText, metrics) => {
            finishStream(fullText, metrics);
          },
          onError: (error, metrics) => {
            if (rafId !== null) {
              window.cancelAnimationFrame(rafId);
              rafId = null;
            }
            pendingFullText = null;
            pendingMetrics = null;
            set({ metrics: { ...metrics, status: 'error', error } });
            get().addTranscript(`Error: ${error}`, 'system');
            activeController = null;
          },
        },
        route,
        get().frames.map((f) => f.dataUrl),
      );
    },

    runDemo: () => {
      get().addTranscript(
        'Demo meeting: Summarize Q4 Product Sync, chart Q4 revenue vs target, diagram the streaming pipeline, and design a pricing card.',
        'user',
      );
      const signal = beginStream();
      runDemoStream(signal, {
        onChunk: (fullText, _delta, metrics) => {
          pendingFullText = fullText;
          pendingMetrics = metrics;
          scheduleFlush();
        },
        onComplete: (fullText, metrics) => {
          finishStream(fullText, metrics);
        },
        onError: (error, metrics) => {
          set({ metrics: { ...metrics, error } });
          activeController = null;
        },
      });
    },
  };
});
