import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { buildEyes, strip } from '../src/avatar-gaze.ts';

// Renders src/assets/avatar-awake.png and avatar-awake-dark.png: the resting
// photo with its eyes drawn open by src/avatar-gaze.ts, looking straight
// ahead, exactly as the canvas draws them open.
//
// A touch screen shows this from the first paint and blinks it with the
// canvas once that is ready (index.astro). Showing the resting photo first
// and opening its eyes once the canvas was drawn made every reload, which
// follows a page with the eyes open, close them for half a second and open
// them again; and the open photo could not stand in for it, being another
// take, with the hair and the mouth a little elsewhere, so the canvas taking
// over from it moved the whole face.
//
// Rerun after changing the avatar photos or how src/avatar-gaze.ts draws the
// eyes: `npm run generate:avatar-awake`.
const asset = (name) => fileURLToPath(new URL(`../src/assets/${name}`, import.meta.url));

for (const [rest, awake, out, dark] of [
  ['avatar.png', 'avatar-hover.png', 'avatar-awake.png', false],
  ['avatar-dark.png', 'avatar-hover-dark.png', 'avatar-awake-dark.png', true],
]) {
  // At the resting photo's own size; the open photo is scaled to match, as
  // the canvas draws both at one size.
  const { width: n } = await sharp(asset(rest)).metadata();
  const raw = (file) => sharp(asset(file)).resize(n, n, { kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer();
  const [restPixels, awakePixels] = await Promise.all([raw(rest), raw(awake)]);

  // The area around the eyes, as the canvas reads it back from both photos.
  const area = strip(n);
  const cut = (pixels) => {
    const part = new Uint8ClampedArray(area.across * area.down * 4);
    for (let y = 0; y < area.down; y++) {
      const from = 4 * (area.x0 - area.margin + (area.y0 - area.margin + y) * n);
      part.set(pixels.subarray(from, from + 4 * area.across), 4 * y * area.across);
    }
    return part;
  };
  const eyes = buildEyes(cut(restPixels), cut(awakePixels), n, dark).frame(1, 0, 0);

  // The resting photo with the eyes drawn open in it.
  const frame = Buffer.from(restPixels);
  for (let y = 0; y < area.h; y++) {
    const at = 4 * (area.x0 + (area.y0 + y) * n);
    frame.set(eyes.subarray(4 * y * area.w, 4 * (y + 1) * area.w), at);
  }
  await sharp(frame, { raw: { width: n, height: n, channels: 4 } })
    .removeAlpha()
    .withIccProfile('srgb')
    .png({ compressionLevel: 9 })
    .toFile(asset(out));
  console.log(`${out}: ${n}x${n}`);
}
