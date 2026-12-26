// Builds one installable package that contains all modules. Third-party packages stay regular
// dependencies, so users receive their updates and licenses from the registry.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const release = new URL('release/', root);
const staging = new URL('staging/', release);
await rm(release, { recursive: true, force: true });
await mkdir(staging, { recursive: true });

const readJson = async (url) => JSON.parse(await readFile(url, 'utf8'));
const main = await readJson(new URL('package.json', root));
const dependencies = {};
const bundled = [];

for (const name of (await readdir(new URL('packages/', root))).sort()) {
  const source = new URL(`packages/${name}/`, root);
  const manifest = await readJson(new URL('package.json', source));
  const target = new URL(`node_modules/${manifest.name}/`, staging);
  await mkdir(target, { recursive: true });
  await cp(new URL('dist/', source), new URL('dist/', target), { recursive: true });
  if (manifest.files.includes('schema')) {
    await cp(new URL('schema/', source), new URL('schema/', target), { recursive: true });
  }
  for (const [dependency, range] of Object.entries(manifest.dependencies ?? {})) {
    if (!dependency.startsWith('@ceoka/')) dependencies[dependency] = range;
  }
  await writeFile(new URL('package.json', target), `${JSON.stringify(manifest, null, 2)}\n`);
  await cp(new URL('LICENSE', root), new URL('LICENSE', target));
  bundled.push(manifest.name);
}

await writeFile(new URL('cli.js', staging), "#!/usr/bin/env node\nimport '@ceoka/geo-cli/bin';\n");
await writeFile(new URL('index.js', staging), "export * from '@ceoka/geo-scanner';\n");
await writeFile(new URL('index.d.ts', staging), "export * from '@ceoka/geo-scanner';\n");
await cp(new URL('packages/core/schema/report.schema.json', root), new URL('report.schema.json', staging));
for (const file of ['README.md', 'LICENSE', 'CHANGELOG.md', 'SECURITY.md']) {
  await cp(new URL(file, root), new URL(file, staging));
}
const manifest = {
  name: 'ceoka-geo-scanner',
  version: main.version,
  description: 'See your website through AI eyes. Local, deterministic GEO, SEO and machine readability scanner.',
  license: 'MIT',
  type: 'module',
  engines: main.engines,
  repository: { type: 'git', url: 'git+https://github.com/cookma66-bit/ceoka-geo-scanner.git' },
  homepage: 'https://github.com/cookma66-bit/ceoka-geo-scanner#readme',
  keywords: ['geo', 'generative engine optimization', 'seo', 'audit', 'crawler', 'schema.org', 'mcp'],
  bin: { 'ceoka-geo': 'cli.js' },
  main: 'index.js',
  types: 'index.d.ts',
  exports: { '.': { types: './index.d.ts', default: './index.js' }, './report.schema.json': './report.schema.json' },
  files: ['cli.js', 'index.js', 'index.d.ts', 'report.schema.json', 'CHANGELOG.md', 'SECURITY.md'],
  dependencies: { ...dependencies, ...Object.fromEntries(bundled.map((name) => [name, main.version])) },
  bundleDependencies: bundled,
};
await writeFile(new URL('package.json', staging), `${JSON.stringify(manifest, null, 2)}\n`);

// npm is a script on Windows, which needs a shell. No argument contains foreign input.
execFileSync('npm', ['pack', '--pack-destination', '..', '--silent'], {
  cwd: fileURLToPath(staging),
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
const archive = `ceoka-geo-scanner-${main.version}.tgz`;
const hash = createHash('sha256').update(await readFile(new URL(archive, release))).digest('hex');
await writeFile(new URL('SHA256SUMS', release), `${hash}  ${archive}\n`);
console.log(`release/${archive}\nsha256 ${hash}`);
