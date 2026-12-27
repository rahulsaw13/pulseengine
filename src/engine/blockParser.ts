export type BlockType = 'notes' | 'chart' | 'diagram' | 'design';
export type BlockMode = 'replace' | 'append';

export interface ArtifactBlock {
  id: string;
  type: BlockType;
  title: string;
  mode: BlockMode;
  content: string;
  streaming: boolean;
  updatedAt: number;
}

const VALID_TYPES = new Set<BlockType>(['notes', 'chart', 'diagram', 'design']);

function parseAttrs(attrString: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  // Support double-quoted, single-quoted, or unquoted simple attribute values
  const regex = /(\w+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(attrString)) !== null) {
    attrs[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? '';
  }
  return attrs;
}

function stripStrayTailTags(raw: string): string {
  // Some lightweight models occasionally emit </data>, </block>, or </notes> instead of <<<END>>>
  return raw.replace(/\s*<\/(?:data|block|notes|chart|diagram|design|output)>\s*$/i, '').trimEnd();
}

function stripCodeFences(raw: string, type: BlockType): string {
  if (type === 'notes') return stripStrayTailTags(raw);
  const trimmed = stripStrayTailTags(raw).trim();
  const match = trimmed.match(/^```[\w-]*\s*\n([\s\S]*?)```$/);
  if (match) return match[1].trim();
  // Handle unclosed fence while streaming
  if (trimmed.startsWith('```')) {
    const firstNewline = trimmed.indexOf('\n');
    if (firstNewline !== -1) {
      return trimmed.slice(firstNewline + 1).replace(/```\s*$/, '').trim();
    }
  }
  return trimmed;
}

// Match <<<BLOCK ...> / >> / >>> or <<BLOCK ...>
const OPEN_HEADER_RE = /<{2,3}\s*BLOCK\b([^>\r\n]*?)>{1,3}/i;
// Match <<<END>>> / <<<END> / <<END>> / <<<END
const END_TOKEN_RE = /<{2,3}\s*END\s*>{0,3}/i;

/**
 * Incrementally parses <<<BLOCK ...>>> ... <<<END>>> segments from a streaming buffer.
 * Tolerates minor model formatting drift (e.g. single `>` instead of `>>>`, single quotes,
 * missing closing `<<<END>>>`, or 2 vs 3 angle brackets).
 */
export function parseStreamBlocks(buffer: string): ArtifactBlock[] {
  const blocks: ArtifactBlock[] = [];
  const now = Date.now();

  let cursor = 0;
  let fallbackIndex = 0;

  while (cursor < buffer.length) {
    const remaining = buffer.slice(cursor);
    const openMatch = OPEN_HEADER_RE.exec(remaining);

    if (!openMatch) {
      // If the model ignored the protocol and returned raw text before any block, treat it as notes
      if (blocks.length === 0) {
        const plain = buffer.trim();
        if (plain && !/^<{2,3}\s*BLOCK/i.test(plain)) {
          blocks.push({
            id: 'live-notes',
            type: 'notes',
            title: 'Live Notes',
            mode: 'replace',
            content: plain,
            streaming: true,
            updatedAt: now,
          });
        }
      }
      break;
    }

    const attrString = openMatch[1];
    const attrs = parseAttrs(attrString);
    const rawType = (attrs.type || 'notes').toLowerCase() as BlockType;
    const type: BlockType = VALID_TYPES.has(rawType) ? rawType : 'notes';
    const mode: BlockMode = attrs.mode?.toLowerCase() === 'append' ? 'append' : 'replace';
    const id = attrs.id || `${type}-${++fallbackIndex}`;
    const defaultTitle =
      type === 'notes'
        ? 'Meeting Notes'
        : type === 'chart'
          ? 'Live Chart'
          : type === 'diagram'
            ? 'Live Diagram'
            : 'UI Design';
    const title = attrs.title || defaultTitle;

    const contentStart = cursor + openMatch.index + openMatch[0].length;
    const afterHeader = buffer.slice(contentStart);

    // Stop at either an END token or the start of the next BLOCK token (if model forgot END)
    const endMatch = END_TOKEN_RE.exec(afterHeader);
    const nextOpenMatch = OPEN_HEADER_RE.exec(afterHeader);

    let endOffset = -1;
    let advanceBy = 0;

    if (endMatch && (!nextOpenMatch || endMatch.index < nextOpenMatch.index)) {
      endOffset = endMatch.index;
      advanceBy = endMatch[0].length;
    } else if (nextOpenMatch) {
      endOffset = nextOpenMatch.index;
      advanceBy = 0;
    }

    if (endOffset === -1) {
      const partial = afterHeader.replace(/^\r?\n/, '');
      blocks.push({
        id,
        type,
        title,
        mode,
        content: stripCodeFences(partial, type),
        streaming: true,
        updatedAt: now,
      });
      break;
    }

    const complete = afterHeader.slice(0, endOffset).replace(/^\r?\n/, '').replace(/\s+$/, '');
    blocks.push({
      id,
      type,
      title,
      mode,
      content: stripCodeFences(complete, type),
      streaming: false,
      updatedAt: now,
    });

    cursor = contentStart + endOffset + advanceBy;
  }

  return blocks;
}

/**
 * Merges newly parsed streaming blocks into existing workspace blocks.
 * Preserves existing content for mode="append" using a snapshot map captured at stream start.
 */
export function mergeBlocks(
  baseBlocks: Record<string, ArtifactBlock>,
  incoming: ArtifactBlock[],
  streamFinished: boolean,
): Record<string, ArtifactBlock> {
  const next: Record<string, ArtifactBlock> = { ...baseBlocks };

  for (const block of incoming) {
    const existingBase = baseBlocks[block.id];
    const isFinal = streamFinished ? false : block.streaming;

    if (block.mode === 'append' && existingBase && existingBase.type === 'notes') {
      const separator =
        existingBase.content.trim().length > 0 && block.content.trim().length > 0 ? '\n\n' : '';
      next[block.id] = {
        ...block,
        title: block.title || existingBase.title,
        content: `${existingBase.content}${separator}${block.content}`,
        streaming: isFinal,
      };
    } else {
      next[block.id] = {
        ...block,
        streaming: isFinal,
      };
    }
  }

  return next;
}
