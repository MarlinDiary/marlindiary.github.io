const trimSlash = (p: string) => p.replace(/\/+$/, '') || '/';

/**
 * Whether the nav item at `href` stands for the page at `pathname`: its own
 * address, or anything filed under it, so a blog post marks Blog. Home is the
 * exception, or it would claim every page on the site.
 *
 * Both sides are compared without a trailing slash: the nav writes /cv/, and a
 * page may know itself as /cv or /cv/.
 *
 * Shared by the layout, which marks the page it renders, and by the nav script,
 * which marks the page a click is on its way to before it arrives, so the two
 * can never disagree about which item a page belongs to.
 */
export function isCurrentPage(href: string, pathname: string): boolean {
  const target = trimSlash(href);
  const path = trimSlash(pathname);
  return target === '/' ? path === '/' : path === target || path.startsWith(`${target}/`);
}
