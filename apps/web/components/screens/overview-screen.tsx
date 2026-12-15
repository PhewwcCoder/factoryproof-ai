'use client';
import Link from 'next/link';
import { ChevronRight, FileText } from 'lucide-react';
import { RunSummary } from '../comparison';
import { Dashboard } from '../dashboard';
import { StatusBadge } from '../ui';
import { useWorkspace } from '../workspace-context';
import type { Evidence, Finding } from '@/lib/types';

export function OverviewScreen({
  inspect,
  openDocument,
}: {
  inspect: (f: Finding) => void;
  openDocument: (d: Evidence) => void;
}) {
  const { data } = useWorkspace();
  const run = data.run,
    findings = run?.findings || [];
  return (
    <>
      {run ? (
        <>
          <RunSummary run={run} />
          <Dashboard run={run} documents={data.documents} inspect={inspect} open={openDocument} />
        </>
      ) : (
        <p>Open the vault to inspect records before your first comparison.</p>
      )}
      <div className="overview-columns">
        <section className="table-panel">
          <div className="panel-title">
            <h2>Evidence requiring attention</h2>
            <Link href="/workspace/reviews">Review queue</Link>
          </div>
          {!findings.some((f) => f.status !== 'SUPPORTED') && (
            <p className="notice">{run ? 'No open evidence gaps.' : 'Run a comparison to see any gaps.'}</p>
          )}
          {findings
            .filter((f) => f.status !== 'SUPPORTED')
            .slice(0, 5)
            .map((f) => (
              <button className="list-row" key={f.id} onClick={() => inspect(f)}>
                <FileText size={19} />
                <span>
                  <strong>{f.requirement.title}</strong>
                  <small>{data.buyers.find((b) => b.key === f.requirement.buyer_id)?.name}</small>
                </span>
                <StatusBadge status={f.status} />
                <ChevronRight size={16} />
              </button>
            ))}
        </section>
        <section className="table-panel">
          <div className="panel-title">
            <h2>Evidence vault</h2>
            <span className="meta">{data.documents.length} documents</span>
          </div>
          {data.documents.slice(-5).map((d) => (
            <button className="list-row" key={d.id} onClick={() => openDocument(d)}>
              <FileText size={19} />
              <span>
                <strong>
                  {d.name.split(/(_)/).map((part, i) =>
                    part === '_' ? (
                      <span key={i}>
                        _<wbr />
                      </span>
                    ) : (
                      part
                    ),
                  )}
                </strong>
                <small>
                  {d.processing_status.replaceAll('_', ' ')} · Version {d.version}
                </small>
              </span>
              <ChevronRight size={16} />
            </button>
          ))}
          <Link className="panel-footer-link" href="/workspace/evidence">
            Open evidence vault
          </Link>
        </section>
      </div>
    </>
  );
}
