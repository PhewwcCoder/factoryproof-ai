import { list, type Env, type Session } from '../store';
import { evaluate } from '../comparison';
import { validDate } from '../domain';
import { collect } from '../../lib/collection';
import { daysBetween } from '../../lib/kpi';
import { decisive } from '../../lib/run';
import { typeTitle, type BuyerRequest, type Language, type RequestedRecord } from '../../lib/assist';
import type { Buyer, Evidence, Requirement } from '../../lib/types';
import { clock } from './ask';
import { answerKey, recall, remember } from './cache';
import { datesIn } from './extract';
import { requestGuide, type RequestReply } from './guide';
import { buyersIn, isBangla, typesIn } from './intent';
import { guided } from './model';
import { source } from './records';
import { redact } from './redact';

type Ask = { type: string | null; name: string; asked: string };
/** Keep only what the message itself shows. A relative date is kept but marked as worked out. */
export function acceptRequest(reply: RequestReply, lines: string[], reference: string) {
  const asks: Ask[] = [];
  for (const { type: suggested, name, line } of reply.records) {
    const asked = lines[line - 1];
    if (!asked) continue;
    const copied = !!name.trim() && asked.toLowerCase().includes(name.trim().toLowerCase()),
      title = copied ? name.trim() : asked;
    // A name that plainly states one tracked type settles an unmatched record.
    const plain = copied ? typesIn(title) : [],
      type = suggested ?? (plain.length === 1 ? plain[0] : null);
    if (!asks.some((a) => (type ? a.type === type : !a.type && a.name === title))) asks.push({ type, name: title, asked });
  }
  const { date = '', line = 0 } = reply.deadline ?? {},
    quote = lines[line - 1];
  const stated = !!quote && datesIn(quote).includes(date);
  // A date the message does not write out must at least be near, so an invented year is dropped.
  const near = validDate(date) && Math.abs(daysBetween(reference, date)) <= 366;
  const deadline = quote && (stated || (near && !datesIn(quote).length)) ? { date, quote, stated } : null;
  return { asks, deadline };
}
/** Without a model: record names and one written date, found by keyword. */
export function readByKeyword(lines: string[]) {
  const asks: Ask[] = [];
  for (const line of lines)
    for (const type of typesIn(line)) if (!asks.some((a) => a.type === type)) asks.push({ type, name: '', asked: line });
  const dated = lines.flatMap((quote) => datesIn(quote).map((date) => ({ date, quote, stated: true })));
  return { asks, deadline: new Set(dated.map((d) => d.date)).size === 1 ? dated[0] : null };
}

type Records = { documents: Evidence[]; requirements: Requirement[]; reference: string };
/** Status comes from the saved rules, never from the model. */
function check(ask: Ask, buyer: Buyer | null, { documents, requirements, reference }: Records, lang: Language): RequestedRecord {
  const bn = lang === 'bn',
    { type, asked } = ask;
  if (!type)
    return {
      type,
      title: ask.name,
      asked,
      detail: bn ? 'এই ধরনের নথি এখানে ট্র্যাক করা হয় না। নিজে খুঁজে দেখুন।' : 'This workspace does not track this kind of record. Look for it yourself.',
    };
  const title = typeTitle(type, lang),
    rules = requirements.filter((r) => r.evidence_type === type && r.buyer_id === buyer?.key);
  if (buyer && rules.length) {
    const { findings } = evaluate(rules, documents, reference, [buyer]);
    const finding = findings.find((f) => f.status !== 'SUPPORTED') ?? findings[0],
      reason = decisive(finding);
    const next = collect({ id: 'live', reference_date: reference, findings: [finding] })[0]?.next;
    return {
      type,
      title,
      asked,
      status: finding.status,
      detail: reason.reason,
      ...(finding.status === 'SUPPORTED' ? {} : { next }),
      source: source(documents.find((d) => d.id === finding.document_id), reason.citation),
    };
  }
  const when = (d: Evidence) => String(d.facts.event_date ?? d.facts.period_end ?? '');
  const latest = documents
    .filter((d) => d.facts.evidence_type === type)
    .sort((a, b) => when(b).localeCompare(when(a)))[0];
  if (!latest)
    return { type, title, asked, status: 'MISSING', detail: bn ? 'এই নথি পাওয়া যায়নি।' : 'No record of this type is on file.' };
  const expiry = latest.facts.expiry_date,
    ended = typeof expiry === 'string' && expiry < reference;
  return {
    type,
    title,
    asked,
    detail:
      (bn ? `সর্বশেষ নথি: ${latest.name}।` : `Latest record: ${latest.name}.`) +
      (ended ? (bn ? ` মেয়াদ শেষ হয়েছে ${expiry}।` : ` Its validity ended on ${expiry}.`) : '') +
      (buyer ? (bn ? ' এই ক্রেতার কোনো সংরক্ষিত নিয়ম নেই।' : ' This buyer has no saved rule for it.') : ''),
    source: source(latest, latest.citations[ended ? 'expiry_date' : 'evidence_type']),
  };
}
/** Built from fixed sentences, so it cannot promise or claim more than the rules engine found. */
export function draftReply(items: RequestedRecord[], buyer: string | null, deadline: string | null, factory: string, lang: Language) {
  const bn = lang === 'bn',
    bullet = (list: RequestedRecord[]) => list.map((i) => '- ' + i.title).join('\n');
  const ready = items.filter((i) => i.status === 'SUPPORTED'),
    open = items.filter((i) => i.status !== 'SUPPORTED');
  return [
    bn ? `প্রিয় ${buyer ?? 'মহোদয়'},` : `Dear ${buyer ?? 'team'},`,
    bn ? 'আপনার বার্তার জন্য ধন্যবাদ।' : 'Thank you for your message.',
    ready.length && (bn ? 'নিচের নথিগুলো আপনার পর্যালোচনার জন্য প্রস্তুত:\n' : 'These records are ready for your review:\n') + bullet(ready),
    open.length && (bn ? 'নিচের নথিগুলো আমরা এখনও সংগ্রহ বা যাচাই করছি:\n' : 'We are still collecting or checking these records:\n') + bullet(open),
    deadline &&
      open.length &&
      (bn
        ? `আপনার দেওয়া শেষ তারিখ ${deadline} আমরা লক্ষ করেছি। বাকি নথির সময় আলাদাভাবে জানাব।`
        : `We have noted your deadline of ${deadline} and will confirm the timing of the remaining records.`),
    (bn ? 'শুভেচ্ছান্তে,\n' : 'Regards,\n') + factory,
  ]
    .filter(Boolean)
    .join('\n\n');
}

export async function readRequest(env: Env, session: Session, text: string, chosen?: string): Promise<BuyerRequest | null> {
  const tenant = session.tenant_id,
    reference = clock(session),
    lang: Language = isBangla(text) ? 'bn' : 'en';
  const [documents, requirements, buyers] = await Promise.all([
    list<Evidence>(env, tenant, 'document'),
    list<Requirement>(env, tenant, 'requirement'),
    list<Buyer>(env, tenant, 'buyer'),
  ]);
  const named = buyersIn(text, buyers).named,
    buyer = chosen ? buyers.find((b) => b.key === chosen) : named.length === 1 ? named[0] : null;
  if (buyer === undefined) return null;
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const key = await answerKey(env, [
    'request',
    reference,
    lines,
    buyer?.key,
    documents.map((d) => [d.id, d.revision ?? d.version]),
    requirements.map((r) => [r.id, r.version]),
  ]);
  const saved = await recall<BuyerRequest>(env, tenant, key);
  if (saved) return saved;
  const weekday = new Date(reference + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });
  const result = await guided(
    env,
    tenant,
    requestGuide,
    `TODAY: ${reference} (${weekday})\n\nMESSAGE\n${lines.map((l, i) => `${i + 1}| ${redact(l)}`).join('\n')}`,
  );
  const { asks, deadline } = result ? acceptRequest(result.value, lines, reference) : readByKeyword(lines);
  const items = asks.map((a) => check(a, buyer, { documents, requirements, reference }, lang));
  const final: BuyerRequest = {
    lang,
    buyer: buyer && { key: buyer.key, name: buyer.name },
    deadline: deadline && { ...deadline, days_left: daysBetween(reference, deadline.date) },
    items,
    mentioned: typesIn(text).filter((t) => !asks.some((a) => a.type === t)).map((t) => typeTitle(t, lang)),
    reply: items.length ? draftReply(items, buyer?.name ?? null, deadline?.date ?? null, session.name, lang) : '',
    as_of: reference,
    ai: {
      used: !!result,
      cached: false,
      neurons: result?.neurons ?? 0,
      usd: result?.usd,
      model: result?.model,
      ...(result ? {} : { note: 'busy' as const }),
    },
  };
  // The saved copy holds the buyer's own words, so it expires with the other answers after a day.
  if (result) await remember(env, tenant, key, final);
  return final;
}
