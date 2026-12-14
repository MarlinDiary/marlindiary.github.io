import art from './console-art.txt?raw';
import { consoleGreeting } from './site';

// A hello for whoever opens the developer tools: the site icon in ASCII, drawn
// by scripts/generate-console-art.mjs, then the lines of `consoleGreeting`.
//
// The drawing sits on a light card of its own, in the site's ink and
// background, so it reads the same in a dark console; the words after it take
// the console's own colours. Both go in through %s rather than as part of the
// format string, because the drawing is full of '%' and the greeting may come
// to be. Logged once per page load: ClientRouter keeps the same document from
// page to page, so following a link does not print it again.
const card = [
  'display: inline-block',
  'padding: 12px 16px',
  'font-family: ui-monospace, Menlo, Consolas, monospace',
  'font-size: 11px',
  'line-height: 1.15',
  'color: #18181b',
  'background: #fdfdfd',
].join(';');

const [headline, ...lines] = consoleGreeting;

console.log('%c%s', card, art.trimEnd());
console.log('%c%s%c%s', 'font-weight: bold', headline, '', lines.map((line) => `\n${line}`).join(''));
