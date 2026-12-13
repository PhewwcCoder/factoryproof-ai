import { verify } from './domain';
import { uid } from './store';
import { stamp } from '../lib/run';
import type { Evidence, Requirement, Buyer, Finding } from '../lib/types';

export function evaluate(selected: Requirement[], documents: Evidence[], reference: string, buyers: Buyer[]) {
  const findings: Finding[] = selected.map((requirement) => {
    const candidates = documents.filter((d) => d.facts.evidence_type === requirement.evidence_type);
    const evaluated = candidates.map((d) => ({ d, result: verify(requirement, d, reference) }));
    const priority = { SUPPORTED: 0, NEEDS_REVIEW: 1, INSUFFICIENT: 2, MISSING: 3 };
    evaluated.sort(
      (a, b) => priority[a.result.status] - priority[b.result.status] || a.d.id.localeCompare(b.d.id),
    );
    const best = evaluated[0];
    return {
      id: uid(),
      requirement,
      document_id: best?.d.id || null,
      document_name: best?.d.name || null,
      ...(best?.result || verify(requirement, undefined, reference)),
      review: null,
      retrieval: candidates.map((d) => ({
        document_id: d.id,
        score: 1,
        lexical_score: 1,
        semantic_score: 0,
      })),
    };
  });
  const types = new Set(selected.map((r) => r.evidence_type));
  return {
    reference_date: reference,
    findings,
    buyers: buyers.filter((b) => selected.some((r) => r.buyer_id === b.key)),
    records: documents.filter((d) => types.has(String(d.facts.evidence_type))).map(stamp),
  };
}
