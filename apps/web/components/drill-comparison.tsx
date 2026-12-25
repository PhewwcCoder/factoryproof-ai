'use client';

import { ArrowUpRight, CircleCheck, ClipboardList, FileText, Pause, Play, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLang } from '@/lib/i18n';
import styles from './drill-comparison.module.css';

const copy = {
  en: {
    sample: 'Synthetic example · As of 26 Dec 2026',
    record: 'Fire drill log',
    date: '26 Apr 2026',
    source: 'Open fire drill record, Production Unit A, 26 April 2026 (PDF)',
    rules: 'Rules',
    buyers: ['Buyer A', 'Buyer B'],
    windows: ['6 months', '12 months'],
    dates: ['Cutoff 26 Jun 2026', 'Cutoff 26 Dec 2025'],
    outcomes: ['Insufficient', 'Supported'],
    pause: 'Pause animation',
    play: 'Resume animation',
  },
  bn: {
    sample: 'কৃত্রিম উদাহরণ · ২৬ ডিসেম্বর ২০২৬ অনুযায়ী',
    record: 'অগ্নি মহড়া',
    date: '২৬ এপ্রিল ২০২৬',
    source: 'অগ্নি মহড়ার নথি খুলুন, উৎপাদন ইউনিট এ, ২৬ এপ্রিল ২০২৬ (পিডিএফ)',
    rules: 'শর্ত',
    buyers: ['ক্রেতা এ', 'ক্রেতা বি'],
    windows: ['৬ মাস', '১২ মাস'],
    dates: ['সীমা ২৬ জুন ২০২৬', 'সীমা ২৬ ডিসেম্বর ২০২৫'],
    outcomes: ['অপর্যাপ্ত', 'সমর্থিত'],
    pause: 'অ্যানিমেশন থামান',
    play: 'অ্যানিমেশন চালান',
  },
};

// The three source paths meet at the brand mark. The two cutoffs are independent.
function Connections() {
  return (
    <svg className={styles.paths} viewBox="0 0 600 354" fill="none" aria-hidden="true">
      <defs>
        <path id="rule-a" d="M106 180V237Q106 268 137 268H300" />
        <path id="rule-b" d="M494 180V237Q494 268 463 268H300" />
        <path id="log-date" d="M300 170V268" />
        <path id="result-a" d="M300 268V294Q300 318 276 318H174Q150 318 150 342V346" />
        <path id="result-b" d="M300 268V294Q300 318 324 318H426Q450 318 450 342V346" />
      </defs>
      {['rule-a', 'rule-b', 'log-date', 'result-a', 'result-b'].map((id) => (
        <g key={id} className={id.startsWith('rule') ? styles.incoming : undefined}>
          <use href={'#' + id} stroke="#acc4b9" strokeWidth="1.6" />
          <use href={'#' + id} className={id.startsWith('result') ? styles.output : styles.input} />
        </g>
      ))}
      <circle cx="150" cy="346" r="4" fill="#bd8022" />
      <circle cx="450" cy="346" r="4" fill="var(--teal)" />
    </svg>
  );
}

export function DrillComparison() {
  const { lang } = useLang();
  const text = copy[lang];
  const scene = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.2 });
    observer.observe(scene.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <figure ref={scene} className={styles.scene} data-running={visible && !paused}>
      <div className={styles.diagram}>
        <Connections />
        {text.buyers.map((buyer, i) => (
          <div key={i} className={`${styles.sheet} ${i ? styles.right : styles.left}`} aria-hidden="true">
            <div className={styles.kind}><ClipboardList /> {text.rules}</div>
            <strong>{buyer}</strong>
            <span>{text.windows[i]}</span>
            <svg className={styles.print} viewBox="0 0 112 37" fill="none">
              <path d="M1 2h9v9H1zM1 23h9v9H1z" stroke="#97b6a9" strokeWidth="1.6" />
              <path d="M19 4H110M19 12H79M19 25H96M19 33H64" stroke="#d5dfda" strokeWidth="4" />
            </svg>
          </div>
        ))}
        <a className={`${styles.sheet} ${styles.log}`} href="/demo/evidence/01_fire_drill_log.pdf"
          target="_blank" rel="noreferrer" aria-label={text.source}>
          <div className={styles.kind}><FileText /> PDF <ArrowUpRight /></div>
          <strong>{text.record}</strong>
          <span>{text.date}</span>
          <svg className={styles.print} viewBox="0 0 126 48" fill="none" aria-hidden="true">
            <path d="M0 3H126M0 12H87M0 36H50M0 44H32" stroke="#d5dfda" strokeWidth="4" />
            <path d="M60 43C74 36 94 13 83 19S64 57 87 35Q95 26 89 40Q100 29 99 38L114 34M69 47L122 40"
              stroke="var(--teal)" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </a>
        <div className={styles.hub} aria-hidden="true">
          <svg viewBox="0 0 32 32" fill="currentColor">
            <path d="M2 3h28v6H9v6h10v6H9v8H2z" />
            <path stroke="currentColor" strokeWidth="4" fill="none" d="m15 24 5 4 10-13" />
          </svg>
        </div>
      </div>
      <div className={styles.decisions}>
        {text.buyers.map((buyer, i) => (
          <div key={i}>
            <strong>{buyer} · {text.windows[i]}</strong>
            <small>{text.dates[i]}</small>
            <div className={styles.outcome}>
              {i ? <CircleCheck aria-hidden="true" /> : <TriangleAlert aria-hidden="true" />}
              {text.outcomes[i]}
            </div>
          </div>
        ))}
      </div>
      <figcaption>
        {text.sample}
        <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? text.play : text.pause}>
          {paused ? <Play size={15} /> : <Pause size={15} />}
        </button>
      </figcaption>
    </figure>
  );
}
