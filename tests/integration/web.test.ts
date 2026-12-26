import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CATEGORIES } from '@ceoka/geo-scanner';
import { startWebServer, type WebServer } from '@ceoka/geo-web';
import { goodSite, LOCAL, serveFixture, type FixtureServer } from '../helpers/server.js';

let web: WebServer;
let site: FixtureServer;
beforeAll(async () => {
  site = await serveFixture(goodSite());
  web = await startWebServer({ port: 0, network: LOCAL.network });
});
afterAll(async () => {
  await web.close();
  await site.close();
});

const post = (body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${web.url}/api/v1/scans`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });

/** `fetch` does not allow a forged Host header. */
const withHost = (host: string): Promise<number> =>
  new Promise((resolve, reject) => {
    http.get(`${web.url}/api/v1/rules`, { headers: { host } }, (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    }).on('error', reject);
  });

describe('web interface', () => {
  it('listens on loopback only by default', () => expect(new URL(web.url).hostname).toBe('127.0.0.1'));

  it('serves the interface with a strict content security policy', async () => {
    const response = await fetch(web.url);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-security-policy')).toContain("script-src 'self'");
    expect(await response.text()).toContain('data-text="start"');
    for (const file of ['app.js', 'i18n.js', 'app.css', 'icon.svg']) expect((await fetch(`${web.url}/${file}`)).status).toBe(200);
  });

  it('runs a scan and exports it', async () => {
    const created = await post({ url: site.origin, maxPages: 2, language: 'de' });
    expect(created.status).toBe(202);
    let job = (await created.json()) as { id: string; state: string; report: { summary: { score: number } } | null };
    while (job.state === 'running') {
      await new Promise((resolve) => setTimeout(resolve, 50));
      job = (await (await fetch(`${web.url}/api/v1/scans/${job.id}`)).json()) as typeof job;
    }
    expect(job.state).toBe('done');
    expect(job.report?.summary.score).toBeGreaterThan(80);
    for (const [format, type] of [['json', 'application/json'], ['html', 'text/html'], ['markdown', 'text/markdown']]) {
      const report = await fetch(`${web.url}/api/v1/scans/${job.id}/report?format=${format}&lang=de`);
      expect(report.headers.get('content-type')).toContain(type);
      expect(report.headers.get('content-disposition')).toContain('attachment');
      expect(report.headers.get('content-security-policy')).toContain('sandbox');
    }
    expect((await fetch(`${web.url}/api/v1/scans/${job.id}/report?format=exe`)).status).toBe(400);
  });

  it('rejects foreign hosts and origins', async () => {
    expect(await withHost('attacker.example')).toBe(403);
    expect(await withHost(`127.0.0.1.attacker.example:80`)).toBe(403);
    expect(await withHost('localhost:1234')).toBe(200);
    expect((await post({ url: site.origin }, { origin: 'https://attacker.example' })).status).toBe(403);
    expect((await post({ url: site.origin }, { origin: 'null' })).status).toBe(403);
  });

  it('validates input', async () => {
    const code = async (response: Response) => [response.status, ((await response.json()) as { error: { code: string } }).error.code];
    expect(await code(await post('{'))).toEqual([400, 'INVALID_JSON']);
    expect(await code(await post({ url: 'file:///etc/passwd' }))).toEqual([400, 'UNSUPPORTED_SCHEME']);
    expect(await code(await post({ url: site.origin, maxPages: 1e9 }))).toEqual([400, 'INVALID_OPTION']);
    expect(await code(await post({ url: 'x'.repeat(20_000) }))).toEqual([413, 'BODY_TOO_LARGE']);
    expect((await post('url=x', { 'content-type': 'text/plain' })).status).toBe(415);
    expect((await fetch(`${web.url}/../package.json`)).status).toBe(404);
    expect((await fetch(`${web.url}/api/v1/scans/00000000-0000-4000-8000-000000000000`)).status).toBe(404);
  });

  it('shows the same areas and weights as the engine', async () => {
    const { AREAS } = (await import(new URL('../../packages/web/dist/public/i18n.js', import.meta.url).href)) as { AREAS: { id: string; points: number; title: unknown }[] };
    expect(AREAS).toEqual(CATEGORIES.map((c) => ({ id: c.id, points: c.maxPoints, title: c.title })));
  });

  it('refuses private targets by default', async () => {
    const strict = await startWebServer({ port: 0 });
    const response = await fetch(`${strict.url}/api/v1/scans`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url: 'http://127.0.0.1/' }) });
    let job = (await response.json()) as { id: string; state: string; report: { pages: { error: { code: string } }[] } | null };
    while (job.state === 'running') job = (await (await fetch(`${strict.url}/api/v1/scans/${job.id}`)).json()) as typeof job;
    expect(job.report?.pages[0]?.error.code).toBe('BLOCKED_ADDRESS');
    await strict.close();
  });
});
