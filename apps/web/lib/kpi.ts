import { collect } from './collection';
import { decisive, savedBuyers, summary } from './run';
import type { Buyer, Evidence, Finding, Run, Status } from './types';

/**
 * Evidence Readiness Score: the share of buyer checks the current evidence supports, with partial
 * credit for open questions. It is derived only from deterministic finding statuses, never from a
 * model, and it is not a compliance rating or certification.
 */
export const SCORE_WEIGHTS: Record<Status, number> = {
  SUPPORTED: 1,
  NEEDS_REVIEW: 0.5, // unresolved, could go either way once a reviewer checks the source
  INSUFFICIENT: 0.25, // a record exists but fails a condition, usually fixable
  MISSING: 0, // nothing to show the buyer
};
export const BANDS = [
  { min: 85, label: 'Audit-ready', tone: 'good' },
  { min: 70, label: 'Nearly ready', tone: 'fair' },
  { min: 50, label: 'Gaps to close', tone: 'warn' },
  { min: 0, label: 'At risk', tone: 'risk' },
] as const;
export const STATUS_ORDER: Status[] = ['SUPPORTED', 'NEEDS_REVIEW', 'INSUFFICIENT', 'MISSING'];

export function readiness(findings: Finding[]) {
  if (!findings.length) return 0;
  return Math.round((100 * findings.reduce((n, f) => n + SCORE_WEIGHTS[f.status], 0)) / findings.length);
}
export const band = (score: number) => BANDS.find((b) => score >= b.min)!;

const DAY = 86400000;
export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / DAY);
}

export type Expiry = { document: Evidence; issued: string | null; expires: string; daysLeft: number };
/** Every record with a parseable expiry date, soonest first, relative to the run's assessment date. */
export function expiries(documents: Evidence[], reference: string): Expiry[] {
  return documents
    .filter((d) => typeof d.facts.expiry_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.facts.expiry_date))
    .map((d) => ({
      document: d,
      issued: typeof d.facts.event_date === 'string' ? d.facts.event_date : null,
      expires: d.facts.expiry_date as string,
      daysLeft: daysBetween(reference, d.facts.expiry_date as string),
    }))
    .sort((a, b) => a.daysLeft - b.daysLeft || a.document.name.localeCompare(b.document.name));
}

export type MatrixRow = { type: string; title: string; cells: (Finding | null)[] };
/** Requirement type × buyer, one finding per cell (or null when that buyer has no such rule). */
export function matrix(findings: Finding[], buyers: Pick<Buyer, 'key'>[]): MatrixRow[] {
  const rows = new Map<string, MatrixRow>();
  for (const f of findings) {
    const type = f.requirement.evidence_type;
    if (!rows.has(type)) rows.set(type, { type, title: f.requirement.title, cells: buyers.map(() => null) });
    const column = buyers.findIndex((b) => b.key === f.requirement.buyer_id);
    if (column >= 0) rows.get(type)!.cells[column] ??= f;
  }
  const weight = (r: MatrixRow) => r.cells.reduce((n, f) => n + (f ? 1 - SCORE_WEIGHTS[f.status] : 0), 0);
  return [...rows.values()].sort((a, b) => weight(b) - weight(a) || a.title.localeCompare(b.title));
}

export function dashboard(run: Run, documents: Evidence[]) {
  const buyers = savedBuyers(run);
  const { counts, checked, reused } = summary(run.findings);
  const requests = collect(run);
  const affected = new Set(requests.flatMap((r) => r.origins.map((o) => o.finding.id))).size;
  const perBuyer = buyers.map((buyer) => {
    const own = run.findings.filter((f) => f.requirement.buyer_id === buyer.key);
    const tally = Object.fromEntries(
      STATUS_ORDER.map((s) => [s, own.filter((f) => f.status === s).length]),
    ) as Record<Status, number>;
    const score = readiness(own);
    return { buyer, score, band: band(score), counts: tally, total: own.length };
  });
  const evaluated = run.findings.filter((f) => f.status !== 'MISSING');
  const grounded = evaluated.filter((f) => decisive(f)?.citation).length;
  const dated = expiries(documents, run.reference_date);
  const expiredFiles = dated.filter((e) => e.daysLeft < 0).map((e) => e.document);
  const score = readiness(run.findings);
  return {
    score,
    band: band(score),
    checked,
    counts,
    perBuyer,
    matrix: matrix(run.findings, buyers),
    buyers,
    requests: requests.length,
    affected,
    reused: reused.size,
    reusedFiles: documents.filter((doc) => reused.has(doc.id)),
    reviewed: run.findings.filter((f) => f.review).length,
    grounded: evaluated.length ? Math.round((100 * grounded) / evaluated.length) : 100,
    expired: expiredFiles.length,
    expiredFiles,
    expiringSoon: dated.filter((e) => e.daysLeft >= 0 && e.daysLeft <= 90).length,
    expiries: dated,
    formats: [
      ...new Set(documents.map((d) => d.name.match(/\.([a-z0-9]+)$/i)?.[1].toUpperCase() ?? 'FILE')),
    ].sort(),
    banglaRecords: documents.filter((d) => d.pages.some((p) => /[ঀ-৿]/.test(p.text))).length,
  };
}
export type Dashboard = ReturnType<typeof dashboard>;
