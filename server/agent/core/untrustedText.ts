/**
 * Core AI Engine — handling of free text that comes from the database (medicine names, dosage,
 * frequency, instructions). Such text is untrusted: it may contain injected instructions, fake line
 * breaks ("APPROVED BY DOCTOR"), invisible/bidi characters or huge payloads.
 *
 *  - cleanText(): removes control/invisible/bidi characters and collapses all whitespace (incl.
 *    newlines) to single spaces. Never changes visible wording.
 *  - forModel(): cleanText + truncation, for READ-ONLY data sent to Gemini (bounded tokens).
 *  - Approvable drafts never truncate: an over-long record is excluded instead (agentActionService).
 */

// C0/C1 controls, zero-width chars, bidi embeddings/overrides/isolates, word joiner, BOM.
/** Code-point ranges replaced by a space (written as numbers so no invisible characters live in source). */
const INVISIBLE_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0x0000, 0x001f], // C0 controls (incl. newline, tab)
  [0x007f, 0x009f], // DEL + C1 controls
  [0x200b, 0x200f], // zero-width space/joiners, LRM/RLM
  [0x2028, 0x2029], // line / paragraph separators
  [0x202a, 0x202e], // bidi embeddings and overrides
  [0x2060, 0x2069], // word joiner, bidi isolates
  [0xfeff, 0xfeff], // BOM / zero-width no-break space
];

const isInvisible = (codePoint: number) =>
  INVISIBLE_RANGES.some(([lo, hi]) => codePoint >= lo && codePoint <= hi);

export const TEXT_LIMITS = {
  name: 100,
  dosage: 100,
  frequency: 100,
  instructions: 300,
} as const;

export function cleanText(value: string): string {
  return Array.from(value, (ch) => (isInvisible(ch.codePointAt(0)!) ? ' ' : ch))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

export function forModel(value: string, max: number): string {
  const cleaned = cleanText(value);
  return cleaned.length > max ? `${cleaned.slice(0, max - 1)}…` : cleaned;
}

export function fitsLimit(value: string, max: number): boolean {
  return cleanText(value).length <= max;
}
