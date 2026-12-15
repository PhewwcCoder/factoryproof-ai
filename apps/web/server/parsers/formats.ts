import { pdfPages } from './pdf';
import { csvPages, markdownPages, textPages } from './text';
import { xlsxPages } from './xlsx';

export type Page = { page: number; text: string };
export type Format = {
  label: string;
  extensions: string[];
  mime: string;
  read: (bytes: Uint8Array) => Page[] | Promise<Page[]>;
};

// Every supported evidence format. Parsers only produce page text; fields come from parsers/fields.ts.
export const formats: Format[] = [
  { label: 'PDF (native text)', extensions: ['pdf'], mime: 'application/pdf', read: pdfPages },
  {
    label: 'Excel workbook',
    extensions: ['xlsx'],
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    read: xlsxPages,
  },
  { label: 'CSV table', extensions: ['csv'], mime: 'text/csv; charset=utf-8', read: csvPages },
  {
    label: 'Markdown',
    extensions: ['md', 'markdown'],
    mime: 'text/markdown; charset=utf-8',
    read: markdownPages,
  },
  { label: 'Plain text', extensions: ['txt'], mime: 'text/plain; charset=utf-8', read: textPages },
];
export const extensionOf = (name: string) => name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? '';
export const formatFor = (name: string) => formats.find((f) => f.extensions.includes(extensionOf(name)));
export const acceptedExtensions = formats.flatMap((f) => f.extensions);
