import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { DocumentSummary } from '@/lib/types';

type PageMatches = { key: string; ids: Set<string>; error?: boolean };

export function useDocumentSearch(documents: DocumentSummary[], query: string, filter: string) {
  const term = query.trim().toLowerCase();
  const terms = term.split(/\s+/);
  const [cache] = useState(() => new Map<string, Set<string>>());
  const [result, setResult] = useState<PageMatches>();
  const key = JSON.stringify([term, documents.map((d) => [d.id, d.revision, d.processing_status])]);
  useEffect(() => {
    if (!term) return;
    const controller = new AbortController();
    const timer = setTimeout(
      async () => {
        const hit = cache.get(key);
        if (hit) {
          setResult({ key, ids: hit });
          return;
        }
        try {
          const rows = await api<{ id: string; score: number }[]>('/search?q=' + encodeURIComponent(term), {
            signal: controller.signal,
          });
          if (controller.signal.aborted) return;
          const ids = new Set(rows.map((r) => r.id));
          if (cache.size >= 20) cache.delete(cache.keys().next().value!);
          cache.set(key, ids);
          setResult({ key, ids });
        } catch {
          if (!controller.signal.aborted) setResult({ key, ids: new Set(), error: true });
        }
      },
      cache.has(key) ? 0 : 250,
    );
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [key, term, cache]);
  const current = result?.key === key ? result : undefined;
  const matches = documents.filter((d) => {
    if (filter !== 'all' && filter !== d.processing_status) return false;
    if (!term || current?.ids.has(d.id)) return true;
    const name = d.name.toLowerCase();
    const type = String(d.facts.evidence_type ?? '')
      .replaceAll('_', ' ')
      .toLowerCase();
    return terms.some((word) => name.includes(word) || type.includes(word));
  });
  return { matches, searching: !!term && !current, searchFailed: current?.error };
}
