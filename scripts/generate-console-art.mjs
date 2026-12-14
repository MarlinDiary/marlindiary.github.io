import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Draws the site icon in ASCII for the greeting printed in the browser console
// (src/console-greeting.ts), and writes it to src/console-art.txt. Rerun after
// replacing public/favicon-192.png.
//
// Each character stands for a cell of the icon in the proportions it is
// printed at: src/console-greeting.ts sets it 11px on 15px lines, and a
// character in a monospace font is 0.6em wide, so a cell is 6.6 by 15. The
// icon is scaled to make that cell 8 pixels wide (and 18 tall), pixels enough
// to tell which way an edge runs through it. Most cells get a character by
// how much ink they hold, from ' ' through '@'. A cell on an outline gets a stroke instead —
// - \ | / by the direction the line runs — which is what keeps the drawing
// reading as a drawing rather than a smudge of shades at this size.
const asset = (relative) => fileURLToPath(new URL(`../${relative}`, import.meta.url));

const COLUMNS = 56;
// Keep these two in step with src/console-greeting.ts.
const FONT_SIZE = 11;
const LINE_HEIGHT = 15;
const CHAR_WIDTH = 0.6; // em
const CELL_W = 8;
const CELL_H = Math.round((CELL_W * LINE_HEIGHT) / (CHAR_WIDTH * FONT_SIZE));
// No '=': that is kept for the mouth. As a shade it landed on the lower edge
// of the nose, a band of about the same weight just above the lips, and the
// face read as having two mouths.
const RAMP = ' .:-+*#%@';
// Coverage is raised to this power before it picks a character, which keeps
// the white of the face clear of the specks that antialiasing leaves.
const GAMMA = 1.3;
// Below this, a cell is blank.
const FLOOR = 0.1;
// A cell becomes a stroke when it holds at most this much ink and its edges
// mostly run one way (coherence of the structure tensor, 0 to 1).
const STROKE_MAX = 0.45;
const COHERENCE = 0.6;

// The mouth is a pink shape with no outline, and in grey it is nearly as pale
// as the face around it, so by ink alone it disappears. Pixels as pink as the
// lips therefore count as ink too, and a cell that is mostly lip is drawn
// with '=', a closed mouth, whatever its edges would suggest. The blush on the
// cheek is a paler pink and stays out.
//
// Pinkness is how far red stands above the larger of green and blue: the
// lips measure 45, the cheek 22.
const LIP_FROM = 30; // where a pixel starts to count as lip
const LIP_FULL = 45; // and where it fully does
const LIP_INK = 0.7;
const LIP_SHARE = 0.25; // share of a cell's pixels that makes it mouth

const clamp = (v, max) => Math.min(max, Math.max(0, v));

const icon = await sharp(asset('public/favicon-192.png')).trim().png().toBuffer();
const { width, height } = await sharp(icon).metadata();
const rows = Math.round(COLUMNS * (height / width) * (CELL_W / CELL_H));
const W = COLUMNS * CELL_W;
const H = rows * CELL_H;
const { data, info } = await sharp(icon)
  .flatten({ background: '#ffffff' })
  .resize(W, H, { fit: 'fill', kernel: 'lanczos3' })
  .raw()
  .toBuffer({ resolveWithObject: true });

const inkMap = new Float32Array(W * H);
const lipMap = new Float32Array(W * H);
for (let i = 0; i < W * H; i++) {
  const [r, g, b] = [0, 1, 2].map((channel) => data[i * info.channels + channel]);
  const grey = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  lipMap[i] = clamp((r - Math.max(g, b) - LIP_FROM) / (LIP_FULL - LIP_FROM), 1);
  inkMap[i] = Math.max(1 - grey, lipMap[i] * LIP_INK);
}
const ink = (x, y) => inkMap[clamp(y, H - 1) * W + clamp(x, W - 1)];

function stroke(jxx, jyy, jxy) {
  // The gradient points across the line; the line runs at right angles to it.
  // Image y grows downward, so a line rising to the right is '/'.
  let angle = ((0.5 * Math.atan2(2 * jxy, jxx - jyy) + Math.PI / 2) * 180) / Math.PI;
  angle = ((angle % 180) + 180) % 180;
  if (angle < 22.5 || angle >= 157.5) return '-';
  if (angle < 67.5) return '\\';
  if (angle < 112.5) return '|';
  return '/';
}

const lines = [];
for (let cy = 0; cy < rows; cy++) {
  let line = '';
  for (let cx = 0; cx < COLUMNS; cx++) {
    let sum = 0;
    let lip = 0;
    let jxx = 0;
    let jyy = 0;
    let jxy = 0;
    for (let y = cy * CELL_H; y < (cy + 1) * CELL_H; y++) {
      for (let x = cx * CELL_W; x < (cx + 1) * CELL_W; x++) {
        sum += ink(x, y);
        lip += lipMap[y * W + x];
        // Sobel gradient, summed into the structure tensor.
        const gx = ink(x + 1, y - 1) + 2 * ink(x + 1, y) + ink(x + 1, y + 1)
          - ink(x - 1, y - 1) - 2 * ink(x - 1, y) - ink(x - 1, y + 1);
        const gy = ink(x - 1, y + 1) + 2 * ink(x, y + 1) + ink(x + 1, y + 1)
          - ink(x - 1, y - 1) - 2 * ink(x, y - 1) - ink(x + 1, y - 1);
        jxx += gx * gx;
        jyy += gy * gy;
        jxy += gx * gy;
      }
    }
    const coverage = Math.pow(sum / (CELL_W * CELL_H), GAMMA);
    const trace = jxx + jyy;
    const coherence = trace > 1e-6 ? Math.sqrt((jxx - jyy) ** 2 + 4 * jxy * jxy) / trace : 0;
    if (coverage < FLOOR) line += ' ';
    else if (lip / (CELL_W * CELL_H) >= LIP_SHARE) line += '=';
    else if (coverage <= STROKE_MAX && coherence >= COHERENCE) line += stroke(jxx, jyy, jxy);
    else line += RAMP[Math.max(1, Math.min(RAMP.length - 1, Math.floor(coverage * RAMP.length)))];
  }
  lines.push(line.trimEnd());
}

writeFileSync(asset('src/console-art.txt'), `${lines.join('\n')}\n`);
console.log(`src/console-art.txt: ${COLUMNS}×${rows}`);
