// Run a TypeScript file in Node with the project's aliases: node kit/scripts/node.mjs file.ts [args]
import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, resolve } from 'node:path'; import { pathToFileURL } from 'node:url';
import { bundle } from './_build.mjs';
const out = join(mkdtempSync(join(tmpdir(), 'kit-')), 'run.mjs'); await bundle(resolve(process.argv[2]), { format: 'esm', platform: 'node', outfile: out }); process.argv.splice(1, 1); await import(pathToFileURL(out).href);
