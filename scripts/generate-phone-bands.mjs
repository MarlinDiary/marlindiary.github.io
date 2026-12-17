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
import { cover, field, frontMatter, position } from './object-position.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const papers = join(root, 'src/content/publications');
const out = join(root, 'src/generated/phone-bands');
const live = JSON.parse(await readFile(join(root, 'src/live-paintings.json'), 'utf8'));

// The phone thumbnail's shape, as in the styles.
const ASPECT = 16 / 9;

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

let written = 0;
for (const file of (await readdir(papers)).filter((name) => name.endsWith('.md')).sort()) {
  const id = file.replace(/\.md$/, '');
  // A paper with a live painting has covers drawn from it (render-covers.mjs).
  if (Object.hasOwn(live, id)) continue;
  const front = frontMatter(await readFile(join(papers, file), 'utf8'));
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
  const band = cover(width, height, ASPECT, focus);

  await sharp(src)
    .extract(band)
    .png({ compressionLevel: 3 })
    .toFile(join(out, `${id}.png`));
  written++;
}
console.log(`[phone bands] ${written} written to src/generated/phone-bands/`);
