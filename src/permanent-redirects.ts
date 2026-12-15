import type { AstroIntegration } from 'astro';
import { readdir, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Permanent redirects to each page's own address.
 *
 * Every page is built as a folder holding an index.html (cv/index.html), so its
 * address ends in a slash: /cv/. Cloudflare already sends /cv and
 * /cv/index.html there, but with a 307, a temporary redirect, and its
 * trailing-slash handling has no setting for the status. A search engine reads
 * a temporary redirect as "the page is here for now" and may keep the address
 * it was given; a 301 says the page lives at the new one for good.
 *
 * So the build writes a `_redirects` file, which Cloudflare reads and does not
 * serve, with a 301 for each page from its address without the slash and from
 * its index.html. Those rules run before Cloudflare looks for a file, so they
 * take the place of the 307s; the trailing-slash handling in wrangler.jsonc
 * still covers anything they miss. Written from the finished build, so a new
 * post gets its rules without anyone having to add them.
 */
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

export default function permanentRedirects(): AstroIntegration {
  return {
    name: 'permanent-redirects',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const root = fileURLToPath(dir);
        const rules: string[] = [];
        for (const file of await walk(root)) {
          if (!file.endsWith(`${sep}index.html`)) continue;
          const index = '/' + relative(root, file).split(sep).join('/');
          const page = index.slice(0, -'index.html'.length);
          if (page !== '/') rules.push(`${page.slice(0, -1)} ${page} 301`);
          rules.push(`${index} ${page} 301`);
        }
        rules.sort();

        await writeFile(
          join(root, '_redirects'),
          '# Written by src/permanent-redirects.ts at build time.\n' + rules.join('\n') + '\n'
        );
        logger.info(`Wrote ${rules.length} permanent redirects to _redirects`);
      },
    },
  };
}
