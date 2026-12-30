import type { RequestItem } from '@/lib/collection';
import { CollectionList } from './collection-list';
import { FileText, ChevronRight } from 'lucide-react';
import { useState, type Ref } from 'react';
import type { Finding, Run } from '@/lib/types';
import { summary, savedBuyers, decisive } from '@/lib/run';
import { Empty, StatusBadge } from '@/components/ui';
import { ResultsChart } from '@/components/status-chart';
import { useLang, useNum, useT } from '@/lib/i18n';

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
export function Comparison({ run, items, collectionTab, inspect }: {
  run: Run;
  items: RequestItem[];
  collectionTab: Ref<HTMLButtonElement>;
  inspect: (f: Finding, index?: number) => void;
}) {
  const [collecting, setCollecting] = useState(false);
  const { lang } = useLang();
  const t = useT(), n = useNum();
  const [filter, setFilter] = useState<'all' | 'attention' | 'reusable'>('all');
  const { groups, reused, counts } = summary(run.findings),
    buyers = savedBuyers(run);
  const all = [...groups];
  const attention = all.filter(([, fs]) => fs.some((f) => f.status !== 'SUPPORTED'));
  const rows = filter === 'attention' ? attention : filter === 'reusable'
    ? all.filter(([, fs]) => fs.some((f) => f.status === 'SUPPORTED' && f.document_id && reused.has(f.document_id)))
    : all;
  const filters = [
    ['all', t('compare.all'), t('compare.allShort'), groups.size],
    ['attention', t('compare.attention'), t('compare.attentionShort'), attention.length],
    ['reusable', t('compare.reusable'), t('compare.reusableShort'), reused.size],
  ] as const;
  return (
    <>
      <ComparisonSummary run={run} counts={counts} />
      <div className="panel-toolbar comparison-toolbar">
        <div className="view-switch" role="group" aria-label={t('compare.view')}>
          <button aria-pressed={!collecting} onClick={() => setCollecting(false)}>
            {t('compare.buyers')}
          </button>
          <button ref={collectionTab} aria-pressed={collecting} onClick={() => setCollecting(true)}>
            {t('compare.collect')} <span>{n(items.length)}</span>
          </button>
        </div>
        {!collecting && (
          <div className="result-filters" role="group" aria-label={t('compare.filters')}>
            {filters.map(([key, label, short, count]) => (
              <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
                <span className="filter-full">{label}</span><span className="filter-short">{short}</span>{' '}
                <span className="filter-count">{n(count)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {collecting && <CollectionList items={items} buyers={buyers} inspect={inspect} />}
      <div hidden={collecting} className="buyer-results">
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
              <span>{t('compare.evidence')}</span>
              {buyers.map((b) => (
                <div key={b.key}>
                  <strong>{b.name}</strong>
                </div>
              ))}
            </div>
            {rows.map(([type, fs]) => {
              const title = fs.every((f) => f.requirement.title === fs[0].requirement.title)
                ? fs[0].requirement.title : type.replaceAll('_', ' ');
              const details = fs.map((finding) => ({ finding, ...resultDetail(finding, lang === 'bn', n) }));
              const shared = details[0].fact && fs[0].document_id && details.every(({ finding, fact }) =>
                finding.document_id === fs[0].document_id && fact === details[0].fact
              ) ? details[0].fact : null;
              return (
                <div className="comparison-row" key={type}>
                  <div className="requirement-cell">
                    <strong>{title}</strong>
                    {shared && <small>{shared}</small>}
                  </div>
                  {buyers.map((b) => {
                    const cells = details.filter(({ finding }) => finding.requirement.buyer_id === b.key);
                    if (!cells.length) return (
                      <div className="no-rule" key={b.key} title={t('dash.none')}>
                        <span role="img" aria-label={`${b.name} · ${title} · ${t('dash.none')}`}>—</span>
                      </div>
                    );
                    return (
                      <div className="result-cell" key={b.key}>
                        {cells.map(({ finding: f, fact, reason }) => (
                          <Result key={f.id} f={f} buyer={b.name} open={() => inspect(f)}
                            detail={[!shared && fact, reason].filter(Boolean).join(' · ')}
                            showRule={cells.length > 1} />
                        ))}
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
// Condense only known saved wording. The original check and source stay in inspection.
function resultDetail(f: Finding, bn: boolean, n: (value: string) => string): { fact?: string; reason?: string } {
  const check = decisive(f);
  const reason = check?.reason ?? f.requirement.text;
  if (check?.rule === 'evidence' && f.status === 'MISSING') return {};
  if (!check?.citation) return { reason };
  if (check.rule === 'date_window') {
    const range = reason.match(/^(\d{4}-\d\d-\d\d) (?:falls within|is outside) the (\d+)-month window \(from (\d{4}-\d\d-\d\d)\)\.$/);
    if (range) return {
      fact: bn ? `নথির তারিখ ${range[1]}` : `Recorded ${range[1]}`,
      reason: bn ? `${range[3]} থেকে ${n(range[2])} মাস` : `${range[2]}-month window from ${range[3]}`,
    };
    const age = reason.match(/^(\d{4}-\d\d-\d\d) is (\d+) days old; maximum (\d+) days\.$/);
    if (age) return { reason: bn
      ? `${n(age[2])} দিন আগে · সর্বোচ্চ ${n(age[3])} দিন`
      : `${age[2]} days old · ${age[3]}-day limit` };
  }
  if (check.rule === 'value') {
    const value = reason.match(/^Recorded value: ([\d.-]+); required at least ([\d.-]+)\.$/);
    if (value) return {
      fact: bn ? `নথিভুক্ত ${n(value[1])}` : `${value[1]} recorded`,
      reason: bn ? `ন্যূনতম ${n(value[2])}` : `Minimum ${value[2]}`,
    };
  }
  if (check.rule === 'expiry') {
    const dates = reason.match(/^Valid until (\d{4}-\d\d-\d\d); assessed on (\d{4}-\d\d-\d\d)\.$/);
    if (dates) return { fact: bn ? `মেয়াদ শেষ ${dates[1]}` : `Valid until ${dates[1]}` };
  }
  if (check.rule === 'period_start' || check.rule === 'period_end') {
    const period = reason.match(/^Recorded period_(start|end): (\d{4}-\d\d-\d\d); required (\d{4}-\d\d-\d\d)\.$/);
    if (period) return {
      fact: bn ? `${period[1] === 'start' ? 'শুরু' : 'শেষ'} ${period[2]}` : `Period ${period[1]} ${period[2]}`,
      reason: period[2] === period[3] ? undefined : (bn ? `প্রয়োজন ${period[3]}` : `Required ${period[3]}`),
    };
  }
  return { reason };
}

function Result({ f, buyer, open, detail, showRule }: {
  f: Finding; buyer: string; open: () => void; detail: string; showRule: boolean;
}) {
  const t = useT();
  const action = t(f.document_id ? 'compare.inspect' : 'compare.inspectMissing');
  const r = f.requirement;
  const rule = `${r.id} · v${r.version}`;
  return (
    <button className="finding-button" aria-haspopup="dialog" title={`${action} · ${rule}`} aria-describedby={'buyer-' + f.id} onClick={open}>
      <span hidden id={'buyer-' + f.id}>
        {buyer} · {r.title} · {rule} · {action}
      </span>
      <span className="mobile-buyer">{buyer}</span>
      <StatusBadge status={f.status} />
      {f.review && <span className="finding-reviewed">{t('dash.reviewed')}</span>}
      <ChevronRight className="result-chevron" size={16} aria-hidden="true" />
      {showRule && <span className="meta">{rule}</span>}
      {detail && <span className="reason">
        {detail
          .split(/(\d{4}-\d{2}-\d{2})/g)
          .map((part, i) => (i % 2 ? <time key={i}>{part}</time> : part))}
      </span>}
    </button>
  );
}
