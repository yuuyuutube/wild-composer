import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Dev-only endpoint used by the evaluation page (eval.html) to write rendered
 * files into ./evaluation. It is never part of the production build.
 */
function evaluationWriter(): Plugin {
  const root = resolve(__dirname, 'evaluation');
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
  // dev only: the Phase 1.2 evaluation reads files 02 actually exported (../evaluation/02-chord-palette)
  server: { fs: { allow: [resolve(__dirname, '..')] } },
  build: {
    target: 'es2022',
    rollupOptions: {
      input: { main: resolve(__dirname, 'index.html') },
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
