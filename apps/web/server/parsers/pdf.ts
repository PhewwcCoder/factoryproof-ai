import { getDocumentProxy } from 'unpdf';
import type { Page } from './formats';

export async function pdfPages(content: Uint8Array): Promise<Page[]> {
  if (new TextDecoder().decode(content.slice(0, 5)) !== '%PDF-')
    throw new Error('The file is not a valid PDF.');
  const pdf = await getDocumentProxy(content, { useSystemFonts: false });
  try {
    if (pdf.numPages > 100) throw new Error('Use a PDF with no more than 100 pages.');
    const pages: Page[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i),
        text = await page.getTextContent();
      pages.push({
        page: i,
        text: text.items
          .map((item) => ('str' in item ? item.str.trim() : ''))
          .filter(Boolean)
          .join('\n')
          .slice(0, 40000),
      });
    }
    return pages;
  } finally {
    await pdf.cleanup();
  }
}
