'use client';
import type { Inspect } from '@/components/screen-props';
import { Empty, StatusBadge } from '@/components/ui';
import { useWorkspace } from '@/components/workspace-context';
import type { Finding } from '@/lib/types';
import { ChevronRight, FileText } from 'lucide-react';
import { useState } from 'react';

type ReviewFilter = 'all' | 'pending' | 'reviewed';
export function ReviewsScreen({ findings, inspect }: { findings: Finding[]; inspect: Inspect }) {
  const { data } = useWorkspace();
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const pending = findings.filter((f) => !f.review).length;
  return (
    <>
      <div className="panel-toolbar standalone">
        <span>
          {pending} pending / {findings.length} findings
        </span>
        <label className="filter-label">
          Review status
          <select value={filter} onChange={(e) => setFilter(e.target.value as ReviewFilter)}>
            <option value="all">All findings</option>
            <option value="pending">Pending review</option>
            <option value="reviewed">Reviewed</option>
          </select>
        </label>
      </div>
      {((filter === 'pending' && !pending) || (filter === 'reviewed' && pending === findings.length)) && (
        <Empty title="No matching findings">Choose All findings to see the saved review queue.</Empty>
      )}
      <div className="table-panel">
        {findings
          .filter((f) => (filter === 'pending' ? !f.review : filter === 'reviewed' ? !!f.review : true))
          .map((f) => (
            <button className="review-row" key={f.id} onClick={() => inspect(f)}>
              <span className="file-icon">
                <FileText size={20} />
              </span>
              <span>
                <strong>{f.requirement.title}</strong>
                <small>
                  {data.buyers.find((b) => b.key === f.requirement.buyer_id)?.name} ·{' '}
                  {f.document_name || 'No document'}
                </small>
              </span>
              <StatusBadge status={f.status} />
              <span className="review-state">
                {f.review ? f.review.decision.replaceAll('_', ' ') : 'Awaiting review'}
              </span>
              <ChevronRight size={17} />
            </button>
          ))}
      </div>
    </>
  );
}
