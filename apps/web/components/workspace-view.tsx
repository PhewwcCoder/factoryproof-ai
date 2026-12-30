'use client';
import { Inspection } from '@/components/inspection';
import { Empty } from '@/components/ui';
import { useWorkspace } from '@/components/workspace-context';
import { WorkspaceLink } from '@/components/workspace-link';
import { AskScreen } from '@/features/assistant/ask-screen';
import { AssistTabs, assistScreens } from '@/features/assistant/assist-tabs';
import { ConflictsScreen } from '@/features/assistant/conflicts-screen';
import { RequestScreen } from '@/features/assistant/request-screen';
import { BuyersScreen } from '@/features/buyers/buyers-screen';
import { CompareScreen } from '@/features/comparison/compare-screen';
import { DocumentsScreen } from '@/features/documents/documents-screen';
import { Dashboard } from '@/features/readiness/dashboard';
import { ReportsScreen } from '@/features/reports/reports-screen';
import { ReviewsScreen } from '@/features/reviews/reviews-screen';
import type { Source } from '@/lib/ask';
import { useT, type Key } from '@/lib/i18n';
import { canWrite as roleCanWrite } from '@/lib/permissions';
import { changed, savedBuyers } from '@/lib/run';
import type { Citation, Finding } from '@/lib/types';
import { ChevronRight, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useState } from 'react';

export function WorkspaceView({ screen }: { screen: string }) {
  const { data, mutate, busy: working, selectedBuyers, reference } = useWorkspace();
  const t = useT();
  const [localBusy, setBusy] = useState(''),
    [message, setMessage] = useState(''),
    [error, setError] = useState(''),
    [selected, setSelected] = useState<{
      documentId?: string;
      runId?: string;
      checkIndex?: number;
      finding?: Finding;
      passage?: Citation;
    } | null>(null);
  const busy = working || localBusy;
  const run = data.run;
  const company = screen === 'overview' || screen === 'evidence';
  const showDocuments = company && (screen === 'evidence' || !run);
  const buyers = run ? savedBuyers(run) : [];
  const changes = changed(data, selectedBuyers, reference);
  const canWrite = data.demo || roleCanWrite(data.role);
  async function action(name: string, fn: () => Promise<unknown>, success = '') {
    setBusy(name);
    setError('');
    setMessage('');
    try {
      await mutate(name, fn);
      setMessage(success);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  }
  function inspect(f: Finding, checkIndex?: number) {
    setSelected({
      finding: f,
      checkIndex,
      runId: run?.id,
      documentId: f.document_id ?? undefined,
    });
  }
  function openSource({ document_id, citation }: Source) {
    setSelected({ documentId: document_id, passage: citation });
  }

  function heading(actions?: ReactNode) {
    return (
      <>
        <div className="page-heading">
          <div>
            <h1>{t(`title.${screen}` as Key)}</h1>
            {company && !data.demo && <p>{data.name}</p>}
          </div>
          <div className="heading-actions">
            {actions}
            {(!actions || showDocuments) && (
              <WorkspaceLink
                className={run || !data.demo ? 'button secondary' : 'button primary'}
                href="/workspace/compare"
              >
                {t('company.compare')}
                <ChevronRight size={16} />
              </WorkspaceLink>
            )}
          </div>
        </div>
        {error && (
          <div className="alert error" role="alert">
            {error}
            <button className="icon-button" aria-label="Dismiss error" onClick={() => setError('')}>
              <X size={16} />
            </button>
          </div>
        )}
        {message && (
          <div className="alert success" role="status">
            {message}
            <button className="icon-button" aria-label="Dismiss message" onClick={() => setMessage('')}>
              <X size={16} />
            </button>
          </div>
        )}
        {company && run && (
          <nav className="view-switch company-tabs" aria-label={t('nav.overview')}>
            <WorkspaceLink href="/workspace" aria-current={!showDocuments ? 'page' : undefined}>
              {t('company.readiness')}
            </WorkspaceLink>
            <WorkspaceLink href="/workspace/evidence" aria-current={showDocuments ? 'page' : undefined}>
              {t('nav.evidence')} <span>{data.documents.length}</span>
            </WorkspaceLink>
          </nav>
        )}
      </>
    );
  }
  const notice = (
    <>
      {run &&
        changes.length > 0 &&
        busy !== 'verify' &&
        ['compare', 'overview', 'reports', 'reviews'].includes(screen) && (
          <div className="run-label" role="status">
            <strong>Inputs changed. Run again. {changes.join(' · ')}.</strong>
            <span>
              Showing results for {buyers.map((b) => b.name).join(', ')} · {run.reference_date}
            </span>
          </div>
        )}
      {!run && busy !== 'verify' && ['compare', 'reports', 'reviews'].includes(screen) && (
        <Empty title="No comparison yet">
          Select buyers and run a comparison to see findings and reports.
        </Empty>
      )}
    </>
  );
  const props = { heading, busy, canWrite, action };
  return (
    <main id="main" className="content">
      {showDocuments ? (
        <DocumentsScreen {...props} open={(document) => setSelected({ documentId: document.id })} />
      ) : screen === 'buyers' ? (
        <BuyersScreen {...props} error={error} />
      ) : screen === 'compare' ? (
        <CompareScreen {...props} current={!changes.length} notice={notice} inspect={inspect} />
      ) : (
        <>
          {heading()}
          {notice}
          {assistScreens.includes(screen) && <AssistTabs screen={screen} />}
          {screen === 'ask' && <AskScreen open={openSource} />}
          {screen === 'request' && <RequestScreen open={openSource} />}
          {screen === 'conflicts' && <ConflictsScreen open={openSource} />}
          {screen === 'overview' && run && (
            <Dashboard
              run={run}
              current={!changes.length}
              documents={data.documents}
              inspect={inspect}
              open={(document, passage) => setSelected({ documentId: document.id, passage })}
            />
          )}

          {screen === 'reviews' && run && <ReviewsScreen findings={run.findings} inspect={inspect} />}
          {screen === 'reports' && run && <ReportsScreen run={run} />}
        </>
      )}
      {selected && (!selected.finding || selected.runId === run?.id) && (
        <Inspection {...selected} onClose={() => setSelected(null)} />
      )}
    </main>
  );
}
