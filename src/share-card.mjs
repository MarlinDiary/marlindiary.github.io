/*
 * A page's share card: the picture a link to the page shows when it is pasted
 * into a chat or a feed. 1200x630, the size Open Graph and X's large card
 * expect.
 *
 * Most cards are the page's title alone, centred on white: a post's own title,
 * or what `shareCards` in src/site.ts gives the CV and the blog. The
 * homepage's is bolder: the drawn portrait (src/assets/drawn-portrait.png)
 * stands in the bottom-left corner, as tall as the card and whole, the edges
 * where the drawing cuts off the shirt laid on the card's own; to its right
 * the name, and under it a line in small grey, the two centred on each other.
 * The drawing's flat grey ground is taken out as the card is drawn, so the
 * figure stands on the same white as everything else.
 *
 * Drawn at build time with the site's fonts outlined into SVG paths, so nothing
 * depends on which fonts the machine building the site has installed. A title
 * too long for one line steps down a size and takes a second line, then more,
 * the lines made as even as they go. A post whose title the fonts cannot draw
 * (Chinese, say) gets no card, and its page falls back to the homepage's.
 *
 * Plain JavaScript rather than TypeScript: fontkit ships no type declarations.
 */
import { join } from 'node:path';
import { openSync } from 'fontkit';
import sharp from 'sharp';

const BG = '#fdfdfd';
const INK = '#171717';
const MUTED = '#666666';

// Title sizes, largest first, each with the most lines it may take.
const SIZES = [
  [120, 1],
  [104, 2],
  [88, 3],
  [76, 3],
  [64, 4],
];
const MEASURE = 1000;
const LEADING = 1.08;
// The middle of the card's height, on which the type is centred.
const MIDDLE = 315;

// The homepage's card: the drawing, the name's size and the line's under it,
// and the distance from the name's baseline to the line's.
const FIGURE = join(process.cwd(), 'src/assets/drawn-portrait.png');
const NAME_SIZE = 112;
const LINE_SIZE = 30;
const LINE_GAP = 62;

// Each family in the two subsets the site serves; a character is set in the
// first that has it, so a macron in a title still draws.
const FAMILIES = {
  display: ['cormorant-garamond-600-latin', 'cormorant-garamond-600-latin-ext'],
  serif: ['crimson-pro-latin', 'crimson-pro-latin-ext'],
};

const opened = new Map();
function open(face) {
  if (!opened.has(face)) opened.set(face, openSync(join(process.cwd(), 'src/assets/fonts', `${face}.woff2`)));
  return opened.get(face);
}

const capHeight = (size) => (open(FAMILIES.display[0]).capHeight / open(FAMILIES.display[0]).unitsPerEm) * size;

/** Outlines one line of text: its width and its paths. Null if a character is in neither subset. */
function shape(text, family, size) {
  const runs = [];
  for (const char of text) {
    const font = FAMILIES[family].map(open).find((f) => f.hasGlyphForCodePoint(char.codePointAt(0)));
    if (!font) return null;
    const last = runs.at(-1);
    if (last?.font === font) last.text += char;
    else runs.push({ font, text: char });
  }
  let x = 0;
  const paths = [];
  for (const { font, text: part } of runs) {
    const run = font.layout(part);
    const scale = size / font.unitsPerEm;
    run.glyphs.forEach((glyph, index) => {
      const at = run.positions[index];
      paths.push(`<path transform="translate(${x + at.xOffset * scale} ${-at.yOffset * scale}) scale(${scale} ${-scale})" d="${glyph.path.toSVG()}"/>`);
      x += at.xAdvance * scale;
    });
  }
  return { width: x, paths: paths.join('') };
}

/** Breaks text into lines no wider than `max`; null if it cannot be drawn. */
function wrap(text, size, max) {
  const lines = [];
  let line = '';
  for (const word of text.trim().split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    const shaped = shape(next, 'display', size);
    if (!shaped) return null;
    if (line && shaped.width > max) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  return [...lines, line];
}

/**
 * The same text in the same number of lines, made as even as they go: the
 * narrowest measure that still needs no more lines, found by halving. Without
 * it a title that just spills over leaves one word alone on its last line.
 */
function balance(text, size, lines) {
  let low = 0;
  let high = MEASURE;
  while (high - low > 1) {
    const middle = (low + high) / 2;
    if (wrap(text, size, middle).length > lines) low = middle;
    else high = middle;
  }
  return wrap(text, size, high);
}

/** How the card sets a title, or null when it cannot. */
function layout(title) {
  for (const [size, most] of SIZES) {
    const lines = wrap(title, size, MEASURE);
    if (!lines) return null;
    if (lines.length <= most) return { size, lines: balance(title, size, lines.length) };
  }
  return null;
}

/** Whether a post gets a card of its own. */
export function hasShareCard(data) {
  return layout(data.title) !== null;
}

/**
 * The drawing with its flat ground taken out, as a PNG, and how far across its
 * square the drawing reaches. The ground, the colour of the drawing's corner,
 * is flood-filled in from the edges; along the black outline that meets it,
 * the anti-aliased rim becomes black at the opacity it covered the ground
 * with, so the figure sits cleanly on the card's white.
 */
let cutOut;
async function figure() {
  if (cutOut) return cutOut;
  const { data, info } = await sharp(FIGURE).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const ground = [data[0], data[1], data[2]];
  const isGround = (i) => ground.every((value, channel) => Math.abs(data[i * 3 + channel] - value) <= 3);

  const outside = new Uint8Array(width * height);
  const stack = [];
  for (let x = 0; x < width; x++) stack.push(x, (height - 1) * width + x);
  for (let y = 0; y < height; y++) stack.push(y * width, y * width + width - 1);
  while (stack.length) {
    const i = stack.pop();
    if (outside[i] || !isGround(i)) continue;
    outside[i] = 1;
    const x = i % width;
    if (x > 0) stack.push(i - 1);
    if (x < width - 1) stack.push(i + 1);
    if (i >= width) stack.push(i - width);
    if (i < width * (height - 1)) stack.push(i + width);
  }

  const touchesGround = (x, y) => [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]].some(([dx, dy]) => {
    const nx = x + dx;
    const ny = y + dy;
    return nx >= 0 && ny >= 0 && nx < width && ny < height && outside[ny * width + nx];
  });
  const rgba = Buffer.alloc(width * height * 4);
  let reach = 0;
  for (let i = 0; i < width * height; i++) {
    if (outside[i]) continue;
    const x = i % width;
    reach = Math.max(reach, x);
    if (data[i * 3] > 0 && touchesGround(x, (i / width) | 0)) {
      rgba[i * 4 + 3] = Math.round(Math.max(0, Math.min(1, 1 - data[i * 3] / ground[0])) * 255);
    } else {
      data.copy(rgba, i * 4, i * 3, i * 3 + 3);
      rgba[i * 4 + 3] = 255;
    }
  }
  const png = await sharp(rgba, { raw: { width, height, channels: 4 } }).png().toBuffer();
  cutOut = { png, reach: reach / width };
  return cutOut;
}

/**
 * A card, as a JPEG: `{ title }` for the title alone, or with `figure: true`
 * and a `subtitle`, the homepage's.
 */
export async function drawShareCard({ title, subtitle, figure: withFigure = false }) {
  const text = (shaped, x, baseline, colour) =>
    `<g fill="${colour}" transform="translate(${x} ${baseline})">${shaped.paths}</g>`;
  let body;

  if (withFigure) {
    // The drawing as tall as the card in its bottom-left corner; the name and
    // the line under it centred on each other, in the middle of the room to
    // its right, from the top of the name's capitals to the line's baseline
    // centred on the card's height.
    const { png, reach } = await figure();
    const image = await sharp(png).resize(1260, 1260).png().toBuffer();
    const middle = (630 * reach + 1200) / 2;
    const name = shape(title, 'display', NAME_SIZE);
    if (!name) throw new Error(`No share card can be drawn for "${title}".`);
    const line = subtitle ? shape(subtitle, 'serif', LINE_SIZE) : null;
    const first = MIDDLE - (capHeight(NAME_SIZE) + (line ? LINE_GAP : 0)) / 2 + capHeight(NAME_SIZE);
    body = `<image x="0" y="0" width="630" height="630" href="data:image/png;base64,${image.toString('base64')}"/>`
      + text(name, middle - name.width / 2, first, INK)
      + (line ? text(line, middle - line.width / 2, first + LINE_GAP, MUTED) : '');
  } else {
    const set = layout(title);
    if (!set) throw new Error(`No share card can be drawn for "${title}".`);
    // The capitals of the first line to the last baseline, centred.
    const step = set.size * LEADING;
    const first = MIDDLE - (capHeight(set.size) + (set.lines.length - 1) * step) / 2 + capHeight(set.size);
    body = set.lines
      .map((line, index) => {
        const shaped = shape(line, 'display', set.size);
        return text(shaped, (1200 - shaped.width) / 2, first + index * step, INK);
      })
      .join('');
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="${BG}"/>
  ${body}
</svg>`;

  return sharp(Buffer.from(svg), { density: 144 })
    .resize(1200, 630)
    .jpeg({ quality: 92, chromaSubsampling: '4:4:4' })
    .toBuffer();
}
