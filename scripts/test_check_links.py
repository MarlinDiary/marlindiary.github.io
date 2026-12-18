"""The link check's judgement, without the network: what counts as broken."""
import unittest

from check_links import links, mask, verdict


class Links(unittest.TestCase):
    def test_external_links_only_and_entities_decoded(self):
        page = ('<a href="https://arxiv.org/abs/1">a</a> <a href="/cv/">cv</a>'
                ' <a href="https://chenyeni.com/blog/">b</a>'
                ' <a href="https://example.org/?a=1&amp;b=2">c</a>')
        self.assertEqual(links(page), {'https://arxiv.org/abs/1', 'https://example.org/?a=1&b=2'})


class Verdict(unittest.TestCase):
    def test_success_and_redirects_work(self):
        self.assertEqual(verdict(200, 'https://a.org/', 'https://a.org/'), 'ok')
        self.assertEqual(verdict(301, 'https://a.org/', 'https://b.org/'), 'ok')

    def test_errors_are_broken(self):
        self.assertEqual(verdict(404, 'https://a.org/x', 'https://a.org/x'), 'broken')
        self.assertEqual(verdict(None, 'https://gone.example/', 'https://gone.example/'), 'broken')
        self.assertEqual(verdict(403, 'https://a.org/', 'https://a.org/'), 'broken')

    def test_sites_that_refuse_robots_are_unchecked_not_broken(self):
        self.assertEqual(verdict(999, 'https://www.linkedin.com/in/x/', 'https://www.linkedin.com/in/x/'), 'unchecked')
        # A DOI that resolves to ACM, which then refuses: the DOI itself worked.
        self.assertEqual(verdict(403, 'https://doi.org/10.1145/1', 'https://dl.acm.org/doi/10.1145/1'), 'unchecked')

    def test_sites_that_ignore_github_are_unchecked_not_broken(self):
        self.assertEqual(verdict(403, 'https://x.com/someone', 'https://x.com/someone'), 'unchecked')
        self.assertEqual(verdict(None, 'https://www.eduhk.hk/a', 'https://www.eduhk.hk/a'), 'unchecked')

    def test_a_refusing_site_still_breaks_on_a_missing_page(self):
        self.assertEqual(verdict(404, 'https://dl.acm.org/doi/x', 'https://dl.acm.org/doi/x'), 'broken')
        self.assertEqual(verdict(410, 'https://x.com/gone', 'https://x.com/gone'), 'broken')


class Mask(unittest.TestCase):
    def test_tokens_stay_out_of_reports(self):
        self.assertEqual(mask('https://zenodo.org/records/1?preview=1&token=abc.def'),
                         'https://zenodo.org/records/1?preview=1&token=…')


if __name__ == '__main__':
    unittest.main()
