import { cp, mkdir, chmod } from 'node:fs/promises';

const target = new URL('../packages/web/dist/public/', import.meta.url);
await mkdir(target, { recursive: true });
await cp(new URL('../packages/web/static/', import.meta.url), target, { recursive: true });
await chmod(new URL('../packages/cli/dist/bin.js', import.meta.url), 0o755);
