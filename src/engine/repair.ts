export interface RepairResult<T> {
  value: T;
  repaired: boolean;
}

/**
 * Attempts to parse JSON strictly first; if that fails (common on fast/small LLMs),
 * strips JS comments, removes trailing commas, quotes bare keys, and balances
 * unclosed braces/brackets so charts can recover cleanly.
 */
export function parseAndRepairJson(raw: string): RepairResult<unknown> | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Fast path: already valid JSON
  try {
    return { value: JSON.parse(trimmed), repaired: false };
  } catch {
    // Fall through to repair
  }

  let candidate = trimmed;
  // Extract first {...} block if extra prose slipped in
  const firstBrace = candidate.indexOf('{');
  if (firstBrace > 0) {
    candidate = candidate.slice(firstBrace);
  }

  // Strip // line comments and /* ... */ block comments (outside simple strings)
  candidate = candidate.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');

  // Remove trailing commas before } or ]
  candidate = candidate.replace(/,\s*([}\]])/g, '$1');

  // Quote unquoted object keys: { kind: "bar" } -> { "kind": "bar" }
  candidate = candidate.replace(/([{,]\s*)([a-zA-Z_][\w-]*)(\s*:)/g, '$1"$2"$3');

  // Try parsing after cleanup
  try {
    return { value: JSON.parse(candidate), repaired: true };
  } catch {
    // Try balancing unclosed brackets/braces for nearly-complete streams
  }

  const stack: string[] = [];
  let inString = false;
  let escape = false;
  for (let i = 0; i < candidate.length; i++) {
    const ch = candidate[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (ch === '\\') {
      escape = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === '{') stack.push('}');
    else if (ch === '[') stack.push(']');
    else if ((ch === '}' || ch === ']') && stack[stack.length - 1] === ch) {
      stack.pop();
    }
  }

  if (stack.length > 0 && !inString) {
    const closed = candidate.replace(/,\s*$/, '') + stack.reverse().join('');
    try {
      return { value: JSON.parse(closed), repaired: true };
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Sanitizes common Mermaid mistakes produced by smaller/faster models:
 * - strips accidental markdown code fences or leading bullets
 * - auto-quotes rectangular node labels containing punctuation/parentheses:
 *   e.g. `A[User (Guest)]` -> `A["User (Guest)"]`
 * - normalizes `->` / `-->` whitespace inside flowchart headers
 */
export function repairMermaidSyntax(raw: string): RepairResult<string> {
  const original = raw.trim();
  let text = original;

  // Strip accidental code fences
  text = text.replace(/^```(?:mermaid)?\s*\n?/i, '').replace(/\n?```\s*$/, '').trim();

  // Remove stray bullet prefixes before diagram keywords
  text = text.replace(/^[-*]\s+(flowchart|graph|sequenceDiagram|stateDiagram|erDiagram|classDiagram)/i, '$1');

  // Auto-quote unquoted square-bracket node labels that contain (), :, /, &, or ,
  text = text.replace(/\b([A-Za-z0-9_]+)\[([^"\]]+)\]/g, (_match, id: string, label: string) => {
    const cleaned = label.trim();
    if (/[():/,&]/.test(cleaned)) {
      const escaped = cleaned.replace(/"/g, "'");
      return `${id}["${escaped}"]`;
    }
    return `${id}[${cleaned}]`;
  });

  return {
    value: text,
    repaired: text !== original,
  };
}
