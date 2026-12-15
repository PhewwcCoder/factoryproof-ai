import { unzipSync, strFromU8 } from 'fflate';
import type { Page } from './formats';

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unescape = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, e: string) =>
    e[0] === '#'
      ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1)))
      : (entities[e] ?? all),
  );
const texts = (xml: string) =>
  [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => unescape(m[1])).join('');
const BUILTIN_DATE_FORMATS = new Set([14, 15, 16, 17, 22, 27, 30, 36, 50, 57]);

/** Read an Excel serial date (1900 system) as ISO. */
export function serialDate(serial: number) {
  return new Date(Math.round((serial - 25569) * 86400000)).toISOString().slice(0, 10);
}

/** One page per worksheet; every non-empty cell on its own line, row by row. */
export function xlsxPages(content: Uint8Array): Page[] {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(content, {
      filter: (f) => f.name.startsWith('xl/') && f.name.endsWith('.xml') && f.originalSize < 8 * 1024 * 1024,
    });
  } catch {
    throw new Error('The file is not a valid Excel workbook.');
  }
  const read = (name: string) => (files[name] ? strFromU8(files[name]) : '');
  const shared = [...read('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]));
  const styles = read('xl/styles.xml');
  const custom = new Map(
    [...styles.matchAll(/<numFmt\s+numFmtId="(\d+)"\s+formatCode="([^"]*)"/g)].map((m) => [
      Number(m[1]),
      m[2],
    ]),
  );
  const xfs = [
    ...(styles.match(/<cellXfs[\s\S]*?<\/cellXfs>/)?.[0] ?? '').matchAll(/<xf\s[^>]*?numFmtId="(\d+)"/g),
  ].map((m) => Number(m[1]));
  const isDate = (style: number) => {
    const id = xfs[style];
    if (id === undefined) return false;
    const code = custom.get(id);
    return BUILTIN_DATE_FORMATS.has(id) || (!!code && /[dy]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]/g, '')));
  };
  const sheets = Object.keys(files)
    .filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
    .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
  if (!sheets.length) throw new Error('The workbook has no worksheets.');
  if (sheets.length > 100) throw new Error('Use a workbook with no more than 100 sheets.');
  return sheets.map((name, index) => {
    const lines: string[] = [];
    for (const row of read(name).matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      for (const cell of row[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = cell[1],
          body = cell[2] ?? '';
        const type = attrs.match(/\st="(\w+)"/)?.[1],
          style = Number(attrs.match(/\ss="(\d+)"/)?.[1] ?? -1);
        const v = body.match(/<v>([\s\S]*?)<\/v>/)?.[1];
        const value =
          type === 's'
            ? shared[Number(v)]
            : type === 'inlineStr'
              ? texts(body)
              : v === undefined
                ? ''
                : type === 'str' || type === 'b' || type === 'e'
                  ? unescape(v)
                  : isDate(style) && Number.isFinite(Number(v))
                    ? serialDate(Number(v))
                    : v;
        if (value?.trim()) lines.push(value.trim());
      }
    }
    return { page: index + 1, text: lines.join('\n').slice(0, 40000) };
  });
}
