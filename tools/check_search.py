"""Offline mobile regression checks. Run with Python Playwright and Chromium."""
from pathlib import Path
from shutil import which
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SITE = 'https://jamesroggie.github.io/two-seats/'


def check(browser):
    page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    page.set_default_timeout(10000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    # Serve just the checkout, with no remote database or poster requests.
    page.route('**/*', lambda route: route.abort())
    def serve(route):
        file = route.request.url[len(SITE):].split('?')[0] or 'index.html'
        path = (ROOT / file).resolve()
        assert path.is_relative_to(ROOT)
        route.fulfill(path=path)
    page.route(SITE + '**', serve)
    page.goto(SITE)
    page.tap('#add')
    page.fill('#search input', '爱乐之城')
    page.tap('#search button')
    page.wait_for_function("document.querySelector('.result img')?.naturalWidth===2025")
    assert page.locator('.result').count() == 1
    assert '2017 内地上映' in page.inner_text('.result')
    assert page.evaluate("""() => {
      const find=q=>results(dbList,q).movies[0]?.catalogKey
      return ['爱乐之城 2017','爱乐之城（2016）','La La Land','星声梦里人','tt3783958',
              'https://m.maoyan.com/movie/338436','https://movie.douban.com/subject/25934014/']
               .every(q=>find(q)==='d25934014')
       && find('沙丘 1984')==='d1293092' && find('沙丘 2021')==='d3001114'
       && find('她 2013')==='d6722879' && find('她 2016')==='d26022182'
       && find('玩具总动员5')==='d36238849'
       && coverFor({catalogKey:'m338436',year:'2017',name:'爱乐之城'}).endsWith('tt3783958.jpg')
       && coverFor({douban:'25934014',name:'爱乐之城',poster:'custom'})==='custom'
       && !coverFor({douban:'6722879',name:'她',year:'2016'})
       && verified.every(a=>dbList.list.some(({m})=>m.poster===a.url && edition(m)===a))
    }""")
    page.tap('.result')
    assert page.input_value('[name=en]') == 'La La Land'
    page.tap('#record button.primary')
    page.wait_for_selector('#movie')
    page.reload()
    page.wait_for_function("document.querySelector('#movie img')?.naturalWidth===2025")
    page.tap('#add')
    page.fill('#search input', '沙丘 1984')
    page.tap('#search button')
    page.wait_for_selector('.result')
    page.tap('#online')
    page.wait_for_function("document.querySelector('#hint').textContent.includes('补搜暂不可用')")
    assert page.locator('.result').first.inner_text().startswith('沙丘')
    assert not errors, errors


if __name__ == '__main__':
    with sync_playwright() as pw:
        check(pw.chromium.launch(executable_path=which('chromium')))
    print('Mobile search checks passed')
