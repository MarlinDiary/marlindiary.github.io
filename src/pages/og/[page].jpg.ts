import type { APIRoute, GetStaticPaths } from 'astro';
import { getPosts } from '../../blog';
import { drawShareCard } from '../../share-card.mjs';
import { site } from '../../site';

/*
 * The share cards of the homepage, CV and blog, written at build time to
 * /og/home.jpg, /og/cv.jpg and /og/blog.jpg from `shareCards` in src/site.ts.
 * The blog's is left out while there are no posts, as the blog itself is.
 */
export const getStaticPaths = (async () => {
  const blog = (await getPosts()).length > 0;
  return Object.entries(site.shareCards)
    .filter(([page]) => page !== 'blog' || blog)
    .map(([page, card]) => ({ params: { page }, props: { card } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  const card = await drawShareCard(props.card);
  return new Response(new Uint8Array(card), { headers: { 'Content-Type': 'image/jpeg' } });
};
