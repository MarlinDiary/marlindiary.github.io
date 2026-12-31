// Renders the covers of the papers with a live painting from the painting
// itself: each cover is the first frame its canvas shows, drawn by the engine
// in public/live at the size the canvas will be drawn at. The picture on the
// page and the canvas that fades in over it are then the same image.
//
// Why: the covers used to be an older renderer's first frames, shrunk from one
// 1254px picture and encoded at AVIF quality 60. Against the canvas they were
// 29–38 dB apart (PSNR), for three reasons, each fixed here:
//   - the older renderer drew some details differently: the frames now come
//     from the engine itself;
//   - a shrunk picture is softer than the canvas drawing at that size: each
//     size is drawn by the engine at that size, and hover.js draws the canvas
//     at the size of the cover the browser picked;
//   - quality 60 smoothed fine texture (the doll's face and carpet) that the
//     canvas brought back as it faded in: each cover is encoded at the lowest
//     AVIF quality that keeps it within 40 dB of its frame, found picture by
//     picture. At 40 dB a cover cannot be told from its frame even enlarged.
//
// Phones are offered the 16:9 band their layout shows, at the paper's
// imageFocus, drawn by the engine as that band; laptops and tablets the
// square. A band starts on a whole row of the frame, where the CSS crop of the
// square canvas would start between two (96.6 for the doll at 1104px), and a
// square cropped by CSS lands on the screen's pixels differently from a band:
// on fine texture the two were 28 dB apart. So covers.json keeps each band's
// first row and height, and hover.js has the canvas draw just that band,
// shaped like the cover. Squares are also written as WebP (quality 90) for
// browsers without AVIF.
//
// Writes src/assets/covers/ (the pictures and covers.json, which
// Publication.astro reads) and replaces each paper's picture in
// src/content/publications/ with its 1254px frame, the copy search engines
// get. covers.json keeps a hash of the engine, scene and art each cover was
// drawn from: the build stops if those change without a fresh render.
//
// Run it again whenever public/live changes. It needs Google Chrome, which
// draws the frames on the GPU as a visitor's browser does; set CHROME to use
// another Chromium.
//
// Usage: node scripts/render-covers.mjs

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { cover, field, frontMatter, position } from './object-position.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const papers = join(root, 'src/content/publications');
const out = join(root, 'src/assets/covers');
const scenes = JSON.parse(readFileSync(join(root, 'src/live-paintings.json'), 'utf8'));

// The sizes a cover is offered at, which are also the sizes a canvas is drawn
// at (hover.js takes the size from the cover the browser picked). A browser
// shows a picture it has to shrink differently from a canvas it has to shrink,
// so where it can, a size is the thumbnail's own size in the screen's pixels
// and neither is shrunk at all.
//   Squares, for the thumbnail beside the text (768px and wider): 191px wide
//   on a laptop, 234px in a narrower window and 252px on an upright tablet; at
//   1x, 1.25x and 1.5x those exactly (191, 239, 287; 234, 293, 351; 252, 315,
//   378), and 384, 480, 504, 576 and 768 for 2x and 3x, where shrinking by a
//   percent or two is not seen.
//   Bands, for a phone's full-width 16:9 thumbnail: 320–727px wide at 2x to
//   3x. 1104 suits the commonest iPhones (350–362px at 3x) and 1200 the
//   largest; 1200 is also the most a canvas is drawn at.
const SQUARES = [191, 234, 239, 252, 287, 293, 315, 351, 378, 384, 480, 504, 576, 768];
const BANDS = [576, 768, 960, 1104, 1200];
const FULL = 1254;
const TARGET = 40; // dB, the least a cover may differ from its frame by.
const WEBP_QUALITY = 90;

const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const raw = async (input) => (await sharp(input).removeAlpha().raw().toBuffer({ resolveWithObject: true })).data;
function psnr(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) ** 2;
  return sum === 0 ? 99 : 10 * Math.log10((255 * 255 * a.length) / sum);
}

// The lowest AVIF quality within TARGET of the frame.
async function avif(png) {
  const exact = await raw(png);
  let lo = 30, hi = 100, best = null;
  while (lo <= hi) {
    const q = (lo + hi) >> 1;
    const data = await sharp(png).avif({ quality: q }).toBuffer();
    const p = psnr(exact, await raw(data));
    if (p >= TARGET) { best = { q, p, data }; hi = q - 1; } else lo = q + 1;
  }
  if (!best) {
    const data = await sharp(png).avif({ lossless: true }).toBuffer();
    best = { q: 'lossless', p: psnr(exact, await raw(data)), data };
  }
  return best;
}

// A static server for public/, so the engine loads its scenes and art as on
// the site, and a blank page that loads the engine.
const MIME = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json' };
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/') {
    res.writeHead(200, { 'content-type': 'text/html' });
    return res.end('<!doctype html><meta charset="utf-8"><script src="/live/engine.js"></script>');
  }
  const file = join(pub, path);
  if (!file.startsWith(pub + '/') || !existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const site = `http://127.0.0.1:${server.address().port}/`;

// Chrome, headless, with the DevTools protocol on a port of its choosing.
const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const profile = await mkdtemp(join(tmpdir(), 'render-covers-'));
const browser = spawn(chrome, [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--no-proxy-server', 'about:blank',
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
let port;
for (let i = 0; i < 100 && !port; i++) {
  await sleep(100);
  try { port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch {}
}
if (!port) throw Error(`Chrome did not start (${chrome}); set CHROME to a Chromium.`);
const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
const ws = new WebSocket(webSocketDebuggerUrl);
await new Promise((ok) => (ws.onopen = ok));
let seq = 0;
const waiting = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { waiting.get(m.id)?.(m); waiting.delete(m.id); } };
const call = (method, params = {}, sessionId) => new Promise((ok, no) => {
  const id = ++seq;
  waiting.set(id, (m) => (m.error ? no(Error(`${method}: ${m.error.message}`)) : ok(m.result)));
  ws.send(JSON.stringify({ id, method, params, sessionId }));
});
const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
const send = (method, params) => call(method, params, sessionId);
const run = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};

try {
  // A page in the background never finishes decoding pictures.
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Page.setWebLifecycleState', { state: 'active' });
  await send('Page.navigate', { url: site });
  for (let i = 0; i < 100 && !(await run('typeof ChenyeLoops === "object"')); i++) await sleep(100);
  const renderer = await run(`(() => { const g = document.createElement('canvas').getContext('webgl2'); if (!g) return null;
    const d = g.getExtension('WEBGL_debug_renderer_info'); return d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER); })()`);
  if (!renderer) throw Error('This Chrome has no WebGL 2, so it would not draw the frames a visitor sees.');
  if (/swiftshader|llvmpipe/i.test(renderer)) console.warn(`[covers] Drawing in software (${renderer}): the frames may differ slightly from a GPU's.`);

  // The first frame at n×n, or a phone's band of it: what create() draws,
  // before anything plays. A band is drawn as one, not cut from the square: in
  // it the crabs take a course of their own, and the pool's shows in the water
  // behind it from the first frame.
  const frame = async (scene, n, band) => {
    const opts = { size: n, ...(band && { top: band.top, height: band.height }) };
    const url = await run(`(async () => { const c = document.createElement('canvas');
      const loop = await ChenyeLoops.create(c, ${JSON.stringify(scene)}, ${JSON.stringify(opts)});
      const u = c.toDataURL('image/png'); loop.destroy(); return u; })()`);
    return Buffer.from(url.split(',')[1], 'base64');
  };

  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  const manifest = { target: TARGET, renderer, papers: {} };

  for (const [paper, scene] of Object.entries(scenes)) {
    const front = frontMatter(await readFile(join(papers, `${paper}.md`), 'utf8'));
    const focus = position(field(front, 'imageFocus'));
    if (!focus) throw Error(`${paper}: imageFocus "${field(front, 'imageFocus')}" is not one these scripts read.`);
    const entry = {
      scene,
      sources: Object.fromEntries(['engine.js', `scenes/${scene}.js`, `art/${scene}.js`].map((f) => [f, sha(join(pub, 'live', f))])),
      square: [],
      band: [],
    };
    // Drawn smallest first: once Chrome has scaled a layer for a large frame it
    // draws the smaller ones from that, slightly otherwise than a visitor's
    // browser, which draws one size.
    const squares = new Map(), bands = new Map();
    for (const n of [...new Set([...SQUARES, ...BANDS])].sort((a, b) => a - b)) {
      if (SQUARES.includes(n)) squares.set(n, await frame(scene, n));
      if (BANDS.includes(n)) {
        const crop = cover(n, n, 16 / 9, focus);
        bands.set(n, { crop, png: await frame(scene, n, crop) });
      }
    }

    for (const [n, png] of squares) {
      const a = await avif(png);
      const webp = await sharp(png).webp({ quality: WEBP_QUALITY }).toBuffer();
      const name = `${paper}-${n}`;
      await writeFile(join(out, `${name}.avif`), a.data);
      await writeFile(join(out, `${name}.webp`), webp);
      entry.square.push({ w: n, avif: `${name}.avif`, webp: `${name}.webp`, quality: a.q, psnr: +a.p.toFixed(1) });
    }
    for (const [n, { crop, png }] of bands) {
      const a = await avif(png);
      const name = `${paper}-${n}-band`;
      await writeFile(join(out, `${name}.avif`), a.data);
      entry.band.push({ w: n, h: crop.height, top: crop.top, avif: `${name}.avif`, quality: a.q, psnr: +a.p.toFixed(1) });
    }

    // The paper's own picture becomes the full-size first frame.
    const image = field(front, 'image');
    await sharp(await frame(scene, FULL)).png({ compressionLevel: 9 }).toFile(join(papers, image));

    manifest.papers[paper] = entry;
    const kb = (list) => Math.round(list.reduce((s, x) => s + readFileSync(join(out, x.avif)).length, 0) / 1024);
    console.log(`[covers] ${paper} (${scene}): squares ${entry.square.map((s) => `${s.w} q${s.quality}`).join(', ')}; ` +
      `bands ${entry.band.map((b) => `${b.w} q${b.quality}`).join(', ')} (${kb(entry.square)} + ${kb(entry.band)} KB of AVIF)`);
  }
  await writeFile(join(out, 'covers.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`[covers] drawn on ${renderer}; written to src/assets/covers/`);
} finally {
  ws.close();
  browser.kill();
  server.close();
  await sleep(300);
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
