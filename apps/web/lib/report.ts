import { collect, type RequestItem } from './collection';
import { band, daysBetween, readiness, STATUS_ORDER } from './kpi';
import { decisive, savedBuyers, summary } from './run';
import type { EvidenceMetadata, Finding, Run, Status } from './types';
import { monthsBefore } from './dates';

/** Plain words for a finding. The saved status itself never changes. */
export const plainStatus: Record<Status, string> = {
  SUPPORTED: 'Ready',
  NEEDS_REVIEW: 'Needs a check',
  INSUFFICIENT: 'Does not meet the rule',
  MISSING: 'No record',
};
const plainAction: Record<RequestItem['action'], string> = {
  'Collect a record': 'collect a record',
  'Check a conflict': 'check what does not match',
  'Confirm a missing field': 'confirm what is missing',
  'Escalate an activity gap': 'close the gap',
};
export type ReportLine = {
  id: string;
  title: string;
  buyer: string;
  status: Status;
  reason: string;
  source: string | null;
  /** The last day this record still meets the buyer's date rule, when it can be worked out. */
  until: string | null;
};
export type ReportTask = { title: string; action: string; next: string; why: string[]; buyers: string[]; period: string };
export type Report = ReturnType<typeof reportData>;

const readable = (reason: string) => reason.replace(/\bperiod_(start|end)\b/g, 'period $1');
/** Uses a record only while it is the same revision the run checked. */
function goodUntil(run: Run, f: Finding, documents: EvidenceMetadata[]) {
  if (f.status !== 'SUPPORTED') return null;
  const doc = documents.find((d) => d.id === f.document_id),
    saved = run.records?.find((r) => r.id === f.document_id);
  if (!doc || !saved || doc.revision !== saved.revision) return null;
  const { event_date: event, expiry_date: expiry } = doc.facts,
    { months, days } = f.requirement,
    ends: string[] = [];
  if (typeof expiry === 'string') ends.push(expiry);
  if (typeof event === 'string') {
    if (months) ends.push(monthsBefore(event, -months));
    if (days) ends.push(new Date(Date.parse(event + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10));
  }
  return ends.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort()[0] ?? null;
}

/** Everything a preparation report says, taken only from one saved run. Nothing here is stored. */
export function reportData(
  run: Run,
  documents: EvidenceMetadata[],
  { buyer, factory, demo }: { buyer?: string; factory: string; demo: boolean },
) {
  const findings = buyer === undefined ? run.findings : run.findings.filter((f) => f.requirement.buyer_id === buyer),
    names = new Map(savedBuyers(run).map((b) => [b.key, b.name])),
    name = (key: string) => names.get(key) ?? key,
    { counts, checked } = summary(findings),
    score = readiness(findings),
    approved = findings.filter((f) => f.review?.decision === 'approved').length;
  const line = (f: Finding): ReportLine => {
    const main = decisive(f),
      page = main?.citation?.page ?? f.checks.find((c) => c.citation)?.citation?.page;
    return {
      id: f.requirement.id,
      title: f.requirement.title,
      buyer: name(f.requirement.buyer_id),
      status: f.status,
      reason: readable(main?.reason ?? ''),
      source: f.document_name && f.document_name + (page ? ', page ' + page : ''),
      until: goodUntil(run, f, documents),
    };
  };
  const lines = findings.map(line),
    have = lines.filter((l) => l.status === 'SUPPORTED');
  return {
    run: run.id,
    date: run.reference_date,
    factory,
    demo,
    buyers: [...new Set(findings.map((f) => name(f.requirement.buyer_id)))],
    reviewed: approved === checked,
    approved,
    checked,
    counts,
    score,
    band: band(score).label as string,
    lack: lines
      .filter((l) => l.status !== 'SUPPORTED')
      .sort((a, b) => STATUS_ORDER.indexOf(b.status) - STATUS_ORDER.indexOf(a.status)),
    have,
    todo: collect({ id: run.id, reference_date: run.reference_date, findings }).map(
      (item): ReportTask => ({
        title: item.title,
        action: plainAction[item.action],
        next: item.next.replace(' An absent record does not establish that the activity was missed.', ''),
        why: [...new Set(item.origins.map((o) => o.finding.checks[o.index].reason))],
        buyers: item.buyerIds.map(name),
        period: item.period,
      }),
    ),
    // Ready today, but the date rule runs out within 90 days.
    soon: have
      .filter((l) => l.until && daysBetween(run.reference_date, l.until) <= 90)
      .sort((a, b) => a.until!.localeCompare(b.until!)),
    details: findings.map((f) => {
      const doc = run.records?.find((d) => d.id === f.document_id);
      return {
        id: f.requirement.id,
        title: f.requirement.title,
        buyer: name(f.requirement.buyer_id),
        status: f.status,
        rule: f.requirement.text,
        version: f.requirement.version,
        source: f.document_name && f.document_name + (doc ? ', version ' + doc.version : ''),
        checks: f.checks.map((c) => ({
          status: c.status,
          reason: readable(c.reason),
          page: c.citation?.page ?? null,
          quote: c.citation?.quote ?? null,
        })),
        review: f.review,
      };
    }),
  };
}
