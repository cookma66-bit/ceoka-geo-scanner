import { gzipSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { crawl, isAddressAllowed, request, requestFollowing, type Resolver } from '@ceoka/geo-crawler';
import { LOCAL, serveFixture, type FixtureServer, type Route } from '../helpers/server.js';

let server: FixtureServer | undefined;
const start = async (routes: Record<string, Route>) => (server = await serveFixture(routes));
afterEach(async () => {
  await server?.close();
  server = undefined;
});

const limits = { timeoutMs: 2_000, maxBytes: 100_000 };
const publicOnly = { ...limits, policy: {} };
const local = { ...limits, policy: { allowPrivateNetwork: true } };

describe('address filter', () => {
  it.each([
    '127.0.0.1', '127.255.255.254', '0.0.0.0', '10.0.0.1', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254',
    '100.64.0.1', '100.100.100.200', '192.0.0.1', '192.0.2.1', '198.18.0.1', '198.51.100.1', '203.0.113.1', '224.0.0.1', '240.0.0.1', '255.255.255.255',
    '::', '::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '::127.0.0.1', 'fe80::1', 'fe80::1%eth0', 'fc00::1', 'fd00:ec2::254', 'ff02::1',
    '64:ff9b::7f00:1', '64:ff9b::a00:1', '64:ff9b:1::1', '2001:db8::1', '2002:7f00:1::', '2001::1', '100::1', 'not-an-address', '',
  ])('blocks %s', (address) => expect(isAddressAllowed(address)).toBe(false));

  it.each(['1.1.1.1', '93.184.215.14', '2606:4700:4700::1111', '64:ff9b::101:101', '::ffff:1.1.1.1'])('allows %s', (address) =>
    expect(isAddressAllowed(address)).toBe(true));

  it.each(['169.254.169.254', '0.0.0.0', 'fe80::1', 'fd00:ec2::254', '100.100.100.200', '224.0.0.1'])(
    'blocks %s even when private networks are permitted', (address) => expect(isAddressAllowed(address, true)).toBe(false));
});

describe('SSRF attempts', () => {
  it.each([
    'http://127.0.0.1/', 'http://localhost/', 'http://2130706433/', 'http://0x7f.1/', 'http://0177.0.0.1/', 'http://127.1/', 'http://[::1]/',
    'http://[::ffff:127.0.0.1]/', 'http://169.254.169.254/latest/meta-data/', 'http://①②⑦.⓪.⓪.①/', 'http://0/', 'http://127.0.0.1./',
  ])('refuses %s', async (url) => {
    await expect(request(url, publicOnly)).rejects.toMatchObject({ code: 'BLOCKED_ADDRESS' });
  });

  it.each([
    ['file:///etc/passwd', 'UNSUPPORTED_SCHEME'], ['ftp://example.com/', 'UNSUPPORTED_SCHEME'], ['data:text/html,x', 'UNSUPPORTED_SCHEME'],
    ['javascript:alert(1)', 'UNSUPPORTED_SCHEME'], ['http://user:pass@example.com/', 'CREDENTIALS_IN_URL'], ['http://example.com:22/', 'BLOCKED_PORT'],
    ['http://example.com:6379/', 'BLOCKED_PORT'], ['http://', 'INVALID_URL'],
  ])('refuses %s', async (url, code) => {
    await expect(request(url, publicOnly)).rejects.toMatchObject({ code });
  });

  it('refuses names that resolve to private addresses, even next to public ones', async () => {
    const resolver: Resolver = async () => [{ address: '1.1.1.1', family: 4 }, { address: '10.0.0.5', family: 4 }];
    await expect(request('http://internal.example/', { ...limits, policy: { resolver } })).rejects.toMatchObject({ code: 'BLOCKED_ADDRESS' });
  });

  it('sends no request at all to a blocked target', async () => {
    const { port, requests } = await start({ '/': 'secret' });
    const resolver: Resolver = async () => [{ address: '127.0.0.1', family: 4 }];
    await expect(request(`http://attacker.example:8080/`, { ...limits, policy: { resolver } })).rejects.toMatchObject({ code: 'BLOCKED_ADDRESS' });
    await expect(crawl(`http://127.0.0.1:${port}/`)).rejects.toMatchObject({ code: 'BLOCKED_PORT' });
    expect(requests).toHaveLength(0);
  });
});

describe('DNS rebinding', () => {
  it('resolves once per request and connects to the validated address', async () => {
    const { port } = await start({ '/': 'fixture' });
    const resolver = vi.fn<Resolver>()
      .mockResolvedValueOnce([{ address: '127.0.0.1', family: 4 }])
      .mockResolvedValue([{ address: '169.254.169.254', family: 4 }]);
    // "rebind.invalid" can never resolve by itself, so success proves that the pinned address was used.
    const response = await request(`http://rebind.invalid:${port}/`, { ...limits, policy: { allowPrivateNetwork: true, resolver } });
    expect(Buffer.from(response.body).toString()).toBe('fixture');
    expect(resolver).toHaveBeenCalledTimes(1);
  });

  it('validates again when a redirect leads to the same, now rebound name', async () => {
    const { port } = await start({ '/': { status: 302, headers: { location: '/next' } }, '/next': 'secret' });
    const resolver = vi.fn<Resolver>()
      .mockResolvedValueOnce([{ address: '127.0.0.1', family: 4 }])
      .mockResolvedValue([{ address: '169.254.169.254', family: 4 }]);
    await expect(requestFollowing(`http://rebind.invalid:${port}/`, { ...limits, maxRedirects: 5, policy: { allowPrivateNetwork: true, resolver } }))
      .rejects.toMatchObject({ code: 'BLOCKED_ADDRESS' });
    expect(server?.requests.map((r) => r.path)).toEqual(['/']);
  });
});

describe('redirect targets', () => {
  it.each([
    ['http://169.254.169.254/latest/meta-data/', 'BLOCKED_ADDRESS'], ['http://[fe80::1]/', 'BLOCKED_ADDRESS'],
    ['file:///etc/passwd', 'UNSUPPORTED_SCHEME'], ['gopher://127.0.0.1/', 'UNSUPPORTED_SCHEME'], ['http://user:pw@127.0.0.1/', 'CREDENTIALS_IN_URL'], ['http://[bad', 'INVALID_REDIRECT'],
  ])('refuses a redirect to %s', async (location, code) => {
    const { origin } = await start({ '/': { status: 302, headers: { location } } });
    await expect(requestFollowing(origin, { ...local, maxRedirects: 5 })).rejects.toMatchObject({ code });
  });

  it('reports the refused redirect in a crawl instead of following it', async () => {
    const { origin } = await start({ '/': { status: 302, headers: { location: 'http://169.254.169.254/' } } });
    const snapshot = await crawl(origin, LOCAL);
    expect(snapshot.pages[0]).toMatchObject({ status: null, html: null, error: { code: 'BLOCKED_ADDRESS' } });
  });

  it('refuses sitemaps on blocked addresses', async () => {
    const { origin } = await start({ '/': '<h1>x</h1>', '/robots.txt': 'Sitemap: http://169.254.169.254/sitemap.xml\nSitemap: file:///etc/passwd' });
    const snapshot = await crawl(origin, LOCAL);
    expect(snapshot.sitemaps).toMatchObject([{ state: 'unavailable', error: { code: 'BLOCKED_ADDRESS' } }]);
  });
});

describe('resource limits', () => {
  it('stops slow headers and slow bodies', async () => {
    const { origin } = await start({
      '/silent': () => undefined,
      '/drip': (_req, res) => {
        res.writeHead(200, { 'content-type': 'text/html' });
        const timer = setInterval(() => res.write('x'), 20);
        res.on('close', () => clearInterval(timer));
      },
    });
    for (const path of ['/silent', '/drip']) {
      await expect(request(origin + path, { ...local, timeoutMs: 200 })).rejects.toMatchObject({ code: 'TIMEOUT' });
    }
  });
  it('covers DNS resolution with the timeout', async () => {
    const resolver: Resolver = () => new Promise(() => undefined);
    await expect(request('http://slow.example/', { ...limits, timeoutMs: 100, policy: { resolver } })).rejects.toMatchObject({ code: 'TIMEOUT' });
  });
  it('limits declared, streamed and decompressed size', async () => {
    const big = Buffer.alloc(2_000_000, 'a');
    const { origin } = await start({
      '/declared': { headers: { 'content-length': String(big.length) }, body: big },
      '/chunked': { body: big },
      '/bomb': { headers: { 'content-encoding': 'gzip' }, body: gzipSync(big) },
    });
    for (const path of ['/declared', '/chunked', '/bomb']) await expect(request(origin + path, local)).rejects.toMatchObject({ code: 'TOO_LARGE' });
  });
  it('reports broken compression', async () => {
    const { origin } = await start({ '/': { headers: { 'content-encoding': 'gzip' }, body: 'not gzip' } });
    await expect(request(origin, local)).rejects.toMatchObject({ code: 'DECODE_ERROR' });
  });
  it('rejects limits outside the permitted range', async () => {
    await expect(crawl('https://example.com', { maxPages: 101 })).rejects.toThrow(RangeError);
    await expect(crawl('https://example.com', { concurrency: 9 })).rejects.toThrow(RangeError);
  });
});
