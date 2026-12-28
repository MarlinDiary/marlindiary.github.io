/*
 * The Worker in front of the site (wrangler.jsonc). Cloudflare serves every
 * file the build wrote without running it: only an address that matches none
 * of them arrives here, from a browser opening a page as much as from an app
 * (compatibility_flags in wrangler.jsonc).
 *
 * Such an address may belong to another of the account's GitHub Pages sites.
 * GitHub publishes each repository of the account that has Pages turned on at
 * the site's own domain followed by the repository's name: /bite/ and /cue/,
 * the apps' pages, with Bite's update feed among them. Since the site moved to
 * Cloudflare, that domain no longer reaches GitHub, so GitHub knows the site as
 * github.chenyeni.com instead: the repository's Pages settings name it, and a
 * DNS-only record points it at GitHub. The address is asked of GitHub there,
 * and GitHub's answer is passed on at the address the visitor used. An app's
 * pages and its update feed keep the addresses they were published at, and a
 * new repository with Pages turned on is served here with no change to this
 * file.
 *
 * Only when GitHub has nothing either does the visitor get the site's own 404
 * page.
 *
 * Plain JavaScript rather than TypeScript: the Workers runtime's types are not
 * installed here, and this is all the code the Worker has.
 */

const GITHUB = 'https://github.chenyeni.com';
const SITE = 'https://chenyeni.com';

// What a browser or an app sends that changes GitHub's answer.
const FORWARDED = ['accept', 'if-none-match', 'if-modified-since', 'range', 'if-range', 'user-agent'];

// The security headers public/_headers puts on every file of the site, so
// that a page passed on from GitHub carries them too.
const SECURITY = {
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

export default {
  /**
   * @param {Request} request
   * @param {{ ASSETS: { fetch(request: Request): Promise<Response> } }} env
   */
  async fetch(request, env) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return env.ASSETS.fetch(request);

    const url = new URL(request.url);

    const headers = new Headers();
    for (const name of FORWARDED) {
      const value = request.headers.get(name);
      if (value !== null) headers.set(name, value);
    }

    let answer;
    try {
      answer = await fetch(GITHUB + url.pathname + url.search, { method: request.method, headers, redirect: 'manual' });
    } catch {
      return new Response('GitHub could not be reached just now. Please try again in a moment.\n', {
        status: 502,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY },
      });
    }

    // Nothing at GitHub either: handed back, the request gets the site's own
    // 404 page, as any address that matches no file does (not_found_handling
    // in wrangler.jsonc). Browsers are told not to keep it. Under /_astro/ and
    // /live/ they were told to keep it for a year, as they are the files there
    // (public/_headers), and for about a minute after a deploy a new file can
    // be missing: Chrome, having asked for a picture or a font in that minute,
    // never asked for it again, nor did Safari for a font.
    if (answer.status === 404) {
      const missing = await env.ASSETS.fetch(request);
      const page = new Response(missing.body, missing);
      page.headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
      return page;
    }

    const response = new Response(answer.body, answer);
    // GitHub's own redirects, such as /bite to /bite/, name github.chenyeni.com.
    // Here they lead to the same place at this address.
    const location = response.headers.get('Location');
    if (location && /^https?:\/\/github\.chenyeni\.com(?=[/?#]|$)/.test(location)) {
      response.headers.set('Location', SITE + location.replace(/^https?:\/\/github\.chenyeni\.com/, ''));
    }
    for (const [name, value] of Object.entries(SECURITY)) response.headers.set(name, value);
    return response;
  },
};
