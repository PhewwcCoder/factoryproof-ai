import { collect } from '@/lib/collection';
import { CollectionList } from './collection-list';
import { FileText, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import type { Finding, Run } from '@/lib/types';
import { summary, savedBuyers, decisive } from '@/lib/run';
import { Empty, StatusBadge } from './ui';
import { ResultsChart } from './status-chart';
import { useNum, useT } from '@/lib/i18n';

export function ComparisonProgress() {
  const t = useT();
  return (
    <div className="comparison-progress" role="status">
      <div className="analysis-pages" aria-hidden="true">
        <FileText />
        <FileText />
        <FileText />
      </div>
      {t('compare.analysis')}
    </div>
  );
}

function ComparisonSummary({ run, counts }: { run: Run; counts: ReturnType<typeof summary>['counts'] }) {
  const t = useT(),
    n = useNum();
  return (
    <section className="comparison-summary" aria-label={t('compare.results')} data-run-id={run.id}>
      <ResultsChart counts={counts} />
      <div className="buyer-coverage">
        <h3>{t('compare.coverage')}</h3>
        {savedBuyers(run).map((buyer) => {
          const checks = run.findings.filter((f) => f.requirement.buyer_id === buyer.key);
          const supported = checks.filter((f) => f.status === 'SUPPORTED').length;
          return (
            <div key={buyer.key}>
              <span>{buyer.name}</span>
              <meter min={0} max={checks.length || 1} value={supported} aria-label={buyer.name} />
              <b>
                {n(supported)} / {n(checks.length)}
              </b>
            </div>
          );
        })}
      </div>
    </section>
  );
}
export function Comparison({ run, inspect }: { run: Run; inspect: (f: Finding, index?: number) => void }) {
  const [collecting, setCollecting] = useState(false);
  const items = collect(run);
  const [filter, setFilter] = useState('All groups');
  const { groups, reused, counts } = summary(run.findings),
    buyers = savedBuyers(run);
  const rows = [...groups].filter(([, fs]) =>
    filter === 'Needs attention'
      ? fs.some((f) => f.status !== 'SUPPORTED')
      : filter === 'Reusable evidence'
        ? fs.some((f) => f.status === 'SUPPORTED' && f.document_id && reused.has(f.document_id))
        : true,
  );
  return (
    <>
      <ComparisonSummary run={run} counts={counts} />
      <div className="view-switch" role="group" aria-label="Comparison view">
        <button aria-pressed={!collecting} onClick={() => setCollecting(false)}>
          Buyer results
        </button>
        <button aria-pressed={collecting} onClick={() => setCollecting(true)}>
          What to collect <span>{items.length}</span>
        </button>
      </div>
      {collecting && <CollectionList items={items} buyers={buyers} inspect={inspect} />}
      <div hidden={collecting} className="buyer-results">
        <div className="panel-toolbar">
          <small>
            {groups.size} evidence group{groups.size === 1 ? '' : 's'} · {reused.size} reusable record
            {reused.size === 1 ? '' : 's'}
          </small>
          <div className="segmented" aria-label="Finding filter">
            {['All groups', 'Needs attention', 'Reusable evidence'].map((name) => (
              <button key={name} aria-pressed={filter === name} onClick={() => setFilter(name)}>
                {name}
              </button>
            ))}
          </div>
        </div>
        {!rows.length ? (
          <Empty title="No matching evidence groups">Choose All groups to see every finding.</Empty>
        ) : (
          <div
            className="comparison-table"
            role="region"
            aria-label="Results by buyer"
            tabIndex={0}
            style={{ '--buyers': buyers.length } as React.CSSProperties}
          >
            <div className="comparison-header">
              <span>Evidence</span>
              {buyers.map((b) => (
                <div key={b.key}>
                  <strong>{b.name}</strong>
                </div>
              ))}
            </div>
            {rows.map(([type, fs]) => (
              <div className="comparison-row" key={type}>
                <div className="requirement-cell">
                  <FileText size={19} />
                  <div>
                    <strong>
                      {new Set(fs.map((f) => f.requirement.title)).size === 1
                        ? fs[0].requirement.title
                        : type.replaceAll('_', ' ')}
                    </strong>
                    <small>
                      {fs.filter((f) => f.status === 'SUPPORTED').length} of {fs.length} supported
                    </small>
                  </div>
                </div>
                {buyers.map((b) => {
                  const cells = fs.filter((f) => f.requirement.buyer_id === b.key);
                  return (
                    <div className="result-cell" key={b.key}>
                      {cells.length ? (
                        cells.map((f) => <Result key={f.id} f={f} buyer={b.name} open={() => inspect(f)} />)
                      ) : (
                        <span className="meta">{b.name} · No rule</span>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
function Result({ f, buyer, open }: { f: Finding; buyer: string; open: () => void }) {
  const c = decisive(f),
    r = f.requirement;
  return (
    <button className="finding-button" aria-describedby={'buyer-' + f.id} onClick={open}>
      <span hidden id={'buyer-' + f.id}>
        {buyer} · {r.title}
      </span>
      <span className="mobile-buyer">{buyer}</span>
      <StatusBadge status={f.status} />
      <span className="constraint">
        {r.id} · v{r.version}
      </span>
      <span className="reason">
        {(c?.reason ?? r.text)
          .split(/(\d{4}-\d{2}-\d{2})/g)
          .map((part, i) => (i % 2 ? <time key={i}>{part}</time> : part))}
      </span>
      <span className="finding-link">
        {f.review ? 'Reviewed' : 'View checks & source'}
        <ChevronRight size={14} />
      </span>
    </button>
  );
}
