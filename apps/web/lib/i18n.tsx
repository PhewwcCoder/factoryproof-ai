'use client';
import { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from 'react';

// English is the server-rendered default; the reader's choice is restored after hydration.
export type Lang = 'en' | 'bn';
const strings = {
  'workspace.offline': ['Updates are delayed. Retrying automatically.', 'তথ্য হালনাগাদে দেরি হচ্ছে। আবার চেষ্টা করা হচ্ছে।'],
  'workspace.expired': ['Your session has expired.', 'আপনার সেশনের মেয়াদ শেষ হয়েছে।'],
  'workspace.signIn': ['Sign in again', 'আবার সাইন ইন করুন'],
  'source.changed': ['This source has changed since the comparison. Rerun the comparison to update the finding.', 'তুলনার পর এই উৎসটি পরিবর্তিত হয়েছে। ফলাফল হালনাগাদ করতে আবার তুলনা করুন।'],
  'source.mismatch': ['The document changed while loading. Please retry.', 'লোড করার সময় নথিটি পরিবর্তিত হয়েছে। আবার চেষ্টা করুন।'],
  'source.loading': ['Loading source…', 'উৎস লোড হচ্ছে…'],
  'source.retry': ['Retry', 'আবার চেষ্টা করুন'],
  'search.loading': ['Searching passages…', 'নথির লেখায় খোঁজা হচ্ছে…'],
  'search.failed': ['Passage search failed. Showing filename and type matches only.', 'নথির লেখায় খোঁজা যায়নি। শুধু নাম ও ধরন অনুযায়ী ফলাফল দেখানো হচ্ছে।'],
  'nav.overview': ['My company', 'আমার প্রতিষ্ঠান'],
  'nav.ask': ['Assistant', 'সহকারী'],
  'tab.label': ['Assistant tools', 'সহকারীর কাজ'],
  'tab.ask': ['Ask records', 'নথিকে জিজ্ঞাসা'],
  'tab.request': ['Buyer request', 'ক্রেতার অনুরোধ'],
  'tab.conflicts': ['Contradictions', 'অসঙ্গতি'],
  'title.request': ['Answer a buyer request', 'ক্রেতার অনুরোধের উত্তর দিন'],
  'title.conflicts': ['Find contradictions', 'নথির অসঙ্গতি খুঁজুন'],
  'nav.evidence': ['Documents', 'নথি'],
  'company.readiness': ['Readiness', 'প্রস্তুতি'],
  'company.processing': ['Document status', 'নথির অবস্থা'],
  'company.ready': ['Ready', 'প্রস্তুত'],
  'company.pending': ['Processing', 'প্রক্রিয়াধীন'],
  'company.needsReview': ['Needs review', 'পর্যালোচনা দরকার'],
  'company.error': ['Error', 'ত্রুটি'],
  'company.rules': ['Requirements', 'শর্ত'],
  'company.buyers': ['Buyers', 'ক্রেতা'],
  'company.compare': ['Open comparison', 'তুলনা দেখুন'],
  'compare.analysis': ['Comparing documents…', 'নথি তুলনা করা হচ্ছে…'],
  'compare.run': ['Run comparison', 'তুলনা করুন'],
  'compare.rerun': ['Rerun comparison', 'আবার তুলনা করুন'],
  'compare.view': ['Comparison view', 'তুলনার ধরন'],
  'compare.buyers': ['Buyer results', 'ক্রেতাভিত্তিক ফলাফল'],
  'compare.evidence': ['Evidence', 'প্রমাণ'],
  'compare.filters': ['Filter buyer results', 'ফলাফল বাছাই'],
  'compare.all': ['All groups', 'সব গ্রুপ'],
  'compare.attention': ['Needs attention', 'নজর দেওয়া দরকার'],
  'compare.reusable': ['Reusable evidence', 'পুনর্ব্যবহারযোগ্য প্রমাণ'],
  'compare.allShort': ['All', 'সব'],
  'compare.attentionShort': ['Attention', 'ঘাটতি'],
  'compare.reusableShort': ['Reusable', 'পুনর্ব্যবহারযোগ্য'],
  'compare.collect': ['What to collect', 'যা সংগ্রহ করতে হবে'],
  'compare.viewRequest': ['View 1 collection request', '১টি সংগ্রহের অনুরোধ দেখুন'],
  'compare.viewRequests': ['View {n} collection requests', '{n}টি সংগ্রহের অনুরোধ দেখুন'],
  'compare.results': ['Requirement results', 'শর্তের ফলাফল'],
  'compare.coverage': ['Supported by buyer', 'ক্রেতাভিত্তিক সমর্থিত শর্ত'],
  'compare.checks': ['Checks', 'যাচাই'],
  'nav.buyers': ['Buyer requirements', 'ক্রেতার শর্তাবলি'],
  'nav.compare': ['Cross-buyer comparison', 'ক্রেতাভিত্তিক তুলনা'],
  'nav.reviews': ['Review queue', 'পর্যালোচনার তালিকা'],
  'reports.openReviews': ['Open review queue', 'পর্যালোচনার তালিকা খুলুন'],
  'nav.reports': ['Reports', 'প্রতিবেদন'],
  'title.overview': ['My company', 'আমার প্রতিষ্ঠান'],
  'title.ask': ['Ask your records', 'আপনার নথিকে জিজ্ঞাসা করুন'],
  'ask.lead': [
    'Ask in English or Bangla. Every answer points to the record it came from.',
    'বাংলা বা ইংরেজিতে প্রশ্ন করুন। প্রতিটি উত্তর কোন নথি থেকে এসেছে তা দেখানো হয়।',
  ],
  'ask.label': ['Your question', 'আপনার প্রশ্ন'],
  'ask.submit': ['Ask', 'জিজ্ঞাসা করুন'],
  'ask.busy': ['Searching…', 'খোঁজা হচ্ছে…'],
  'ask.try': ['Try one of these', 'এগুলো চেষ্টা করুন'],
  'ask.open': ['Open source', 'উৎস দেখুন'],
  'ask.page': ['page', 'পৃষ্ঠা'],
  'ask.asOf': ['As of', 'তারিখ অনুযায়ী'],
  'ask.byRecords': ['Calculated from saved records and buyer rules', 'সংরক্ষিত নথি ও ক্রেতার নিয়ম থেকে হিসাব করা'],
  'ask.byAi': ['AI answer. Check the cited passage before you rely on it.', 'এআই উত্তর। ব্যবহারের আগে উদ্ধৃত অংশ মিলিয়ে নিন।'],
  'ask.closest': ['Closest passages from your records', 'আপনার নথির সবচেয়ে কাছের অংশ'],
  'request.lead': [
    'Paste a buyer’s message. See what it asks for, what your records support, and a draft reply you can edit.',
    'ক্রেতার বার্তা পেস্ট করুন। কী চাওয়া হয়েছে, আপনার নথিতে কী আছে এবং সম্পাদনাযোগ্য একটি খসড়া উত্তর দেখুন।',
  ],
  'request.text': ['Buyer’s message', 'ক্রেতার বার্তা'],
  'request.buyer': ['Buyer', 'ক্রেতা'],
  'request.detect': ['Find in the message', 'বার্তা থেকে খুঁজে নিন'],
  'request.submit': ['Read request', 'অনুরোধ পড়ুন'],
  'request.busy': ['Reading…', 'পড়া হচ্ছে…'],
  'request.sample': ['Use a sample message', 'নমুনা বার্তা ব্যবহার করুন'],
  'request.privacy': [
    'Emails, phone numbers and ID numbers are hidden before the AI reads the message. Nothing is sent to the buyer.',
    'এআই পড়ার আগে ইমেইল, ফোন ও পরিচয়পত্র নম্বর লুকানো হয়। ক্রেতার কাছে কিছু পাঠানো হয় না।',
  ],
  'request.none': ['No record request was found in this message.', 'এই বার্তায় কোনো নথির অনুরোধ পাওয়া যায়নি।'],
  'request.items': ['What the buyer asked for', 'ক্রেতা যা চেয়েছেন'],
  'request.noBuyer': [
    'No single saved buyer was found in the message. Choose one above to check their rules.',
    'বার্তায় নির্দিষ্ট কোনো সংরক্ষিত ক্রেতা পাওয়া যায়নি। নিয়ম মিলিয়ে দেখতে উপরে একজন বেছে নিন।',
  ],
  'request.deadline': ['Deadline', 'শেষ তারিখ'],
  'request.daysLeft': ['days left', 'দিন বাকি'],
  'request.daysLate': ['days ago', 'দিন আগে'],
  'request.inferred': ['Worked out from the message. Confirm this date.', 'বার্তা থেকে হিসাব করা। তারিখটি নিশ্চিত করুন।'],
  'request.noDeadline': ['No clear deadline in the message', 'বার্তায় স্পষ্ট শেষ তারিখ নেই'],
  'request.asked': ['Buyer wrote', 'ক্রেতা লিখেছেন'],
  'request.next': ['Next', 'পরবর্তী কাজ'],
  'request.mentioned': ['Also mentioned, not listed as requested', 'উল্লেখ আছে, তবে চাওয়া হয়েছে বলে ধরা হয়নি'],
  'request.keywords': [
    'The AI is not available, so this list was found by keyword. Check it against the message.',
    'এআই এখন পাওয়া যাচ্ছে না, তাই শব্দ মিলিয়ে তালিকাটি করা হয়েছে। বার্তার সঙ্গে মিলিয়ে নিন।',
  ],
  'request.ai': [
    'AI read the message. Statuses come from saved buyer rules.',
    'বার্তাটি এআই পড়েছে। অবস্থা এসেছে সংরক্ষিত ক্রেতার নিয়ম থেকে।',
  ],
  'request.reply': ['Draft reply', 'খসড়া উত্তর'],
  'request.replyNote': ['Edit it before you send it from your own email.', 'নিজের ইমেইল থেকে পাঠানোর আগে সম্পাদনা করুন।'],
  'request.copy': ['Copy reply', 'উত্তর কপি করুন'],
  'request.copied': ['Copied', 'কপি হয়েছে'],
  'conflicts.lead': [
    'Compare your records with each other and see passages that cannot both be true.',
    'আপনার নথিগুলো একে অন্যের সঙ্গে মিলিয়ে দেখুন। যেসব অংশ একসঙ্গে সত্য হতে পারে না সেগুলো দেখানো হবে।',
  ],
  'conflicts.submit': ['Check records', 'নথি মিলিয়ে দেখুন'],
  'conflicts.busy': ['Comparing records…', 'নথি মেলানো হচ্ছে…'],
  'conflicts.choose': ['Records to compare', 'যেসব নথি মেলানো হবে'],
  'conflicts.synthetic': ['Synthetic sample', 'কৃত্রিম নমুনা'],
  'conflicts.attendance': ['Attendance register', 'হাজিরা খাতা'],
  'conflicts.unit': ['Production Unit A', 'উৎপাদন ইউনিট এ'],
  'conflicts.date': ['26 April 2026', '২৬ এপ্রিল ২০২৬'],
  'conflicts.sample': ['Add to records', 'নথিতে যোগ করুন'],
  'conflicts.added': ['Added to records', 'নথিতে যোগ হয়েছে'],
  'conflicts.download': ['Download CSV', 'CSV ডাউনলোড'],
  'conflicts.adding': ['Adding…', 'যোগ হচ্ছে…'],
  'conflicts.none': ['No contradiction found', 'কোনো অসঙ্গতি পাওয়া যায়নি'],
  'conflicts.found': ['Possible contradictions', 'সম্ভাব্য অসঙ্গতি'],
  'conflicts.read': ['records compared', 'টি নথি মেলানো হয়েছে'],
  'conflicts.rule': ['Found by calculation', 'হিসাব করে পাওয়া'],
  'conflicts.ai': ['Suggested by AI', 'এআই-এর পরামর্শ'],
  'conflicts.note': [
    'Check both originals. This does not change any finding or buyer status.',
    'দুটি মূল নথিই দেখুন। এতে কোনো সিদ্ধান্ত বা ক্রেতার অবস্থা বদলায় না।',
  ],
  'conflicts.busyAi': [
    'The AI is not available. Only differences found by calculation are shown.',
    'এআই এখন পাওয়া যাচ্ছে না। শুধু হিসাব করে পাওয়া পার্থক্য দেখানো হচ্ছে।',
  ],
  'conflicts.partial': ['Only the first part was read', 'শুধু প্রথম অংশ পড়া হয়েছে'],
  'conflicts.skipped': ['Not read. Choose fewer records', 'পড়া হয়নি। কম নথি বেছে নিন'],
  'title.evidence': ['My company', 'আমার প্রতিষ্ঠান'],
  'title.buyers': ['Buyer requirements', 'ক্রেতার শর্তাবলি'],
  'title.compare': ['Cross-buyer comparison', 'ক্রেতাভিত্তিক তুলনা'],
  'title.reviews': ['Review queue', 'পর্যালোচনার তালিকা'],
  'title.reports': ['Evidence reports', 'প্রমাণ প্রতিবেদন'],
  'nav.docs': ['Documentation', 'নির্দেশিকা'],
  'nav.architecture': ['AI architecture', 'এআই কাঠামো'],
  'nav.signin': ['Sign in', 'সাইন ইন'],
  'hero.eyebrow': ['Factory evidence review', 'কারখানার প্রমাণ পর্যালোচনা'],
  'hero.line1': ['Collect proof once.', 'প্রমাণ একবার জোগাড় করুন।'],
  'hero.line2': ['Answer every buyer.', 'সব ক্রেতাকে উত্তর দিন।'],
  'hero.lead': [
    'Know the gaps before your buyer does. FactoryProof checks your factory records against each buyer’s rules. See what’s supported, what falls short and what’s missing, with exact quotes from your records.',
    'ক্রেতার আগে আপনিই জানুন কোথায় ঘাটতি। FactoryProof প্রতিটি ক্রেতার নিয়মের সঙ্গে আপনার কারখানার নথি মিলিয়ে দেখে। দেখুন কোন শর্তের পক্ষে প্রমাণ আছে, কোথায় প্রমাণ যথেষ্ট নয় আর কী বাকি। নথি থেকে হুবহু উদ্ধৃতিও পড়তে পারবেন।',
  ],
  'hero.cta': ['Try with Sample Documents', 'নমুনা নথি দিয়ে চেষ্টা করুন'],
  'hero.caption': [
    '8 synthetic records · PDF, Excel, CSV, Markdown, text',
    '৮টি সিনথেটিক নথি · পিডিএফ, এক্সেল, সিএসভি, মার্কডাউন, টেক্সট',
  ],
  'hero.formats': ['Reads Bangla and English records', 'বাংলা ও ইংরেজি দুই ভাষার নথিই পড়ে'],
  'dash.title': ['Evidence readiness', 'প্রমাণের প্রস্তুতি'],
  'dash.score': ['Evidence Readiness Score', 'প্রমাণ প্রস্তুতি স্কোর'],
  'dash.scoreNote': [
    'Share of buyer checks your evidence supports today, with partial credit for open questions. Not a compliance rating.',
    'আজকের প্রমাণে ক্রেতাদের কত শতাংশ শর্ত সমর্থিত, অমীমাংসিত প্রশ্নে আংশিক নম্বরসহ। এটি কমপ্লায়েন্স সনদ নয়।',
  ],
  'dash.checks': ['Buyer checks run', 'যাচাই করা শর্ত'],
  'dash.buyers': ['buyers', 'ক্রেতা'],
  'dash.supported': ['Supported', 'সমর্থিত'],
  'dash.request': ['Record to collect', 'নথি সংগ্রহ করতে হবে'],
  'dash.requests': ['Records to collect', 'নথি সংগ্রহ করতে হবে'],
  'dash.reusedOne': ['Reusable record', 'পুনর্ব্যবহারযোগ্য নথি'],
  'dash.reused': ['Reusable records', 'পুনর্ব্যবহারযোগ্য নথি'],
  'dash.expiryOne': ['Expired certificate', 'মেয়াদোত্তীর্ণ সনদ'],
  'dash.expiry': ['Expired certificates', 'মেয়াদোত্তীর্ণ সনদ'],
  'dash.asOf': ['Assessment date', 'মূল্যায়নের তারিখ'],
  'dash.grounded': ['Source-linked findings', 'উৎস-সংযুক্ত সিদ্ধান্ত'],
  'dash.groundedNote': ['cite an exact page passage', 'হুবহু পৃষ্ঠা-অংশ উদ্ধৃত করে'],
  'dash.reviewed': ['Reviewed', 'পর্যালোচিত'],
  'dash.progress': ['{done} of {total}', '{total}টির মধ্যে {done}টি'],
  'dash.byBuyer': ['Readiness by buyer', 'ক্রেতাভিত্তিক প্রস্তুতি'],
  'dash.matrix': ['Requirement × buyer matrix', 'শর্ত × ক্রেতা ছক'],
  'compare.inspect': ['View checks and source', 'যাচাই ও উৎস দেখুন'],
  'compare.inspectMissing': ['View requirement and checks', 'শর্ত ও যাচাই দেখুন'],
  'dash.timeline': ['Certificate validity', 'সনদের মেয়াদ'],
  'dash.noExpiry': ['No records with an expiry date yet.', 'এখনও মেয়াদসহ কোনো নথি নেই।'],
  'dash.expired': ['expired', 'মেয়াদোত্তীর্ণ'],
  'dash.daysLeft': ['days left', 'দিন বাকি'],
  'dash.daysAgo': ['days ago', 'দিন আগে'],
  'dash.how': ['How the score works', 'স্কোর যেভাবে হিসাব হয়'],
  'dash.formats': ['Supported file formats', 'সমর্থিত ফাইলের ধরন'],
  'dash.bangla': ['Bangla records', 'বাংলা নথি'],
  'dash.none': ['No rule', 'শর্ত নেই'],
  'dash.requirement': ['Requirement', 'শর্ত'],
  'status.SUPPORTED': ['Supported', 'সমর্থিত'],
  'status.INSUFFICIENT': ['Insufficient', 'অপর্যাপ্ত'],
  'status.MISSING': ['Missing', 'অনুপস্থিত'],
  'status.NEEDS_REVIEW': ['Inconclusive', 'অনির্ণীত'],
  'band.Audit-ready': ['Audit-ready', 'অডিট-প্রস্তুত'],
  'band.Nearly ready': ['Nearly ready', 'প্রায় প্রস্তুত'],
  'band.Gaps to close': ['Gaps to close', 'ঘাটতি পূরণ বাকি'],
  'band.At risk': ['At risk', 'ঝুঁকিতে'],
  'lang.caption': ['Language:', 'ভাষা:'],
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
export function CollectionActionLabel({ count }: { count: number }) {
  const t = useT(), n = useNum();
  return count === 1 ? t('compare.viewRequest') : t('compare.viewRequests').replace('{n}', n(count));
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
