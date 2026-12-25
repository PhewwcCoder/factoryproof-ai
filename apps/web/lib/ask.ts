import type { Citation, Status } from './types';

/** A pointer to an exact passage in one of the tenant's own records. */
export type Source = { document_id: string; document: string; citation: Citation };
export type AnswerItem = {
  title: string;
  detail: string;
  status?: Status;
  buyer?: string;
  source?: Source;
};
export type Answer = {
  /** records: computed from facts and rules · passages: AI answer from cited text · none: nothing found */
  mode: 'records' | 'passages' | 'none';
  lang: 'en' | 'bn';
  text: string;
  items: AnswerItem[];
  as_of: string;
  ai: AiUse;
};
/** What the model did for one answer. "usd" is an estimate from token counts. */
export type AiUse = {
  used: boolean;
  cached: boolean;
  neurons: number;
  usd?: number;
  model?: string;
  note?: 'busy' | 'unverified';
};
export const MAX_QUESTION = 400;
