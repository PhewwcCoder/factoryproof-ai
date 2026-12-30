// @vitest-environment jsdom
import { createElement as h } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { WorkspaceProvider } from '../components/workspace-context';
import { WorkspaceShell } from '../components/workspace-shell';
import { Inspection } from '../components/inspection';
import type { Finding, Workspace } from '../lib/types';

vi.mock('next/navigation', () => ({ usePathname: () => '/workspace/evidence' }));
const file = {
  id: 'doc',
  name: 'log.txt',
  processing_status: 'processing',
  facts: {},
  citations: {},
  pages: [],
};
const ready = {
  ...file,
  processing_status: 'ready',
  revision: 'v2',
  pages: [{ page: 1, text: 'New page text' }],
};
const workspace = (doc: typeof file | typeof ready) =>
  ({
    buyers: [],
    requirements: [],
    demo: true,
    documents: [doc],
    run: null,
  }) as unknown as Workspace;
const fetcher = vi.fn();
const reply = (data: unknown, status = 200) => Response.json(data, { status });
const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', fetcher.mockReset());
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value() {
      this.setAttribute('open', '');
    },
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

async function open(initial = workspace(file), finding?: Finding) {
  fetcher.mockImplementation(async () => reply(initial));
  const view = render(
    h(WorkspaceProvider, { initial }, h(WorkspaceShell, null, h('main', null, 'Saved workspace'))),
  );
  await advance(0);
  fetcher.mockClear();
  return async () => {
    await act(async () =>
      view.rerender(
        h(
          WorkspaceProvider,
          { initial },
          h(WorkspaceShell, null, h(Inspection, { documentId: 'doc', finding, onClose: () => {} })),
        ),
      ),
    );
  };
}

it('recovers a single failed status request without blocking or showing a notice', async () => {
  await open();
  fetcher.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(reply([file]));
  await advance(1200);
  expect(screen.queryByText(/Updates are delayed/)).toBeNull();
  expect(screen.getByText('Saved workspace')).toBeTruthy();
  await advance(2400);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(screen.getByText('Saved workspace')).toBeTruthy();
});

it('keeps polling after three failures, with a manual retry and recovery', async () => {
  await open();
  fetcher.mockImplementation(async () => reply({}, 503));
  await advance(1200 + 2400 + 4800);
  expect(screen.getByText(/Updates are delayed/)).toBeTruthy();
  expect(screen.getByText('Saved workspace')).toBeTruthy();
  await advance(5000);
  expect(fetcher).toHaveBeenCalledTimes(4);
  fetcher.mockResolvedValueOnce(reply([file]));
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  });
  expect(screen.queryByText(/Updates are delayed/)).toBeNull();
  expect(fetcher).toHaveBeenCalledTimes(5);
});

it('retries a failed workspace read after a successful status change', async () => {
  await open();
  fetcher
    .mockResolvedValueOnce(reply([ready]))
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(reply(workspace(ready)));
  await advance(1200);
  expect(screen.getByText('Saved workspace')).toBeTruthy();
  await advance(2400);
  await advance(10000);
  expect(fetcher.mock.calls.map((call) => call[0])).toEqual([
    '/api/documents/status',
    '/api/workspace',
    '/api/workspace',
  ]);
});

it('stops on a 401 and offers sign-in even after the tab becomes visible', async () => {
  await open();
  fetcher.mockResolvedValueOnce(reply({ detail: 'Expired' }, 401));
  await advance(1200);
  expect(screen.getByRole('link', { name: 'Sign in again' }).getAttribute('href')).toBe('/login');
  document.dispatchEvent(new Event('visibilitychange'));
  await advance(20000);
  expect(fetcher).toHaveBeenCalledOnce();
});

it('resolves a processing to ready race with a single summary refresh', async () => {
  const inspect = await open();
  fetcher
    .mockResolvedValueOnce(reply(ready))
    .mockResolvedValueOnce(reply(workspace(ready)))
    .mockResolvedValueOnce(reply(ready));
  await inspect();
  expect(screen.getByText('New page text')).toBeTruthy();
  expect(fetcher.mock.calls.map((call) => call[0])).toEqual([
    '/api/documents/doc',
    '/api/workspace',
    '/api/documents/doc',
  ]);
});

it('updates an open inspection when polling reports completed pages', async () => {
  const inspect = await open();
  fetcher
    .mockResolvedValueOnce(reply(file))
    .mockResolvedValueOnce(reply([ready]))
    .mockResolvedValueOnce(reply(workspace(ready)))
    .mockResolvedValueOnce(reply(ready));
  await inspect();
  expect(screen.queryByText('New page text')).toBeNull();
  await advance(1200);
  expect(screen.getByText('New page text')).toBeTruthy();
});

it('stops after one automatic retry, then recovers on manual retry', async () => {
  const inspect = await open(workspace({ ...ready, revision: 'v1' }));
  fetcher
    .mockResolvedValueOnce(reply(ready))
    .mockResolvedValueOnce(reply(workspace(ready)))
    .mockResolvedValueOnce(reply({ ...ready, revision: 'v3' }));
  await inspect();
  expect(screen.getAllByRole('alert')).toHaveLength(1);
  await advance(10000);
  expect(fetcher).toHaveBeenCalledTimes(3);
  fetcher
    .mockResolvedValueOnce(reply(ready))
    .mockResolvedValueOnce(reply(workspace(ready)))
    .mockResolvedValueOnce(reply(ready));
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  });
  expect(screen.getByText('New page text')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('keeps a saved citation visible but never highlights absent text after a revision change', async () => {
  const finding = {
    id: 'finding',
    status: 'SUPPORTED',
    document_id: 'doc',
    retrieval: [],
    requirement: { title: 'Drill', buyer_id:'buyer-a' },
    checks: [
      { status: 'SUPPORTED', rule: 'type', citation: { page: 1, quote: 'Saved quote', field: 'type' } },
    ],
  } as unknown as Finding;
  const initial = workspace(ready);
  initial.run = {
    id: 'run',
    findings: [finding],
    records: [{ id: 'doc', revision: 'v1' }],
  } as Workspace['run'];
  const inspect = await open(initial, finding);
  fetcher.mockResolvedValueOnce(reply(ready));
  await inspect();
  expect(screen.getByText(/source has changed since the comparison/)).toBeTruthy();
  expect(screen.getByText(/Saved quote/)).toBeTruthy();
  expect(screen.getByText('New page text')).toBeTruthy();
  expect(document.querySelector('mark')).toBeNull();
});
