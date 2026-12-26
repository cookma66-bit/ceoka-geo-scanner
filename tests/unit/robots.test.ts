import { describe, expect, it } from 'vitest';
import { checkRobots, parseRobots } from '@ceoka/geo-crawler';

const allowed = (body: string, path: string, agent = 'testbot') => checkRobots(parseRobots(body), agent, `https://example.com${path}`).allowed;

describe('robots.txt (RFC 9309)', () => {
  it('prefers the group that names the crawler over the wildcard group', () => {
    const body = 'User-agent: *\nDisallow: /\n\nUser-agent: TestBot\nAllow: /';
    expect(allowed(body, '/')).toBe(true);
    expect(allowed(body, '/', 'other')).toBe(false);
  });
  it('merges several groups for the same crawler', () => {
    const body = 'User-agent: testbot\nDisallow: /a\n\nUser-agent: x\nDisallow: /\n\nUser-agent: testbot\nDisallow: /b';
    expect([allowed(body, '/a'), allowed(body, '/b'), allowed(body, '/c')]).toEqual([false, false, true]);
  });
  it('shares rules between consecutive user-agent lines', () => {
    expect(allowed('User-agent: a\nUser-agent: testbot\nDisallow: /', '/')).toBe(false);
  });
  it('uses the longest match and lets allow win ties', () => {
    expect(allowed('User-agent: *\nDisallow: /shop\nAllow: /shop/public', '/shop/public/1')).toBe(true);
    expect(allowed('User-agent: *\nDisallow: /page\nAllow: /page', '/page')).toBe(true);
  });
  it('supports wildcards and end anchors', () => {
    const body = 'User-agent: *\nDisallow: /*.pdf$\nDisallow: /*?session=';
    expect(allowed(body, '/docs/file.pdf')).toBe(false);
    expect(allowed(body, '/docs/file.pdf?x=1')).toBe(true);
    expect(allowed(body, '/a?session=1')).toBe(false);
  });
  it('treats an empty disallow as permission', () => expect(allowed('User-agent: *\nDisallow:', '/')).toBe(true));
  it('compares percent-encoded paths', () => {
    expect(allowed('User-agent: *\nDisallow: /über', '/%C3%BCber')).toBe(false);
    expect(allowed('User-agent: *\nDisallow: /%7Euser', '/~user')).toBe(false);
  });
  it('ignores versions, comments, BOM and unknown fields', () => {
    expect(allowed('\uFEFFUser-agent: TestBot/2.0 # note\r\nCrawl-delay: 5\r\nDisallow: /x # y', '/x')).toBe(false);
  });
  it('counts invalid lines and collects sitemaps', () => {
    expect(parseRobots('<html>\nSitemap: https://example.com/s.xml')).toMatchObject({ invalidLines: 1, sitemaps: ['https://example.com/s.xml'] });
  });
});
