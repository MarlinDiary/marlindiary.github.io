import type { AstroIntegration } from 'astro';
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Write the Content-Security-Policy into the build's _headers file.
 *
 * Astro writes its smaller scripts straight into the page — the console
 * greeting, the current-page marker in the nav, the loader for Cloudflare's
 * analytics — so a policy that allowed scripts only from this origin would
 * block them. Each is allowed instead by the SHA-256 hash of its exact text,
 * and that is why the policy cannot be written by hand: edit a script and its
 * hash changes. It is computed here, after every build, from the pages as built.
 *
 * One policy for every page, carrying the hashes of all of them. ClientRouter
 * swaps a page in without loading it afresh, so its scripts run under the
 * policy of whichever page the visit began on; a policy per page would block
 * them.
 *
 * Inline styles are allowed outright. KaTeX and a few components set style
 * attributes, which no hash can allow, and a style cannot run code.
 *
 * public/_headers holds the placeholder the policy replaces. The build fails if
 * it is missing, rather than shipping a site without a policy.
 */
const PLACEHOLDER = '%CSP%';

/** Script types a browser runs. Any other type, such as JSON-LD, is inert data. */
const EXECUTABLE = new Set(['', 'module', 'text/javascript', 'application/javascript']);

const SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;

function policy(hashes: string[]): string {
  return [
    "default-src 'self'",
    // Cloudflare Web Analytics: one of the inline scripts loads its beacon from
    // this host…
    ["script-src 'self'", ...hashes.map((hash) => `'sha256-${hash}'`), 'https://static.cloudflareinsights.com'].join(' '),
    "style-src 'self' 'unsafe-inline'",
    // Some <picture> sources are data: URIs.
    "img-src 'self' data:",
    "font-src 'self'",
    // …and the beacon reports to this one.
    "connect-src 'self' https://cloudflareinsights.com",
    "media-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}

async function walk(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map((entry) => {
      const path = join(dir, entry.name);
      return entry.isDirectory() ? walk(path) : Promise.resolve([path]);
    })
  );
  return files.flat();
}

export default function csp(): AstroIntegration {
  return {
    name: 'csp',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const root = fileURLToPath(dir);

        const hashes = new Set<string>();
        for (const file of await walk(root)) {
          if (extname(file) !== '.html') continue;
          const html = await readFile(file, 'utf8');
          for (const [, attributes, text] of html.matchAll(SCRIPT)) {
            if (/(?:^|\s)src\s*=/i.test(attributes)) continue;
            const type = /(?:^|\s)type\s*=\s*["']?([^"'\s>]*)/i.exec(attributes)?.[1] ?? '';
            if (!EXECUTABLE.has(type.toLowerCase())) continue;
            hashes.add(createHash('sha256').update(text).digest('base64'));
          }
        }

        const path = join(root, '_headers');
        const headers = await readFile(path, 'utf8');
        if (headers.split(PLACEHOLDER).length !== 2) {
          throw new Error(`csp: expected ${PLACEHOLDER} exactly once in _headers`);
        }
        await writeFile(path, headers.replace(PLACEHOLDER, policy([...hashes].sort())));
        logger.info(`Content-Security-Policy written, allowing ${hashes.size} inline scripts`);
      },
    },
  };
}
