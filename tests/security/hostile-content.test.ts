import { afterEach, describe, expect, it } from 'vitest';
import { parseHtml } from '@ceoka/geo-crawler';
import { escapeMarkdown, safeHref, stripControl } from '@ceoka/geo-report';
import { analyzeSnapshot, renderReport, scanUrl, toHtml, toMarkdown, toText } from '@ceoka/geo-scanner';
import { fixture, LOCAL, serveFixture, type FixtureServer } from '../helpers/server.js';
import { page, result, robots, site } from '../helpers/snapshot.js';

let server: FixtureServer | undefined;
afterEach(async () => {
  await server?.close();
  server = undefined;
});

describe('reports about a hostile website', () => {
  const scan = async () => {
    server = await serveFixture({ '/': fixture('hostile.html') });
    return scanUrl(server.origin, LOCAL);
  };

  it('never executes scripts', async () => {
    const report = await scan();
    expect((globalThis as { pwned?: boolean }).pwned).toBeUndefined();
    expect(report.pages[0]?.machineView?.title).toContain('<script>alert(1)</script>');
  });

  it('escapes every value in HTML', async () => {
    const html = toHtml(await scan());
    const document = parseHtml(html);
    const tags: string[] = [];
    const handlers: string[] = [];
    const visit = (node: ReturnType<typeof parseHtml>['childNodes'][number]): void => {
      if ('tagName' in node) {
        tags.push(node.tagName);
        handlers.push(...node.attrs.filter((a) => a.name.startsWith('on') || /^\s*javascript:/i.test(a.value)).map((a) => a.name));
      }
      if ('childNodes' in node) node.childNodes.forEach(visit);
    };
    document.childNodes.forEach(visit);
    expect(tags).not.toContain('script');
    expect(tags).not.toContain('img');
    expect(tags).not.toContain('svg');
    expect(handlers).toEqual([]);
    expect(html).toContain("default-src 'none'");
  });

  it('keeps terminal escape sequences and direction overrides out of text output', async () => {
    const report = await scan();
    // eslint-disable-next-line no-control-regex
    const forbidden = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/;
    for (const output of [toText(report), toMarkdown(report), toHtml(report)]) expect(output).not.toMatch(forbidden);
  });

  it('writes no raw HTML or links from the website into Markdown', async () => {
    const markdown = renderReport(await scan(), 'markdown');
    expect(markdown).not.toMatch(/(?<!\\)<\w/);
    expect(markdown).not.toContain('](javascript:');
  });
});

describe('escaping helpers', () => {
  it('neutralizes Markdown syntax', () => {
    expect(escapeMarkdown('[a](b) `c` <d>\n# e')).toBe('\\[a\\]\\(b\\) \\`c\\` \\<d\\> \\# e');
  });
  it('links web addresses only', () => {
    expect(safeHref('javascript:alert(1)')).toBeNull();
    expect(safeHref('data:text/html,x')).toBeNull();
    expect(safeHref('https://example.com/')).toBe('https://example.com/');
  });
  it('removes control characters', () => expect(stripControl('a\u001b[31mb\u202ec')).toBe('a[31mbc'));
});

describe('input built to exhaust the scanner', () => {
  const timed = (run: () => void): number => {
    const start = performance.now();
    run();
    return performance.now() - start;
  };

  it.each([
    ['deeply nested elements', '<div>'.repeat(300_000)],
    ['unclosed formatting elements', '<b><i><font>'.repeat(50_000)],
    ['many attributes', `<div ${Array.from({ length: 50_000 }, (_, i) => `a${i}=1`).join(' ')}>`],
    ['one endless word', `<p>${'a'.repeat(1_000_000)}</p>`],
    ['endless whitespace', `<p>x${' '.repeat(1_000_000)}y</p>`],
    ['repeated definition openings', `<main><p>${'A is '.repeat(100_000)}</p></main>`],
    ['repeated meta elements', '<meta name=a content=b>'.repeat(200_000)],
    ['thousands of products', `<main><p>${'text '.repeat(200_000)}</p></main><script type="application/ld+json">{"@context":"https://schema.org","@graph":[${Array.from({ length: 10_000 }, (_, i) => `{"@type":"Product","name":"n${i}","offers":{"price":"${i}.5"}}`).join(',')}]}</script>`],
    ['endless digits', `<main><p>${'1.111'.repeat(100_000)}</p>${'word '.repeat(200)}</main>`],
    ['copyright signs', `<p>${'© '.repeat(200_000)}</p>`],
    ['deeply nested JSON-LD', `<script type="application/ld+json">${'['.repeat(100_000)}${']'.repeat(100_000)}</script>`],
  ])('stays responsive with %s', (_name, html) => {
    const snapshot = site(page(html));
    expect(timed(() => analyzeSnapshot(snapshot))).toBeLessThan(5_000);
  });

  it('treats too deeply nested pages as not measurable', () => {
    expect(result(analyzeSnapshot(site(page('<div>'.repeat(5_000)))), 'GEO-STR-001').status).toBe('unknown');
  });

  it('matches hostile robots.txt patterns in linear time', () => {
    const rules = Array.from({ length: 200 }, () => `Disallow: /${'*a'.repeat(500)}$`).join('\n');
    const start = page('', { finalUrl: `https://example.com/${'a'.repeat(1_500)}b` });
    expect(timed(() => analyzeSnapshot(site(start, robots(`User-agent: *\n${rules}`))))).toBeLessThan(5_000);
  });
});
