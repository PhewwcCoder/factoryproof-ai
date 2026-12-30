'use client';
import type { ScreenProps } from '@/components/screen-props';
import { Empty } from '@/components/ui';
import { useWorkspace } from '@/components/workspace-context';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { retryAt } from '@/lib/processing';
import type { EvidenceMetadata } from '@/lib/types';
import { Check, CircleHelp, RefreshCw, Search, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DocumentName, uploadAccept } from './file-formats';
import { CompanyRecords } from './overview-screen';
import { useDocumentSearch } from './use-document-search';

type ProcessingFilter = 'all' | 'ready' | 'needs_review' | 'processing' | 'error';
export function DocumentsScreen({
  heading,
  action,
  busy,
  canWrite,
  open,
}: ScreenProps & {
  open: (doc: EvidenceMetadata) => void;
}) {
  const { data, processing } = useWorkspace();
  const t = useT();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ProcessingFilter>('all');
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const next = Math.min(...data.documents.map(retryAt).filter((time) => time > clock));
    if (!Number.isFinite(next)) return;
    const timer = setTimeout(() => setClock(Date.now()), Math.max(0, next - Date.now() + 1));
    return () => clearTimeout(timer);
  }, [data.documents, clock]);
  const fileRef = useRef<HTMLInputElement>(null);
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
  const { matches, searching, searchFailed } = useDocumentSearch(data.documents, query, filter);

  return (
    <>
      {heading(
        canWrite && !data.demo ? (
          <button className="button primary" disabled={!!busy} onClick={() => fileRef.current?.click()}>
            <Upload size={17} />
            {busy === 'upload' ? 'Uploading…' : 'Upload evidence'}
          </button>
        ) : undefined,
      )}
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
            <select value={filter} onChange={(e) => setFilter(e.target.value as ProcessingFilter)}>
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
                onClick={() => open(d)}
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
                disabled={!!busy || !canWrite || retryAt(d) > clock}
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
        {searchFailed && <p role="alert">{t('search.failed')}</p>}
        {searching && !matches.length && <p role="status">{t('search.loading')}</p>}
        {!searchFailed && !searching && matches.length === 0 && (
          <Empty title="No matching evidence">
            {data.documents.length
              ? 'Clear your search or select all processing states.'
              : 'A workspace writer can upload PDF, Excel, CSV, Markdown or text files.'}
          </Empty>
        )}
      </>
    </>
  );
}
