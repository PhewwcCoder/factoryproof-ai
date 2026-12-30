'use client';
import { ChevronRight, ListChecks, Users } from 'lucide-react';
import { fileFormats } from './file-formats';
import { useNum, useT } from '@/lib/i18n';
import { WorkspaceLink } from '@/components/workspace-link';
import { useWorkspace } from '@/components/workspace-context';
import { StatusChart } from '@/components/status-chart';

export function CompanyRecords() {
  const { data } = useWorkspace();
  const t = useT(),
    n = useNum();
  const count = (state: string) => data.documents.filter((d) => d.processing_status === state).length;
  return (
    <section className="company-records" aria-label={t('company.processing')}>
      <StatusChart
        title={t('company.processing')}
        unit={t('nav.evidence')}
        slices={[
          { label: t('company.ready'), count: count('ready'), color: 'var(--fill-supported)' },
          { label: t('company.pending'), count: count('processing'), color: 'var(--fill-needs_review)' },
          {
            label: t('company.needsReview'),
            count: count('needs_review'),
            color: 'var(--fill-insufficient)',
          },
          { label: t('company.error'), count: count('error'), color: 'var(--fill-missing)' },
        ]}
      />
      <div className="company-stats">
        <div className="supported-formats">
          <h3 id="supported-formats">{t('dash.formats')}</h3>
          <ul aria-labelledby="supported-formats">
            {fileFormats.map(({ label, Icon }) => (
              <li key={label} data-format={label}>
                <Icon size={17} aria-hidden="true" />
                {label}
              </li>
            ))}
          </ul>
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
