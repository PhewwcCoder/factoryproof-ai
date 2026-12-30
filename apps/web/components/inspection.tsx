'use client';
import { canReview as roleCanReview } from '@/lib/permissions';
import { useEffect, useRef, useState } from 'react';
import { ExternalLink, FileText, X } from 'lucide-react';
import { SourceChangedError, useWorkspace } from './workspace-context';
import { StatusBadge } from './ui';
import type { Citation, Evidence, Finding } from '@/lib/types';
import { decisive } from '@/lib/run';
import { T } from '@/lib/i18n';
import { api } from '@/lib/api';
export function Inspection({
  documentId,
  finding,
  runId,
  checkIndex,
  passage,
  onClose,
}: {
  passage?: Citation;
  runId?: string;
  checkIndex?: number;
  documentId?: string;
  finding?: Finding;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { data, mutate, loadDocument } = useWorkspace();
  const summary = data.documents.find((d) => d.id === documentId);
  const revision = summary?.revision;
  const status = summary?.processing_status;
  const stamp = finding && data.run?.records?.find((record) => record.id === documentId);
  const sourceChanged = stamp && summary && stamp.revision !== revision;
  const [retry, setRetry] = useState(0);
  const key = JSON.stringify([documentId, revision, status, retry]);
  const [source, setSource] = useState<{ key: string; document?: Evidence; error?: Error }>();
  const document = source?.key === key ? source.document : undefined;
  const sourceError = source?.key === key ? source.error : undefined;
  useEffect(() => {
    if (!documentId || !status) return;
    const controller = new AbortController();
    loadDocument({ id: documentId, revision, processing_status: status }, controller.signal).then(
      (doc) => {
        if (!controller.signal.aborted) setSource({ key, document: doc });
      },
      (error: Error) => {
        if (!controller.signal.aborted) setSource({ key, error });
      },
    );
    return () => controller.abort();
  }, [documentId, revision, status, key, loadDocument]);
  const focusCheck = finding && (checkIndex === undefined ? decisive(finding) : finding.checks[checkIndex]);
  const [note, setNote] = useState(''),
    [decision, setDecision] = useState('approved'),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [preview, setPreview] = useState(false),
    [citation, setCitation] = useState(passage ?? focusCheck?.citation),
    [selectedPage, setPage] = useState<number>();
  const [unavailable, setUnavailable] = useState(false);
  // Workbooks download rather than render inline; their sheets are shown as extracted pages.
  const sheet = /\.xlsx$/i.test(document?.name ?? '');
  async function previewOriginal() {
    if (!document) return;
    try {
      const response = await fetch('/api/documents/' + document.id + '/file', { method: 'HEAD' });
      if (!response.ok) throw new Error();
      setUnavailable(false);
      setPreview(true);
    } catch {
      setUnavailable(true);
    }
  }
  const sourcePage = selectedPage ?? citation?.page ?? document?.pages[0]?.page;
  const page = document?.pages.find((p) => p.page === sourcePage);
  const at = citation?.quote && page && page.page === citation.page ? page.text.indexOf(citation.quote) : -1;
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  useEffect(() => {
    const mark = ref.current?.querySelector('mark');
    const paper = ref.current?.querySelector('.source-paper');
    if (!mark || !paper) return;
    function reveal() {
      mark?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    const observer = new ResizeObserver(reveal);
    observer.observe(paper);
    reveal();
    return () => observer.disconnect();
  }, [citation, preview, sourcePage, page]);
  const canReview = data.demo || roleCanReview(data.role);
  return (
    <dialog ref={ref} aria-labelledby="inspection-name" className="inspection" onClose={onClose}>
      <div className="inspection-heading">
        <div>
          <span className="eyebrow">Evidence inspection</span>
          <h2 id="inspection-name">{summary?.name || finding?.requirement.title || 'Missing evidence'}</h2>
        </div>
        <button
          className="icon-button"
          onClick={() => ref.current?.close()}
          aria-label="Close evidence inspection"
        >
          <X size={22} />
        </button>
      </div>
      <div className="inspection-grid">
        <section className="source-panel">
          <div className="source-toolbar">
            <span>
              <FileText size={16} />
              Original source
            </span>
            {document && (
              <a href={`/api/documents/${document.id}/file`} target="_blank" rel="noreferrer">
                Open file
                <ExternalLink size={14} />
              </a>
            )}
          </div>
          {sourceChanged && (
            <p className="notice" role="status">
              <T k="source.changed" />
            </p>
          )}
          {sourceError ? (
            <p className="error" role="alert">
              {sourceError instanceof SourceChangedError ? <T k="source.mismatch" /> : sourceError.message}{' '}
              <button
                className="button secondary"
                onClick={() => {
                  setRetry(retry + 1);
                }}
              >
                <T k="source.retry" />
              </button>
            </p>
          ) : summary && !document ? (
            <p role="status">
              <T k="source.loading" />
            </p>
          ) : document ? (
            <>
              <div className="tabs">
                <button className={!preview ? 'selected' : ''} onClick={() => setPreview(false)}>
                  Source passages
                </button>
                {!sheet && (
                  <button className={preview ? 'selected' : ''} onClick={previewOriginal}>
                    Original preview
                  </button>
                )}
              </div>
              {unavailable && (
                <p className="error" role="alert">
                  Original unavailable. Check access and retry Original preview.
                </p>
              )}
              {preview ? (
                <iframe
                  title={`Original document: ${document.name}`}
                  src={`/api/documents/${document.id}/file${sourcePage ? '#page=' + sourcePage : ''}`}
                  className="pdf-frame"
                />
              ) : (
                <div className="source-paper">
                  <span className="paper-label">
                    {document.synthetic ? 'Synthetic demonstration document' : 'Uploaded evidence'}
                  </span>
                  <h3>{document.name.replace(/\.[a-z0-9]+$/i, '')}</h3>
                  {document.pages.length > 1 && (
                    <label>
                      {sheet ? 'Source sheet' : 'Source page'}
                      <select value={sourcePage} onChange={(e) => setPage(Number(e.target.value))}>
                        {document.pages.map((p) => (
                          <option key={p.page} value={p.page}>
                            {sheet ? 'Sheet' : 'Page'} {p.page}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {page && (
                    <>
                      <span className="meta">
                        {sheet ? 'Sheet' : 'Page'} {page.page}
                      </span>
                      <div style={{ whiteSpace: 'pre-wrap' }}>
                        {citation && at >= 0 ? (
                          <>
                            {page.text.slice(0, at)}
                            <mark>{citation.quote}</mark>
                            {page.text.slice(at + citation.quote.length)}
                          </>
                        ) : (
                          page.text
                        )}
                      </div>
                    </>
                  )}
                  {citation && sourcePage === citation.page && at < 0 && (
                    <p role="alert">
                      Saved passage unavailable in this extraction. Check the original or rerun.
                    </p>
                  )}
                  {document.processing_status === 'processing' ? (
                    <p role="status">
                      <T k="company.pending" />
                    </p>
                  ) : (
                    document.pages.length === 0 && (
                      <p>No extractable text. Inspect the original and resolve extraction.</p>
                    )
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="empty">
              <FileText size={30} />
              <h3>{finding?.document_id ? 'Source unavailable' : 'No supporting document'}</h3>
              <p>{finding?.requirement.text} Check the record and run again.</p>
            </div>
          )}
        </section>
        <section className="facts-panel">
          {finding ? (
            <>
              <div className="finding-heading">
                <StatusBadge status={finding.status} />
                <span className="meta">
                  {finding.requirement.id} · Rule v{finding.requirement.version}
                </span>
              </div>
              <h3>{finding.requirement.title}</h3>
              <p>{finding.requirement.text}</p>
              <div className="check-list">
                {[...finding.checks]
                  .sort((a, b) => Number(b === focusCheck) - Number(a === focusCheck))
                  .map((c, i) => (
                    <div className="check-item" key={i}>
                      <div className="check-origin">
                        <StatusBadge status={c.status} />
                        <small>Check {finding.checks.indexOf(c) + 1}</small>
                      </div>
                      <p>{c.reason}</p>
                      {c.citation && (
                        <blockquote>
                          <button
                            className="citation-button"
                            onClick={() => {
                              setPage(undefined);
                              setCitation(c.citation);
                              setPreview(false);
                              ref.current
                                ?.querySelector('.source-toolbar')
                                ?.scrollIntoView({ block: 'nearest' });
                            }}
                          >
                            <span>Open page {c.citation.page}</span>
                            {c.citation.quote}
                          </button>
                        </blockquote>
                      )}
                    </div>
                  ))}
              </div>
              {finding.retrieval.length > 0 && (
                <details>
                  <summary>Candidate selection</summary>
                  <p className="meta">
                    Candidates are selected by extracted evidence type. Every candidate is checked against the
                    full rule; type matching only selects candidates.
                  </p>
                  {finding.retrieval.map((c) => (
                    <p className="meta" key={c.document_id}>
                      {data.documents.find((d) => d.id === c.document_id)?.name ?? 'Unavailable record'}
                    </p>
                  ))}
                </details>
              )}
              {finding.review && (
                <div className="review-record">
                  <strong>{finding.review.decision.replaceAll('_', ' ')}</strong>
                  <p>{finding.review.note}</p>
                  <span className="meta">Recorded by {finding.review.reviewer}</span>
                </div>
              )}
              {canReview && (
                <form
                  className="review-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setBusy(true);
                    setError('');
                    try {
                      await mutate('review', () =>
                        api(`/runs/${runId}/findings/${finding.id}/review`, {
                          method: 'POST',
                          body: JSON.stringify({ decision, note }),
                        }),
                      );
                      ref.current?.close();
                    } catch (e) {
                      setError((e as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <h3>Record your review</h3>
                  <label>
                    Decision
                    <select value={decision} onChange={(e) => setDecision(e.target.value)}>
                      <option value="approved">Approve finding</option>
                      <option value="rejected">Reject finding</option>
                      <option value="correction_requested">Request correction</option>
                    </select>
                  </label>
                  <label>
                    Review note
                    <textarea
                      minLength={5}
                      maxLength={2000}
                      required
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Explain the source check or correction needed."
                    />
                  </label>
                  <p className="meta">
                    Approval confirms this finding, including any gap. It does not change the rule result.
                  </p>
                  {error && (
                    <p className="error" role="alert">
                      {error}
                    </p>
                  )}
                  <button className="button primary" disabled={busy}>
                    {busy ? 'Saving review…' : 'Save review'}
                  </button>
                </form>
              )}
            </>
          ) : (
            <>
              <h3>Extracted facts</h3>
              <p className="meta">{document?.extraction_method}</p>
              <dl className="fact-list">
                {Object.entries(document?.facts || {}).map(([key, value]) => (
                  <div key={key}>
                    <dt>{key.replaceAll('_', ' ')}</dt>
                    <dd>
                      <span>{Array.isArray(value) ? value.join(', ') : value}</span>
                      {document?.citations[key] && (
                        <button
                          className="citation-button"
                          onClick={() => {
                            setPage(undefined);
                            setCitation(document.citations[key]);
                            setPreview(false);
                          }}
                        >
                          Page {document.citations[key].page}
                        </button>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
              {document?.message && <p className="notice">{document.message}</p>}
              <p>Run cross-buyer verification to see these facts against each checklist.</p>
            </>
          )}
        </section>
      </div>
    </dialog>
  );
}
