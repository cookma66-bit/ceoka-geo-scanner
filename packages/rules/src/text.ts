const WORD = /[\p{L}\p{N}]+(?:['’\-.][\p{L}\p{N}]+)*/gu;
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/gu;

export function collapse(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** Scripts without spaces are approximated with two characters per word. */
export function countWords(text: string): number {
  const cjk = text.match(CJK)?.length ?? 0;
  const spaced = cjk === 0 ? text : text.replace(CJK, ' ');
  return (spaced.match(WORD)?.length ?? 0) + Math.ceil(cjk / 2);
}

export function usesSpacelessScript(text: string): boolean {
  const cjk = text.match(CJK)?.length ?? 0;
  return cjk > 0 && cjk > (text.match(/\p{L}/gu)?.length ?? 0) * 0.3;
}

export function sentences(text: string): string[] {
  return text
    .replace(/\b(z\. ?B|d\. ?h|u\. ?a|bzw|ca|etc|Dr|Prof|Nr|e\.g|i\.e|Mr|Mrs|Ms|vs|Inc|No)\./g, '$1')
    .split(/(?<=[.!?…])\s+(?=[\p{Lu}\p{N}"„“«(])/u)
    .map((sentence) => sentence.trim())
    .filter((sentence) => countWords(sentence) > 0);
}

/** Comparison key: case, accents, punctuation and spacing are ignored. */
export function comparable(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

const STOPWORDS = {
  en: new Set(['the', 'and', 'of', 'to', 'is', 'for', 'with', 'that', 'are', 'you', 'this', 'from']),
  de: new Set(['der', 'die', 'das', 'und', 'ist', 'für', 'mit', 'nicht', 'ein', 'eine', 'sie', 'wir', 'von']),
};

/** Fallback for pages without a `lang` attribute. */
export function guessLanguage(text: string): 'en' | 'de' | null {
  const words = text.toLowerCase().slice(0, 20_000).match(WORD) ?? [];
  const en = words.filter((word) => STOPWORDS.en.has(word)).length;
  const de = words.filter((word) => STOPWORDS.de.has(word)).length;
  if (Math.max(en, de) < 5) return null;
  return en > de ? 'en' : 'de';
}
