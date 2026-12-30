import { DEMO_DATE } from '../../lib/constants';
import { list, type Env, type Session } from '../store';
import type { Answer, AnswerItem } from '../../lib/ask';
import type { Buyer, Evidence, Requirement } from '../../lib/types';
import { asciiDigits } from '../parsers/fields';
import { answerKey, recall, remember } from './cache';
import { askGuide, type AskReply } from './guide';
import { buyersIn, detect, isBangla, type Intent } from './intent';
import { retrieve, type Chunk } from './knowledge';
import { guided } from './model';
import { fromRecords } from './records';
import { redact } from './redact';

type Line = { chunk: Chunk; offset: number };

/** Number every non-empty line. The model can only point at numbers, so it cannot invent a quote. */
export function numbered(chunks: Chunk[]) {
  const index: Line[] = [],
    out: string[] = [];
  chunks.forEach((chunk, file) => {
    out.push(`# file ${file + 1}: ${redact(chunk.document)}, page ${chunk.page}`);
    chunk.lines.forEach((line, offset) => {
      if (!line.trim()) return;
      index.push({ chunk, offset });
      out.push(`${index.length}| ${redact(line.trim())}`);
    });
  });
  return { text: out.join('\n'), index };
}
/** Turn cited line numbers back into verbatim passages of the original page. */
export function passages(cited: number[], index: Line[], documents: Evidence[]) {
  const lines = [...new Set(cited)].map((n) => index[n - 1]);
  if (!lines.length || lines.some((l) => !l)) return null;
  const groups: { chunk: Chunk; from: number; to: number }[] = [];
  for (const { chunk, offset } of lines.sort(
    (a, b) => index.indexOf(a) - index.indexOf(b),
  )) {
    const last = groups.at(-1);
    if (last?.chunk === chunk && offset <= last.to + 2) last.to = offset;
    else groups.push({ chunk, from: offset, to: offset });
  }
  const items: AnswerItem[] = [];
  for (const { chunk, from, to } of groups) {
    // A lone value reads better with the label above it.
    const start = from === to && from > 0 && chunk.lines[from - 1].trim() ? from - 1 : from;
    const quote = chunk.lines.slice(start, to + 1).join('\n');
    const page = documents.find((d) => d.id === chunk.document_id)?.pages.find((p) => p.page === chunk.page);
    if (!page?.text.includes(quote)) return null;
    items.push({
      title: chunk.document,
      detail: quote,
      source: {
        document_id: chunk.document_id,
        document: chunk.document,
        citation: { page: chunk.page, quote, field: 'passage' },
      },
    });
  }
  // Overlapping chunks can cite the same passage twice.
  return items.filter((a, i) => items.findIndex((b) => b.title === a.title && b.detail === a.detail) === i);
}
const numbers = (text: string) => (asciiDigits(text).match(/\d+/g) ?? []).map((n) => n.replace(/^0+(?=\d)/, ''));
/** Reject wording the cited lines cannot carry: new numbers, links, or a compliance verdict. */
export function grounded(answer: string, cited: string, question: string) {
  const known = new Set(numbers(cited + ' ' + question));
  return (
    !!answer.trim() &&
    numbers(answer).every((n) => known.has(n)) &&
    !/https?:|www\./i.test(answer) &&
    !/\b(?:is|are|fully|now)\s+(?:fully\s+)?(?:compliant|certified|approved|safe)\b/i.test(answer) &&
    !/(?:কারখানা|ফ্যাক্টরি).*(?:সার্টিফাইড|প্রত্যয়িত|কমপ্লায়েন্ট|নিরাপদ)/u.test(answer.normalize('NFC'))
  );
}

export function clock(session: Session) {
  // The public demo keeps its fixed assessment date; private workspaces use today in Dhaka.
  return session.demo
    ? DEMO_DATE
    : new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
}
export async function ask(env: Env, session: Session, question: string): Promise<Answer> {
  const tenant = session.tenant_id,
    lang = isBangla(question) ? 'bn' : 'en',
    bn = lang === 'bn',
    reference = clock(session);
  // Every read below is scoped to the signed-in tenant, so retrieval cannot reach another factory.
  const [documents, requirements, buyers] = await Promise.all([
    list<Evidence>(env, tenant, 'document'),
    list<Requirement>(env, tenant, 'requirement'),
    list<Buyer>(env, tenant, 'buyer'),
  ]);
  const answer = (part: Partial<Answer>): Answer => ({
    mode: 'none',
    lang,
    text: '',
    items: [],
    as_of: reference,
    ...part,
    ai: { used: false, cached: false, neurons: 0, ...part.ai },
  });
  const mention = buyersIn(question, buyers);
  const compute = (intent: Intent, ai?: Answer['ai'], named = mention.named) =>
    answer({
      mode: 'records',
      ...fromRecords(intent, { documents, requirements, buyers, reference }, named, lang),
      ai,
    });
  const noBuyer = (ai?: Answer['ai']) =>
    answer({
      ai,
      text: bn
        ? 'এই ক্রেতা এই কর্মক্ষেত্রে নেই। আছে: ' + buyers.map((b) => b.name).join(', ')
        : 'That buyer is not in this workspace. Saved buyers: ' + (buyers.map((b) => b.name).join(', ') || 'none') + '.',
    });
  if (mention.unknown) return noBuyer();
  const intent = detect(question);
  if (intent) return compute(intent);
  if (!documents.some((d) => d.pages.length))
    return answer({ text: bn ? 'পড়ার মতো কোনো নথি এখনও নেই।' : 'There are no readable records yet.' });

  const key = await answerKey(env, [
    'ask',
    reference,
    question.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim(),
    documents.map((d) => [d.id, d.revision ?? d.version]),
    requirements.map((r) => [r.id, r.version]),
    buyers.map((b) => b.id),
  ]);
  const saved = await recall<Answer>(env, tenant, key);
  if (saved) return saved;

  const found = await retrieve(env, tenant, documents, question);
  const context = numbered(found);
  const result = await guided<AskReply>(
    env,
    tenant,
    askGuide,
    `RECORDS\n${context.text || '(no matching lines)'}\n\nQUESTION\n${redact(question)}`,
  );
  const excerpts = found.slice(0, 3).map((c) => {
    const quote = c.lines.join('\n');
    return {
      title: c.document,
      detail: quote.length > 280 ? quote.slice(0, 280) + '…' : quote,
      source: {
        document_id: c.document_id,
        document: c.document,
        citation: { page: c.page, quote, field: 'passage' },
      },
    };
  });
  const ai: Answer['ai'] = {
    used: !!result,
    cached: false,
    neurons: result?.neurons ?? 0,
    usd: result?.usd,
    model: result?.model,
  };
  const closest = (note: 'busy' | 'unverified') =>
    answer({
      mode: excerpts.length ? 'passages' : 'none',
      text: excerpts.length
        ? bn
          ? 'যাচাই করা উত্তর দেওয়া যায়নি। সবচেয়ে কাছের অংশগুলো দেখুন।'
          : 'No verified written answer is available. These are the closest passages.'
        : bn
          ? 'আপনার নথিতে এর উত্তর পাওয়া যায়নি।'
          : 'Your records do not contain an answer to this.',
      items: excerpts,
      ai: { ...ai, note },
    });
  if (!result) return closest('busy');

  const { value } = result;
  let final: Answer;
  if (value.tool === 'none')
    final = answer({
      text: bn ? 'আপনার নথিতে এর উত্তর পাওয়া যায়নি।' : 'Your records do not contain an answer to this.',
      ai,
    });
  else if (value.tool === 'passages') {
    const items = passages(value.lines, context.index, documents);
    final =
      items && grounded(value.answer, items.map((i) => i.detail).join('\n'), question)
        ? answer({ mode: 'passages', text: value.answer.trim(), items, ai })
        : closest('unverified');
  } else if ((value.tool === 'renew' || value.tool === 'check') && !value.type) final = closest('unverified');
  else {
    // The model may name a buyer the pattern missed. An unmatched name must not widen to every buyer.
    const wanted = mention.named.length ? '' : (value.buyer ?? '').trim().toLowerCase();
    const named = wanted ? buyers.filter((b) => b.name.toLowerCase().includes(wanted)) : mention.named;
    final =
      wanted && !named.length
        ? noBuyer(ai)
        : compute({ tool: value.tool, type: value.type, days: value.days }, ai, named);
  }
  await remember(env, tenant, key, final);
  return final;
}
