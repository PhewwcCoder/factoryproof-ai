import { collect } from '@/lib/collection';
import { CollectionList } from './collection-list';
import { FileText, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import type { Finding, Run } from '@/lib/types';
import { summary, savedBuyers, decisive } from '@/lib/run';
import { Empty, StatusBadge } from './ui';
export function RunSummary({ run }: { run: Run }) {
  const { checked, counts, groups, reused } = summary(run.findings);
  return (
    <div className="summary-strip">
      <span>
        <strong>{checked}</strong> requirement{checked === 1 ? '' : 's'} checked
      </span>
      <span>{counts.SUPPORTED} supported</span>
      <span>{counts.INSUFFICIENT} insufficient</span>
      <span>{counts.MISSING} missing</span>
      <span>{counts.NEEDS_REVIEW} for review</span>
      <span>
        {groups.size} evidence group{groups.size === 1 ? '' : 's'}
      </span>
      <span>
        {reused.size} reusable record{reused.size === 1 ? '' : 's'}
      </span>
    </div>
  );
}
export function Comparison({ run, inspect }: { run: Run; inspect: (f: Finding, index?: number) => void }) {
  const [collecting, setCollecting] = useState(false);
  const items = collect(run);
  const [filter, setFilter] = useState('All groups');
  const { groups, reused } = summary(run.findings),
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
      <RunSummary run={run} />
      <div className="view-switch" role="group" aria-label="Comparison view">
        <button aria-pressed={!collecting} onClick={() => setCollecting(false)}>
          Buyer results
        </button>
        <button aria-pressed={collecting} onClick={() => setCollecting(true)}>
          What to collect <span>{items.length}</span>
        </button>
      </div>
      {collecting && <CollectionList items={items} buyers={buyers} inspect={inspect} />}
      <div hidden={collecting} className="table-panel">
        <div className="panel-toolbar">
          {buyers.length > 2 && <small>Scroll across to compare {buyers.length} buyers</small>}
          <div className="segmented" aria-label="Finding filter">
            {['All groups', 'Needs attention', 'Reusable evidence'].map((name) => (
              <button
                key={name}
                aria-pressed={filter === name}
                className={filter === name ? 'selected' : ''}
                onClick={() => setFilter(name)}
              >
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
                  <span className="buyer-mark mini">{b.initials}</span>
                  <strong>{b.name}</strong>
                </div>
              ))}
            </div>
            {rows.map(([type, fs]) => {
              const shared = !!fs[0].document_id && fs.every((f) => f.document_id === fs[0].document_id);
              return (
                <div className="comparison-row" key={type}>
                  <div className="requirement-cell">
                    <FileText size={19} />
                    <div>
                      <strong>
                        {new Set(fs.map((f) => f.requirement.title)).size === 1
                          ? fs[0].requirement.title
                          : type.replaceAll('_', ' ')}
                      </strong>
                      {shared && <span className="filename">{fs[0].document_name}</span>}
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
                          cells.map((f) => (
                            <Result key={f.id} shared={shared} f={f} buyer={b.name} open={() => inspect(f)} />
                          ))
                        ) : (
                          <span className="meta">{b.name} · No rule</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
function Result({
  f,
  buyer,
  open,
  shared,
}: {
  shared: boolean;
  f: Finding;
  buyer: string;
  open: () => void;
}) {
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
      <small>
        {!shared && (f.document_name ?? 'No matching record')}
        {c?.citation && (
          <>
            {shared ? '' : ' · '}Page {c.citation.page} · {c.citation.quote}
          </>
        )}
      </small>
      <span className="finding-link">
        {f.review ? 'Reviewed' : 'View checks & source'}
        <ChevronRight size={14} />
      </span>
    </button>
  );
}
