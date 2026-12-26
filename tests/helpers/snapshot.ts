import type { PageSnapshot, Report, RuleResult, SiteSnapshot, TextResource } from '@ceoka/geo-scanner';

const START = 'https://example.com/';

export const resource = (url: string, overrides: Partial<TextResource> = {}): TextResource => ({
  url, state: 'missing', status: 404, contentType: null, body: null, ...overrides,
});

export const page = (html: string | null, overrides: Partial<PageSnapshot> = {}): PageSnapshot => ({
  requestedUrl: START, finalUrl: START, status: 200, redirects: [], headers: { 'content-type': 'text/html' }, html, bytes: html?.length ?? 0, ...overrides,
});

export function site(pages: PageSnapshot | PageSnapshot[], overrides: Partial<SiteSnapshot> = {}): SiteSnapshot {
  return {
    requestedUrl: START, startUrl: START, origin: 'https://example.com', fetchedAt: '2026-01-01T00:00:00.000Z',
    robots: resource(`${START}robots.txt`), sitemaps: [resource(`${START}sitemap.xml`)], llmsTxt: resource(`${START}llms.txt`),
    pages: [pages].flat(), skipped: [], limits: { maxPages: 5 }, ...overrides,
  };
}

export const robots = (body: string): Partial<SiteSnapshot> => ({
  robots: resource(`${START}robots.txt`, { state: 'found', status: 200, contentType: 'text/plain', body }),
});

export function result(report: Report, id: string): RuleResult {
  const found = report.results.find((entry) => entry.ruleId === id);
  if (!found) throw new Error(`No result for ${id}`);
  return found;
}

export const words = (count: number, word = 'energy'): string => Array.from({ length: count }, () => word).join(' ');
