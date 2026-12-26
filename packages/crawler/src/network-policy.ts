import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import ipaddr from 'ipaddr.js';
import { FetchError } from './errors.js';

export interface ResolvedAddress {
  address: string;
  family: 4 | 6;
}

export type Resolver = (hostname: string) => Promise<ResolvedAddress[]>;

export interface NetworkPolicy {
  /**
   * Also permits loopback and private (RFC 1918 / ULA) targets, for scanning a local development
   * site. Link-local and cloud metadata addresses stay blocked in every case.
   */
  allowPrivateNetwork?: boolean;
  /** Replaceable for tests. Results are always validated and pinned. */
  resolver?: Resolver;
}

const PUBLIC_PORTS = new Set(['', '80', '443', '8080', '8443']);
const GLOBAL_UNICAST_V6 = ipaddr.IPv6.parseCIDR('2000::/3');
/** AWS IMDS over IPv6 lives inside the unique-local range. */
const METADATA_V6 = ipaddr.IPv6.parse('fd00:ec2::254').toNormalizedString();

export const systemResolver: Resolver = async (hostname) =>
  (await lookup(hostname, { all: true, verbatim: true })).map(({ address, family }) => ({
    address,
    family: family === 6 ? 6 : 4,
  }));

/** Allow-list check: anything that is not plainly global unicast is refused. */
export function isAddressAllowed(address: string, allowPrivateNetwork = false): boolean {
  if (!ipaddr.isValid(address)) return false;
  const parsed = ipaddr.parse(address);

  if (parsed instanceof ipaddr.IPv6) {
    if (parsed.zoneId) return false;
    if (parsed.isIPv4MappedAddress()) {
      return isAddressAllowed(parsed.toIPv4Address().toString(), allowPrivateNetwork);
    }
    const range = parsed.range();
    if (range === 'rfc6052') {
      // NAT64: the IPv4 target is embedded in the last 32 bits.
      return isAddressAllowed(parsed.toByteArray().slice(12).join('.'), allowPrivateNetwork);
    }
    if (range === 'unicast') return parsed.match(GLOBAL_UNICAST_V6);
    if (!allowPrivateNetwork) return false;
    if (range === 'loopback') return true;
    return range === 'uniqueLocal' && parsed.toNormalizedString() !== METADATA_V6;
  }

  const range = parsed.range();
  if (range === 'unicast') return true;
  return allowPrivateNetwork && (range === 'loopback' || range === 'private');
}

/** Checks everything that can be decided without DNS. */
export function assertUrlAllowed(url: URL, policy: NetworkPolicy): void {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new FetchError('UNSUPPORTED_SCHEME', `Only http and https are supported, got "${url.protocol}"`);
  }
  if (url.username || url.password) {
    throw new FetchError('CREDENTIALS_IN_URL', 'URLs with embedded credentials are not accepted');
  }
  if (!policy.allowPrivateNetwork && !PUBLIC_PORTS.has(url.port)) {
    throw new FetchError('BLOCKED_PORT', `Port ${url.port} is not allowed`);
  }
}

/**
 * Resolves a host exactly once and returns only validated addresses. The caller connects to these
 * addresses directly, so a second, different DNS answer (DNS rebinding) can never be used.
 */
export async function resolveAllowed(url: URL, policy: NetworkPolicy): Promise<ResolvedAddress[]> {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const literal = isIP(host);
  let addresses: ResolvedAddress[];
  if (literal !== 0) {
    addresses = [{ address: host, family: literal === 6 ? 6 : 4 }];
  } else {
    try {
      addresses = await (policy.resolver ?? systemResolver)(host);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code ?? 'unknown error';
      throw new FetchError('DNS_ERROR', `Could not resolve ${host} (${code})`);
    }
  }
  if (addresses.length === 0) throw new FetchError('DNS_ERROR', `No address found for ${host}`);
  // One forbidden record is enough to refuse the whole host.
  for (const { address } of addresses) {
    if (!isAddressAllowed(address, policy.allowPrivateNetwork)) {
      throw new FetchError(
        'BLOCKED_ADDRESS',
        `${host} points to a private, local or reserved network address`,
      );
    }
  }
  return addresses;
}
