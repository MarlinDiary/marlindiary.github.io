import type { CollectionEntry } from 'astro:content';

type PublicationData = CollectionEntry<'publications'>['data'];

export interface PublicationLink {
  label: string;
  href: string;
  icon: string;
}

/**
 * The link row for a publication, in the order it is shown.
 *
 * Frontmatter carries shorthand (`arxiv: 2602.20167`) rather than full URLs, so
 * an entry stays short and an id cannot be typed into the wrong shape of link.
 * The order is deliberate: a project page first when there is one, then what
 * the paper released, its code and its dataset (for a paper whose contribution
 * *is* the artifact, that is the thing a reader wants), then the paper itself.
 */
export function publicationLinks(data: PublicationData): PublicationLink[] {
  const { project, dataset, arxiv, github, pdf, links: extra } = data;
  const links: PublicationLink[] = [];

  if (project) links.push({ label: 'Project', href: project, icon: 'link' });
  if (github) links.push({ label: 'Code', href: `https://github.com/${github}`, icon: 'code' });
  if (dataset) links.push({ label: 'Dataset', href: dataset, icon: 'dataset' });
  if (pdf) links.push({ label: 'PDF', href: pdf, icon: 'pdf' });
  else if (arxiv) links.push({ label: 'PDF', href: `https://arxiv.org/pdf/${arxiv}`, icon: 'pdf' });
  if (arxiv) links.push({ label: 'arXiv', href: `https://arxiv.org/abs/${arxiv}`, icon: 'arxiv' });
  links.push(...extra.map((link) => ({ ...link, icon: link.icon ?? 'link' })));

  return links;
}

/** Title links on both pages lead to a paper landing page, not an auxiliary resource. */
export function primaryLink(data: PublicationData): string | undefined {
  return data.paper ?? (data.arxiv ? `https://arxiv.org/abs/${data.arxiv}` : undefined);
}
