import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
export const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const R = createRequire(`${root}/06-sound-sculpture/package.json`);
export const esbuild = createRequire(R.resolve('vite'))('esbuild'), { chromium } = R('playwright');
const at = (p) => `${root}/${p}/src`;
export const alias = { '@core': at('01-melody-paint'), '@lite': at('lite'), '@kit': at('kit'), '@sound': at('06-sound-sculpture'), '@bass': at('07-bass-weaver'), '@dialogue': at('08-melodic-dialogue') };
export const bundle = (entry, o) => esbuild.build({ ...(typeof entry === 'string' ? { entryPoints: [entry] } : { stdin: { loader: 'ts', resolveDir: root, ...entry } }), bundle: true, alias, nodePaths: [`${root}/06-sound-sculpture/node_modules`], define: { 'import.meta.env.DEV': 'false', 'import.meta.env': '{}' }, jsx: 'automatic', jsxImportSource: 'preact', logLevel: 'error', ...o });
