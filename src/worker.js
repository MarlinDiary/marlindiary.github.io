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
 * The other addresses that arrive here are under /video/: the clips the paper
 * thumbnails play (Publication.astro). A browser asks for a video a part at a
 * time, and Safari plays one only from a server that answers with just the
 * part asked for (206 Partial Content). Cloudflare's static assets answer
 * every such request with the whole file instead. So the clips are kept under
 * /clips/, and the pages ask for them under /video/, where there is no file:
 * the request comes here, and the file is fetched whole and the part asked
 * for passed on as it arrives. Cloudflare could instead be told to run the
 * Worker first for /video/ (run_worker_first), but then it runs the Worker for
 * no address it was not told of: /bite/ and /cue/ went 404 that way.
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

// Where the thumbnails' clips are asked for, and where they are kept.
const VIDEO = '/video/';
const CLIPS = '/clips/';

/**
 * A clip asked for under /video/, whole or the part a Range header asks for.
 *
 * @param {Request} request
 * @param {URL} url the request's
 * @param {{ ASSETS: { fetch(request: Request): Promise<Response> } }} env
 */
async function video(request, url, env) {
  // Asked for whole, and without the request's conditions: both are dealt
  // with here. Anything but the file itself, such as the 404 page for a name
  // that matches none, goes back as it is.
  const file = await env.ASSETS.fetch(new Request(new URL(CLIPS + url.pathname.slice(VIDEO.length), url)));
  if (file.status !== 200) return file;

  // The tag names these exact bytes, so it is a strong one even if the
  // assets were ever to call it weak: If-Range compares strong tags only.
  const etag = file.headers.get('ETag')?.replace(/^W\//, '') ?? null;
  const headers = new Headers({
    'Content-Type': file.headers.get('Content-Type') ?? 'video/mp4',
    'Accept-Ranges': 'bytes',
    // A day, like the icons in public/_headers. The build does not rename a
    // clip as it does the /_astro/ files, so it cannot be kept for good, and
    // one that changes is given a new name instead (content.config.ts).
    'Cache-Control': 'public, max-age=86400',
    ...SECURITY,
  });
  if (etag) headers.set('ETag', etag);

  // The browser already holds this very file.
  const held = request.headers.get('If-None-Match');
  if (etag && held && held.split(',').some((tag) => tag.trim().replace(/^W\//, '') === etag)) {
    await file.body?.cancel();
    return new Response(null, { status: 304, headers });
  }

  // The file is not read before the answer begins: a clip is up to 5 MB, and
  // the pointer is waiting for its first frames. Only its size is needed, and
  // the assets give it.
  let body = file.body;
  let size = Number(file.headers.get('Content-Length'));
  if (!body || !Number.isSafeInteger(size) || size <= 0) {
    // Never seen: read whole, to learn the size.
    const whole = await file.arrayBuffer();
    size = whole.byteLength;
    body = new Response(whole).body;
  }

  const range = requestedRange(request, etag, size);
  if (range === 'unsatisfiable' || request.method === 'HEAD') await body.cancel();
  if (range === 'unsatisfiable') {
    headers.set('Content-Range', `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  const [first, last] = range ?? [0, size - 1];
  if (range) headers.set('Content-Range', `bytes ${first}-${last}/${size}`);
  const status = range ? 206 : 200;
  if (request.method === 'HEAD') {
    headers.set('Content-Length', String(last - first + 1));
    return new Response(null, { status, headers });
  }
  return new Response(bytes(body, first, last, size), { status, headers });
}

/**
 * The bytes from first to last of a file, passed on as they arrive from the
 * assets, which are read no further than last. FixedLengthStream, a Workers
 * API, gives the answer its Content-Length.
 *
 * @param {ReadableStream<Uint8Array>} body the whole file
 * @param {number} first
 * @param {number} last
 * @param {number} size the file's
 */
function bytes(body, first, last, size) {
  // @ts-ignore: the Workers runtime has it; Node, in the tests, is given one.
  const { readable, writable } = new FixedLengthStream(last - first + 1);
  if (first === 0 && last === size - 1) {
    body.pipeTo(writable).catch(() => {});
    return readable;
  }
  // Where the next piece of the file begins.
  let at = 0;
  const part = new TransformStream({
    transform(chunk, controller) {
      const start = at;
      at += chunk.byteLength;
      if (at > first) controller.enqueue(chunk.subarray(Math.max(0, first - start), Math.min(chunk.byteLength, last + 1 - start)));
      // Done: this stops the reading too.
      if (at > last) controller.terminate();
    },
  });
  // Not awaited: the answer goes out while the bytes still flow, and a
  // visitor who leaves midway ends both.
  body.pipeThrough(part).pipeTo(writable).catch(() => {});
  return readable;
}

/**
 * The bytes a request's Range header asks for, first and last. Null to send
 * the whole file: for no Range, for one sent on condition that the file is
 * unchanged when it has changed (If-Range), and for one that asks for several
 * parts, in another unit or back to front, which a server may simply ignore.
 * 'unsatisfiable' for one that begins past the end of the file.
 *
 * @param {Request} request
 * @param {string | null} etag
 * @param {number} size
 * @returns {[number, number] | null | 'unsatisfiable'}
 */
function requestedRange(request, etag, size) {
  const header = request.headers.get('Range');
  if (!header) return null;
  const ifRange = request.headers.get('If-Range');
  if (ifRange && ifRange.trim() !== etag) return null;

  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || (match[1] === '' && match[2] === '')) return null;
  if (match[1] === '') {
    // The last so many bytes.
    const length = Number(match[2]);
    if (length === 0) return 'unsatisfiable';
    return [Math.max(0, size - length), size - 1];
  }
  const first = Number(match[1]);
  if (match[2] !== '' && Number(match[2]) < first) return null;
  if (first >= size) return 'unsatisfiable';
  return [first, match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1)];
}

export default {
  /**
   * @param {Request} request
   * @param {{ ASSETS: { fetch(request: Request): Promise<Response> } }} env
   */
  async fetch(request, env) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return env.ASSETS.fetch(request);

    const url = new URL(request.url);
    if (url.pathname.startsWith(VIDEO)) return video(request, url, env);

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
    // in wrangler.jsonc).
    if (answer.status === 404) return env.ASSETS.fetch(request);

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
