import type { Evidence } from './types';

export const processingTimeout = 10 * 60 * 1000;
type Processing = Pick<Evidence, 'processing_status' | 'processing_since' | 'created_at'>;

export function retryAt(doc: Processing) {
  if (doc.processing_status !== 'processing') return 0;
  const start = Date.parse(doc.processing_since ?? doc.created_at);
  return Number.isFinite(start) ? start + processingTimeout : 0;
}
