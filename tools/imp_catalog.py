"""Index public IMP Awards gallery manifests. Never downloads poster images.

Use --from-cache DIR for a full build from downloaded gallery pages, named
with slashes replaced by underscores. Without that flag, refresh recent
galleries and a rotating slice of older ones, keeping the last good data.
"""
import argparse
from datetime import date
import html
import json
from pathlib import Path
import re
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from urllib.robotparser import RobotFileParser

OUT = Path(__file__).resolve().parent.parent / 'imp-catalog.json'
SITE = 'https://www.impawards.com/'
AGENT = 'TwoSeatsPosterCatalog/1.0 (+https://github.com/JamesRoggie/two-seats)'
GROUP = re.compile(r'(?:intl/[a-z_]+/)?(?:19\d\d|20\d\d|tv|festival)')
SLUG = re.compile(r'[\w+&%-]+')
ROW = re.compile(r'<td><font size=\+1>(.*?)</font></td>\s*<td width = 600>(.*?)</td>',re.S)
LINK = re.compile(r'<a href=([^>]+)\.html><img src = thumbs/imp_([^ ]+)\.jpg ')


def decode(data):
    # A few older filenames contain Latin-1 bytes inside UTF-8 pages.
    return re.sub(r'[\udc80-\udcff]',lambda m:'%'+format(ord(m[0])-0xdc00,'02X'),
                  data.decode('utf-8','surrogateescape'))


def parse(raw):
    """Keep real version filenames, including _ver1, gaps and case-sensitive slugs."""
    if 'Movie Poster Gallery All On One Page' not in raw or '</html>' not in raw.lower():
        raise ValueError('incomplete or unrelated page')
    raw = raw.replace('<a href=.html><img src = thumbs/imp_.jpg border = 0></a>','')
    movies, seen, count = [], set(), 0
    for title, block in ROW.findall(raw):
        paths = []
        for slug, thumb in LINK.findall(block):
            count += 1
            if not SLUG.fullmatch(slug) or slug != thumb:
                raise ValueError(f'unexpected source link {slug}')
            if slug not in seen:
                seen.add(slug)
                paths.append(slug)
        if not paths:
            continue
        label = html.unescape(re.sub('<[^>]+>', '', title)).strip()
        if not label:
            label = paths[0].replace('_', ' ')
        expected = [paths[0]] + [f'{paths[0]}_ver{i}' for i in range(2,len(paths)+1)]
        # [display title, first filename, number of sequential versions or exact extra names]
        movies.append([label, paths[0], len(paths) if paths == expected else paths[1:]])
    if count != raw.count('thumbs/imp_') or '<td width = 600>' not in raw:
        raise ValueError(f'expected {raw.count("thumbs/imp_")} links, found {count}')
    return movies


def size(rows):
    return sum(v if isinstance(v, int) else 1+len(v) for _, _, v in rows)


def save(data):
    for key in data:
        assert GROUP.fullmatch(key)
    print('Galleries:',len(data),'entries:',sum(map(len,data.values())),
          'poster pages:',sum(map(size,data.values())))
    content = ['{']
    for group,rows in sorted(data.items()):
        content.append(json.dumps(group)+':'+json.dumps(rows,ensure_ascii=False,separators=(',',':'))+',')
    content[-1] = content[-1].rstrip(',')
    OUT.write_text('\n'.join(content)+'\n}\n', encoding='utf-8')


def cached(directory):
    data = {}
    for file in directory.glob('*_std.html'):
        name = file.name.removesuffix('_std.html')
        group = re.sub(r'^intl_(.+)_([^_]+)$', r'intl/\1/\2', name)
        if GROUP.fullmatch(group):
            try:
                data[group] = parse(decode(file.read_bytes()))
            except ValueError as e:
                raise ValueError(f'{file}: {e}') from e
    if not data or len(data)<100:
        raise ValueError('incomplete local cache')
    save(data)


def download(path):
    with urlopen(Request(SITE+path,headers={'User-Agent':AGENT}),timeout=12) as r:
        if r.url not in (SITE+path, SITE.replace('https:', 'http:')+path):
            raise ValueError('unexpected redirect')
        return decode(r.read(6_000_000))


def refresh():
    data = json.loads(OUT.read_text(encoding='utf-8'))
    robot = RobotFileParser()
    robot.parse(download('robots.txt').splitlines())
    now = date.today()
    # Avoid re-fetching thousands of old pages on each run.
    all_groups = sorted(data)
    offset = now.toordinal()*16 % len(all_groups)
    queue = (all_groups+all_groups)[offset:offset+16]
    queue.extend([str(now.year-1),str(now.year),str(now.year+1),'tv','festival'])
    start = time.monotonic()
    queue = ['home','intl']+list(dict.fromkeys(queue))
    for group in queue:
        if time.monotonic()-start>90:
            break
        if group=='home':
            path = 'index.html'
        elif group=='intl':
            path = 'intl/index.html'
        elif GROUP.fullmatch(group):
            path = group+'/std.html'
        else:
            continue
        if not robot.can_fetch(AGENT,SITE+path):
            continue
        try:
            time.sleep(max(1,robot.crawl_delay(AGENT) or 0))
            raw = download(path)
            if group in ('home','intl'):
                for folder in re.findall(r'href\s*=\s*["\']?/((?:intl/[a-z_]+/)?(?:19\d\d|20\d\d|tv|festival))/[\w-]+\.html',raw):
                    if folder not in queue:
                        queue.append(folder)
                continue
            rows = parse(raw)
            if size(rows) >= size(data.get(group,[]))*.9:
                data[group] = rows
        except (OSError, ValueError) as e:
            print(path,e)
            if isinstance(e,HTTPError) and e.code in (403,429):
                break
    save(data)


if __name__=='__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--from-cache',type=Path)
    options = args.parse_args()
    if options.from_cache:
        cached(options.from_cache)
    else:
        refresh()
