'use client';
import { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from 'react';

// English is the server-rendered default; the reader's choice is restored after hydration.
export type Lang = 'en' | 'bn';
const strings = {
  'nav.overview': ['Overview', 'সংক্ষিপ্ত চিত্র'],
  'nav.evidence': ['Evidence vault', 'প্রমাণ ভাণ্ডার'],
  'nav.buyers': ['Buyer requirements', 'ক্রেতার শর্তাবলি'],
  'nav.compare': ['Cross-buyer comparison', 'ক্রেতাভিত্তিক তুলনা'],
  'nav.reviews': ['Human review', 'মানব পর্যালোচনা'],
  'nav.reports': ['Reports', 'প্রতিবেদন'],
  'title.overview': ['Workspace overview', 'কর্মক্ষেত্রের সংক্ষিপ্ত চিত্র'],
  'title.evidence': ['Evidence vault', 'প্রমাণ ভাণ্ডার'],
  'title.buyers': ['Buyer requirements', 'ক্রেতার শর্তাবলি'],
  'title.compare': ['Cross-buyer comparison', 'ক্রেতাভিত্তিক তুলনা'],
  'title.reviews': ['Human review', 'মানব পর্যালোচনা'],
  'title.reports': ['Evidence reports', 'প্রমাণ প্রতিবেদন'],
  'nav.docs': ['Documentation', 'নির্দেশিকা'],
  'nav.architecture': ['AI architecture', 'এআই কাঠামো'],
  'nav.signin': ['Sign in', 'সাইন ইন'],
  'hero.eyebrow': ['Factory evidence review', 'কারখানার প্রমাণ পর্যালোচনা'],
  'hero.line1': ['One fire drill.', 'একটি অগ্নি মহড়া।'],
  'hero.line2': ['Two buyer decisions.', 'দুই ক্রেতার দুই সিদ্ধান্ত।'],
  'hero.lead': [
    'Compare factory records against each buyer’s rules. Open the exact passage behind a finding and see what your team still needs to collect.',
    'প্রতিটি ক্রেতার নিয়মের সঙ্গে কারখানার নথি মিলিয়ে দেখুন। প্রতিটি সিদ্ধান্তের পেছনের হুবহু অংশটি খুলুন, আর দেখুন আপনার দলের আর কী সংগ্রহ করা বাকি।',
  ],
  'hero.cta': ['Try with Sample Documents', 'নমুনা নথি দিয়ে চেষ্টা করুন'],
  'hero.caption': [
    '8 synthetic records · PDF, Excel, CSV, Markdown, text · 3 fictional buyers · No account needed',
    '৮টি সিনথেটিক নথি · পিডিএফ, এক্সেল, সিএসভি, মার্কডাউন, টেক্সট · ৩ কাল্পনিক ক্রেতা · অ্যাকাউন্ট লাগবে না',
  ],
  'hero.formats': ['Reads Bangla and English records', 'বাংলা ও ইংরেজি দুই ভাষার নথিই পড়ে'],
  'dash.title': ['Readiness intelligence', 'প্রস্তুতি বিশ্লেষণ'],
  'dash.score': ['Evidence Readiness Score', 'প্রমাণ প্রস্তুতি স্কোর'],
  'dash.scoreNote': [
    'Share of buyer checks your evidence supports today, with partial credit for open questions. Not a compliance rating.',
    'আজকের প্রমাণে ক্রেতাদের কত শতাংশ শর্ত সমর্থিত, অমীমাংসিত প্রশ্নে আংশিক নম্বরসহ। এটি কমপ্লায়েন্স সনদ নয়।',
  ],
  'dash.checks': ['Buyer checks run', 'যাচাই করা শর্ত'],
  'dash.buyers': ['buyers', 'ক্রেতা'],
  'dash.supported': ['Supported', 'সমর্থিত'],
  'dash.requests': ['Records to collect', 'সংগ্রহ করতে হবে'],
  'dash.requestsNote': ['requests cover', 'টি অনুরোধে'],
  'dash.affected': ['open checks', 'টি খোলা শর্ত'],
  'dash.reused': ['Reused across buyers', 'একাধিক ক্রেতার জন্য পুনর্ব্যবহৃত'],
  'dash.reusedNote': ['records satisfy more than one buyer', 'টি নথি একাধিক ক্রেতার শর্ত পূরণ করে'],
  'dash.expiry': ['Certificates expired / due', 'মেয়াদোত্তীর্ণ / শিগগির শেষ'],
  'dash.dueSoon': ['due ≤ 90 days', '৯০ দিনের মধ্যে'],
  'dash.asOf': ['Assessment date', 'মূল্যায়নের তারিখ'],
  'dash.grounded': ['Source-linked findings', 'উৎস-সংযুক্ত সিদ্ধান্ত'],
  'dash.groundedNote': ['cite an exact page passage', 'হুবহু পৃষ্ঠা-অংশ উদ্ধৃত করে'],
  'dash.reviewed': ['Human-approved', 'মানব-অনুমোদিত'],
  'dash.byBuyer': ['Readiness by buyer', 'ক্রেতাভিত্তিক প্রস্তুতি'],
  'dash.matrix': ['Requirement × buyer matrix', 'শর্ত × ক্রেতা ছক'],
  'dash.matrixNote': ['Select a cell to open its source.', 'উৎস দেখতে যেকোনো ঘরে চাপুন।'],
  'dash.timeline': ['Certificate validity', 'সনদের মেয়াদ'],
  'dash.timelineNote': [
    'Bars run from issue date to expiry. The line marks the assessment date.',
    'দাগটি মূল্যায়নের তারিখ; বার দেখায় ইস্যু থেকে মেয়াদ শেষ।',
  ],
  'dash.noExpiry': ['No records with an expiry date yet.', 'এখনও মেয়াদসহ কোনো নথি নেই।'],
  'dash.expired': ['expired', 'মেয়াদোত্তীর্ণ'],
  'dash.daysLeft': ['days left', 'দিন বাকি'],
  'dash.daysAgo': ['days ago', 'দিন আগে'],
  'dash.how': ['How the score works', 'স্কোর যেভাবে হিসাব হয়'],
  'dash.formats': ['File formats read', 'পড়া ফাইলের ধরন'],
  'dash.bangla': ['Bangla records', 'বাংলা নথি'],
  'dash.none': ['No rule', 'শর্ত নেই'],
  'dash.requirement': ['Requirement', 'শর্ত'],
  'status.SUPPORTED': ['Supported', 'সমর্থিত'],
  'status.INSUFFICIENT': ['Insufficient', 'অপর্যাপ্ত'],
  'status.MISSING': ['Missing', 'অনুপস্থিত'],
  'status.NEEDS_REVIEW': ['Needs review', 'পর্যালোচনা দরকার'],
  'band.Audit-ready': ['Audit-ready', 'অডিট-প্রস্তুত'],
  'band.Nearly ready': ['Nearly ready', 'প্রায় প্রস্তুত'],
  'band.Gaps to close': ['Gaps to close', 'ঘাটতি পূরণ বাকি'],
  'band.At risk': ['At risk', 'ঝুঁকিতে'],
  'lang.switch': ['বাংলা', 'English'],
  'lang.label': ['Switch language to Bangla', 'ভাষা ইংরেজিতে বদলান'],
} satisfies Record<string, [string, string]>;
export type Key = keyof typeof strings;

const Context = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: 'en', setLang: () => {} });
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}
const readLang = (): Lang => (localStorage.getItem('fp_lang') === 'bn' ? 'bn' : 'en');
export function LangProvider({ children }: { children: React.ReactNode }) {
  const lang = useSyncExternalStore(subscribe, readLang, () => 'en' as Lang);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const setLang = useCallback((l: Lang) => {
    localStorage.setItem('fp_lang', l);
    listeners.forEach((listener) => listener());
  }, []);
  return <Context.Provider value={{ lang, setLang }}>{children}</Context.Provider>;
}
export function useT() {
  const { lang } = useContext(Context);
  return useCallback((key: Key) => strings[key][lang === 'bn' ? 1 : 0], [lang]);
}
export const useLang = () => useContext(Context);
/** Translatable text usable from server components. */
export function T({ k }: { k: Key }) {
  return <>{useT()(k)}</>;
}
const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
/** Numbers in the reader's script. */
export function useNum() {
  const { lang } = useContext(Context);
  return useCallback(
    (n: number | string) =>
      lang === 'bn' ? String(n).replace(/\d/g, (d) => BN_DIGITS[Number(d)]) : String(n),
    [lang],
  );
}
export function LangToggle() {
  const { lang, setLang } = useLang();
  const t = useT();
  return (
    <button
      type="button"
      className="lang-toggle"
      lang={lang === 'bn' ? 'en' : 'bn'}
      aria-label={t('lang.label')}
      onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
    >
      {t('lang.switch')}
    </button>
  );
}
