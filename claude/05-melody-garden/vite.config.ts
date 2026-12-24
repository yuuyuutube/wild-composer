import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const core = resolve(__dirname, '../01-melody-paint/src');
const rhythm = resolve(__dirname, '../03-rhythm-stamp/src');

export default defineConfig({
  base: './',
  plugins: [preact()],
  resolve: {
    alias: { '@core': core, '@rhythm': rhythm },
    // the core lives outside this folder: make sure it uses this project's single copy
    dedupe: ['preact', 'ajv'],
  },
  server: { fs: { allow: [resolve(__dirname, '..'), resolve(__dirname, '../../docs')] } },
  build: {
    target: 'es2022',
    rollupOptions: { input: { main: resolve(__dirname, 'index.html') } },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
