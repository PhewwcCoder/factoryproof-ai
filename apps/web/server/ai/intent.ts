import type { Buyer } from '../../lib/types';
import { asciiDigits } from '../parsers/fields';
import type { AskReply, EVIDENCE_TYPES } from './guide';

type EvidenceType = (typeof EVIDENCE_TYPES)[number];
export type Intent = {
  tool: Exclude<AskReply['tool'], 'passages' | 'none'>;
  type: EvidenceType | null;
  days: number | null;
  nextMonth?: boolean;
};
const clean = (s: string) => asciiDigits(s.normalize('NFC').toLowerCase());
// English terms must start a word ("ppe" is not in "dropped"); Bangla terms take suffixes freely.
const has = (q: string, terms: string[]) =>
  terms.some((t) =>
    /^[a-z]/.test(t) ? new RegExp('(?<![a-z])' + t).test(q) : q.includes(t.normalize('NFC')),
  );

const types: [EvidenceType, string[]][] = [
  ['fire_certificate', ['fire licen[cs]e', 'fire certificate', 'fire safety certificate', 'ফায়ার লাইসেন্স', 'অগ্নি লাইসেন্স', 'ফায়ার সার্টিফিকেট']],
  ['fire_drill', ['fire drill', 'evacuation drill', 'অগ্নি মহড়া', 'ফায়ার ড্রিল', 'মহড়া']],
  ['safety_training', ['safety training', 'training', 'প্রশিক্ষণ', 'ট্রেনিং']],
  ['electrical_inspection', ['electric', 'বৈদ্যুতিক', 'ইলেকট্রিক', 'বিদ্যুৎ']],
  ['worker_committee', ['safety committee', 'committee', 'কমিটি']],
  ['wage_register', ['wage', 'salary', 'payroll', 'মজুরি', 'বেতন']],
  ['boiler_inspection', ['boiler', 'বয়লার']],
  ['overtime_register', ['overtime', 'ওভারটাইম', 'অতিরিক্ত সময়']],
  ['ppe_distribution', ['ppe', 'protective equipment', 'পিপিই', 'সুরক্ষা সরঞ্জাম']],
  ['first_aid', ['first[- ]?aid', 'প্রাথমিক চিকিৎসা', 'ফার্স্ট এইড']],
  ['attendance_register', ['attendance register', 'daily attendance', 'হাজিরা']],
];
export const isBangla = (s: string) => /[\u0980-\u09FF]/.test(s);
/** Every record type a text mentions, by keyword. */
export function typesIn(text: string) {
  const q = clean(text);
  return types.filter(([, terms]) => has(q, terms)).map(([t]) => t);
}
export function typeIn(question: string) {
  // More than one record type in a question is left to the model.
  const found = typesIn(question);
  const only = found.includes('fire_certificate') ? found.filter((t) => t !== 'fire_drill') : found;
  return { type: only.length === 1 ? only[0] : null, several: only.length > 1 };
}

/** The buyers a question names. "unknown" means it names one this workspace does not have. */
export function buyersIn(question: string, buyers: Buyer[]) {
  const q = clean(question);
  const named = buyers.filter((b) => q.includes(clean(b.name)));
  if (named.length) return { named, unknown: false };
  const letters: Record<string, string> = { এ: 'a', বি: 'b', সি: 'c', ডি: 'd', ই: 'e' };
  const m =
    q.match(/(?<![a-z])buyer\s+([a-z])(?![a-z])/) ??
    q.match(new RegExp('(?:ক্রেতা|বায়ার)\\s*([a-z]|বি|সি|ডি|এ|ই)(?![\\p{L}])'.normalize('NFC'), 'u'));
  if (!m) return { named: [], unknown: false };
  const letter = letters[m[1]] ?? m[1];
  const match = buyers.filter((b) => new RegExp('buyer\\s+' + letter + '$').test(clean(b.name)));
  return { named: match, unknown: !match.length };
}

function period(q: string): Pick<Intent, 'days' | 'nextMonth'> {
  const m = q.match(/(\d{1,4})\s*(day|week|month|year|দিন|সপ্তাহ|মাস|বছর)/);
  if (m) {
    const unit = { day: 1, দিন: 1, week: 7, সপ্তাহ: 7, month: 30, মাস: 30, year: 365, বছর: 365 }[m[2]] ?? 1;
    return { days: Math.min(3650, Math.max(1, Number(m[1]) * unit)) };
  }
  if (has(q, ['next month', 'আগামী মাস', 'সামনের মাস'])) return { days: null, nextMonth: true };
  if (has(q, ['next week', 'আগামী সপ্তাহ'])) return { days: 7 };
  return { days: null };
}

/** Recognise the common questions without any model call. Anything uncertain returns null. */
export function detect(question: string): Intent | null {
  const q = clean(question),
    { type, several } = typeIn(question);
  // "Expired medicine" asks about text inside a record, not about the record's own validity.
  if (several || has(q, ['medicine', 'drug', 'extinguisher', 'ওষুধ', 'ঔষধ'])) return null;
  if (type && has(q, ['renew', 'replace the', 'get a new', 'get a current', 'নবায়ন', 'রিনিউ']))
    return { tool: 'renew', type, days: null };
  if (has(q, ['expir', 'valid until', 'মেয়াদ'])) return { tool: 'expiring', type, ...period(q) };
  if (
    has(q, [
      'missing', 'blocking', 'preventing', 'outstanding', 'still need', 'what to collect',
      'need to collect', 'gaps?(?![a-z])', 'অনুপস্থিত', 'আটকে', 'সংগ্রহ কর', 'বাকি আছে', 'ঘাটতি', 'বাধা',
    ])
  )
    return { tool: 'open_items', type, days: null };
  if (type && has(q, ['satisf', 'accept', 'enough for', 'requirement', 'শর্ত', 'গ্রহণ']))
    return { tool: 'check', type, days: null };
  if (/(what|which|list|how many)( all)?( of)?( our| the)? (documents|records|files)( do we have|$|\?| are (stored|saved|uploaded))/.test(q))
    return { tool: 'inventory', type: null, days: null };
  return null;
}
