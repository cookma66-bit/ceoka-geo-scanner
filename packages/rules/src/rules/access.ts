import type { Evidence, PageSnapshot, Rule, RuleOutcome, SiteSnapshot } from '@ceoka/geo-core';
import { attribute, byTag, checkRobots, elements, parseRobots } from '@ceoka/geo-crawler';
import { AI_CRAWLERS, type AiCrawler, type CrawlerPurpose } from '../ai-crawlers.js';
import { documentRule, fail, notApplicable, pageRule, pass, siteRule, t, unknown, warning } from '../define.js';
import { isInvisible } from '../document.js';
import { collapse } from '../text.js';

const category = 'access';

const REFUSED = new Set([401, 403, 407, 429]);

function crawlerAccess(site: SiteSnapshot, purpose: CrawlerPurpose) {
  const file = parseRobots(site.robots.body ?? '');
  const urls = [...new Set(site.pages.map((page) => page.finalUrl))];
  return AI_CRAWLERS.filter((crawler) => crawler.purpose === purpose).map((crawler) => ({
    crawler,
    blocked: urls.filter((url) => !checkRobots(file, crawler.token, url).allowed),
    total: urls.length,
  }));
}

function crawlerEvidence({ crawler, blocked, total }: ReturnType<typeof crawlerAccess>[number]): Evidence {
  const label = `${crawler.token} (${crawler.operator})`;
  const note = (language: 'en' | 'de'): string => (crawler.note ? ` ${crawler.note[language]}` : '');
  return {
    message: t(
      `${label}: ${blocked.length} of ${total} checked pages blocked.${note('en')}`,
      `${label}: ${blocked.length} von ${total} geprüften Seiten gesperrt.${note('de')}`,
    ),
  };
}

/** Outcome when robots.txt itself decides, or `null` when its rules have to be evaluated. */
function robotsState(site: SiteSnapshot): RuleOutcome | null {
  switch (site.robots.state) {
    case 'found':
      return null;
    case 'missing':
      return pass(t('No robots.txt exists, so no crawler is restricted.', 'Es gibt keine robots.txt, daher ist kein Crawler eingeschränkt.'));
    case 'server_error':
      return fail(
        t(
          `robots.txt answers with status ${site.robots.status}. Crawlers must treat this as a complete block.`,
          `robots.txt antwortet mit Status ${site.robots.status}. Crawler müssen das als vollständige Sperre werten.`,
        ),
      );
    default:
      return unknown(t('robots.txt could not be retrieved.', 'robots.txt konnte nicht abgerufen werden.'));
  }
}

function rateCrawlers(site: SiteSnapshot, purpose: CrawlerPurpose): RuleOutcome {
  const decided = robotsState(site);
  if (decided) return decided;
  const access = crawlerAccess(site, purpose);
  const restricted = access.filter((entry) => entry.blocked.length > 0);
  if (restricted.length === 0) {
    const tokens = access.map((entry: { crawler: AiCrawler }) => entry.crawler.token).join(', ');
    return pass(t(`Allowed on all checked pages: ${tokens}.`, `Auf allen geprüften Seiten erlaubt: ${tokens}.`));
  }
  const evidence = restricted.map(crawlerEvidence);
  const message = t(
    `${restricted.length} of ${access.length} crawlers are restricted by robots.txt.`,
    `${restricted.length} von ${access.length} Crawlern sind durch robots.txt eingeschränkt.`,
  );
  const allBlocked = access.every((entry) => entry.blocked.length === entry.total);
  return allBlocked ? fail(message, evidence) : warning(message, evidence);
}

/** Directives from `meta robots` and `X-Robots-Tag`, by crawler name (`*` for all). */
export function robotsDirectives(page: PageSnapshot, metas: { name: string; content: string }[]) {
  const directives: { agent: string; value: string; source: string }[] = [];
  const add = (agent: string, list: string, source: string): void => {
    for (const value of list.toLowerCase().split(',')) {
      if (value.trim()) directives.push({ agent, value: value.trim().replace(/\s*:\s*/, ':'), source });
    }
  };
  for (const line of (page.headers['x-robots-tag'] ?? '').split('\n')) {
    let agent = '*';
    for (const part of line.split(',')) {
      const match = /^\s*([a-z][\w-]*)\s*:\s*(.*)$/i.exec(part);
      const name = match?.[1]?.toLowerCase();
      if (name && !/^(?:max-|unavailable_after)/.test(name)) {
        agent = name;
        add(agent, match?.[2] ?? '', 'X-Robots-Tag');
      } else {
        add(agent, part, 'X-Robots-Tag');
      }
    }
  }
  for (const { name, content } of metas) add(name === 'robots' ? '*' : name, content, `meta ${name}`);
  return directives;
}

const BOT_NAMES = new Set(AI_CRAWLERS.map((crawler) => crawler.token.toLowerCase()));

export const accessRules: Rule[] = [
  pageRule(
    {
      id: 'GEO-ACC-001', category, weight: 5, critical: true,
      title: t('HTTP status', 'HTTP-Status'),
      description: t('Pages must answer with a success status to be read at all.', 'Seiten müssen mit einem Erfolgsstatus antworten, um überhaupt gelesen zu werden.'),
      logic: t(
        'pass: 2xx. fail: any other final status. unknown: no response, 401/403/407/429 (the server refuses this scanner, other crawlers may be treated differently) or robots.txt forbids the scan.',
        'pass: 2xx. fail: jeder andere endgültige Status. unknown: keine Antwort, 401/403/407/429 (der Server lehnt diesen Scanner ab, andere Crawler werden eventuell anders behandelt) oder robots.txt verbietet den Abruf.',
      ),
      recommendation: t('Make sure the page answers with status 200. Fix server errors and update links that lead to missing pages.', 'Sorge dafür, dass die Seite mit Status 200 antwortet. Behebe Serverfehler und korrigiere Links auf fehlende Seiten.'),
    },
    ({ page }) => {
      if (page.status === null) {
        const code = page.error?.code ?? 'NETWORK_ERROR';
        return unknown(t(`No response could be evaluated (${code}).`, `Es konnte keine Antwort ausgewertet werden (${code}).`), page.error ? { excerpt: page.error.message } : {});
      }
      const message = t(`Final status: ${page.status}.`, `Endgültiger Status: ${page.status}.`);
      if (page.status >= 200 && page.status < 300) return pass(message);
      if (REFUSED.has(page.status)) {
        return unknown(t(`The server refuses this scanner with status ${page.status}. Check firewall and bot protection rules for AI crawlers.`, `Der Server lehnt diesen Scanner mit Status ${page.status} ab. Prüfe Firewall- und Bot-Schutz-Regeln für KI-Crawler.`));
      }
      return fail(message);
    },
  ),
  pageRule(
    {
      id: 'GEO-ACC-002', category, weight: 2,
      title: t('Redirects', 'Weiterleitungen'),
      description: t('Short, secure redirect chains save crawl budget and avoid dead ends.', 'Kurze, sichere Weiterleitungsketten sparen Crawl-Budget und vermeiden Sackgassen.'),
      logic: t('pass: at most 1 redirect. warning: 2–3 redirects. fail: more than 3, a loop, an invalid target or a step from https to http. unknown: no response.', 'pass: höchstens 1 Weiterleitung. warning: 2–3 Weiterleitungen. fail: mehr als 3, eine Schleife, ein ungültiges Ziel oder ein Wechsel von https zu http. unknown: keine Antwort.'),
      recommendation: t('Link and redirect directly to the final https address.', 'Verlinke und leite direkt auf die endgültige https-Adresse weiter.'),
    },
    ({ page }) => {
      const chain = [page.requestedUrl, ...page.redirects.map((hop) => hop.to)].join(' → ');
      const code = page.error?.code ?? '';
      if (['TOO_MANY_REDIRECTS', 'REDIRECT_LOOP', 'INVALID_REDIRECT'].includes(code)) {
        return fail(t(`The redirect chain is broken (${code}).`, `Die Weiterleitungskette ist fehlerhaft (${code}).`), { excerpt: chain });
      }
      if (page.status === null) return unknown(t('No response could be evaluated.', 'Es konnte keine Antwort ausgewertet werden.'));
      const count = page.redirects.length;
      const message = t(`${count} redirect(s).`, `${count} Weiterleitung(en).`);
      const extra = count > 0 ? { excerpt: chain } : {};
      if (page.redirects.some((hop) => hop.from.startsWith('https:') && hop.to.startsWith('http:'))) {
        return fail(t('A redirect leads from https to http.', 'Eine Weiterleitung führt von https zu http.'), extra);
      }
      return count <= 1 ? pass(message, extra) : count <= 3 ? warning(message, extra) : fail(message, extra);
    },
  ),
  siteRule(
    {
      id: 'GEO-ACC-003', category, weight: 2,
      title: t('robots.txt is usable', 'robots.txt ist auswertbar'),
      description: t('An unreadable robots.txt can lock out every crawler.', 'Eine unlesbare robots.txt kann sämtliche Crawler aussperren.'),
      logic: t('pass: readable, or missing with a 4xx status (RFC 9309: no restrictions). warning: HTML instead of rules, or invalid lines. fail: 5xx status. unknown: no response.', 'pass: lesbar oder mit 4xx-Status nicht vorhanden (RFC 9309: keine Einschränkungen). warning: HTML statt Regeln oder ungültige Zeilen. fail: 5xx-Status. unknown: keine Antwort.'),
      recommendation: t('Serve robots.txt as plain text with status 200 and only valid "name: value" lines.', 'Liefere robots.txt als reinen Text mit Status 200 und ausschließlich gültigen „Name: Wert“-Zeilen aus.'),
    },
    ({ site }) => {
      const decided = robotsState(site);
      if (decided) return decided;
      const body = site.robots.body ?? '';
      if (/^\s*<(?:!doctype|html)/i.test(body)) {
        return warning(t('The address /robots.txt returns an HTML page.', 'Die Adresse /robots.txt liefert eine HTML-Seite.'));
      }
      const { invalidLines, groups } = parseRobots(body);
      if (invalidLines > 0) return warning(t(`${invalidLines} invalid line(s).`, `${invalidLines} ungültige Zeile(n).`));
      return pass(t(`Readable, ${groups.length} group(s).`, `Lesbar, ${groups.length} Gruppe(n).`));
    },
  ),
  siteRule(
    {
      id: 'GEO-ACC-004', category, weight: 6, critical: true,
      title: t('AI search crawlers', 'KI-Suchcrawler'),
      description: t('Search crawlers build the indexes that answer engines cite from.', 'Suchcrawler bauen die Indizes auf, aus denen Antwortmaschinen zitieren.'),
      logic: t('Evaluates robots.txt for every known search crawler and every checked page. pass: none blocked. warning: some blocked. fail: all blocked on all pages, or robots.txt answers 5xx. unknown: robots.txt not retrievable.', 'Wertet robots.txt für jeden bekannten Suchcrawler und jede geprüfte Seite aus. pass: keiner gesperrt. warning: einige gesperrt. fail: alle auf allen Seiten gesperrt oder robots.txt antwortet mit 5xx. unknown: robots.txt nicht abrufbar.'),
      recommendation: t('Allow the search crawlers you want to be found by in robots.txt. This is independent of training crawlers.', 'Erlaube in robots.txt die Suchcrawler, über die du gefunden werden möchtest. Das ist unabhängig von Trainingscrawlern.'),
    },
    ({ site }) => rateCrawlers(site, 'search'),
  ),
  siteRule(
    {
      id: 'GEO-ACC-005', category, weight: 2,
      title: t('User-initiated fetches', 'Nutzerinitiierte Abrufe'),
      description: t('Assistants fetch a page live when a person asks about it.', 'Assistenten rufen eine Seite live ab, wenn eine Person danach fragt.'),
      logic: t('Same logic as GEO-ACC-004 for user-initiated fetchers. Some operators state that robots.txt may not apply to them; this is shown as a note.', 'Gleiche Logik wie GEO-ACC-004 für nutzerinitiierte Abrufe. Einige Betreiber geben an, dass robots.txt für sie möglicherweise nicht gilt; das wird als Hinweis angezeigt.'),
      recommendation: t('Allow user-initiated fetchers so assistants can open your pages when people ask for them.', 'Erlaube nutzerinitiierte Abrufe, damit Assistenten deine Seiten auf Nachfrage öffnen können.'),
    },
    ({ site }) => rateCrawlers(site, 'user'),
  ),
  siteRule(
    {
      id: 'GEO-ACC-006', category, weight: 0,
      title: t('Training crawlers (information)', 'Trainingscrawler (Information)'),
      description: t('Allowing or blocking training crawlers is a legitimate decision of the site owner.', 'Trainingscrawler zu erlauben oder zu sperren ist eine legitime Entscheidung des Websitebetreibers.'),
      logic: t('Never affects the score. pass: the policy could be determined, whether it allows or blocks. unknown: robots.txt not retrievable.', 'Beeinflusst den Score nie. pass: Die Regelung konnte ermittelt werden, unabhängig davon, ob sie erlaubt oder sperrt. unknown: robots.txt nicht abrufbar.'),
      recommendation: t('Decide deliberately whether your content may be used for training and state it in robots.txt.', 'Entscheide bewusst, ob deine Inhalte für Training genutzt werden dürfen, und lege das in robots.txt fest.'),
    },
    ({ site }) => {
      if (site.robots.state !== 'found') {
        const state = robotsState(site);
        return site.robots.state === 'missing' && state ? state : unknown(t('The policy could not be determined.', 'Die Regelung konnte nicht ermittelt werden.'));
      }
      const access = crawlerAccess(site, 'training');
      const blocked = access.filter((entry) => entry.blocked.length > 0);
      return pass(
        t(`${blocked.length} of ${access.length} training crawlers are restricted. This is not rated.`, `${blocked.length} von ${access.length} Trainingscrawlern sind eingeschränkt. Das wird nicht bewertet.`),
        blocked.map(crawlerEvidence),
      );
    },
  ),
  documentRule(
    {
      id: 'GEO-ACC-007', category, weight: 4, critical: true,
      title: t('Meta robots and X-Robots-Tag', 'Meta-Robots und X-Robots-Tag'),
      description: t('Indexing directives can exclude a readable page from search and answers.', 'Indexierungsanweisungen können eine lesbare Seite von Suche und Antworten ausschließen.'),
      logic: t('fail: noindex or none for all crawlers. warning: nosnippet, max-snippet:0 or noarchive for all, or noindex/none/nosnippet for a single known search or AI crawler. pass: otherwise.', 'fail: noindex oder none für alle Crawler. warning: nosnippet, max-snippet:0 oder noarchive für alle oder noindex/none/nosnippet für einen einzelnen bekannten Such- oder KI-Crawler. pass: sonst.'),
      recommendation: t('Remove noindex and snippet restrictions from pages that should appear in AI answers.', 'Entferne noindex und Snippet-Beschränkungen von Seiten, die in KI-Antworten erscheinen sollen.'),
    },
    (document, { page }) => {
      const metas = [...document.meta].flatMap(([name, contents]) =>
        name === 'robots' || BOT_NAMES.has(name) ? contents.map((content) => ({ name, content })) : [],
      );
      const found = robotsDirectives(page, metas);
      const describe = (list: typeof found): { excerpt: string } => ({
        excerpt: list.map((d) => `${d.source}: ${d.agent === '*' ? '' : `${d.agent} `}${d.value}`).join('; '),
      });
      const blocking = found.filter((d) => d.agent === '*' && (d.value === 'noindex' || d.value === 'none'));
      if (blocking.length > 0) return fail(t('The page is excluded from indexing.', 'Die Seite ist von der Indexierung ausgeschlossen.'), describe(blocking));
      const limiting = found.filter((d) =>
        d.agent === '*'
          ? ['nosnippet', 'max-snippet:0', 'noarchive'].includes(d.value)
          : BOT_NAMES.has(d.agent) && ['noindex', 'none', 'nosnippet', 'max-snippet:0'].includes(d.value),
      );
      if (limiting.length > 0) return warning(t('Directives restrict the use of the content.', 'Anweisungen schränken die Nutzung der Inhalte ein.'), describe(limiting));
      return pass(t('No restricting directives.', 'Keine einschränkenden Anweisungen.'));
    },
  ),
  documentRule(
    {
      id: 'GEO-ACC-008', category, weight: 2,
      title: t('Relevant content as text', 'Relevante Inhalte als Text'),
      description: t('Machines read text. Information that exists only in images or embedded frames gets lost.', 'Maschinen lesen Text. Informationen, die nur in Bildern oder eingebetteten Rahmen stehen, gehen verloren.'),
      logic: t('fail: fewer than 50 visible words. warning: fewer than 150 words, or more than 30 % of the images have no alt attribute (alt="" counts as deliberately decorative). pass: otherwise.', 'fail: weniger als 50 sichtbare Wörter. warning: weniger als 150 Wörter oder mehr als 30 % der Bilder ohne alt-Attribut (alt="" gilt als bewusst dekorativ). pass: sonst.'),
      recommendation: t('Provide key information as HTML text and describe informative images in the alt attribute.', 'Stelle wichtige Informationen als HTML-Text bereit und beschreibe informative Bilder im alt-Attribut.'),
    },
    (document) => {
      const images = [...elements(document.root, isInvisible)].filter((el) => el.tagName === 'img' && attribute(el, 'aria-hidden') !== 'true');
      const missing = images.filter((img) => attribute(img, 'alt') === null).length;
      const message = t(
        `${document.words} visible words, ${missing} of ${images.length} images without an alt attribute.`,
        `${document.words} sichtbare Wörter, ${missing} von ${images.length} Bildern ohne alt-Attribut.`,
      );
      if (document.words < 50) return fail(message);
      if (document.words < 150 || (images.length > 0 && missing / images.length > 0.3)) return warning(message);
      return pass(message);
    },
  ),
  documentRule(
    {
      id: 'GEO-ACC-009', category, weight: 2, critical: true,
      title: t('Independence from JavaScript', 'Unabhängigkeit von JavaScript'),
      description: t('Many AI crawlers do not execute JavaScript and see only the delivered HTML.', 'Viele KI-Crawler führen kein JavaScript aus und sehen nur das ausgelieferte HTML.'),
      logic: t('Heuristic on the raw HTML, no script is executed. fail: fewer than 50 visible words together with an empty application container, a "please enable JavaScript" notice or at least 3 external scripts. warning: fewer than 150 words together with one of these signals. pass: otherwise.', 'Heuristik auf dem Roh-HTML, es wird kein Skript ausgeführt. fail: weniger als 50 sichtbare Wörter zusammen mit einem leeren App-Container, einem „Bitte JavaScript aktivieren“-Hinweis oder mindestens 3 externen Skripten. warning: weniger als 150 Wörter zusammen mit einem dieser Signale. pass: sonst.'),
      recommendation: t('Deliver the main content in the initial HTML, for example with server-side rendering or static generation.', 'Liefere den Hauptinhalt bereits im ersten HTML aus, zum Beispiel per Server-Side-Rendering oder statischer Generierung.'),
    },
    (document) => {
      const signals: string[] = [];
      const mounts = [...elements(document.root)].filter(
        (el) => /^(?:root|app|__next|__nuxt|___gatsby|svelte|q-app)$/.test(attribute(el, 'id') ?? '') || el.tagName === 'app-root',
      );
      if (mounts.some((el) => el.childNodes.every((node) => !('tagName' in node)))) signals.push('empty application container');
      const notices = byTag(document.root, 'noscript').map((el) => collapse(el.childNodes.map((node) => ('value' in node ? node.value : '')).join(' ')));
      if (notices.some((text) => /javascript/i.test(text) && /enable|activate|aktivier|einschalt|need|require|benötig/i.test(text))) signals.push('noscript notice');
      const scripts = byTag(document.root, 'script').filter((el) => attribute(el, 'src') !== null).length;
      if (scripts >= 3) signals.push(`${scripts} external scripts`);
      const message = t(`${document.words} visible words without JavaScript.`, `${document.words} sichtbare Wörter ohne JavaScript.`);
      const extra = signals.length > 0 ? { excerpt: signals.join(', ') } : {};
      if (signals.length > 0 && document.words < 50) return fail(message, extra);
      if (signals.length > 0 && document.words < 150) return warning(message, extra);
      return pass(message);
    },
  ),
];

export const llmsTxtRule: Rule = siteRule(
  {
    id: 'GEO-TEC-006', category: 'technical', weight: 0, experimental: true,
    title: t('llms.txt (experimental)', 'llms.txt (experimentell)'),
    description: t('A proposed convention without confirmed use by the major AI providers.', 'Eine vorgeschlagene Konvention ohne bestätigte Nutzung durch die großen KI-Anbieter.'),
    logic: t('Never affects the score. pass: present and not an HTML page. warning: the address returns HTML. not applicable: missing. unknown: not retrievable.', 'Beeinflusst den Score nie. pass: vorhanden und keine HTML-Seite. warning: Die Adresse liefert HTML. not applicable: nicht vorhanden. unknown: nicht abrufbar.'),
    recommendation: t('If you use llms.txt, serve it as plain Markdown text. There is no need to add one.', 'Wenn du llms.txt nutzt, liefere sie als reinen Markdown-Text aus. Du musst keine anlegen.'),
  },
  ({ site: { llmsTxt } }) => {
    if (llmsTxt.state === 'missing') return notApplicable(t('Not present. This has no effect on the score.', 'Nicht vorhanden. Das hat keinen Einfluss auf den Score.'));
    if (llmsTxt.state !== 'found') return unknown(t('llms.txt could not be retrieved.', 'llms.txt konnte nicht abgerufen werden.'));
    if (/^\s*</.test(llmsTxt.body ?? '') || /html/i.test(llmsTxt.contentType ?? '')) {
      return warning(t('The address /llms.txt returns an HTML page.', 'Die Adresse /llms.txt liefert eine HTML-Seite.'));
    }
    return pass(t('Present.', 'Vorhanden.'), { excerpt: collapse((llmsTxt.body ?? '').slice(0, 200)) });
  },
);
