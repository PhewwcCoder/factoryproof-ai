import { list, type Env } from '../store';
import type { Contradiction, CrossCheck, Language } from '../../lib/assist';
import type { AiUse, Source } from '../../lib/ask';
import type { Citation, Evidence } from '../../lib/types';
import { asciiDigits } from '../parsers/fields';
import { grounded, numbered, passages } from './ask';
import { answerKey, recall, remember } from './cache';
import { datesIn } from './extract';
import { conflictGuide, type ConflictReply } from './guide';
import type { Chunk } from './knowledge';
import { guided } from './model';
import { source } from './records';

const TOTAL_CHARS = 24000;
const FILE_CHARS = 4000;
const FILE_MINIMUM = 1200;

/** The opening lines of each record, shared fairly up to one text limit. Nothing is dropped silently. */
export function digest(documents: Evidence[]) {
  const share = Math.max(FILE_MINIMUM, Math.min(FILE_CHARS, Math.floor(TOTAL_CHARS / (documents.length || 1))));
  const chunks: Chunk[] = [],
    partial: string[] = [],
    skipped: string[] = [];
  let total = 0,
    read = 0;
  for (const doc of documents) {
    if (total + FILE_MINIMUM > TOTAL_CHARS) {
      skipped.push(doc.name);
      continue;
    }
    let size = 0,
      cut = false;
    for (const page of doc.pages) {
      const lines: string[] = [];
      for (const line of page.text.split('\n')) {
        if (size + line.length > share || total + size + line.length > TOTAL_CHARS) {
          cut = true;
          break;
        }
        size += line.length + 1;
        lines.push(line);
      }
      if (lines.some((l) => l.trim()))
        chunks.push({ document_id: doc.id, document: doc.name, page: page.page, first: 0, lines });
      if (cut) break;
    }
    total += size;
    read++;
    if (cut) partial.push(doc.name);
  }
  return { chunks, partial, skipped, read };
}

const participants = /^(?:participants|people who took part|attendance count|trainees|অংশগ্রহণকারী)\s*[:|-]?\s*(.*)$/iu;
/** A headcount the record states beside its own label. */
function headcount(doc: Evidence): { count: number; citation: Citation } | null {
  for (const page of doc.pages) {
    const lines = page.text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const match = lines[i].trim().normalize('NFC').match(participants);
      if (!match) continue;
      const inline = asciiDigits(match[1]).match(/^\d+/),
        below = inline ? null : asciiDigits(lines[i + 1]?.trim() ?? '').match(/^\d+/),
        found = inline ?? below;
      if (found)
        return {
          count: Number(found[0]),
          citation: { page: page.page, field: 'passage', quote: inline ? lines[i] : lines[i] + '\n' + lines[i + 1] },
        };
    }
  }
  return null;
}
/** Contradictions that arithmetic alone can prove. These need no model. */
export function ruleConflicts(documents: Evidence[], lang: Language): Contradiction[] {
  const bn = lang === 'bn',
    out: Contradiction[] = [];
  const sameEvent = (a: Evidence, b: Evidence) =>
    a.id !== b.id && !!a.facts.scope && a.facts.scope === b.facts.scope &&
    !!a.facts.event_date && a.facts.event_date === b.facts.event_date;
  const add = (kind: string, reason: string, a?: Source, b?: Source) => {
    if (a && b) out.push({ found_by: 'rule', kind, reason, a, b });
  };
  for (const register of documents.filter((d) => d.facts.evidence_type === 'attendance_register'))
    for (const other of documents) {
      const present = register.facts.value,
        took = headcount(other);
      if (!sameEvent(register, other) || typeof present !== 'number' || !took || took.count <= present) continue;
      add(
        'count',
        bn
          ? `${other.facts.event_date} তারিখে ${took.count} জনের অংশগ্রহণ লেখা আছে, কিন্তু হাজিরা রেজিস্টারে উপস্থিত ${present} জন।`
          : `${took.count} people are recorded as taking part on ${other.facts.event_date}, but the attendance register shows ${present} workers present that day.`,
        source(other, took.citation),
        source(register, register.citations.value),
      );
    }
  documents.forEach((a, i) => {
    for (const b of documents.slice(i + 1)) {
      if (a.facts.evidence_type !== b.facts.evidence_type || !a.facts.evidence_type || !sameEvent(a, b)) continue;
      for (const [field, kind] of [['expiry_date', 'validity'], ['value', 'count']] as const) {
        const x = a.facts[field],
          y = b.facts[field];
        if (x === undefined || y === undefined || x === y) continue;
        add(
          kind,
          bn
            ? `একই তারিখের একই ধরনের দুই নথিতে ভিন্ন তথ্য: ${x} এবং ${y}।`
            : `Two records of the same type and date give different values: ${x} and ${y}.`,
          source(a, a.citations[field]),
          source(b, b.citations[field]),
        );
      }
    }
  });
  return out;
}

/** The dates and numbers a passage states, whatever the date format or digit script. */
function values(text: string) {
  const dates = [...new Set(datesIn(text))].sort(),
    parts = new Set(dates.flatMap((d) => d.split('-').map(Number)));
  const numbers = [...new Set((asciiDigits(text).match(/\d+/g) ?? []).map(Number))].filter((n) => !parts.has(n));
  return [...dates, ...numbers.sort((a, b) => a - b)].join();
}
const overlaps = (x: Source, y: Source) =>
  x.document_id === y.document_id &&
  (x.citation.quote.includes(y.citation.quote) || y.citation.quote.includes(x.citation.quote));
/** Keep a suggested pair only when both passages exist, in different records, and the reason adds no new facts. */
export function acceptConflicts(reply: ConflictReply, chunks: Chunk[], documents: Evidence[], known: Contradiction[]) {
  const { index } = numbered(chunks),
    kept: Contradiction[] = [];
  let rejected = 0;
  for (const { line_a, line_b, kind, reason } of reply.contradictions) {
    const a = passages([line_a], index, documents)?.[0]?.source,
      b = passages([line_b], index, documents)?.[0]?.source;
    const text = chunks
      .filter((c) => c.document_id === a?.document_id || c.document_id === b?.document_id)
      .map((c) => c.document + '\n' + c.lines.join('\n'))
      .join('\n');
    // A disagreement about a number or date needs two different ones. A status may differ in words alone.
    const [x, y] = [a, b].map((s) => values(s?.citation.quote ?? ''));
    const noDifference = !['status', 'other'].includes(kind) && (!x || !y || x === y);
    if (!a || !b || a.document_id === b.document_id || noDifference || !grounded(reason, text, '')) {
      rejected++;
      continue;
    }
    const repeat = [...known, ...kept].some(
      (k) => (overlaps(k.a, a) && overlaps(k.b, b)) || (overlaps(k.a, b) && overlaps(k.b, a)),
    );
    if (!repeat) kept.push({ found_by: 'ai', kind, reason: reason.trim(), a, b });
  }
  return { kept, rejected };
}

/** Compare the tenant's own records with each other. The result never changes a finding or a status. */
export async function crossCheck(env: Env, tenant: string, lang: Language, ids?: string[]): Promise<CrossCheck> {
  const documents = (await list<Evidence>(env, tenant, 'document')).filter(
    (d) => d.pages.length && (!ids || ids.includes(d.id)),
  );
  const known = ruleConflicts(documents, lang),
    { chunks, ...coverage } = digest(documents);
  const answer = (contradictions: Contradiction[], ai: Partial<AiUse> = {}): CrossCheck => ({
    contradictions,
    ...coverage,
    ai: { used: false, cached: false, neurons: 0, ...ai },
  });
  if (documents.length < 2) return answer([]);
  const key = await answerKey(env, ['conflicts', lang, documents.map((d) => [d.id, d.revision ?? d.version])]);
  const saved = await recall<CrossCheck>(env, tenant, key);
  if (saved) return saved;
  const result = await guided(
    env,
    tenant,
    conflictGuide,
    `LANGUAGE: ${lang === 'bn' ? 'Bangla' : 'English'}\n\nRECORDS\n${numbered(chunks).text}`,
  );
  if (!result) return answer(known, { note: 'busy' });
  const { kept, rejected } = acceptConflicts(result.value, chunks, documents, known);
  const { neurons, usd, model } = result;
  const final = answer([...known, ...kept], { used: true, neurons, usd, model, ...(rejected ? { note: 'unverified' } : {}) });
  await remember(env, tenant, key, final);
  return final;
}
