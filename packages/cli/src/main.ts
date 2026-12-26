import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { startStdioServer } from '@ceoka/geo-mcp';
import {
  CATEGORIES,
  CRAWL_LIMITS,
  ENGINE_VERSION,
  FetchError,
  getRule,
  LANGUAGES,
  listRules,
  renderReport,
  REPORT_FORMATS,
  scanUrl,
  toText,
  type Language,
  type ReportFormat,
} from '@ceoka/geo-scanner';
import { startWebServer } from '@ceoka/geo-web';
import { HELP } from './help.js';

export const EXIT = { ok: 0, error: 1, usage: 2, belowThreshold: 3 } as const;

export interface CliIo {
  stdout: { write(text: string): unknown; isTTY?: boolean };
  stderr: { write(text: string): unknown; isTTY?: boolean };
  /** Ends a scan or server. */
  signal?: AbortSignal;
}

class UsageError extends Error {}

const OPTIONS = {
  format: { type: 'string' },
  output: { type: 'string', short: 'o' },
  lang: { type: 'string' },
  'max-pages': { type: 'string' },
  concurrency: { type: 'string' },
  timeout: { type: 'string' },
  'fail-under': { type: 'string' },
  'allow-private-network': { type: 'boolean' },
  quiet: { type: 'boolean', short: 'q' },
  port: { type: 'string' },
  host: { type: 'string' },
  'allowed-host': { type: 'string', multiple: true },
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
} as const;

const COMMAND_OPTIONS: Record<string, readonly (keyof typeof OPTIONS)[]> = {
  scan: ['format', 'output', 'lang', 'max-pages', 'concurrency', 'timeout', 'fail-under', 'allow-private-network', 'quiet'],
  rules: ['format', 'lang'],
  serve: ['port', 'host', 'allowed-host', 'allow-private-network', 'lang'],
  mcp: [],
};

type Values = ReturnType<typeof parse>['values'];
const parse = (args: string[]) => parseArgs({ args, options: OPTIONS, allowPositionals: true, strict: true });

export async function main(args: string[], io: CliIo = process): Promise<number> {
  try {
    const { values, positionals } = parseUsage(args);
    const language = choice('lang', values.lang ?? 'en', LANGUAGES);
    if (values.version) {
      io.stdout.write(`${ENGINE_VERSION}\n`);
      return EXIT.ok;
    }
    const [command, ...rest] = positionals;
    if (values.help || command === undefined || command === 'help') {
      io.stdout.write(HELP[language]);
      return values.help || command === 'help' ? EXIT.ok : EXIT.usage;
    }
    const allowed = COMMAND_OPTIONS[command];
    if (!allowed) throw new UsageError(`Unknown command "${command}"`);
    const wrong = Object.keys(values).find((name) => !allowed.includes(name as keyof typeof OPTIONS));
    if (wrong) throw new UsageError(`Option --${wrong} does not apply to "${command}"`);

    switch (command) {
      case 'scan':
        return await scan(rest, values, language, io);
      case 'rules':
        return rules(rest, values, language, io);
      case 'serve':
        return await serve(rest, values, language, io);
      default:
        expectCount(rest, 0);
        await startStdioServer();
        io.stderr.write('ceoka GEO Scanner: MCP server is ready (STDIO)\n');
        return EXIT.ok;
    }
  } catch (error) {
    if (error instanceof UsageError || error instanceof RangeError) {
      io.stderr.write(`${error.message}\nSee ceoka-geo --help\n`);
      return EXIT.usage;
    }
    const message = error instanceof FetchError ? `${error.code}: ${error.message}` : error instanceof Error ? error.message : String(error);
    io.stderr.write(`${message}\n`);
    return error instanceof FetchError && ['INVALID_URL', 'UNSUPPORTED_SCHEME', 'CREDENTIALS_IN_URL', 'BLOCKED_PORT'].includes(error.code) ? EXIT.usage : EXIT.error;
  }
}

async function scan(rest: string[], values: Values, language: Language, io: CliIo): Promise<number> {
  expectCount(rest, 1);
  const format = choice('format', values.format ?? 'text', REPORT_FORMATS);
  const threshold = values['fail-under'] === undefined ? null : number('fail-under', values['fail-under'], 0, 100);
  const { maxPages, concurrency } = CRAWL_LIMITS;
  const controller = new AbortController();
  const interrupt = (): void => controller.abort();
  process.once('SIGINT', interrupt);
  try {
    const report = await scanUrl(rest[0] ?? '', {
      language,
      ...(values['max-pages'] ? { maxPages: integer('max-pages', values['max-pages'], maxPages.min, maxPages.max) } : {}),
      ...(values.concurrency ? { concurrency: integer('concurrency', values.concurrency, concurrency.min, concurrency.max) } : {}),
      ...(values.timeout ? { timeoutMs: Math.round(number('timeout', values.timeout, 0.1, 60) * 1_000) } : {}),
      network: { allowPrivateNetwork: values['allow-private-network'] ?? false },
      signal: io.signal ? AbortSignal.any([io.signal, controller.signal]) : controller.signal,
      onProgress: ({ phase, completed, total }) => {
        if (!values.quiet && io.stderr.isTTY) io.stderr.write(phase === 'done' ? '\r\u001b[K' : `\r\u001b[K${completed}/${total}`);
      },
    });
    const useColor = format === 'text' && !values.output && io.stdout.isTTY === true && !process.env['NO_COLOR'];
    const content = useColor ? toText(report, language, { color: true }) : renderReport(report, format satisfies ReportFormat, language);
    if (values.output) {
      await writeFile(values.output, content, 'utf8');
      if (!values.quiet) io.stderr.write(`${values.output}\n`);
    } else {
      io.stdout.write(content);
    }
    const start = report.pages[0];
    if (start?.error) {
      io.stderr.write(`${start.error.code}: ${start.error.message}\n`);
      return EXIT.error;
    }
    return threshold !== null && (report.summary.score ?? -1) < threshold ? EXIT.belowThreshold : EXIT.ok;
  } finally {
    process.removeListener('SIGINT', interrupt);
  }
}

function rules([action, id, ...extra]: string[], values: Values, language: Language, io: CliIo): number {
  const format = choice('format', values.format ?? 'text', ['text', 'json'] as const);
  if (action === 'show' && id && extra.length === 0) {
    const rule = getRule(id);
    if (!rule) throw new UsageError(`Unknown rule "${id}"`);
    io.stdout.write(
      format === 'json'
        ? `${JSON.stringify(rule, null, 2)}\n`
        : `${[`${rule.id}  ${rule.title[language]}`, '', rule.description[language], '', rule.logic[language], '', rule.recommendation[language]].join('\n')}\n`,
    );
    return EXIT.ok;
  }
  if (action !== 'list' || id) throw new UsageError('Use "rules list" or "rules show <id>"');
  if (format === 'json') {
    io.stdout.write(`${JSON.stringify(listRules(), null, 2)}\n`);
    return EXIT.ok;
  }
  for (const category of CATEGORIES) {
    io.stdout.write(`${category.title[language]} (${category.maxPoints})\n`);
    for (const rule of listRules().filter((candidate) => candidate.category === category.id)) {
      io.stdout.write(`  ${rule.id}  ${String(rule.weight).padStart(2)}  ${rule.title[language]}\n`);
    }
  }
  return EXIT.ok;
}

async function serve(rest: string[], values: Values, language: Language, io: CliIo): Promise<number> {
  expectCount(rest, 0);
  const host = values.host ?? '127.0.0.1';
  const server = await startWebServer({
    host,
    port: integer('port', values.port ?? '4310', 0, 65_535),
    allowedHosts: values['allowed-host'] ?? [],
    network: { allowPrivateNetwork: values['allow-private-network'] ?? false },
  });
  if (!['127.0.0.1', '::1', 'localhost'].includes(host)) {
    io.stderr.write('Warning: the web interface is reachable from your network and has no login.\n');
  }
  io.stdout.write(`ceoka GEO Scanner: ${server.url}${values.lang ? `/?lang=${language}` : ''}\n`);
  await new Promise<void>((resolve) => {
    process.once('SIGINT', resolve);
    process.once('SIGTERM', resolve);
    io.signal?.addEventListener('abort', () => resolve(), { once: true });
  });
  await server.close();
  return EXIT.ok;
}

function parseUsage(args: string[]): ReturnType<typeof parse> {
  try {
    return parse(args);
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }
}

function choice<T extends string>(name: string, value: string, choices: readonly T[]): T {
  const found = choices.find((candidate) => candidate === value);
  if (!found) throw new UsageError(`--${name} must be one of: ${choices.join(', ')}`);
  return found;
}

function number(name: string, value: string, min: number, max: number): number {
  const parsed = value.trim() === '' ? Number.NaN : Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) throw new UsageError(`--${name} must be between ${min} and ${max}`);
  return parsed;
}

function integer(name: string, value: string, min: number, max: number): number {
  const parsed = number(name, value, min, max);
  if (!Number.isInteger(parsed)) throw new UsageError(`--${name} must be a whole number`);
  return parsed;
}

function expectCount(positionals: string[], count: number): void {
  if (positionals.length < count) throw new UsageError('Missing website address');
  if (positionals.length > count) throw new UsageError(`Unexpected argument "${positionals[count]}"`);
}
