import type { Page } from './formats';

const decode = (content: Uint8Array) =>
  new TextDecoder('utf-8', { fatal: true }).decode(content).replace(/^﻿/, '').slice(0, 100000);

/** Plain text keeps its lines exactly. */
export function textPages(content: Uint8Array): Page[] {
  return [{ page: 1, text: decode(content) }];
}

/** Split a CSV line, honouring quoted cells and doubled quotes. */
export function csvCells(line: string, separator = ','): string[] {
  const cells: string[] = [];
  let cell = '',
    quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === separator) {
      cells.push(cell);
      cell = '';
    } else cell += ch;
  }
  cells.push(cell);
  return cells.map((c) => c.trim());
}

/** Table rows become one cell per line so "Label" and "Value" cells sit on adjacent lines. */
export function csvPages(content: Uint8Array): Page[] {
  const text = decode(content);
  const first = text.split(/\r?\n/, 1)[0] ?? '';
  const separator = (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ';' : ',';
  const lines = text
    .split(/\r?\n/)
    .flatMap((row) => csvCells(row, separator))
    .filter(Boolean);
  return [{ page: 1, text: lines.join('\n') }];
}

/** Markdown: strip formatting, flatten tables to cells, keep "key: value" lines intact. */
export function markdownPages(content: Uint8Array): Page[] {
  const lines: string[] = [];
  for (const raw of decode(content).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /^\|?\s*:?-{3,}/.test(line) || /^(-{3,}|\*{3,})$/.test(line)) continue;
    if (line.startsWith('|')) {
      lines.push(
        ...line
          .replace(/^\||\|$/g, '')
          .split('|')
          .map(clean)
          .filter(Boolean),
      );
    } else lines.push(clean(line.replace(/^#{1,6}\s+/, '').replace(/^[-*+]\s+/, '')));
  }
  return [{ page: 1, text: lines.filter(Boolean).join('\n') }];
}
const clean = (s: string) =>
  s
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
