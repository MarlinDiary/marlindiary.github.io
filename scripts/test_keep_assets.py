"""Deploys in sequence: recent files stay deployed, files past the window go."""
import tempfile
import unittest
from pathlib import Path

from keep_assets import DAY, MANIFEST, keep_assets


class KeepAssets(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.kept = self.root / 'kept'

    def deploy(self, names, now):
        """Builds a fresh _astro dir holding `names`, runs the step, and returns what it deploys."""
        build = self.root / f'build-{now}'
        build.mkdir()
        for name in names:
            (build / name).write_text(name)
        keep_assets(build, self.kept, days=8, now=now)
        return {p.name for p in build.iterdir()}

    def test_first_deploy_keeps_its_own_files(self):
        self.assertEqual(self.deploy({'a.js', 'p.webp'}, now=0), {'a.js', 'p.webp'})
        self.assertTrue((self.kept / 'a.js').is_file())

    def test_files_from_earlier_deploys_stay_within_the_window(self):
        self.deploy({'a.js', 'p.webp'}, now=0)
        self.deploy({'b.js', 'p.webp'}, now=DAY)
        self.assertEqual(self.deploy({'c.js', 'p.webp'}, now=2 * DAY), {'a.js', 'b.js', 'c.js', 'p.webp'})

    def test_files_out_of_every_deploy_for_longer_than_the_window_go(self):
        self.deploy({'a.js'}, now=0)
        self.deploy({'b.js'}, now=DAY)
        self.assertEqual(self.deploy({'c.js'}, now=8.5 * DAY), {'b.js', 'c.js'})
        self.assertFalse((self.kept / 'a.js').exists())

    def test_a_file_deployed_again_restarts_its_clock(self):
        self.deploy({'a.js'}, now=0)
        self.deploy({'a.js'}, now=7 * DAY)
        self.assertEqual(self.deploy({'b.js'}, now=14 * DAY), {'a.js', 'b.js'})

    def test_a_kept_dir_from_before_the_manifest_is_carried(self):
        self.kept.mkdir()
        (self.kept / 'old.js').write_text('old')
        self.assertEqual(self.deploy({'a.js'}, now=0), {'a.js', 'old.js'})

    def test_the_manifest_is_never_deployed(self):
        self.deploy({'a.js'}, now=0)
        self.assertNotIn(MANIFEST, self.deploy({'b.js'}, now=DAY))
        self.assertTrue((self.kept / MANIFEST).is_file())


if __name__ == '__main__':
    unittest.main()
