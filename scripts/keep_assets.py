"""Deploys the /_astro/ files of recent deploys beside this build's own.

Cloudflare serves only the files of the latest deploy, but a browser can show a page
it fetched earlier: fresh for five minutes, then, under stale-while-revalidate, for
up to a week while it fetches the page again behind it (public/_headers). Such a page
asks for the images, fonts and scripts of the deploy it came from. Every file under
/_astro/ is named after its contents, so files from older deploys sit beside this
one's without clashing. Each is kept until it has been out of every deploy for longer
than a page can be held.

Usage: python3 scripts/keep_assets.py <build's _astro dir> <kept dir> [days]

The kept dir travels from deploy to deploy in the Actions cache (deploy.yml). It holds
every file still within the window and a manifest of when each was last deployed.
"""
from __future__ import annotations

import json
import shutil
import sys
import time
from pathlib import Path

MANIFEST = '.last-deployed.json'
DAY = 86400


def files(root: Path) -> set[str]:
    if not root.is_dir():
        return set()
    return {p.relative_to(root).as_posix() for p in root.rglob('*') if p.is_file() and p.name != MANIFEST}


def keep_assets(build: Path, kept: Path, days: float = 8, now: float | None = None) -> tuple[int, int]:
    """Copies kept files still within the window into the build, then rewrites the kept dir.

    Returns how many files the build had of its own and how many it was given."""
    now = time.time() if now is None else now
    try:
        last_deployed: dict[str, float] = json.loads((kept / MANIFEST).read_text())
    except (FileNotFoundError, ValueError):
        last_deployed = {}
    # Files with no date were carried by the one-deploy-back scheme this replaced,
    # so they were live one deploy ago: start their clock now.
    for name in files(kept) - last_deployed.keys():
        last_deployed[name] = now

    own = files(build)
    for name in own:
        last_deployed[name] = now

    given = 0
    for name, when in list(last_deployed.items()):
        if now - when > days * DAY or (name not in own and not (kept / name).is_file()):
            del last_deployed[name]
        elif name not in own:
            target = build / name
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(kept / name, target)
            given += 1

    fresh = kept.with_name(kept.name + '.new')
    shutil.rmtree(fresh, ignore_errors=True)
    fresh.mkdir(parents=True)
    for name in last_deployed:
        target = fresh / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(build / name, target)
    (fresh / MANIFEST).write_text(json.dumps(last_deployed, indent=0, sort_keys=True))
    shutil.rmtree(kept, ignore_errors=True)
    fresh.rename(kept)
    return len(own), given


if __name__ == '__main__':
    build_dir, kept_dir = Path(sys.argv[1]), Path(sys.argv[2])
    window = float(sys.argv[3]) if len(sys.argv) > 3 else 8
    own, given = keep_assets(build_dir, kept_dir, window)
    print(f'This build: {own} files. From earlier deploys, kept for {window:g} days: {given}. '
          f'Deployed under /_astro/: {own + given}.')
