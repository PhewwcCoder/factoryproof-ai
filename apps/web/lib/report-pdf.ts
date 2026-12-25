import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB } from 'pdf-lib';
import { plainStatus, type Report, type ReportLine } from './report';
import type { Status } from './types';

export type Picture = { png: Uint8Array; width: number; height: number };
/** Draws text the built-in PDF fonts cannot, such as Bangla. The browser shapes it, so it reads correctly. */
export type Painter = (text: string, size: number, width: number, color: string) => Promise<Picture>;
type Style = { size?: number; bold?: boolean; color?: string };
type Block = { height: number; draw: (page: PDFPage, x: number, top: number) => void };

const WIDTH = 595.28,
  HEIGHT = 841.89,
  EDGE = 46,
  INNER = WIDTH - 2 * EDGE,
  FLOOR = 62;
const INK = '#172e38',
  TEAL = '#206657',
  MUTED = '#50656c',
  LINE = '#d7dfda',
  WASH = '#e6f1eb',
  MINT = '#9ee3c3';
const tone: Record<Status, string> = {
  SUPPORTED: '#0b7354',
  NEEDS_REVIEW: '#50656c',
  INSUFFICIENT: '#84530d',
  MISSING: '#a63d3d',
};
/** One condition inside a requirement, which can be met while the requirement is not. */
const checkWord: Record<Status, string> = {
  SUPPORTED: 'Met',
  NEEDS_REVIEW: 'Needs a check',
  INSUFFICIENT: 'Not met',
  MISSING: 'No record',
};
const counted = (n: number, status: Status) =>
  ({
    SUPPORTED: `${n} ready`,
    NEEDS_REVIEW: `${n} to check`,
    INSUFFICIENT: `${n} below the rule`,
    MISSING: `${n} without a record`,
  })[status];
const paint = (hex: string): RGB => {
  const n = parseInt(hex.slice(1), 16);
  return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};
const tidy = (text: string) =>
  text
    .replace(/\s*\n\s*/g, ' · ')
    .replaceAll('≥', 'at least')
    .replaceAll('→', 'to')
    .replace(/\s+/g, ' ')
    .trim();

export async function reportPdf(report: Report, painter?: Painter): Promise<Uint8Array> {
  const pdf = await PDFDocument.create(),
    regular = await pdf.embedFont(StandardFonts.Helvetica),
    strong = await pdf.embedFont(StandardFonts.HelveticaBold);
  const several = report.buyers.length > 1,
    who = report.buyers.join(', ');
  pdf.setTitle(`Evidence preparation report: ${who}`);
  pdf.setSubject('Saved run ' + report.run);
  pdf.setCreator('FactoryProof AI');
  pdf.setProducer('FactoryProof AI');
  let page!: PDFPage,
    y = 0;
  const turn = () => {
    page = pdf.addPage([WIDTH, HEIGHT]);
    y = HEIGHT - EDGE;
  };
  const room = (height: number) => {
    if (y - height < FLOOR) turn();
  };

  function wrap(text: string, font: PDFFont, size: number, width: number) {
    const fits = (s: string) => font.widthOfTextAtSize(s, size) <= width,
      lines: string[] = [];
    let line = '';
    for (let word of text.split(' ')) {
      if (line && fits(line + ' ' + word)) {
        line += ' ' + word;
        continue;
      }
      if (line) lines.push(line);
      // A file name or code longer than the column.
      while (!fits(word)) {
        let cut = word.length - 1;
        while (cut > 1 && !fits(word.slice(0, cut))) cut--;
        lines.push(word.slice(0, cut));
        word = word.slice(cut);
      }
      line = word;
    }
    return [...lines, line];
  }
  async function words(raw: string, width: number, { size = 10, bold, color = INK }: Style = {}): Promise<Block> {
    const font = bold ? strong : regular,
      lead = size * 1.4;
    let text = tidy(raw);
    try {
      font.encodeText(text);
    } catch {
      if (painter) {
        const picture = await painter(text, size, width, color),
          image = await pdf.embedPng(picture.png);
        return {
          height: picture.height,
          draw: (to, x, top) =>
            to.drawImage(image, { x, y: top - picture.height, width: picture.width, height: picture.height }),
        };
      }
      text = '[Text in another script. See the original record.]';
    }
    const lines = wrap(text, font, size, width);
    return {
      height: lines.length * lead,
      draw: (to, x, top) =>
        lines.forEach((l, i) => to.drawText(l, { x, y: top - size - i * lead, size, font, color: paint(color) })),
    };
  }
  const stack = (blocks: Block[], gap = 2): Block => ({
    height: blocks.reduce((sum, b) => sum + b.height, 0) + gap * Math.max(0, blocks.length - 1),
    draw: (to, x, top) => {
      for (const b of blocks) {
        b.draw(to, x, top);
        top -= b.height + gap;
      }
    },
  });
  function place(block: Block, x = EDGE, after = 8) {
    room(block.height);
    block.draw(page, x, y);
    y -= block.height + after;
  }
  const rule = () => {
    page.drawLine({ start: { x: EDGE, y }, end: { x: WIDTH - EDGE, y }, thickness: 0.7, color: paint(LINE) });
    y -= 9;
  };
  async function heading(title: string, note?: string) {
    // Never leave a heading alone at the foot of a page.
    room(145);
    y -= 12;
    place(await words(title, INNER, { size: 15, bold: true, color: TEAL }), EDGE, note ? 1 : 6);
    if (note) place(await words(note, INNER, { size: 9, color: MUTED }), EDGE, 8);
    rule();
  }

  // Header
  turn();
  const bar = 34,
    logo = { x: EDGE - 1, y: HEIGHT - 7, scale: 0.62 },
    line = HEIGHT - bar / 2 - 4;
  page.drawRectangle({ x: 0, y: HEIGHT - bar, width: WIDTH, height: bar, color: paint(INK) });
  page.drawSvgPath('M2 3h28v6H9v6h10v6H9v8H2z', { ...logo, color: paint(MINT) });
  page.drawSvgPath('m15 24 5 4 10-13', { ...logo, borderColor: paint(MINT), borderWidth: 4 });
  page.drawText('FactoryProof AI', { x: EDGE + 25, y: line, size: 12, font: strong, color: paint('#ffffff') });
  const state = report.reviewed ? 'Reviewed' : 'Draft';
  page.drawText(state, {
    x: WIDTH - EDGE - strong.widthOfTextAtSize(state, 10.5),
    y: line,
    size: 10.5,
    font: strong,
    color: paint(MINT),
  });
  y = HEIGHT - bar - 26;
  place(await words('Evidence preparation report', INNER, { size: 21, bold: true }), EDGE, 2);
  place(await words(`${report.factory} · for ${who}`, INNER, { size: 11.5 }), EDGE, 2);
  place(
    await words(
      `Assessment date ${report.date} · ${report.approved} of ${report.checked} findings approved by a reviewer`,
      INNER,
      { size: 9.5, color: MUTED },
    ),
    EDGE,
    4,
  );
  y -= 8;

  // Summary
  const ready = report.counts.SUPPORTED,
    open = report.checked - ready,
    left = await words(String(report.score), 80, { size: 34, bold: true, color: TEAL }),
    summary = stack(
      [
        await words(
          open
            ? `${ready} of ${report.checked} requirements are ready. ${open} need${open === 1 ? 's' : ''} action.`
            : `All ${report.checked} requirements are ready.`,
          INNER - 150,
          { size: 13, bold: true },
        ),
        await words(
          (['SUPPORTED', 'INSUFFICIENT', 'MISSING', 'NEEDS_REVIEW'] as Status[])
            .filter((s) => report.counts[s])
            .map((s) => counted(report.counts[s], s))
            .join(' · '),
          INNER - 150,
          { size: 10, color: MUTED },
        ),
      ],
      3,
    );
  const box = Math.max(left.height + 14, summary.height) + 42;
  room(box);
  page.drawRectangle({ x: EDGE, y: y - box, width: INNER, height: box, color: paint(WASH) });
  left.draw(page, EDGE + 16, y - 10);
  (await words('out of 100', 90, { size: 9, color: MUTED })).draw(page, EDGE + 16, y - 12 - left.height);
  summary.draw(page, EDGE + 118, y - 15);
  let at = EDGE + 118;
  for (const s of ['SUPPORTED', 'NEEDS_REVIEW', 'INSUFFICIENT', 'MISSING'] as Status[]) {
    const width = ((INNER - 134) * report.counts[s]) / report.checked;
    if (width) page.drawRectangle({ x: at, y: y - box + 14, width: width - 2, height: 9, color: paint(tone[s]) });
    at += width;
  }
  y -= box + 6;

  // What you lack, what you have
  async function list(lines: ReportLine[]) {
    for (const l of lines) {
      const label = await words(plainStatus[l.status], 104, { size: 9.5, bold: true, color: tone[l.status] }),
        body = stack([
          await words(l.title + (several ? ' · ' + l.buyer : ''), INNER - 118, { size: 11, bold: true }),
          await words(l.reason, INNER - 118),
          await words(
            [l.id, l.source, l.until && 'meets this rule until ' + l.until].filter(Boolean).join(' · '),
            INNER - 118,
            { size: 8.5, color: MUTED },
          ),
        ]);
      place({
        height: Math.max(label.height, body.height),
        draw: (to, x, top) => {
          label.draw(to, x, top - 1);
          body.draw(to, x + 118, top);
        },
      });
      rule();
    }
  }
  await heading(`What you lack (${report.lack.length})`);
  if (report.lack.length) await list(report.lack);
  else place(await words('Nothing. Every requirement has a supporting record.', INNER));
  await heading(`What you have (${report.have.length})`);
  if (report.have.length) await list(report.have);
  else place(await words('No requirement is supported yet.', INNER));

  // What to do
  await heading(
    `What to do (${report.todo.length})`,
    several ? 'One step can close a gap for more than one buyer. Shared steps come first.' : undefined,
  );
  for (const [i, task] of report.todo.entries()) {
    const body = stack([
      await words(`${task.title}: ${task.action}`, INNER - 30, { size: 11, bold: true }),
      await words(task.next, INNER - 30),
      await words('Why: ' + task.why.join(' '), INNER - 30, { size: 9, color: MUTED }),
      await words(`Period: ${task.period}` + (several ? ` · For ${task.buyers.join(', ')}` : ''), INNER - 30, {
        size: 9,
        color: MUTED,
      }),
    ]);
    place({
      height: body.height,
      draw: (to, x, top) => {
        const n = String(i + 1);
        to.drawCircle({ x: x + 9, y: top - 9, size: 9, color: paint(TEAL) });
        to.drawText(n, {
          x: x + 9 - strong.widthOfTextAtSize(n, 9.5) / 2,
          y: top - 12.4,
          size: 9.5,
          font: strong,
          color: paint('#ffffff'),
        });
        body.draw(to, x + 30, top);
      },
    });
    rule();
  }
  if (!report.todo.length) place(await words('No open steps.', INNER));
  if (report.soon.length) {
    place(await words('Renew soon', INNER, { size: 11, bold: true }), EDGE, 2);
    for (const l of report.soon)
      place(
        await words(`${l.title}${several ? ' · ' + l.buyer : ''}: ready today, but only until ${l.until}.`, INNER),
        EDGE,
        3,
      );
  }

  // Sources
  await heading('Checks and sources');
  for (const d of report.details) {
    // Keep the title with at least its first check.
    const missing = d.status === 'MISSING';
    room(missing ? 60 : 125);
    place(
      stack([
        await words(`${d.id} · ${d.title}` + (several ? ' · ' + d.buyer : ''), INNER, { size: 11, bold: true }),
        await words(plainStatus[d.status], INNER, { size: 9.5, bold: true, color: tone[d.status] }),
        await words(`Rule v${d.version}: ${d.rule}`, INNER, { size: 9.5 }),
        await words(d.source ? 'Record: ' + d.source : 'No matching record', INNER, { size: 9, color: MUTED }),
      ]),
      EDGE,
      5,
    );
    // A missing record has nothing to check.
    for (const c of missing ? [] : d.checks) {
      const parts = [await words(c.reason, INNER - 106, { size: 9.5 })];
      if (c.quote) parts.push(await words(`Page ${c.page}: “${c.quote}”`, INNER - 106, { size: 9, color: MUTED }));
      const label = await words(checkWord[c.status], 92, { size: 8.5, bold: true, color: tone[c.status] }),
        body = stack(parts, 1);
      place(
        {
          height: Math.max(label.height, body.height),
          draw: (to, x, top) => {
            label.draw(to, x, top);
            body.draw(to, x + 98, top);
          },
        },
        EDGE + 8,
        4,
      );
    }
    if (d.review)
      place(
        await words(
          `Review: ${d.review.decision.replaceAll('_', ' ')} by ${d.review.reviewer}, ${d.review.at.slice(0, 10)}. ${d.review.note}`,
          INNER,
          { size: 9, bold: true },
        ),
        EDGE,
        7,
      );
    rule();
  }

  const pages = pdf.getPages();
  for (const [i, p] of pages.entries()) {
    const count = `Page ${i + 1} of ${pages.length}`,
      style = { y: 34, size: 8, font: regular, color: paint(MUTED) };
    p.drawText('FactoryProof AI' + (report.demo ? ' · Sample data' : ''), { x: EDGE, ...style });
    p.drawText(count, { x: WIDTH - EDGE - regular.widthOfTextAtSize(count, 8), ...style });
  }
  return pdf.save();
}

/** The painter used in the browser. */
export const canvasPainter: Painter = async (text, size, width, color) => {
  const sharp = 3,
    lead = size * 1.6,
    canvas = document.createElement('canvas'),
    font = `${size}px "Noto Sans Bengali", "Nirmala UI", Vrinda, Arial, sans-serif`;
  let pen = canvas.getContext('2d')!;
  pen.font = font;
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? line + ' ' + word : word;
    if (line && pen.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  lines.push(line);
  const wide = Math.min(width, Math.ceil(Math.max(...lines.map((l) => pen.measureText(l).width))) + 2),
    height = lines.length * lead;
  canvas.width = Math.ceil(wide * sharp);
  canvas.height = Math.ceil(height * sharp);
  pen = canvas.getContext('2d')!;
  pen.scale(sharp, sharp);
  pen.font = font;
  pen.fillStyle = color;
  pen.textBaseline = 'middle';
  lines.forEach((l, i) => pen.fillText(l, 0, (i + 0.5) * lead));
  const blob = await new Promise<Blob>((done, fail) =>
    canvas.toBlob((b) => (b ? done(b) : fail(new Error('This browser could not draw the report.'))), 'image/png'),
  );
  return { png: new Uint8Array(await blob.arrayBuffer()), width: wide, height };
};
