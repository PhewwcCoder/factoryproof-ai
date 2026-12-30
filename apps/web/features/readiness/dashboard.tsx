'use client';
import { ArrowRight, Check, ChevronDown, ChevronRight, CircleHelp, FileQuestion, TriangleAlert } from 'lucide-react';
import { BANDS, SCORE_WEIGHTS, STATUS_ORDER, dashboard, daysBetween } from '@/lib/kpi';
import { CollectionActionLabel, useNum, useT, type Key } from '@/lib/i18n';
import type { Citation, EvidenceMetadata, Finding, Run, Status } from '@/lib/types';
import { ResultsChart } from '@/components/status-chart';
import { WorkspaceLink } from '@/components/workspace-link';

const icons = {
  SUPPORTED: Check,
  INSUFFICIENT: TriangleAlert,
  MISSING: FileQuestion,
  NEEDS_REVIEW: CircleHelp,
};
function StatusMark({ status, label }: { status: Status; label?: boolean }) {
  const t = useT(),
    Icon = icons[status];
  return (
    <span className={`dash-status dash-${status.toLowerCase()}`}>
      <Icon size={13} aria-hidden="true" />
      {label !== false && t(`status.${status}` as Key)}
    </span>
  );
}

function FileFact({ count, label, files, open }: {
  count: number;
  label: string;
  files: EvidenceMetadata[];
  open: (file: EvidenceMetadata) => void;
}) {
  const n = useNum();
  const text = <span><strong>{n(count)}</strong> {label}</span>;
  if (!count || files.length !== count) return <span className="fact-row">{text}</span>;
  if (count === 1) return (
    <button className="fact-row" aria-haspopup="dialog" title={files[0].name} onClick={() => open(files[0])}>
      {text}<ChevronRight size={16} aria-hidden="true" />
    </button>
  );
  return (
    <details>
      <summary className="fact-row">{text}<ChevronDown size={16} aria-hidden="true" /></summary>
      {files.map((file) => (
        <button key={file.id} className="fact-row fact-file" aria-haspopup="dialog" onClick={() => open(file)}>
          <span>{file.name}</span><ChevronRight size={16} aria-hidden="true" />
        </button>
      ))}
    </details>
  );
}

export function Dashboard({
  run,
  current,
  documents,
  inspect,
  open,
}: {
  run: Run;
  current: boolean;
  documents: EvidenceMetadata[];
  inspect: (f: Finding) => void;
  open: (d: EvidenceMetadata, passage?: Citation) => void;
}) {
  const t = useT(),
    n = useNum();
  const d = dashboard(run, documents);
  const openCertificate = (file: EvidenceMetadata) => open(file, file.citations.expiry_date);
  const requestText = <span><strong>{n(d.requests)}</strong> {t(d.requests === 1 ? 'dash.request' : 'dash.requests')}</span>;
  const progress = t('dash.progress').replace('{done}', n(d.reviewed)).replace('{total}', n(d.checked));
  // One shared time scale for the validity chart: earliest issue date to the later of last expiry or +90 days.
  const starts = d.expiries.map((e) => e.issued ?? e.expires);
  const lo = [...starts, run.reference_date].sort()[0];
  const hiCandidates = [...d.expiries.map((e) => e.expires), plusDays(run.reference_date, 90)].sort();
  const hi = hiCandidates[hiCandidates.length - 1];
  const span = Math.max(1, daysBetween(lo, hi));
  const x = (date: string) => (100 * daysBetween(lo, date)) / span;
  return (
    <section className="dashboard" aria-label={t('dash.title')}>
      <div className="dash-top">
        <article className="score-card">
          <h2>{t('dash.score')}</h2>
          <p className="score-value">
            <strong>{n(d.score)}</strong>
            <span>/ {n(100)}</span>
          </p>
          <p className="score-date">
            {t('dash.asOf')} <time dateTime={run.reference_date}>{run.reference_date}</time>
          </p>
          {current && d.requests > 0 && (
            <WorkspaceLink href="/workspace/compare#collect" className="score-requests">
              <CollectionActionLabel count={d.requests} />
              <ArrowRight size={16} aria-hidden="true" />
            </WorkspaceLink>
          )}
        </article>
        <ResultsChart counts={d.counts} />
        <ul className="readiness-facts">
          <li>
            {current && d.requests > 0 ? (
              <WorkspaceLink href="/workspace/compare#collect" className="fact-row">
                {requestText}<ChevronRight size={16} aria-hidden="true" />
              </WorkspaceLink>
            ) : <span className="fact-row">{requestText}</span>}
          </li>
          <li>
            <FileFact count={d.reused} files={current ? d.reusedFiles : []} open={open}
              label={t(d.reused === 1 ? 'dash.reusedOne' : 'dash.reused')} />
          </li>
          <li>
            <FileFact count={d.expired} files={d.expiredFiles} open={openCertificate}
              label={t(d.expired === 1 ? 'dash.expiryOne' : 'dash.expiry')} />
          </li>
          <li>
            <WorkspaceLink href="/workspace/reviews" className="fact-row">
              <span><strong>{progress}</strong> {t('dash.reviewed')}</span>
              <ChevronRight size={16} aria-hidden="true" />
            </WorkspaceLink>
          </li>
        </ul>
      </div>

      <div className="dash-grid">
        <section className="table-panel dash-panel">
          <h3>{t('dash.byBuyer')}</h3>
          <ul className="dash-legend" aria-label="Legend">
            {STATUS_ORDER.map((s) => (
              <li key={s}>
                <i className={`swatch fill-${s.toLowerCase()}`} aria-hidden="true" />
                <StatusMark status={s} />
              </li>
            ))}
          </ul>
          {d.perBuyer.map((b) => (
            <div className="buyer-bar" key={b.buyer.key}>
              <div className="buyer-bar-head">
                <strong>{b.buyer.name}</strong>
                <b>{n(b.score)}</b>
              </div>
              <div
                className="stack"
                role="img"
                aria-label={`${b.buyer.name}: ${STATUS_ORDER.map((s) => `${b.counts[s]} ${t(`status.${s}` as Key)}`).join(', ')}`}
              >
                {STATUS_ORDER.filter((s) => b.counts[s]).map((s) => (
                  <span
                    key={s}
                    className={`segment fill-${s.toLowerCase()}`}
                    style={{ flexGrow: b.counts[s] }}
                    title={`${b.buyer.name} · ${t(`status.${s}` as Key)}: ${b.counts[s]} / ${b.total}`}
                  >
                    {n(b.counts[s])}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </section>

        <section className="table-panel dash-panel">
          <h3>{t('dash.timeline')}</h3>
          {d.expiries.length === 0 && <p className="notice">{t('dash.noExpiry')}</p>}
          <div className="validity" style={{ '--assessment': `${x(run.reference_date)}%` } as React.CSSProperties}>
            {d.expiries.length > 0 && (
              <div className="validity-marker">
                <span>{t('dash.asOf')} <time dateTime={run.reference_date}>{run.reference_date}</time></span>
              </div>
            )}
            {d.expiries.map((e) => (
              <button
                key={e.document.id}
                className="validity-row"
                onClick={() => openCertificate(e.document)}
                title={`${e.document.name}: ${e.issued ?? '?'} → ${e.expires}`}
              >
                <span className="validity-name">
                  {e.document.name.replace(/\.[a-z0-9]+$/i, '').replaceAll('_', ' ')}
                </span>
                <span className="validity-track">
                  <span
                    className={`validity-bar ${e.daysLeft < 0 ? 'fill-insufficient' : e.daysLeft <= 90 ? 'fill-needs_review' : 'fill-supported'}`}
                    style={{
                      left: `${x(e.issued ?? e.expires)}%`,
                      width: `${Math.max(1.5, x(e.expires) - x(e.issued ?? e.expires))}%`,
                    }}
                  />
                  <i className="today-tick" aria-hidden="true" />
                </span>
                <span className="validity-days">
                  {e.daysLeft < 0
                    ? `${t('dash.expired')} ${n(-e.daysLeft)} ${t('dash.daysAgo')}`
                    : `${n(e.daysLeft)} ${t('dash.daysLeft')}`}
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>

      <details className="table-panel matrix-panel">
        <summary>
          <h3>{t('dash.matrix')}</h3>
          <ChevronDown size={18} aria-hidden="true" />
        </summary>
        <div className="matrix-scroll" role="region" aria-label={t('dash.matrix')} tabIndex={0}>
          <table className="matrix">
            <thead>
              <tr>
                <th scope="col">{t('dash.requirement')}</th>
                {d.buyers.map((b) => (
                  <th scope="col" key={b.key}>
                    {b.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {d.matrix.map((row) => (
                <tr key={row.type}>
                  <th scope="row">{row.title}</th>
                  {row.cells.map((f, i) => (
                    <td key={i}>
                      {f ? (
                        <button
                          className="matrix-cell"
                          aria-haspopup="dialog"
                          onClick={() => inspect(f)}
                          aria-label={`${row.title}, ${d.buyers[i].name}: ${t(`status.${f.status}` as Key)}`}
                        >
                          <StatusMark status={f.status} />
                        </button>
                      ) : (
                        <span className="meta">{t('dash.none')}</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <details className="score-method">
        <summary>{t('dash.how')}</summary>
        <p>{t('dash.scoreNote')}</p>
        <p>
          {t('dash.grounded')}: {n(d.grounded)}% · {t('dash.groundedNote')}
        </p>
        <p>
          Each buyer check earns{' '}
          {STATUS_ORDER.map((s, i) => (
            <span key={s}>
              {i ? ', ' : ''}
              {t(`status.${s}` as Key)} {SCORE_WEIGHTS[s] * 100}%
            </span>
          ))}
          . The score is the average across checks, and bands are{' '}
          {BANDS.map((b) => `${b.label} ≥ ${b.min}`).join(', ')}. Statuses come from the deterministic rules
          engine, never from a model, and only a human reviewer can approve a finding for export.
        </p>
      </details>
    </section>
  );
}
function plusDays(date: string, days: number) {
  return new Date(Date.parse(date + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);
}
