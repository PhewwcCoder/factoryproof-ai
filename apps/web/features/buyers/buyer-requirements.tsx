import { ChevronRight, Pencil, Plus } from 'lucide-react';
import { useNum, useT } from '@/lib/i18n';
import { conditions } from '@/lib/run';
import type { Requirement } from '@/lib/types';
import { Empty } from '@/components/ui';
import { useWorkspace } from '@/components/workspace-context';

function newRequirement(buyer_id: string): Requirement {
  return {
    id: 'new',
    buyer_id,
    title: '',
    text: '',
    evidence_type: '',
    months: 6,
    signatures: [],
    scope: 'entire_factory',
    mandatory_fields: ['event_date'],
    minimum_frequency: null,
    minimum_value: null,
    period_start: null,
    period_end: null,
    source_reference: 'User-defined checklist',
    version: 1,
  };
}

export function BuyerRequirements({
  buyerKey,
  select,
  canWrite,
  edit,
}: {
  buyerKey: string;
  select: (id: string) => void;
  canWrite: boolean;
  edit: (rule: Requirement) => void;
}) {
  const {
    data: { buyers, requirements },
  } = useWorkspace();
  const t = useT(),
    n = useNum();
  const buyer = buyers.find((b) => b.key === buyerKey) ?? buyers[0];
  if (!buyer)
    return (
      <Empty title="No buyers yet">
        {canWrite ? 'Add a buyer to start a checklist.' : 'No checklists are available.'}
      </Empty>
    );
  const rules = requirements.filter((r) => r.buyer_id === buyer.key);
  return (
    <div className="buyer-workspace">
      <div className="buyer-picker" role="group" aria-label={t('company.buyers')}>
        <h2>{t('company.buyers')}</h2>
        {buyers.map((b) => (
          <button key={b.key} aria-pressed={buyer.key === b.key} onClick={() => select(b.key)}>
            <span className="buyer-mark mini" aria-hidden="true">
              {b.initials}
            </span>
            {b.name}
            <small>{n(requirements.filter((r) => r.buyer_id === b.key).length)}</small>
          </button>
        ))}
        <select aria-label={t('company.buyers')} value={buyer.key} onChange={(e) => select(e.target.value)}>
          {buyers.map((b) => (
            <option key={b.key} value={b.key}>
              {b.name}
            </option>
          ))}
        </select>
      </div>
      <section className="table-panel buyer-checklist" key={buyer.key}>
        <div className="buyer-section-heading">
          <div>
            <h2>{buyer.name}</h2>
            <span className="meta">
              {buyer.fictional && 'Synthetic checklist · '}
              {n(rules.length)} {rules.length === 1 ? 'requirement' : 'requirements'}
            </span>
          </div>
          {canWrite && (
            <button className="button secondary" onClick={() => edit(newRequirement(buyer.key))}>
              <Plus size={16} /> Add requirement
            </button>
          )}
        </div>
        {!rules.length && (
          <Empty title="No requirements yet">
            {canWrite ? 'Add the first requirement for this buyer.' : 'This checklist is empty.'}
          </Empty>
        )}
        {rules.map((r) => (
          <div className="requirement-row" key={r.id}>
            <details>
              <summary>
                <ChevronRight size={17} aria-hidden="true" />
                <span>
                  <strong>{r.title}</strong>
                  <span>{r.text}</span>
                </span>
              </summary>
              <div className="rule-description">
                <strong>Checks</strong>
                <p>{conditions(r).replaceAll('_', ' ')}</p>
                <small>
                  {r.source_reference} · v{r.version}
                </small>
              </div>
            </details>
            {canWrite && (
              <button className="edit-rule" aria-label={`Edit rule for ${r.title}`} onClick={() => edit(r)}>
                <Pencil size={15} /> Edit
              </button>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
