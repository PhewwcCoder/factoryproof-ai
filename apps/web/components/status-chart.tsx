'use client';

import { useNum, useT } from '@/lib/i18n';
import type { Status } from '@/lib/types';

type Slice = { label: string; count: number; color: string };

/** Slices always count individual items. The weighted readiness score is a separate KPI. */
export function StatusChart({ title, unit, slices }: { title: string; unit: string; slices: Slice[] }) {
  const n = useNum();
  const total = slices.reduce((sum, item) => sum + item.count, 0);
  let end = 0;
  const stops = slices
    .filter((item) => item.count)
    .map(({ count, color }) => {
      const start = end;
      end += (count / total) * 100;
      return `${color} ${start}% ${end}%`;
    });
  return (
    <div className="status-chart">
      <div
        className="status-pie"
        style={{ background: total ? `conic-gradient(${stops.join(',')})` : 'var(--line)' }}
        role="img"
        aria-label={`${title}: ${slices.map((s) => n(s.count) + ' ' + s.label).join(', ')}`}
      >
        <div>
          <strong>{n(total)}</strong>
          <small>{unit}</small>
        </div>
      </div>
      <div className="chart-key">
        <h3>{title}</h3>
        <ul>
          {slices.map(({ label, count, color }) => (
            <li key={label}>
              <i aria-hidden="true" style={{ background: color }} />
              <span>{label}</span>
              <b>{n(count)}</b>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function ResultsChart({ counts }: { counts: Record<Status, number> }) {
  const t = useT();
  return (
    <StatusChart
      title={t('compare.results')}
      unit={t('compare.checks')}
      slices={[
        { label: t('status.SUPPORTED'), count: counts.SUPPORTED, color: 'var(--fill-supported)' },
        { label: t('status.INSUFFICIENT'), count: counts.INSUFFICIENT, color: 'var(--fill-insufficient)' },
        { label: t('status.MISSING'), count: counts.MISSING, color: 'var(--fill-missing)' },
        { label: t('status.NEEDS_REVIEW'), count: counts.NEEDS_REVIEW, color: 'var(--fill-needs_review)' },
      ]}
    />
  );
}
