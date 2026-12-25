import type { Citation, Evidence } from '../../lib/types';
import type { Env } from '../store';
import { validDate } from '../domain';
import { asciiDigits } from '../parsers/fields';
import { extractGuide, type ExtractReply } from './guide';
import { guided } from './model';
import { redact } from './redact';

const MAX_CHARS = 6000;
const months = [
  ['jan', 'জানুয়ারি'], ['feb', 'ফেব্রুয়ারি'], ['mar', 'মার্চ'], ['apr', 'এপ্রিল'], ['may', 'মে'], ['jun', 'জুন'],
  ['jul', 'জুলাই'], ['aug', 'আগস্ট'], ['sep', 'সেপ্টেম্বর'], ['oct', 'অক্টোবর'], ['nov', 'নভেম্বর'], ['dec', 'ডিসেম্বর'],
].map((names) => names.map((n) => n.normalize('NFC')));
/** Every calendar date a line literally states, as ISO. */
export function datesIn(line: string) {
  const text = asciiDigits(line.normalize('NFC')).toLowerCase(),
    out: string[] = [];
  const add = (y: string, m: number, d: string) => {
    const iso = `${y}-${String(m).padStart(2, '0')}-${d.padStart(2, '0')}`;
    if (validDate(iso)) out.push(iso);
  };
  for (const m of text.matchAll(/(?<!\d)(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/g)) add(m[1], Number(m[2]), m[3]);
  for (const m of text.matchAll(/(?<!\d)(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?!\d)/g)) add(m[3], Number(m[2]), m[1]);
  months.forEach(([en, bn], i) => {
    const name = `(?:${en}[a-z]*|${bn})`;
    for (const m of text.matchAll(new RegExp(`(?<!\\d)(\\d{1,2})(?:st|nd|rd|th)?[\\s-]+${name}[\\s,-]+(\\d{4})(?!\\d)`, 'g')))
      add(m[2], i + 1, m[1]);
    for (const m of text.matchAll(new RegExp(`${name}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})(?!\\d)`, 'g')))
      add(m[2], i + 1, m[1]);
  });
  return out;
}
type Line = { page: number; text: string };
/** Keep only suggestions their own cited line proves. */
export function accept(reply: ExtractReply, lines: Line[]) {
  const facts: Evidence['facts'] = {},
    citations: Record<string, Citation> = {},
    conflicts = new Set<string>();
  const save = (field: string, value: string | number, line: Line) => {
    if (field in facts && facts[field] !== value) conflicts.add(field);
    else {
      facts[field] = value;
      citations[field] = { field, quote: line.text, page: line.page };
    }
  };
  const typeLine = reply.type_line ? lines[reply.type_line - 1] : undefined;
  if (reply.type && typeLine) save('evidence_type', reply.type, typeLine);
  for (const { field, value, line: n } of reply.fields) {
    const line = lines[n - 1];
    if (!line) continue;
    if (field === 'value') {
      const count = Number(asciiDigits(value));
      const stated = (asciiDigits(line.text).match(/\d+(?:,\d{3})*/g) ?? []).map((v) => Number(v.replaceAll(',', '')));
      if (Number.isInteger(count) && stated.includes(count)) save(field, count, line);
    } else if (field === 'scope' || field === 'factory_id') {
      if (line.text.includes(value.trim())) save(field, value.trim(), line);
    } else if (datesIn(line.text).includes(value)) save(field, value, line);
  }
  return { facts, citations, conflicts: [...conflicts] };
}

type Extracted = Pick<
  Evidence,
  'facts' | 'citations' | 'conflicts' | 'processing_status' | 'message' | 'extraction_method' | 'pages'
>;
/**
 * Suggest fields for a record the labelled-form parser could not type. The record stays in
 * "needs review", so the rules engine cannot report it as supported on a model's word.
 */
export async function suggest(env: Env, tenant: string, extracted: Extracted): Promise<Extracted> {
  if (extracted.facts.evidence_type) return extracted;
  const lines: Line[] = [];
  let size = 0;
  for (const page of extracted.pages)
    for (const text of page.text.split('\n'))
      if (text.trim() && (size += text.length) <= MAX_CHARS) lines.push({ page: page.page, text });
  if (!lines.length) return extracted;
  const result = await guided(env, tenant, extractGuide, lines.map((l, i) => `${i + 1}| ${redact(l.text.trim())}`).join('\n'));
  if (!result) return extracted;
  const found = accept(result.value, lines);
  if (!found.facts.evidence_type) return extracted;
  return {
    ...extracted,
    // Values read by the deterministic parser always win.
    facts: { ...found.facts, ...extracted.facts },
    citations: { ...found.citations, ...extracted.citations },
    conflicts: [...new Set([...extracted.conflicts, ...found.conflicts])],
    processing_status: 'needs_review',
    extraction_method: 'Native text + AI-suggested fields, each matched to its source line',
    message: 'AI suggested these fields from the text. Check each one against the original before relying on it.',
  };
}
