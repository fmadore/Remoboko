"""Check that the basemaps and, with --site, the published figures still respond.

The browser tests replace external services, so this is what notices an outage
or a renamed map style. It runs weekly in .github/workflows/services.yml.
"""

import argparse
import json
from pathlib import Path
import re
import sys
import time
from urllib.parse import quote, urljoin
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
SITE = 'https://fmadore.github.io/Remoboko/'


def fetch(url, attempts=3):
    """Body of a URL; a brief outage is retried before it counts as a failure."""
    for attempt in range(attempts):
        try:
            with urlopen(Request(url, headers={'User-Agent': 'figure-service-check'}), timeout=30) as response:
                return response.read()
        except OSError:
            if attempt == attempts - 1:
                raise
            time.sleep(5 * (attempt + 1))


def style_urls():
    tokens = (ROOT / 'assets/tokens.js').read_text(encoding='utf-8')
    return re.findall(r"style: '(https://[^']+)'", tokens)


def style_problems(style, get=fetch):
    """What a MapLibre style lacks: layers, or sources, sprites and fonts that respond."""
    if not style.get('layers'):
        yield 'has no layers'
    urls = [source['url'] for source in style.get('sources', {}).values() if source.get('url')]
    if isinstance(style.get('sprite'), str):
        urls.append(f"{style['sprite']}.json")
    fonts = next((layer['layout']['text-font'] for layer in style.get('layers', [])
                  if isinstance(layer.get('layout', {}).get('text-font'), list)
                  and all(isinstance(font, str) for font in layer['layout']['text-font'])), None)
    if style.get('glyphs') and fonts:
        urls.append(style['glyphs'].replace('{fontstack}', quote(','.join(fonts))).replace('{range}', '0-255'))
    for url in urls:
        try:
            get(url)
        except OSError as exc:
            yield f'{url}: {exc}'


def published_pages(site):
    """The figure list, every page it links to, and the alternate map address."""
    yield site
    index = (ROOT / 'index.html').read_text(encoding='utf-8')
    for href in re.findall(r'<a href="([^":]+\.html)"', index):
        yield urljoin(site, href)
    yield urljoin(site, 'Book_DeGruyter/Maps/points_of_interest.html')


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--site', nargs='?', const=SITE, help='Also check the published pages (default address if omitted)')
    args = parser.parse_args(argv)
    problems = []
    for url in style_urls():
        try:
            problems += [f'{url}: {problem}' for problem in style_problems(json.loads(fetch(url)))]
        except (OSError, ValueError) as exc:
            problems.append(f'{url}: {exc}')
    pages = sorted(set(published_pages(args.site))) if args.site else []
    for url in pages:
        try:
            if b'<h1' not in fetch(url):
                problems.append(f'{url}: not a figure page')
        except OSError as exc:
            problems.append(f'{url}: {exc}')
    if problems:
        print('\n'.join(problems), file=sys.stderr)
        return 1
    print(f'{len(style_urls())} basemaps and {len(pages)} published pages respond.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
