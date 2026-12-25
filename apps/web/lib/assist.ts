import type { AiUse, Source } from './ask';
import type { Status } from './types';

/** Record names in English and Bangla, for screens and draft replies. */
export const TYPE_NAMES: Record<string, [string, string]> = {
  fire_drill: ['Fire drill record', 'অগ্নি মহড়ার রেকর্ড'],
  safety_training: ['Safety training record', 'নিরাপত্তা প্রশিক্ষণের রেকর্ড'],
  electrical_inspection: ['Electrical inspection certificate', 'বৈদ্যুতিক পরিদর্শন সনদ'],
  worker_committee: ['Safety committee minutes', 'নিরাপত্তা কমিটির সভার কার্যবিবরণী'],
  wage_register: ['Wage register', 'মজুরি রেজিস্টার'],
  boiler_inspection: ['Boiler inspection certificate', 'বয়লার পরিদর্শন সনদ'],
  overtime_register: ['Overtime register', 'ওভারটাইম রেজিস্টার'],
  ppe_distribution: ['PPE distribution record', 'পিপিই বিতরণের রেকর্ড'],
  first_aid: ['First aid box inspection', 'প্রাথমিক চিকিৎসা বাক্স পরিদর্শন'],
  fire_certificate: ['Fire licence', 'ফায়ার লাইসেন্স'],
  attendance_register: ['Daily attendance register', 'দৈনিক হাজিরা রেজিস্টার'],
};
export type Language = 'en' | 'bn';
export const typeTitle = (type: string, lang: Language) =>
  TYPE_NAMES[type]?.[lang === 'bn' ? 1 : 0] ?? type.replaceAll('_', ' ');

/** Two passages that appear to disagree. A person decides which one is right. */
export type Contradiction = {
  found_by: 'rule' | 'ai';
  kind: string;
  reason: string;
  a: Source;
  b: Source;
};
export type CrossCheck = {
  contradictions: Contradiction[];
  /** Records read in full or in part, and those left out because the text limit was reached. */
  read: number;
  partial: string[];
  skipped: string[];
  ai: AiUse;
};

export type RequestedRecord = {
  type: string | null;
  title: string;
  /** The buyer's own words. */
  asked: string;
  status?: Status;
  detail: string;
  next?: string;
  source?: Source;
};
export type BuyerRequest = {
  lang: Language;
  buyer: { key: string; name: string } | null;
  deadline: { date: string; quote: string; stated: boolean; days_left: number } | null;
  items: RequestedRecord[];
  /** Record types the message names but the AI did not list as requested. */
  mentioned: string[];
  reply: string;
  as_of: string;
  ai: AiUse;
};
export const MAX_REQUEST = 6000;
