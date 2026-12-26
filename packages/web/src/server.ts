import { readFile } from 'node:fs/promises';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  CRAWL_LIMITS,
  FetchError,
  FORMAT_INFO,
  LANGUAGES,
  listRules,
  normalizeStartUrl,
  priorities,
  renderReport,
  REPORT_FORMATS,
  ScanStore,
  TooManyScansError,
  type Language,
  type NetworkPolicy,
  type ReportFormat,
  type ScanJob,
} from '@ceoka/geo-scanner';

export interface WebServerOptions {
  /** Default 127.0.0.1. Anything else exposes the scanner to your network. */
  host?: string;
  /** Default 4310. 0 picks a free port. */
  port?: number;
  /** Additional host names accepted in the Host header, needed for non-loopback use. */
  allowedHosts?: string[];
  network?: NetworkPolicy;
  store?: ScanStore;
}

export interface WebServer {
  url: string;
  close(): Promise<void>;
}

const MAX_BODY_BYTES = 10_000;
const STATIC_FILES: Record<string, { file: string; type: string }> = {
  '/': { file: 'index.html', type: 'text/html; charset=utf-8' },
  '/app.js': { file: 'app.js', type: 'text/javascript; charset=utf-8' },
  '/i18n.js': { file: 'i18n.js', type: 'text/javascript; charset=utf-8' },
  '/app.css': { file: 'app.css', type: 'text/css; charset=utf-8' },
  '/icon.svg': { file: 'icon.svg', type: 'image/svg+xml' },
};
const SECURITY_HEADERS = {
  'content-security-policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
  'cache-control': 'no-store',
};

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function startWebServer(options: WebServerOptions = {}): Promise<WebServer> {
  const host = options.host ?? '127.0.0.1';
  const store = options.store ?? new ScanStore();
  const allowedHosts = new Set(
    ['localhost', '127.0.0.1', '[::1]', ...(options.allowedHosts ?? [])].map((name) => name.toLowerCase()),
  );
  const assets = new Map<string, { body: Buffer; type: string }>();
  for (const [path, { file, type }] of Object.entries(STATIC_FILES)) {
    assets.set(path, { body: await readFile(new URL(`./public/${file}`, import.meta.url)), type });
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((error: unknown) => {
      const known = error instanceof HttpError ? error : new HttpError(500, 'INTERNAL_ERROR', 'Internal error');
      if (res.headersSent) res.destroy();
      else sendJson(res, known.status, { error: { code: known.code, message: known.message } });
    });
  });
  server.requestTimeout = 10_000;
  server.headersTimeout = 10_000;

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);
    assertSameOrigin(req);
    const url = new URL(req.url ?? '/', 'http://localhost');
    const method = req.method ?? 'GET';

    const asset = assets.get(url.pathname);
    if (asset && (method === 'GET' || method === 'HEAD')) {
      res.writeHead(200, { 'content-type': asset.type, 'content-length': asset.body.length });
      res.end(method === 'HEAD' ? undefined : asset.body);
      return;
    }
    if (url.pathname === '/api/v1/rules' && method === 'GET') return sendJson(res, 200, { rules: listRules() });
    if (url.pathname === '/api/v1/scans' && method === 'POST') return startScan(req, res);

    const match = /^\/api\/v1\/scans\/([0-9a-f-]{36})(\/report)?$/.exec(url.pathname);
    const job = match?.[1] ? store.get(match[1]) : null;
    if (match && !job) throw new HttpError(404, 'SCAN_NOT_FOUND', 'This scan does not exist or is no longer stored');
    if (job && match?.[2] && method === 'GET') return sendReport(res, job, url.searchParams);
    if (job && !match?.[2] && method === 'GET') return sendJson(res, 200, toResponse(job));
    if (job && !match?.[2] && method === 'DELETE') {
      store.cancel(job.id);
      return sendJson(res, 202, { id: job.id });
    }
    throw new HttpError(404, 'NOT_FOUND', 'Not found');
  }

  /** Blocks DNS rebinding against the local server and requests from other websites. */
  function assertSameOrigin(req: IncomingMessage): void {
    const hostHeader = (req.headers.host ?? '').toLowerCase();
    const name = hostHeader.replace(/:\d+$/, '');
    if (!allowedHosts.has(name)) throw new HttpError(403, 'HOST_NOT_ALLOWED', 'Host not allowed');
    const { origin } = req.headers;
    if (origin !== undefined && origin.toLowerCase() !== `http://${hostHeader}` && origin.toLowerCase() !== `https://${hostHeader}`) {
      throw new HttpError(403, 'ORIGIN_NOT_ALLOWED', 'Requests from other origins are not allowed');
    }
    const site = req.headers['sec-fetch-site'];
    if (site === 'cross-site' && req.headers['sec-fetch-mode'] !== 'navigate') {
      throw new HttpError(403, 'ORIGIN_NOT_ALLOWED', 'Requests from other origins are not allowed');
    }
  }

  async function startScan(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) {
      throw new HttpError(415, 'JSON_REQUIRED', 'Content-Type must be application/json');
    }
    const input = parseInput(await readBody(req));
    const network = options.network ?? {};
    let target: string;
    try {
      target = normalizeStartUrl(input.url, network);
    } catch (error) {
      if (error instanceof FetchError) throw new HttpError(400, error.code, error.message);
      throw error;
    }
    try {
      const job = store.start(target, { language: input.language, maxPages: input.maxPages, network });
      sendJson(res, 202, toResponse(job));
    } catch (error) {
      if (error instanceof TooManyScansError) throw new HttpError(429, 'TOO_MANY_SCANS', error.message);
      throw error;
    }
  }

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port ?? 4310, host, resolve);
  });
  const { port, family, address } = server.address() as AddressInfo;
  return {
    url: `http://${family === 'IPv6' ? `[${address}]` : address}:${port}`,
    close: () =>
      new Promise((resolve) => {
        store.cancelAll();
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}

function toResponse(job: ScanJob): object {
  return { ...job, priorities: job.report ? priorities(job.report).map((result) => result.ruleId) : [] };
}

function sendReport(res: ServerResponse, job: ScanJob, params: URLSearchParams): void {
  if (!job.report) throw new HttpError(409, 'REPORT_NOT_READY', 'The report is not available');
  const format = params.get('format') ?? 'json';
  const language = params.get('lang') ?? job.report.language;
  if (!isFormat(format)) throw new HttpError(400, 'INVALID_FORMAT', `format must be one of ${REPORT_FORMATS.join(', ')}`);
  if (!isLanguage(language)) throw new HttpError(400, 'INVALID_LANGUAGE', `lang must be one of ${LANGUAGES.join(', ')}`);
  const { mediaType, extension } = FORMAT_INFO[format];
  const host = new URL(job.report.target.startUrl).hostname.replace(/[^a-z0-9.-]/gi, '');
  res.writeHead(200, {
    'content-type': mediaType,
    'content-disposition': `attachment; filename="geo-report-${host}.${extension}"`,
    'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  });
  res.end(renderReport(job.report, format, language));
}

function parseInput(body: string): { url: string; maxPages: number; language: Language } {
  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    throw new HttpError(400, 'INVALID_JSON', 'The request body is not valid JSON');
  }
  if (typeof value !== 'object' || value === null) throw new HttpError(400, 'INVALID_JSON', 'A JSON object is required');
  const { url, maxPages = CRAWL_LIMITS.maxPages.default, language = 'en' } = value as Record<string, unknown>;
  if (typeof url !== 'string' || url.trim() === '' || url.length > 2_048) throw new HttpError(400, 'INVALID_URL', 'url is required');
  if (typeof maxPages !== 'number' || !Number.isInteger(maxPages) || maxPages < 1 || maxPages > CRAWL_LIMITS.maxPages.max) {
    throw new HttpError(400, 'INVALID_OPTION', `maxPages must be between 1 and ${CRAWL_LIMITS.maxPages.max}`);
  }
  if (typeof language !== 'string' || !isLanguage(language)) throw new HttpError(400, 'INVALID_LANGUAGE', 'Unknown language');
  return { url, maxPages, language };
}

const isFormat = (value: string): value is ReportFormat => (REPORT_FORMATS as readonly string[]).includes(value);
const isLanguage = (value: string): value is Language => (LANGUAGES as readonly string[]).includes(value);

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, 'BODY_TOO_LARGE', 'The request body is too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function sendJson(res: ServerResponse, status: number, value: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(value));
}
