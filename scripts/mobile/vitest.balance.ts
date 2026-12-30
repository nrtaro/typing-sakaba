import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['scripts/mobile/*.test.ts'], testTimeout: 120000 } });
