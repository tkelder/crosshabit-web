import { defineConfig } from 'vite'
import preact from '@preact/preset-vite'

// base './': de site werkt onder elk pad (tkelder.github.io/crosshabit-web/ en later techpainter.github.io/…)
export default defineConfig({
  base: './',
  plugins: [preact()],
  test: { environment: 'node' },
} as any)
