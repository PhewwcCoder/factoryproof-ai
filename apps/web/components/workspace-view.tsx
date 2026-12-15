'use client';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useRef, useState } from 'react';
import {
  Check,
  ChevronRight,
  CircleHelp,
  Download,
  FileText,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { changed, savedBuyers } from '@/lib/run';
import { Comparison } from './comparison';
import { api } from '@/lib/api';
import type { Evidence, Finding, Requirement } from '@/lib/types';
import { useWorkspace } from './workspace-context';
import { useT, type Key } from '@/lib/i18n';
import { RuleEditor } from './rule-editor';
import { OverviewScreen } from './screens/overview-screen';
import { Empty, StatusBadge } from './ui';
const Inspection = dynamic(() => import('./inspection').then((m) => m.Inspection), { ssr: false });
const fileFormat = (name: string) => name.match(/\.([a-z0-9]+)$/i)?.[1].toUpperCase() ?? 'FILE';
const hasBangla = (d: Evidence) => d.pages.some((p) => /[\u0980-\u09FF]/.test(p.text));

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
    } | null>(null),
    [edit, setEdit] = useState<Requirement | null>(null),
    [adding, setAdding] = useState(false),
    [buyerName, setBuyerName] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const findings = data.run?.findings || [];
  const pending = findings.filter((f) => !f.review).length;
  const busy = working || localBusy,
    run = data.run,
    buyers = run ? savedBuyers(run) : [],
    changes = changed(data, selectedBuyers, reference);
  const canWrite = data.demo || ['administrator', 'compliance_officer'].includes(data.role);
  async function action(name: string, fn: () => Promise<unknown>, success: string) {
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
      ? 'Extraction is in progress. Wait for the vault to finish.'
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
        </div>
        <div className="heading-actions">
          {screen === 'evidence' && canWrite && !data.demo ? (
            <button className="button primary" disabled={!!busy} onClick={() => fileRef.current?.click()}>
              <Upload size={17} />
              {busy === 'upload' ? 'Uploading…' : 'Upload evidence'}
            </button>
          ) : screen === 'buyers' && canWrite ? (
            <button className="button primary" onClick={() => setAdding(!adding)}>
              <Plus size={17} />
              Add buyer
            </button>
          ) : screen === 'compare' ? (
            <button
              className="button primary"
              disabled={!!busy || !!why}
              onClick={() =>
                action(
                  'verify',
                  () =>
                    api('/runs', {
                      method: 'POST',
                      body: JSON.stringify({
                        reference_date: reference,
                        buyer_ids: selectedBuyers,
                      }),
                    }),
                  'Comparison complete.',
                )
              }
            >
              <RefreshCw size={16} className={busy === 'verify' ? 'spin' : ''} />
              {busy === 'verify' ? 'Verifying…' : 'Run comparison'}
            </button>
          ) : (
            <Link className={run ? 'button secondary' : 'button primary'} href="/workspace/compare">
              {screen === 'evidence' ? 'Select buyers & compare' : 'Open comparison'}
              <ChevronRight size={16} />
            </Link>
          )}
        </div>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept=".pdf,.xlsx,.csv,.md,.markdown,.txt"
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
          <p className="meta" role="status">
            {working === 'verify'
              ? 'Running comparison…'
              : 'Native text extraction · Deterministic verification'}
          </p>
        </>
      )}
      {run && screen !== 'evidence' && (
        <div className="run-label">
          {changes.length > 0 && (
            <strong role="status">Inputs changed. Run again. {changes.join(' · ')}. </strong>
          )}
          <span>
            {changes.length || working === 'verify' ? 'Previous' : 'Saved'} run {run.id} ·{' '}
            {run.reference_date} · {buyers.map((b) => b.name).join(', ')}
          </span>
        </div>
      )}
      {!run && ['compare', 'reports', 'reviews'].includes(screen) && (
        <Empty title="No comparison yet">
          Select buyers and run a comparison to see findings and reports.
        </Empty>
      )}
      {screen === 'compare' && run && <Comparison key={run.id} run={run} inspect={inspect} />}

      {screen === 'overview' && (
        <OverviewScreen inspect={inspect} openDocument={(document) => setSelected({ document })} />
      )}
      {screen === 'evidence' && (
        <>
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
                <option value="needs_review">Needs review</option>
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
              {matches.length} of {data.documents.length} records
            </span>
            <span>
              {processing
                ? 'Extracting native text…'
                : data.demo
                  ? 'Sample records in PDF, Excel, CSV, Markdown and text. Select one to inspect its source.'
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
                  onClick={() => setSelected({ document: d })}
                >
                  <span className="file-icon">
                    <FileText size={21} />
                  </span>
                  <span>
                    <strong>{d.name}</strong>
                    <small>
                      <span className="format-chip">{fileFormat(d.name)}</span>
                      {hasBangla(d) && (
                        <span className="format-chip bangla" lang="bn">
                          বাংলা
                        </span>
                      )}
                      {d.synthetic ? 'Synthetic record' : 'Uploaded document'} · {(d.size / 1024).toFixed(1)}{' '}
                      KB
                    </small>
                  </span>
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
                    await api('/buyers', {
                      method: 'POST',
                      body: JSON.stringify({ name: buyerName }),
                    });
                    setAdding(false);
                    setBuyerName('');
                  },
                  'Buyer added. Define its first requirement below.',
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
            </form>
          )}
          {data.buyers.map((b) => (
            <section className="buyer-section" key={b.id}>
              <div className="buyer-section-heading">
                <span className="buyer-mark">{b.initials}</span>
                <div>
                  <h2>{b.name}</h2>
                  <span className="meta">
                    {b.fictional ? 'Fictional demonstration checklist' : 'Workspace checklist'} ·{' '}
                    {data.requirements.filter((r) => r.buyer_id === b.key).length} requirements
                  </span>
                </div>
                {canWrite && (
                  <button
                    className="button secondary"
                    onClick={() =>
                      setEdit({
                        id: 'new',
                        buyer_id: b.key,
                        title: '',
                        text: '',
                        evidence_type: '',
                        months: 6,
                        signatures: [],
                        scope: 'entire_factory',
                        mandatory_fields: ['event_date'],
                        minimum_frequency: null,
                        minimum_value: null,
                        period_start: null,
                        period_end: null,
                        source_reference: 'User-defined checklist',
                        version: 1,
                      })
                    }
                  >
                    <Plus size={16} />
                    Add requirement
                  </button>
                )}
              </div>
              <div className="table-panel">
                {data.requirements
                  .filter((r) => r.buyer_id === b.key)
                  .map((r) => (
                    <div className="requirement-row" key={r.id}>
                      <div>
                        <strong>{r.title}</strong>
                        <p>{r.text}</p>
                        <div className="constraint-tags">
                          {r.months && <span>{r.months} months</span>}
                          {r.days && <span>{r.days} days</span>}
                          <span>{r.scope.replaceAll('_', ' ')}</span>
                          {r.signatures.map((s) => (
                            <span key={s}>{s.replaceAll('_', ' ')} signature</span>
                          ))}
                          {r.minimum_frequency !== null && (
                            <span>Minimum frequency: {r.minimum_frequency}</span>
                          )}
                          {r.minimum_value !== null && <span>Threshold: {r.minimum_value}</span>}
                        </div>
                      </div>
                      <button className="button secondary" disabled={!canWrite} onClick={() => setEdit(r)}>
                        Edit rule <span className="meta">v{r.version}</span>
                      </button>
                    </div>
                  ))}
              </div>
            </section>
          ))}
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
      {screen === 'reports' && run && (
        <>
          <div className="notice">
            <ShieldCheck size={20} />
            <span>
              Drafts include unresolved gaps. Every finding must be approved by a reviewer before a final
              preparation report can be exported.
            </span>
          </div>
          <div className="report-grid">
            {buyers.map((b) => {
              const fs = findings.filter((f) => f.requirement.buyer_id === b.key),
                approved = fs.filter((f) => f.review?.decision === 'approved').length;
              return (
                <section className="report-card" key={b.id}>
                  <div className="report-card-top">
                    <span className="buyer-mark">{b.initials}</span>
                    <span className="meta">{b.fictional ? 'Fictional buyer' : 'Buyer report'}</span>
                  </div>
                  <h2>{b.name}</h2>
                  <p>Evidence preparation report</p>
                  <dl>
                    <div>
                      <dt>Supported requirements</dt>
                      <dd>
                        {fs.filter((f) => f.status === 'SUPPORTED').length} / {fs.length}
                      </dd>
                    </div>
                    <div>
                      <dt>Findings approved</dt>
                      <dd>
                        {approved} / {fs.length}
                      </dd>
                    </div>
                    <div>
                      <dt>Evaluation date</dt>
                      <dd>{data.run?.reference_date || 'No run'}</dd>
                    </div>
                  </dl>
                  <div className="report-actions">
                    <button
                      className="button primary"
                      disabled={!data.run || !!busy}
                      onClick={() => void downloadReport(b.key, false)}
                    >
                      <Download size={16} />
                      Download draft report
                    </button>
                    <button
                      className="button secondary"
                      disabled={!fs.length || approved !== fs.length || !!busy}
                      onClick={() => void downloadReport(b.key, true)}
                    >
                      Export reviewed report
                    </button>
                  </div>
                  <p className="meta">
                    {approved < fs.length
                      ? 'Reviewed export requires approval of all findings.'
                      : 'Every finding has reviewer approval.'}
                  </p>
                </section>
              );
            })}
          </div>
        </>
      )}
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
  async function downloadReport(buyer: string, final: boolean) {
    setError('');
    setBusy('report');
    try {
      const r = await fetch(
        `/api/runs/${data.run?.id}/report?buyer=${encodeURIComponent(buyer)}&final=${final}`,
      );
      if (!r.ok) {
        const body = (await r.json()) as { detail: string };
        throw new Error(body.detail);
      }
      const url = URL.createObjectURL(await r.blob()),
        a = document.createElement('a');
      a.href = url;
      a.download = `factoryproof-${buyer}-${final ? 'reviewed' : 'draft'}.md`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage('Report downloaded with source citations.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  }
}
