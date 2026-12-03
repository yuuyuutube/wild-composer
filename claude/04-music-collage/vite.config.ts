import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const core = resolve(__dirname, '../01-melody-paint/src');
/** 02's pure chord helpers (naming), read-only reuse. */
const palette = resolve(__dirname, '../02-chord-palette/src');

/** Dev-only: lets eval.html write listening files into ../evaluation/04-music-collage. Never in the build. */
function evaluationWriter(): Plugin {
  const root = resolve(__dirname, '../evaluation/04-music-collage');
  return {
    name: 'evaluation-writer',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__eval/write', (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        const url = new URL(req.url ?? '', 'http://x');
        const rel = url.searchParams.get('path') ?? '';
        const target = normalize(resolve(root, rel));
        if (!target.startsWith(root + '/') || rel.includes('..')) { res.statusCode = 400; res.end('bad path'); return; }
        const chunks: Buffer[] = [];
        req.on('data', (c: Buffer) => chunks.push(c));
        req.on('end', () => {
          mkdirSync(dirname(target), { recursive: true });
          writeFileSync(target, Buffer.concat(chunks));
          res.end('ok');
        });
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [preact(), evaluationWriter()],
  resolve: {
    alias: { '@core': core, '@palette': palette },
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
