import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
/** The shared Claude-track core (01 MELODY PAINT src): bundled into the build, never fetched live. */
const core = resolve(__dirname, '../../01-melody-paint/src');
/** 04 MUSIC COLLAGE's pure model (song / io / validate): read-only reuse so the exported 04 project is exactly what 04 reads. */
const collage = resolve(__dirname, '../../04-music-collage/src');

/** Hash of every core / collage source file that can end up in the bundle (recorded in build-info.json). */
function treeHash(dir: string): string {
  const h = createHash('sha256');
  const walk = (d: string) => {
    for (const name of readdirSync(d).sort()) {
      const p = resolve(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx|json)$/.test(name)) { h.update(p.slice(dir.length)); h.update(readFileSync(p)); }
    }
  };
  walk(dir);
  return h.digest('hex').slice(0, 16);
}
function gitRev(): string {
  try { return execSync('git rev-parse --short HEAD', { cwd: __dirname }).toString().trim(); } catch { return 'unknown'; }
}

export default defineConfig(({ command }) => {
  const info = command === 'build'
    ? { rev: gitRev(), core: treeHash(core), collage: treeHash(collage), at: new Date().toISOString() }
    : { rev: 'dev', core: 'dev', collage: 'dev', at: '' };
  return {
  base: './',
  plugins: [preact(), {
    name: 'build-info',
    // build-info.json: which core / 04 sources went into this build (see README)
    generateBundle() {
      if (command === 'build') this.emitFile({ type: 'asset', fileName: 'build-info.json', source: JSON.stringify({ app: 'claude-lite', ...info, coreDir: '../../01-melody-paint/src', collageDir: '../../04-music-collage/src' }, null, 2) + '\n' });
    },
  }],
  define: {
    __BUILD__: JSON.stringify(info),
  },
  resolve: {
    alias: { '@core': core, '@collage': collage },
    dedupe: ['preact', 'ajv'],
  },
  server: { fs: { allow: [resolve(__dirname, '../..'), resolve(__dirname, '../../../docs')] } },
  build: {
    target: 'es2022',
    // hashed file names: a new deploy never mixes old and new modules
    rollupOptions: { input: { main: resolve(__dirname, 'index.html') } },
  },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
  };
});
