"""Collect portrait art from distributors, requiring exact title and year.
No user data, tokens, ratings, or watch history enter this job.
"""
import io, re, json, unicodedata, time
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import urlopen
from urllib.error import HTTPError
from bs4 import BeautifulSoup
from PIL import Image

ROOT=Path(__file__).resolve().parent.parent
HOSTS={'www.warnerbros.co.uk':'assets.www.warnerbros.co.uk',
       'www.universalpicturesathome.com':'images.contentstack.io',
       'gkids.com':'gkids.com','a24films.com':'api-asset-production.s3.amazonaws.com',
       'www.sonypictures.com':'www.sonypictures.com'}
MAO_HOSTS={'p0.pipi.cn','p1.pipi.cn','p0.meituan.net','p1.meituan.net'}
BLOCKED=set()
def norm(s):
    return re.sub('[^0-9a-z]','',unicodedata.normalize('NFKD',s.replace('™','')).lower())
def read(url,limit=6_000_000):
    host=urlsplit(url).hostname
    if host in BLOCKED: raise ValueError('source backed off')
    try:
        with urlopen(url,timeout=9) as res:
            if urlsplit(res.url).hostname!=host:raise ValueError('redirect')
            data=res.read(limit+1)
            if len(data)>limit:raise ValueError('too large')
            return data
    except HTTPError as e:
        if e.code in (429,403,418):BLOCKED.add(host)
        raise

def meta(soup):
    for tag in soup.select('script[type="application/ld+json"]'):
        try:
            obj=json.loads(tag.string)
        except (ValueError,TypeError):continue
        if not isinstance(obj,dict):continue
        for x in obj.get('@graph',[obj]):
            if x.get('@type')=='Movie':return x
    raise ValueError('no movie schema')

def parse_page(key,name,en,year,source,page):
    host=urlsplit(source).hostname
    if host not in HOSTS or not source.startswith('https://'+host+'/'):raise ValueError('unknown publisher')
    soup=BeautifulSoup(page,'html.parser')
    if host=='www.universalpicturesathome.com':
        title=soup.title.get_text().split('|')[0].strip()
        years=re.findall(r'<span>((?:19|20)\d\d)</span>',page)
        if not years or year!=years[0]:return
        image=soup.select_one('meta[property="og:image"]')['content'].split('?')[0]
        if not re.search(r'poster|keyart|key.art|2000x3000',image,re.I):return
    else:
        m=meta(soup)
        title=m['name']
        image=m['image']
        if m.get('url') and m['url'].rstrip('/')!=source.rstrip('/'):return
        published=str(m.get('datePublished')or m.get('copyrightYear')or'')[:4]
        if host=='www.warnerbros.co.uk':
            if not published and re.search(r'\b'+year+r'\b',soup.title.get_text()):published=year
            path=urlsplit(image).path
            if not path.startswith('/keyart-jpeg/movies/'):return
            image='https://assets.www.warnerbros.co.uk/drupal-root/public/'+path.split('/keyart-jpeg/')[1]
        elif host=='a24films.com':
            image=next(x for x in image if '/theatrical_poster_' in x)
        elif host=='gkids.com':
            published=re.search(r'\b(?:19|20)\d{2}\b',m['copyrightNotice'])[0]
            if 'poster' not in image['name'].lower():return
            image=image['contentUrl'].split('?')[0].replace('https://i0.wp.com/gkids.com/','https://gkids.com/')
        elif host=='www.sonypictures.com':
            if isinstance(image,list):image=image[0]
            if isinstance(image,dict):image=image['url']
            if not re.search('/title-key-art/|/title-movie/',image):return
            if re.search('packshot|boxset',image,re.I):return
            if not published:
                notices=[t for t in soup.stripped_strings if '©' in t and 'Sony Pictures Digital Productions' not in t]
                if notices and re.search('©.{0,6}'+year+r'\b',notices[0]):published=year

        if published!=year:return
    if not norm(en) or norm(en)!=norm(title):return
    if not image.startswith('https://'+HOSTS[host]+'/'):return
    if not 0<len(title)<200 or any(c in title+source+image for c in '<>'):return
    return dict(ids=[key],name=name,en=title.strip().replace('™',''),year=year,source=source,url=image.replace(' ','%20'))

def dimensions(data):
    with Image.open(io.BytesIO(data)) as im:
        w,h=im.size
        if im.format not in ('JPEG','WEBP','PNG') or w<800 or h<1200 or not .56<=w/h<=.81 or w*h>30000000:raise ValueError('not HD portrait')
        im.verify()
        return dict(width=w,height=h)

def maoyan(row,raw):
    m=json.JSONDecoder().raw_decode(raw.split('var AppData = ',1)[1])[0]['movie']
    if 'm'+str(m['id'])!=row['key'] or m['nm']!=row['name'] or m['rt']!=row['date']:raise ValueError('mismatch')
    fields={'en':m.get('enm',''),'director':m.get('dir',''),'minutes':str(m.get('dur') or '')}
    result={k:v for k,v in fields.items() if isinstance(v,str) and 0<len(v)<160}
    image=m.get('img','')
    if urlsplit(image).netloc in MAO_HOSTS and image.startswith('https://'):
        result['candidate']=image
    return result

def current():
    page=(ROOT/'index.html').read_text()
    start=page.index('id="studio-catalog">')+len('id="studio-catalog">')
    end=page.index('</script>',start)
    return page[:start],json.loads(page[start:end]),page[end:]

def save_art(incoming):
    before,existing,after=current()
    used={i for a in existing for i in a['ids']}
    urls={a['url'].split('?')[0] for a in existing}
    added=0
    for a in incoming:
        url=a['url'].split('?')[0]
        if used.intersection(a['ids']) or url in urls:continue
        existing.append(a)
        used.update(a['ids'])
        urls.add(url)
        added+=1
    if added:
        safe=json.dumps(existing,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')
        (ROOT/'index.html').write_text(before+safe+after)
    print('New publisher posters:',added)

def fetch_candidate(r):
    if not re.fullmatch(r'm\d{4,12}',r['key']):return
    raw=read('https://m.maoyan.com/movie/'+r['key'][1:]).decode()
    if 'var AppData = ' not in raw:
        BLOCKED.add('m.maoyan.com')
        return
    fields=maoyan(r,raw)
    image=fields.pop('candidate',None)
    r.update(fields)
    if image and not r.get('preview'):
        r['preview']={'url':image,**dimensions(read(image,10_000_000))}

def discover(rows):
    """Check exact release titles against the studios' own movie lists."""
    from urllib.parse import urljoin
    candidates={}
    for r in rows:
        if len(norm(r.get('en','')))>=4:candidates.setdefault(norm(r['en']),[]).append(r)
    for domain in HOSTS:
        if not candidates:return
        section='/films' if domain in ('a24films.com','gkids.com') else '/movies'
        home='https://'+domain+section
        try:
            soup=BeautifulSoup(read(home),'html.parser')
        except Exception:continue
        for link in sorted({urljoin(home,x['href']).split('?')[0] for x in soup.select('a[href]')}):
            if not link.startswith(home+'/'):continue
            matches=candidates.get(norm(link.rstrip('/').split('/')[-1]),[])
            if len(matches)==1:
                r=matches[0]
                yield r['key'],r['name'],r['en'],r['date'][:4],link

def refresh():
    from datetime import timedelta
    release_file=ROOT/'releases.json'
    feed=json.loads(release_file.read_text())
    _,existing,_=current()
    known={i for a in existing for i in a['ids']}
    releases=[r for r in feed['films'] if r['key'].startswith('m') and r['key'] not in known]
    deadline=time.monotonic()+180
    today=date.fromisoformat(feed['updated'])
    recent=sorted(releases,key=lambda r:abs((date.fromisoformat(r['date'])-today).days))
    missing=[r for r in recent if not r.get('en') and (not r.get('attempt') or r['attempt']<str(today-timedelta(days=21)))]
    for row in missing[:8]:
        if time.monotonic()>deadline or 'm.maoyan.com' in BLOCKED:break
        try:
            fetch_candidate(row)
            if 'm.maoyan.com' not in BLOCKED:row['attempt']=str(today)
        except Exception as err:print('Release unavailable:',row['key'],type(err).__name__)
        time.sleep(1.4)
    checked=[]
    def inspect(args):
        key,name,en,year,url=args
        if urlsplit(url).hostname not in HOSTS or not url.startswith('https://'):return
        try:
            art=parse_page(*args,read(url).decode())
            if art and all(a['url']!=art['url'] for a in existing):
                art.update(dimensions(read(art['url'],12_000_000)))
                checked.append(art)
        except Exception as err:print('Skipping:',key,type(err).__name__)
        time.sleep(1)
    for args in discover(recent):
        if time.monotonic()>deadline:break
        inspect(args)
    pages=json.loads((ROOT/'tools/studio-pages.json').read_text())
    db={'d'+i:(name,year) for i,name,year,*_ in json.loads((ROOT/'douban.json').read_text())}
    for _ in range(18):
        if time.monotonic()>deadline:break
        pos=feed.get('studioCursor',0)%len(pages)
        key,url=pages[pos]
        feed['studioCursor']=pos+1
        if key in known or key not in db:continue
        name,year=db[key]
        slug=url.rstrip('/').split('/')[-1]
        if year and len(norm(slug))>=3:inspect((key,name,slug,year,url))
    save_art(checked)
    release_file.write_text(json.dumps(feed,ensure_ascii=False,indent=1)+'\n')

if __name__=='__main__':
    refresh()
