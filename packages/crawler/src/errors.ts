export type FetchErrorCode =
  | 'INVALID_URL'
  | 'UNSUPPORTED_SCHEME'
  | 'CREDENTIALS_IN_URL'
  | 'BLOCKED_PORT'
  | 'BLOCKED_ADDRESS'
  | 'DNS_ERROR'
  | 'TIMEOUT'
  | 'ABORTED'
  | 'TOO_LARGE'
  | 'TOO_MANY_REDIRECTS'
  | 'REDIRECT_LOOP'
  | 'INVALID_REDIRECT'
  | 'ROBOTS_DISALLOWED'
  | 'ROBOTS_UNREACHABLE'
  | 'TLS_ERROR'
  | 'DECODE_ERROR'
  | 'NETWORK_ERROR';

export class FetchError extends Error {
  readonly code: FetchErrorCode;

  constructor(code: FetchErrorCode, message: string) {
    super(message);
    this.name = 'FetchError';
    this.code = code;
  }
}

export function toFetchError(error: unknown): FetchError {
  if (error instanceof FetchError) return error;
  const code = (error as NodeJS.ErrnoException | undefined)?.code ?? '';
  const message = error instanceof Error ? error.message : String(error);
  if (/^(ERR_TLS|ERR_SSL|CERT_|DEPTH_ZERO|SELF_SIGNED|UNABLE_TO_|EPROTO)/.test(code)) {
    return new FetchError('TLS_ERROR', message);
  }
  if (/^(Z_|ERR__ZSTD|ERR_BROTLI|ERR__ERROR_FORMAT|ERR_)/.test(code) && /decod|inflat|header check|brotli|zlib/i.test(`${code} ${message}`)) {
    return new FetchError('DECODE_ERROR', message);
  }
  if (/^Z_/.test(code)) return new FetchError('DECODE_ERROR', message);
  return new FetchError('NETWORK_ERROR', message || code || 'Unknown network error');
}
