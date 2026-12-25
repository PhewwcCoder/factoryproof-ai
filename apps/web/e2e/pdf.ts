import type { Download } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { extractText } from 'unpdf';

/** The words of a downloaded report, on one line. */
export async function pdfText(download: Download) {
  const { text } = await extractText(new Uint8Array(readFileSync(await download.path())), { mergePages: true });
  return text.replace(/\s+/g, ' ');
}
