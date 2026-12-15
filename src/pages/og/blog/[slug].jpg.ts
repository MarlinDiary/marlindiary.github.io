import type { APIRoute, GetStaticPaths } from 'astro';
import { getPosts } from '../../../blog';
import { drawShareCard, hasShareCard } from '../../../share-card.mjs';

/*
 * Each post's share card, written at build time to /og/blog/<post>.jpg; the
 * post's page points og:image at it. See src/share-card.mjs for the design.
 */
export const getStaticPaths = (async () => {
  const posts = await getPosts();
  return posts
    .filter((post) => hasShareCard(post.data))
    .map((post) => ({ params: { slug: post.id }, props: { post } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  const card = await drawShareCard({ title: props.post.data.title });
  return new Response(new Uint8Array(card), { headers: { 'Content-Type': 'image/jpeg' } });
};
