'use client';
import { WorkspaceLink } from './workspace-link';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronRight,
  CircleHelp,
  FileText,
  Plus,
  RefreshCw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { changed, savedBuyers } from '@/lib/run';
import { Comparison, ComparisonProgress } from './comparison';
import { collect } from '@/lib/collection';
import { api } from '@/lib/api';
import type { Citation, Evidence, Finding, Requirement } from '@/lib/types';
import { useWorkspace } from './workspace-context';
import { CollectionActionLabel, useT, type Key } from '@/lib/i18n';
import { RuleEditor } from './rule-editor';
import { Inspection } from './inspection';
import { CompanyRecords } from './screens/overview-screen';
import { BuyerRequirements } from './screens/buyer-requirements';
import { Dashboard } from './dashboard';
import { AskScreen } from './screens/ask-screen';
import { AssistTabs, assistScreens } from './screens/assist-tabs';
import { ConflictsScreen } from './screens/conflicts-screen';
import { RequestScreen } from './screens/request-screen';
import { ReportsScreen } from './screens/reports-screen';
import type { Source } from '@/lib/ask';
import { Empty, StatusBadge } from './ui';
import { DocumentName, uploadAccept } from './file-formats';

export function WorkspaceView({ screen }: { screen: string }) {
  const {
    data,
    mutate,
    busy: working,
    eligible,
    selectedBuyers,
    select: setSelectedBuyers,
    reference,
    setReference,
    processing,
  } = useWorkspace();
  const t = useT();
  const [query, setQuery] = useState(''),
    [filter, setFilter] = useState('all'),
    [localBusy, setBusy] = useState(''),
    [message, setMessage] = useState(''),
    [error, setError] = useState(''),
    [selected, setSelected] = useState<{
      document?: Evidence;
      runId?: string;
      checkIndex?: number;
      finding?: Finding;
      passage?: Citation;
    } | null>(null),
    [edit, setEdit] = useState<Requirement | null>(null),
    [adding, setAdding] = useState(false),
    [buyerKey, setBuyerKey] = useState(''),
    [buyerName, setBuyerName] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const findings = data.run?.findings || [];
  const pending = findings.filter((f) => !f.review).length;
  const busy = working || localBusy,
    run = data.run,
    company = screen === 'overview' || screen === 'evidence',
    showDocuments = company && (screen === 'evidence' || !run),
    comparing = screen === 'compare' && busy === 'verify',
    buyers = run ? savedBuyers(run) : [],
    changes = changed(data, selectedBuyers, reference);
  const collectionTab = useRef<HTMLButtonElement>(null);
  const requests = useMemo(() => screen === 'compare' && run ? collect(run) : [], [screen, run]);
  const showRequests = !comparing && !changes.length && requests.length > 0;
  function openRequests() {
    const tab = collectionTab.current;
    if (!tab) return;
    tab.click();
    tab.focus({ preventScroll: true });
    tab.scrollIntoView({ block: 'start' });
  }
  useEffect(() => {
    if (screen === 'compare' && showRequests && location.hash === '#collect') {
      openRequests();
      history.replaceState(history.state, '', location.pathname + location.search);
    }
  }, [screen, showRequests]);
  const canWrite = data.demo || ['administrator', 'compliance_officer'].includes(data.role);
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
      document: data.documents.find((d) => d.id === f.document_id),
    });
  }
  function openSource({ document_id, citation }: Source) {
    const document = data.documents.find((d) => d.id === document_id);
    if (document) setSelected({ document, passage: citation });
  }
  async function upload(file: File) {
    const body = new FormData();
    body.append('file', file);
    await action(
      'upload',
      () => api('/documents', { method: 'POST', body }),
      'Document uploaded. Extraction is processing.',
    );
    if (fileRef.current) fileRef.current.value = '';
  }
  const why = !canWrite
    ? 'Only a writer can start a comparison.'
    : processing
      ? 'Wait for document processing to finish.'
      : !eligible.length
        ? 'Add a buyer with a requirement first.'
        : !selectedBuyers.length
          ? 'Select at least one buyer.'
          : !reference
            ? 'Choose an assessment date.'
            : '';
  const matches = data.documents.filter(
    (d) =>
      (filter === 'all' || d.processing_status === filter) &&
      (!query.trim() ||
        query
          .trim()
          .toLowerCase()
          .split(/\s+/)
          .some((term) =>
            [
              d.name,
              String(d.facts.evidence_type ?? '').replaceAll('_', ' '),
              ...d.pages.map((p) => p.text),
            ].some((s) => s.toLowerCase().includes(term)),
          )),
  );
  return (
    <main id="main" className="content">
      <div className="page-heading">
        <div>
          <h1>{t(`title.${screen}` as Key)}</h1>
          {company && !data.demo && <p>{data.name}</p>}
        </div>
        <div className="heading-actions">
          {showRequests && (
            <button className="button primary" onClick={openRequests}>
              <CollectionActionLabel count={requests.length} />
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          )}
          {showDocuments && canWrite && !data.demo && (
            <button className="button primary" disabled={!!busy} onClick={() => fileRef.current?.click()}>
              <Upload size={17} />
              {busy === 'upload' ? 'Uploading…' : 'Upload evidence'}
            </button>
          )}
          {screen === 'buyers' && canWrite ? (
            <button className="button primary" onClick={() => setAdding(!adding)}>
              <Plus size={17} />
              Add buyer
            </button>
          ) : screen === 'compare' ? (
            <button
              className={showRequests ? 'button secondary' : 'button primary'}
              disabled={!!busy || !!why}
              onClick={() =>
                action('verify', () =>
                  api('/runs', {
                    method: 'POST',
                    body: JSON.stringify({
                      reference_date: reference,
                      buyer_ids: selectedBuyers,
                    }),
                  }),
                )
              }
            >
              <RefreshCw size={16} className={busy === 'verify' ? 'spin' : ''} />
              {comparing ? t('compare.analysis') : run ? t('compare.rerun') : t('compare.run')}
            </button>
          ) : (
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
      <input
        ref={fileRef}
        type="file"
        accept={uploadAccept}
        hidden
        aria-label="Upload evidence file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void upload(f);
        }}
      />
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
      {screen === 'compare' && (
        <>
          <div className="comparison-controls">
            <div className="buyer-pair">
              {eligible.map((b) => (
                <label key={b.id} className="buyer-choice">
                  <input
                    type="checkbox"
                    disabled={!!busy}
                    checked={selectedBuyers.includes(b.key)}
                    onChange={(e) =>
                      setSelectedBuyers(
                        e.target.checked
                          ? [...selectedBuyers, b.key]
                          : selectedBuyers.filter((id) => id !== b.key),
                      )
                    }
                  />
                  {b.name}
                </label>
              ))}
            </div>
            <label className="reference-date">
              Evaluate as of
              <input
                disabled={data.demo || !!busy}
                aria-label="Evaluation reference date"
                type="date"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </label>
          </div>
          {why && <p role="status">{why}</p>}
          {comparing && <ComparisonProgress />}
        </>
      )}
      {assistScreens.includes(screen) && <AssistTabs screen={screen} />}
      {screen === 'ask' && <AskScreen open={openSource} />}
      {screen === 'request' && <RequestScreen open={openSource} />}
      {screen === 'conflicts' && <ConflictsScreen open={openSource} />}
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
      {run &&
        changes.length > 0 &&
        !comparing &&
        ['compare', 'overview', 'reports', 'reviews'].includes(screen) && (
          <div className="run-label" role="status">
            <strong>Inputs changed. Run again. {changes.join(' · ')}.</strong>
            <span>
              Showing results for {buyers.map((b) => b.name).join(', ')} · {run.reference_date}
            </span>
          </div>
        )}
      {!run && !comparing && ['compare', 'reports', 'reviews'].includes(screen) && (
        <Empty title="No comparison yet">
          Select buyers and run a comparison to see findings and reports.
        </Empty>
      )}
      {screen === 'compare' && run && !comparing && (
        <Comparison key={run.id} run={run} items={requests} collectionTab={collectionTab} inspect={inspect} />
      )}
      {screen === 'overview' && run && (
        <Dashboard
          run={run}
          current={!changes.length}
          documents={data.documents}
          inspect={inspect}
          open={(document, passage) => setSelected({ document, passage })}
        />
      )}
      {showDocuments && (
        <>
          <CompanyRecords />
          <div className="vault-search">
            <label className="search-box">
              <Search size={18} />
              <input
                type="search"
                aria-label="Search evidence"
                placeholder="Search files, types or passages"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <label className="filter-label">
              Processing status
              <select value={filter} onChange={(e) => setFilter(e.target.value)}>
                <option value="all">All documents</option>
                <option value="ready">Ready</option>
                <option value="needs_review">{t('company.needsReview')}</option>
                <option value="processing">Processing</option>
                <option value="error">Error</option>
              </select>
            </label>
          </div>
          <div
            className="vault-note"
            role="status"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (canWrite && !data.demo && e.dataTransfer.files[0]) void upload(e.dataTransfer.files[0]);
            }}
          >
            <span>
              {matches.length} of {data.documents.length} {data.demo ? 'synthetic records' : 'records'}
            </span>
            <span>
              {processing
                ? 'Processing documents…'
                : data.demo
                  ? null
                  : canWrite
                    ? 'Drop a PDF, Excel, CSV, Markdown or text file here · 1 MB maximum'
                    : 'Read-only evidence access'}
            </span>
          </div>
          <div className="table-panel evidence-table">
            <div className="evidence-header">
              <span>Document</span>
              <span>Type</span>
              <span>Processing</span>
              <span>Version</span>
              <span />
            </div>
            {matches.map((d) => (
              <div className="evidence-row" key={d.id}>
                <button
                  className="document-name"
                  aria-label={'Inspect ' + d.name}
                  title={d.name}
                  onClick={() => setSelected({ document: d })}
                >
                  <DocumentName name={d.name} />
                </button>
                <span className="meta">
                  {String(d.facts.evidence_type || 'Unclassified').replaceAll('_', ' ')}
                </span>
                <span className={`processing ${d.processing_status === 'ready' ? 'ready' : ''}`}>
                  {d.processing_status === 'ready' ? <Check size={14} /> : <CircleHelp size={14} />}{' '}
                  {d.processing_status.replaceAll('_', ' ')}
                </span>
                <span className="meta">v{d.version}</span>
                <button
                  title="Reprocess file"
                  className="icon-button"
                  disabled={!!busy || !canWrite || d.processing_status === 'processing'}
                  aria-label={`Reprocess ${d.name}`}
                  onClick={() =>
                    action(
                      'process',
                      () => api(`/documents/${d.id}/process`, { method: 'POST' }),
                      'Extraction restarted.',
                    )
                  }
                >
                  <RefreshCw size={15} />
                </button>
              </div>
            ))}
          </div>
          {matches.length === 0 && (
            <Empty title="No matching evidence">
              {data.documents.length
                ? 'Clear your search or select all processing states.'
                : 'A workspace writer can upload PDF, Excel, CSV, Markdown or text files.'}
            </Empty>
          )}
        </>
      )}
      {screen === 'buyers' && (
        <>
          {adding && (
            <form
              className="inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                void action(
                  'buyer',
                  async () => {
                    const buyer = await api<{ id: string }>('/buyers', {
                      method: 'POST',
                      body: JSON.stringify({ name: buyerName }),
                    });
                    setBuyerKey(buyer.id);
                    setAdding(false);
                    setBuyerName('');
                  },
                  'Buyer added.',
                );
              }}
            >
              <label>
                Buyer name
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                />
              </label>
              <button className="button primary" disabled={!!busy}>
                Create buyer
              </button>
              <button type="button" className="button secondary" onClick={() => setAdding(false)}>
                Cancel
              </button>
            </form>
          )}
          <BuyerRequirements buyerKey={buyerKey} select={setBuyerKey} canWrite={canWrite} edit={setEdit} />
        </>
      )}
      {screen === 'reviews' && run && (
        <>
          <div className="panel-toolbar standalone">
            <span>
              {pending} pending / {findings.length} findings
            </span>
            <label className="filter-label">
              Review status
              <select value={filter} onChange={(e) => setFilter(e.target.value)}>
                <option value="all">All findings</option>
                <option value="pending">Pending review</option>
                <option value="reviewed">Reviewed</option>
              </select>
            </label>
          </div>
          {((filter === 'pending' && !pending) || (filter === 'reviewed' && pending === findings.length)) && (
            <Empty title="No matching findings">Choose All findings to see the saved review queue.</Empty>
          )}
          <div className="table-panel">
            {findings
              .filter((f) => (filter === 'pending' ? !f.review : filter === 'reviewed' ? !!f.review : true))
              .map((f) => (
                <button className="review-row" key={f.id} onClick={() => inspect(f)}>
                  <span className="file-icon">
                    <FileText size={20} />
                  </span>
                  <span>
                    <strong>{f.requirement.title}</strong>
                    <small>
                      {data.buyers.find((b) => b.key === f.requirement.buyer_id)?.name} ·{' '}
                      {f.document_name || 'No document'}
                    </small>
                  </span>
                  <StatusBadge status={f.status} />
                  <span className="review-state">
                    {f.review ? f.review.decision.replaceAll('_', ' ') : 'Awaiting review'}
                  </span>
                  <ChevronRight size={17} />
                </button>
              ))}
          </div>
        </>
      )}
      {screen === 'reports' && run && <ReportsScreen run={run} />}
      {selected && (!selected.finding || selected.runId === run?.id) && (
        <Inspection {...selected} onClose={() => setSelected(null)} />
      )}
      {edit && (
        <RuleEditor
          error={error}
          rule={edit}
          onClose={() => setEdit(null)}
          onSave={async (value) => {
            await action(
              'rule',
              async () => {
                await api(`/requirements${value.id === 'new' ? '' : '/' + value.id}`, {
                  method: value.id === 'new' ? 'POST' : 'PUT',
                  body: JSON.stringify(value),
                });
                setEdit(null);
              },
              'Requirement saved. Run comparison to apply the updated conditions.',
            );
          }}
        />
      )}
    </main>
  );
}
