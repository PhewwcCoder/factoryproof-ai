import { evaluate } from '../comparison';
import { collect } from '../../lib/collection';
import { expiries } from '../../lib/kpi';
import { decisive } from '../../lib/run';
import type { Answer, AnswerItem, Source } from '../../lib/ask';
import type { Buyer, Citation, Evidence, Finding, Requirement } from '../../lib/types';
import type { Intent } from './intent';

export type Records = {
  documents: Evidence[];
  requirements: Requirement[];
  buyers: Buyer[];
  reference: string;
};
type Lang = Answer['lang'];
type Result = Pick<Answer, 'text' | 'items'>;
const DAY = 86400000;
export const addDays = (date: string, days: number) =>
  new Date(Date.parse(date + 'T00:00:00Z') + days * DAY).toISOString().slice(0, 10);
export function endOfNextMonth(date: string) {
  const [y, m] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10);
}
export const source = (doc: { id: string; name: string } | undefined, citation?: Citation | null): Source | undefined =>
  doc && citation ? { document_id: doc.id, document: doc.name, citation } : undefined;
const typeName = (type: string) => type.replaceAll('_', ' ');

/** Answers computed from saved facts and versioned rules. No model output reaches these results. */
export function fromRecords(intent: Intent, records: Records, buyers: Buyer[], lang: Lang): Result {
  const bn = lang === 'bn',
    { documents, reference } = records,
    chosen = buyers.length ? buyers : records.buyers;
  const findings = () =>
    evaluate(
      records.requirements.filter(
        (r) => chosen.some((b) => b.key === r.buyer_id) && (!intent.type || r.evidence_type === intent.type),
      ),
      documents,
      reference,
      chosen,
    ).findings;
  const who = buyers.map((b) => b.name).join(', ');
  const buyerName = (f: Finding) => records.buyers.find((b) => b.key === f.requirement.buyer_id)?.name;
  const item = (f: Finding, detail?: string): AnswerItem => {
    const check = decisive(f);
    return {
      title: f.requirement.title,
      detail: detail ?? check.reason,
      status: f.status,
      buyer: buyerName(f),
      source: source(documents.find((d) => d.id === f.document_id), check.citation),
    };
  };

  if (intent.tool === 'inventory')
    return {
      text: bn
        ? `এই কর্মক্ষেত্রে ${documents.length}টি নথি আছে।`
        : `This workspace holds ${documents.length} ${documents.length === 1 ? 'record' : 'records'}.`,
      items: documents.map((d) => ({
        title: d.name,
        detail: d.facts.evidence_type ? typeName(String(d.facts.evidence_type)) : d.processing_status.replaceAll('_', ' '),
        source: source(d, d.citations.evidence_type),
      })),
    };

  if (intent.tool === 'expiring') {
    // A date still awaiting human confirmation is listed as such, never as settled.
    const dated = expiries(documents, reference).filter(
      (e) => !intent.type || e.document.facts.evidence_type === intent.type,
    );
    const until = intent.nextMonth ? endOfNextMonth(reference) : addDays(reference, intent.days ?? 90);
    const shown = intent.type && !intent.days && !intent.nextMonth ? dated : dated.filter((e) => e.expires <= until);
    const expired = shown.filter((e) => e.daysLeft < 0).length,
      due = shown.length - expired;
    const items = shown.map((e) => ({
      title: e.document.name,
      detail:
        (e.daysLeft < 0
          ? bn
            ? `মেয়াদ শেষ হয়েছে ${e.expires}, ${-e.daysLeft} দিন আগে।`
            : `Expired on ${e.expires}, ${-e.daysLeft} days ago.`
          : bn
            ? `মেয়াদ ${e.expires} পর্যন্ত, আর ${e.daysLeft} দিন বাকি।`
            : `Valid until ${e.expires}, ${e.daysLeft} days left.`) +
        (e.document.processing_status === 'ready' ? '' : bn ? ' উৎস যাচাই বাকি।' : ' Not yet confirmed by a reviewer.'),
      source: source(e.document, e.document.citations.expiry_date),
    }));
    if (intent.type && !dated.length)
      return {
        text: bn
          ? 'এই ধরনের নথিতে কোনো মেয়াদের তারিখ পাওয়া যায়নি।'
          : `No expiry date is recorded for a ${typeName(intent.type)} record.`,
        items: [],
      };
    if (intent.type && !intent.days && !intent.nextMonth)
      return {
        text: bn ? `${shown.length}টি নথিতে মেয়াদের তারিখ আছে।` : `Found the recorded validity for ${typeName(intent.type)}.`,
        items,
      };
    return {
      text: bn
        ? `${until} পর্যন্ত ${due}টি নথির মেয়াদ শেষ হবে। ${expired}টির মেয়াদ ইতিমধ্যে শেষ।`
        : `${due} ${due === 1 ? 'record expires' : 'records expire'} between ${reference} and ${until}. ${expired} already expired.`,
      items,
    };
  }

  const all = findings();
  if (intent.tool === 'check')
    return {
      text: !all.length
        ? bn
          ? 'কোনো ক্রেতার নিয়মে এই নথি চাওয়া হয়নি।'
          : 'No saved buyer rule asks for this record.'
        : bn
          ? `${all.length}টি শর্তের মধ্যে ${all.filter((f) => f.status === 'SUPPORTED').length}টি বর্তমান নথিতে সমর্থিত।`
          : `Current records support ${all.filter((f) => f.status === 'SUPPORTED').length} of ${all.length} buyer ${all.length === 1 ? 'requirement' : 'requirements'} for this record.`,
      items: all.map((f) => item(f)),
    };

  const open = all.filter((f) => f.status !== 'SUPPORTED');
  if (intent.tool === 'renew') {
    // A fresh, correctly signed record can clear only validity, age or absence. Other failures stay open.
    const clears = (f: Finding) =>
      f.checks.every((c) => c.status === 'SUPPORTED' || ['evidence', 'expiry', 'date_window'].includes(c.rule));
    const solved = open.filter(clears).length;
    const total = evaluate(records.requirements, documents, reference, records.buyers).findings.filter(
      (f) => f.status !== 'SUPPORTED',
    ).length;
    return {
      text: !open.length
        ? bn
          ? 'এই নথির জন্য এখন কোনো শর্ত খোলা নেই, তাই নবায়নে কিছু বদলাবে না।'
          : 'No requirement for this record is open now, so renewing it would not resolve any.'
        : bn
          ? `বৈধ ও প্রয়োজনীয় স্বাক্ষরসহ নতুন নথি পেলে ${solved}টি শর্ত পূরণ হতে পারে। এখন মোট ${total}টি শর্ত খোলা আছে।`
          : `A current record with the required sign-offs could resolve ${solved} of the ${total} open requirements.`,
      items: open.map((f) =>
        item(
          f,
          clears(f)
            ? undefined
            : decisive(f).reason + (bn ? ' শুধু নবায়নে এটি মিটবে না।' : ' Renewal alone would not fix this.'),
        ),
      ),
    };
  }
  const requests = collect({ id: 'live', reference_date: reference, findings: open });
  const next = (f: Finding) => requests.find((r) => r.origins.some((o) => o.finding.id === f.id))?.next;
  return {
    text: !all.length
      ? bn
        ? 'মিলিয়ে দেখার মতো কোনো নিয়ম নেই।'
        : 'There are no matching buyer rules to check.'
      : !open.length
        ? bn
          ? 'বর্তমান নথিতে সব শর্ত সমর্থিত।'
          : 'Current records support every matching requirement.'
        : bn
          ? `${who ? who + ': ' : ''}${all.length}টি শর্তের মধ্যে ${open.length}টি এখনও খোলা।`
          : `${who || 'All buyers'}: ${open.length} of ${all.length} requirements are still open.`,
    items: open.map((f) => item(f, [decisive(f).reason, next(f)].filter(Boolean).join(' '))),
  };
}
