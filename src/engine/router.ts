import type { ApiSettings } from './providers';
import type { BlockType } from './blockParser';

export type ModelTier = 'fast' | 'smart';

export interface RouteDecision {
  tier: ModelTier;
  model: string;
  reason: string;
  allowedTypes: BlockType[];
}

const SMART_PATTERNS: { regex: RegExp; reason: string }[] = [
  {
    regex: /\b(wireframe|mockup|mock-up|landing page|dashboard card|html|css|tailwind|prototype)\b/i,
    reason: 'UI design task',
  },
  {
    regex: /\b(design|create|build|draw|generate|make|sketch)\b.{0,28}\b(ui|ux|card|page|screen|component|layout|dashboard|form|navbar|sidebar|modal)\b/i,
    reason: 'UI design task',
  },
  {
    regex: /\b(diagram|flowchart|sequence diagram|er diagram|entity relationship|class diagram|state diagram|mermaid|system design|architecture diagram)\b/i,
    reason: 'Diagram task',
  },
  {
    regex: /\b(multi[- ]step|detailed analysis|deep dive|refactor|reorganize all)\b/i,
    reason: 'Complex synthesis',
  },
];

/**
 * Detects which specific artifact type(s) the user explicitly asked for
 * so the model does ONLY what was requested (faster & cleaner).
 */
export function detectRequestedTypes(prompt: string): BlockType[] {
  const types: BlockType[] = [];
  const wantsNotes = /\b(note|notes|summarize|summary|action item|minutes|recap|take notes|bullet|decisions)\b/i.test(prompt);
  const wantsChart = /\b(chart|graph|plot|bar chart|line chart|pie chart|area chart|histogram|visualize.*data|metrics chart)\b/i.test(prompt);
  const wantsDiagram = /\b(diagram|flowchart|flow chart|sequence|er diagram|class diagram|state diagram|mermaid|architecture)\b/i.test(prompt);
  const wantsDesign =
    /\b(wireframe|mockup|mock-up|landing page|dashboard card|html|css|tailwind|prototype)\b/i.test(prompt) ||
    /\b(design|create|build|draw|generate|make|sketch)\b.{0,28}\b(ui|ux|card|page|screen|component|layout|dashboard|form|navbar|sidebar|modal)\b/i.test(prompt);

  if (wantsNotes) types.push('notes');
  if (wantsChart) types.push('chart');
  if (wantsDiagram) types.push('diagram');
  if (wantsDesign) types.push('design');

  // Default to notes if no specific visual type was named
  if (types.length === 0) return ['notes'];
  return types;
}

/**
 * Zero-latency local intent classifier that routes each prompt to either
 * the Fast tier (notes, live speech, quick charts) or Smart tier (UI designs,
 * diagrams, complex multi-artifact requests).
 */
export function selectModelForPrompt(prompt: string, settings: ApiSettings): RouteDecision {
  const fastModel = (settings.fastModel || settings.model).trim();
  const smartModel = (settings.smartModel || settings.model).trim();
  const allowedTypes = detectRequestedTypes(prompt);

  if (settings.routingMode === 'fast') {
    return { tier: 'fast', model: fastModel, reason: 'Locked to Fast tier', allowedTypes };
  }
  if (settings.routingMode === 'smart') {
    return { tier: 'smart', model: smartModel, reason: 'Locked to Smart tier', allowedTypes };
  }

  for (const rule of SMART_PATTERNS) {
    if (rule.regex.test(prompt)) {
      return { tier: 'smart', model: smartModel, reason: rule.reason, allowedTypes };
    }
  }

  // Long pasted transcripts asking for multiple artifacts benefit from smart tier
  if (prompt.length > 900 && allowedTypes.length > 1) {
    return { tier: 'smart', model: smartModel, reason: 'Long multi-artifact transcript', allowedTypes };
  }

  return { tier: 'fast', model: fastModel, reason: 'Fast live notes / quick update', allowedTypes };
}

/**
 * Checks if a spoken transcript phrase starts with or contains the "Pulse" wake word.
 * Returns the stripped command text if triggered, or null otherwise.
 */
export function extractWakeCommand(transcript: string): string | null {
  const match = transcript.match(/\b(?:hey\s+|ok\s+|okay\s+)?pulse[,:.\s-]+([\s\S]+)$/i);
  if (!match) return null;
  const cmd = match[1].trim();
  return cmd.length >= 2 ? cmd : null;
}
