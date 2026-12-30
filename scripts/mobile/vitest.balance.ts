import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['scripts/mobile/*.sim.ts'], testTimeout: 120000 } });
