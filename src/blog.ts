import { getCollection } from 'astro:content';

/**
 * The posts the site publishes, newest first: every file in src/content/blog
 * not marked `draft`.
 *
 * One rule for everything that shows the blog: the post pages, the index, the
 * feed, llms.txt and the layout. While this returns nothing, there is no blog
 * to show: no /blog/ page, no Blog tab, no feed link. The first post brings
 * all of them back without anything else to change.
 */
export async function getPosts() {
  return (await getCollection('blog', ({ data }) => !data.draft)).sort(
    (a, b) => b.data.date.valueOf() - a.data.date.valueOf()
  );
}
