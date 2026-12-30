'use client';
import { useState } from 'react';
import { ChevronRight, Download } from 'lucide-react';
import { api } from '@/lib/api';
import { T } from '@/lib/i18n';
import { reportData, type Report } from '@/lib/report';
import { STATUS_ORDER } from '@/lib/kpi';
import { savedBuyers } from '@/lib/run';
import type { Run } from '@/lib/types';
import { StatusBadge } from '@/components/ui';
import { WorkspaceLink } from '@/components/workspace-link';
import { useWorkspace } from '@/components/workspace-context';

export function ReportsScreen({ run }: { run: Run }) {
  const { data, busy } = useWorkspace(),
    [making, setMaking] = useState(''),
    [error, setError] = useState('');
  const options = { factory: data.name, demo: data.demo },
    all = reportData(run, data.documents, options),
    buyers = savedBuyers(run).map((b) => ({ ...b, report: reportData(run, data.documents, { ...options, buyer: b.key }) }));

  /** The server decides what may be exported. The file is drawn here and never stored. */
  async function download(key: string, name: string, reviewed: boolean) {
    setError('');
    setMaking(key);
    try {
      const query = new URLSearchParams({ final: String(reviewed), ...(key !== 'all' && { buyer: key }) });
      const [report, { reportPdf, canvasPainter }] = await Promise.all([
        api<Report>(`/runs/${run.id}/report?${query}`),
        import('@/lib/report-pdf').catch(() => {
          throw new Error('The app was updated. Reload this page, then download again.');
        }),
      ]);
      const bytes = await reportPdf(report, canvasPainter),
        url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' })),
        a = document.createElement('a');
      a.href = url;
      a.download = `factoryproof-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${report.date}-${report.reviewed ? 'reviewed' : 'draft'}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setMaking('');
    }
  }
  const button = (key: string, name: string, report: Report, kind: string) => (
    <button
      className={'button ' + kind}
      disabled={!!busy || !!making}
      onClick={() => void download(key, name, report.reviewed)}
    >
      <Download size={16} />
      {making === key ? 'Preparing PDF…' : key === 'all' ? 'Download all buyers (PDF)' : 'Download PDF'}
    </button>
  );
  return (
    <>
      {error && (
        <div className="alert error" role="alert">
          {error}
        </div>
      )}
      <div className="report-top">
        <p>
          <strong>
            {all.counts.SUPPORTED} of {all.checked} requirements are ready.
          </strong>{' '}
          {all.todo.length ? `${all.todo.length} step${all.todo.length === 1 ? '' : 's'} left to work on.` : 'No open steps.'}
        </p>
        {buyers.length > 1 && button('all', 'all-buyers', all, 'secondary')}
      </div>
      {buyers.map(({ key, name, initials, fictional, report }) => (
        <section className="buyer-report" key={key} aria-label={name}>
          <header>
            <span className="buyer-mark">{initials}</span>
            <div>
              <h2>{name}</h2>
              <span className="meta">
                {fictional ? 'Fictional buyer · ' : ''}
                {report.counts.SUPPORTED} of {report.checked} ready · readiness {report.score} / 100
              </span>
            </div>
            {button(key, name, report, 'primary')}
          </header>
          <div className="report-bar" aria-hidden="true">
            {STATUS_ORDER.filter((s) => report.counts[s]).map((s) => (
              <i key={s} className={'bar-' + s.toLowerCase()} style={{ flexGrow: report.counts[s] }} />
            ))}
          </div>
          <div className="report-columns">
            <div>
              <h3>What you lack ({report.lack.length})</h3>
              <ul>
                {report.lack.map((l) => (
                  <li key={l.id}>
                    <strong>{l.title}</strong> <StatusBadge status={l.status} />
                    <small>{l.reason}</small>
                  </li>
                ))}
              </ul>
              {!report.lack.length && <p className="meta">Nothing. Every requirement is ready.</p>}
            </div>
            <div>
              <h3>What you have ({report.have.length})</h3>
              <ul>
                {report.have.map((l) => (
                  <li key={l.id}>
                    <strong>{l.title}</strong>
                    <small>
                      {l.source}
                      {l.until && ` · until ${l.until}`}
                    </small>
                  </li>
                ))}
              </ul>
              {!report.have.length && <p className="meta">No requirement is ready yet.</p>}
            </div>
            <div>
              <h3>What to do ({report.todo.length})</h3>
              <ol>
                {report.todo.map((task, i) => (
                  <li key={i}>
                    <strong>{task.title}</strong>
                    <small>{task.next}</small>
                  </li>
                ))}
              </ol>
              {!report.todo.length && <p className="meta">No open steps.</p>}
              {report.soon.length > 0 && (
                <>
                  <h3>Renew soon</h3>
                  <ul>
                    {report.soon.map((l) => (
                      <li key={l.id}>
                        <strong>{l.title}</strong>
                        <small>Ready today, but only until {l.until}.</small>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </div>
          <footer>
            {report.reviewed ? (
              'Reviewed: every finding is approved.'
            ) : (
              <>
                Draft: {report.approved} of {report.checked} findings approved.{' '}
                <WorkspaceLink href="/workspace/reviews">
                  <T k="reports.openReviews" /> <ChevronRight size={14} aria-hidden="true" />
                </WorkspaceLink>
              </>
            )}
          </footer>
        </section>
      ))}
    </>
  );
}
