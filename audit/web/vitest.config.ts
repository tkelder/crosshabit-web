// Aparte config: de audit-tests heten *.audit.ts en vallen daardoor buiten de gewone testsuite (`npx vitest run`).
// Draaien: npx vitest run --config audit/web/vitest.config.ts
import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'
export default defineConfig({ root: fileURLToPath(new URL('../..', import.meta.url)), test: { environment: 'node', include: ['audit/web/**/*.audit.ts'] } })
