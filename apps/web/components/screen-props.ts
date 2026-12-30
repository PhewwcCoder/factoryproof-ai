import type { ReactNode } from 'react';
import type { Finding } from '@/lib/types';

export type Inspect = (finding: Finding, checkIndex?: number) => void;
export type ScreenProps = {
  heading: (actions?: ReactNode) => ReactNode;
  action: (name: string, fn: () => Promise<unknown>, success?: string) => Promise<void>;
  busy: string;
  canWrite: boolean;
};
