'use client';
import { createContext, useContext, useState, useRef, useEffect, useCallback } from 'react';
import { api } from '@/lib/api';
import type { Workspace } from '@/lib/types';
import { savedBuyers } from '@/lib/run';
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
    [blocked, setBlocked] = useState(false);
  const [selection, select] = useState<string[] | null>(
    initial.run ? savedBuyers(initial.run).map((b) => b.key) : null,
  );
  const [reference, setReference] = useState(initial.run?.reference_date ?? '2026-12-26');
  const eligible = data.buyers.filter((b) => data.requirements.some((r) => r.buyer_id === b.key));
  const selectedBuyers = selection ?? eligible.map((b) => b.key);
  const pending = useRef(false),
    generation = useRef(0);
  const processing = data.documents.some((d) => d.processing_status === 'processing');
  const refresh = useCallback(async () => {
    const ticket = ++generation.current;
    try {
      const next = await api<Workspace>('/workspace');
      if (ticket === generation.current) setData(next);
    } catch (error) {
      if (ticket === generation.current) throw error;
    }
  }, []);
  // Coming back from another page can reuse what the server sent earlier, so ask for the saved state again.
  useEffect(() => {
    const timer = shown ? setTimeout(() => void refresh().catch(() => setBlocked(true))) : undefined;
    shown = true;
    return () => clearTimeout(timer);
  }, [refresh]);
  useEffect(() => {
    if (!processing || busy || blocked) return;
    const timer = setTimeout(() => {
      if (!pending.current) void refresh().catch(() => setBlocked(true));
    }, 1200);
    return () => clearTimeout(timer);
  }, [data, processing, refresh, busy, blocked]);
  async function mutate(name: string, fn: () => Promise<unknown>) {
    if (pending.current || blocked) throw new Error('Refresh before making another change.');
    pending.current = true;
    generation.current++;
    setBusy(name);
    try {
      await fn();
      try {
        await refresh();
      } catch {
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
    mutate,
    busy: blocked ? 'refresh' : busy,
    blocked,
    selectedBuyers,
    select,
    reference,
    setReference,
    eligible,
    processing,
  };
}
