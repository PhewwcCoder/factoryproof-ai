import { ChevronRight } from 'lucide-react';
import type { Buyer, Finding } from '@/lib/types';
import type { RequestItem } from '@/lib/collection';
import { Empty } from './ui';

function RequestReasons({ origins }: Pick<RequestItem, 'origins'>) {
  const checks = origins.map(({ finding, index }) => finding.checks[index]);
  // Requests are grouped by rule. A missing record is already explained by the request.
  const rule = checks[0]?.rule;
  if (rule === 'evidence') return null;
  return [...new Set(checks.map((check) => check.reason))].map((reason) =>
    rule === 'expiry' ? (
      <strong className="collection-validity" key={reason}>
        {reason}
      </strong>
    ) : (
      <small key={reason}>{reason}</small>
    ),
  );
}

export function CollectionList({
  items,
  buyers,
  inspect,
}: {
  items: RequestItem[];
  buyers: Buyer[];
  inspect: (f: Finding, index: number) => void;
}) {
  if (!items.length)
    return (
      <Empty title="No records to collect">
        All checks in this saved run have support. Review the findings before export.
      </Empty>
    );
  const count = items.reduce((sum, item) => sum + item.origins.length, 0);
  return (
    <section className="collection" aria-label="What to collect">
      <header>
        <h2>
          {items.length} request{items.length === 1 ? '' : 's'} · {count} affected check
          {count === 1 ? '' : 's'}
        </h2>
        <p>Open a buyer check to see why. Rerun after collecting evidence.</p>
      </header>
      {items.map((item) => (
        <article key={item.key} className="collection-row">
          <div>
            <small>{item.action}</small>
            <h3>{item.title}</h3>
            <strong>{item.period}</strong>
          </div>
          <div>
            <p>{item.next}</p>
            <RequestReasons origins={item.origins} />
          </div>
          <div>
            {item.origins.map(({ finding: f, index }) => (
              <button key={f.id + '-' + index} onClick={() => inspect(f, index)}>
                <span>
                  {buyers.find((b) => b.key === f.requirement.buyer_id)?.name ?? f.requirement.buyer_id}
                  <small>
                    {f.requirement.id} · v{f.requirement.version} · Check {index + 1}
                  </small>
                </span>
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        </article>
      ))}
    </section>
  );
}
