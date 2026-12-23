"""Refresh public release metadata only. Never use chart artwork as studio art."""
import re, json, html, os, sys, urllib.request
from pathlib import Path
from datetime import datetime, timedelta, timezone

today = datetime.now(timezone(timedelta(hours=8))).date()
cache = os.environ.get('RELEASE_CACHE')
path = Path('releases.json')
old = json.loads(path.read_text()) if path.exists() else {}
items = {m['key']: m for m in old.get('films', [])}
succeeded = []

def read(url, key):
    if cache:
        return Path(cache, key).read_text()
    with urllib.request.urlopen(url,timeout=20) as res:
        return res.read().decode()

def fetch(name, url, key, parse):
    try:
        rows = list(parse(read(url, key)))
        if not rows: raise ValueError("no rows")
        for m in rows:
            if (re.fullmatch('[dm][0-9]{4,12}', m['key']) and 0<len(m['name'])<=160):
                prev=items.get(m['key'])
                if prev and prev['name']!=m['name']:
                    for k in ('en','director','minutes','preview','attempt','listing','pic','alias'):
                        prev.pop(k,None)
                items[m['key']] = {**items.get(m['key'],{}), **{k:v for k,v in m.items() if v}}
        print(name, len(rows))
        succeeded.append(name)
    except Exception as err:
        print('Keeping previous data for',name,err,file=sys.stderr)

def ranked(s):
    for row in s.split('<ul class="row"')[1:]:
        x=re.search(r"href:'/movie/(\d+)'", row)
        title=re.search(r'class="first-line">([^<]+)', row)
        date=re.search(r'class="second-line">(\d{4}-\d\d-\d\d)', row)
        if x and title and date:
            yield dict(key='m'+x[1],name=html.unescape(title[1]).strip(),date=date[1])

def playing(s):
    for block in re.split(r'(?=<li\s+[^>]*data-category="nowplaying")',s)[1:]:
        tag=block.split('>',1)[0]
        a=dict(re.findall(r'data-([\w-]+)="([^"]+)"',tag))
        def val(k):return html.unescape(a.get(k,'')).strip()
        # Read only the image belonging to this exact subject's poster link.
        pat=r'href="https://movie\.douban\.com/subject/'+re.escape(val('subject'))+r'/[^"]*"[^>]*>\s*<img src="https://img([1-9])\.doubanio\.com/view/photo/s_ratio_poster/public/p(\d+)\.jpg"'
        image=re.search(pat,block)
        yield dict(pic=':'.join(image.groups()) if image else '',key='d'+val('subject'),name=val('title'),director=val('director')[:80],
                   year=val('release') if val('release').isdigit() else '',
                   minutes=(re.match(r'\d+',val('duration')) or [''])[0],playing=str(today))

def coming(s):
    for i,attrs,title in re.findall(r'<a href="https://movie\.douban\.com/subject/(\d+)/"([^>]*)>([^<]+)</a>',s):
        name=html.unescape(title).strip()
        label=re.search(r'title="([^"]*)"',attrs)
        full=html.unescape(label[1]).strip() if label else ''
        alt=full[len(name):].strip() if full.startswith(name+' ') else ''
        yield dict(key='d'+i,name=name,alias=alt[:180])

def chart(s):
    data=json.loads(s)
    for m in data.get('movieList',data.get('coming',[])):
        if re.fullmatch(r'\d{4}-\d\d-\d\d',m.get('rt','')):
            image=m.get('img','')
            if not re.match(r'https://p[01]\.(pipi\.cn|meituan\.net)/',image):image=''
            yield dict(key='m'+str(m['id']),name=m['nm'],date=m['rt'],listing=image)

for yr in range(2024,today.year+1):
    if yr>=today.year-1 or not old:
        fetch(str(yr),'https://piaofang.maoyan.com/rankings/year?year='+str(yr),'p'+str(yr),ranked)
for city,file in zip(['guangzhou','shanghai','beijing','shenzhen','chengdu'],['db','sh','gh','db3','db4']):
    fetch(city,'https://movie.douban.com/cinema/nowplaying/'+city+'/',file,playing)
fetch('douban-coming','https://movie.douban.com/coming','db2',coming)
fetch('maoyan','https://m.maoyan.com/ajax/movieOnInfoList','my',chart)
fetch('maoyan-coming','https://m.maoyan.com/ajax/comingList?ci=20&token=&limit=100','my2',chart)
if not succeeded:sys.exit('All sources failed')
path.write_text(json.dumps(dict(updated=str(today),films=list(items.values()),studioCursor=old.get("studioCursor",0)),ensure_ascii=False,indent=1)+'\n')
