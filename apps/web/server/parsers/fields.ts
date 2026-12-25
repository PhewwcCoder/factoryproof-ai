import type { Citation, Evidence } from '../../lib/types';

// Deterministic field reader shared by every file format. Each saved fact keeps the verbatim
// source lines as its citation, so the verifier can prove the passage exists on that page.

const titles: Record<string, string> = {
  'Fire Drill Exercise Log': 'fire_drill',
  'Safety Training Record': 'safety_training',
  'Electrical Inspection': 'electrical_inspection',
  'Safety Committee Minutes': 'worker_committee',
  'Boiler Inspection Certificate': 'boiler_inspection',
  'Overtime Register': 'overtime_register',
  'PPE Distribution Record': 'ppe_distribution',
  'First Aid Box Inspection': 'first_aid',
  'Daily Attendance Register': 'attendance_register',
  'প্রাথমিক চিকিৎসা বাক্স পরিদর্শন': 'first_aid',
  'অগ্নি মহড়া রেজিস্টার': 'fire_drill',
};
const labels: Record<string, string> = {
  'Exercise date': 'event_date',
  'Training date': 'event_date',
  'Inspection date': 'event_date',
  'Meeting date': 'event_date',
  'Distribution date': 'event_date',
  'Attendance date': 'event_date',
  'Valid until': 'expiry_date',
  'Period start': 'period_start',
  'Period end': 'period_end',
  'Factory code': 'factory_id',
  'Facility / unit': 'scope',
  'Attendance count': 'value',
  'Workers issued PPE': 'value',
  'Workers present': 'value',
  'পরিদর্শনের তারিখ': 'event_date',
  'মহড়ার তারিখ': 'event_date',
  'মেয়াদ উত্তীর্ণের তারিখ': 'expiry_date',
  'কারখানা কোড': 'factory_id',
  'কারখানা / ইউনিট': 'scope',
};
const signatures: Record<string, string> = {
  'Safety officer sign-off': 'safety_officer',
  'Trainer sign-off': 'trainer',
  'Inspector sign-off': 'inspector',
  'Management signature': 'management_chair',
  'Worker representative signature': 'worker_representative',
  'নিরাপত্তা কর্মকর্তার স্বাক্ষর': 'safety_officer',
};
const keyed = [
  'evidence_type',
  'event_date',
  'expiry_date',
  'scope',
  'signatures',
  'frequency',
  'value',
  'period_start',
  'period_end',
  'factory_id',
];
const dateFields = new Set(['event_date', 'expiry_date', 'period_start', 'period_end']);
const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯';

/** Convert Bangla numerals to ASCII digits. The source passage itself is never rewritten. */
export function asciiDigits(value: string) {
  return value.replace(/[০-৯]/g, (d) => String(BANGLA_DIGITS.indexOf(d)));
}
/** Normalise whole-value dates (ISO, DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY, Bangla numerals) to ISO. */
export function normalizeDate(value: string) {
  const v = asciiDigits(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const m = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : v;
}
const present = (raw: string) => /^(Present\b|উপস্থিত)/.test(raw);

export function parsePages(
  pages: Evidence['pages'],
): Pick<
  Evidence,
  'facts' | 'citations' | 'conflicts' | 'processing_status' | 'message' | 'extraction_method' | 'pages'
> {
  const facts: Evidence['facts'] = {},
    citations: Record<string, Citation> = {},
    conflicts = new Set<string>();
  const save = (field: string, value: string | number | string[], quote: string, page: number) => {
    if (field in facts && JSON.stringify(facts[field]) !== JSON.stringify(value)) conflicts.add(field);
    else {
      facts[field] = value;
      citations[field] = { field, quote, page };
    }
  };
  // Labelled rows may carry units ("27 staff"); key: value lines must be a bare number.
  const read = (field: string, raw: string, exact = false): string | number =>
    field === 'value' || field === 'frequency'
      ? exact
        ? Number(asciiDigits(raw))
        : Number(asciiDigits(raw).match(/^\d+\b/)?.[0])
      : dateFields.has(field)
        ? normalizeDate(raw)
        : raw;
  for (const page of pages) {
    const lines = page.text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim(),
        raw = lines[i + 1]?.trim();
      if (Object.hasOwn(titles, line)) save('evidence_type', titles[line], line, page.page);
      if (Object.hasOwn(labels, line) && raw) {
        const field = labels[line],
          value = read(field, raw);
        if (typeof value !== 'number' || Number.isFinite(value))
          save(field, value, lines[i] + '\n' + lines[i + 1], page.page);
      }
      if (Object.hasOwn(signatures, line) && raw) {
        const sig = signatures[line],
          key = 'signature:' + sig;
        save(key, raw, lines[i] + '\n' + lines[i + 1], page.page);
        if (present(raw)) {
          const list = Array.isArray(facts.signatures) ? facts.signatures : [];
          facts.signatures = [...new Set([...list, sig])];
        }
      }
      const m = line.match(/^([A-Za-z_ ]+):\s*(.+)$/);
      if (m) {
        const key = m[1].trim().toLowerCase().replaceAll(' ', '_'),
          v = m[2].trim();
        if (
          keyed.includes(key) &&
          !['unknown', 'missing', 'none', 'not recorded'].includes(v.toLowerCase())
        ) {
          const value =
            key === 'signatures' ? v.split(',').map((s) => s.trim().toLowerCase()) : read(key, v, true);
          if (typeof value !== 'number' || Number.isFinite(value)) save(key, value, line, page.page);
        }
      }
    }
  }
  return {
    facts,
    citations,
    conflicts: [...conflicts],
    pages,
    processing_status: facts.evidence_type ? 'ready' : 'needs_review',
    extraction_method: 'Real native PDF text + deterministic field extraction (no fixtures, no hosted LLM)',
    message: facts.evidence_type
      ? undefined
      : 'No supported structured document type found. Scanned PDFs require OCR; inspect the original and request reviewed extraction.',
  };
}
