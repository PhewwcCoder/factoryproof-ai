// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useDocumentSearch } from '../features/documents/use-document-search';
import type { DocumentSummary } from '../lib/types';

const request = vi.hoisted(() => vi.fn());
vi.mock('../lib/api', () => ({ api: request }));

it('matches metadata immediately, cancels stale passage queries, caches and respects filters', async () => {
  vi.useFakeTimers();
  const docs = [
    { id: '1', name: 'fire.pdf', facts: {}, processing_status: 'ready' },
    { id: '2', name: 'log.txt', facts: { evidence_type: 'inspection_record' }, processing_status: 'error' },
  ] as DocumentSummary[];
  const pending = Promise.withResolvers<{ id: string }[]>();
  request.mockReturnValueOnce(pending.promise).mockResolvedValue([{ id: '2' }]);
  const { result, rerender, unmount } = renderHook(({ q, filter }) => useDocumentSearch(docs, q, filter), {
    initialProps: { q: 'fire inspection', filter: 'all' },
  });
  const advance = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  try {
    expect(result.current.matches).toHaveLength(2);
    await advance(249);
    expect(request).not.toHaveBeenCalled();
    await advance(1);
    rerender({ q: 'passage', filter: 'ready' });
    expect(request.mock.calls[0][1].signal.aborted).toBe(true);
    await advance(250);
    expect(result.current.matches).toHaveLength(0);
    rerender({ q: 'passage', filter: 'all' });
    await act(async () => pending.resolve([{ id: '1' }]));
    expect(result.current.matches).toEqual([docs[1]]);
    rerender({ q: '', filter: 'all' });
    rerender({ q: 'passage', filter: 'all' });
    await advance(300);
    expect(result.current.matches).toEqual([docs[1]]);
    expect(request).toHaveBeenCalledTimes(2);
  } finally {
    unmount();
    vi.useRealTimers();
  }
});
