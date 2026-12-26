import type { Rule } from '@ceoka/geo-core';
import { byTag, elements, attribute } from '@ceoka/geo-crawler';
import { documentRule, fail, notApplicable, pass, t, warning } from '../define.js';
import { isInvisible } from '../document.js';

const category = 'structure';

export const structureRules: Rule[] = [
  documentRule(
    {
      id: 'GEO-STR-001', category, weight: 4,
      title: t('Heading hierarchy', 'Überschriftenhierarchie'),
      description: t('Headings tell machines what a page and its parts are about.', 'Überschriften zeigen Maschinen, wovon eine Seite und ihre Teile handeln.'),
      logic: t('pass: exactly one h1 and no skipped level going down. warning: several h1 or skipped levels. fail: no h1.', 'pass: genau eine h1 und keine übersprungene Ebene abwärts. warning: mehrere h1 oder übersprungene Ebenen. fail: keine h1.'),
      recommendation: t('Use one h1 for the page topic and nest h2, h3 and so on without gaps.', 'Verwende eine h1 für das Seitenthema und verschachtle h2, h3 und so weiter lückenlos.'),
    },
    ({ headings }) => {
      const h1 = headings.filter((heading) => heading.level === 1);
      if (h1.length === 0) return fail(t(`No h1 among ${headings.length} headings.`, `Keine h1 unter ${headings.length} Überschriften.`));
      const skipped = headings.filter((heading, index) => index > 0 && heading.level > (headings[index - 1]?.level ?? 0) + 1);
      if (h1.length > 1) return warning(t(`${h1.length} h1 headings.`, `${h1.length} h1-Überschriften.`), { excerpt: h1.map((h) => h.text).join(' | ') });
      if (skipped.length > 0) return warning(t(`${skipped.length} skipped level(s).`, `${skipped.length} übersprungene Ebene(n).`), { excerpt: skipped.map((h) => `h${h.level} ${h.text}`).join(' | ') });
      return pass(t(`One h1, ${headings.length} headings in a consistent order.`, `Eine h1, ${headings.length} Überschriften in schlüssiger Reihenfolge.`), { excerpt: h1[0]?.text ?? '' });
    },
  ),
  documentRule(
    {
      id: 'GEO-STR-002', category, weight: 4,
      title: t('Semantic HTML', 'Semantisches HTML'),
      description: t('Landmark elements separate content from navigation and decoration.', 'Landmark-Elemente trennen Inhalte von Navigation und Beiwerk.'),
      logic: t('Counts main, header, nav, footer, article, section, aside and the matching ARIA roles. pass: main plus at least 2 others. warning: at least 1. fail: none.', 'Zählt main, header, nav, footer, article, section, aside und die passenden ARIA-Rollen. pass: main plus mindestens 2 weitere. warning: mindestens 1. fail: keines.'),
      recommendation: t('Mark up the page with main, header, nav, footer, article and section instead of generic div elements.', 'Zeichne die Seite mit main, header, nav, footer, article und section statt mit neutralen div-Elementen aus.'),
    },
    ({ root }) => {
      const roles: Record<string, string> = { main: 'main', banner: 'header', navigation: 'nav', contentinfo: 'footer', article: 'article', region: 'section', complementary: 'aside' };
      const landmarks = new Set(Object.values(roles));
      const found = new Set<string>();
      for (const el of elements(root, isInvisible)) {
        if (landmarks.has(el.tagName)) found.add(el.tagName);
        const role = roles[attribute(el, 'role') ?? ''];
        if (role) found.add(role);
      }
      const list = [...found].sort().join(', ');
      if (found.size === 0) return fail(t('No landmark elements found.', 'Keine Landmark-Elemente gefunden.'));
      const message = t(`Found: ${list}.`, `Gefunden: ${list}.`);
      return found.has('main') && found.size >= 3 ? pass(message) : warning(message);
    },
  ),
  documentRule(
    {
      id: 'GEO-STR-003', category, weight: 4,
      title: t('Identifiable main content', 'Erkennbarer Hauptinhalt'),
      description: t('Extractors need to find the actual content without guessing.', 'Extraktoren müssen den eigentlichen Inhalt ohne Raten finden.'),
      logic: t('pass: main, role="main" or a single article contains at least 100 words. warning: at least 100 words of content without such an element, or 50–99 words. fail: fewer than 50 words of content.', 'pass: main, role="main" oder ein einzelnes article enthält mindestens 100 Wörter. warning: mindestens 100 Wörter Inhalt ohne ein solches Element oder 50–99 Wörter. fail: weniger als 50 Wörter Inhalt.'),
      recommendation: t('Wrap the unique content of the page in exactly one main element.', 'Umschließe den eigenständigen Inhalt der Seite mit genau einem main-Element.'),
    },
    ({ main, contentWords }) => {
      const where = main ? `<${main.tagName}>` : '–';
      const message = t(`${contentWords} words of content, container: ${where}.`, `${contentWords} Wörter Inhalt, Container: ${where}.`);
      if (contentWords < 50) return fail(message);
      return main && contentWords >= 100 ? pass(message) : warning(message);
    },
  ),
  documentRule(
    {
      id: 'GEO-STR-004', category, weight: 2,
      title: t('Lists and tables', 'Listen und Tabellen'),
      description: t('Real lists and tables can be extracted without losing their structure.', 'Echte Listen und Tabellen lassen sich ohne Strukturverlust auslesen.'),
      logic: t('Content below 300 words: not applicable. pass: at least one list or table with header cells in the main content. warning: none, only tables without th, or paragraphs that imitate lists with characters.', 'Inhalte unter 300 Wörtern: not applicable. pass: mindestens eine Liste oder Tabelle mit Kopfzellen im Hauptinhalt. warning: keine, nur Tabellen ohne th oder Absätze, die Listen mit Zeichen nachahmen.'),
      recommendation: t('Use ul, ol and table with th for steps, features and comparisons.', 'Nutze ul, ol und table mit th für Schritte, Merkmale und Vergleiche.'),
    },
    ({ blocks, contentWords }) => {
      if (contentWords < 300) return notApplicable(t(`Only ${contentWords} words of content.`, `Nur ${contentWords} Wörter Inhalt.`));
      const lists = blocks.filter((block) => block.kind === 'list' || block.kind === 'definition-list').length;
      const tables = blocks.filter((block) => block.kind === 'table');
      const goodTables = tables.filter((block) => byTag(block.element, 'th').length > 0).length;
      const imitations = blocks.filter((block) => block.kind === 'paragraph' && /^(?:[•▪●–✓✔*]|-\s|\d{1,2}[.)]\s)/u.test(block.text));
      const message = t(`${lists} list(s), ${tables.length} table(s), ${goodTables} with header cells.`, `${lists} Liste(n), ${tables.length} Tabelle(n), davon ${goodTables} mit Kopfzellen.`);
      if (imitations.length >= 2) {
        return warning(t(`${imitations.length} paragraphs imitate list items.`, `${imitations.length} Absätze ahmen Listenpunkte nach.`), { excerpt: imitations[0]?.text ?? '' });
      }
      return lists + goodTables > 0 ? pass(message) : warning(message);
    },
  ),
  documentRule(
    {
      id: 'GEO-STR-005', category, weight: 3,
      title: t('Direct answers', 'Direkte Antworten'),
      description: t('A short paragraph right below a heading can be quoted as an answer.', 'Ein kurzer Absatz direkt unter einer Überschrift lässt sich als Antwort zitieren.'),
      logic: t('Share of sections whose first block after the heading is a paragraph of 10–80 words. pass: at least 60 %. warning: at least 30 %. fail: less. not applicable: no sections.', 'Anteil der Abschnitte, deren erster Block nach der Überschrift ein Absatz mit 10–80 Wörtern ist. pass: mindestens 60 %. warning: mindestens 30 %. fail: weniger. not applicable: keine Abschnitte.'),
      recommendation: t('Answer the question behind each heading in the first two or three sentences, then add details.', 'Beantworte die Frage hinter jeder Überschrift in den ersten zwei bis drei Sätzen und ergänze danach Details.'),
    },
    ({ sections }) => {
      if (sections.length === 0) return notApplicable(t('No sections with headings found.', 'Keine Abschnitte mit Überschriften gefunden.'));
      const direct = sections.filter(({ blocks: [first] }) => first?.kind === 'paragraph' && first.words >= 10 && first.words <= 80);
      const share = direct.length / sections.length;
      const missing = sections.find((section) => !direct.includes(section));
      const message = t(`${direct.length} of ${sections.length} sections start with a direct answer.`, `${direct.length} von ${sections.length} Abschnitten beginnen mit einer direkten Antwort.`);
      if (share >= 0.6) return pass(message);
      const extra = missing ? { excerpt: missing.heading.text } : {};
      return share >= 0.3 ? warning(message, extra) : fail(message, extra);
    },
  ),
  documentRule(
    {
      id: 'GEO-STR-006', category, weight: 3,
      title: t('Manageable sections', 'Überschaubare Abschnitte'),
      description: t('Retrieval systems split pages into passages. Sections of moderate length stay intact.', 'Retrieval-Systeme zerlegen Seiten in Passagen. Mäßig lange Abschnitte bleiben dabei intakt.'),
      logic: t('Content below 300 words: not applicable. pass: every section has at most 300 words. warning: at most 25 % of the sections are longer. fail: more, or no sections at all.', 'Inhalte unter 300 Wörtern: not applicable. pass: jeder Abschnitt hat höchstens 300 Wörter. warning: höchstens 25 % der Abschnitte sind länger. fail: mehr oder gar keine Abschnitte.'),
      recommendation: t('Split long passages with descriptive subheadings, about one idea per section.', 'Teile lange Passagen mit aussagekräftigen Zwischenüberschriften, etwa ein Gedanke pro Abschnitt.'),
    },
    ({ sections, contentWords }) => {
      if (contentWords < 300) return notApplicable(t(`Only ${contentWords} words of content.`, `Nur ${contentWords} Wörter Inhalt.`));
      if (sections.length === 0) return fail(t(`${contentWords} words without any headed section.`, `${contentWords} Wörter ohne Abschnitt mit Überschrift.`));
      const long = sections.filter((section) => section.words > 300);
      const message = t(`${long.length} of ${sections.length} sections exceed 300 words.`, `${long.length} von ${sections.length} Abschnitten überschreiten 300 Wörter.`);
      if (long.length === 0) return pass(message);
      const extra = { excerpt: long.map((section) => `${section.heading.text} (${section.words})`).join(' | ') };
      return long.length / sections.length <= 0.25 ? warning(message, extra) : fail(message, extra);
    },
  ),
];
