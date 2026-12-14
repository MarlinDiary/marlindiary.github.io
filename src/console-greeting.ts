import art from './console-art.txt?raw';
import { consoleGreeting } from './site';

// A hello for whoever opens the developer tools: the site icon in ASCII, drawn
// by scripts/generate-console-art.mjs, then each line of `consoleGreeting` as
// a message of its own.
//
// The drawing sits on a light card of its own, in the site's ink and
// background, so it reads the same in a dark console; the words after it take
// the console's own colours. Both go in through %s rather than as part of the
// format string, because the drawing is full of '%' and the greeting may come
// to be. Logged once per page load: ClientRouter keeps the same document from
// page to page, so following a link does not print it again.
//
// Chrome draws a styled string a line at a time. It splits the string at each
// line break and gives every line an inline-block of its own carrying the
// style (formatWithSubstitutionString in DevTools' ConsoleViewMessage.ts), and
// that decides how the card has to be built:
//
// - No vertical padding: every line would get it, and the drawing came out
//   spaced three times too far apart. A blank line above and below stands in.
// - Every line padded to the same width, or each box is only as wide as its
//   own text and the card's right edge comes out ragged. The padding is
//   no-break spaces, since ordinary ones at the end of a line can hang
//   outside its width.
// - A line height in pixels, above the console's own (1.2 of its 11px or
//   12px), so each box sets the height of its line and the boxes stack
//   without a seam.
//
// Firefox and Safari keep the string in one box instead, which the
// `display: inline-block` is for; Chrome does not accept `display` from a page
// and applies its own.
//
// FONT_SIZE and LINE_HEIGHT are also in scripts/generate-console-art.mjs,
// which samples the icon in cells of these proportions so the face keeps its
// shape. Change them together.
const FONT_SIZE = 11;
const LINE_HEIGHT = 15;

const rows = art.trimEnd().split('\n');
const width = Math.max(...rows.map((row) => row.length));
const blank = ' '.repeat(width);
const card = [blank, ...rows.map((row) => row.padEnd(width)), blank]
  .join('\n')
  .replace(/ /g, ' ');

const style = [
  'display: inline-block',
  'padding: 0 16px',
  'font-family: ui-monospace, Menlo, Consolas, monospace',
  `font-size: ${FONT_SIZE}px`,
  `line-height: ${LINE_HEIGHT}px`,
  'color: #18181b',
  'background: #fdfdfd',
].join(';');

const [headline, ...lines] = consoleGreeting;

console.log('%c%s', style, card);
console.log('%c%s', 'font-weight: bold', headline);
for (const line of lines) console.log('%s', line);
