import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

/**
 * Publications. One .md file per paper in src/content/publications/.
 *
 * `image` is optional: entries without one fall back to a neutral placeholder
 * so the layout keeps its shape.
 */
const publications = defineCollection({
  loader: glob({ base: './src/content/publications', pattern: '**/*.md' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),

      /** Author ids from src/authors.ts. Array order is byline order. */
      authors: z.array(z.string()).nonempty(),

      /** Venue name, original casing preserved: NeurIPS, SIGGRAPH Asia, arXiv. */
      venue: z.string(),
      year: z.number().int(),
      /** Publication year when it differs from the venue year (e.g. a preprint). */
      publishedYear: z.number().int().optional(),

      /** Honors. Multiple allowed: ['Oral Presentation', 'Best Paper Nominee'] */
      awards: z.array(z.string()).default([]),

      /** One plain-language sentence. A non-expert should understand it. */
      blurb: z.string(),

      /** Thumbnail, kept alongside the .md file. Falls back to a placeholder. */
      image: image().optional(),
      imageAlt: z.string().optional(),
      /**
       * A second still swapped in on hover, kept beside the .md like `image`
       * and optimised the same way. Touch devices never fire hover, so they
       * simply keep showing `image`.
       */
      imageHover: image().optional(),
      /**
       * Where to crop from when the picture is cut to 16:9 on a phone, as a CSS
       * object-position: '50% 70%' keeps the lower part, '50% 25%' the upper.
       * Applies to the hover frame too. Leave it out to crop from the centre.
       */
      imageFocus: z.string().optional(),
      /**
       * A clip played on hover instead, which fades in over the picture once
       * its first frame is ready: one that begins on the picture itself comes
       * in unnoticed. Kept in public/clips/ but asked for under /video/
       * (/video/name.mp4), where no file is, so that the Worker serves it and
       * Safari will play it (src/worker.js). Fetched only when the pointer
       * arrives. A clip that changes takes a new name: browsers keep one for
       * a day.
       *
       * Beside it, and beside each of the clip files below, the same name
       * ending .av1.mp4 and .hevc.mp4 may be kept, which Publication.astro
       * offers first: the same frames from the renderer, encoded with
       * SVT-AV1 (preset 4) and x265 (slow, tagged hvc1) at the highest CRF
       * whose VMAF, against lossless frames, reaches the H.264 file's. A
       * third smaller in all, four fifths on the smoothest clips.
       *
       * Every clip is tagged sRGB with scripts/tag_clips.py, which changes no
       * frame: untagged, Chrome shows it brighter than the picture it fades
       * in over, and the build fails (check_site.py).
       */
      videoHover: z.string().optional(),
      /**
       * The clip's first half backwards, which takes it back to its first
       * frame when the pointer leaves before halfway (Publication.astro).
       * Without it, the clip just fades out. Made from the clip with a
       * keyframe every two seconds, so that the way back starts at once
       * wherever it starts, and at a CRF two above the clip's own:
       *
       *   ffmpeg -i name.mp4 -vf "trim=end_frame=HALF,setpts=PTS-STARTPTS,reverse"
       *     -an -c:v libx264 -preset slow -profile:v high -crf 21 -g 60
       *     -keyint_min 60 -sc_threshold 0 -pix_fmt yuv420p -colorspace bt709
       *     -color_range tv -movflags +faststart name-back.mp4
       *
       * HALF is half the clip's frame count (ffprobe -count_frames).
       */
      videoBack: z.string().optional(),
      /**
       * The clip as phones get it, where the thumbnail spans the screen at
       * 16:9 (below 768px) and a 720px clip shows softer than the picture:
       * the same frames, cropped to the band a phone shows of the picture
       * (imageFocus) and 1080 by 608. Rendered from the animations' own
       * renderer, the times i/30 piped as raw RGBA into ffmpeg with
       *
       *   -vf "crop=1254:706:0:Y,scale=1080:608:in_range=full:out_range=tv:
       *     out_color_matrix=bt709:flags=lanczos+accurate_rnd,format=yuv420p"
       *
       * and the clip's own CRF and keyframe gap, where Y is 548.625 times the
       * vertical imageFocus (0.5 without one), rounded. Browsers that ignore
       * a source's media query get videoHover instead.
       */
      videoHoverPhone: z.string().optional(),
      /**
       * Its way back, as videoBack is to videoHover: the first half rendered
       * backwards, cropped and encoded the same way as videoBack.
       */
      videoBackPhone: z.string().optional(),

      // ── Links: give the shorthand, the template expands the full URL ──
      /** Paper landing page for the title link. Falls back to the arXiv abstract. */
      paper: z.string().url().optional(),
      /** Full project page URL. */
      project: z.string().url().optional(),
      /**
       * Dataset or artefact release. Sits with the project page at the front of
       * the row, ahead of the paper links: for a benchmark paper the data is a
       * primary output, not an appendix to the PDF.
       */
      dataset: z.string().url().optional(),
      /**
       * arXiv id. **Must be quoted**: arxiv: '2301.00010'
       * Unquoted, YAML parses it as a float and drops the trailing zero, which
       * silently breaks the link. Supplying this generates both PDF and arXiv links.
       */
      arxiv: z.string().optional(),
      /** GitHub repository as owner/repo. Expands to a Code link. */
      github: z.string().optional(),
      /** Full URL for a non-arXiv PDF. Overrides the arXiv-derived PDF link. */
      pdf: z.string().url().optional(),
      /**
       * Escape hatch for anything else: Dataset, Video, Poster, BibTeX.
       * `icon` takes any name from src/components/Icon.astro; omit it for the
       * generic globe.
       */
      links: z
        .array(z.object({ label: z.string(), href: z.string(), icon: z.string().optional() }))
        .default([]),

      /** Newest year first; within a year, lower sorts first. */
      order: z.number().default(0),
      draft: z.boolean().default(false),
    }),
});

const blog = defineCollection({
  loader: glob({ base: './src/content/blog', pattern: '**/*.{md,mdx}' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),

    /**
     * When the post was last revised in substance, if it has been. Not shown:
     * it is the post's dateModified in the structured data and its lastmod in
     * the sitemap, which tell a search engine the post is worth fetching again.
     * Leave it out for a post as first written; a typo fixed is not a revision.
     */
    updated: z.coerce.date().optional(),
    description: z.string().optional(),

    /**
     * Topic labels, shown beside the date. Plain text, not links: a tag that
     * goes somewhere needs an archive page behind it, and an archive holding one
     * post is a page that exists to disappoint. Making them clickable later
     * touches nothing already written.
     */
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
  }),
});

export const collections = { publications, blog };
