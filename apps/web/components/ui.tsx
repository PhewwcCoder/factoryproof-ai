import Link from 'next/link';
import { Check, CircleHelp, FileQuestion, TriangleAlert } from 'lucide-react';
import type { Status } from '@/lib/types';
export function Brand() {
  return (
    <Link href="/" className="brand" aria-label="FactoryProof home">
      <span className="brand-symbol">
        <svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path fill="currentColor" d="M2 3h28v6H9v6h10v6H9v8H2z" />
          <path stroke="currentColor" strokeWidth="4" d="m15 24 5 4 10-13" />
        </svg>
      </span>
      <span>
        FactoryProof<span className="brand-ai">AI</span>
      </span>
    </Link>
  );
}
const names: Record<Status, string> = {
  SUPPORTED: 'Supported',
  INSUFFICIENT: 'Insufficient',
  MISSING: 'Missing',
  NEEDS_REVIEW: 'Needs review',
};
const icons = {
  SUPPORTED: Check,
  INSUFFICIENT: TriangleAlert,
  MISSING: FileQuestion,
  NEEDS_REVIEW: CircleHelp,
};
export function StatusBadge({ status }: { status: Status }) {
  const Icon = icons[status];
  return (
    <span className={`status status-${status.toLowerCase()}`}>
      <Icon size={14} aria-hidden="true" />
      {names[status]}
    </span>
  );
}
export function Empty({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="empty">
      <FileQuestion size={30} />
      <h2>{title}</h2>
      <p>{children}</p>
    </div>
  );
}
