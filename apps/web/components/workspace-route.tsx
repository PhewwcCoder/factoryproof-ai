'use client';
import { usePathname } from 'next/navigation';
import { WorkspaceView } from './workspace-view';

/** The address decides the screen, including after a move that skipped the server. */
export function WorkspaceRoute() {
  const screen = usePathname().split('/')[2] || 'overview';
  return <WorkspaceView key={screen} screen={screen} />;
}
