import type { Rule } from '@ceoka/geo-core';
import { attribute } from '@ceoka/geo-crawler';
import { documentRule, fail, pass, siteRule, t, unknown, warning } from '../define.js';
import { linkElements } from '../document.js';
import { guessLanguage } from '../text.js';
import { llmsTxtRule } from './access.js';

const category = 'technical';

export const technicalRules: Rule[] = [
  documentRule(
    {
      id: 'GEO-TEC-001', category, weight: 1,
      title: t('Canonical address', 'Canonical-Adresse'),
      description: t('The canonical names the one address a page should be known by.', 'Der Canonical nennt die eine Adresse, unter der eine Seite bekannt sein soll.'),
      logic: t('Reads link rel="canonical" and the HTTP Link header. pass: exactly one absolute address on the same website. warning: none, relative, or pointing to another host. fail: several different ones or an invalid address.', 'Liest link rel="canonical" und den HTTP-Link-Header. pass: genau eine absolute Adresse auf derselben Website. warning: keine, relativ oder auf einen anderen Host zeigend. fail: mehrere verschiedene oder eine ungültige Adresse.'),
      recommendation: t('Set exactly one absolute canonical address per page.', 'Setze pro Seite genau eine absolute Canonical-Adresse.'),
    },
    (document, { page }) => {
      const header = [...(page.headers['link'] ?? '').matchAll(/<([^>]{1,2048})>\s*;\s*rel="?canonical"?/gi)].map((match) => match[1] ?? '');
      const values = [...new Set([...linkElements(document, 'canonical').map((el) => attribute(el, 'href')?.trim() ?? ''), ...header])];
      const [value] = values;
      if (value === undefined) return warning(t('No canonical address.', 'Keine Canonical-Adresse.'));
      const excerpt = { excerpt: values.join(' | ') };
      if (values.length > 1) return fail(t(`${values.length} contradicting canonical addresses.`, `${values.length} widersprüchliche Canonical-Adressen.`), excerpt);
      if (value === '' || !URL.canParse(value, document.url)) return fail(t('Invalid canonical address.', 'Ungültige Canonical-Adresse.'), excerpt);
      if (!URL.canParse(value)) return warning(t('The canonical address is relative.', 'Die Canonical-Adresse ist relativ.'), excerpt);
      if (new URL(value).hostname !== new URL(document.url).hostname) return warning(t('The canonical address points to another host.', 'Die Canonical-Adresse zeigt auf einen anderen Host.'), excerpt);
      return pass(t('One absolute canonical address.', 'Eine absolute Canonical-Adresse.'), excerpt);
    },
  ),
  siteRule(
    {
      id: 'GEO-TEC-002', category, weight: 1,
      title: t('XML sitemap', 'XML-Sitemap'),
      description: t('A sitemap helps crawlers find all relevant pages.', 'Eine Sitemap hilft Crawlern, alle relevanten Seiten zu finden.'),
      logic: t('Checks up to 3 sitemaps from robots.txt, otherwise /sitemap.xml. pass: a valid sitemap or compressed sitemap answers. warning: missing, or the answer is not a sitemap. unknown: not retrievable.', 'Prüft bis zu 3 Sitemaps aus robots.txt, sonst /sitemap.xml. pass: eine gültige oder komprimierte Sitemap antwortet. warning: nicht vorhanden oder die Antwort ist keine Sitemap. unknown: nicht abrufbar.'),
      recommendation: t('Provide an XML sitemap and name it in robots.txt.', 'Stelle eine XML-Sitemap bereit und nenne sie in robots.txt.'),
    },
    ({ site: { sitemaps } }) => {
      const valid = sitemaps.find((s) => s.state === 'found' && (/<(?:urlset|sitemapindex)[\s>]/i.test(s.body ?? '') || /gzip/i.test(s.contentType ?? '')));
      if (valid) {
        const entries = valid.body?.match(/<loc>/gi)?.length ?? 0;
        return pass(t(`Sitemap with ${entries} entries.`, `Sitemap mit ${entries} Einträgen.`), { url: valid.url });
      }
      if (sitemaps.length === 0 || sitemaps.every((s) => s.state === 'unavailable')) return unknown(t('The sitemap could not be retrieved.', 'Die Sitemap konnte nicht abgerufen werden.'));
      return warning(t('No valid sitemap found.', 'Keine gültige Sitemap gefunden.'), { excerpt: sitemaps.map((s) => `${s.url} (${s.status ?? '–'})`).join(', ') });
    },
  ),
  documentRule(
    {
      id: 'GEO-TEC-003', category, weight: 1,
      title: t('Page title', 'Seitentitel'),
      description: t('The title is the most important short description of a page.', 'Der Titel ist die wichtigste Kurzbeschreibung einer Seite.'),
      logic: t('pass: 10–70 characters. warning: shorter or longer. fail: missing.', 'pass: 10–70 Zeichen. warning: kürzer oder länger. fail: fehlt.'),
      recommendation: t('Write a unique title of 10–70 characters that names topic and brand.', 'Formuliere einen eindeutigen Titel mit 10–70 Zeichen, der Thema und Marke nennt.'),
    },
    ({ title }) => {
      if (!title) return fail(t('No title.', 'Kein Titel.'));
      const length = [...title].length;
      const message = t(`${length} characters.`, `${length} Zeichen.`);
      return length >= 10 && length <= 70 ? pass(message, { excerpt: title }) : warning(message, { excerpt: title });
    },
  ),
  documentRule(
    {
      id: 'GEO-TEC-004', category, weight: 1,
      title: t('Meta description', 'Meta-Beschreibung'),
      description: t('The description summarizes the page in one or two sentences.', 'Die Beschreibung fasst die Seite in ein bis zwei Sätzen zusammen.'),
      logic: t('pass: 50–200 characters. warning: shorter or longer. fail: missing.', 'pass: 50–200 Zeichen. warning: kürzer oder länger. fail: fehlt.'),
      recommendation: t('Summarize the page in 50–200 characters.', 'Fasse die Seite in 50–200 Zeichen zusammen.'),
    },
    ({ meta }) => {
      const description = meta.get('description')?.[0];
      if (!description) return fail(t('No meta description.', 'Keine Meta-Beschreibung.'));
      const length = [...description].length;
      const message = t(`${length} characters.`, `${length} Zeichen.`);
      return length >= 50 && length <= 200 ? pass(message, { excerpt: description }) : warning(message, { excerpt: description });
    },
  ),
  documentRule(
    {
      id: 'GEO-TEC-005', category, weight: 1,
      title: t('Language declaration', 'Sprachkennzeichnung'),
      description: t('The declared language controls processing and assignment to a market.', 'Die angegebene Sprache steuert Verarbeitung und Zuordnung zu einem Markt.'),
      logic: t('pass: valid lang attribute on html. warning: declared as English or German, but the text is clearly the other. fail: missing or invalid.', 'pass: gültiges lang-Attribut an html. warning: als Deutsch oder Englisch angegeben, der Text ist aber eindeutig die jeweils andere Sprache. fail: fehlt oder ungültig.'),
      recommendation: t('Set the lang attribute on the html element, for example lang="en" or lang="de".', 'Setze das lang-Attribut am html-Element, zum Beispiel lang="de" oder lang="en".'),
    },
    ({ lang, language, contentText }) => {
      if (!lang) return fail(t('No lang attribute.', 'Kein lang-Attribut.'));
      if (!isLanguageTag(lang)) return fail(t('Invalid language code.', 'Ungültiger Sprachcode.'), { excerpt: lang });
      const guess = guessLanguage(contentText);
      if (guess && (language === 'en' || language === 'de') && guess !== language) {
        return warning(t(`Declared "${lang}", but the text appears to be "${guess}".`, `Angegeben ist „${lang}“, der Text ist aber offenbar „${guess}“.`));
      }
      return pass(t(`Declared: ${lang}.`, `Angegeben: ${lang}.`));
    },
  ),
  llmsTxtRule,
];

function isLanguageTag(value: string): boolean {
  try {
    return Intl.getCanonicalLocales(value).length === 1;
  } catch {
    return false;
  }
}
