import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  base: './',
  plugins: [preact()],
  resolve: {
    alias: { '@core': resolve(here, '../01-melody-paint/src'), '@song': resolve(here, '../04-music-collage/src') },
    dedupe: ['preact', 'ajv'],
  },
  server: { fs: { allow: [resolve(here, '..'), resolve(here, '../../docs')] } },
  build: { target: 'es2022', rollupOptions: { input: { main: resolve(here, 'index.html'), lab: resolve(here, 'lab.html') } } },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
