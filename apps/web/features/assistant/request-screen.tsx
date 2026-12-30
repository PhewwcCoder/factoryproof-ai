'use client';
import { useState } from 'react';
import { CalendarClock, Copy, FileText, LockKeyhole, Mail } from 'lucide-react';
import { StatusBadge } from '@/components/ui';
import { useWorkspace } from '@/components/workspace-context';
import { api } from '@/lib/api';
import { MAX_REQUEST, type BuyerRequest } from '@/lib/assist';
import type { Source } from '@/lib/ask';
import { useT } from '@/lib/i18n';

const sample = `Dear Demo Threadworks team,

This is Demo Buyer A. Before we confirm the spring order, please send your latest fire drill record, safety training record and electrical inspection certificate by 5 January 2027.
We also need the wage register for September to November 2026.
We already have your committee minutes, so there is no need to send them again.

Regards,
Sourcing team (synthetic message)`;
export function RequestScreen({ open }: { open: (source: Source) => void }) {
  const t = useT(),
    { data } = useWorkspace();
  const [text, setText] = useState(''),
    [buyer, setBuyer] = useState(''),
    [result, setResult] = useState<BuyerRequest | null>(null),
    [reply, setReply] = useState(''),
    [copied, setCopied] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function submit() {
    setBusy(true);
    setError('');
    setResult(null);
    setCopied(false);
    try {
      const next = await api<BuyerRequest>('/assist/request', {
        method: 'POST',
        body: JSON.stringify({ text, ...(buyer ? { buyer } : {}) }),
      });
      setResult(next);
      setReply(next.reply);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const due = result?.deadline;
  return (
    <div className="ask">
      <p>{t('request.lead')}</p>
      <form
        className="request-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <label htmlFor="message">{t('request.text')}</label>
        <textarea
          id="message"
          rows={8}
          value={text}
          maxLength={MAX_REQUEST}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="assist-actions">
          <label className="request-buyer">
            {t('request.buyer')}
            <select value={buyer} onChange={(e) => setBuyer(e.target.value)}>
              <option value="">{t('request.detect')}</option>
              {data.buyers.map((b) => (
                <option key={b.key} value={b.key}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <button className="button primary" disabled={busy || text.trim().length < 10}>
            <Mail size={17} aria-hidden="true" />
            {busy ? t('request.busy') : t('request.submit')}
          </button>
          {data.demo && (
            <button type="button" className="button secondary" disabled={busy} onClick={() => setText(sample)}>
              {t('request.sample')}
            </button>
          )}
        </div>
      </form>
      <p className="ask-privacy meta">
        <LockKeyhole size={15} aria-hidden="true" />
        {t('request.privacy')}
      </p>
      {error && (
        <p className="alert error" role="alert">
          {error}
        </p>
      )}
      <div aria-live="polite" aria-busy={busy}>
        {result && !result.items.length && <p className="notice">{t('request.none')}</p>}
        {result && result.items.length > 0 && (
          <section className="ask-answer">
            <h2>
              {t('request.items')}
              {result.buyer && `: ${result.buyer.name}`}
            </h2>
            <p className="meta">{t(result.ai.note === 'busy' ? 'request.keywords' : 'request.ai')}</p>
            {!result.buyer && <p className="notice">{t('request.noBuyer')}</p>}
            <p className="request-deadline">
              <CalendarClock size={18} aria-hidden="true" />
              {due ? (
                <span>
                  <strong>
                    {t('request.deadline')}: {due.date}
                  </strong>{' '}
                  ({Math.abs(due.days_left)} {t(due.days_left < 0 ? 'request.daysLate' : 'request.daysLeft')}){' '}
                  {!due.stated && t('request.inferred')}
                </span>
              ) : (
                <span>{t('request.noDeadline')}</span>
              )}
            </p>
            <ul className="ask-items">
              {result.items.map((item, i) => (
                <li key={i}>
                  <div>
                    <strong lang={result.lang}>{item.title}</strong>
                    {item.status && <StatusBadge status={item.status} />}
                  </div>
                  <p>{item.detail}</p>
                  {item.next && (
                    <p>
                      <strong>{t('request.next')}:</strong> {item.next}
                    </p>
                  )}
                  <p className="meta">
                    {t('request.asked')}: “{item.asked}”
                  </p>
                  {item.source && (
                    <button className="button secondary" onClick={() => open(item.source!)}>
                      <FileText size={16} aria-hidden="true" />
                      {t('ask.open')} · {t('ask.page')} {item.source.citation.page}
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {result.mentioned.length > 0 && (
              <p className="meta request-mentioned">
                {t('request.mentioned')}: {result.mentioned.join(', ')}
              </p>
            )}
            <div className="request-reply">
              <label htmlFor="reply">{t('request.reply')}</label>
              <p className="meta">{t('request.replyNote')}</p>
              <textarea
                id="reply"
                rows={14}
                lang={result.lang}
                value={reply}
                onChange={(e) => {
                  setReply(e.target.value);
                  setCopied(false);
                }}
              />
              <button
                className="button secondary"
                onClick={() =>
                  void navigator.clipboard.writeText(reply).then(
                    () => setCopied(true),
                    () => setError('Copy failed. Select the text and copy it.'),
                  )
                }
              >
                <Copy size={16} aria-hidden="true" />
                {t(copied ? 'request.copied' : 'request.copy')}
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
