"""Finds the external links on chenyeni.com that no longer work.

.github/workflows/links.yml runs this once a month. It opens an issue naming
the broken links and the pages they are on, and closes the issue once they
all work again. It checks the live site rather than a build: the links a
visitor would follow.

    python3 scripts/check_links.py                    # report on stdout
    python3 scripts/check_links.py --markdown out.md  # and the issue's text

Exits 0 when every link works, 1 when some are broken, and 2 when the site
itself could not be read.

A link is broken when its address answers with an error twice, a minute
apart, or not at all. Some sites turn away automated requests whatever the
address, or don't answer GitHub's servers at all: ACM's Digital Library,
LinkedIn, Google Scholar, X, and the Education University of Hong Kong. Only a
404 or 410 from them means anything, so their other failures are listed as
unchecked, not broken.
"""

from __future__ import annotations

import html
import re
import sys
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlsplit

SITE = 'https://chenyeni.com'
AGENT = 'chenyeni-links (+https://chenyeni.com)'
# Hosts that refuse automated requests, or don't answer GitHub's runners: seen
# from a GitHub runner on 2026-12-18, x.com answered 403 and www.eduhk.hk
# nothing, while both open normally in a browser.
REFUSE = {'dl.acm.org', 'www.linkedin.com', 'linkedin.com', 'scholar.google.com',
          'x.com', 'twitter.com', 'www.eduhk.hk'}
SITEMAP = '{http://www.sitemaps.org/schemas/sitemap/0.9}'


def fetch(url: str) -> tuple[int | None, str]:
    """The status a GET ends on after redirects, and the address it ended at."""
    request = urllib.request.Request(url, headers={'User-Agent': AGENT, 'Accept': 'text/html,*/*;q=0.8'})
    try:
        with urllib.request.urlopen(request, timeout=25) as response:
            return response.status, response.geturl()
    except urllib.error.HTTPError as error:
        return error.code, error.geturl() or url
    except (urllib.error.URLError, TimeoutError, ConnectionError, OSError):
        return None, url


def read(url: str) -> str:
    request = urllib.request.Request(url, headers={'User-Agent': AGENT})
    with urllib.request.urlopen(request, timeout=25) as response:
        return response.read().decode('utf-8')


def pages() -> list[str]:
    """Every page the sitemap lists."""
    index = ET.fromstring(read(f'{SITE}/sitemap-index.xml'))
    found = []
    for sitemap in index.iter(f'{SITEMAP}loc'):
        found += [loc.text for loc in ET.fromstring(read(sitemap.text)).iter(f'{SITEMAP}loc')]
    return found


def links(page_html: str) -> set[str]:
    """The external addresses a page links to."""
    found = set()
    for href in re.findall(r'href="(https?://[^"]+)"', page_html):
        url = html.unescape(href)
        if urlsplit(url).hostname not in ('chenyeni.com', 'www.chenyeni.com'):
            found.add(url)
    return found


def verdict(status: int | None, url: str, final: str) -> str:
    """'ok', 'unchecked' (a site that refuses robots) or 'broken'."""
    if status is not None and 200 <= status < 400:
        return 'ok'
    if status not in (404, 410) and {urlsplit(url).hostname, urlsplit(final).hostname} & REFUSE:
        return 'unchecked'
    return 'broken'


def check(url: str) -> tuple[str, int | None, str]:
    status, final = fetch(url)
    if verdict(status, url, final) == 'broken':
        time.sleep(60)  # a server having a bad minute is not a dead link
        status, final = fetch(url)
    return verdict(status, url, final), status, final


def mask(url: str) -> str:
    """Keeps access tokens, such as a Zenodo preview's, out of reports."""
    return re.sub(r'(token=)[^&]+', r'\1…', url)


def main() -> int:
    args = sys.argv[1:]
    markdown = Path(args[args.index('--markdown') + 1]) if '--markdown' in args else None
    try:
        where: dict[str, list[str]] = {}
        for page in pages():
            for url in links(read(page)):
                where.setdefault(url, []).append(urlsplit(page).path)
    except (urllib.error.URLError, TimeoutError, OSError, ET.ParseError) as error:
        print(f'Could not read the site: {error}', file=sys.stderr)
        return 2
    with ThreadPoolExecutor(8) as pool:
        results = dict(zip(where, pool.map(check, where)))
    broken = {u: r for u, r in results.items() if r[0] == 'broken'}
    unchecked = [u for u, r in results.items() if r[0] == 'unchecked']
    print(f'{len(results)} external links: {len(results) - len(broken) - len(unchecked)} work, '
          f'{len(unchecked)} unchecked (sites that turn robots away), {len(broken)} broken.')
    for url, (_, status, final) in sorted(broken.items()):
        print(f'  {status or "no answer"}  {mask(url)}  on {", ".join(sorted(where[url]))}')
    if markdown:
        lines = ['These links on the site no longer work:', '']
        for url, (_, status, final) in sorted(broken.items()):
            pages_on = ', '.join(f'[{p}]({SITE}{p})' for p in sorted(where[url]))
            lines.append(f'- {mask(url)} — {status or "no answer"}, on {pages_on}')
        lines += ['', 'Found by the monthly check (scripts/check_links.py). '
                  'This issue closes itself once every link works again.']
        markdown.write_text('\n'.join(lines) + '\n')
    return 1 if broken else 0


if __name__ == '__main__':
    sys.exit(main())
