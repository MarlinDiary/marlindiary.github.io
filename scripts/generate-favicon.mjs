import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Packs public/favicon.ico from the PNG icons. Browsers take the PNGs through
// the <link rel="icon"> tags; the .ico is for clients that ask for
// /favicon.ico by name instead, such as feed readers and crawlers, which got a
// 404 without it. Rerun after replacing favicon-32.png or favicon-192.png.
//
// Three sizes: 16 for tabs and bookmarks, 32 for the same on high-density
// screens, 48 for Windows shortcuts. The 32 is favicon-32.png itself, so the
// .ico and the tab icon match pixel for pixel; the others are scaled from the
// 192. Each is stored as a PNG inside the .ico, which keeps the transparency
// and which every reader that still asks for an .ico understands.
const asset = (relative) => fileURLToPath(new URL(`../${relative}`, import.meta.url));
const rgba = (image) => image.ensureAlpha().png({ palette: false }).toBuffer();

const images = await Promise.all([
  rgba(sharp(asset('public/favicon-192.png')).resize(16, 16)),
  rgba(sharp(asset('public/favicon-32.png'))),
  rgba(sharp(asset('public/favicon-192.png')).resize(48, 48)),
]);

// The format: a 6-byte header, a 16-byte entry per image, then the images.
const header = Buffer.alloc(6);
header.writeUInt16LE(1, 2); // 1 = icon (2 would be a cursor)
header.writeUInt16LE(images.length, 4);

const entries = [];
let offset = header.length + 16 * images.length;
for (const png of images) {
  const { width, height } = await sharp(png).metadata();
  const entry = Buffer.alloc(16);
  entry.writeUInt8(width % 256, 0); // 0 stands for 256
  entry.writeUInt8(height % 256, 1);
  entry.writeUInt16LE(1, 4); // colour planes
  entry.writeUInt16LE(32, 6); // bits per pixel
  entry.writeUInt32LE(png.length, 8);
  entry.writeUInt32LE(offset, 12);
  entries.push(entry);
  offset += png.length;
}

writeFileSync(asset('public/favicon.ico'), Buffer.concat([header, ...entries, ...images]));
console.log(`public/favicon.ico: ${images.length} sizes, ${offset} bytes`);

// public/icon-512.png, for the web app manifest (src/pages/manifest.webmanifest.ts):
// Chrome on Android installs a site to the home screen only when its manifest
// lists a 512px icon as well as a 192. The 192 is the largest drawing there
// is, so this is it scaled up, a little soft at the edges where Android shows
// it whole, on the splash screen. A larger original belongs here if one turns
// up. Transparent like the 192: Android sets such an icon on a white shape of
// its own choosing.
await sharp(asset('public/favicon-192.png'))
  .resize(512, 512, { kernel: 'lanczos3' })
  .png()
  .toFile(asset('public/icon-512.png'));
console.log('public/icon-512.png: 512×512');
