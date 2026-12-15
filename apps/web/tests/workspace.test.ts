// @vitest-environment jsdom
import { createElement } from 'react';
import { act, renderHook } from '@testing-library/react';
import { it, expect, vi } from 'vitest';
import { WorkspaceProvider, useWorkspace } from '../components/workspace-context';
import type { Workspace } from '../lib/types';
const request = vi.hoisted(() => vi.fn());
vi.mock('../lib/api', () => ({ api: request }));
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
