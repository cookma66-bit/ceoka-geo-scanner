import type { Rule } from '@ceoka/geo-core';
import { attribute, byTag } from '@ceoka/geo-crawler';
import { documentRule, documentsRule, fail, notApplicable, pass, t, warning } from '../define.js';
import { ARTICLE_TYPES, metaValue, type PageDocument } from '../document.js';
import { hasValue, strings } from '../json-ld.js';
import { authorDetails, authorNames } from './entities.js';

const category = 'trust';

function validDate(value: string | null | undefined): string | null {
  return value && /^\d{4}-\d{2}/.test(value) && !Number.isNaN(Date.parse(value)) ? value : null;
}

function dates(document: PageDocument): { published: string | null; modified: string | null } {
  const articles = document.schema.filter((node) => node.types.some((type) => ARTICLE_TYPES.has(type)));
  const fromSchema = (key: string): string | undefined => articles.flatMap((node) => strings(node.data[key]))[0];
  const time = byTag(document.main ?? document.root, 'time').map((el) => attribute(el, 'datetime')).find((value) => validDate(value));
  return {
    published: validDate(fromSchema('datePublished')) ?? validDate(metaValue(document, 'article:published_time')) ?? time ?? null,
    modified: validDate(fromSchema('dateModified')) ?? validDate(metaValue(document, 'article:modified_time', 'og:updated_time')),
  };
}

const CONTACT = /\b(?:contact|kontakt|contacto|contatti|contato)\b/i;
const TRANSPARENCY: { id: string; pattern: RegExp }[] = [
  { id: 'imprint', pattern: /impressum|imprint|legal[\s_-]?notice|mentions[\s_-]l[ée]gales|aviso[\s_-]legal|note[\s_-]legali/i },
  { id: 'privacy', pattern: /privacy|datenschutz|confidentialit|privacidad|riservatezza/i },
  { id: 'about', pattern: /\babout\b|(?:über|ueber)[\s_-]?(?:uns|mich)|wer[\s_-]wir[\s_-]sind|[àa][\s_-]propos|sobre[\s_-]nosotros|chi[\s_-]siamo/i },
  { id: 'terms', pattern: /\bterms\b|\bagb\b|geschäftsbedingungen|conditions[\s_-]g[ée]n[ée]rales/i },
];

export const trustRules: Rule[] = [
  documentRule(
    {
      id: 'GEO-TRU-001', version: 2, category, weight: 2,
      title: t('Author information', 'Autoreninformationen'),
      description: t('A name gains weight when expertise can be verified.', 'Ein Name gewinnt an Gewicht, wenn die Fachkenntnis überprüfbar ist.'),
      logic: t('Articles only. pass: author with url, sameAs, description, jobTitle or a rel="author" link. warning: name only. fail: no author.', 'Nur Artikel. pass: Autor mit url, sameAs, description, jobTitle oder rel="author"-Link. warning: nur ein Name. fail: kein Autor.'),
      recommendation: t('Link the author to a profile page that shows role and expertise.', 'Verlinke den Autor mit einer Profilseite, die Rolle und Fachkenntnis zeigt.'),
    },
    (document) => {
      if (!document.isArticle) return notApplicable(t('Not an article.', 'Kein Artikel.'));
      const details = authorDetails(document);
      if (details) return pass(t(`Verifiable through ${details}.`, `Überprüfbar über ${details}.`));
      const authors = authorNames(document);
      return authors.length > 0
        ? warning(t('Author name without further information.', 'Autorenname ohne weitere Informationen.'), { excerpt: authors.join(', ') })
        : fail(t('No author given.', 'Kein Autor angegeben.'));
    },
  ),
  documentRule(
    {
      id: 'GEO-TRU-002', version: 2, category, weight: 2,
      title: t('External sources', 'Externe Quellen'),
      description: t('Links to independent sources make statements verifiable.', 'Links zu unabhängigen Quellen machen Aussagen überprüfbar.'),
      logic: t('Content below 300 words: not applicable. pass: at least 1 link to another website in the main content, social networks excluded. warning: none on a normal page. fail: none in an article.', 'Inhalte unter 300 Wörtern: not applicable. pass: mindestens 1 Link zu einer anderen Website im Hauptinhalt, soziale Netzwerke ausgenommen. warning: keiner auf einer normalen Seite. fail: keiner in einem Artikel.'),
      recommendation: t('Link the primary sources of important claims directly in the text.', 'Verlinke die Primärquellen wichtiger Aussagen direkt im Text.'),
    },
    (document) => {
      if (document.contentWords < 300) return notApplicable(t(`Only ${document.contentWords} words of content.`, `Nur ${document.contentWords} Wörter Inhalt.`));
      const social = /(?:^|\.)(?:facebook|instagram|linkedin|x|twitter|youtube|tiktok|pinterest|xing|whatsapp|threads)\.(?:com|net)$/i;
      const hosts = new Set(document.links.filter((link) => link.external && link.inContent).map((link) => new URL(link.href).hostname).filter((host) => !social.test(host)));
      if (hosts.size > 0) return pass(t(`Links to ${hosts.size} other website(s).`, `Links zu ${hosts.size} anderen Website(s).`), { excerpt: [...hosts].slice(0, 8).join(', ') });
      const message = t('No external source in the main content.', 'Keine externe Quelle im Hauptinhalt.');
      return document.isArticle ? fail(message) : warning(message);
    },
  ),
  documentRule(
    {
      id: 'GEO-TRU-003', version: 2, category, weight: 2,
      title: t('Publication and update date', 'Veröffentlichungs- und Aktualisierungsdatum'),
      description: t('Dates show how current a statement is.', 'Daten zeigen, wie aktuell eine Aussage ist.'),
      logic: t('Articles only. Reads JSON-LD, article: meta tags and time[datetime] in ISO 8601 format. pass: published and modified. warning: only one. fail: none.', 'Nur Artikel. Liest JSON-LD, article:-Metadaten und time[datetime] im Format ISO 8601. pass: Veröffentlichung und Änderung. warning: nur eines. fail: keines.'),
      recommendation: t('Provide datePublished and dateModified and show both on the page.', 'Gib datePublished und dateModified an und zeige beide auf der Seite.'),
    },
    (document) => {
      if (!document.isArticle) return notApplicable(t('Not an article.', 'Kein Artikel.'));
      const { published, modified } = dates(document);
      const message = t(`Published: ${published ? 'yes' : 'no'}, updated: ${modified ? 'yes' : 'no'}.`, `Veröffentlicht: ${published ? 'ja' : 'nein'}, aktualisiert: ${modified ? 'ja' : 'nein'}.`);
      const extra = { excerpt: [published, modified].filter(Boolean).join(' / ') };
      if (published && modified) return pass(message, extra);
      return published || modified ? warning(message, extra) : fail(message);
    },
  ),
  documentsRule(
    {
      id: 'GEO-TRU-004', category, weight: 2,
      title: t('Contact information', 'Kontaktinformationen'),
      description: t('Reachable operators appear more trustworthy.', 'Erreichbare Betreiber wirken vertrauenswürdiger.'),
      logic: t('Looks on all checked pages for mailto: and tel: links, contact pages and email, telephone or contactPoint in JSON-LD. pass: at least one. fail: none.', 'Sucht auf allen geprüften Seiten nach mailto:- und tel:-Links, Kontaktseiten sowie email, telephone oder contactPoint in JSON-LD. pass: mindestens eines. fail: keines.'),
      recommendation: t('Offer a clearly labelled contact page and at least one direct contact option.', 'Biete eine klar benannte Kontaktseite und mindestens eine direkte Kontaktmöglichkeit.'),
    },
    (documents) => {
      const found = new Set<string>();
      for (const document of documents) {
        for (const link of document.links) {
          if (/^mailto:/i.test(link.href)) found.add('mailto');
          else if (/^tel:/i.test(link.href)) found.add('tel');
          else if (!link.external && (CONTACT.test(link.text) || CONTACT.test(new URL(link.href).pathname))) found.add('contact page');
        }
        if (document.schema.some((node) => ['email', 'telephone', 'contactPoint'].some((key) => hasValue(node.data[key])))) found.add('JSON-LD');
      }
      return found.size > 0
        ? pass(t('Contact options found.', 'Kontaktmöglichkeiten gefunden.'), { excerpt: [...found].sort().join(', ') })
        : fail(t('No contact option found.', 'Keine Kontaktmöglichkeit gefunden.'));
    },
  ),
  documentsRule(
    {
      id: 'GEO-TRU-005', category, weight: 2,
      title: t('Transparency', 'Transparenz'),
      description: t('Imprint, privacy policy and self-description show who is responsible.', 'Impressum, Datenschutzerklärung und Selbstdarstellung zeigen, wer verantwortlich ist.'),
      logic: t('Looks for links to imprint, privacy policy, about page and terms (English, German, French, Spanish, Italian). pass: at least 2. warning: 1. fail: none. This is not a legal assessment.', 'Sucht Links zu Impressum, Datenschutz, Über-uns-Seite und AGB (Englisch, Deutsch, Französisch, Spanisch, Italienisch). pass: mindestens 2. warning: 1. fail: keiner. Das ist keine rechtliche Bewertung.'),
      recommendation: t('Link imprint, privacy policy and an about page on every page, for example in the footer.', 'Verlinke Impressum, Datenschutzerklärung und eine Über-uns-Seite auf jeder Seite, zum Beispiel im Footer.'),
    },
    (documents) => {
      const links = documents.flatMap((document) => document.links).filter((link) => !/^(?:mailto|tel):/i.test(link.href));
      const found = TRANSPARENCY.filter(({ pattern }) => links.some((link) => pattern.test(link.text) || pattern.test(new URL(link.href).pathname))).map(({ id }) => id);
      const message = t(`Found: ${found.join(', ') || 'none'}.`, `Gefunden: ${found.join(', ') || 'keine'}.`);
      return found.length >= 2 ? pass(message) : found.length === 1 ? warning(message) : fail(message);
    },
  ),
];
