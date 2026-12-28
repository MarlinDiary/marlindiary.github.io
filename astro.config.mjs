import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import { unified } from '@astrojs/markdown-remark';
import sitemap from '@astrojs/sitemap';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeExternalLinks from 'rehype-external-links';
import pruneOriginals from './src/prune-originals';
import permanentRedirects from './src/permanent-redirects';
import { postDates } from './src/sitemap-lastmod';

const SITE = 'https://chenyeni.com';
const lastmods = postDates(SITE);

/*
 * The live paintings' files in public/live are asked for with a version, the
 * start of a hash of what each holds: Publication.astro asks for the engine and
 * hover.js so, and hands the engine the versions of the scenes and art. A file
 * that changes is then fetched again by every browser once it is deployed, and
 * one that does not can be kept for a year (public/_headers).
 */
const liveDir = new URL('./public/live/', import.meta.url);
const liveVersions = Object.fromEntries(
  [
    'engine.js',
    'hover.js',
    ...['scenes', 'art'].flatMap((dir) =>
      readdirSync(new URL(`${dir}/`, liveDir))
        .filter((name) => name.endsWith('.js'))
        .sort()
        .map((name) => `${dir}/${name}`)
    ),
  ].map((file) => [file, createHash('sha256').update(readFileSync(new URL(file, liveDir))).digest('hex').slice(0, 12)])
);

const codeThemeLight = JSON.parse(
  readFileSync(new URL('./src/code-theme-light.json', import.meta.url), 'utf8')
);
const codeThemeDark = JSON.parse(
  readFileSync(new URL('./src/code-theme-dark.json', import.meta.url), 'utf8')
);

export default defineConfig({
  site: SITE,
  integrations: [
    // Each post with the date it last changed (src/sitemap-lastmod.ts); the
    // other pages go out without one.
    sitemap({
      serialize(item) {
        const lastmod = lastmods.get(item.url);
        return lastmod ? { ...item, lastmod: lastmod.toISOString() } : item;
      },
    }),
    pruneOriginals(),
    permanentRedirects(),
  ],
  /*
   * Every page carries its styles in its own <head> instead of linking them.
   * They are small (about 5 KB compressed per page), and a linked stylesheet
   * has to arrive before anything can be drawn: on a first visit that was a
   * second round trip after the page itself, the one wait the browser could
   * not overlap with anything.
   */
  build: { inlineStylesheets: 'always' },
  // What ClientRouter switches on by itself (every link prefetched on hover),
  // spelled out so that a script may import astro:prefetch: Base.astro
  // prefetches the nav once the page has loaded.
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  vite: {
    // The oldest browsers the styles are written out for. Left to itself the
    // build shortens `(max-width: 767px)` to `(width<=767px)`, which Safari
    // before 16.4 and Chrome before 104 do not know: an iPhone that stops at
    // iOS 15 (the 6s, the 7, the first SE) got the desktop's rows and type
    // sizes on its small screen. This also adds back the prefixed forms Safari
    // still needs.
    build: { cssTarget: ['safari15', 'ios15', 'chrome99', 'firefox102'] },
    define: { __LIVE_VERSIONS__: JSON.stringify(liveVersions) },
  },
  markdown: {
    // Astro 7 defaults to Sätteri, which has no math support, so the pipeline
    // is switched back to remark/rehype. Math is rendered to HTML at build
    // time by KaTeX: pages ship no formula JavaScript and nothing reflows
    // after load. Write $inline$ or $$display$$ in a post; the stylesheet is
    // linked only on posts that actually contain math.
    //
    // The markup and the stylesheet have to come from one KaTeX version.
    // rehype-katex asks for its own older KaTeX, so package.json overrides it
    // with the `katex` dependency, and scripts/sync-katex.mjs copies that same
    // version's katex.min.css and fonts into public/katex before every build,
    // so an upgrade of `katex` needs nothing else done by hand.
    processor: unified({
      remarkPlugins: [remarkMath],
      rehypePlugins: [
        rehypeKatex,
        // Same rule as src/links.ts, for anchors written in Markdown.
        [rehypeExternalLinks, { target: '_blank', rel: ['noopener', 'noreferrer'] }],
      ],
    }),
    /*
     * A pair of themes derived from Vitesse rather than used as shipped.
     *
     * Vitesse was the most restrained of the light themes measured — 30%
     * average saturation, nothing above 59%, where github-light averages 61%
     * and reaches a fully saturated red. But no stock theme clears 4.5:1 for
     * every token against this site's code background: they all dim comments,
     * which is what makes them syntax themes, and a comment is still text.
     * Vitesse bottomed out at 2.18:1. The one theme that did pass,
     * github-light-high-contrast, averages 66% saturation with three tokens
     * above 94% — on a page whose only other colour is inside a photograph,
     * the loudest thing on the screen.
     *
     * So each colour was walked toward its scheme's extreme, hue and
     * saturation intact, until it cleared 4.6:1 on `--fill` (#f2f2f2 light,
     * #232327 dark). 31 colours moved in the light theme and 12 in the dark;
     * the result measures 4.64:1 and 4.66:1 at worst, at 43% and 41% average
     * saturation. Regenerating means repeating that walk against whatever
     * `--fill` becomes.
     *
     * `defaultColor: false` makes Shiki write both themes as custom properties
     * on each token instead of baking one in, so the prose styles can pick with
     * a media query — and the block's own surface stays the site's `--fill`.
     */
    shikiConfig: {
      themes: { light: codeThemeLight, dark: codeThemeDark },
      defaultColor: false,
      wrap: true,
    },
  },
});
