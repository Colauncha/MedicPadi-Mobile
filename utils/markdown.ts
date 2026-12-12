/**
 * Minimal markdown parser for AI chat replies.
 *
 * Supports headings, paragraphs, bullet/numbered lists (nested by indent),
 * fenced code blocks, block quotes, horizontal rules, GFM tables, and the
 * inline styles bold, italic, strikethrough, code spans and links.
 * UUIDs found in text become their own `uuid` nodes so the UI can shorten them.
 */

export const UUID_REGEX =
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;

/** Length a UUID takes up on screen when shortened: 8 chars + "…". */
export const UUID_SHORT_LENGTH = 9;

export type Inline =
  | { type: 'text'; text: string }
  | { type: 'uuid'; value: string }
  | { type: 'bold' | 'italic' | 'strike'; children: Inline[] }
  | { type: 'code'; text: string }
  | { type: 'link'; url: string; children: Inline[] };

export type TableAlign = 'left' | 'center' | 'right';

export interface ListItem {
  ordered: boolean;
  marker: string;
  depth: number;
  children: Inline[];
}

export type Block =
  | { type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; children: Inline[] }
  | { type: 'paragraph'; children: Inline[] }
  | { type: 'list'; items: ListItem[] }
  | { type: 'code'; text: string }
  | { type: 'quote'; children: Inline[] }
  | {
      type: 'table';
      align: TableAlign[];
      header: Inline[][];
      rows: Inline[][][];
      colWidths: number[];
    }
  | { type: 'hr' };

// ---------------------------------------------------------------------------
// Escapes: `\*` etc. are swapped for private-use characters so the inline
// patterns ignore them, then swapped back when text is emitted.
// ---------------------------------------------------------------------------

const ESCAPE_BASE = 0xe000;
const ESCAPABLE = /\\([\\`*_{}[\]()#+\-.!|~>])/g;
const ESCAPED = /[-]/g;

const encodeEscapes = (s: string) =>
  s.replace(ESCAPABLE, (_, c: string) =>
    String.fromCharCode(ESCAPE_BASE + c.charCodeAt(0))
  );

const decodeEscapes = (s: string) =>
  s.replace(ESCAPED, (c) => String.fromCharCode(c.charCodeAt(0) - ESCAPE_BASE));

// ---------------------------------------------------------------------------
// Inline parsing
// ---------------------------------------------------------------------------

export function splitUuids(text: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const match of text.matchAll(UUID_REGEX)) {
    const index = match.index ?? 0;
    if (index > last) out.push({ type: 'text', text: text.slice(last, index) });
    out.push({ type: 'uuid', value: match[0] });
    last = index + match[0].length;
  }
  if (last < text.length) out.push({ type: 'text', text: text.slice(last) });
  return out;
}

type InlineRule = {
  type: 'code' | 'link' | 'bold' | 'strike' | 'italic' | 'url';
  re: RegExp;
};

// Order matters: on a tie for the earliest match, the first rule wins.
const INLINE_RULES: InlineRule[] = [
  { type: 'code', re: /`([^`\n]+)`/ },
  { type: 'link', re: /\[([^\]\n]+)\]\(([^)\s]+)\)/ },
  { type: 'bold', re: /\*\*(?=\S)([\s\S]*?\S)\*\*|__(?=\S)([\s\S]*?\S)__/ },
  { type: 'strike', re: /~~(?=\S)([\s\S]*?\S)~~/ },
  {
    type: 'italic',
    re: /\*(?=[^\s*])([^*]*?[^\s*])\*|(?<![A-Za-z0-9_])_(?=[^\s_])([^_]*?[^\s_])_(?![A-Za-z0-9_])/,
  },
  { type: 'url', re: /https?:\/\/[^\s<>()]*[^\s<>().,;:!?'"]/ },
];

const pushText = (out: Inline[], text: string) => {
  if (text) out.push(...splitUuids(decodeEscapes(text)));
};

function parseEncodedInline(src: string): Inline[] {
  const out: Inline[] = [];
  let rest = src;

  while (rest) {
    let best: { rule: InlineRule; match: RegExpExecArray } | null = null;
    for (const rule of INLINE_RULES) {
      const match = rule.re.exec(rest);
      if (match && (!best || match.index < best.match.index)) {
        best = { rule, match };
      }
    }

    if (!best) {
      pushText(out, rest);
      break;
    }

    const { rule, match } = best;
    pushText(out, rest.slice(0, match.index));

    switch (rule.type) {
      case 'code':
        out.push({ type: 'code', text: decodeEscapes(match[1]) });
        break;
      case 'link':
        out.push({
          type: 'link',
          url: decodeEscapes(match[2]),
          children: parseEncodedInline(match[1]),
        });
        break;
      case 'url': {
        const url = decodeEscapes(match[0]);
        out.push({ type: 'link', url, children: splitUuids(url) });
        break;
      }
      default:
        out.push({
          type: rule.type,
          children: parseEncodedInline(match[1] ?? match[2] ?? ''),
        });
    }

    rest = rest.slice(match.index + match[0].length);
  }

  return out;
}

export function parseInline(src: string): Inline[] {
  return parseEncodedInline(encodeEscapes(src));
}

// ---------------------------------------------------------------------------
// Block parsing
// ---------------------------------------------------------------------------

const FENCE = /^\s*(`{3,}|~{3,})/;
const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const HR = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
const QUOTE = /^\s{0,3}>\s?(.*)$/;
const LIST = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const TABLE_SEPARATOR = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

/** Split a table row on unescaped pipes. Cells come back still escape-encoded. */
const splitRow = (line: string): string[] => {
  let s = encodeEscapes(line).trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|')) s = s.slice(0, -1);
  return s.split('|').map((cell) => cell.trim());
};

const cellAlign = (cell: string): TableAlign => {
  if (/^:-+:$/.test(cell)) return 'center';
  if (/^-+:$/.test(cell)) return 'right';
  return 'left';
};

const plainLength = (nodes: Inline[]): number =>
  nodes.reduce((sum, node) => {
    switch (node.type) {
      case 'text':
      case 'code':
        return sum + node.text.length;
      case 'uuid':
        return sum + UUID_SHORT_LENGTH;
      default:
        return sum + plainLength(node.children);
    }
  }, 0);

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const isTableStart = (lines: string[], i: number) => {
  if (!lines[i].includes('|') || i + 1 >= lines.length) return false;
  if (!TABLE_SEPARATOR.test(lines[i + 1]) || !lines[i + 1].includes('-')) {
    return false;
  }
  return splitRow(lines[i]).length === splitRow(lines[i + 1]).length;
};

export function parseMarkdown(src: string): Block[] {
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let i = 0;

  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push({ type: 'paragraph', children: parseInline(paragraph.join('\n')) });
      paragraph = [];
    }
  };

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block.
    const fence = FENCE.exec(line);
    if (fence) {
      flushParagraph();
      const marker = fence[1][0].repeat(3);
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trimStart().startsWith(marker)) {
        code.push(lines[i]);
        i++;
      }
      i++; // Skip the closing fence (or run past the end if unclosed).
      blocks.push({ type: 'code', text: code.join('\n') });
      continue;
    }

    if (!line.trim()) {
      flushParagraph();
      i++;
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      flushParagraph();
      blocks.push({
        type: 'heading',
        level: heading[1].length as 1 | 2 | 3 | 4 | 5 | 6,
        children: parseInline(heading[2]),
      });
      i++;
      continue;
    }

    if (HR.test(line)) {
      flushParagraph();
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    if (isTableStart(lines, i)) {
      flushParagraph();
      const headerCells = splitRow(lines[i]);
      const align = splitRow(lines[i + 1]).map(cellAlign);
      const columns = headerCells.length;
      const toRow = (cells: string[]) =>
        Array.from({ length: columns }, (_, c) => parseEncodedInline(cells[c] ?? ''));

      const header = toRow(headerCells);
      const rows: Inline[][][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        rows.push(toRow(splitRow(lines[i])));
        i++;
      }

      const colWidths = align.map((_, c) => {
        const longest = Math.max(
          plainLength(header[c]),
          ...rows.map((row) => plainLength(row[c]))
        );
        return clamp(longest * 8 + 20, 72, 220);
      });

      blocks.push({ type: 'table', align, header, rows, colWidths });
      continue;
    }

    if (QUOTE.test(line)) {
      flushParagraph();
      const quoted: string[] = [];
      let match: RegExpExecArray | null;
      while (i < lines.length && (match = QUOTE.exec(lines[i]))) {
        quoted.push(match[1]);
        i++;
      }
      blocks.push({ type: 'quote', children: parseInline(quoted.join('\n')) });
      continue;
    }

    if (LIST.test(line)) {
      flushParagraph();
      const items: { ordered: boolean; marker: string; depth: number; text: string }[] = [];
      while (i < lines.length) {
        const match = LIST.exec(lines[i]);
        if (match) {
          const ordered = /\d/.test(match[2][0]);
          items.push({
            ordered,
            marker: ordered ? match[2].replace(')', '.') : '•',
            depth: Math.floor(match[1].replace(/\t/g, '    ').length / 2),
            text: match[3],
          });
          i++;
        } else if (items.length && lines[i].trim() && /^\s+/.test(lines[i])) {
          // Indented continuation of the previous item.
          items[items.length - 1].text += `\n${lines[i].trim()}`;
          i++;
        } else {
          break;
        }
      }
      blocks.push({
        type: 'list',
        items: items.map(({ text, ...item }) => ({
          ...item,
          children: parseInline(text),
        })),
      });
      continue;
    }

    paragraph.push(line);
    i++;
  }

  flushParagraph();
  return blocks;
}
