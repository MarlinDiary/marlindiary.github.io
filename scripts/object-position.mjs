// Shared by the scripts that cut a paper picture the way the page crops it.

// One axis of a CSS object-position, as a fraction: '50% 70%' gives 0.5 and
// 0.7. A single value is the horizontal one with the vertical centred, and
// keywords count, in either order. Anything else (lengths, three or four
// values) is not worked out here: null.
export function position(value) {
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

// A paper's front matter, and one of its fields without quotes.
export const frontMatter = (text) => text.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
export const field = (front, name) =>
  front.match(new RegExp(`^${name}:\\s*(.+)$`, 'm'))?.[1].trim().replace(/^(['"])(.*)\1$/, '$2');

// The part of a width × height picture that object-fit: cover shows in a box
// of the given aspect ratio, at an object-position of focus.
export function cover(width, height, aspect, focus) {
  let w = width, h = height;
  if (width / height < aspect) h = Math.round(width / aspect);
  else w = Math.round(height * aspect);
  return { left: Math.round((width - w) * focus.x), top: Math.round((height - h) * focus.y), width: w, height: h };
}
