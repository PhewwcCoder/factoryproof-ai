'use client';
import { Check, CircleHelp, FileQuestion, TriangleAlert } from 'lucide-react';
import { BANDS, SCORE_WEIGHTS, STATUS_ORDER, dashboard, daysBetween } from '@/lib/kpi';
import { useNum, useT, type Key } from '@/lib/i18n';
import type { Evidence, Finding, Run, Status } from '@/lib/types';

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

export function Dashboard({
  run,
  documents,
  inspect,
  open,
}: {
  run: Run;
  documents: Evidence[];
  inspect: (f: Finding) => void;
  open: (d: Evidence) => void;
}) {
  const t = useT(),
    n = useNum();
  const d = dashboard(run, documents);
  const tiles: { label: Key; value: string; note: string }[] = [
    { label: 'dash.checks', value: n(d.checked), note: `${n(d.buyers.length)} ${t('dash.buyers')}` },
    { label: 'dash.supported', value: n(d.counts.SUPPORTED), note: `/ ${n(d.checked)}` },
    {
      label: 'dash.requests',
      value: n(d.requests),
      note: `${t('dash.requestsNote')} ${n(d.affected)} ${t('dash.affected')}`,
    },
    { label: 'dash.reused', value: n(d.reused), note: t('dash.reusedNote') },
    {
      label: 'dash.expiry',
      value: `${n(d.expired)} / ${n(d.expiringSoon)}`,
      note: `${t('dash.expired')} / ${t('dash.dueSoon')}`,
    },
    { label: 'dash.grounded', value: `${n(d.grounded)}%`, note: t('dash.groundedNote') },
    { label: 'dash.reviewed', value: n(d.reviewed), note: `/ ${n(d.checked)}` },
    {
      label: 'dash.formats',
      value: n(d.formats.length),
      note: `${d.formats.join(' · ')} · ${t('dash.bangla')}: ${n(d.banglaRecords)}`,
    },
  ];
  // One shared time scale for the validity chart: earliest issue date to the later of last expiry or +90 days.
  const starts = d.expiries.map((e) => e.issued ?? e.expires);
  const lo = [...starts, run.reference_date].sort()[0];
  const hiCandidates = [...d.expiries.map((e) => e.expires), plusDays(run.reference_date, 90)].sort();
  const hi = hiCandidates[hiCandidates.length - 1];
  const span = Math.max(1, daysBetween(lo, hi));
  const x = (date: string) => (100 * daysBetween(lo, date)) / span;
  return (
    <section className="dashboard" aria-labelledby="dash-title">
      <div className="panel-title">
        <h2 id="dash-title">{t('dash.title')}</h2>
        <span className="meta">
          {t('dash.asOf')} {run.reference_date}
        </span>
      </div>
      <div className="dash-top">
        <article className={`score-card tone-${d.band.tone}`}>
          <span className="eyebrow">{t('dash.score')}</span>
          <p className="score-value">
            <strong>{n(d.score)}</strong>
            <span>/ {n(100)}</span>
          </p>
          <p className="score-band">{t(`band.${d.band.label}` as Key)}</p>
          <p className="score-note">{t('dash.scoreNote')}</p>
        </article>
        <dl className="kpi-grid">
          {tiles.map((tile) => (
            <div key={tile.label} className="kpi">
              <dt>{t(tile.label)}</dt>
              <dd>
                <strong>{tile.value}</strong>
                <small>{tile.note}</small>
              </dd>
            </div>
          ))}
        </dl>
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
                <span>
                  <b>{n(b.score)}</b> · {t(`band.${b.band.label}` as Key)}
                </span>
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
          <p className="meta">
            {t('dash.timelineNote')} ({run.reference_date})
          </p>
          {d.expiries.length === 0 && <p className="notice">{t('dash.noExpiry')}</p>}
          <div className="validity">
            {d.expiries.map((e) => (
              <button
                key={e.document.id}
                className="validity-row"
                onClick={() => open(e.document)}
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
                  <i className="today-tick" style={{ left: `${x(run.reference_date)}%` }} aria-hidden="true" />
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

      <section className="table-panel dash-panel">
        <div className="panel-title">
          <h3>{t('dash.matrix')}</h3>
          <span className="meta">{t('dash.matrixNote')}</span>
        </div>
        <div className="matrix-scroll">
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
        <details className="score-method">
          <summary>{t('dash.how')}</summary>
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
    </section>
  );
}
function plusDays(date: string, days: number) {
  return new Date(Date.parse(date + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);
}
