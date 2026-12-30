'use client';
import { DEMO_DATE } from '../lib/constants';
import { createContext, useContext, useState, useRef, useEffect, useCallback } from 'react';
import { api, ApiError } from '@/lib/api';
import type { DocumentStatus, Evidence, EvidenceMetadata, Workspace } from '@/lib/types';
import { savedBuyers } from '@/lib/run';
export class SourceChangedError extends Error {}

// True once this tab has shown a workspace. Set only in the browser.
let shown = false;
const Context = createContext<ReturnType<typeof useSessionState>>({} as never);
export function WorkspaceProvider({ initial, children }: { initial: Workspace; children?: React.ReactNode }) {
  const value = useSessionState(initial);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export const useWorkspace = () => useContext(Context);
function useSessionState(initial: Workspace) {
  const [data, setData] = useState(initial),
    [busy, setBusy] = useState(''),
    [blocked, setBlocked] = useState(false),
    [expired, setExpired] = useState(false),
    [failures, setFailures] = useState(0);
  const [selection, select] = useState<string[] | null>(
    initial.run ? savedBuyers(initial.run).map((b) => b.key) : null,
  );
  const [reference, setReference] = useState(initial.run?.reference_date ?? DEMO_DATE);
  const eligible = data.buyers.filter((b) => data.requirements.some((r) => r.buyer_id === b.key));
  const selectedBuyers = selection ?? eligible.map((b) => b.key);
  const pending = useRef(false),
    generation = useRef(0);
  const processing = data.documents.some((d) => d.processing_status === 'processing');
  // On a return visit even a workspace without pending documents may be stale.
  const needsWorkspace = useRef(shown);
  const retry = useRef<() => void>(() => {});
  const sessionExpired = useCallback((error: unknown) => {
    if (!(error instanceof ApiError && error.status === 401)) return false;
    setExpired(true);
    return true;
  }, []);
  const publish = useCallback((next: Workspace) => {
    needsWorkspace.current = false;
    setFailures(0);
    setData(next);
  }, []);
  const refresh = useCallback(async () => {
    const ticket = ++generation.current;
    try {
      const next = await api<Workspace>('/workspace');
      if (ticket === generation.current) publish(next);
    } catch (error) {
      if (ticket === generation.current) throw error;
    }
  }, [publish]);

  useEffect(() => {
    shown = true;
    if (busy || blocked || expired || (!processing && !needsWorkspace.current)) return;
    let delay = 1200;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    let active = false;
    function schedule(ms: number) {
      clearTimeout(timer);
      if (!stopped && !document.hidden) timer = setTimeout(poll, ms);
    }
    async function poll() {
      if (stopped || active || document.hidden || pending.current) return;
      active = true;
      const ticket = generation.current;
      try {
        if (!needsWorkspace.current) {
          const next = await api<DocumentStatus[]>('/documents/status');
          if (stopped || ticket !== generation.current || pending.current) return;
          needsWorkspace.current =
            next.length !== data.documents.length ||
            next.some((doc, i) => {
              const old = data.documents[i];
              return (
                doc.id !== old.id ||
                doc.revision !== old.revision ||
                doc.processing_status !== old.processing_status
              );
            });
        }
        if (needsWorkspace.current) {
          if (document.hidden) return;
          await refresh();
          // Keep polling even if the refresh reused the same document list.
          if (processing) schedule(1200);
          return;
        }
        setFailures(0);
      } catch (error) {
        // refresh() checks its own generation before propagating a failure.
        if (stopped || pending.current || (!needsWorkspace.current && ticket !== generation.current)) return;
        if (sessionExpired(error)) return;
        setFailures((count) => count + 1);
      } finally {
        active = false;
      }
      delay = Math.min(5000, delay * 2);
      schedule(delay);
    }
    function retryNow() {
      clearTimeout(timer);
      delay = 1200;
      void poll();
    }
    retry.current = retryNow;
    document.addEventListener('visibilitychange', retryNow);
    schedule(needsWorkspace.current ? 0 : delay);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', retryNow);
    };
  }, [data.documents, processing, refresh, busy, blocked, expired, sessionExpired]);

  // Only publish a reconciled workspace after validating the second source read.
  // Publishing each mismatched summary would start another inspection effect.
  const sources = useRef(new Map<string, Evidence>());
  const loadDocument = useCallback(
    async (doc: Pick<EvidenceMetadata, 'id' | 'revision' | 'processing_status'>, signal: AbortSignal) => {
      const cache = sources.current;
      const cached = cache.get(doc.id);
      const matches = (full: Evidence, expected: typeof doc) =>
        full.id === expected.id &&
        full.revision === expected.revision &&
        full.processing_status === expected.processing_status;
      if (cached && matches(cached, doc)) return cached;
      const read = () => api<Evidence>('/documents/' + encodeURIComponent(doc.id), { signal });
      const ticket = generation.current;
      try {
        let full = await read();
        signal.throwIfAborted();
        if (!matches(full, doc)) {
          const next = await api<Workspace>('/workspace', { signal });
          signal.throwIfAborted();
          const current = next.documents.find((d) => d.id === doc.id);
          if (!current) throw new Error('Document unavailable.');
          full = await read();
          signal.throwIfAborted();
          if (!matches(full, current)) throw new SourceChangedError();
          if (pending.current || ticket !== generation.current) throw new SourceChangedError();
          publish(next);
        }
        if (full.processing_status !== 'processing') {
          if (cache.size >= 8) cache.delete(cache.keys().next().value!);
          cache.set(doc.id, full);
        }
        return full;
      } catch (error) {
        if (!signal.aborted && ticket === generation.current) sessionExpired(error);
        throw error;
      }
    },
    [publish, sessionExpired],
  );
  async function mutate(name: string, fn: () => Promise<unknown>) {
    if (pending.current || blocked || expired) throw new Error('Refresh before making another change.');
    pending.current = true;
    generation.current++;
    setBusy(name);
    try {
      try {
        await fn();
      } catch (error) {
        if (sessionExpired(error)) throw error;
        // An upload may have been saved before queue delivery failed.
        if (name === 'upload' || name === 'sample') {
          await refresh().catch((error) => {
            if (!sessionExpired(error)) needsWorkspace.current = true;
          });
        }
        throw error;
      }
      try {
        await refresh();
      } catch (error) {
        if (sessionExpired(error)) throw error;
        setBlocked(true);
        throw new Error('Change saved. Reload the workspace before making another change.');
      }
    } finally {
      pending.current = false;
      setBusy('');
    }
  }
  return {
    data,
    loadDocument,
    mutate,
    busy: blocked || expired ? 'refresh' : busy,
    expired,
    updatesDelayed: failures >= 3,
    retryUpdates: () => retry.current(),
    blocked,
    selectedBuyers,
    select,
    reference,
    setReference,
    eligible,
    processing,
  };
}
