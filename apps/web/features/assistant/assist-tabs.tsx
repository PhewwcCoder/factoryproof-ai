'use client';
import { WorkspaceLink } from '@/components/workspace-link';
import { useT } from '@/lib/i18n';

const tabs = ['ask', 'request', 'conflicts'] as const;
export const assistScreens: string[] = [...tabs];
export function AssistTabs({ screen }: { screen: string }) {
  const t = useT();
  return (
    <nav className="assist-tabs" aria-label={t('tab.label')}>
      {tabs.map((tab) => (
        <WorkspaceLink key={tab} href={`/workspace/${tab}`} aria-current={screen === tab ? 'page' : undefined}>
          {t(`tab.${tab}`)}
        </WorkspaceLink>
      ))}
    </nav>
  );
}
