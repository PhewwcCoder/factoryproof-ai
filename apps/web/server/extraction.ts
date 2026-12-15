import { parsePages } from './parsers/fields';
import { formatFor } from './parsers/formats';

export async function extract(content: Uint8Array, filename: string) {
  if (content.byteLength > 10 * 1024 * 1024) throw new Error('Maximum document size is 10 MB.');
  const format = formatFor(filename);
  if (!format) throw new Error('Unsupported file type. Use PDF, Excel (.xlsx), CSV, Markdown or text.');
  const pages = await format.read(content);
  const result = parsePages(pages);
  return {
    ...result,
    extraction_method:
      format.extensions[0] === 'pdf'
        ? result.extraction_method
        : `${format.label} parser + deterministic field extraction (no fixtures, no hosted LLM)`,
  };
}
