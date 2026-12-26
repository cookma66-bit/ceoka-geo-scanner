/** robots.txt parsing and matching according to RFC 9309. */

export interface RobotsRule {
  allow: boolean;
  path: string;
}

export interface RobotsGroup {
  agents: string[];
  rules: RobotsRule[];
}

export interface RobotsFile {
  groups: RobotsGroup[];
  sitemaps: string[];
  /** Lines that are neither empty, comments nor `name: value` records. */
  invalidLines: number;
}

const MAX_ROBOTS_LENGTH = 512 * 1024;

export function parseRobots(text: string): RobotsFile {
  const file: RobotsFile = { groups: [], sitemaps: [], invalidLines: 0 };
  let current: RobotsGroup | null = null;
  let collectingAgents = false;

  for (const raw of text.slice(0, MAX_ROBOTS_LENGTH).replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    if (line === '') continue;
    const separator = line.indexOf(':');
    if (separator < 1) {
      file.invalidLines += 1;
      continue;
    }
    const field = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();

    if (field === 'user-agent') {
      if (!current || !collectingAgents) {
        current = { agents: [], rules: [] };
        file.groups.push(current);
        collectingAgents = true;
      }
      current.agents.push(productToken(value));
    } else if (field === 'allow' || field === 'disallow') {
      collectingAgents = false;
      // An empty value matches nothing, so "Disallow:" permits everything.
      if (current && value !== '') current.rules.push({ allow: field === 'allow', path: value });
    } else if (field === 'sitemap') {
      if (value !== '') file.sitemaps.push(value);
    }
  }
  return file;
}

export interface RobotsDecision {
  allowed: boolean;
  /** Rule that decided, or `null` when no rule matched. */
  rule: RobotsRule | null;
  /** `specific`: a group names this crawler; `wildcard`: the `*` group; `none`: no group applies. */
  group: 'specific' | 'wildcard' | 'none';
}

export function checkRobots(file: RobotsFile, userAgentToken: string, url: string): RobotsDecision {
  const target = new URL(url);
  const path = normalizePath(target.pathname + target.search);
  if (path === '/robots.txt') return { allowed: true, rule: null, group: 'none' };

  const token = userAgentToken.toLowerCase();
  const specific = file.groups.filter((g) => g.agents.includes(token));
  const groups = specific.length > 0 ? specific : file.groups.filter((g) => g.agents.includes('*'));
  const group = specific.length > 0 ? 'specific' : groups.length > 0 ? 'wildcard' : 'none';

  let best: RobotsRule | null = null;
  let bestLength = -1;
  for (const rule of groups.flatMap((g) => g.rules)) {
    const pattern = normalizePath(rule.path);
    if (!matchesPattern(path, pattern)) continue;
    if (pattern.length > bestLength || (pattern.length === bestLength && rule.allow)) {
      best = rule;
      bestLength = pattern.length;
    }
  }
  return { allowed: best?.allow ?? true, rule: best, group };
}

function productToken(value: string): string {
  if (value.startsWith('*')) return '*';
  return (/^[a-z_-]+/i.exec(value)?.[0] ?? value).toLowerCase();
}

/** Makes percent-encoding comparable: unreserved octets decoded, everything else encoded. */
function normalizePath(path: string): string {
  return path
    .replace(/%([0-9a-f]{2})/gi, (match, hex: string) => {
      const char = String.fromCharCode(Number.parseInt(hex, 16));
      return /[A-Za-z0-9\-._~]/.test(char) ? char : match.toUpperCase();
    })
    .replace(/[^\x21-\x7e]+/gu, (chars) => encodeURIComponent(chars.toWellFormed()));
}

/**
 * Matches `*` and a trailing `$` without regular expressions, so hostile patterns cannot cause
 * exponential backtracking.
 */
export function matchesPattern(path: string, pattern: string): boolean {
  const anchored = pattern.endsWith('$');
  const parts = (anchored ? pattern.slice(0, -1) : pattern).split('*');
  const first = parts[0] ?? '';
  if (!path.startsWith(first)) return false;
  let position = first.length;
  if (parts.length === 1) return !anchored || position === path.length;

  for (let index = 1; index < parts.length; index += 1) {
    const part = parts[index] ?? '';
    if (index === parts.length - 1 && anchored) {
      return path.length - part.length >= position && path.endsWith(part);
    }
    const found = path.indexOf(part, position);
    if (found === -1) return false;
    position = found + part.length;
  }
  return true;
}
