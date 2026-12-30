import { uid } from './store';
import { processingFields } from './processing';
import type { Context } from 'hono';
import type { Bindings } from './http';
import buyers from '../../../datasets/public-demo/requirements/buyers.json';
import rules from '../../../datasets/public-demo/requirements/requirements.json';

// The public demonstration workspace: fictional buyers, transcribed rules and the evaluated evidence set.
// Files are served from public/demo/evidence and must match datasets/public-demo/evidence byte for byte.
export const demoBuyers = buyers;
export const demoRules = rules;
/** Added on request from public/demo/optional: an attendance record that conflicts on purpose with the fire drill log. */
export const demoConflictFile = '09_attendance_register.csv';
export const demoFiles = [
  '01_fire_drill_log.pdf',
  '02_safety_training_record.pdf',
  '03_electrical_inspection_certificate.pdf',
  '04_safety_committee_minutes.pdf',
  '05_boiler_inspection_certificate.md',
  '06_overtime_register.xlsx',
  '07_ppe_distribution_record.csv',
  '08_first_aid_inspection_bn.txt',
];

export async function demoAsset(c: Context<Bindings>, name: string, folder = 'evidence') {
  const response = await c.env.ASSETS.fetch(new Request(new URL(`/demo/${folder}/${name}`, c.req.url)));
  if (!response.ok) throw new Error('Synthetic asset missing');
  const content = await response.arrayBuffer();
  return {
    id: uid(),
    content,
    record: {
      name,
      size: content.byteLength,
      version: 1,
      synthetic: true,
      ...processingFields(),
      facts: {},
      citations: {},
      conflicts: [],
      pages: [],
    },
  };
}
