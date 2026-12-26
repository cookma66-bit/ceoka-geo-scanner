import type { Rule } from '@ceoka/geo-core';
import { attribute, elements } from '@ceoka/geo-crawler';
import { documentRule, fail, notApplicable, pass, t, warning } from '../define.js';
import { ARTICLE_TYPES, type PageDocument } from '../document.js';
import { hasValue, isRecord, names, strings, type SchemaNode } from '../json-ld.js';
import { comparable } from '../text.js';

const category = 'structured-data';

export const ORGANIZATION_TYPE =
  /(?:Organization|Business|Corporation|Store|Restaurant|Hotel|Clinic|Agency|School|University|NGO|Dentist|Physician|Attorney|Notary|Plumber|Electrician|Bakery|Library)$/;
export const PRODUCT_TYPES = new Set(['Product', 'ProductGroup', 'IndividualProduct', 'SoftwareApplication', 'WebApplication', 'MobileApplication', 'Book', 'Vehicle']);

export const isOrganization = (node: SchemaNode): boolean => node.types.some((type) => ORGANIZATION_TYPE.test(type));

/** `{ "@type": …, "@id": … }` only points to a node that is described elsewhere. */
export const isReference = (node: SchemaNode): boolean =>
  Object.keys(node.data).every((key) => key === '@type' || key === '@id');

const noJsonLd = () => notApplicable(t('No JSON-LD on this page.', 'Kein JSON-LD auf dieser Seite.'));

function requirements(node: SchemaNode): { type: string; essential: string[]; expected: string[] } | null {
  const type = node.types.join('/');
  if (node.types.some((name) => ARTICLE_TYPES.has(name))) return { type, essential: ['headline|name'], expected: ['author', 'datePublished'] };
  if (node.types.some((name) => PRODUCT_TYPES.has(name))) return { type, essential: ['name'], expected: ['description|image', 'offers|review|aggregateRating'] };
  if (node.types.includes('Person')) return { type, essential: ['name'], expected: [] };
  if (isOrganization(node)) return { type, essential: ['name'], expected: node.topLevel ? ['url'] : [] };
  return null;
}

/** Every statement is searched in the full text, so their number has to stay limited. */
const MAX_CLAIMS = 100;

/** Statements in JSON-LD that a visitor should be able to find on the page. */
function claims(document: PageDocument): { label: string; value: string; found: boolean }[] {
  const haystack = comparable([document.text, document.title ?? ''].join(' '));
  const present = (value: string): boolean => haystack.includes(comparable(value));
  const result = new Map<string, { label: string; value: string; found: boolean }>();
  const add = (label: string, value: string, found: boolean): void => {
    if (value.trim() !== '') result.set(`${label}:${value}`, { label, value, found });
  };
  for (const node of document.schema) {
    if (result.size >= MAX_CLAIMS) break;
    if (node.types.some((type) => ARTICLE_TYPES.has(type)) && node.topLevel) {
      for (const value of strings(node.data['headline']).slice(0, 5)) add('headline', value, present(value));
      for (const value of names(node.data['author']).slice(0, 50)) add('author', value, present(value));
    }
    if (node.types.some((type) => PRODUCT_TYPES.has(type)) && node.topLevel) {
      for (const value of strings(node.data['name'])) add('product', value, present(value));
      const offers = [node.data['offers']].flat().filter(isRecord).slice(0, 20);
      for (const offer of offers) {
        for (const value of strings(offer['price'])) add('price', value, priceVisible(value, document.text));
      }
    }
    if (isOrganization(node) && node.topLevel) {
      for (const value of strings(node.data['name'])) add('organization', value, present(value));
    }
  }
  return [...result.values()];
}

function priceVisible(price: string, text: string): boolean {
  const value = Number(price);
  if (!Number.isFinite(value)) return text.includes(price);
  const variants = ['en-US', 'de-DE', 'fr-FR', 'de-CH'].flatMap((locale) =>
    [true, false].flatMap((useGrouping) => [
      new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping }).format(value),
      ...(Number.isInteger(value) ? [new Intl.NumberFormat(locale, { maximumFractionDigits: 0, useGrouping }).format(value)] : []),
    ]),
  );
  const normalized = text.replace(/[\u00a0\u202f]/g, ' ').replace(/’/g, "'");
  return variants.some((variant) => {
    const wanted = variant.replace(/[\u00a0\u202f]/g, ' ').replace(/’/g, "'");
    for (let at = normalized.indexOf(wanted); at !== -1; at = normalized.indexOf(wanted, at + 1)) {
      if (!/\d/.test(normalized[at - 1] ?? '') && !/\d/.test(normalized[at + wanted.length] ?? '')) return true;
    }
    return false;
  });
}

export const structuredDataRules: Rule[] = [
  documentRule(
    {
      id: 'GEO-SD-001', category, weight: 3,
      title: t('JSON-LD present', 'JSON-LD vorhanden'),
      description: t('Structured data states facts about a page explicitly.', 'Strukturierte Daten benennen Fakten über eine Seite ausdrücklich.'),
      logic: t('pass: at least one JSON-LD block. warning: only Microdata or RDFa. fail: no structured data.', 'pass: mindestens ein JSON-LD-Block. warning: nur Microdata oder RDFa. fail: keine strukturierten Daten.'),
      recommendation: t('Describe the page in JSON-LD with the matching schema.org type.', 'Beschreibe die Seite in JSON-LD mit dem passenden schema.org-Typ.'),
    },
    (document) => {
      if (document.jsonLd.length > 0) {
        const types = [...new Set(document.schema.flatMap((node) => node.types))];
        return pass(t(`${document.jsonLd.length} JSON-LD block(s).`, `${document.jsonLd.length} JSON-LD-Block/Blöcke.`), types.length > 0 ? { excerpt: types.join(', ') } : {});
      }
      const other = [...elements(document.root)].some((el) => attribute(el, 'itemtype') !== null || attribute(el, 'typeof') !== null);
      return other
        ? warning(t('Only Microdata or RDFa found.', 'Nur Microdata oder RDFa gefunden.'))
        : fail(t('No structured data found.', 'Keine strukturierten Daten gefunden.'));
    },
  ),
  documentRule(
    {
      id: 'GEO-SD-002', category, weight: 4,
      title: t('Valid JSON-LD syntax', 'Gültige JSON-LD-Syntax'),
      description: t('A single syntax error makes the whole block unreadable.', 'Ein einziger Syntaxfehler macht den ganzen Block unlesbar.'),
      logic: t('pass: every block is valid JSON (object or array of objects). fail: at least one block is not. not applicable: no JSON-LD.', 'pass: jeder Block ist gültiges JSON (Objekt oder Array von Objekten). fail: mindestens ein Block ist es nicht. not applicable: kein JSON-LD.'),
      recommendation: t('Fix the syntax error. Typical causes are trailing commas, unescaped quotes and HTML inside the block.', 'Behebe den Syntaxfehler. Typische Ursachen sind überzählige Kommas, nicht maskierte Anführungszeichen und HTML im Block.'),
    },
    ({ jsonLd }) => {
      if (jsonLd.length === 0) return noJsonLd();
      const broken = jsonLd.filter((block) => block.error !== null);
      if (broken.length === 0) return pass(t(`${jsonLd.length} valid block(s).`, `${jsonLd.length} gültige(r) Block/Blöcke.`));
      return fail(t(`${broken.length} of ${jsonLd.length} blocks are invalid.`, `${broken.length} von ${jsonLd.length} Blöcken sind ungültig.`), broken.map((block) => ({ message: t('Parser message:', 'Meldung des Parsers:'), excerpt: block.error ?? '' })));
    },
  ),
  documentRule(
    {
      id: 'GEO-SD-003', category, weight: 3,
      title: t('schema.org context and types', 'schema.org-Kontext und -Typen'),
      description: t('Without context and type, JSON-LD has no defined meaning.', 'Ohne Kontext und Typ hat JSON-LD keine definierte Bedeutung.'),
      logic: t('pass: all valid blocks declare schema.org and every top-level object has a type. warning: some do. fail: none does. not applicable: no valid JSON-LD.', 'pass: alle gültigen Blöcke deklarieren schema.org und jedes Objekt der obersten Ebene hat einen Typ. warning: einige. fail: keiner. not applicable: kein gültiges JSON-LD.'),
      recommendation: t('Add "@context": "https://schema.org" and an "@type" to every object.', 'Ergänze "@context": "https://schema.org" und bei jedem Objekt einen "@type".'),
    },
    ({ jsonLd }) => {
      const valid = jsonLd.filter((block) => block.error === null);
      if (valid.length === 0) return noJsonLd();
      const good = valid.filter((block) => block.schemaOrgContext && block.untyped === 0 && block.nodes.length > 0).length;
      const message = t(`${good} of ${valid.length} blocks have context and types.`, `${good} von ${valid.length} Blöcken haben Kontext und Typen.`);
      return good === valid.length ? pass(message) : good > 0 ? warning(message) : fail(message);
    },
  ),
  documentRule(
    {
      id: 'GEO-SD-004', category, weight: 3,
      title: t('Key properties', 'Zentrale Eigenschaften'),
      description: t('Organizations, people, articles and products need their identifying properties.', 'Organisationen, Personen, Artikel und Produkte brauchen ihre identifizierenden Eigenschaften.'),
      logic: t('Essential: name (articles: headline). Expected: author and datePublished for articles; description or image and offers, review or aggregateRating for products; url for top-level organizations. pass: complete. warning: expected properties missing. fail: an essential property is missing. not applicable: none of these types.', 'Unverzichtbar: name (Artikel: headline). Erwartet: author und datePublished bei Artikeln; description oder image sowie offers, review oder aggregateRating bei Produkten; url bei Organisationen der obersten Ebene. pass: vollständig. warning: erwartete Eigenschaften fehlen. fail: eine unverzichtbare Eigenschaft fehlt. not applicable: keiner dieser Typen.'),
      recommendation: t('Complete the missing properties with the same facts that are visible on the page.', 'Ergänze die fehlenden Eigenschaften mit denselben Fakten, die auf der Seite sichtbar sind.'),
    },
    ({ schema }) => {
      const checked = schema.filter((node) => !isReference(node)).flatMap((node) => {
        const required = requirements(node);
        if (!required) return [];
        const absent = (list: string[]): string[] => list.filter((group) => !group.split('|').some((key) => hasValue(node.data[key])));
        return [{ type: required.type, essential: absent(required.essential), expected: absent(required.expected) }];
      });
      if (checked.length === 0) return notApplicable(t('No organization, person, article or product described.', 'Keine Organisation, Person, kein Artikel oder Produkt beschrieben.'));
      const incomplete = checked.filter((node) => node.essential.length + node.expected.length > 0);
      if (incomplete.length === 0) return pass(t(`${checked.length} complete object(s).`, `${checked.length} vollständige(s) Objekt(e).`), { excerpt: checked.map((node) => node.type).join(', ') });
      const message = t(`${incomplete.length} of ${checked.length} objects are incomplete.`, `${incomplete.length} von ${checked.length} Objekten sind unvollständig.`);
      const extra = { excerpt: incomplete.map((node) => `${node.type}: ${[...node.essential, ...node.expected].join(', ')}`).join('; ') };
      return incomplete.some((node) => node.essential.length > 0) ? fail(message, extra) : warning(message, extra);
    },
  ),
  documentRule(
    {
      id: 'GEO-SD-005', category, weight: 2,
      title: t('Match with visible content', 'Übereinstimmung mit sichtbaren Inhalten'),
      description: t('Structured data must not claim anything visitors cannot see.', 'Strukturierte Daten dürfen nichts behaupten, was Besucher nicht sehen.'),
      logic: t('Compares headline, author, product name, price and organization name with visible text and title, ignoring case, accents and punctuation. pass: all found. warning: some missing. fail: none found. not applicable: nothing to compare.', 'Vergleicht Überschrift, Autor, Produktname, Preis und Organisationsname mit sichtbarem Text und Titel, ohne Groß-/Kleinschreibung, Akzente und Satzzeichen. pass: alle gefunden. warning: einige fehlen. fail: keine gefunden. not applicable: nichts zu vergleichen.'),
      recommendation: t('Bring structured data and visible text in line. Correct outdated prices, names and headlines.', 'Bringe strukturierte Daten und sichtbaren Text in Einklang. Korrigiere veraltete Preise, Namen und Überschriften.'),
    },
    (document) => {
      const all = claims(document);
      if (all.length === 0) return notApplicable(t('No comparable statements.', 'Keine vergleichbaren Angaben.'));
      const missing = all.filter((claim) => !claim.found);
      const message = t(`${all.length - missing.length} of ${all.length} statements are visible on the page.`, `${all.length - missing.length} von ${all.length} Angaben sind auf der Seite sichtbar.`);
      if (missing.length === 0) return pass(message);
      const extra = { excerpt: missing.map((claim) => `${claim.label}: ${claim.value}`).join('; ') };
      return missing.length === all.length ? fail(message, extra) : warning(message, extra);
    },
  ),
];
