"""Tells search engines which pages a deploy changed, through IndexNow.

IndexNow is a notice shared by Bing, Yandex, Naver, Seznam and Yep: one
request names the addresses that changed, and the engines come to fetch them.
Bing's index feeds ChatGPT search, Copilot and DuckDuckGo, so this is the
soonest a new post or an edited page reaches them. Google takes no part; it
finds changes through the sitemap on its own schedule.

The key below is not a secret. IndexNow checks that a notice comes from the
site's owner by fetching public/<key>.txt from the site itself.

    python3 scripts/indexnow.py changed dist   # before the deploy
    python3 scripts/indexnow.py submit         # after it

`changed` compares each page in the built sitemap with the one live now, and
writes the addresses that differ to indexnow-urls.txt. The footer's "Updated"
timestamp is ignored, since it moves with every commit. `submit` sends that
list, or nothing when it is empty. Neither can fail the deploy: a notice that
goes missing only means the engines see the change on their next crawl.
"""

from __future__ import annotations

import json
import re
import sys
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

HOST = 'chenyeni.com'
KEY = '92ac3c2989f38de4fdc2baec31d6a1f7'
ENDPOINT = 'https://api.indexnow.org/indexnow'
LIST = Path('indexnow-urls.txt')
AGENT = 'chenyeni-deploy (+https://chenyeni.com)'


def normalise(html: str) -> str:
    """The page without the footer's timestamp, which changes with every commit."""
    return re.sub(r'(Updated <time datetime=")[^"]*(")', r'\1\2', html)


def live(url: str) -> str | None:
    request = urllib.request.Request(url, headers={'User-Agent': AGENT})
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            return response.read().decode('utf-8')
    except (urllib.error.URLError, TimeoutError, UnicodeDecodeError):
        return None


def changed(dist: Path) -> list[str]:
    urls = []
    for sitemap in sorted(dist.glob('sitemap-*.xml')):
        root = ET.parse(sitemap).getroot()
        if root.tag.endswith('urlset'):
            urls += [loc.text for loc in root.iter('{http://www.sitemaps.org/schemas/sitemap/0.9}loc')]
    differ = []
    for url in urls:
        path = url.split(HOST, 1)[1]
        built = (dist / path.lstrip('/') / 'index.html').read_text(encoding='utf-8')
        now = live(url)
        if now is None or normalise(now) != normalise(built):
            differ.append(url)
    return differ


def submit(urls: list[str]) -> None:
    body = json.dumps({
        'host': HOST,
        'key': KEY,
        'keyLocation': f'https://{HOST}/{KEY}.txt',
        'urlList': urls,
    }).encode('utf-8')
    request = urllib.request.Request(ENDPOINT, data=body, method='POST', headers={
        'Content-Type': 'application/json; charset=utf-8',
        'User-Agent': AGENT,
    })
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            print(f'IndexNow: {response.status} for {len(urls)} address(es)')
    except urllib.error.HTTPError as exc:
        print(f'IndexNow: {exc.code} {exc.reason}: {exc.read().decode("utf-8", "replace")[:300]}')
    except (urllib.error.URLError, TimeoutError) as exc:
        print(f'IndexNow: not sent ({exc})')


def main() -> None:
    command = sys.argv[1] if len(sys.argv) > 1 else ''
    if command == 'changed':
        urls = changed(Path(sys.argv[2] if len(sys.argv) > 2 else 'dist'))
        LIST.write_text(''.join(f'{u}\n' for u in urls), encoding='utf-8')
        print(f'{len(urls)} page(s) differ from the live site:' + ''.join(f'\n  {u}' for u in urls))
    elif command == 'submit':
        urls = LIST.read_text(encoding='utf-8').split() if LIST.exists() else []
        if urls:
            submit(urls)
        else:
            print('No page changed; nothing sent.')
    else:
        sys.exit('usage: indexnow.py changed <dist> | submit')


if __name__ == '__main__':
    main()
