export type Status = 'SUPPORTED' | 'INSUFFICIENT' | 'MISSING' | 'NEEDS_REVIEW';
export type Citation = { page: number; quote: string; field: string };
export type Evidence = {
  id: string;
  name: string;
  size: number;
  version: number;
  synthetic: boolean;
  revision?: string;
  processing_status: string;
  processing_since?: string;
  processing_id?: string;
  facts: Record<string, string | number | string[]>;
  citations: Record<string, Citation>;
  pages: { page: number; text: string }[];
  conflicts: string[];
  message?: string;
  extraction_method?: string;
  created_at: string;
};
export type EvidenceMetadata = Omit<Evidence, 'pages' | 'processing_id'>;
export type DocumentSummary = EvidenceMetadata & { page_count: number };
export type DocumentStatus = Pick<Evidence, 'id' | 'processing_status' | 'revision'>;
export type Requirement = {
  id: string;
  buyer_id: string;
  original_text?: string;
  original_source?: string;
  title: string;
  text: string;
  evidence_type: string;
  months: number | null;
  days?: number | null;
  signatures: string[];
  scope: string;
  minimum_frequency: number | null;
  minimum_value: number | null;
  mandatory_fields: string[];
  period_start: string | null;
  period_end: string | null;
  source_reference: string;
  version: number;
};
export type Finding = {
  id: string;
  status: Status;
  requirement: Requirement;
  document_id: string | null;
  document_name: string | null;
  checks: { rule: string; field?: string; status: Status; reason: string; citation: Citation | null }[];
  review: null | { decision: string; note: string; reviewer: string; at: string };
  retrieval: { document_id: string; score: number; lexical_score: number; semantic_score: number }[];
};
export type Buyer = { id: string; key: string; name: string; initials: string; fictional: boolean };
export type RecordStamp = Pick<
  Evidence,
  'id' | 'name' | 'version' | 'revision' | 'processing_status' | 'extraction_method'
>;
export type Run = {
  id: string;
  reference_date: string;
  findings: Finding[];
  created_at: string;
  buyers?: Buyer[];
  records?: RecordStamp[];
};
export type Workspace = {
  name: string;
  demo: boolean;
  role: string;
  user: string;
  buyers: Buyer[];
  requirements: Requirement[];
  documents: DocumentSummary[];
  run: null | Run;
  audit: { id: string; action: string; created_at: string }[];
};
