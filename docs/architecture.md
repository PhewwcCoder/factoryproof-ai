# Cloudflare-first, free-only MVP

Next.js App Router runs through vinext on Workers; Hono routes share the same Worker. D1 stores tenants, sessions, versioned records, audit entries, rate counters and bounded original-document BLOBs. Queues handles PDF extraction. Hourly cleanup cascades deletion of expired demo tenants.

The final free-only instruction supersedes the earlier R2 preference. No R2 subscription or paid plan is activated. Private sources are limited to 1 MB, 100 pages, and 100 documents per tenant. Public trial creation is capped at 100/day globally; provider quotas fail rather than upgrade billing.

Pure domain rules: apps/web/server/domain.ts. Extraction: extraction.ts. Original storage: documents.ts. Persistence: store.ts. These boundaries permit future R2, PostgreSQL/pgvector, hosted models and Python workers without frontend changes. services/api retains the earlier Python reference implementation and is not deployed.

Pipeline: validated upload -> private original -> queued extraction -> actual page text -> source-cited facts -> type-filtered candidates -> deterministic checks of every candidate -> versioned findings -> review -> report. Type matching never establishes support. Unsupported extraction, ambiguous facts and conflicts require review.

The public demonstration uses four supplied PDFs and two fictional buyer checklists transcribed from the contact sheet. Assessment date: 2026-12-26. No evaluation CSV is imported by application code. Isolated sessions prevent visitor data mixing. Reset revokes the old session and creates a new tenant. Public uploads are disabled; private uploads require a provisioned account.

## Saved comparisons

The Worker filters candidates by type, then evaluates every matching document. It ranks the resulting statuses and breaks ties by document ID. The run payload embeds selected rules, buyer identities and applicable record stamps. Each extraction writes a new revision. Existing runs remain readable without a migration. The browser treats missing snapshots as historical and compares live inputs with saved versions in `lib/run.ts`. A document contributes to reuse only with support for two distinct buyers.

Rule writes use a tenant-scoped version guard and a batch that preserves history. Reviews update only the matching finding within the tenant and run. Reports use the requested subset of saved findings and reject reviewed exports if any included decision lacks approval. The original-file endpoint checks the active tenant again.

## Collection projection

Given one tenant-authorized run, `apps/web/lib/collection.ts` visits each non-supported atomic check. Its identity is the saved finding ID and original check index within that run. The projection never interprets reason prose or writes a review. It uses the structured rule, status, field or sign-off role, exact scope, assessment date, type, periods, thresholds, required fields and applicable record identity.

A complete reporting interval can identify a missing register. A validity request requires the same source record. Event-specific requests require an identified record and a supported event date citation. Unknown identity and unresolved evidence keep separate origins. Requests sort by distinct buyer count, then their deterministic key. Each link selects the precise check in the inspection dialog. The report endpoint filters by buyer before grouping and applies the same approval gate to the scoped findings. There is no task store, optimization claim or cross-document inference.
