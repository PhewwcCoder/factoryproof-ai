'use client';
import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { conditions } from '@/lib/run';
import { useWorkspace } from '@/components/workspace-context';
import type { Requirement } from '@/lib/types';

export function RuleEditor({
  rule,
  onClose,
  onSave,
  error,
}: {
  error: string;
  rule: Requirement;
  onClose: () => void;
  onSave: (r: Requirement) => Promise<void>;
}) {
  const [value, setValue] = useState(rule),
    [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const { data } = useWorkspace();
  const types = new Set(data.requirements.map((r) => r.evidence_type));
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog onClose={onClose} ref={ref} className="rule-editor" aria-labelledby="rule-title">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          await onSave(value);
          setBusy(false);
        }}
      >
        <div className="panel-title">
          <h2 id="rule-title">{rule.id === 'new' ? 'Add requirement' : 'Edit requirement'}</h2>
          <button
            type="button"
            className="icon-button"
            aria-label="Close rule editor"
            onClick={() => ref.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        <div className="rule-fields">
          {rule.id !== 'new' && (
            <div className="notice">
              <div>
                <strong>Original clause · Current version {rule.version}</strong>
                <p>{rule.original_text ?? rule.text}</p>
                <small>{rule.original_source ?? rule.source_reference}</small>
              </div>
            </div>
          )}
          <label>
            Requirement title
            <input
              required
              maxLength={200}
              value={value.title}
              onChange={(e) => setValue({ ...value, title: e.target.value })}
            />
          </label>
          <label>
            Requirement text
            <textarea
              required
              value={value.text}
              onChange={(e) => setValue({ ...value, text: e.target.value })}
            />
          </label>
          <h3>What to check</h3>
          <div className="form-grid">
            <label>
              Evidence type
              <input
                required
                list="evidence-types"
                maxLength={80}
                pattern="[A-Za-z _]+"
                title="Choose a type or enter a name using English letters and spaces."
                value={value.evidence_type.replaceAll('_', ' ')}
                onChange={(e) =>
                  setValue({
                    ...value,
                    evidence_type: e.target.value.toLowerCase().replaceAll(' ', '_'),
                  })
                }
              />
            </label>
            <label>
              Scope
              <input
                required
                value={value.scope}
                onChange={(e) => setValue({ ...value, scope: e.target.value })}
              />
            </label>
            <label>
              Required signatures (comma-separated)
              <input
                defaultValue={value.signatures.join(', ')}
                onChange={(e) =>
                  setValue({
                    ...value,
                    signatures: e.target.value
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
              />
            </label>
            <label>
              Checklist source
              <input
                required
                value={value.source_reference}
                onChange={(e) => setValue({ ...value, source_reference: e.target.value })}
              />
            </label>
          </div>
          <datalist id="evidence-types">
            {[...types].map((type) => (
              <option key={type} value={type.replaceAll('_', ' ')} />
            ))}
          </datalist>
          <h3>How recent must the record be?</h3>
          <div className="form-grid">
            <label>
              Date window (months)
              <input
                type="number"
                min={1}
                max={120}
                value={value.months || ''}
                onChange={(e) =>
                  setValue({
                    ...value,
                    months: e.target.value ? Number(e.target.value) : null,
                  })
                }
              />
            </label>
            <label>
              Date window (days)
              <input
                type="number"
                min={1}
                max={3650}
                value={value.days || ''}
                onChange={(e) =>
                  setValue({
                    ...value,
                    days: e.target.value ? Number(e.target.value) : null,
                  })
                }
              />
            </label>
          </div>
          <details open={!!(rule.period_start || rule.period_end)}>
            <summary>Specific reporting period</summary>
            <div className="form-grid">
              <label>
                Period start
                <input
                  type="date"
                  value={value.period_start || ''}
                  onChange={(e) => setValue({ ...value, period_start: e.target.value || null })}
                />
              </label>
              <label>
                Period end
                <input
                  type="date"
                  value={value.period_end || ''}
                  onChange={(e) => setValue({ ...value, period_end: e.target.value || null })}
                />
              </label>
            </div>
          </details>
          <details open={rule.minimum_frequency != null || rule.minimum_value != null}>
            <summary>Minimum frequency or value</summary>
            <div className="form-grid">
              <label>
                Minimum frequency
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={value.minimum_frequency ?? ''}
                  onChange={(e) =>
                    setValue({
                      ...value,
                      minimum_frequency: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                />
              </label>
              <label>
                Numeric threshold
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={value.minimum_value ?? ''}
                  onChange={(e) =>
                    setValue({
                      ...value,
                      minimum_value: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                />
              </label>
            </div>
          </details>
        </div>
        <div className="condition-preview" aria-live="polite">
          <strong>Checks to apply</strong>
          <p>{conditions(value)}</p>
        </div>
        <label className="buyer-choice">
          <input type="checkbox" name="confirmed" key={JSON.stringify(value)} required />I reviewed the
          wording against these conditions.
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="button primary" disabled={busy}>
          {busy ? 'Saving…' : 'Save requirement'}
        </button>
      </form>
    </dialog>
  );
}
