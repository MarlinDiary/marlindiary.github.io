import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * When each post last changed, for the sitemap's <lastmod>, keyed by the
 * post's address. Read straight from the posts' frontmatter, because the
 * config that asks for it is loaded before Astro's content collections exist.
 *
 * A post's `updated` when it has one, otherwise its `date`: the same two fields
 * its structured data uses (src/pages/blog/[...slug].astro). The blog's own
 * page takes its newest post's. The homepage and CV carry no lastmod, because
 * nothing records when they last changed in substance, and a date that moved
 * with every deploy would teach a search engine to ignore the field.
 */
export function postDates(site: string, dir = 'src/content/blog'): Map<string, Date> {
  const dates = new Map<string, Date>();
  let newest: Date | undefined;
  const walk = (folder: string): string[] =>
    readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory()
        ? walk(join(folder, entry.name))
        : /\.mdx?$/.test(entry.name)
          ? [join(folder, entry.name)]
          : []
    );
  for (const file of walk(dir)) {
    const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(file, 'utf8'))?.[1] ?? '';
    const field = (name: string) =>
      new RegExp(`^${name}:\\s*['"]?([^'"\\n]+?)['"]?\\s*$`, 'm').exec(front)?.[1];
    if (field('draft') === 'true') continue;
    const value = field('updated') ?? field('date');
    const date = value ? new Date(value) : undefined;
    if (!date || Number.isNaN(date.valueOf())) continue;
    const id = relative(dir, file).replace(/\.mdx?$/, '');
    dates.set(new URL(`/blog/${id}/`, site).href, date);
    if (!newest || date > newest) newest = date;
  }
  if (newest) dates.set(new URL('/blog/', site).href, newest);
  return dates;
}
