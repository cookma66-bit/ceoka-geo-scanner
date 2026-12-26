import type { Rule, RuleOutcome } from '@ceoka/geo-core';
import { attribute, byTag, elements } from '@ceoka/geo-crawler';
import { documentRule, fail, notApplicable, pass, t, unknown, warning } from '../define.js';
import { isInvisible, visibleText, type PageDocument } from '../document.js';
import { countWords, sentences, usesSpacelessScript } from '../text.js';

const category = 'citability';

const DEFINITION = {
  en: /^(?!(?:this|that|it|there|here|we|you|they|he|she|what|who|which)\b)[^.!?]{2,80}?\s(?:(?:is|are)\s(?:an?|the)\s\p{L}{3,}|(?:refers to|is defined as|means)\s)/iu,
  de: /^(?!(?:das|dies|dieser|diese|dieses|es|hier|wir|sie|er|ich|was|wer|welche)\s(?:ist|sind))[^.!?]{2,80}?\s(?:(?:ist|sind)\s(?:eine?|der|die|das)\s\p{L}{3,}|(?:bezeichnet|bedeutet|versteht man|ist definiert als)(?:\s|$))/iu,
};
const DANGLING = {
  en: /^(?:this|that|these|those|it|they|he|she|such|however|therefore|also)\b/i,
  de: /^(?:dies|diese|dieser|dieses|es|er|dabei|damit|dadurch|daher|deshalb|außerdem|zudem|jedoch)(?!\p{L})/iu,
};
const ATTRIBUTION = /\b(?:according to|as reported by|source:|sources:|laut|quellen?:|nach angaben|gemäß|zufolge)(?!\p{L})/iu;
const NUMBER = /(?<![\p{L}\p{N}.,/-])\d{1,3}(?:[.,\u202f’]\d{3})*(?:[.,]\d+)?(?:\s?[%€$£°])?|(?<!\p{N})(?:19|20)\d{2}(?!\p{N})/gu;

type Supported = 'en' | 'de';
const supported = (document: PageDocument): Supported | null =>
  document.language === 'en' || document.language === 'de' ? document.language : null;

const unsupported = (document: PageDocument): RuleOutcome =>
  unknown(t(`Not measurable: language "${document.language ?? '?'}" is not supported yet.`, `Nicht messbar: Die Sprache „${document.language ?? '?'}“ wird noch nicht unterstützt.`));
const tooShort = (document: PageDocument): RuleOutcome =>
  notApplicable(t(`Only ${document.contentWords} words of content.`, `Nur ${document.contentWords} Wörter Inhalt.`));

const paragraphs = (document: PageDocument): string[] =>
  document.blocks.filter((block) => block.kind === 'paragraph' && block.words >= 5).map((block) => block.text);

function facts(document: PageDocument): string[] {
  const text = document.blocks.filter((block) => block.kind !== 'heading').map((block) => block.text).join(' \n ');
  return [...new Set((text.match(NUMBER) ?? []).map((value) => value.trim()))].filter((value) => value.length > 1);
}

function attributions(document: PageDocument): string[] {
  const found: string[] = [];
  for (const el of elements(document.main ?? document.root, isInvisible)) {
    if (el.tagName === 'cite' && visibleText(el)) found.push(`cite: ${visibleText(el)}`);
    if ((el.tagName === 'blockquote' || el.tagName === 'q') && attribute(el, 'cite')) found.push(`${el.tagName}[cite]`);
    if (el.tagName === 'a' && /^#(?:fn|cite|ref|footnote|quelle)/i.test(attribute(el, 'href') ?? '')) found.push(`footnote: ${visibleText(el)}`);
  }
  for (const text of paragraphs(document)) {
    const match = ATTRIBUTION.exec(text);
    if (match) found.push(text.slice(Math.max(0, match.index - 20), match.index + 80));
  }
  const inText = document.links.filter((link) => link.external && link.inContent && link.element.parentNode && 'tagName' in link.element.parentNode && ['p', 'li', 'em', 'strong', 'td', 'sup'].includes(link.element.parentNode.tagName));
  return [...found, ...inText.map((link) => link.href)];
}

export const citabilityRules: Rule[] = [
  documentRule(
    {
      id: 'GEO-CIT-001', category, weight: 2,
      title: t('Definitions', 'Definitionen'),
      description: t('Clear definitions are among the most quotable statements.', 'Klare Definitionen gehören zu den am besten zitierbaren Aussagen.'),
      logic: t('Content below 150 words: not applicable. pass: dl, dfn or a defining sentence such as "X is a …" at the start of a paragraph. warning: none. unknown: language other than English or German and no dl or dfn.', 'Inhalte unter 150 Wörtern: not applicable. pass: dl, dfn oder ein definierender Satz wie „X ist ein …“ am Absatzanfang. warning: keine. unknown: andere Sprache als Deutsch oder Englisch und weder dl noch dfn.'),
      recommendation: t('Define central terms in one sentence: "X is a … that …".', 'Definiere zentrale Begriffe in einem Satz: „X ist ein …, das …“.'),
    },
    (document) => {
      if (document.contentWords < 150) return tooShort(document);
      const markup = byTag(document.main ?? document.root, 'dl', 'dfn');
      if (markup.length > 0) return pass(t('Marked-up definitions found.', 'Ausgezeichnete Definitionen gefunden.'), { excerpt: visibleText(markup[0] as (typeof markup)[number]) });
      const language = supported(document);
      if (!language) return unsupported(document);
      const found = paragraphs(document).map((text) => sentences(text.slice(0, 1_000))[0] ?? '').filter((sentence) => DEFINITION[language].test(sentence));
      return found.length > 0
        ? pass(t(`${found.length} defining sentence(s).`, `${found.length} definierende(r) Satz/Sätze.`), { excerpt: found[0] ?? '' })
        : warning(t('No definition recognized.', 'Keine Definition erkannt.'));
    },
  ),
  documentRule(
    {
      id: 'GEO-CIT-002', category, weight: 2,
      title: t('Facts and figures', 'Fakten und Zahlen'),
      description: t('Specific figures are cited more easily than general claims.', 'Konkrete Zahlen lassen sich leichter zitieren als allgemeine Behauptungen.'),
      logic: t('Content below 150 words: not applicable. Counts distinct figures with at least two characters (amounts, percentages, years). pass: at least 3. warning: 1–2. fail: none. Correctness is not checked.', 'Inhalte unter 150 Wörtern: not applicable. Zählt verschiedene Zahlenangaben mit mindestens zwei Zeichen (Mengen, Prozente, Jahre). pass: mindestens 3. warning: 1–2. fail: keine. Die Richtigkeit wird nicht geprüft.'),
      recommendation: t('Support claims with specific, verifiable figures including unit and reference date.', 'Belege Aussagen mit konkreten, überprüfbaren Zahlen samt Einheit und Stand.'),
    },
    (document) => {
      if (document.contentWords < 150) return tooShort(document);
      const found = facts(document);
      const message = t(`${found.length} distinct figure(s).`, `${found.length} verschiedene Zahlenangabe(n).`);
      const extra = found.length > 0 ? { excerpt: found.slice(0, 12).join(' | ') } : {};
      return found.length >= 3 ? pass(message, extra) : found.length > 0 ? warning(message, extra) : fail(message);
    },
  ),
  documentRule(
    {
      id: 'GEO-CIT-003', category, weight: 2,
      title: t('Readable passages', 'Verständliche Textabschnitte'),
      description: t('Short sentences and paragraphs can be extracted without distortion.', 'Kurze Sätze und Absätze lassen sich ohne Verzerrung auslesen.'),
      logic: t('pass: on average at most 20 words per sentence and no paragraph above 120 words. fail: average above 28 words. warning: otherwise. not applicable: no paragraphs. unknown: scripts without word spacing.', 'pass: im Schnitt höchstens 20 Wörter pro Satz und kein Absatz über 120 Wörter. fail: Schnitt über 28 Wörter. warning: sonst. not applicable: keine Absätze. unknown: Schriften ohne Wortabstände.'),
      recommendation: t('Shorten sentences to about 20 words and give each paragraph one statement.', 'Kürze Sätze auf etwa 20 Wörter und gib jedem Absatz eine Aussage.'),
    },
    (document) => {
      const texts = paragraphs(document);
      if (texts.length === 0) return notApplicable(t('No paragraphs found.', 'Keine Absätze gefunden.'));
      if (usesSpacelessScript(document.contentText)) return unknown(t('Sentence length cannot be measured in this script.', 'Die Satzlänge ist in dieser Schrift nicht messbar.'));
      const lengths = texts.flatMap(sentences).map(countWords);
      const average = lengths.reduce((total, value) => total + value, 0) / Math.max(1, lengths.length);
      const long = texts.filter((text) => countWords(text) > 120);
      const message = t(`${average.toFixed(1)} words per sentence on average, ${long.length} paragraph(s) above 120 words.`, `Im Schnitt ${average.toFixed(1).replace('.', ',')} Wörter pro Satz, ${long.length} Absatz/Absätze über 120 Wörter.`);
      const extra = long[0] ? { excerpt: long[0] } : {};
      if (average > 28) return fail(message, extra);
      return average <= 20 && long.length === 0 ? pass(message) : warning(message, extra);
    },
  ),
  documentRule(
    {
      id: 'GEO-CIT-004', category, weight: 2,
      title: t('Attribution in the text', 'Quellenverweise im Text'),
      description: t('Statements with a source at the point of use are easier to trust and cite.', 'Aussagen mit Quelle an Ort und Stelle sind vertrauenswürdiger und leichter zitierbar.'),
      logic: t('Content below 150 words: not applicable. pass: cite, blockquote[cite], footnotes, external links inside sentences, or phrases such as "according to". fail: none although the text contains at least 3 figures. warning: none otherwise.', 'Inhalte unter 150 Wörtern: not applicable. pass: cite, blockquote[cite], Fußnoten, externe Links im Satz oder Formulierungen wie „laut“. fail: keine, obwohl der Text mindestens 3 Zahlenangaben enthält. warning: sonst keine.'),
      recommendation: t('Name the source directly next to the figure or quotation.', 'Nenne die Quelle direkt neben der Zahl oder dem Zitat.'),
    },
    (document) => {
      if (document.contentWords < 150) return tooShort(document);
      const found = attributions(document);
      if (found.length > 0) return pass(t(`${found.length} reference(s).`, `${found.length} Verweis(e).`), { excerpt: found[0] ?? '' });
      return facts(document).length >= 3
        ? fail(t('The text contains figures but no source.', 'Der Text enthält Zahlen, aber keine Quelle.'))
        : warning(t('No source reference recognized.', 'Kein Quellenverweis erkannt.'));
    },
  ),
  documentRule(
    {
      id: 'GEO-CIT-005', category, weight: 2,
      title: t('Self-contained answers', 'Eigenständig verständliche Antworten'),
      description: t('A quoted passage must make sense without the text before it.', 'Eine zitierte Passage muss ohne den Text davor verständlich sein.'),
      logic: t('Share of sections whose first paragraph starts with a back-reference such as "This" or "Therefore". pass: at most 20 %. warning: at most 50 %. fail: more. not applicable: no sections that start with a paragraph. unknown: language other than English or German.', 'Anteil der Abschnitte, deren erster Absatz mit einem Rückbezug wie „Dies“ oder „Daher“ beginnt. pass: höchstens 20 %. warning: höchstens 50 %. fail: mehr. not applicable: keine Abschnitte, die mit einem Absatz beginnen. unknown: andere Sprache als Deutsch oder Englisch.'),
      recommendation: t('Name the subject at the start of a section instead of referring back with a pronoun.', 'Nenne am Abschnittsanfang das Thema, statt mit einem Pronomen zurückzuverweisen.'),
    },
    (document) => {
      const openings = document.sections.flatMap(({ blocks: [first] }) => (first?.kind === 'paragraph' ? [first.text] : []));
      if (openings.length === 0) return notApplicable(t('No section starts with a paragraph.', 'Kein Abschnitt beginnt mit einem Absatz.'));
      const language = supported(document);
      if (!language) return unsupported(document);
      const dangling = openings.filter((text) => DANGLING[language].test(text));
      const share = dangling.length / openings.length;
      const message = t(`${dangling.length} of ${openings.length} sections start with a back-reference.`, `${dangling.length} von ${openings.length} Abschnitten beginnen mit einem Rückbezug.`);
      const extra = dangling[0] ? { excerpt: dangling[0] } : {};
      return share <= 0.2 ? pass(message, extra) : share <= 0.5 ? warning(message, extra) : fail(message, extra);
    },
  ),
];
