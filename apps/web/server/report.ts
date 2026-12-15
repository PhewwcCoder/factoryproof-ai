import { collectionReport } from '../lib/collection';
import type { Finding, Run } from '../lib/types';
import { summary, savedBuyers, conditions } from '../lib/run';
export function reportFor(run: Run, findings: Finding[], final: boolean, demo: boolean, url: string) {
  const { counts, checked } = summary(findings);
  const buyers = savedBuyers(run);
  return [
    '# FactoryProof AI — ' + (final ? 'Reviewed' : 'Draft') + ' preparation report',
    demo
      ? 'Synthetic Demonstration — Not an Official Compliance Assessment'
      : 'Private evidence preparation — no compliance certification',
    'Saved run ' + run.id + ' · Assessment date ' + run.reference_date,
    'Native text extraction and deterministic verification. Recorded sign-offs do not authenticate signatures.',
    checked +
      ' checked · ' +
      counts.SUPPORTED +
      ' supported · ' +
      counts.INSUFFICIENT +
      ' insufficient · ' +
      counts.MISSING +
      ' missing · ' +
      counts.NEEDS_REVIEW +
      ' need review',
    ...collectionReport(run, findings),
    ...findings.flatMap((f) => {
      const r = f.requirement,
        doc = run.records?.find((d) => d.id === f.document_id);
      return [
        '## ' + r.id + ' · ' + r.title,
        'Buyer ' + buyers.find((b) => b.key === r.buyer_id)?.name + ' · Finding ' + f.id,
        'Result: ' + f.status,
        'Rule v' + r.version + ': ' + r.text,
        'Checklist: ' + r.source_reference,
        conditions(r),
        'Source: ' +
          (f.document_id
            ? f.document_name +
              (doc
                ? ' v' +
                  doc.version +
                  ' · ' +
                  (doc.extraction_method ?? 'Method unavailable') +
                  ' · revision ' +
                  (doc.revision ?? 'unknown')
                : ' · version unavailable') +
              ' ' +
              new URL('/api/documents/' + f.document_id + '/file', url)
            : 'No matching record'),
        ...f.checks.map(
          (ch, i) =>
            '- ' +
            (i + 1) +
            ' ' +
            ch.status +
            ' · ' +
            ch.reason +
            (ch.citation
              ? ' [Page ' + ch.citation.page + ']\n\n    ' + ch.citation.quote.replaceAll('\n', '\n    ')
              : ''),
        ),
        'Review: ' +
          (f.review
            ? f.review.decision + ' — ' + f.review.note + ' · ' + f.review.reviewer + ' · ' + f.review.at
            : 'Pending'),
      ];
    }),
  ].join('\n\n');
}
