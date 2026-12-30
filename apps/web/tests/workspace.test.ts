// @vitest-environment jsdom
import { createElement } from 'react';
import { act, renderHook } from '@testing-library/react';
import { it, expect, vi } from 'vitest';
import { WorkspaceProvider, useWorkspace } from '../components/workspace-context';
import type { Workspace } from '../lib/types';
const request = vi.hoisted(() => vi.fn());
vi.mock('../lib/api', async (original) => ({ ...(await original<typeof import('../lib/api')>()), api: request }));
it('ignores a delayed poll across a mutation and locks after a failed refresh', async () => {
  vi.useFakeTimers();
  try {
    const initial = {
      name: 'Original',
      run: null,
      buyers: [],
      requirements: [],
      documents: [{ processing_status: 'processing' }],
    } as unknown as Workspace;
    const poll = Promise.withResolvers<Workspace>();
    request
      .mockReturnValueOnce(poll.promise)
      .mockResolvedValueOnce({ ...initial, name: 'Saved', documents: [] })
      .mockRejectedValueOnce(new Error('offline'));
    const { result, unmount } = renderHook(useWorkspace, {
      wrapper: ({ children }) => createElement(WorkspaceProvider, { initial }, children),
    });
    await act(async () => vi.advanceTimersByTimeAsync(1200).then(() => undefined));
    expect(request).toHaveBeenCalledTimes(1);
    await act(() => result.current.mutate('save', async () => {}));
    await act(async () => poll.resolve({ ...initial, name: 'Late' }));
    expect(result.current.data.name).toBe('Saved');
    await act(async () => {
      await expect(result.current.mutate('save', async () => {})).rejects.toThrow('Change saved');
    });
    expect(result.current.blocked).toBe(true);
    const duplicate = vi.fn();
    await expect(result.current.mutate('save', duplicate)).rejects.toThrow('Refresh');
    expect(duplicate).not.toHaveBeenCalled();
    unmount();
  } finally {
    vi.useRealTimers();
  }
});

it('backs off status requests, pauses while hidden and stops after the last document finishes', async () => {
  vi.useFakeTimers();
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  const doc = { id: 'file', processing_status: 'processing' };
  const initial = { buyers: [], requirements: [], documents: [doc], run: null } as unknown as Workspace;
  const ready = { ...doc, processing_status: 'ready', revision: 'new' };
  let complete = false;
  request.mockReset().mockImplementation(async (url: string) => {
    if (url === '/documents/status') return [complete ? ready : doc];
    return complete ? { ...initial, documents: [ready] } : { ...initial };
  });
  const { result, unmount } = renderHook(useWorkspace, {
    wrapper: ({ children }) => createElement(WorkspaceProvider, { initial }, children),
  });
  const advance = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  try {
    await advance(0);
    request.mockClear();
    for (const ms of [1200, 2400, 4800, 5000]) {
      await advance(ms - 1);
      expect(request).not.toHaveBeenCalled();
      await advance(1);
      expect(request).toHaveBeenCalledExactlyOnceWith('/documents/status');
      request.mockClear();
    }
    hidden.mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    await advance(15000);
    expect(request).not.toHaveBeenCalled();
    complete = true;
    hidden.mockReturnValue(false);
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(request.mock.calls.map((call) => call[0])).toEqual(['/documents/status', '/workspace']);
    expect(result.current.processing).toBe(false);
    await advance(20000);
    expect(request).toHaveBeenCalledTimes(2);
  } finally {
    unmount();
    hidden.mockRestore();
    vi.useRealTimers();
  }
});

it('refreshes failed uploads and only reuses a source while its revision matches', async () => {
  vi.useFakeTimers();
  const initial = { buyers: [], requirements: [], documents: [], run: null } as unknown as Workspace;
  const failed = { id: 'file', name: 'file.txt', revision: '1', processing_status: 'error' };
  const next = { ...initial, documents: [failed] };
  request.mockReset().mockResolvedValue(initial);
  const { result, unmount } = renderHook(useWorkspace, {
    wrapper: ({ children }) => createElement(WorkspaceProvider, { initial }, children),
  });
  try {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    request.mockResolvedValueOnce(next);
    await act(async () => {
      await expect(
        result.current.mutate('upload', async () => {
          throw new Error('queue failure');
        }),
      ).rejects.toThrow('queue failure');
    });
    const doc = result.current.data.documents[0];
    expect(doc.processing_status).toBe('error');
    request.mockClear().mockResolvedValueOnce({ ...doc, pages: [] });
    const signal = new AbortController().signal;
    await result.current.loadDocument(doc, signal);
    await result.current.loadDocument(doc, signal);
    expect(request).toHaveBeenCalledOnce();
    const fresh = { ...doc, revision: '2', processing_status: 'ready' };
    request.mockResolvedValueOnce({ ...fresh, pages: [{ page: 1, text: 'new' }] });
    expect((await result.current.loadDocument(fresh, signal)).pages[0].text).toBe('new');
    expect(request).toHaveBeenCalledTimes(2);
  } finally {
    unmount();
    vi.useRealTimers();
  }
});
