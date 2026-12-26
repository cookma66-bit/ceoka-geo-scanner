import { readFileSync } from 'node:fs';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { afterEach, describe, expect, it } from 'vitest';
import { analyzeSnapshot, crawl, scanUrl, USER_AGENT, type Report } from '@ceoka/geo-scanner';
import { fixture, goodSite, LOCAL, serveFixture, type FixtureServer, type Route } from '../helpers/server.js';
import { result } from '../helpers/snapshot.js';

let server: FixtureServer | undefined;
const start = async (routes: Record<string, Route>) => (server = await serveFixture(routes));
afterEach(async () => {
  await server?.close();
  server = undefined;
});

const schema = JSON.parse(readFileSync(new URL('../../packages/core/schema/report.schema.json', import.meta.url), 'utf8')) as object;
const validate = new Ajv2020({ strict: true, strictTypes: false, formats: { 'date-time': true } }).compile(schema);
const expectValid = (report: Report): void => {
  validate(JSON.parse(JSON.stringify(report)));
  expect(validate.errors).toBeNull();
};

describe('complete scans', () => {
  it('rates a well-built website', async () => {
    const { origin, requests } = await start(goodSite());
    const report = await scanUrl(origin, { ...LOCAL, maxPages: 1 });
    expectValid(report);
    const open = report.results.filter((r) => ['fail', 'unknown'].includes(r.status)).map((r) => r.ruleId);
    expect(open).toEqual([]);
    expect(report.summary).toMatchObject({ coverage: 100, reliability: 'good', blockers: [] });
    expect(report.summary.score).toBeGreaterThan(95);
    expect(new Set(requests.map((r) => r.userAgent))).toEqual(new Set([USER_AGENT]));
  });

  it('includes thin subpages in the rating', async () => {
    const { origin } = await start(goodSite());
    const report = await scanUrl(origin, LOCAL);
    expectValid(report);
    expect(report.pages).toHaveLength(5);
    expect(result(report, 'GEO-ACC-008')).toMatchObject({ status: 'fail', pages: [{ status: 'pass' }, { status: 'fail' }, { status: 'fail' }, { status: 'fail' }, { status: 'fail' }] });
  });

  it('is deterministic', async () => {
    const { origin } = await start(goodSite());
    const first = await scanUrl(origin, { ...LOCAL, concurrency: 1 });
    const second = await scanUrl(origin, { ...LOCAL, concurrency: 4 });
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
  });

  it('survives broken HTML and invalid structured data', async () => {
    const { origin } = await start({ '/': fixture('poor/index.html') });
    const report = await scanUrl(origin, LOCAL);
    expectValid(report);
    for (const id of ['GEO-SD-002', 'GEO-STR-001', 'GEO-TEC-001', 'GEO-TEC-003', 'GEO-TEC-005']) expect(result(report, id).status, id).toBe('fail');
    expect(report.summary.score).toBeLessThan(45);
  });

  it('recognizes a client-rendered application', async () => {
    const { origin } = await start({ '/': fixture('js-app.html') });
    const report = await scanUrl(origin, LOCAL);
    expect(result(report, 'GEO-ACC-009').status).toBe('fail');
    expect(report.summary.blockers).toContain('GEO-ACC-009');
  });

  it('gives no score to an unreachable website', async () => {
    const gone = await start({});
    const { origin } = gone;
    await gone.close();
    server = undefined;
    const report = await scanUrl(origin, LOCAL);
    expectValid(report);
    expect(report.summary).toMatchObject({ score: null, coverage: 0, reliability: 'insufficient' });
    expect(report.summary.counts.pass).toBe(0);
  });

  it('reports a timeout as not measurable', async () => {
    const { origin } = await start({ '/': () => undefined });
    const report = await scanUrl(origin, { ...LOCAL, timeoutMs: 200 });
    expect(report.pages[0]?.error?.code).toBe('TIMEOUT');
    expect(result(report, 'GEO-ACC-001').status).toBe('unknown');
    expect(report.summary.score).toBeNull();
  });
});

describe('crawler', () => {
  it('obeys robots.txt rules for itself', async () => {
    const { origin, requests } = await start({
      '/': '<a href="/open">a</a><a href="/private/x">b</a>', '/open': 'open', '/private/x': 'secret',
      '/robots.txt': 'User-agent: ceoka-geo-scanner\nDisallow: /private\nDisallow: /llms.txt',
    });
    const snapshot = await crawl(origin, LOCAL);
    expect(snapshot.pages.map((p) => new URL(p.finalUrl).pathname)).toEqual(['/', '/open']);
    expect(snapshot.skipped).toEqual([{ url: `${origin}/private/x`, reason: 'robots' }]);
    expect(requests.map((r) => r.path)).not.toContain('/private/x');
    expect(requests.map((r) => r.path)).not.toContain('/llms.txt');
  });

  it('does not fetch a disallowed start page or a disallowed redirect target', async () => {
    const { origin, requests } = await start({
      '/': { status: 301, headers: { location: '/hidden' } }, '/hidden': 'secret', '/robots.txt': 'User-agent: *\nDisallow: /hidden',
    });
    expect((await crawl(origin, LOCAL)).pages[0]?.error?.code).toBe('ROBOTS_DISALLOWED');
    expect((await crawl(`${origin}/hidden`, LOCAL)).pages[0]?.error?.code).toBe('ROBOTS_DISALLOWED');
    expect(requests.map((r) => r.path)).not.toContain('/hidden');
  });

  it('treats robots.txt with a server error as a complete block', async () => {
    const { origin, requests } = await start({ '/': 'x', '/robots.txt': { status: 503 } });
    const snapshot = await crawl(origin, LOCAL);
    expect(snapshot.pages[0]?.error?.code).toBe('ROBOTS_UNREACHABLE');
    expect(requests.map((r) => r.path)).toEqual(['/robots.txt']);
    expect(result(analyzeSnapshot(snapshot), 'GEO-ACC-004').status).toBe('fail');
  });

  it('records redirects and stops loops and long chains', async () => {
    const hop = (location: string) => ({ status: 302, headers: { location } });
    const { origin } = await start({ '/a': hop('/b'), '/b': 'end', '/loop': hop('/loop2'), '/loop2': hop('/loop'), '/1': hop('/2'), '/2': hop('/3'), '/3': hop('/4'), '/4': 'x' });
    expect((await crawl(`${origin}/a`, LOCAL)).pages[0]).toMatchObject({ status: 200, finalUrl: `${origin}/b`, redirects: [{ status: 302 }] });
    const loop = analyzeSnapshot(await crawl(`${origin}/loop`, LOCAL));
    expect(result(loop, 'GEO-ACC-002').status).toBe('fail');
    expect((await crawl(`${origin}/1`, { ...LOCAL, maxRedirects: 2 })).pages[0]?.error?.code).toBe('TOO_MANY_REDIRECTS');
  });

  it('respects the page limit, stays on the website and skips downloads', async () => {
    const links = Array.from({ length: 10 }, (_, i) => `<a href="/p${i}">x</a>`).join('');
    const { origin, requests } = await start({
      '/': `<a href="https://other.example/">x</a><a href="/file.pdf">x</a><a href="mailto:a@example.com">x</a><a href="/#top">x</a><a>x</a>${links}`,
      ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`/p${i}`, 'page'])),
    });
    const snapshot = await crawl(origin, { ...LOCAL, maxPages: 3 });
    expect(snapshot.pages.map((p) => new URL(p.finalUrl).pathname)).toEqual(['/', '/p0', '/p1']);
    expect(snapshot.skipped).toHaveLength(8);
    expect(requests.filter((r) => r.path.startsWith('/p'))).toHaveLength(2);
  });

  it('never exceeds the configured parallel requests', async () => {
    let active = 0;
    let peak = 0;
    const slow: Route = (_req, res) => {
      peak = Math.max(peak, (active += 1));
      setTimeout(() => {
        active -= 1;
        res.writeHead(200, { 'content-type': 'text/html' });
        res.end('x');
      }, 30);
    };
    const paths = Array.from({ length: 9 }, (_, i) => `/s${i}`);
    const { origin } = await start({ '/': paths.map((p) => `<a href="${p}">x</a>`).join(''), ...Object.fromEntries(paths.map((p) => [p, slow])) });
    await crawl(origin, { ...LOCAL, maxPages: 10, concurrency: 3 });
    expect(peak).toBe(3);
  });

  it('stops at the total time limit and on request', async () => {
    const slow: Route = (_req, res) => void setTimeout(() => res.writeHead(200, { 'content-type': 'text/html' }).end('x'), 400);
    const paths = Array.from({ length: 20 }, (_, i) => `/s${i}`);
    const { origin } = await start({ '/': paths.map((p) => `<a href="${p}">x</a>`).join(''), ...Object.fromEntries(paths.map((p) => [p, slow])) });
    const snapshot = await crawl(origin, { ...LOCAL, maxPages: 21, concurrency: 1, totalTimeoutMs: 1_000 });
    expect(snapshot.skipped.some((s) => s.reason === 'time_limit')).toBe(true);
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 100);
    await expect(crawl(origin, { ...LOCAL, maxPages: 21, signal: controller.signal })).rejects.toMatchObject({ code: 'ABORTED' });
  });

  it('decodes other character sets', async () => {
    const { origin } = await start({ '/': { headers: { 'content-type': 'text/html; charset=iso-8859-1' }, body: Buffer.from('<title>Gr\xfc\xdfe</title>', 'latin1') } });
    expect((await crawl(origin, LOCAL)).pages[0]?.html).toContain('Grüße');
  });
});
