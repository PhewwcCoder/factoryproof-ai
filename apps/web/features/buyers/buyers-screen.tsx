'use client';
import type { ScreenProps } from '@/components/screen-props';
import { api } from '@/lib/api';
import type { Requirement } from '@/lib/types';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { BuyerRequirements } from './buyer-requirements';
import { RuleEditor } from './rule-editor';

export function BuyersScreen({ heading, canWrite, busy, action, error }: ScreenProps & { error: string }) {
  const [edit, setEdit] = useState<Requirement | null>(null),
    [adding, setAdding] = useState(false),
    [buyerKey, setBuyerKey] = useState(''),
    [buyerName, setBuyerName] = useState('');

  return (
    <>
      {heading(
        canWrite ? (
          <button className="button primary" onClick={() => setAdding(!adding)}>
            <Plus size={17} />
            Add buyer
          </button>
        ) : undefined,
      )}
      <>
        {adding && (
          <form
            className="inline-form"
            onSubmit={(e) => {
              e.preventDefault();
              void action(
                'buyer',
                async () => {
                  const buyer = await api<{ id: string }>('/buyers', {
                    method: 'POST',
                    body: JSON.stringify({ name: buyerName }),
                  });
                  setBuyerKey(buyer.id);
                  setAdding(false);
                  setBuyerName('');
                },
                'Buyer added.',
              );
            }}
          >
            <label>
              Buyer name
              <input
                required
                minLength={2}
                maxLength={120}
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
              />
            </label>
            <button className="button primary" disabled={!!busy}>
              Create buyer
            </button>
            <button type="button" className="button secondary" onClick={() => setAdding(false)}>
              Cancel
            </button>
          </form>
        )}
        <BuyerRequirements buyerKey={buyerKey} select={setBuyerKey} canWrite={canWrite} edit={setEdit} />
      </>
      {edit && (
        <RuleEditor
          error={error}
          rule={edit}
          onClose={() => setEdit(null)}
          onSave={async (value) => {
            await action(
              'rule',
              async () => {
                await api(`/requirements${value.id === 'new' ? '' : '/' + value.id}`, {
                  method: value.id === 'new' ? 'POST' : 'PUT',
                  body: JSON.stringify(value),
                });
                setEdit(null);
              },
              'Requirement saved. Run comparison to apply the updated conditions.',
            );
          }}
        />
      )}
    </>
  );
}
