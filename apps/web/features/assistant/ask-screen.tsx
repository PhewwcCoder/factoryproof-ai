'use client';
import { useState } from 'react';
import { FileText, Search } from 'lucide-react';
import { StatusBadge } from '@/components/ui';
import { api } from '@/lib/api';
import { MAX_QUESTION, type Answer, type Source } from '@/lib/ask';
import { useT } from '@/lib/i18n';

const samples = [
  'If we renew our electrical inspection certificate, how many buyer requirements could be resolved?',
  "Which documents are preventing us from completing Buyer A's requirements?",
  'আমাদের কোন কোন ডকুমেন্টের মেয়াদ আগামী মাসে শেষ হবে?',
  'How long did the evacuation take in the fire drill?',
];
export function AskScreen({ open }: { open: (source: Source) => void }) {
  const t = useT();
  const [question, setQuestion] = useState(''),
    [asked, setAsked] = useState(''),
    [answer, setAnswer] = useState<Answer | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function submit(text: string) {
    const value = text.trim();
    if (busy || value.length < 3) return;
    setQuestion(value);
    setBusy(true);
    setError('');
    setAnswer(null);
    setAsked(value);
    try {
      setAnswer(await api<Answer>('/ask', { method: 'POST', body: JSON.stringify({ question: value }) }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="ask">
      <p>{t('ask.lead')}</p>
      <form
        className="ask-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(question);
        }}
      >
        <label htmlFor="question">{t('ask.label')}</label>
        <div>
          <input
            id="question"
            value={question}
            maxLength={MAX_QUESTION}
            autoComplete="off"
            onChange={(e) => setQuestion(e.target.value)}
          />
          <button className="button primary" disabled={busy || question.trim().length < 3}>
            <Search size={17} aria-hidden="true" />
            {busy ? t('ask.busy') : t('ask.submit')}
          </button>
        </div>
      </form>
      {!asked && (
        <section aria-labelledby="ask-samples">
          <h2 id="ask-samples">{t('ask.try')}</h2>
          <ul className="ask-samples">
            {samples.map((s) => (
              <li key={s}>
                <button lang={/[ঀ-৿]/.test(s) ? 'bn' : 'en'} onClick={() => void submit(s)}>
                  {s}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {error && (
        <p className="alert error" role="alert">
          {error}
        </p>
      )}
      <div aria-live="polite" aria-busy={busy}>
        {answer && (
          <section className="ask-answer" aria-label={asked}>
            <h2 lang={answer.lang}>{answer.text}</h2>
            <p className="meta">
              {answer.ai.note
                ? t('ask.closest')
                : answer.mode === 'passages'
                  ? t('ask.byAi')
                  : answer.mode === 'records'
                    ? t('ask.byRecords')
                    : ''}
              {answer.mode === 'records' && ` · ${t('ask.asOf')} ${answer.as_of}`}
            </p>
            {answer.items.length > 0 && (
              <ul className="ask-items">
                {answer.items.map((item, i) => (
                  <li key={i}>
                    <div>
                      <strong>{item.title}</strong>
                      {item.buyer && <span className="meta">{item.buyer}</span>}
                      {item.status && <StatusBadge status={item.status} />}
                    </div>
                    <p className={answer.mode === 'passages' ? 'ask-quote' : undefined}>{item.detail}</p>
                    {item.source && (
                      <button className="button secondary" onClick={() => open(item.source!)}>
                        <FileText size={16} aria-hidden="true" />
                        {t('ask.open')} · {t('ask.page')} {item.source.citation.page}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
