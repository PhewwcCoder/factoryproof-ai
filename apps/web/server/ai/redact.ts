import { asciiDigits } from '../parsers/fields';

// Contact details and identity numbers are hidden before any text leaves for a model.
// Personal names are not detected reliably by patterns, so they are not claimed as hidden.
const patterns = [
  /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, // email
  /(?<![\d-])(?:\+?88[\s-]?)?01[3-9](?:[\s-]?\d){8}(?![\d-])/g, // Bangladesh mobile
  /\+\d(?:[\s-]?\d){7,14}(?!\d)/g, // other international phone
  /(?<!\d)(?:\d{17}|\d{13}|\d{10})(?!\d)/g, // national ID and similar long numbers
  /\b[A-Z]{1,2}\d{7,8}\b/g, // passport
];
export const HIDDEN = '[hidden]';
export function redact(text: string) {
  // Match on ASCII digits, then cut the same positions from the original. Digit mapping is one to one.
  const ascii = asciiDigits(text);
  const spans = patterns
    .flatMap((p) => [...ascii.matchAll(p)].map((m) => [m.index, m.index + m[0].length] as const))
    .sort((a, b) => a[0] - b[0]);
  let out = '',
    at = 0;
  for (const [start, end] of spans) {
    if (start >= at) out += text.slice(at, start) + HIDDEN;
    at = Math.max(at, end);
  }
  return out + text.slice(at);
}
