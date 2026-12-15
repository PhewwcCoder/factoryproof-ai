import Link from 'next/link';
import { ArrowUpRight, FileText } from 'lucide-react';
import { Brand, StatusBadge } from '@/components/ui';
import { DemoButton } from '@/components/demo-button';
import { LangToggle, T } from '@/lib/i18n';
export default function Home() {
  return (
    <>
      <header className="public-nav">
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
          <article className="sample" aria-label="Synthetic example of two drill windows">
            <header>
              <span>Synthetic example</span>
              <span>As of 26 Dec 2026</span>
            </header>
            <div className="example-body">
              <a
                className="drill"
                href="/demo/evidence/01_fire_drill_log.pdf"
                target="_blank"
                rel="noreferrer"
              >
                <FileText size={26} />
                <div>
                  <h2>Fire drill record</h2>
                  <small>Production Unit A · 26 April 2026</small>
                </div>
                <ArrowUpRight size={18} />
              </a>
              <div className="timeline" aria-hidden="true">
                <div className="marker">26 Apr</div>
                <div className="rail">
                  <b>A</b>
                  <i />
                </div>
                <div className="rail">
                  <b>B</b>
                  <i />
                </div>
                <div className="axis">
                  <span>26 Dec ’25</span>
                  <span>26 Jun ’26</span>
                  <span>26 Dec ’26</span>
                </div>
              </div>
              <div className="verdict">
                <div>
                  <strong>Buyer A · 6 months</strong>
                  <p>The drill predates the 26 June cutoff.</p>
                </div>
                <StatusBadge status="INSUFFICIENT" />
              </div>
              <div className="verdict">
                <div>
                  <strong>Buyer B · 12 months</strong>
                  <p>The drill falls after 26 December 2025.</p>
                </div>
                <StatusBadge status="SUPPORTED" />
              </div>
            </div>
          </article>
        </section>
        <section className="workflow wrap">
          <h2>Try a rule change</h2>
          <p>
            Change Buyer A’s window to nine months and run the comparison again. Check which finding changes
            and which source stays the same.
          </p>
          <Link href="/docs#verification">
            How checks work <ArrowUpRight size={16} />
          </Link>
        </section>
      </main>
      <footer className="public-footer wrap">
        <span>FactoryProof AI · Evidence preparation only</span>
        <Link href="/docs#limitations">Scope and limitations</Link>
      </footer>
    </>
  );
}
