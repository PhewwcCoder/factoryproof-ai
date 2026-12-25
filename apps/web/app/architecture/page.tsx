import Link from 'next/link';
import type { Metadata } from 'next';
import { Brand } from '@/components/ui';
import { LangToggle, T } from '@/lib/i18n';
import { FlowViewer } from '@/components/pipeline/flow-viewer';

export const metadata: Metadata = {
  title: 'FactoryProof AI | AI architecture',
  description:
    'FactoryProof AI architecture: multi-format ingestion, the FP-Extract fine-tuned extractor, quote verification and a deterministic rules engine.',
};

export default function Architecture() {
  return (
    <>
      <header className="public-nav architecture-nav">
        <div className="wrap">
          <Brand />
          <nav aria-label="Main navigation">
            <Link href="/">Home</Link>
            <Link href="/docs">
              <T k="nav.docs" />
            </Link>
            <LangToggle />
          </nav>
        </div>
      </header>
      <main id="main" className="architecture wrap">
        <FlowViewer />
      </main>
    </>
  );
}
