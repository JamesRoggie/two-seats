"""Exercise the production screens with two isolated, offline mobile sessions."""
from pathlib import Path
from shutil import which
import json
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SITE = 'https://jamesroggie.github.io/two-seats/'
KEY = 'twoSeatsPagesV1双人座 · TWO SEATSCloud'


def check(browser):
    errors = []
    visits = [
        dict(id=str(i), name='电影' + str(i), date='2026-01-0' + str(i),
             city='广州', place='板桥华夏', minutes=90, _v='v' + str(i),
             photos=['stub-' + str(i)], note='保留回忆') for i in (1, 2)
    ]
    remote = dict(rev=3, movies=visits)

    def offline(route):
        request = route.request
        if request.url.startswith(SITE):
            name = request.url[len(SITE):].split('?')[0] or 'index.html'
            path = (ROOT / name).resolve()
            assert path.is_relative_to(ROOT)
            return route.fulfill(path=path)
        if request.url.endswith('/rest/v1/rpc/seats_sync'):
            headers = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*'}
            if request.method == 'OPTIONS':
                return route.fulfill(status=204, headers=headers)
            body = request.post_data_json
            assert body['pin'] == 'simulation'
            result = remote
            if body['seen'] == remote['rev']:
                if body['incoming'] is not None:
                    remote.update(rev=remote['rev'] + 1, movies=body['incoming'])
                result = dict(rev=remote['rev'])
            return route.fulfill(json=result, headers=headers)
        return route.abort()

    def phone():
        page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
        page.set_default_timeout(9500)
        page.route('**/*', offline)
        page.on('pageerror', lambda e: errors.append(str(e)))
        cache = dict(pin='simulation', rev=3, rows=visits, dirty={})
        page.add_init_script('if(!localStorage.getItem(' + json.dumps(KEY) + '))localStorage.setItem('
                             + json.dumps(KEY) + ',' + json.dumps(json.dumps(cache)) + ')')
        page.goto(SITE)
        page.tap('nav button:last-child')
        page.wait_for_selector('#pending')
        assert not page.is_visible('#add')
        assert not page.locator('.beacon,.key,main #tools').count()
        assert page.locator('#stats b').all_text_contents() == ['2', '3']
        return page

    one, two = phone(), phone()
    assert remote['rev'] == 3
    one.tap('#pending')
    one.wait_for_selector('#pickMap .leaflet-tile-loaded')
    one.tap('#applyPlace')
    assert one.is_visible('#positionOnly') and remote['rev'] == 3
    one.tap('#pickMap', position={'x': 110, 'y': 86})
    one.tap('#applyPlace')
    one.wait_for_function("!Object.keys(vault.dirty).length && vault.rev===4")
    assert len(remote['movies']) == 2
    for before, after in zip(visits, remote['movies']):
        assert all(before[k] == after[k] for k in before if k != '_v')
        assert after['venue']['code'] == 'm41965'
        assert after['coords'] == remote['movies'][0]['coords']
    two.evaluate('pulse()')
    two.wait_for_selector('.beacon')
    assert two.locator('.beacon circle').count() == 2
    two.tap('nav button:first-child')
    two.tap('#add')
    two.tap('#manual')
    two.fill('[name=name]', '另一场')
    two.fill('#name', '万达')
    two.wait_for_selector('#matches button')
    assert two.locator('#matches button').count() > 1 and not two.is_visible('#placeCard')
    two.fill('#name', '板桥华夏')
    two.wait_for_selector('#placeCard')
    assert '已关联' in two.inner_text('#pinStatus')
    two.tap('#saveRecord')
    two.wait_for_function("vault.rev===5 && !Object.keys(vault.dirty).length")
    assert len(remote['movies']) == 3
    one.evaluate('pulse()')
    one.wait_for_function("document.querySelectorAll('.beacon circle').length===3")
    one.reload()
    one.tap('nav button:last-child')
    one.wait_for_selector('.beacon')
    assert one.locator('.beacon circle').count() == 3
    assert not errors, errors
    print('Mobile footprint and simulated pairing checks passed')


if __name__ == '__main__':
    with sync_playwright() as playwright:
        check(playwright.chromium.launch(executable_path=which('chromium'), args=['--no-sandbox']))
