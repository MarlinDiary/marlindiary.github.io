/*
 * Eyes that open and follow the pointer on the home page's portrait.
 *
 * The portrait comes as two photographs: eyes shut (the resting frame) and
 * eyes open (the hover frame). On a device that can hover, this draws the open
 * eyes itself, on a canvas over the portrait: they open as the pointer
 * arrives, look towards it while it moves over the face, and close when it
 * leaves. A touch screen has no pointer to follow, and a portrait that took
 * touches for itself would stop the page scrolling under any finger that
 * landed on it. There the eyes rest open, and blink now and then, the lids
 * sweeping down and up rather than one photo fading into the other
 * (index.astro keeps the time between blinks), and touches pass through.
 * Until the drawing is ready the open photo itself shows, from the first
 * paint (index.astro): starting shut and opening once drawn made a reload,
 * which follows a page with the eyes open, close them for half a second and
 * open them again. The drawing takes over as soon as it is drawn, open as
 * the photo is, and stays, shut eyes and all (see draw).
 *
 * How a frame is drawn. Only a strip across the eyes ever changes. Everything
 * else on the canvas is the resting photo, drawn once, so the canvas matches
 * the photo it covers pixel for pixel. Within the strip, each pixel mixes
 * three things:
 *
 * - the resting photo, wherever the lids are shut;
 * - the open photo, for the parts of the eye that stay put: the corners, and
 *   the skin around them;
 * - an eye rebuilt for the current direction: white, iris, pupil, glint. The
 *   iris takes its texture from the open photo wherever the photo shows it,
 *   and is filled in where the photo's own lid covered it.
 *
 * The lids are a matte that reveals the eye, never a warp of the photo, so the
 * skin keeps its texture at every stage of a blink. Looking down, the upper
 * lid follows the eye partway down, as a real one does; without that, the top
 * of the iris, which the photo never shows, came into view as a dark disc.
 *
 * Cost. Nothing runs until a mouse or pen first comes near the portrait. Then
 * the two photos are decoded off the main thread and read back for the strip
 * alone, a few thousand pixels, and each frame redraws only that strip: under
 * a millisecond on a laptop, and still no long frame with the CPU slowed six
 * times. Nothing runs at all while the pointer is still. The canvas is sized
 * to the portrait's real pixels, so on a retina screen it is as sharp as the
 * photo.
 *
 * Landmarks. Every coordinate below was measured by hand on these four
 * photographs. They are given in a 4x "working view" of the strip from
 * (400, 288) to (640, 388) of the 1089px resting photo: x runs 0–960 across
 * the strip, y 0–400 down it. The dark photographs come from a different
 * sitting, scaled to the same frame, so their lids and irises carry numbers of
 * their own. GAZE_PHOTOS holds the files' hashes. While any avatar file
 * differs from them, index.astro leaves the effect off and the build says so,
 * because on another photograph the eyes would be drawn in the wrong place.
 */

/**
 * SHA-256 of each avatar file in src/assets: the four photos the landmarks
 * were measured on, and the two open-eyed frames rendered from them
 * (scripts/generate-avatar-awake.mjs), which a touch screen shows first.
 */
export const GAZE_PHOTOS: Readonly<Record<string, string>> = {
  'avatar.png': '74aafd6eb8ada0d5a916906aa03a0b961cb5d92480a77e813012c7544fa13a6d',
  'avatar-hover.png': '549c3d83dc9eb8c5129493bdca73c4ca43101ae9fcea25284fb2b27f4f5dd2a7',
  'avatar-dark.png': '8c5120d913b68c4766f9fe6e5ca45cb52e55a0ad43c78195149fc68d358bf3b2',
  'avatar-hover-dark.png': 'e79a585b9898852dcb8ca5e5331ceff1e6e997ed9783bfd3018dad080413c392',
  'avatar-awake.png': 'f7529202dd6fa6aec2648413d7c810caa95d9d20a6748d204050bbc166591798',
  'avatar-awake-dark.png': 'fac71b0d9fc4e40fdb92d2870cbade759d7ee67bb27ff0c322682311b4ac0de9',
};

/** The frame the landmarks are measured in: the resting photo's width. */
const FRAME = 1089;

/** The strip that changes, in that frame. */
const STRIP = { x: 400, y: 288, w: 240, h: 100 };

/*
 * The lids, traced along each eye at the knots below. Per knot: x; the lash
 * line with the eyes shut; then, eyes open, the upper lid's margin and the
 * lower lid's, first in the light photo and then in the dark one. Every knot
 * sits on the real lash root or on one of the open margins.
 */
type Knot = readonly [x: number, shut: number, upper: number, lower: number, darkUpper: number, darkLower: number];

const LIDS: readonly (readonly Knot[])[] = [
  [
    [65, 277, 277, 277, 277, 277], [100, 280, 269, 269, 266, 266],
    [135, 287, 244, 254, 235, 252], [167, 294, 222, 274, 216, 265],
    [202, 298, 208, 285, 201, 274], [233, 296, 203, 284, 195, 275],
    [265, 290, 205, 278, 197, 269], [301, 278, 216, 270, 209, 261],
    [330, 267, 233, 265, 225, 257], [352, 262, 254, 265, 244, 255],
    [363, 267, 268, 268, 260, 260], [380, 276, 276, 276, 276, 276],
  ],
  [
    [602, 257, 257, 257, 257, 257], [620, 248, 248, 248, 243, 243],
    [640, 245, 215, 241, 207, 231], [674, 251, 184, 245, 174, 238],
    [710, 257, 168, 248, 157, 240], [736, 258, 165, 246, 151, 236],
    [764, 257, 166, 241, 152, 230], [794, 250, 175, 229, 161, 218],
    [820, 240, 189, 208, 175, 202], [842, 229, 205, 205, 192, 192],
    [871, 224, 220, 220, 218, 218], [901, 220, 220, 220, 220, 220],
  ],
];

/** Where the strip divides between the two eyes. */
const BETWEEN_EYES = 485;

/** Each iris in the open photo: centre and radius, light photo then dark. */
const IRISES = [
  { light: { x: 234, y: 233, r: 47.6 }, dark: { x: 236, y: 225, r: 48.6 } },
  { light: { x: 727, y: 198, r: 46.5 }, dark: { x: 729, y: 187, r: 47.5 } },
] as const;

/*
 * Colours for the parts of the eye that are rebuilt rather than taken from the
 * photo, fitted to the open photos looking straight ahead (least squares on
 * the frames the page draws). The whites match the real whites beside each
 * iris, and the pigment matches the part of the real iris the photo shows.
 * Each eye has its own white because the light falls from one side.
 *
 * The hand-picked values these replaced were off by up to 15 levels: whites
 * too grey in the light portrait, and in the dark one the right eye's white
 * too bright for the shadow it sits in.
 */
interface Palette {
  /** The white, per eye: left, right. */
  white: readonly [readonly number[], readonly number[]];
  pigment: readonly number[];
  rim: readonly number[];
  core: readonly number[];
  glint: readonly number[];
}

const LIGHT: Palette = {
  white: [[200, 156, 137], [171, 129, 110]],
  pigment: [45, 30, 22],
  rim: [22, 11, 7],
  core: [7, 4, 4],
  glint: [107, 120, 145],
};

const DARK: Palette = {
  white: [[101, 107, 116], [66, 71, 77]],
  pigment: [9, 9, 9],
  rim: [1, 3, 5],
  core: [1, 2, 4],
  glint: [66, 92, 115],
};

/*
 * Looking down, the upper lid comes down with the eye by this share of the
 * iris's own travel, most at the middle of the eye and not at all at its
 * corners.
 */
const LID_FOLLOW = 0.55;

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => {
  x = clamp(x);
  return x * x * (3 - 2 * x);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const bell = (x: number, y: number) => Math.exp(-0.5 * (x * x + y * y));

/** A lid's height at x: smooth between knots, through every knot exactly. */
function lid(knots: readonly Knot[], x: number, field: number): number {
  let j = 0;
  while (j < knots.length - 2 && x > knots[j + 1][0]) j++;
  const a = knots[j], b = knots[j + 1];
  const p = knots[Math.max(0, j - 1)], n = knots[Math.min(knots.length - 1, j + 2)];
  const d = b[0] - a[0];
  const t = clamp((x - a[0]) / d);
  const m = (d * (b[field] - p[field])) / (b[0] - p[0]);
  const l = (d * (n[field] - a[field])) / (n[0] - a[0]);
  return mix(a[field], b[field], smooth(t)) + t * (1 - t) * ((1 - t) * m - t * l);
}

/**
 * Where the strip lands on a canvas of n × n pixels, and the slightly larger
 * area read back from the photos for it: a margin of two pixels on every side
 * covers the neighbours the drawing samples.
 */
export function strip(n: number) {
  const s = n / FRAME;
  const x0 = Math.round(STRIP.x * s), y0 = Math.round(STRIP.y * s);
  const w = Math.round(STRIP.w * s), h = Math.round(STRIP.h * s);
  const margin = 2;
  return { x0, y0, w, h, margin, across: w + 2 * margin, down: h + 2 * margin };
}

export interface Eyes {
  x0: number;
  y0: number;
  w: number;
  h: number;
  /** The strip's pixels with the lids open by `open` (0–1), looking (dx, dy). */
  frame(open: number, dx?: number, dy?: number): Uint8ClampedArray;
}

/**
 * Builds the drawing for one canvas size and one pair of photos. `rest` and
 * `awake` are the read-back areas from strip(n), as RGBA. `palette` and
 * `photo` exist for fitting the colours; the page uses the defaults.
 */
export function buildEyes(
  rest: Uint8ClampedArray,
  awake: Uint8ClampedArray,
  n: number,
  dark: boolean,
  { palette = dark ? DARK : LIGHT, photo: usePhoto = true }: { palette?: Palette; photo?: boolean } = {}
): Eyes {
  const s = n / FRAME;
  const { x0, y0, w, h, margin, across, down } = strip(n);
  const out = new Uint8ClampedArray(w * h * 4);
  const row = across * 4;
  const at = (i: number, j: number) => 4 * (i + margin + (j + margin) * across);
  const upperField = dark ? 4 : 2, lowerField = dark ? 5 : 3;

  // Everything about a column that does not depend on the moment.
  const columns = Array.from({ length: w }, (_, i) => {
    const x = 4 * ((i + x0 + 0.5) / s - STRIP.x);
    const right = x > BETWEEN_EYES ? 1 : 0;
    const knots = LIDS[right];
    const iris = IRISES[right][dark ? 'dark' : 'light'];
    const shut = lid(knots, x, 1);
    const upper = lid(knots, x, upperField);
    const lower = lid(knots, x, lowerField);
    const rel = x - iris.x;
    // The lashes, one colour per column: the darkest of three rows along the
    // root of the shut lash line in the resting photo.
    const root = Math.round((STRIP.y + shut / 4) * s - 0.5) - y0;
    const k = at(i, Math.max(1 - margin, Math.min(h + margin - 2, root)));
    const lash = [0, 1, 2].map((c) => Math.min(rest[k + c], rest[k + c - row], rest[k + c + row]));
    return {
      x,
      right,
      iris,
      shut,
      upper,
      lower,
      rel,
      // Fades the whole effect out towards the ends of each traced eye.
      edge: smooth((x - knots[0][0]) / 64) * smooth((knots[knots.length - 1][0] - x) / 64),
      // How far the lid follows a downward look here: all of LID_FOLLOW in
      // the middle of the eye, none at the corners.
      follow: LID_FOLLOW * (0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, Math.abs(rel) / 150))),
      // The white is rebuilt near the iris and left to the photo further out.
      cover: smooth((74 - Math.abs(rel)) / 22),
      // Light falls off towards the corners, and from one side.
      lateral: 1 - 0.000026 * rel * rel - 0.0013 * (right ? 1 : -1) * rel,
      lash,
    };
  });

  function frame(open: number, dx = 0, dy = 0): Uint8ClampedArray {
    const t = clamp(open);
    const dx4 = 4 * dx, dy4 = 4 * dy;
    // Turned away from the viewer, the iris foreshortens along the turn.
    const vx = dx4 / 104, vy = dy4 / 104;
    const z = Math.sqrt(Math.max(0.45, 1 - vx * vx - vy * vy));
    const stretch = 1 / (z * (1 + z));
    const xx = 1 + vx * vx * stretch, xy = vx * vy * stretch, yy = 1 + vy * vy * stretch;
    const release = smooth(t / 0.24);
    const lashWeight = smooth(t / 0.15) * smooth((1 - t) / 0.26);
    const drop = Math.max(0, dy4);
    const p = palette;

    for (let i = 0; i < w; i++) {
      const col = columns[i];
      const { iris: eye, upper, lower, rel, cover, lateral } = col;
      const white = p.white[col.right];
      const ax = rel - dx4;
      const width = Math.max(0, lower - upper);
      // Where the upper lid's edge is now: between shut and open, and lower
      // when looking down, though never all the way shut.
      const lowered = upper + Math.min(drop * col.follow, Math.max(0, col.shut - 4 - upper));
      const lash = mix(col.shut, lowered, t);
      const lightX = ax + (col.right ? 12 : 9) + dx4 * 0.14;

      for (let j = 0; j < h; j++) {
        const a = 4 * (i + j * w), k = at(i, j);
        const y = ((j + y0 + 0.5) / s - STRIP.y) * 4;
        const d = y - lash;
        out[a + 3] = 255;
        const mask = col.edge * smooth((y - upper + 29) / 24) * smooth((col.shut + 79 - y) / 32);
        if (t === 0 || mask <= 0) {
          out[a] = rest[k];
          out[a + 1] = rest[k + 1];
          out[a + 2] = rest[k + 2];
          continue;
        }
        const exposed = release * smooth((d + 11) / 15);
        const lashCover = lashWeight * smooth((width + 5) / 47) * 0.88 * bell((d + 1) / 6.2, 0);
        const inside = smooth((lower - y) / 8) * smooth((width - 5) / 16) * smooth((y - upper) / 8);
        const ay = y - eye.y - dy4;
        let iris = 0, limbus = 0, pupil = 0, spark = 0, illum = 0, tone = 0, real = 0, q = 0, fx = 0, fy = 0;
        if (inside > 0 && exposed > 0) {
          const px = (xx * ax + xy * ay) / eye.r, py = (xy * ax + yy * ay) / eye.r;
          const r2 = px * px + py * py;
          iris = 1 - smooth((r2 - 0.712) / 0.6);
          const shade = (0.265 + 0.735 * smooth((d + 8) / 55)) * (0.74 + 0.26 * smooth((lower - y + 2) / 24));
          illum = lateral * shade * (0.986 + 0.014 * Math.cos(0.44 * rel + 0.49 * y));
          if (iris > 0) {
            const theta = Math.atan2(py, px);
            const striae = 0.064 * Math.cos(26 * theta + 2 * Math.sin(5 * theta)) + 0.037 * Math.cos(40 * theta);
            tone = (0.85 + 0.49 * py - 0.13 * px + striae) * (0.49 + 0.51 * shade);
            pupil = 1 - smooth((r2 - 0.097) / 0.185);
            limbus = smooth((r2 - 0.462) / 0.46);
            const lightY = ay + 9 + dy4 * 0.125;
            spark =
              (0.68 * bell(lightX / 4.4, lightY / 5.5) +
                0.24 * bell((lightX - 3) / 7, (lightY + 3) / 10) +
                0.19 * bell((lightX + 2) / 2.8, (lightY + 3) / 3)) *
              smooth(d / 15);
            // The same point of the iris in the open photo, where it sits
            // looking straight ahead, and whether the photo shows it there or
            // its lid covered it.
            const sx = ((px * eye.r - rel) * s) / 4, sy = ((py * eye.r + eye.y - y) * s) / 4;
            const qx = Math.max(-margin, Math.min(w + margin - 2, Math.floor(i + sx)));
            const qy = Math.max(-margin, Math.min(h + margin - 2, Math.floor(j + sy)));
            q = at(qx, qy);
            fx = clamp(i + sx - qx);
            fy = clamp(j + sy - qy);
            const index = Math.max(0, Math.min(w - 1, i + sx));
            const left = Math.min(w - 2, Math.floor(index));
            const frac = index - left;
            const shownFrom = mix(columns[left].upper, columns[left + 1].upper, frac);
            const shownTo = mix(columns[left].lower, columns[left + 1].lower, frac);
            const my = py * eye.r + eye.y;
            real = usePhoto
              ? 0.9 * smooth((my - shownFrom - 3) / 13) * smooth((shownTo - my - 3) / 12) * (1 - smooth((r2 - 0.56) / 0.35))
              : 0;
          }
        }
        for (let c = 0; c < 3; c++) {
          const plate = awake[k + c];
          const whiteLayer = mix(plate, white[c] * illum, cover * inside);
          let irisLayer = mix(mix(p.pigment[c] * tone, p.rim[c], limbus), p.core[c], pupil) + p.glint[c] * spark;
          if (real > 0) {
            const qc = q + c;
            const texture = mix(mix(awake[qc], awake[qc + 4], fx), mix(awake[qc + row], awake[qc + row + 4], fx), fy);
            irisLayer = mix(irisLayer, texture, real);
          }
          const seen = mix(whiteLayer, irisLayer, inside * iris);
          const base = rest[k + c];
          const swept = mix(base, seen, exposed);
          out[a + c] = mix(base, mix(swept, Math.min(swept, col.lash[c]), lashCover), mask);
        }
      }
    }
    return out;
  }

  return { x0, y0, w, h, frame };
}

/*
 * Where the eyes look for a pointer at (u, v) across the portrait (0–1 each).
 * The resting point is between the eyes; each side of it maps onto its own
 * range, so a pointer in a lower corner still looks fully down.
 */
export function gazeTarget(u: number, v: number): [number, number] {
  const x = (u - 0.477) / (u < 0.477 ? 0.477 : 0.523);
  const y = (v - 0.316) / (v < 0.316 ? 0.316 : 0.684);
  const tx = Math.tanh(1.47 * x) / Math.tanh(1.47);
  const ty = Math.tanh(1.24 * y) / Math.tanh(1.24);
  return [9.35 * tx * (1 - 0.16 * ty * ty), (ty < 0 ? 4.1 : 6.1) * ty * (1 - 0.095 * tx * tx)];
}

/** How open the lids are at a point of opening or closing: quick at first, settling gently. */
const aperture = (p: number) => 1 - (1 - p) ** 3 * (1 + 3 * p);

/** Time to open fully, and to close, as the pointer comes and goes; a lid shuts faster than it opens. */
const OPEN_MS = 220;
const CLOSE_MS = 140;
/** How quickly the eyes catch up with the pointer (time constant). */
const FOLLOW_MS = 37;

/*
 * A blink on a touch screen, timed on people's own spontaneous blinks
 * (Trutoiu et al., "Modeling and animating eye blinks", ACM Transactions on
 * Applied Perception 2011, from 300 fps video): the lids meet a tenth of a
 * second after they start, part again at once, and open quickly at first,
 * then ever more slowly, 86% of the way by 300 ms and the rest unnoticed.
 * Blinks that moved this way and took 300 ms were judged the most natural
 * there; longer ones, and the curves eased at both ends that animators use,
 * much less so. This one took 400 ms before, eased in and out, the eyes held
 * shut in the middle, and read as slow and drowsy: in conversation, blinks
 * of 410 ms and more are the longest quarter, and people take long ones for
 * a signal rather than a blink (Hömke et al., PLOS ONE 2018).
 */
const BLINK_CLOSE_MS = 100;
/** How quickly the lids part (time constant): 63% open this long after they meet. */
const BLINK_OPEN_MS = 100;
/** When a blink is over: the lids within a quarter of a percent of open. */
const BLINK_END_MS = BLINK_CLOSE_MS + 6 * BLINK_OPEN_MS;

/** How open the lids are `ms` into a blink that began with them `from` open. */
function blinkLids(ms: number, from: number): number {
  if (ms < BLINK_CLOSE_MS) return (from * (1 + Math.cos((Math.PI * ms) / BLINK_CLOSE_MS))) / 2;
  return 1 - Math.exp(-(ms - BLINK_CLOSE_MS) / BLINK_OPEN_MS);
}

export interface Gaze {
  destroy(): void;
  /** On a touch screen, closes the eyes and opens them again. */
  blink(): void;
}

/**
 * Puts the eyes on the portrait in `box`, which holds the resting photo's
 * <picture> and the open photo's (.intro__avatar-hover).
 *
 * `follow`, for a device that can hover: the eyes open while a mouse or pen is
 * over the face and look towards it. `auto`, for a touch screen: the eyes are
 * open (the page shows the open photo until the drawing takes over) and blink
 * when blink() is called.
 *
 * Returns undefined when there is nothing to draw on. If the photos cannot be
 * drawn after all, the eyes take themselves away and call `failed`, so that
 * the page can fall back to its plain swap or blink.
 */
export function mountGaze(
  box: HTMLElement,
  { mode = 'follow', failed }: { mode?: 'follow' | 'auto'; failed?: () => void } = {}
): Gaze | undefined {
  const restOrNull = box.querySelector<HTMLImageElement>('picture:not(.intro__avatar-hover) img');
  // The open eyes to draw from. A touch screen reads them from the open-eyed
  // frame it is showing (.intro__avatar-awake), which it fetched instead of
  // the open photo; drawn from again it comes out as itself, so the canvas
  // takes over from it without a seam.
  const awakeOrNull =
    (mode === 'auto' && box.querySelector<HTMLImageElement>('.intro__avatar-awake img')) ||
    box.querySelector<HTMLImageElement>('.intro__avatar-hover img');
  const canvas = document.createElement('canvas');
  const ctxOrNull = canvas.getContext('2d');
  if (!restOrNull || !awakeOrNull || !ctxOrNull) return undefined;
  const rest: HTMLImageElement = restOrNull;
  const awake: HTMLImageElement = awakeOrNull;
  const ctx: CanvasRenderingContext2D = ctxOrNull;

  canvas.className = 'intro__gaze';
  // Drawn from the portrait's own photos, dark exposure included, so the
  // dark-mode dimming of pictures (global.css) passes it by, as it does them.
  canvas.dataset.darkNative = '';
  canvas.hidden = true;
  canvas.setAttribute('aria-hidden', 'true');
  box.append(canvas);
  // Takes the hover swap out of the way (index.astro): the canvas draws the
  // open eyes from here on.
  box.setAttribute('data-gaze', '');

  const abort = new AbortController();
  const on = <E extends Event>(target: EventTarget, type: string, listener: (event: E) => void) =>
    target.addEventListener(type, listener as EventListener, { signal: abort.signal, passive: true });

  let eyes: (Eyes & { key: string }) | null = null;
  let picture: ImageData | null = null;
  let building: Promise<void> | null = null;
  let goal = 0, phase = 0, eyeX = 0, eyeY = 0, toX = 0, toY = 0, raf = 0, last = 0;
  let pointer: { x: number; y: number } | null = null;
  // A blink under way (auto): when it began, or 0 when there is none, and how
  // open the eyes were then.
  let blinkAt = 0, blinkFrom = 1;
  // Whether the drawing has taken over from the open photo yet (auto).
  let live = false;

  // While the page is printed the portrait takes the light photos, and their
  // 'load' asked for the eyes to be drawn again. Decoding a photo for that kept
  // Safari from printing it: from dark mode the portrait's place was blank.
  const printing = matchMedia('print');

  // The canvas is as many pixels across as the portrait is on screen.
  const pixels = () => Math.max(1, Math.round(box.getBoundingClientRect().width * devicePixelRatio));

  // Which sitting an image shows: the dark photos come from the <source>s
  // for the dark scheme ahead of it (AVIF and WebP), whose candidates its
  // currentSrc ends with. The light AVIF has a <source> too, without that
  // media query, so only those for the dark scheme count.
  const isDark = (img: HTMLImageElement) =>
    [...(img.parentElement?.querySelectorAll('source') ?? [])]
      .filter((source) => source.media.includes('prefers-color-scheme: dark'))
      .some((source) =>
        source.srcset.split(',').some((candidate) => img.currentSrc.endsWith(candidate.trim().split(/\s+/)[0]))
      );

  const keyNow = (n: number) => `${n}|${rest.currentSrc}|${awake.currentSrc}`;

  async function build(): Promise<void> {
    try {
      await Promise.all([rest.decode(), awake.decode()]);
    } catch {
      // A decode cut short by a new image (the colour scheme changed, see
      // syncScheme in index.astro); its 'load' builds again.
      return;
    }
    // On a touch screen the resting photo is let go of once the open one is in
    // (data-held in index.astro); its 'load' builds again.
    if (!rest.complete || rest.parentElement?.querySelector('[data-held]')) return;
    const dark = isDark(rest);
    if (abort.signal.aborted || dark !== isDark(awake)) return;
    const key = keyNow(pixels());
    // Each photo decoded again, off the main thread, from the file already
    // in the cache. Drawn straight from the <img> into a canvas that is read
    // back, it was decoded on the main thread instead: over 100 ms on a slow
    // laptop, in the middle of the pointer's arrival.
    const decoded = async (img: HTMLImageElement): Promise<CanvasImageSource> => {
      try {
        return await createImageBitmap(await (await fetch(img.currentSrc)).blob());
      } catch {
        return img;
      }
    };
    const [restImage, awakeImage] = await Promise.all([decoded(rest), decoded(awake)]);
    const n = pixels();
    if (abort.signal.aborted || keyNow(n) !== key) return;
    const area = strip(n);
    const read = (source: CanvasImageSource) => {
      // An OffscreenCanvas where there is one: Chrome sets up a read-back
      // <canvas> on its first drawing, and that one-off cost was over 100 ms
      // on a slow laptop; an OffscreenCanvas takes a few.
      const scratch =
        typeof OffscreenCanvas === 'function'
          ? new OffscreenCanvas(area.across, area.down)
          : Object.assign(document.createElement('canvas'), { width: area.across, height: area.down });
      const g = scratch.getContext('2d', { willReadFrequently: true }) as
        | CanvasRenderingContext2D
        | OffscreenCanvasRenderingContext2D;
      // Tor Browser, and Firefox set to resist fingerprinting, answer a page
      // that reads a canvas back with noise, which came out as a coloured bar
      // across the eyes. So a known colour is read back first, and where it
      // comes back as something else the portrait is left to the photos. A few
      // levels off would not show, so they pass.
      const mark = [51, 102, 153, 255];
      g.fillStyle = '#336699';
      g.fillRect(0, 0, 8, 1);
      if (!g.getImageData(0, 0, 8, 1).data.every((v, i) => Math.abs(v - mark[i % 4]) <= 16)) {
        throw new Error('The browser does not say what a canvas holds.');
      }
      g.imageSmoothingQuality = 'high';
      // Drawn at the canvas's own size and offset, so these pixels line up
      // exactly with the ones the canvas shows.
      g.drawImage(source, area.margin - area.x0, area.margin - area.y0, n, n);
      return g.getImageData(0, 0, area.across, area.down).data;
    };
    const built = buildEyes(read(restImage), read(awakeImage), n, dark);
    canvas.width = canvas.height = n;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(restImage, 0, 0, n, n);
    for (const image of [restImage, awakeImage]) if (image instanceof ImageBitmap) image.close();
    picture = ctx.createImageData(built.w, built.h);
    eyes = { ...built, key };
    // On a touch screen the eyes are open already: the open photo shows them
    // so until the drawing takes over.
    if (mode === 'auto' && !live) phase = goal = 1;
    takeOver();
  }

  /** Builds the drawing if it is missing or out of date; resolves when ready. */
  function ready(): Promise<void> {
    if (eyes && eyes.key === keyNow(pixels())) return Promise.resolve();
    building ??= build()
      .catch(() => {
        // Nothing can be drawn here: hand the portrait back to the page.
        destroy();
        failed?.();
      })
      .finally(() => (building = null));
    return building;
  }

  function draw(now = performance.now()) {
    // Nothing until the drawing takes over (see takeOver). From then on the
    // canvas stays and draws the shut eyes too, which are the photo's own
    // pixels (see frame), rather than handing them back to the photo
    // underneath. Safari puts a canvas and an image on different rows of
    // device pixels when the portrait sits between rows, a whole row apart:
    // each hand-back, at every blink and every hover, jumped the face up or
    // down a pixel and back.
    if (!live || !eyes || !picture) return;
    picture.data.set(eyes.frame(lids(now), eyeX, eyeY));
    ctx.putImageData(picture, eyes.x0, eyes.y0);
    canvas.hidden = false;
  }

  /** How open the lids are at `now`: as far as a blink has gone, or as the pointer has opened them. */
  function lids(now: number) {
    return blinkAt ? blinkLids(Math.max(0, now - blinkAt), blinkFrom) : aperture(phase);
  }

  function update(now: number) {
    raf = 0;
    const dt = Math.max(0, Math.min(64, now - last));
    last = now;
    phase = clamp(phase + (goal ? dt / OPEN_MS : -dt / CLOSE_MS));
    const gain = 1 - Math.exp(-dt / FOLLOW_MS);
    eyeX += (toX - eyeX) * gain;
    eyeY += (toY - eyeY) * gain;
    if (Math.abs(toX - eyeX) < 0.012) eyeX = toX;
    if (Math.abs(toY - eyeY) < 0.012) eyeY = toY;
    if (!phase && !goal) eyeX = eyeY = toX = toY = 0;
    if (blinkAt && now - blinkAt >= BLINK_END_MS) blinkAt = 0;
    draw(now);
    if (blinkAt || phase !== goal || eyeX !== toX || eyeY !== toY) raf = requestAnimationFrame(update);
  }

  function aim(open: boolean, x = 0, y = 0) {
    goal = open ? 1 : 0;
    // Closing, the eyes keep looking where they were rather than swinging
    // back to the middle.
    toX = open ? x : eyeX;
    toY = open ? y : eyeY;
    if (raf || !eyes || (!goal && !phase) || abort.signal.aborted) return;
    last = performance.now();
    raf = requestAnimationFrame(update);
  }

  function track() {
    if (!pointer) return aim(false);
    const r = box.getBoundingClientRect();
    const u = (pointer.x - r.left) / r.width, v = (pointer.y - r.top) / r.height;
    if (u < 0 || v < 0 || u >= 1 || v >= 1) return aim(false);
    aim(true, ...gazeTarget(u, v));
  }

  function shut() {
    pointer = null;
    cancelAnimationFrame(raf);
    raf = goal = phase = eyeX = eyeY = toX = toY = blinkAt = 0;
    draw();
  }

  /**
   * A finished drawing takes over from the photo, for good (see draw). On a
   * touch screen it is drawn open first, and the open-eyed photo put away in
   * the same task, so no frame shows neither.
   */
  function takeOver() {
    if (!eyes || abort.signal.aborted) return;
    live = true;
    draw();
    if (mode === 'auto') box.setAttribute('data-gaze-live', '');
  }

  /** Closes the open eyes and opens them again (auto). */
  function blink() {
    if (mode !== 'auto' || !eyes || !goal || abort.signal.aborted) return;
    const now = performance.now();
    // A second blink can come before the eyes are open again after the
    // first: the lids close from where they are.
    blinkFrom = lids(now);
    blinkAt = now;
    if (raf) return;
    last = now;
    raf = requestAnimationFrame(update);
  }

  function destroy() {
    abort.abort();
    shut();
    canvas.remove();
    box.removeAttribute('data-gaze');
    box.removeAttribute('data-gaze-live');
  }

  if (mode === 'auto') {
    // Drawn straight away, there being no pointer to wait for, and shown as
    // soon as it is drawn rather than at the first blink: where Safari puts
    // the canvas a row of device pixels from the photo it takes over from
    // (see draw), the face then moves that row as the page appears, not in
    // the middle of a blink.
    ready();
    // A new image (the colour scheme changed), or a new size (the phone
    // turned): draw again, as open as the eyes are now.
    const redraw = () => {
      // A 'load' also follows the page re-asking for the same image (see
      // syncScheme in index.astro): nothing to draw again then.
      if (printing.matches || (eyes && eyes.key === keyNow(pixels()))) return;
      eyes = null;
      ready();
    };
    for (const img of [rest, awake]) on(img, 'load', redraw);
    const sizes = new ResizeObserver(() => eyes && eyes.key !== keyNow(pixels()) && redraw());
    sizes.observe(box);
    abort.signal.addEventListener('abort', () => sizes.disconnect());
    return { destroy, blink };
  }

  // Mouse and pen only. A touch passes straight through to the page, so it
  // scrolls wherever the finger lands.
  const hovering = (event: PointerEvent) => event.pointerType !== 'touch';

  on<PointerEvent>(box, 'pointerenter', (event) => {
    if (!hovering(event)) return;
    pointer = { x: event.clientX, y: event.clientY };
    // On the first visit, or after the page was zoomed, draw first, then look.
    ready().then(track);
  });
  on<PointerEvent>(box, 'pointermove', (event) => {
    if (!hovering(event)) return;
    pointer = { x: event.clientX, y: event.clientY };
    // Not ready yet (a build was dropped because the page changed size
    // meanwhile): build now. ready() hands back a build already under way.
    if (eyes) track();
    else ready().then(track);
  });
  on<PointerEvent>(box, 'pointerleave', (event) => {
    if (!hovering(event)) return;
    pointer = null;
    aim(false);
  });
  // Drawn once the page has loaded and gone quiet, and shown from then on
  // (see draw), rather than when the pointer first comes: where Safari puts
  // the canvas a row of device pixels from the photo, the face moves that row
  // as the page settles, not as the eyes open. Or as the pointer comes into
  // the intro, should it come first, so the first hover still starts at once.
  const idle = (fn: () => void) =>
    'requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 300);
  if (document.readyState === 'complete') idle(ready);
  else on(window, 'load', () => idle(ready));
  on<PointerEvent>(box.closest('.intro') ?? box, 'pointerover', (event) => {
    if (hovering(event)) ready();
  });
  // The pointer stays put while the page scrolls under it.
  on(window, 'scroll', () => pointer && track());
  on(window, 'blur', shut);
  on(window, 'pagehide', shut);
  on(document, 'visibilitychange', () => document.hidden && shut());
  // A new image (the colour scheme changed), a new size, or a new zoom: the
  // photo shows, its eyes shut as they are at rest, until drawn again, then
  // the eyes open again if the pointer is on them.
  const rebuild = () => {
    // A 'load' also follows the page re-asking for the same image (see
    // syncScheme in index.astro): nothing to draw again then.
    if (printing.matches || (eyes && eyes.key === keyNow(pixels()))) return;
    live = false;
    canvas.hidden = true;
    eyes = null;
    ready().then(() => pointer && track());
  };
  for (const img of [rest, awake]) on(img, 'load', rebuild);
  const sizes = new ResizeObserver(() => eyes && eyes.key !== keyNow(pixels()) && rebuild());
  sizes.observe(box);
  abort.signal.addEventListener('abort', () => sizes.disconnect());
  // Zooming changes the pixels a CSS pixel takes, not the portrait's size:
  // the resolution's media query says so, and so does the window's resize
  // that comes with it.
  on(window, 'resize', () => eyes && eyes.key !== keyNow(pixels()) && rebuild());
  const zoom = () =>
    matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener(
      'change',
      () => {
        rebuild();
        zoom();
      },
      { once: true, signal: abort.signal }
    );
  zoom();

  return { destroy, blink };
}
