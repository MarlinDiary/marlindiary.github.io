"""Mutation tests: prove the release checks reject broken output."""
import hashlib
import tempfile
import unittest
from pathlib import Path

from check_site import check_site


class SiteChecks(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.html = '''<!doctype html><html><head><title>Example</title>
<meta name="description" content="Example profile">
<link rel="canonical" href="https://example.com/">
<link rel="describedby" href="/llms.txt"></head>
<body><h1 id="name">Example</h1><a href="#name">Name</a></body></html>'''
        self.write('index.html', self.html)
        self.write('CNAME', 'example.com')
        self.write('llms.txt', '# Example\n')
        self.write('sitemap-0.xml', '<urlset><url><loc>https://example.com/</loc></url></urlset>')
        self.write('rss.xml', '<rss><channel/></rss>')

    def write(self, path, text):
        (self.root / path).write_text(text)

    def reject(self, change, message):
        self.write('index.html', change)
        errors, _ = check_site(self.root)
        self.assertTrue(any(message in error for error in errors), errors)

    def test_valid_site(self):
        self.assertEqual(check_site(self.root), ([], 1))

    def test_verification_file_is_not_a_page(self):
        self.write('ownership.html', 'public-verification-value')
        self.assertEqual(check_site(self.root), ([], 1))

    def live(self, engine, hover):
        (self.root / 'live').mkdir(exist_ok=True)
        self.write('live/engine.js', 'engine')
        self.write('live/hover.js', 'hover')
        loader = ('<script>const v={"engine.js":"%s","hover.js":"%s"};s.src=`/live/engine.js?v=${v["engine.js"]}`;'
                  'h.src=`/live/hover.js?v=${v["hover.js"]}`</script></body>') % (engine, hover)
        return self.html.replace('</body>', loader)

    def test_live_paintings_at_their_versions(self):
        version = lambda text: hashlib.sha256(text.encode()).hexdigest()[:12]
        self.write('index.html', self.live(version('engine'), version('hover')))
        self.assertEqual(check_site(self.root), ([], 1))

    def test_live_painting_at_an_old_version(self):
        version = lambda text: hashlib.sha256(text.encode()).hexdigest()[:12]
        self.reject(self.live(version('engine'), 'abcdef123456'), '/live/hover.js is not asked for at its version')

    def test_live_paintings_without_versions(self):
        self.live('', '')
        self.reject(self.html.replace('</body>', '<script>s.src="/live/engine.js"</script></body>'), 'without a version')

    def test_media_query_older_browsers_cannot_read(self):
        style = '<style>@media screen and (%s){h1{margin:0}}</style></head>'
        self.reject(self.html.replace('</head>', style % 'width<=767px'), 'older browsers')
        self.reject(self.html.replace('</head>', style % '768px<=width<=879px'), 'older browsers')
        # A post may write about them.
        post = self.html.replace('</body>', '<p>The <code>@media</code> rule</p></body>')
        self.write('index.html', post.replace('</head>', style % 'max-width:767px'))
        self.assertEqual(check_site(self.root), ([], 1))

    def test_missing_description(self):
        self.reject(self.html.replace('name="description"', 'name="other"'), 'description')

    def test_wrong_canonical(self):
        self.reject(self.html.replace('href="https://example.com/"', 'href="https://other.com/"'), 'canonical')

    def test_missing_target(self):
        self.reject(self.html.replace('href="#name"', 'href="/missing/"'), 'missing local target')

    def test_missing_fragment(self):
        self.reject(self.html.replace('href="#name"', 'href="#missing"'), 'missing fragment')

    def test_missing_share_image(self):
        tags = ('<meta property="og:image" content="https://example.com/og/missing.jpg">'
                '<meta name="twitter:image" content="https://example.com/og/missing.jpg"></head>')
        self.reject(self.html.replace('</head>', tags), 'share image is not a file')

    def test_share_images_differ(self):
        self.write('og.jpg', '')
        tags = ('<meta property="og:image" content="https://example.com/og.jpg">'
                '<meta name="twitter:image" content="https://example.com/other.jpg"></head>')
        self.reject(self.html.replace('</head>', tags), 'twitter:image differ')

    def test_duplicate_id(self):
        self.reject(self.html.replace('<a href=', '<a id="name" href='), 'duplicate id')

    def test_invalid_jsonld(self):
        self.reject(self.html.replace('</head>', '<script type="application/ld+json">{</script></head>'), 'invalid JSON-LD')

    def test_unlinked_author(self):
        schema = '{"@context":"https://schema.org","author":{"url":"https://example.com/"}}'
        self.reject(self.html.replace('</head>', f'<script type="application/ld+json">{schema}</script></head>'), 'author identity')

    def test_hidden_membership(self):
        schema = '{"@context":"https://schema.org","@type":"Person","@id":"https://example.com/#person","memberOf":{"name":"Lab"}}'
        self.reject(self.html.replace('</head>', f'<script type="application/ld+json">{schema}</script></head>'), 'membership absent')

    def test_paper_missing_from_llms(self):
        schema = '{"@context":"https://schema.org","@type":"ScholarlyArticle","headline":"Paper","url":"https://doi.org/example"}'
        self.reject(self.html.replace('</head>', f'<script type="application/ld+json">{schema}</script></head>'), 'paper missing')

    def test_paper_without_address_needs_only_its_title_in_llms(self):
        schema = '{"@context":"https://schema.org","@type":"ScholarlyArticle","headline":"Paper"}'
        self.write('index.html', self.html.replace('</head>', f'<script type="application/ld+json">{schema}</script></head>'))
        self.write('llms.txt', '# Example\n- Paper: Under review 2026.\n')
        self.assertEqual(check_site(self.root), ([], 1))
        self.write('llms.txt', '# Example\n')
        errors, _ = check_site(self.root)
        self.assertTrue(any('paper missing' in error for error in errors), errors)

    def test_draft_published(self):
        source = self.root / 'source'
        source.mkdir()
        (source / 'hello.md').write_text('---\ntitle: Example\ndraft: true\n---\nText')
        page = self.root / 'blog' / 'hello'
        page.mkdir(parents=True)
        (page / 'index.html').write_text(self.html.replace('href="https://example.com/"', 'href="https://example.com/blog/hello/"'))
        self.assertTrue(any('Draft published' in e for e in check_site(self.root, source)[0]))

    def test_noindex_sitemap_entry(self):
        self.reject(self.html.replace('</head>', '<meta name="robots" content="noindex, follow"></head>'), 'Sitemap differs')

    def test_malformed_sitemap(self):
        self.write('sitemap-0.xml', '<urlset>')
        self.assertTrue(any('invalid XML' in e for e in check_site(self.root)[0]))

    def test_bad_rss_link(self):
        self.write('rss.xml', '<rss><channel><item><link>https://example.com/missing/</link></item></channel></rss>')
        self.assertTrue(any('RSS references' in e for e in check_site(self.root)[0]))


if __name__ == '__main__':
    unittest.main()
