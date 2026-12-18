// Copies KaTeX's stylesheet and fonts from the installed package into
// public/katex, so the stylesheet a post links always comes from the KaTeX
// version that rendered its math (astro.config.mjs). An update to `katex`,
// Dependabot's included, needs nothing else done by hand.
//
// The files are derived, so they are not kept in git: this runs before every
// build and dev server (prebuild and predev in package.json).
//
// Only the woff2 fonts are copied. The stylesheet lists woff2 first, and every
// browser the site supports reads it, so the woff and ttf files are never
// asked for.
//
// Usage: node scripts/sync-katex.mjs

import { copyFile, mkdir, readdir, readFile, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const katex = join(root, 'node_modules/katex');
const from = join(katex, 'dist');
const to = join(root, 'public/katex');

const { version } = JSON.parse(await readFile(join(katex, 'package.json'), 'utf8'));
const fonts = (await readdir(join(from, 'fonts'))).filter((file) => file.endsWith('.woff2'));

await rm(to, { recursive: true, force: true });
await mkdir(join(to, 'fonts'), { recursive: true });
await copyFile(join(from, 'katex.min.css'), join(to, 'katex.min.css'));
for (const file of fonts) await copyFile(join(from, 'fonts', file), join(to, 'fonts', file));

console.log(`public/katex: KaTeX ${version}, its stylesheet and ${fonts.length} fonts`);
