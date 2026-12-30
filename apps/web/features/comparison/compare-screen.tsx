'use client';
import type { Inspect, ScreenProps } from '@/components/screen-props';
import { useWorkspace } from '@/components/workspace-context';
import { api } from '@/lib/api';
import { collect } from '@/lib/collection';
import { CollectionActionLabel, useT } from '@/lib/i18n';
import { ChevronRight, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useRef } from 'react';
import { Comparison, ComparisonProgress } from './comparison';

export function CompareScreen({
  heading,
  busy,
  canWrite,
  action,
  current,
  inspect,
  notice,
}: ScreenProps & {
  current: boolean;
  inspect: Inspect;
  notice: ReactNode;
}) {
  const {
    data,
    eligible,
    selectedBuyers,
    select: setSelectedBuyers,
    reference,
    setReference,
    processing,
  } = useWorkspace();
  const t = useT();
  const run = data.run;
  const comparing = busy === 'verify';
  const collectionTab = useRef<HTMLButtonElement>(null);
  const requests = useMemo(() => (run ? collect(run) : []), [run]);
  const showRequests = !comparing && current && requests.length > 0;
  function openRequests() {
    const tab = collectionTab.current;
    if (!tab) return;
    tab.click();
    tab.focus({ preventScroll: true });
    tab.scrollIntoView({ block: 'start' });
  }
  useEffect(() => {
    if (showRequests && location.hash === '#collect') {
      openRequests();
      history.replaceState(history.state, '', location.pathname + location.search);
    }
  }, [showRequests]);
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

  return (
    <>
      {heading(
        <>
          {showRequests && (
            <button className="button primary" onClick={openRequests}>
              <CollectionActionLabel count={requests.length} />
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          )}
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
        </>,
      )}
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

      {notice}
      {run && !comparing && (
        <Comparison key={run.id} run={run} items={requests} collectionTab={collectionTab} inspect={inspect} />
      )}
    </>
  );
}
