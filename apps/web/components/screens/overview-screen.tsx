'use client';
import { ChevronRight, Files, ListChecks, Users } from 'lucide-react';
import { useNum, useT } from '@/lib/i18n';
import { WorkspaceLink } from '../workspace-link';
import { useWorkspace } from '../workspace-context';
import { StatusChart } from '../status-chart';

export function CompanyRecords() {
  const { data } = useWorkspace();
  const t = useT(),
    n = useNum();
  const count = (state: string) => data.documents.filter((d) => d.processing_status === state).length;
  const formats = [...new Set(data.documents.map((d) => d.name.split('.').pop()!.toUpperCase()))].sort();
  return (
    <section className="company-records" aria-label={t('company.processing')}>
      <StatusChart
        title={t('company.processing')}
        unit={t('nav.evidence')}
        slices={[
          { label: t('company.ready'), count: count('ready'), color: 'var(--fill-supported)' },
          { label: t('company.pending'), count: count('processing'), color: 'var(--fill-needs_review)' },
          {
            label: t('status.NEEDS_REVIEW'),
            count: count('needs_review'),
            color: 'var(--fill-insufficient)',
          },
          { label: t('company.error'), count: count('error'), color: 'var(--fill-missing)' },
        ]}
      />
      <div className="company-stats">
        <div>
          <span>
            <Files size={17} />
            {t('dash.formats')}
          </span>
          <strong>{n(formats.length)}</strong>
          <small>{formats.join(' · ')}</small>
        </div>
        <WorkspaceLink href="/workspace/buyers">
          <span>
            <Users size={17} />
            {t('company.buyers')}
          </span>
          <strong>{n(data.buyers.length)}</strong>
          <ChevronRight size={17} />
        </WorkspaceLink>
        <WorkspaceLink href="/workspace/buyers">
          <span>
            <ListChecks size={17} />
            {t('company.rules')}
          </span>
          <strong>{n(data.requirements.length)}</strong>
          <ChevronRight size={17} />
        </WorkspaceLink>
      </div>
    </section>
  );
}
