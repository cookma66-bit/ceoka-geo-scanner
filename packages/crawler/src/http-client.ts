import http from 'node:http';
import https from 'node:https';
import type { LookupFunction } from 'node:net';
import { Transform, type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import zlib from 'node:zlib';
import { FetchError, toFetchError } from './errors.js';
import {
  assertUrlAllowed,
  resolveAllowed,
  type NetworkPolicy,
  type ResolvedAddress,
} from './network-policy.js';

export const USER_AGENT_TOKEN = 'ceoka-geo-scanner';
export const USER_AGENT = `${USER_AGENT_TOKEN}/0.1.2 (+https://github.com/cookma66-bit/ceoka-geo-scanner)`;

export interface RequestOptions {
  policy: NetworkPolicy;
  /** Covers DNS, connection, headers and body together. */
  timeoutMs: number;
  /** Applies to the transferred and to the decompressed body. */
  maxBytes: number;
  accept?: string;
  signal?: AbortSignal | undefined;
}

export interface HttpResponse {
  url: string;
  status: number;
  headers: Record<string, string>;
  body: Uint8Array;
  /** Absolute redirect target, if the response is a redirect. */
  location: string | null;
}

const REDIRECT_STATUS = new Set([301, 302, 303, 307, 308]);

/** Performs exactly one request. Redirects are reported, never followed. */
export async function request(input: string | URL, options: RequestOptions): Promise<HttpResponse> {
  const url = parseUrl(input);
  assertUrlAllowed(url, options.policy);

  const timeout = AbortSignal.timeout(options.timeoutMs);
  const signal = options.signal ? AbortSignal.any([timeout, options.signal]) : timeout;
  try {
    const addresses = await abortable(resolveAllowed(url, options.policy), signal);
    return await send(url, addresses, options, signal);
  } catch (error) {
    if (options.signal?.aborted) throw new FetchError('ABORTED', 'The scan was cancelled');
    if (timeout.aborted) {
      throw new FetchError('TIMEOUT', `No complete response within ${options.timeoutMs} ms`);
    }
    throw toFetchError(error);
  }
}

export interface FollowOptions extends RequestOptions {
  maxRedirects: number;
}

/** Like `request`, but follows redirects. Every hop passes the full address validation again. */
export async function requestFollowing(input: string, options: FollowOptions): Promise<HttpResponse> {
  let url = input;
  const visited = new Set<string>();
  for (let hop = 0; hop <= options.maxRedirects; hop += 1) {
    if (visited.has(url)) throw new FetchError('REDIRECT_LOOP', 'The redirects form a loop');
    visited.add(url);
    const response = await request(url, options);
    if (response.location === null) return response;
    url = response.location;
  }
  throw new FetchError('TOO_MANY_REDIRECTS', `More than ${options.maxRedirects} redirects`);
}

export function parseUrl(input: string | URL): URL {
  try {
    return new URL(input);
  } catch {
    throw new FetchError('INVALID_URL', 'The address is not a valid URL');
  }
}

async function send(
  url: URL,
  addresses: ResolvedAddress[],
  options: RequestOptions,
  signal: AbortSignal,
): Promise<HttpResponse> {
  const response = await new Promise<http.IncomingMessage>((resolve, reject) => {
    const client = url.protocol === 'https:' ? https : http;
    const req = client.request(
      url,
      {
        method: 'GET',
        // No shared agent: a pooled socket could have been opened under different rules.
        agent: false,
        lookup: pinnedLookup(addresses),
        maxHeaderSize: 32 * 1024,
        signal,
        headers: {
          'user-agent': USER_AGENT,
          accept: options.accept ?? 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
          'accept-encoding': 'gzip, deflate, br',
          connection: 'close',
        },
      },
      resolve,
    );
    req.on('error', reject);
    req.end();
  });

  const status = response.statusCode ?? 0;
  const headers = flattenHeaders(response);
  const rawLocation = REDIRECT_STATUS.has(status) ? headers['location'] : undefined;
  if (rawLocation !== undefined) {
    response.destroy();
    let location: string;
    try {
      location = new URL(rawLocation, url).href;
    } catch {
      throw new FetchError('INVALID_REDIRECT', 'The redirect target is not a valid URL');
    }
    return { url: url.href, status, headers, body: Buffer.alloc(0), location };
  }

  const declared = Number(headers['content-length']);
  if (Number.isFinite(declared) && declared > options.maxBytes) {
    response.destroy();
    throw tooLarge(options.maxBytes);
  }
  const body = await readBody(response, headers['content-encoding'], options.maxBytes, signal);
  return { url: url.href, status, headers, body, location: null };
}

/** Answers every lookup of the socket layer with the addresses that were already validated. */
function pinnedLookup(addresses: ResolvedAddress[]): LookupFunction {
  return (_hostname, options, callback) => {
    if (options.all) {
      callback(null, addresses);
      return;
    }
    const first = addresses[0];
    if (first) callback(null, first.address, first.family);
    else callback(new Error('No validated address'), '', 4);
  };
}

async function readBody(
  response: Readable,
  encoding: string | undefined,
  maxBytes: number,
  signal: AbortSignal,
): Promise<Buffer> {
  const chunks: Buffer[] = [];
  const collect = limiter(maxBytes);
  collect.on('data', (chunk: Buffer) => chunks.push(chunk));
  const decoder = createDecoder(encoding);
  if (decoder) await pipeline(response, limiter(maxBytes), decoder, collect, { signal });
  else await pipeline(response, collect, { signal });
  return Buffer.concat(chunks);
}

function createDecoder(encoding: string | undefined): Transform | null {
  switch (encoding?.trim().toLowerCase()) {
    case undefined:
    case '':
    case 'identity':
      return null;
    case 'gzip':
    case 'x-gzip':
      return zlib.createGunzip();
    case 'deflate':
      return zlib.createInflate();
    case 'br':
      return zlib.createBrotliDecompress();
    default:
      throw new FetchError('DECODE_ERROR', 'Unsupported content encoding');
  }
}

function limiter(maxBytes: number): Transform {
  let total = 0;
  return new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      total += chunk.length;
      if (total > maxBytes) callback(tooLarge(maxBytes));
      else callback(null, chunk);
    },
  });
}

function tooLarge(maxBytes: number): FetchError {
  return new FetchError('TOO_LARGE', `The response exceeds the limit of ${maxBytes} bytes`);
}

function flattenHeaders(response: http.IncomingMessage): Record<string, string> {
  const flat: Record<string, string> = {};
  for (const [name, value] of Object.entries(response.headers)) {
    if (value !== undefined) flat[name] = Array.isArray(value) ? value.join(', ') : value;
  }
  // Repeated lines are kept apart, because a crawler name applies to its own line only.
  const robotsTags = response.headersDistinct['x-robots-tag'];
  if (robotsTags) flat['x-robots-tag'] = robotsTags.join('\n');
  return flat;
}

function abortable<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = (): void => reject(new FetchError('ABORTED', 'Aborted'));
    if (signal.aborted) return abort();
    signal.addEventListener('abort', abort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

/** Decodes a body using the HTTP charset, then a BOM or `<meta charset>`, then UTF-8. */
export function decodeText(body: Uint8Array, contentType: string | undefined): string {
  const fromHeader = /charset\s*=\s*"?([\w-]+)/i.exec(contentType ?? '')?.[1];
  const hasUtf8Bom = body[0] === 0xef && body[1] === 0xbb && body[2] === 0xbf;
  const head = Buffer.from(body.subarray(0, 2048)).toString('latin1');
  const fromMeta = /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(head)?.[1];
  for (const label of [hasUtf8Bom ? 'utf-8' : undefined, fromHeader, fromMeta]) {
    if (!label) continue;
    try {
      return new TextDecoder(label).decode(body);
    } catch {
      // Unknown label: try the next source.
    }
  }
  return new TextDecoder('utf-8').decode(body);
}
