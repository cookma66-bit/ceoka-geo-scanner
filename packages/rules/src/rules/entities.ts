import type { Rule } from '@ceoka/geo-core';
import { attribute, byTag, elements, hasToken } from '@ceoka/geo-crawler';
import { documentRule, documentsRule, fail, notApplicable, pass, t, warning } from '../define.js';
import { ARTICLE_TYPES, isInvisible, linkElements, metaValue, visibleText, type PageDocument } from '../document.js';
import { hasValue, isRecord, names, strings } from '../json-ld.js';
import { comparable } from '../text.js';
import { isOrganization, isReference, PRODUCT_TYPES } from './structured-data.js';

const category = 'entities';
const unique = (values: string[]): string[] => [...new Map(values.map((value) => [comparable(value), value])).values()];

export function authorNames(document: PageDocument): string[] {
  const schema = document.schema
    .filter((node) => node.types.some((type) => ARTICLE_TYPES.has(type)))
    .flatMap((node) => names(node.data['author']));
  const meta = [metaValue(document, 'author')].filter((value) => value !== null);
  const marked = [...elements(document.root, isInvisible)]
    .filter((el) => hasToken(el, 'rel', 'author') || hasToken(el, 'itemprop', 'author'))
    .map((el) => visibleText(el));
  return unique([...schema, ...meta, ...marked].filter((value) => value !== '' && !/^https?:/i.test(value)));
}

const PRICE = /(?:[€$£]\s?\d|\d\s?(?:€|EUR|USD|CHF|GBP)(?![\p{L}\p{N}]))/gu;
const ADDRESS_TEXT =
  /\p{L}(?:straße|str\.|strasse|weg|platz|allee|gasse)\s\d{1,4}|\b\d{1,5}\s\p{Lu}\p{L}+\s(?:Street|St\.|Avenue|Ave\.|Road|Rd\.|Boulevard|Lane|Drive)(?!\p{L})/u;

export const entityRules: Rule[] = [
  documentsRule(
    {
      id: 'GEO-ENT-001', category, weight: 4,
      title: t('Organization identity', 'Unternehmensidentität'),
      description: t('Machines need to know who is behind a website.', 'Maschinen müssen erkennen, wer hinter einer Website steht.'),
      logic: t('pass: an Organization node (or subtype) with name and url or @id on any checked page. warning: only a name from an incomplete node, og:site_name or a copyright line. fail: no indication.', 'pass: ein Organization-Knoten (oder Untertyp) mit name und url oder @id auf einer geprüften Seite. warning: nur ein Name aus einem unvollständigen Knoten, og:site_name oder einer Copyright-Zeile. fail: kein Hinweis.'),
      recommendation: t('Describe your organization in JSON-LD with name, url, logo and sameAs profiles, ideally on the home page.', 'Beschreibe dein Unternehmen in JSON-LD mit name, url, logo und sameAs-Profilen, am besten auf der Startseite.'),
    },
    (documents) => {
      for (const document of documents) {
        for (const node of document.schema.filter(isOrganization)) {
          const [name] = strings(node.data['name']);
          if (name && (hasValue(node.data['url']) || hasValue(node.data['@id']))) {
            return pass(t('Organization described with name and address of its website.', 'Organisation mit Name und Website-Adresse beschrieben.'), { url: document.url, excerpt: name });
          }
        }
      }
      for (const document of documents) {
        const name =
          document.schema.filter(isOrganization).flatMap((node) => strings(node.data['name']))[0] ??
          metaValue(document, 'og:site_name') ??
          /(?:©|\(c\)|copyright)\s.{2,60}/iu.exec(document.text)?.[0];
        if (name) return warning(t('Only a weak indication of the organization.', 'Nur ein schwacher Hinweis auf die Organisation.'), { url: document.url, excerpt: name });
      }
      return fail(t('No indication of the organization behind the website.', 'Kein Hinweis auf die Organisation hinter der Website.'));
    },
  ),
  documentRule(
    {
      id: 'GEO-ENT-002', version: 2, category, weight: 2,
      title: t('Named authors', 'Benannte Autoren'),
      description: t('Articles need an identifiable author.', 'Artikel brauchen einen erkennbaren Autor.'),
      logic: t('Articles only (Article type, og:type=article with article:published_time, or a single article element with h1 and time). pass: author name in JSON-LD, meta author, rel="author" or itemprop="author". fail: none.', 'Nur Artikel (Article-Typ, og:type=article mit article:published_time oder ein einzelnes article-Element mit h1 und time). pass: Autorenname in JSON-LD, meta author, rel="author" oder itemprop="author". fail: keiner.'),
      recommendation: t('Name the author visibly and in the author property of the article.', 'Nenne den Autor sichtbar und in der Eigenschaft author des Artikels.'),
    },
    (document) => {
      if (!document.isArticle) return notApplicable(t('Not an article.', 'Kein Artikel.'));
      const authors = authorNames(document);
      return authors.length > 0
        ? pass(t('Author identified.', 'Autor erkannt.'), { excerpt: authors.join(', ') })
        : fail(t('No machine-readable author.', 'Kein maschinenlesbarer Autor.'));
    },
  ),
  documentsRule(
    {
      id: 'GEO-ENT-003', category, weight: 3,
      title: t('Consistent brand name', 'Einheitlicher Markenname'),
      description: t('One spelling across all sources makes a brand recognizable as one entity.', 'Eine Schreibweise in allen Quellen macht eine Marke als eine Entität erkennbar.'),
      logic: t('Collects names from og:site_name, application-name and WebSite nodes of all pages. pass: one name (one may contain the other) that also appears in visible text or title. warning: different names or never visible. fail: no source.', 'Sammelt Namen aus og:site_name, application-name und WebSite-Knoten aller Seiten. pass: ein Name (einer darf den anderen enthalten), der auch in sichtbarem Text oder Titel vorkommt. warning: verschiedene Namen oder nie sichtbar. fail: keine Quelle.'),
      recommendation: t('Use the same brand name in og:site_name, the WebSite node, the title and the visible text.', 'Verwende denselben Markennamen in og:site_name, im WebSite-Knoten, im Titel und im sichtbaren Text.'),
    },
    (documents) => {
      const found = unique(
        documents.flatMap((document) => [
          ...(document.meta.get('og:site_name') ?? []),
          ...(document.meta.get('application-name') ?? []),
          ...document.schema.filter((node) => node.types.includes('WebSite')).flatMap((node) => strings(node.data['name'])),
        ]),
      ).filter((name) => comparable(name) !== '');
      if (found.length === 0) return fail(t('No machine-readable brand name.', 'Kein maschinenlesbarer Markenname.'));
      const keys = found.map(comparable).sort((a, b) => a.length - b.length);
      const shortest = keys[0] ?? '';
      const extra = { excerpt: found.join(' | ') };
      if (!keys.every((key) => key.includes(shortest))) return warning(t(`${found.length} different names.`, `${found.length} verschiedene Namen.`), extra);
      const visible = documents.some((document) => comparable(`${document.title ?? ''} ${document.text}`).includes(shortest));
      return visible
        ? pass(t('Consistent and visible brand name.', 'Einheitlicher und sichtbarer Markenname.'), extra)
        : warning(t('The brand name never appears in visible text or titles.', 'Der Markenname erscheint weder in sichtbarem Text noch in Titeln.'), extra);
    },
  ),
  documentsRule(
    {
      id: 'GEO-ENT-004', category, weight: 2,
      title: t('Products and services', 'Produkte und Dienstleistungen'),
      description: t('Offers should be described as entities, not only as running text.', 'Angebote sollten als Entitäten beschrieben sein, nicht nur als Fließtext.'),
      logic: t('pass: a named Product, SoftwareApplication, Service or Offer node. warning: at least 2 visible prices without such a node. not applicable: neither.', 'pass: ein benannter Product-, SoftwareApplication-, Service- oder Offer-Knoten. warning: mindestens 2 sichtbare Preise ohne einen solchen Knoten. not applicable: weder noch.'),
      recommendation: t('Describe products as Product and services as Service in JSON-LD, including name and offer.', 'Beschreibe Produkte als Product und Dienstleistungen als Service in JSON-LD, inklusive Name und Angebot.'),
    },
    (documents) => {
      const described = documents.flatMap((document) =>
        document.schema
          .filter((node) => node.types.some((type) => PRODUCT_TYPES.has(type) || /Service$|^Offer$|^OfferCatalog$/.test(type)))
          .flatMap((node) => strings(node.data['name'])),
      );
      if (described.length > 0) return pass(t(`${unique(described).length} offer(s) described.`, `${unique(described).length} Angebot(e) beschrieben.`), { excerpt: unique(described).slice(0, 8).join(', ') });
      const priced = documents.find((document) => (document.contentText.match(PRICE)?.length ?? 0) >= 2);
      return priced
        ? warning(t('Prices are visible, but no product or service is described in structured data.', 'Preise sind sichtbar, aber kein Produkt und keine Dienstleistung ist strukturiert beschrieben.'), { url: priced.url })
        : notApplicable(t('No products, services or prices recognized.', 'Keine Produkte, Dienstleistungen oder Preise erkannt.'));
    },
  ),
  documentsRule(
    {
      id: 'GEO-ENT-005', category, weight: 2,
      title: t('Locations', 'Standorte'),
      description: t('Local providers need a machine-readable address.', 'Lokale Anbieter brauchen eine maschinenlesbare Adresse.'),
      logic: t('pass: a PostalAddress with street or city. warning: an address element or a recognizable street address in text only. not applicable: no address recognized. Text recognition covers common German and English formats.', 'pass: eine PostalAddress mit Straße oder Ort. warning: nur ein address-Element oder eine erkennbare Anschrift im Text. not applicable: keine Adresse erkannt. Die Texterkennung deckt gängige deutsche und englische Formate ab.'),
      recommendation: t('Add the address as PostalAddress to your Organization or LocalBusiness node.', 'Ergänze die Anschrift als PostalAddress in deinem Organization- oder LocalBusiness-Knoten.'),
    },
    (documents) => {
      for (const document of documents) {
        for (const node of document.schema) {
          if (!node.types.includes('PostalAddress')) continue;
          const parts = ['streetAddress', 'postalCode', 'addressLocality'].flatMap((key) => strings(node.data[key]));
          if (hasValue(node.data['streetAddress']) || hasValue(node.data['addressLocality'])) {
            return pass(t('Structured address found.', 'Strukturierte Adresse gefunden.'), { url: document.url, excerpt: parts.join(', ') });
          }
        }
      }
      for (const document of documents) {
        const element = byTag(document.root, 'address').map((el) => visibleText(el)).find((text) => /\d/.test(text));
        const excerpt = element ?? ADDRESS_TEXT.exec(document.text)?.[0];
        if (excerpt) return warning(t('Address only in text.', 'Adresse nur im Text.'), { url: document.url, excerpt });
      }
      return notApplicable(t('No address recognized.', 'Keine Adresse erkannt.'));
    },
  ),
  documentsRule(
    {
      id: 'GEO-ENT-006', category, weight: 2,
      title: t('Consistent entity references', 'Konsistente Entitätsverweise'),
      description: t('Stable identifiers connect statements about the same entity.', 'Stabile Kennungen verbinden Aussagen über dieselbe Entität.'),
      logic: t('Compares nodes with the same @id across all pages and checks sameAs. pass: no contradictions. warning: a sameAs value is not an absolute web address. fail: the same @id carries different names. not applicable: neither @id nor sameAs used.', 'Vergleicht Knoten mit derselben @id über alle Seiten und prüft sameAs. pass: keine Widersprüche. warning: ein sameAs-Wert ist keine absolute Webadresse. fail: dieselbe @id trägt verschiedene Namen. not applicable: weder @id noch sameAs verwendet.'),
      recommendation: t('Give every entity one @id with one name and link official profiles with full addresses in sameAs.', 'Gib jeder Entität eine @id mit einem Namen und verknüpfe offizielle Profile mit vollständigen Adressen in sameAs.'),
    },
    (documents) => {
      const byId = new Map<string, Set<string>>();
      const sameAs: string[] = [];
      let identified = 0;
      for (const document of documents) {
        for (const node of document.schema) {
          sameAs.push(...strings(node.data['sameAs']));
          const [id] = strings(node.data['@id']);
          if (!id || isReference(node)) continue;
          identified += 1;
          const key = URL.canParse(id, document.url) ? new URL(id, document.url).href : id;
          const known = byId.get(key) ?? new Set();
          for (const name of strings(node.data['name'])) known.add(comparable(name));
          byId.set(key, known);
        }
      }
      if (identified === 0 && sameAs.length === 0) return notApplicable(t('No identifiers used.', 'Keine Kennungen verwendet.'));
      const conflicts = [...byId].filter(([, known]) => known.size > 1);
      if (conflicts.length > 0) return fail(t(`${conflicts.length} identifier(s) with contradicting names.`, `${conflicts.length} Kennung(en) mit widersprüchlichen Namen.`), { excerpt: conflicts.map(([id]) => id).join(', ') });
      const invalid = sameAs.filter((value) => !/^https?:\/\/[^\s/]+/i.test(value));
      if (invalid.length > 0) return warning(t(`${invalid.length} invalid sameAs value(s).`, `${invalid.length} ungültige(r) sameAs-Wert(e).`), { excerpt: invalid.join(', ') });
      return pass(t(`${byId.size} identifier(s) and ${new Set(sameAs).size} profile link(s) without contradictions.`, `${byId.size} Kennung(en) und ${new Set(sameAs).size} Profilverweis(e) ohne Widersprüche.`));
    },
  ),
];

/** Whether an author is backed by a profile page, a description or linked profiles. */
export function authorDetails(document: PageDocument): string | null {
  const articles = document.schema.filter((node) => node.types.some((type) => ARTICLE_TYPES.has(type)));
  for (const node of articles.slice(0, 20)) {
    for (const author of [node.data['author']].flat().filter(isRecord).slice(0, 20)) {
      const resolved = document.schema.find((other) => author['@id'] !== undefined && other.data['@id'] === author['@id'] && !isReference(other))?.data ?? author;
      const key = ['url', 'sameAs', 'description', 'jobTitle'].find((name) => hasValue(resolved[name]));
      if (key) return key;
    }
  }
  if (linkElements(document, 'author').some((el) => attribute(el, 'href'))) return 'link rel="author"';
  return document.links.some((link) => hasToken(link.element, 'rel', 'author')) ? 'rel="author"' : null;
}
