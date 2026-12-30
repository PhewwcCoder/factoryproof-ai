'use client';
import { useState } from 'react';
import { Check, Download, FileSpreadsheet, FileText, GitCompareArrows, Plus } from 'lucide-react';
import { useWorkspace } from '@/components/workspace-context';
import { api } from '@/lib/api';
import type { CrossCheck } from '@/lib/assist';
import type { Source } from '@/lib/ask';
import { useLang, useT } from '@/lib/i18n';

const sample = '09_attendance_register.csv';
export function ConflictsScreen({ open }: { open: (source: Source) => void }) {
  const t = useT(),
    { lang } = useLang(),
    { data, mutate, processing } = useWorkspace();
  const [left, setLeft] = useState<string[]>([]),
    [result, setResult] = useState<CrossCheck | null>(null),
    [busy, setBusy] = useState(''),
    [error, setError] = useState('');
  const attendance = data.documents.find((d) => d.name === sample);
  const readable = data.documents.filter((d) => d.page_count),
    chosen = readable.filter((d) => !left.includes(d.id));
  async function run(name: string, work: () => Promise<void>) {
    setBusy(name);
    setError('');
    setResult(null);
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  }
  const check = () =>
    run('check', async () => {
      const document_ids = left.length ? chosen.map((d) => d.id) : undefined;
      setResult(
        await api<CrossCheck>('/assist/conflicts', {
          method: 'POST',
          body: JSON.stringify({ lang, document_ids }),
        }),
      );
    });
  const add = () => run('add', () => mutate('sample', () => api('/documents/sample', { method: 'POST' })));
  return (
    <>
      <div className="conflict-intro">
        <div className="ask">
          <p>{t('conflicts.lead')}</p>
          <details className="record-picker">
            <summary>
              {t('conflicts.choose')} ({chosen.length}/{readable.length})
            </summary>
            <ul>
              {readable.map((d) => (
                <li key={d.id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={!left.includes(d.id)}
                      onChange={(e) =>
                        setLeft(e.target.checked ? left.filter((id) => id !== d.id) : [...left, d.id])
                      }
                    />
                    {d.name}
                  </label>
                </li>
              ))}
            </ul>
          </details>
          <div className="assist-actions">
            <button
              className="button primary"
              disabled={!!busy || processing || chosen.length < 2}
              onClick={() => void check()}
            >
              <GitCompareArrows size={17} aria-hidden="true" />
              {busy === 'check' ? t('conflicts.busy') : t('conflicts.submit')}
            </button>
          </div>
          {error && (
            <p className="alert error" role="alert">
              {error}
            </p>
          )}
        </div>
        {data.demo && (
          <aside className="attendance-sample" aria-labelledby="attendance-title">
            <FileSpreadsheet size={30} strokeWidth={1.6} aria-hidden="true" />
            <div>
              <small>{t('conflicts.synthetic')} · CSV</small>
              <h2 id="attendance-title">{t('conflicts.attendance')}</h2>
              <p>
                {t('conflicts.unit')} · <time dateTime="2026-04-26">{t('conflicts.date')}</time>
              </p>
            </div>
            <div className="sample-actions">
              {attendance ? (
                <span role="status">
                  {attendance.processing_status === 'ready' && <Check size={16} aria-hidden="true" />}
                  {attendance.processing_status === 'ready'
                    ? t('conflicts.added')
                    : attendance.processing_status === 'processing'
                      ? t('company.pending')
                      : attendance.processing_status === 'error'
                        ? t('company.error')
                        : t('company.needsReview')}
                </span>
              ) : (
                <button
                  className="button secondary"
                  disabled={!!busy || processing}
                  onClick={() => void add()}
                >
                  <Plus size={17} aria-hidden="true" />
                  {busy === 'add' ? t('conflicts.adding') : t('conflicts.sample')}
                </button>
              )}
              <a href={`/demo/optional/${sample}`} download={sample}>
                <Download size={16} aria-hidden="true" /> {t('conflicts.download')}
              </a>
            </div>
          </aside>
        )}
      </div>
      <div className="ask" aria-live="polite" aria-busy={busy === 'check'}>
        {result && (
          <section className="ask-answer">
            <h2>
              {result.contradictions.length
                ? `${t('conflicts.found')}: ${result.contradictions.length}`
                : t('conflicts.none')}
            </h2>
            <p className="meta">
              {result.read} {t('conflicts.read')}. {t('conflicts.note')}
            </p>
            {result.ai.note === 'busy' && <p className="notice">{t('conflicts.busyAi')}</p>}
            {result.partial.length > 0 && (
              <p className="meta">
                {t('conflicts.partial')}: {result.partial.join(', ')}
              </p>
            )}
            {result.skipped.length > 0 && (
              <p className="notice">
                {t('conflicts.skipped')}: {result.skipped.join(', ')}
              </p>
            )}
            {result.contradictions.length > 0 && (
              <ul className="ask-items">
                {result.contradictions.map((c, i) => (
                  <li key={i}>
                    <div>
                      <strong>{c.reason}</strong>
                      <span className="meta">
                        {t(c.found_by === 'rule' ? 'conflicts.rule' : 'conflicts.ai')}
                      </span>
                    </div>
                    <div className="conflict-pair">
                      {[c.a, c.b].map((s, side) => (
                        <div key={side}>
                          <span className="meta">{s.document}</span>
                          <p className="ask-quote">{s.citation.quote}</p>
                          <button className="button secondary" onClick={() => open(s)}>
                            <FileText size={16} aria-hidden="true" />
                            {t('ask.open')} · {t('ask.page')} {s.citation.page}
                          </button>
                        </div>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </>
  );
}
