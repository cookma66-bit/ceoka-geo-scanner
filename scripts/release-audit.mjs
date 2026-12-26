// Checks the publishable source for secrets, personal data, brand spelling and license conflicts.
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const problems = [];
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' })
  .split('\n')
  .filter(Boolean);

const SECRETS = [
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['GitHub token', /\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{30,}/],
  ['API key', /\bsk-[A-Za-z0-9_-]{20,}|\bAKIA[0-9A-Z]{16}\b|\bAIza[0-9A-Za-z_-]{35}\b|\bxox[abprs]-[A-Za-z0-9-]{10,}|\bnpm_[A-Za-z0-9]{36}\b/],
  ['assigned credential', /\b(?:password|passwd|secret|api[_-]?key|access[_-]?token)\b["']?\s*[:=]\s*["'][^"'\s]{8,}["']/i],
  ['JSON web token', /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
];
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}/gi;
const HOME_PATH = /(?:\/home\/|\/Users\/|[A-Z]:\\Users\\)[\w.-]+/;
const BINARY = /\.(?:png|jpe?g|ico|woff2?)$/i;
const SELF = 'scripts/release-audit.mjs';

for (const file of files) {
  if (/(?:^|\/)(?:\.env(?:\..*)?|.*\.(?:pem|p12|pfx|key)|id_[rd]sa|\.npmrc)$/i.test(file)) problems.push(`${file}: sensitive file type`);
  if (BINARY.test(file) || file === SELF) continue;
  const text = await readFile(new URL(file, root), 'utf8');
  for (const [name, pattern] of SECRETS) if (pattern.test(text)) problems.push(`${file}: possible ${name}`);
  if (HOME_PATH.test(text)) problems.push(`${file}: local user path`);
  // Registry checksums and scoped package names in the lockfile are not addresses.
  if (file !== 'package-lock.json') {
    for (const address of text.match(EMAIL) ?? []) {
      if (!/@(?:[\w-]+\.)*example(?:\.\w+)?$/i.test(address)) problems.push(`${file}: e-mail address ${address}`);
    }
    if (/\b(?:Ceoka|CEOKA)\b/.test(text)) problems.push(`${file}: the brand is written "ceoka"`);
  }
}

// Independence: no other ceoka product may be a dependency.
const lock = JSON.parse(await readFile(new URL('package-lock.json', root), 'utf8'));
const ALLOWED = new Set(['MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'Apache-2.0', 'BlueOak-1.0.0', 'Python-2.0', 'CC0-1.0', 'Unlicense', '(MIT OR CC0-1.0)']);
// Weak copyleft is acceptable for tools that are used for development and never shipped.
const ALLOWED_DEV = new Set([...ALLOWED, 'MPL-2.0', 'CC-BY-4.0']);
const licenses = {};
for (const [path, entry] of Object.entries(lock.packages)) {
  if (!path.startsWith('node_modules/') || entry.link) continue;
  const name = path.slice(path.lastIndexOf('node_modules/') + 13);
  const license = entry.license ?? 'unknown';
  const shipped = !entry.dev && !entry.devOptional;
  const key = `${license}${shipped ? '' : ' (development)'}`;
  licenses[key] = (licenses[key] ?? 0) + 1;
  if (!(shipped ? ALLOWED : ALLOWED_DEV).has(license)) problems.push(`${name}: license ${license} is not on the allow list`);
  if (entry.resolved && !entry.resolved.startsWith('https://registry.npmjs.org/')) problems.push(`${name}: unexpected source ${entry.resolved}`);
}

console.log(`${files.length} files checked`);
for (const [license, count] of Object.entries(licenses).sort()) console.log(`  ${license}: ${count}`);
if (problems.length > 0) {
  console.error(`\n${problems.length} problem(s):\n${problems.map((problem) => `  ${problem}`).join('\n')}`);
  process.exitCode = 1;
} else {
  console.log('No problems found');
}
