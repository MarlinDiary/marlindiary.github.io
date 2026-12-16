# marlindiary.github.io

Personal academic homepage. Astro, fully static, deployed to
<https://chenyeni.com> by GitHub Actions on every push to `main`.

## Local development

Requires Node 22.23.4 or newer.

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # output in dist/
```

## Where to change things

| To change | Edit |
| --- | --- |
| Name, greeting, bio, links | `src/site.ts` |
| Share cards | `shareCards` in `src/site.ts`, and `src/assets/drawn-portrait.png` for the homepage's; a post's card takes its title |
| Site icon | `public/favicon-32.png` and `favicon-192.png`, then `npm run generate:favicon` (favicon.ico and the 512px app icon) and `npm run generate:console-art`; `apple-touch-icon.png` is separate |
| Browser console greeting | `consoleGreeting` in `src/site.ts` |
| Avatar | drop `avatar.jpg` into `src/assets/` (picked up automatically) |
| Avatar hover frame | drop `avatar-hover.jpg` alongside it (optional) |
| Collaborators | `src/authors.ts` |
| Publications | add a `.md` under `src/content/publications/` |
| CV | `role` and `sections` in `src/cv.ts` |
| Blog posts | add a `.md` under `src/content/blog/`; the Blog tab, the `/blog/` page and the RSS links appear with the first one |
| Type sizes, greys, spacing | the CSS variables at the top of `src/styles/global.css` |

## Share cards

Every page has a 1200×630 share card, the picture a link shows in a chat or a
feed, used by both Open Graph and X. `npm run build` draws them into `/og/` with
`src/share-card.mjs`, from the site's own fonts, so there is nothing to
regenerate by hand. The CV, blog and post cards are the page's title alone,
centred: a post's own title, or what `shareCards` in `src/site.ts` gives the CV
and blog. The homepage's has the drawn portrait, `src/assets/drawn-portrait.png`,
standing in the bottom-left corner, with the name and a line under it to its
right; the drawing's flat grey ground is taken out as the card is drawn, so a
new drawing needs the same: one flat colour around the figure. Layout is in
`src/share-card.mjs`.

## Adding a publication

Register each author once in `src/authors.ts`, then reference them by id.
Create a `.md` under `src/content/publications/`:

```yaml
---
title: Paper title
authors: [me, zhangsan, lisi]   # ids from src/authors.ts, in byline order
venue: NeurIPS                  # original casing preserved
year: 2026
awards: [Oral Presentation]     # optional, several allowed
blurb: One plain sentence saying what the paper does.
project: https://...            # optional
dataset: https://...            # optional, sits at the front of the row
arxiv: '2601.00010'             # optional, generates both PDF and arXiv links
github: owner/repo              # optional, generates the Code link
image: ./thumb.jpg              # optional, falls back to a placeholder
imageHover: ./thumb-hover.jpg   # optional, a second still shown on hover
videoHover: /video/name.mp4     # optional, a clip played on hover instead
videoBack: /video/name-back.mp4 # optional, the clip's first half backwards
videoHoverPhone: /video/name-phone.mp4     # optional, the clip as phones get it
videoBackPhone: /video/name-phone-back.mp4 # optional, and its way back
links:                          # anything else: Video, Poster, BibTeX
  - { label: Video, href: 'https://...' }
---
```

**`arxiv` must be quoted.** Unquoted, YAML reads `2301.00010` as a float and
drops the trailing zero, silently breaking the link. The schema requires a
string, so a bare number fails the build.

Referencing an unregistered author id **also fails the build**, naming the file
at fault, rather than quietly dropping a co-author from the page.

Thumbnails are optimised at build time by `astro:assets` (WebP/AVIF, correct
dimensions), and so is `imageHover`. `videoHover` plays while the pointer is
over the thumbnail, or a finger holds it; it is kept in `public/clips/`, named
under `/video/` (see Hosting), and fetched only then. When the pointer leaves,
the clip goes back to its first frame the shorter way: before halfway it plays
`videoBack`, after halfway on to the end of the loop, both at two and a half
times the speed. Its first frame is the picture itself, so that it fades in
unseen. Phones, where the thumbnail spans the screen at 16:9, get
`videoHoverPhone` and `videoBackPhone` instead: the same frames cropped to what
the phone shows, 1080 wide, where a 720px clip would be softer than the
picture. Each clip may also be kept in AV1 and HEVC beside it
(`name.av1.mp4`, `name.hevc.mp4`), at no lower quality and a third smaller in
all, which browsers that play them take instead. Every clip is tagged sRGB
(`scripts/tag_clips.py`, which changes no frame), or Chrome shows it brighter
than the picture it fades in over; the build checks. With a clip, `imageHover`
is shown only to visitors who ask for less motion, who never see the clip.
`src/content.config.ts` says how `videoBack`, the phone versions and the other
encodings are made.

## Writing a post

Frontmatter needs `title` and `date`; `description` is optional and is used for
the list page and the RSS feed. `draft: true` keeps a post out of the build.

Math is written as `$inline$` or `$$display$$` and rendered to HTML at build
time by KaTeX, so pages ship no formula JavaScript and nothing reflows after
load. The stylesheet is linked only on posts that actually contain math, which
is detected from the source — no frontmatter flag to remember.

## Feed

RSS is generated at `/rss.xml` and advertised from every page via
`<link rel="alternate">`.

## Design conventions

- **Greyscale only**, no accent colour. Hierarchy comes from size, weight and
  grey value alone. Every colour is a token in `src/styles/global.css`; nothing
  is hardcoded at a call site.
- **No `text-transform`.** `arXiv`, `NeurIPS` and `PhD` must keep their casing.
- **18px root size.** Every dimension is in rem, so 1.5rem = 27px, 2rem = 36px,
  4rem = 72px. Changing the root rescales the whole site proportionally.
- **Two widths.** `--measure` (53rem) frames the page and holds the layouts that
  need the room — the publication list and the CV. Running prose is capped
  separately and much narrower.
- **Icons come from three sets**, split by what they represent: Heroicons for
  generic glyphs, Academicons for academic brands (Scholar, arXiv, ORCID),
  Simple Icons for everything else. All inlined at build time — no icon font,
  no CDN. Add or remap names in `src/components/Icon.astro`.
- **The CV runs its own rhythm.** Tighter leading and smaller type than the rest
  of the site, because it is scanned rather than read.

## Hosting

Cloudflare serves the site. On every push to `main`,
`.github/workflows/deploy.yml` builds it and deploys `dist/` as the static
assets of the Worker `chenyeni` (`wrangler.jsonc`). It needs the repository
secret `CLOUDFLARE_API_TOKEN`. Pages stay fresh in browsers for five minutes,
and a held page is still shown at once for a week while the browser fetches it
again (`public/_headers`). So each deploy also carries the `/_astro/` files of
the deploys of the last eight days, kept in the Actions cache by
`scripts/keep_assets.py`: a page held from an earlier deploy still finds its
images, fonts and scripts. Once a deploy is live,
`scripts/indexnow.py` tells Bing and the other IndexNow engines which pages it
changed. `public/92ac3c2989f38de4fdc2baec31d6a1f7.txt` is the key that proves
those notices come from this site: it is meant to be public, and deleting it
makes every notice fail.

The clips go through the Worker as well. Safari plays a video only from a
server that can send part of a file, and the static assets always send all of
it. So the clips are kept in `public/clips/` and the pages ask for them under
`/video/`, where there is no file: the Worker takes those requests, fetches the
clip from `/clips/` and sends the part asked for (`src/worker.js`, tested by
`scripts/test_worker.py`). Do not route `/video/` to the Worker with
`run_worker_first` instead: given a list of addresses, Cloudflare then stops
sending the Worker any other address with no file, and `/bite/` and `/cue/` go
404.

GitHub Pages stays on for this repository, under the domain
`github.chenyeni.com` (a DNS-only record points it at GitHub). It has two jobs:

- **The account's other Pages sites.** GitHub publishes each of the account's
  repositories that has Pages turned on at this domain followed by the
  repository's name: the apps' pages, at `/bite/` and `/cue/`. For any address
  the site has no file for, the Worker (`src/worker.js`) asks GitHub there, so
  those pages keep their chenyeni.com addresses. A new repository with Pages
  turned on is served at `chenyeni.com/<repository>/` with no change here.
- **The old address.** `marlindiary.github.io` sends its visitors to this
  domain. What is published there is `github-pages/`: two small pages that
  send them on to the same address at chenyeni.com.
  `.github/workflows/github-pages.yml` publishes it.

Turning Pages off, or pointing its domain back at chenyeni.com, would take the
apps' pages and Bite's update feed offline.
