import type {
  PageSnapshot,
  RedirectHop,
  SiteSnapshot,
  SkippedUrl,
  TextResource,
} from '@ceoka/geo-core';
import { FetchError, toFetchError } from './errors.js';
import { attribute, byTag, hasToken, parseHtml } from './html.js';
import {
  decodeText,
  parseUrl,
  request,
  requestFollowing,
  USER_AGENT_TOKEN,
  type HttpResponse,
  type RequestOptions,
} from './http-client.js';
import { assertUrlAllowed, type NetworkPolicy } from './network-policy.js';
import { checkRobots, parseRobots, type RobotsFile } from './robots.js';

export interface CrawlProgress {
  phase: 'robots' | 'pages' | 'done';
  completed: number;
  total: number;
  url: string | null;
}

export interface CrawlOptions {
  /** 1–100, default 5. */
  maxPages?: number;
  /** Parallel requests, 1–8, default 2. */
  concurrency?: number;
  /** Per request in milliseconds, 100–60000, default 10000. */
  timeoutMs?: number;
  /** For the whole crawl in milliseconds, 1000–900000, default 120000. */
  totalTimeoutMs?: number;
  /** Per response in bytes, 1024–20971520, default 5242880. */
  maxBytes?: number;
  /** Redirects per page, 0–10, default 5. */
  maxRedirects?: number;
  network?: NetworkPolicy;
  signal?: AbortSignal;
  onProgress?: (progress: CrawlProgress) => void;
  /** Clock used for `fetchedAt`. */
  now?: () => Date;
}

export const CRAWL_LIMITS = {
  maxPages: { min: 1, max: 100, default: 5 },
  concurrency: { min: 1, max: 8, default: 2 },
  timeoutMs: { min: 100, max: 60_000, default: 10_000 },
  totalTimeoutMs: { min: 1_000, max: 900_000, default: 120_000 },
  maxBytes: { min: 1_024, max: 20 * 1024 * 1024, default: 5 * 1024 * 1024 },
  maxRedirects: { min: 0, max: 10, default: 5 },
} as const;

const MAX_QUEUE = 2_000;
const MAX_SITEMAPS = 3;
const NON_HTML_PATH =
  /\.(?:avif|bmp|css|csv|docx?|eot|epub|gif|gz|ico|jpe?g|js|json|m4a|m4v|mjs|mov|mp3|mp4|ogg|otf|pdf|png|pptx?|rar|rss|svg|tar|tiff?|ttf|txt|wav|webm|webp|woff2?|xlsx?|xml|zip)$/i;

type RobotsState = { resource: TextResource; file: RobotsFile | null };

/** Adds `https://` to bare host names and validates everything that needs no network access. */
export function normalizeStartUrl(input: string, policy: NetworkPolicy = {}): string {
  const trimmed = input.trim();
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^[^/:]+:\d+(?:[/?#]|$)/.test(trimmed);
  const url = parseUrl(hasScheme ? trimmed : `https://${trimmed}`);
  assertUrlAllowed(url, policy);
  url.hash = '';
  return url.href;
}

export async function crawl(input: string, options: CrawlOptions = {}): Promise<SiteSnapshot> {
  const limits = {
    maxPages: limit('maxPages', options.maxPages),
    concurrency: limit('concurrency', options.concurrency),
    timeoutMs: limit('timeoutMs', options.timeoutMs),
    totalTimeoutMs: limit('totalTimeoutMs', options.totalTimeoutMs),
    maxBytes: limit('maxBytes', options.maxBytes),
    maxRedirects: limit('maxRedirects', options.maxRedirects),
  };
  const policy = options.network ?? {};
  const requestedUrl = normalizeStartUrl(input, policy);
  const fetchedAt = (options.now?.() ?? new Date()).toISOString();
  const deadline = performance.now() + limits.totalTimeoutMs;
  const report = options.onProgress ?? (() => undefined);

  const requestOptions = (accept?: string): RequestOptions => ({
    policy,
    timeoutMs: Math.max(1, Math.min(limits.timeoutMs, Math.ceil(deadline - performance.now()))),
    maxBytes: limits.maxBytes,
    signal: options.signal,
    ...(accept ? { accept } : {}),
  });

  const robotsByOrigin = new Map<string, Promise<RobotsState>>();
  const getRobots = (origin: string): Promise<RobotsState> => {
    let state = robotsByOrigin.get(origin);
    if (!state) {
      state = fetchText(`${origin}/robots.txt`, requestOptions('text/plain,*/*;q=0.1')).then((resource) => ({
        resource,
        file: resource.state === 'found' ? parseRobots(resource.body ?? '') : null,
      }));
      robotsByOrigin.set(origin, state);
    }
    return state;
  };

  /** Applies robots.txt and address validation to every single hop. */
  const fetchPage = async (url: string, stayOn: string | null): Promise<PageSnapshot | 'left_site'> => {
    const redirects: RedirectHop[] = [];
    const visited = new Set<string>();
    let current = url;
    const failed = (error: FetchError): PageSnapshot => ({
      requestedUrl: url,
      finalUrl: current,
      status: null,
      redirects,
      headers: {},
      html: null,
      bytes: 0,
      error: { code: error.code, message: error.message },
    });
    try {
      for (;;) {
        if (visited.has(current)) throw new FetchError('REDIRECT_LOOP', 'The redirects form a loop');
        visited.add(current);
        assertUrlAllowed(new URL(current), policy);
        assertRobotsAllow(await getRobots(new URL(current).origin), current);
        const response = await request(current, requestOptions());
        if (response.location === null) return toPage(url, current, redirects, response);
        redirects.push({ from: current, to: response.location, status: response.status });
        if (redirects.length > limits.maxRedirects) {
          throw new FetchError('TOO_MANY_REDIRECTS', `More than ${limits.maxRedirects} redirects`);
        }
        const next = new URL(response.location);
        next.hash = '';
        if (stayOn !== null && next.origin !== stayOn) return 'left_site';
        current = next.href;
      }
    } catch (error) {
      const problem = toFetchError(error);
      if (problem.code === 'ABORTED') throw problem;
      return failed(problem);
    }
  };

  report({ phase: 'robots', completed: 0, total: limits.maxPages, url: requestedUrl });
  const startPage = await fetchPage(requestedUrl, null);
  if (startPage === 'left_site') throw new Error('unreachable');
  const startUrl = startPage.finalUrl;
  const origin = new URL(startUrl).origin;
  const robots = await getRobots(origin);

  // When the start host itself was refused, nothing else on it may be contacted either.
  const reachable = startPage.status !== null || startPage.error?.code === 'ROBOTS_DISALLOWED';
  const mayFetch = (url: string): boolean => robotsAllow(robots, url);
  const auxiliary = async (url: string, accept: string): Promise<TextResource> => {
    if (!reachable) return unavailable(url, 'SKIPPED', 'Not requested because the start page was unreachable');
    if (new URL(url).origin === origin && !mayFetch(url)) {
      return unavailable(url, 'ROBOTS_DISALLOWED', 'robots.txt does not allow this scanner to fetch the file');
    }
    return fetchText(url, requestOptions(accept));
  };

  const sitemaps: TextResource[] = [];
  for (const url of sitemapUrls(robots.file, origin, policy)) {
    sitemaps.push(await auxiliary(url, 'application/xml,text/xml;q=0.9,*/*;q=0.1'));
  }
  const llmsTxt = await auxiliary(`${origin}/llms.txt`, 'text/plain,text/markdown,*/*;q=0.1');

  const pages: PageSnapshot[] = [startPage];
  const skipped: SkippedUrl[] = [];
  const known = new Set([requestedUrl, startUrl]);
  const queue: string[] = [];
  const enqueue = (urls: string[]): void => {
    for (const url of urls) {
      if (known.has(url) || known.size >= MAX_QUEUE) continue;
      known.add(url);
      if (mayFetch(url)) queue.push(url);
      else skipped.push({ url, reason: 'robots' });
    }
  };
  enqueue(extractLinks(startPage, origin));
  if (startPage.html !== null) enqueue(sitemaps.flatMap((s) => sitemapPages(s, origin)));

  const progress = (url: string | null): void =>
    report({
      phase: 'pages',
      completed: pages.length,
      total: Math.min(limits.maxPages, pages.length + queue.length),
      url,
    });
  progress(startUrl);

  // Fixed-size batches keep the page order independent of response times.
  while (queue.length > 0 && pages.length < limits.maxPages) {
    if (performance.now() >= deadline) {
      skipped.push(...queue.splice(0).map((url) => ({ url, reason: 'time_limit' as const })));
      break;
    }
    const batch = queue.splice(0, Math.min(limits.concurrency, limits.maxPages - pages.length));
    const fetched = await Promise.all(batch.map((url) => fetchPage(url, origin)));
    for (const page of fetched) {
      if (page === 'left_site') continue;
      const duplicate = page.finalUrl !== page.requestedUrl && known.has(page.finalUrl);
      known.add(page.finalUrl);
      if (duplicate || !isAuditable(page)) continue;
      pages.push(page);
      enqueue(extractLinks(page, origin));
    }
    progress(batch.at(-1) ?? null);
  }
  skipped.push(...queue.map((url) => ({ url, reason: 'page_limit' as const })));
  report({ phase: 'done', completed: pages.length, total: pages.length, url: null });

  return {
    requestedUrl,
    startUrl,
    origin,
    fetchedAt,
    robots: robots.resource,
    sitemaps,
    llmsTxt,
    pages,
    skipped: skipped.slice(0, 200),
    limits: { maxPages: limits.maxPages },
  };
}

function limit(name: keyof typeof CRAWL_LIMITS, value: number | undefined): number {
  const range = CRAWL_LIMITS[name];
  if (value === undefined) return range.default;
  if (!Number.isInteger(value) || value < range.min || value > range.max) {
    throw new RangeError(`${name} must be an integer between ${range.min} and ${range.max}`);
  }
  return value;
}

function robotsAllow(state: RobotsState, url: string): boolean {
  if (state.file) return checkRobots(state.file, USER_AGENT_TOKEN, url).allowed;
  return state.resource.state === 'missing';
}

function assertRobotsAllow(state: RobotsState, url: string): void {
  if (robotsAllow(state, url)) return;
  if (state.file) {
    throw new FetchError('ROBOTS_DISALLOWED', 'robots.txt does not allow this scanner to fetch the page');
  }
  const { error, status } = state.resource;
  // A network problem with robots.txt is the network problem of the whole host.
  if (error) throw new FetchError(error.code as FetchError['code'], error.message);
  // RFC 9309: an unreachable robots.txt (5xx) means complete disallow.
  throw new FetchError('ROBOTS_UNREACHABLE', `robots.txt answered with status ${status ?? 'unknown'}`);
}

async function fetchText(url: string, options: RequestOptions): Promise<TextResource> {
  try {
    const response = await requestFollowing(url, { ...options, maxRedirects: 5 });
    const { status } = response;
    const state =
      status >= 200 && status < 300
        ? 'found'
        : status >= 400 && status < 500
          ? 'missing'
          : status >= 500
            ? 'server_error'
            : 'unavailable';
    const contentType = response.headers['content-type'] ?? null;
    return {
      url,
      state,
      status,
      contentType,
      body: state === 'found' ? decodeText(response.body, contentType ?? undefined) : null,
    };
  } catch (error) {
    const problem = toFetchError(error);
    if (problem.code === 'ABORTED') throw problem;
    return unavailable(url, problem.code, problem.message);
  }
}

function unavailable(url: string, code: string, message: string): TextResource {
  return { url, state: 'unavailable', status: null, contentType: null, body: null, error: { code, message } };
}

function toPage(
  requestedUrl: string,
  finalUrl: string,
  redirects: RedirectHop[],
  response: HttpResponse,
): PageSnapshot {
  const contentType = response.headers['content-type'];
  const isHtml = /^\s*(?:text\/html|application\/xhtml\+xml)/i.test(contentType ?? '');
  return {
    requestedUrl,
    finalUrl,
    status: response.status,
    redirects,
    headers: response.headers,
    html: isHtml ? decodeText(response.body, contentType) : null,
    bytes: response.body.length,
  };
}

/** Linked downloads without an HTML body are not pages. Errors stay, because they are findings. */
function isAuditable(page: PageSnapshot): boolean {
  return page.html !== null || page.status === null || page.status >= 400;
}

function extractLinks(page: PageSnapshot, origin: string): string[] {
  if (page.html === null || page.status === null || page.status >= 300) return [];
  try {
    const document = parseHtml(page.html);
    const baseHref = byTag(document, 'base').map((el) => attribute(el, 'href')).find((href) => href !== null);
    const base = safeUrl(baseHref ?? '', page.finalUrl)?.href ?? page.finalUrl;
    return byTag(document, 'a')
      .filter((link) => !hasToken(link, 'rel', 'nofollow'))
      .flatMap((link) => internalPage(attribute(link, 'href') ?? '', base, origin) ?? []);
  } catch {
    return [];
  }
}

function internalPage(href: string, base: string, origin: string): string | null {
  if (href === '') return null;
  const url = safeUrl(href, base);
  if (!url || url.origin !== origin || url.username || url.password) return null;
  if (NON_HTML_PATH.test(url.pathname)) return null;
  url.hash = '';
  return url.href;
}

function sitemapUrls(file: RobotsFile | null, origin: string, policy: NetworkPolicy): string[] {
  const declared = (file?.sitemaps ?? []).flatMap((value) => {
    const url = safeUrl(value, origin);
    if (!url) return [];
    try {
      assertUrlAllowed(url, policy);
      return [url.href];
    } catch {
      return [];
    }
  });
  return declared.length > 0 ? [...new Set(declared)].slice(0, MAX_SITEMAPS) : [`${origin}/sitemap.xml`];
}

function sitemapPages(sitemap: TextResource, origin: string): string[] {
  if (sitemap.body === null || !/<urlset[\s>]/i.test(sitemap.body)) return [];
  const urls: string[] = [];
  for (const match of sitemap.body.matchAll(/<loc>([^<]{1,2048})<\/loc>/gi)) {
    const page = internalPage((match[1] ?? '').trim().replaceAll('&amp;', '&'), origin, origin);
    if (page) urls.push(page);
    if (urls.length >= 500) break;
  }
  return urls;
}

function safeUrl(value: string, base: string): URL | null {
  try {
    return new URL(value, base);
  } catch {
    return null;
  }
}
