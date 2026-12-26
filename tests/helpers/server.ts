import { readFileSync } from 'node:fs';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export type Route =
  | string
  | { status?: number; headers?: Record<string, string | string[]>; body?: string | Buffer }
  | ((req: IncomingMessage, res: ServerResponse) => void);

export interface FixtureServer {
  origin: string;
  port: number;
  requests: { path: string; userAgent: string }[];
  close(): Promise<void>;
}

/** Local website with fixed answers. `{{ORIGIN}}` in bodies becomes the address of the server. */
export async function serveFixture(routes: Record<string, Route>): Promise<FixtureServer> {
  const requests: FixtureServer['requests'] = [];
  let origin = '';
  const server = http.createServer((req, res) => {
    const path = req.url ?? '/';
    requests.push({ path, userAgent: req.headers['user-agent'] ?? '' });
    const route = routes[path];
    if (typeof route === 'function') return route(req, res);
    if (route === undefined) {
      res.writeHead(404, { 'content-type': 'text/html' });
      res.end('<h1>Not found</h1>');
      return;
    }
    const { status = 200, headers = {}, body = '' } = typeof route === 'string' ? { body: route } : route;
    const type = path.endsWith('.txt') ? 'text/plain' : path.endsWith('.xml') ? 'application/xml' : 'text/html; charset=utf-8';
    res.writeHead(status, { 'content-type': type, ...headers });
    res.end(typeof body === 'string' ? body.replaceAll('{{ORIGIN}}', origin) : body);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  origin = `http://127.0.0.1:${port}`;
  return {
    origin,
    port,
    requests,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}

export const fixture = (name: string): string => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');

export function goodSite(): Record<string, Route> {
  const pages = ['about', 'contact', 'imprint', 'privacy'];
  return {
    '/': fixture('good/index.html'),
    ...Object.fromEntries(pages.map((name) => [`/${name}`, fixture(`good/${name}.html`)])),
    '/robots.txt': 'User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nDisallow: /admin\n\nSitemap: {{ORIGIN}}/sitemap.xml\n',
    '/sitemap.xml': `<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['', ...pages].map((name) => `<url><loc>{{ORIGIN}}/${name}</loc></url>`).join('')}</urlset>`,
  };
}

/** Loopback is needed to reach the fixtures. Everything else keeps the default protection. */
export const LOCAL = { network: { allowPrivateNetwork: true }, now: () => new Date('2026-01-01T00:00:00Z') };
