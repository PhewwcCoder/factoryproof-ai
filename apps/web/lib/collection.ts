import type { Finding, Run } from './types';
type Check = Finding['checks'][number];
type Action =
  | 'Collect a record'
  | 'Check a conflict'
  | 'Confirm a missing field'
  | 'Escalate an activity gap';
type Origin = { finding: Finding; index: number };
export type RequestItem = {
  key: string;
  action: Action;
  next: string;
  period: string;
  scope: string;
  title: string;
  origins: Origin[];
  buyerIds: string[];
};

function recommendation(f: Finding, c: Check): [Action, string] {
  const r = f.requirement;
  const roles = r.signatures.map((role) => role.replaceAll('_', ' ')).join(', ');
  const signoff = roles ? ' Check for the required sign-off from the ' + roles + '.' : '';
  if (c.rule === 'evidence')
    return [
      'Collect a record',
      'Find the original ' +
        r.evidence_type.replaceAll('_', ' ') +
        ' for this unit.' +
        signoff +
        ' An absent record does not establish that the activity was missed.',
    ];
  if (c.rule === 'signature') {
    const role = c.field?.startsWith('signature:') ? c.field.slice(10).replaceAll('_', ' ') : 'required';
    return [
      'Confirm a missing field',
      'Check the original signed record for the ' +
        role +
        ' sign-off. Refer any unresolved gap to the officer. Never recreate or backdate a signature.',
    ];
  }
  if (c.status === 'NEEDS_REVIEW') {
    if (['conflict', 'chronology', 'date', 'extraction'].includes(c.rule) || c.citation)
      return [
        'Check a conflict',
        'Compare the original passages with the buyer clause and refer the discrepancy for review.',
      ];
    return [
      'Confirm a missing field',
      'Check the original for ' +
        (c.field ?? c.rule).replaceAll('_', ' ') +
        '. Request clarification if the source is unclear.',
    ];
  }
  if (c.rule === 'expiry')
    return [
      'Collect a record',
      'Request a current certificate or record for ' +
        r.evidence_type.replaceAll('_', ' ') +
        ' covering the assessment date.' +
        signoff +
        ' Escalate if no valid record exists.',
    ];
  if (c.rule === 'date_window')
    return [
      'Escalate an activity gap',
      'Look for a later completed ' +
        r.evidence_type.replaceAll('_', ' ') +
        ' within the required window. If none exists, escalate the activity gap to the officer.',
    ];
  if (c.rule === 'frequency' || c.rule === 'value')
    return [
      'Escalate an activity gap',
      'Check the recorded total against the original. Escalate any confirmed shortfall to the officer.',
    ];
  if (c.rule === 'scope' || c.rule === 'type')
    return [
      'Check a conflict',
      'Verify the record and unit against the buyer clause before collecting a replacement.',
    ];
  return ['Collect a record', 'Request evidence covering the required period and unit.' + signoff];
}

// Only one authorized saved run enters a projection. A reporting interval can
// identify a missing register. A missing event or a blank field cannot identify a shared event.
function identity(f: Finding, c: Check, index: number) {
  const r = f.requirement;
  const separate = ['unresolved', f.id, index];
  if (!r.scope.trim() || /^(unknown|unspecified|n\/a)$/i.test(r.scope.trim())) return separate;
  if (
    c.rule === 'evidence' &&
    r.period_start &&
    r.period_end &&
    r.period_start <= r.period_end &&
    !r.months &&
    !r.days &&
    r.minimum_frequency === null &&
    r.minimum_value === null
  )
    return ['reporting-period', r.period_start, r.period_end];
  if (!f.document_id || f.status === 'NEEDS_REVIEW' || !c.citation) return separate;
  if (c.rule === 'expiry') return ['validity', f.document_id];
  if (c.rule === 'signature' && !c.field) return separate;
  const event = f.checks.find(
    (check) => check.status === 'SUPPORTED' && check.citation?.field === 'event_date',
  )?.citation;
  return event ? ['event', f.document_id, event.page, event.quote] : separate;
}

export function collect(run: Pick<Run, 'id' | 'reference_date' | 'findings'>): RequestItem[] {
  const requests = new Map<string, RequestItem>();
  for (const f of run.findings) {
    if (f.status === 'SUPPORTED') continue;
    const r = f.requirement;
    f.checks.forEach((c, index) => {
      if (c.status === 'SUPPORTED') return;
      const [action, next] = recommendation(f, c);
      const key = JSON.stringify([
        run.id,
        run.reference_date,
        r.scope,
        r.evidence_type,
        action,
        c.rule,
        c.field,
        c.status,
        identity(f, c, index),
        r.period_start,
        r.period_end,
        r.months,
        r.days,
        r.minimum_value,
        r.minimum_frequency,
        [...r.signatures].sort(),
        [...r.mandatory_fields].sort(),
      ]);
      const period =
        r.period_start || r.period_end
          ? (r.period_start ?? 'Start unknown') + ' through ' + (r.period_end ?? 'end unknown')
          : (r.months
              ? r.months + ' calendar months ending '
              : r.days
                ? r.days + ' days ending '
                : 'As of ') + run.reference_date;
      const item: RequestItem = requests.get(key) ?? {
        key,
        action,
        next,
        period,
        scope: r.scope,
        title: r.title,
        origins: [],
        buyerIds: [],
      };
      item.origins.push({ finding: f, index });
      if (!item.buyerIds.includes(r.buyer_id)) item.buyerIds.push(r.buyer_id);
      requests.set(key, item);
    });
  }
  return [...requests.values()].sort(
    (a, b) => b.buyerIds.length - a.buyerIds.length || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0),
  );
}

export function collectionReport(run: Run, findings: Finding[]) {
  const items = collect({ id: run.id, reference_date: run.reference_date, findings });
  return [
    '## What to collect',
    ...(items.length
      ? items.map(
          (item) =>
            '- ' +
            item.action +
            ' — ' +
            item.title +
            ' · ' +
            item.scope +
            ' · ' +
            item.period +
            '. ' +
            item.next +
            '\n' +
            item.origins
              .map(
                ({ finding: f, index }) =>
                  '  - ' +
                  f.requirement.id +
                  ' v' +
                  f.requirement.version +
                  ' · check ' +
                  (index + 1) +
                  ' — ' +
                  f.checks[index].reason,
              )
              .join('\n'),
        )
      : ['No outstanding requests for these findings.']),
  ];
}
