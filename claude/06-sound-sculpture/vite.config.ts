import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), at = (p: string) => resolve(here, p);
export default defineConfig({
  base: './',
  plugins: [preact()],
  // shared code lives outside this folder and must use this project's single copy of preact and ajv
  resolve: { alias: { '@core': at('../01-melody-paint/src'), '@lite': at('../lite/src'), '@kit': at('../kit/src'), '@sound': at('../06-sound-sculpture/src'), '@bass': at('../07-bass-weaver/src') }, dedupe: ['preact', 'ajv'] },
  server: { fs: { allow: [at('..'), at('../../docs')] } },
  build: { target: 'es2022' },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
