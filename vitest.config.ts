import { defineConfig } from 'vitest/config';

// Tests run against the built packages, so they check exactly what is released.
export default defineConfig({ test: { include: ['tests/**/*.test.ts'], testTimeout: 20_000 } });
