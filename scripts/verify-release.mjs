// Installs the packed release the way users do, globally and in a project, and starts it.
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const { version } = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));
const archive = fileURLToPath(new URL(`release/ceoka-geo-scanner-${version}.tgz`, root));
const folder = await mkdtemp(join(tmpdir(), 'ceoka-geo-release-'));
const windows = process.platform === 'win32';
const npm = (...args) => execFileSync('npm', args, { cwd: folder, stdio: 'inherit', shell: windows });
const node = (...args) => execFileSync(process.execPath, args, { cwd: folder, encoding: 'utf8' }).trim();

try {
  const prefix = join(folder, 'global');
  npm('install', '--global', '--prefix', prefix, '--no-audit', '--no-fund', archive);
  const installed = join(prefix, ...(windows ? [] : ['lib']), 'node_modules', 'ceoka-geo-scanner', 'cli.js');
  if (node(installed, '--version') !== version) throw new Error('The global installation reports a wrong version');
  if (!node(installed, 'rules', 'list').includes('GEO-ACC-004')) throw new Error('The rules are missing');

  await writeFile(join(folder, 'package.json'), '{ "private": true, "type": "module" }\n');
  npm('install', '--no-audit', '--no-fund', archive);
  await writeFile(join(folder, 'use.js'), "import { scanUrl, toHtml } from 'ceoka-geo-scanner';\nconsole.log(typeof scanUrl, typeof toHtml);\n");
  if (node('use.js') !== 'function function') throw new Error('The programming interface is incomplete');
  console.log(`ceoka-geo-scanner ${version} works after a global and a local installation`);
} finally {
  await rm(folder, { recursive: true, force: true });
}
