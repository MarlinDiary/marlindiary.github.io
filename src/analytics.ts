// Cloudflare Web Analytics. No cookies and no identifiers, so the site needs
// no consent banner.
//
// Loaded from here rather than by a tag in the page, so that a browser whose
// content blocker refuses it is asked only once. A blocked request is reported
// by the browser itself, as a red "Failed to load resource" in the console,
// and nothing a page does can keep that line out. So when the load fails, the
// time is noted in localStorage, and for the next 30 days that browser is not
// sent the request at all: its blocker would stop it anyway, and the line does
// not come back. The note says only that the script did not load. After 30
// days the script is tried again, so a visitor who has dropped the blocker is
// counted again. A load that fails for any other reason, offline say, is
// treated the same; the cost is a few visits uncounted.
//
// The element is a classic script, as in Cloudflare's own snippet, not a
// module: a module is fetched in CORS mode, which would make it depend on
// cross-origin headers this site does not control. The beacon reads its token
// from the element through document.currentScript, which an inserted script
// still has. Base.astro imports this after src/console-greeting.ts, so on a
// first visit the line falls below the drawing rather than above it.
const BEACON = 'https://static.cloudflareinsights.com/beacon.min.js';
const TOKEN = '567787b4fb4f4c458220b2d30dec2eae';
const BLOCKED_AT = 'cf-beacon-blocked-at';
const RETRY_AFTER = 30 * 24 * 60 * 60 * 1000;

// Storage can be unavailable, in some private modes or with site data
// blocked. Without it the script is simply tried on every visit, as before.
function blockedRecently(): boolean {
  try {
    const at = Number(localStorage.getItem(BLOCKED_AT));
    return at > 0 && Date.now() - at < RETRY_AFTER;
  } catch {
    return false;
  }
}

function noteBlocked(): void {
  try {
    localStorage.setItem(BLOCKED_AT, String(Date.now()));
  } catch {
    // Nowhere to keep it; the next visit tries again.
  }
}

function insert(): void {
  const script = document.createElement('script');
  script.src = BEACON;
  script.dataset.cfBeacon = JSON.stringify({ token: TOKEN });
  script.addEventListener('error', noteBlocked);
  document.head.append(script);
}

// Only once the page has loaded: it is another 10KB, and on a slow phone it
// shared the line with the fonts and the portrait. The times it reports are
// the browser's own records, which wait for it.
if (!blockedRecently()) {
  if (document.readyState === 'complete') insert();
  else addEventListener('load', insert, { once: true });
}
