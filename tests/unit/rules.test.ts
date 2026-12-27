import { describe, expect, it } from 'vitest';
import { AI_CRAWLERS, analyzeSnapshot, CATEGORIES, listRules, type SiteSnapshot } from '@ceoka/geo-scanner';
import { page, resource, result, robots, site, words } from '../helpers/snapshot.js';

const status = (snapshot: SiteSnapshot, id: string) => result(analyzeSnapshot(snapshot), id).status;
const html = (body: string, head = '', lang = 'en') => page(`<!DOCTYPE html><html lang="${lang}"><head>${head}</head><body>${body}</body></html>`);
const body = (id: string, content: string, lang?: string) => status(site(html(content, '', lang)), id);
const head = (id: string, content: string, visible = '') => status(site(html(visible, content)), id);
const ld = (value: unknown) => `<script type="application/ld+json">${typeof value === 'string' ? value : JSON.stringify({ '@context': 'https://schema.org', ...(value as object) })}</script>`;

describe('rule catalogue', () => {
  const rules = listRules();
  it('matches the specified category weights', () => {
    const sums = Object.fromEntries(CATEGORIES.map((c) => [c.id, rules.filter((r) => r.category === c.id).reduce((sum, r) => sum + r.weight, 0)]));
    expect(sums).toEqual({ access: 25, structure: 20, 'structured-data': 15, entities: 15, trust: 10, citability: 10, technical: 5 });
    expect(CATEGORIES.every((c) => sums[c.id] === c.maxPoints)).toBe(true);
  });
  it('is fully documented in both languages', () => {
    for (const rule of rules) {
      for (const field of ['title', 'description', 'logic', 'recommendation'] as const) {
        expect(rule[field].en.length, `${rule.id} ${field}`).toBeGreaterThan(3);
        expect(rule[field].de.length, `${rule.id} ${field}`).toBeGreaterThan(3);
      }
    }
  });
});

describe('access', () => {
  it('rates the HTTP status', () => {
    expect(status(site(page('', { status: 200 })), 'GEO-ACC-001')).toBe('pass');
    expect(status(site(page('', { status: 500 })), 'GEO-ACC-001')).toBe('fail');
    expect(status(site(page('', { status: 403 })), 'GEO-ACC-001')).toBe('unknown');
    expect(status(site(page(null, { status: null, error: { code: 'TIMEOUT', message: '' } })), 'GEO-ACC-001')).toBe('unknown');
  });
  it('rates redirects', () => {
    const hop = (from: string, to: string) => ({ from, to, status: 301 });
    const chain = (count: number) => Array.from({ length: count }, () => hop('https://a.example/', 'https://b.example/'));
    expect(status(site(page('', { redirects: chain(1) })), 'GEO-ACC-002')).toBe('pass');
    expect(status(site(page('', { redirects: chain(2) })), 'GEO-ACC-002')).toBe('warning');
    expect(status(site(page('', { redirects: chain(4) })), 'GEO-ACC-002')).toBe('fail');
    expect(status(site(page('', { redirects: [hop('https://a.example/', 'http://a.example/')] })), 'GEO-ACC-002')).toBe('fail');
  });
  it('does not punish blocked training crawlers', () => {
    const block = AI_CRAWLERS.filter((c) => c.purpose === 'training').map((c) => `User-agent: ${c.token}\nDisallow: /`).join('\n\n');
    const content = html('<main><h1>Title</h1></main>');
    const open = analyzeSnapshot(site(content, robots('User-agent: *\nAllow: /')));
    const blocked = analyzeSnapshot(site(content, robots(block)));
    expect(result(blocked, 'GEO-ACC-006')).toMatchObject({ status: 'pass', weight: 0 });
    expect(blocked.summary.score).toBe(open.summary.score);
  });
  it('distinguishes search crawlers from user-initiated fetchers', () => {
    const one = site(html(''), robots('User-agent: OAI-SearchBot\nDisallow: /'));
    expect(status(one, 'GEO-ACC-004')).toBe('warning');
    expect(status(one, 'GEO-ACC-005')).toBe('pass');
    const all = site(html(''), robots('User-agent: *\nDisallow: /'));
    expect(status(all, 'GEO-ACC-004')).toBe('fail');
    expect(analyzeSnapshot(all).summary.blockers).toContain('GEO-ACC-004');
  });
  it('handles unavailable robots.txt', () => {
    const state = (overrides: Parameters<typeof resource>[1]) => site(html(''), { robots: resource('https://example.com/robots.txt', overrides) });
    expect(status(state({ state: 'missing' }), 'GEO-ACC-004')).toBe('pass');
    expect(status(state({ state: 'server_error', status: 503 }), 'GEO-ACC-004')).toBe('fail');
    expect(status(state({ state: 'unavailable', status: null }), 'GEO-ACC-004')).toBe('unknown');
    expect(status(site(html(''), robots('<!doctype html><html></html>')), 'GEO-ACC-003')).toBe('warning');
  });
  it('reads meta robots and X-Robots-Tag', () => {
    const tag = (value: string) => status(site(page('<html></html>', { headers: { 'x-robots-tag': value } })), 'GEO-ACC-007');
    expect(head('GEO-ACC-007', '<meta name="robots" content="NOINDEX, follow">')).toBe('fail');
    expect(head('GEO-ACC-007', '<meta name="robots" content="max-snippet: 0">')).toBe('warning');
    expect(head('GEO-ACC-007', '<meta name="robots" content="index,follow">')).toBe('pass');
    expect(tag('noindex')).toBe('fail');
    expect(tag('googlebot: noindex, nofollow')).toBe('warning');
    expect(tag('googlebot: nofollow\nnoindex')).toBe('fail');
    expect(tag('unrelatedbot: noindex')).toBe('pass');
    expect(tag('max-snippet:-1, max-image-preview:large')).toBe('pass');
  });
  it('recognizes content that depends on JavaScript', () => {
    expect(body('GEO-ACC-009', '<div id="root"></div><script src="/a.js"></script>')).toBe('fail');
    expect(body('GEO-ACC-009', `<div id="root"><p>${words(200)}</p></div>`)).toBe('pass');
    expect(body('GEO-ACC-009', '<p>Short static page</p>')).toBe('pass');
  });
  it('requires text instead of images', () => {
    expect(body('GEO-ACC-008', `<p>${words(200)}</p><img src="a"><img src="b" alt="">`)).toBe('warning');
    expect(body('GEO-ACC-008', `<p>${words(200)}</p><img src="b" alt="">`)).toBe('pass');
    expect(body('GEO-ACC-008', '<img src="a" alt="everything">')).toBe('fail');
  });
});

describe('structure', () => {
  it('checks the heading hierarchy', () => {
    expect(body('GEO-STR-001', '<h1>A</h1><h2>B</h2><h3>C</h3><h2>D</h2>')).toBe('pass');
    expect(body('GEO-STR-001', '<h1>A</h1><h3>C</h3>')).toBe('warning');
    expect(body('GEO-STR-001', '<h1>A</h1><h1>B</h1>')).toBe('warning');
    expect(body('GEO-STR-001', '<h2>A</h2>')).toBe('fail');
    expect(body('GEO-STR-001', '<h1><img alt="Logo text"></h1>')).toBe('pass');
  });
  it('checks landmarks and main content', () => {
    expect(body('GEO-STR-002', '<header></header><nav></nav><main></main>')).toBe('pass');
    expect(body('GEO-STR-002', '<div role="main"></div>')).toBe('warning');
    expect(body('GEO-STR-002', '<div></div>')).toBe('fail');
    expect(body('GEO-STR-003', `<main><p>${words(120)}</p></main>`)).toBe('pass');
    expect(body('GEO-STR-003', `<div>${words(120)}</div>`)).toBe('warning');
    expect(body('GEO-STR-003', `<nav>${words(500)}</nav><main>${words(10)}</main>`)).toBe('fail');
  });
  it('checks lists and tables', () => {
    const text = `<p>${words(300)}</p>`;
    expect(body('GEO-STR-004', `${text}<ul><li>a</li></ul>`)).toBe('pass');
    expect(body('GEO-STR-004', `${text}<table><tr><td>a</td></tr></table>`)).toBe('warning');
    expect(body('GEO-STR-004', `${text}<p>• one</p><p>• two</p>`)).toBe('warning');
    expect(body('GEO-STR-004', '<p>short</p>')).toBe('not_applicable');
  });
  it('checks direct answers and section length', () => {
    expect(body('GEO-STR-005', `<h2>Q</h2><p>${words(20)}</p>`)).toBe('pass');
    expect(body('GEO-STR-005', `<h2>Q</h2><p>${words(200)}</p>`)).toBe('fail');
    expect(body('GEO-STR-006', `<h2>Q</h2><p>${words(400)}</p>`)).toBe('fail');
    expect(body('GEO-STR-006', `<h2>Q</h2><p>${words(200)}</p><h2>R</h2><p>${words(200)}</p>`)).toBe('pass');
  });
});

describe('structured data', () => {
  it('reports invalid JSON-LD without hiding it', () => {
    expect(head('GEO-SD-002', ld('{"@type":"Product",}'))).toBe('fail');
    expect(head('GEO-SD-002', ld('"text"'))).toBe('fail');
    expect(head('GEO-SD-002', '')).toBe('not_applicable');
    expect(head('GEO-SD-001', '')).toBe('fail');
    expect(body('GEO-SD-001', '<div itemscope itemtype="https://schema.org/Thing"></div>')).toBe('warning');
  });
  it('requires context and types', () => {
    expect(head('GEO-SD-003', ld({ '@type': 'Person', name: 'A' }))).toBe('pass');
    expect(head('GEO-SD-003', ld('{"@type":"Person"}'))).toBe('fail');
    expect(head('GEO-SD-003', ld('{"@context":"https://notschema.org.example","@type":"Person"}'))).toBe('fail');
  });
  it('requires key properties', () => {
    expect(head('GEO-SD-004', ld({ '@type': 'Article', headline: 'A', author: 'B', datePublished: '2026-01-01' }))).toBe('pass');
    expect(head('GEO-SD-004', ld({ '@type': 'Article', headline: 'A' }))).toBe('warning');
    expect(head('GEO-SD-004', ld({ '@type': 'Product', offers: { price: 1 } }))).toBe('fail');
    expect(head('GEO-SD-004', ld({ '@type': 'BreadcrumbList' }))).toBe('not_applicable');
  });
  it('compares statements with visible content', () => {
    const product = (price: string) => ld({ '@type': 'Product', name: 'Green Lamp', offers: { price } });
    expect(head('GEO-SD-005', product('1249.90'), 'Green lamp for 1.249,90 €')).toBe('pass');
    expect(head('GEO-SD-005', product('49'), 'Green lamp for €49')).toBe('pass');
    expect(head('GEO-SD-005', product('49'), 'Green lamp for €149')).toBe('warning');
    expect(head('GEO-SD-005', product('49'), 'Something else')).toBe('fail');
  });
});

describe('entities and trust', () => {
  it('identifies the organization', () => {
    expect(head('GEO-ENT-001', ld({ '@type': 'LocalBusiness', name: 'A', url: 'https://example.com' }))).toBe('pass');
    expect(head('GEO-ENT-001', '<meta property="og:site_name" content="A">')).toBe('warning');
    expect(head('GEO-ENT-001', '')).toBe('fail');
  });
  it('compares brand names across pages', () => {
    const named = (name: string) => html(name, `<meta property="og:site_name" content="${name}">`);
    expect(status(site([named('Acme'), named('ACME')]), 'GEO-ENT-003')).toBe('pass');
    expect(status(site([named('Acme'), named('Other')]), 'GEO-ENT-003')).toBe('warning');
  });
  it('finds contradicting entities', () => {
    const org = (name: string) => html('', ld({ '@type': 'Organization', '@id': '#org', name }));
    expect(status(site([org('Acme'), org('Acme')]), 'GEO-ENT-006')).toBe('pass');
    expect(status(site([org('Acme'), org('Other')]), 'GEO-ENT-006')).toBe('fail');
    expect(head('GEO-ENT-006', ld({ '@type': 'Person', name: 'A', sameAs: 'twitter' }))).toBe('warning');
  });
  it('recognizes offers and locations', () => {
    expect(body('GEO-ENT-004', '10 € 20 €')).toBe('warning');
    expect(body('GEO-ENT-004', 'text')).toBe('not_applicable');
    expect(body('GEO-ENT-005', 'Musterstraße 12, 12345 Musterstadt')).toBe('warning');
    expect(head('GEO-ENT-005', ld({ '@type': 'PostalAddress', addressLocality: 'Musterstadt' }))).toBe('pass');
  });
  it('checks authors and dates of articles only', () => {
    expect(head('GEO-ENT-002', '')).toBe('not_applicable');
    const og = '<meta property="og:type" content="article">';
    expect(head('GEO-ENT-002', `${og}<meta property="article:modified_time" content="2026-01-01">`)).toBe('not_applicable');
    expect(head('GEO-ENT-002', `${og}<meta property="article:published_time" content="2026-01-01">`)).toBe('fail');
    expect(head('GEO-ENT-002', ld({ '@type': 'Article' }))).toBe('fail');
    expect(head('GEO-TRU-001', ld({ '@type': 'Article', author: { name: 'A' } }))).toBe('warning');
    expect(head('GEO-TRU-001', ld({ '@type': 'Article', author: { name: 'A', url: 'https://example.com/a' } }))).toBe('pass');
    expect(head('GEO-TRU-003', ld({ '@type': 'Article', datePublished: '2026-01-01', dateModified: '2026-01-02' }))).toBe('pass');
    expect(head('GEO-TRU-003', ld({ '@type': 'Article', datePublished: 'yesterday' }))).toBe('fail');
  });
  it('recognizes contact and transparency links', () => {
    expect(body('GEO-TRU-004', '<a href="/kontakt">Kontakt</a>')).toBe('pass');
    expect(body('GEO-TRU-004', '<a href="https://other.example/contact">x</a>')).toBe('fail');
    expect(body('GEO-TRU-005', '<a href="/impressum">Impressum</a><a href="/datenschutz">Datenschutz</a>')).toBe('pass');
    expect(body('GEO-TRU-005', '<a href="/x">x</a>')).toBe('fail');
  });
});

describe('citability', () => {
  const filler = `<p>${words(160, 'Energie')}.</p>`;
  it('recognizes definitions in English and German', () => {
    expect(body('GEO-CIT-001', `<p>A heat pump is a device that moves heat.</p>${filler}`)).toBe('pass');
    expect(body('GEO-CIT-001', `<p>Eine Wärmepumpe ist ein Gerät, das Wärme transportiert.</p>${filler}`, 'de')).toBe('pass');
    expect(body('GEO-CIT-001', `<p>This is a great day for all of us.</p>${filler}`)).toBe('warning');
    expect(body('GEO-CIT-001', filler, 'fr')).toBe('unknown');
  });
  it('connects figures with sources', () => {
    const figures = '<p>In 2025 we saved 38 % and 1,250 euros across 45 homes.</p>';
    expect(body('GEO-CIT-002', figures + filler)).toBe('pass');
    expect(body('GEO-CIT-002', filler)).toBe('fail');
    expect(body('GEO-CIT-004', figures + filler)).toBe('fail');
    expect(body('GEO-CIT-004', `<p>According to the statistics office, 38 % agree.</p>${figures}${filler}`)).toBe('pass');
  });
  it('rates sentence length and scripts it cannot measure', () => {
    expect(body('GEO-CIT-003', '<p>Short sentences help. Readers understand them quickly.</p>')).toBe('pass');
    expect(body('GEO-CIT-003', `<p>${words(60)}.</p>`)).toBe('fail');
    expect(body('GEO-CIT-003', `<p>${'日本語の文章です。'.repeat(20)}</p>`, 'ja')).toBe('unknown');
  });
  it('recognizes back-references at the start of sections', () => {
    expect(body('GEO-CIT-005', '<h2>A</h2><p>This makes it easier.</p>')).toBe('fail');
    expect(body('GEO-CIT-005', '<h2>A</h2><p>Heat pumps save energy.</p>')).toBe('pass');
    expect(body('GEO-CIT-005', '<h2>A</h2><p>Dadurch sinken die Kosten.</p>', 'de')).toBe('fail');
  });
});

describe('technical', () => {
  it('checks canonical, title, description and language', () => {
    expect(head('GEO-TEC-001', '<link rel="canonical" href="https://example.com/">')).toBe('pass');
    expect(head('GEO-TEC-001', '<link rel="canonical" href="/">')).toBe('warning');
    expect(head('GEO-TEC-001', '<link rel="canonical" href="https://a.example/"><link rel="canonical" href="https://b.example/">')).toBe('fail');
    expect(head('GEO-TEC-003', '<title>A sensible title</title>')).toBe('pass');
    expect(head('GEO-TEC-003', '')).toBe('fail');
    expect(head('GEO-TEC-004', `<meta name="description" content="${words(12)}">`)).toBe('pass');
    expect(body('GEO-TEC-005', '', 'de-DE')).toBe('pass');
    expect(body('GEO-TEC-005', '', 'not a language')).toBe('fail');
    expect(body('GEO-TEC-005', `<p>${'Das ist die Seite und wir sind für sie da. '.repeat(5)}</p>`, 'en')).toBe('warning');
  });
  it('treats llms.txt as an experimental extra', () => {
    const without = analyzeSnapshot(site(html('')));
    const withFile = analyzeSnapshot(site(html(''), { llmsTxt: resource('https://example.com/llms.txt', { state: 'found', status: 200, body: '# Title' }) }));
    expect(result(without, 'GEO-TEC-006')).toMatchObject({ status: 'not_applicable', experimental: true, weight: 0 });
    expect(result(withFile, 'GEO-TEC-006').status).toBe('pass');
    expect(withFile.summary.score).toBe(without.summary.score);
  });
});

describe('unreadable pages', () => {
  it.each([
    ['timeout', page(null, { status: null, error: { code: 'TIMEOUT', message: '' } })],
    ['server error', page('<h1>Error</h1>', { status: 500 })],
    ['PDF', page(null)],
  ])('never passes content checks after a %s', (_name, broken) => {
    const report = analyzeSnapshot(site(broken));
    const content = report.results.filter((r) => !['access', 'technical'].includes(r.category));
    expect(new Set(content.map((r) => r.status))).toEqual(new Set(['unknown']));
    expect(report.summary.score).toBeNull();
  });
});
