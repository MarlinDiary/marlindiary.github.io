// Cuts, from each paper picture, the band a phone shows of it, so that a phone
// downloads only that band.
//
// Below 768px a publication's thumbnail is full width and cropped to 16:9
// (src/components/Publication.astro). The pictures are square, so the crop
// hides the top and bottom, about 42% of what a phone was downloading. Each
// band is cut here where the CSS crop falls, from the paper's `imageFocus`
// (an object-position, centred without one), and Publication.astro offers it
// to phones ahead of the square. A phone shows the same pixels as before.
//
// The bands are derived files, written to src/generated/phone-bands/ (not kept
// in git) before every build and dev server (prebuild and predev in
// package.json). A paper without a band, or a build run without this script,
// simply gives phones the square, as before.
//
// Usage: node scripts/generate-phone-bands.mjs

import { mkdir, readdir, readFile, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const papers = join(root, 'src/content/publications');
const out = join(root, 'src/generated/phone-bands');

// The phone thumbnail's shape, as in the styles.
const ASPECT = 16 / 9;

// One axis of a CSS object-position, as a fraction: '50% 70%' gives 0.5 and
// 0.7. A single value is the horizontal one with the vertical centred, and
// keywords count, in either order. Anything else (lengths, three or four
// values) is not worked out here: null, and that paper keeps the square.
function position(value) {
  if (!value) return { x: 0.5, y: 0.5 };
  const KEY = { left: 0, top: 0, center: 0.5, right: 1, bottom: 1 };
  const frac = (w) => (w in KEY ? KEY[w] : /^-?\d+(\.\d+)?%$/.test(w) ? parseFloat(w) / 100 : null);
  const words = value.trim().split(/\s+/);
  if (words.length === 1) {
    const v = frac(words[0]);
    if (v === null) return null;
    return ['top', 'bottom'].includes(words[0]) ? { x: 0.5, y: v } : { x: v, y: 0.5 };
  }
  if (words.length === 2) {
    const [a, b] = words.map(frac);
    if (a === null || b === null) return null;
    const swapped = ['top', 'bottom'].includes(words[0]) || ['left', 'right'].includes(words[1]);
    return swapped ? { x: b, y: a } : { x: a, y: b };
  }
  return null;
}

// A front-matter field's value, without quotes.
const field = (front, name) =>
  front.match(new RegExp(`^${name}:\\s*(.+)$`, 'm'))?.[1].trim().replace(/^(['"])(.*)\1$/, '$2');

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

let written = 0;
for (const file of (await readdir(papers)).filter((name) => name.endsWith('.md')).sort()) {
  const id = file.replace(/\.md$/, '');
  const front = (await readFile(join(papers, file), 'utf8')).match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
  const image = field(front, 'image');
  if (!image) continue;
  const focus = position(field(front, 'imageFocus'));
  if (!focus) {
    console.warn(`[phone bands] ${id}: imageFocus "${field(front, 'imageFocus')}" is not one this script reads, so phones keep the square picture.`);
    continue;
  }

  // The part of the picture that object-fit: cover shows in a 16:9 box.
  const src = join(papers, image);
  const { width, height } = await sharp(src).metadata();
  let w = width, h = height;
  if (width / height < ASPECT) h = Math.round(width / ASPECT);
  else w = Math.round(height * ASPECT);
  const left = Math.round((width - w) * focus.x);
  const top = Math.round((height - h) * focus.y);

  await sharp(src)
    .extract({ left, top, width: w, height: h })
    .png({ compressionLevel: 3 })
    .toFile(join(out, `${id}.png`));
  written++;
}
console.log(`[phone bands] ${written} written to src/generated/phone-bands/`);
