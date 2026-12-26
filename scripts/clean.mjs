import { glob, rm } from 'node:fs/promises';

for await (const path of glob(['packages/*/dist', 'packages/*/*.tsbuildinfo', 'release'])) {
  await rm(path, { recursive: true, force: true });
}
