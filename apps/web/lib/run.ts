import type { Evidence, Finding, Requirement, Run, Status, Workspace } from './types';

export function stamp(doc: Evidence) {
  const { id, name, version, revision, processing_status, extraction_method } = doc;
  return { id, name, version, revision, processing_status, extraction_method };
}
export function conditions(r: Requirement) {
  return [
    r.evidence_type.replaceAll('_', ' '),
    r.scope,
    r.months && r.months + ' calendar months',
    r.days && r.days + ' days',
    r.period_start && 'from ' + r.period_start,
    r.period_end && 'through ' + r.period_end,
    r.minimum_value !== null && 'value ≥ ' + r.minimum_value,
    r.minimum_frequency !== null && 'frequency ≥ ' + r.minimum_frequency,
    ...r.signatures.map((s) => s.replaceAll('_', ' ') + ' sign-off'),
    ...r.mandatory_fields.map((s) => s.replaceAll('_', ' ') + ' required'),
  ]
    .filter(Boolean)
    .join(' · ');
}
export function decisive(f: Finding) {
  return (
    f.checks.find((c) => c.status === f.status && c.status !== 'SUPPORTED') ??
    ['value', 'frequency', 'expiry', 'date_window', 'period_start', 'signature', 'scope', 'type']
      .map((rule) => f.checks.find((c) => c.rule === rule))
      .find(Boolean) ??
    f.checks[0]
  );
}
export function summary(findings: Finding[]) {
  const counts: Record<Status, number> = { SUPPORTED: 0, INSUFFICIENT: 0, MISSING: 0, NEEDS_REVIEW: 0 };
  const users = new Map<string, Set<string>>(),
    groups = new Map<string, Finding[]>();
  // Seed inserts can share a timestamp. Use the first filename for order only.
  const ordered = [...findings].sort(
    (a, b) =>
      Number(!a.document_name) - Number(!b.document_name) ||
      (a.document_name ?? '').localeCompare(b.document_name ?? '', 'en') ||
      a.requirement.evidence_type.localeCompare(b.requirement.evidence_type, 'en') ||
      a.requirement.id.localeCompare(b.requirement.id, 'en'),
  );
  for (const f of ordered) {
    counts[f.status]++;
    const { evidence_type, buyer_id } = f.requirement;
    if (!groups.has(evidence_type)) groups.set(evidence_type, []);
    groups.get(evidence_type)!.push(f);
    if (f.status === 'SUPPORTED' && f.document_id) {
      if (!users.has(f.document_id)) users.set(f.document_id, new Set());
      users.get(f.document_id)!.add(buyer_id);
    }
  }
  const reused = new Set([...users].filter(([, buyers]) => buyers.size > 1).map(([id]) => id));
  return { counts, checked: findings.length, groups, reused };
}
export function savedBuyers(run: Run) {
  return (
    run.buyers ??
    Array.from(new Set(run.findings.map((f) => f.requirement.buyer_id)), (key) => ({
      key,
      id: key,
      initials: key.slice(0, 2),
      name: key,
      fictional: false,
    }))
  );
}
export function changed(data: Workspace, ids: string[], date: string) {
  const { run, requirements, documents } = data;
  if (!run) return [];
  if (!run.buyers || !run.records) return ['Legacy run lacks input history'];
  const changed: string[] = [];
  if (date !== run.reference_date) changed.push('Assessment date');
  const keys = run.buyers.map((b) => b.key);
  if (keys.length !== ids.length || keys.some((k) => !ids.includes(k))) changed.push('Selected buyers');
  const rules = requirements.filter((r) => keys.includes(r.buyer_id));
  if (
    rules.length !== run.findings.length ||
    run.findings.some(
      ({ requirement: r }) =>
        !rules.some((n) => n.id === r.id && n.version === r.version && n.buyer_id === r.buyer_id),
    )
  )
    changed.push('Rule versions');
  const types = new Set(run.findings.map((f) => f.requirement.evidence_type));
  const relevant = documents.filter((d) => types.has(String(d.facts.evidence_type)));
  if (
    documents.some((d) => d.processing_status === 'processing') ||
    relevant.length !== run.records.length ||
    run.records.some(
      (s) =>
        !relevant.some(
          (d) =>
            d.id === s.id &&
            d.version === s.version &&
            d.revision === s.revision &&
            d.processing_status === s.processing_status,
        ),
    )
  )
    changed.push('Evidence or extraction');
  return changed;
}
