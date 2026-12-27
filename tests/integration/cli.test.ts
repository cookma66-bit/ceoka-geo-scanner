import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { goodSite, serveFixture, type FixtureServer } from '../helpers/server.js';

const bin = fileURLToPath(new URL('../../packages/cli/dist/bin.js', import.meta.url));
const run = (...args: string[]): Promise<{ code: number; stdout: string; stderr: string }> =>
  new Promise((resolve) => {
    execFile(process.execPath, [bin, ...args], (error, stdout, stderr) => resolve({ code: typeof error?.code === 'number' ? error.code : 0, stdout, stderr }));
  });

let site: FixtureServer;
let directory: string;
beforeAll(async () => {
  site = await serveFixture(goodSite());
  directory = await mkdtemp(join(tmpdir(), 'ceoka-geo-'));
});
afterAll(async () => {
  await site.close();
  await rm(directory, { recursive: true });
});
const LOCAL = '--allow-private-network';

describe('ceoka-geo', () => {
  it('scans with every format and language', async () => {
    const text = await run('scan', site.origin, LOCAL, '--lang', 'de');
    expect(text.code).toBe(0);
    expect(text.stdout).toContain('Messabdeckung: 100 %');
    expect(text.stdout).toContain(`${site.origin}/about`);
    const json = await run('scan', site.origin, LOCAL, '--format', 'json', '--max-pages', '2');
    expect((JSON.parse(json.stdout) as { pages: unknown[] }).pages).toHaveLength(2);
    expect((await run('scan', site.origin, LOCAL, '--format', 'html')).stdout).toMatch(/^<!DOCTYPE html>/);
  });

  it('writes files and checks thresholds', async () => {
    const file = join(directory, 'report.md');
    expect((await run('scan', site.origin, LOCAL, '--format', 'markdown', '--output', file, '--fail-under', '50')).code).toBe(0);
    expect(await readFile(file, 'utf8')).toMatch(/^# GEO report/);
    expect((await run('scan', site.origin, LOCAL, '--fail-under', '100')).code).toBe(3);
  });

  it('protects private networks by default', async () => {
    const { code, stderr } = await run('scan', 'http://127.0.0.1/');
    expect(code).toBe(1);
    expect(stderr).toContain('BLOCKED_ADDRESS');
  });

  it('lists and explains rules', async () => {
    expect((await run('rules', 'list')).stdout).toContain('GEO-ACC-001');
    expect((await run('rules', 'show', 'geo-tec-006', '--lang', 'de')).stdout).toContain('Beeinflusst den Score nie');
    expect(JSON.parse((await run('rules', 'list', '--format', 'json')).stdout)).toHaveLength(42);
  });

  it('explains wrong usage', async () => {
    expect((await run('--version')).stdout.trim()).toBe('0.1.1');
    expect((await run('--help')).code).toBe(0);
    for (const args of [[], ['scan'], ['nope'], ['scan', 'x', '--format', 'pdf'], ['scan', 'https://example.com', '--max-pages', '0'], ['scan', 'x', '--unknown'], ['rules', 'list', '--port', '1'], ['scan', 'ftp://example.com']]) {
      expect((await run(...args)).code, args.join(' ')).toBe(2);
    }
  });
});
