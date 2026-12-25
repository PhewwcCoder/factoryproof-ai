import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { Brand } from '@/components/ui';
import { DrillComparison } from '@/components/drill-comparison';
import { DemoButton } from '@/components/demo-button';
import { LangToggle, T } from '@/lib/i18n';

export const metadata = {
  title: 'FactoryProof AI | Collect proof once. Answer every buyer.',
};

export default function Home() {
  return (
    <>
      <header className="public-nav landing-nav">
        <div className="wrap">
          <Brand />
          <nav aria-label="Main navigation">
            <Link href="/architecture">
              <T k="nav.architecture" />
            </Link>
            <Link href="/docs">
              <T k="nav.docs" />
            </Link>
            <LangToggle />
            <Link href="/login">
              <T k="nav.signin" /> <ArrowUpRight size={16} />
            </Link>
          </nav>
        </div>
      </header>
      <main id="main">
        <section className="landing-hero wrap" data-enter>
          <div className="intro">
            <span className="eyebrow">
              <T k="hero.eyebrow" />
            </span>
            <h1>
              <T k="hero.line1" />
              <br />
              <em>
                <T k="hero.line2" />
              </em>
            </h1>
            <p>
              <T k="hero.lead" />
            </p>
            <DemoButton>
              <T k="hero.cta" />
            </DemoButton>
            <small>
              <T k="hero.caption" />
            </small>
            <small className="lang-note">
              বাংলা · English — <T k="hero.formats" />
            </small>
          </div>
          <DrillComparison />
        </section>
      </main>
    </>
  );
}
