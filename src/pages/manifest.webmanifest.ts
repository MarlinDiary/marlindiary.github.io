import type { APIRoute } from 'astro';
import { site } from '../site';

/*
 * The web app manifest: what a phone needs to keep the site on its home screen
 * as an app of its own, opening without the browser's toolbars, under the
 * name below rather than whichever page title was showing when it was added.
 *
 * Chrome on Android installs a site only when the manifest lists a 192px and a
 * 512px icon. Both are the transparent drawing from public/; the 512 is made
 * from the 192 by scripts/generate-favicon.mjs. iOS takes its icon from the
 * apple-touch-icon link instead, which is why that one is opaque.
 *
 * The colours are the light page's. A manifest cannot vary them by colour
 * scheme; the theme-color tags in Base.astro do that for the browser chrome,
 * and this background only shows for the moment the app takes to open.
 */
export const GET: APIRoute = () =>
  new Response(
    JSON.stringify({
      id: '/',
      name: site.name,
      short_name: site.name,
      description: site.description,
      lang: 'en',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      background_color: '#fdfdfd',
      theme_color: '#fdfdfd',
      icons: [
        { src: '/favicon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      ],
    }),
    { headers: { 'Content-Type': 'application/manifest+json' } }
  );
