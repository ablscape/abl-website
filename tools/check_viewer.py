#!/usr/bin/env python3
"""Check the picture viewer on the project pages in real browsers.

Builds the pages into preview/ (node build.js --portable --no-notes), serves them from this computer and puts
the viewer through its paces: the mouse, the keyboard, the browser's Back, less motion, a phone with touch, the
picture at the head of a page (which does not open), and every picture that does open, on every project page. Run
it after any change to the viewer (templates/project.js, the part of static/assets/js/site.js headed "The picture
viewer", ".abl-viewer" in the stylesheet, or the library in static/assets/vendor/photoswipe/).

Usage:
    python3 tools/check_viewer.py [folder for screenshots]

The site itself needs nothing installed; this check does:
    pip install playwright
    python3 -m playwright install chromium webkit firefox
It uses Chrome's engine, Safari's (WebKit) and Firefox's, and says so when one of them is not installed.
Set CHROME to the path of a Chrome to use that one in place of Playwright's own.
"""
import asyncio
import glob
import os
import re
import socket
import subprocess
import sys

try:
    from playwright.async_api import async_playwright
except ImportError:
    sys.exit(__doc__)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILD = os.path.join(ROOT, 'preview')
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
LINKS = '.project a.frame[data-pswp-width]'
HEADS = {}
results = []


def check(name, ok, detail=''):
    results.append((name, bool(ok)))
    print(('ok   ' if ok else 'FAIL ') + name + (f'  [{detail}]' if detail != '' else ''))


# What the viewer shows at this moment, read from the page.
STATE = '''() => { const p = document.querySelector('.pswp'); if (!p) return null;
  const img = [...p.querySelectorAll('.pswp__item[aria-hidden="false"] img.pswp__img')].filter(i => !i.classList.contains('pswp__img--placeholder'))[0];
  const cs = (el) => el ? getComputedStyle(el) : null;
  const cap = p.querySelector('.pswp__caption'); const counter = p.querySelector('.pswp__counter');
  const r = img ? img.getBoundingClientRect() : null; const close = p.querySelector('.pswp__button--close');
  return { open: p.classList.contains('pswp--open'), counter: counter ? counter.innerText : null, counterShown: counter ? cs(counter).display !== 'none' : false,
    caption: cap ? cap.textContent : null, captionOpacity: cap ? cs(cap).opacity : null, status: (p.querySelector('.pswp__status') || {}).textContent,
    modal: p.getAttribute('aria-modal'), label: p.getAttribute('aria-label'), role: p.getAttribute('role'),
    src: img ? img.currentSrc.split('/').slice(-1)[0] : null, sizes: img ? img.sizes : null, loaded: img ? img.complete && img.naturalWidth > 0 : false,
    rect: r ? [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] : null,
    natural: img ? [img.naturalWidth, img.naturalHeight] : null, filter: img ? cs(img).filter : null,
    error: !!p.querySelector('.pswp__item[aria-hidden="false"] .pswp__error-msg'),
    bg: cs(p.querySelector('.pswp__bg')).backgroundColor, bgOpacity: cs(p.querySelector('.pswp__bg')).opacity, rootOpacity: cs(p).opacity,
    arrows: [...p.querySelectorAll('.pswp__button--arrow')].map(a => cs(a).visibility + '/' + cs(a).display),
    closeTitle: close.getAttribute('title'), closeLabel: close.getAttribute('aria-label'),
    inside: !!(document.activeElement && document.activeElement.closest('.pswp')),
    state: JSON.stringify(history.state), byLink: (() => { try { return sessionStorage.getItem('abl-by-link'); } catch (e) { return 'n/a'; } })(),
    font: counter ? cs(counter).fontFamily.split(',')[0] : '', zoomed: p.classList.contains('pswp--zoomed-in'),
    words: p.classList.contains('pswp--ui-visible') }; }'''
FOCUS = '''() => { const a = document.activeElement; if (!a || a === document.body) return 'none';
  return a.matches('.project a.frame') ? 'picture' : (a.closest('.pswp') ? 'viewer' : 'page'); }'''


async def state(pg):
    return await pg.evaluate(STATE)


async def gone(pg, wait=2000):
    for _ in range(wait // 100):
        if not await pg.evaluate('!!document.querySelector(".pswp")'):
            return True
        await pg.wait_for_timeout(100)
    return False


async def y(pg):
    return await pg.evaluate('window.pageYOffset')


def pages():
    """The built project pages: (slug, number of pictures that open, sizes of their largest files, has a lifted
    drawing that opens). HEADS says what stands at the head of each, 'photo' or 'drawing'; neither opens."""
    found = []
    for f in sorted(glob.glob(os.path.join(BUILD, 'work', '*', 'index.html'))):
        html = open(f, encoding='utf-8').read()
        slug = os.path.basename(os.path.dirname(f))
        links = re.findall(r'<a class="frame[^>]*data-pswp-width="(\d+)" data-pswp-height="(\d+)"[^>]*>', html)
        lifted = bool(re.search(r'<a class="frame[^>]*--lift:', html))
        HEADS[slug] = 'photo' if 'class="project-hero is-photo"' in html else 'drawing'
        found.append((slug, len(links), [(int(w), int(h)) for w, h in links], lifted))
    return found


async def launch(p, engine):
    if engine == 'chromium' and os.environ.get('CHROME'):
        return await p.chromium.launch(executable_path=os.environ['CHROME'], args=['--no-sandbox'])
    return await getattr(p, engine).launch()


def watch(pg, errors):
    pg.on('pageerror', lambda e: errors.append('error: ' + str(e)))
    pg.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' else None)


async def shot(pg, name):
    if SHOTS:
        os.makedirs(SHOTS, exist_ok=True)
        await pg.screenshot(path=os.path.join(SHOTS, name + '.png'))


async def by_mouse(p, engine, base, many):
    """A computer: the mouse, the keyboard, Back, the focus."""
    tag = engine
    slug, n, sizes, _ = many
    b = await launch(p, engine)
    ctx = await b.new_context(viewport={'width': 1440, 'height': 900})
    pg = await ctx.new_page(); errors = []; watch(pg, errors)
    await pg.goto(base + '/work/index.html'); await pg.wait_for_timeout(500)
    await pg.goto(f'{base}/work/{slug}/index.html'); await pg.wait_for_load_state('load'); await pg.wait_for_timeout(900)
    title = await pg.evaluate('document.querySelector(".project-head h1").textContent')
    check(f'{tag}: library loaded', await pg.evaluate('() => !!(window.PhotoSwipe && window.PhotoSwipeLightbox)'))
    frames = pg.locator(LINKS)
    every = await pg.evaluate('document.querySelectorAll(".project .frame").length')
    check(f'{tag}: every picture is a link, but the one at the head', await frames.count() == n and n == every - 1, [n, every])
    await frames.nth(1).scroll_into_view_if_needed(); await pg.wait_for_timeout(900)
    cur = await frames.nth(1).evaluate('el => getComputedStyle(el).cursor')
    check(f'{tag}: the pointer over a picture that opens is the hand of a link, no magnifying glass', cur == 'pointer', cur)
    await frames.nth(1).click(); await pg.wait_for_timeout(1000)
    y0 = await y(pg)
    s = await state(pg)
    check(f'{tag}: a click opens the picture', bool(s and s['open'] and s['loaded']))
    if not s:
        await b.close(); return
    check(f'{tag}: its number among the pictures', s['counter'] == f'2 / {n}', s['counter'])
    want = await frames.nth(1).get_attribute('data-caption') or ''
    check(f'{tag}: its own caption', s['caption'] == want, s['caption'])
    check(f'{tag}: white ground, opaque', s['bg'] == 'rgb(255, 255, 255)' and float(s['bgOpacity']) == 1 and float(s['rootOpacity']) == 1, f"{s['bg']} {s['bgOpacity']} {s['rootOpacity']}")
    check(f'{tag}: the dialog is named and modal', s['role'] == 'dialog' and s['modal'] == 'true' and s['label'] == f'{title}: pictures', s['label'])
    check(f'{tag}: said for a screen reader', s['status'].startswith(f'Picture 2 of {n}'), s['status'][:50])
    r = s['rect']
    check(f'{tag}: the picture keeps clear of the bar, the caption and the arrows', r[0] >= 76 and r[1] >= 56 and r[0] + r[2] <= 1440 - 76 + 1 and r[1] + r[3] <= 900 - 68 + 1, r)
    check(f'{tag}: never larger than its file', r[2] <= sizes[1][0] + 1, f'{r[2]} of {sizes[1][0]}')
    check(f'{tag}: the site\'s type', 'Barlow' in s['font'], s['font'])
    check(f'{tag}: Close keeps its name and has no tooltip', s['closeTitle'] is None and s['closeLabel'] == 'Close')
    check(f'{tag}: opening a picture is not counted as leaving the page', s['byLink'] is None, s['byLink'])
    check(f'{tag}: the history holds the viewer', s['state'] == '{"ablViewer":true}', s['state'])
    await shot(pg, f'{tag}-picture')
    await pg.keyboard.press('ArrowRight'); await pg.wait_for_timeout(500)
    check(f'{tag}: the right arrow key moves on', (await state(pg))['counter'] == f'3 / {n}')
    await pg.keyboard.press('ArrowLeft'); await pg.keyboard.press('ArrowLeft'); await pg.wait_for_timeout(500)
    check(f'{tag}: the left arrow key moves back', (await state(pg))['counter'] == f'1 / {n}')
    await pg.keyboard.press('End'); await pg.wait_for_timeout(500)
    check(f'{tag}: End reaches the last', (await state(pg))['counter'] == f'{n} / {n}')
    await pg.keyboard.press('ArrowRight'); await pg.wait_for_timeout(500)
    check(f'{tag}: past the last comes the first', (await state(pg))['counter'] == f'1 / {n}')
    await pg.keyboard.press('End'); await pg.keyboard.press('Home'); await pg.keyboard.press('PageDown'); await pg.keyboard.press('Space'); await pg.wait_for_timeout(400)
    check(f'{tag}: the page behind stays where it was', await y(pg) == y0 and (await state(pg))['counter'] == f'1 / {n}', [await y(pg), y0])
    await pg.click('.pswp__button--arrow--next'); await pg.wait_for_timeout(500)
    check(f'{tag}: the arrow at the right', (await state(pg))['counter'] == f'2 / {n}')
    await pg.click('.pswp__button--arrow--prev'); await pg.wait_for_timeout(500)
    check(f'{tag}: the arrow at the left', (await state(pg))['counter'] == f'1 / {n}')
    # A click on the open picture closes it, so a drag must not be taken for a click: dragged aside with the mouse,
    # a picture gives way to the next and the viewer stays open.
    async def drag(x0, y0, x1, y1, steps=12):
        await pg.mouse.move(x0, y0); await pg.mouse.down()
        for i in range(1, steps + 1):
            await pg.mouse.move(x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps); await pg.wait_for_timeout(16)
        await pg.mouse.up()
    await drag(900, 450, 500, 450); await pg.wait_for_timeout(900)
    d = await state(pg)
    check(f'{tag}: dragged aside with the mouse, a picture gives way to the next and the viewer stays open', bool(d) and d['counter'] == f'2 / {n}', d and d['counter'])
    await drag(500, 450, 900, 450); await pg.wait_for_timeout(900)
    d = await state(pg)
    check(f'{tag}: and dragged back, it returns', bool(d) and d['counter'] == f'1 / {n}', d and d['counter'])
    # On a computer a picture opens to fit the window and nothing enlarges it further: not the library's Z key, not
    # the wheel with Ctrl held (which is also how a trackpad's pinch arrives). The pointer over it is the plain
    # arrow. (Two fingers on a touch screen do enlarge it: see by_touch.)
    large = next((i for i, (w, h) in enumerate(sizes) if w > 1300 and h > 790), 0)   # a file larger than its room
    await pg.evaluate(f'window.pswp.goTo({large})'); await pg.wait_for_timeout(900)
    box = (await state(pg))['rect']
    cursor = await pg.evaluate('() => getComputedStyle([...document.querySelectorAll(".pswp__item[aria-hidden=\\"false\\"] img.pswp__img")].pop()).cursor')
    check(f'{tag}: the pointer over an open picture is the plain arrow, no magnifying glass', cursor in ('default', 'auto'), cursor)
    await pg.keyboard.press('z'); await pg.wait_for_timeout(500)
    await pg.mouse.move(box[0] + box[2] / 2, box[1] + box[3] / 2)
    await pg.keyboard.down('Control'); await pg.mouse.wheel(0, -400); await pg.keyboard.up('Control'); await pg.wait_for_timeout(500)
    await pg.mouse.wheel(0, 300); await pg.wait_for_timeout(400)
    z = await state(pg)
    check(f'{tag}: nothing enlarges an open picture', bool(z) and not z['zoomed'] and z['rect'] == box and await y(pg) == y0, z and z['rect'])
    await pg.keyboard.press('Escape')
    check(f'{tag}: Esc closes', await gone(pg))
    await pg.wait_for_timeout(300)
    check(f'{tag}: the history is as it was', await pg.evaluate('JSON.stringify(history.state)') == 'null')
    check(f'{tag}: the page is where it was', abs(await y(pg) - y0) <= 1, [await y(pg), y0])
    check(f'{tag}: opened with the mouse, no ring is left on the page', await pg.evaluate(FOCUS) == 'none', await pg.evaluate(FOCUS))
    await frames.nth(large).scroll_into_view_if_needed(); await pg.wait_for_timeout(700)
    await frames.nth(large).click(); await pg.wait_for_timeout(900)
    sc = await state(pg)
    await pg.mouse.click(sc['rect'][0] + sc['rect'][2] / 2, sc['rect'][1] + sc['rect'][3] / 2)
    check(f'{tag}: a click on the open picture closes it', await gone(pg))
    await pg.wait_for_timeout(300)
    check(f'{tag}: and leaves the history as it was', await pg.evaluate('JSON.stringify(history.state)') == 'null')
    await frames.nth(1).scroll_into_view_if_needed(); await pg.wait_for_timeout(700)
    await frames.nth(1).click(); await pg.wait_for_timeout(900)
    y1 = await y(pg)
    await pg.mouse.click(720, 880)
    check(f'{tag}: a click on the ground closes, through the caption\'s band', await gone(pg))
    await pg.wait_for_timeout(300)
    # Keys pressed while the viewer is still fading in.
    await frames.nth(1).click()
    for key in ('End', 'PageDown', 'Space', 'Enter'):
        await pg.keyboard.press(key)
    await pg.wait_for_timeout(1000)
    check(f'{tag}: keys pressed as it fades in neither scroll nor leave the page', abs(await y(pg) - y1) <= 1 and pg.url.endswith(f'{slug}/index.html') and not await gone(pg, 100), [await y(pg), y1])
    await pg.keyboard.press('Enter'); await pg.wait_for_timeout(400)
    check(f'{tag}: Enter with the viewer open does not leave the page', pg.url.endswith(f'{slug}/index.html') and not await gone(pg, 100))
    await pg.keyboard.press('Escape'); await gone(pg); await pg.wait_for_timeout(300)
    await frames.nth(1).click(); await pg.keyboard.press('Escape')
    check(f'{tag}: Esc pressed as it fades in still closes it', await gone(pg, 3000))
    await pg.wait_for_timeout(300)
    await frames.nth(1).click(); await pg.go_back()
    check(f'{tag}: Back pressed as it fades in still closes it', await gone(pg, 3000) and slug in pg.url)
    await pg.wait_for_timeout(300)
    # Back.
    await frames.nth(1).click(); await pg.wait_for_timeout(900)
    await pg.go_back()
    check(f'{tag}: Back closes the viewer', await gone(pg))
    check(f'{tag}: and stays on the page', slug in pg.url and abs(await y(pg) - y1) <= 1, [pg.url.split('/')[-2], await y(pg), y1])
    await pg.wait_for_timeout(300)
    await pg.go_back(); await pg.wait_for_load_state('load'); await pg.wait_for_timeout(500)
    check(f'{tag}: the next Back leaves for the page before', pg.url.endswith('/work/index.html'), pg.url)
    await pg.go_forward(); await pg.wait_for_load_state('load'); await pg.wait_for_timeout(900)
    check(f'{tag}: Forward returns to the project with the viewer closed', slug in pg.url and await gone(pg, 100))
    # The keyboard.
    frames = pg.locator(LINKS)
    await frames.nth(0).focus(); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(1100)
    k = await state(pg)
    check(f'{tag}: Enter on a picture opens it', bool(k and k['open']) and k['counter'] == f'1 / {n}')
    check(f'{tag}: the focus moves into the viewer', bool(k and k['inside']))
    order = []; rings = []
    for _ in range(8):
        await pg.keyboard.press('Tab')
        order.append(await pg.evaluate(FOCUS))
        rings.append(await pg.evaluate('() => { const a = document.activeElement; const c = getComputedStyle(a); return a.tagName === "BUTTON" ? c.outlineStyle + " " + c.outlineWidth : ""; }'))
    # Past the last button the focus goes to the browser's own bar, as from any dialog, and returns to the viewer.
    check(f'{tag}: Tab never lands on the page behind', all(o in ('viewer', 'none') for o in order), order)
    if engine != 'webkit':   # Safari keeps Tab for fields unless its owner asks for links and buttons as well
        check(f'{tag}: the keyboard\'s place shows on the viewer\'s buttons', any(rings) and all(r.startswith('solid 2px') for r in rings if r), [r for r in rings if r][:2])
    for _ in range(4):
        await pg.keyboard.press('Shift+Tab')
    check(f'{tag}: nor does Shift+Tab', await pg.evaluate(FOCUS) in ('viewer', 'none'), await pg.evaluate(FOCUS))
    await pg.keyboard.press('Escape'); await gone(pg); await pg.wait_for_timeout(300)
    check(f'{tag}: the focus returns to the picture', await pg.evaluate(FOCUS) == 'picture', await pg.evaluate(FOCUS))
    ring = await pg.evaluate('() => { const c = getComputedStyle(document.activeElement, "::after"); return c.borderTopStyle + " " + c.borderTopWidth; }')
    check(f'{tag}: with its ring inside the frame', ring == 'solid 2px', ring)
    await shot(pg, f'{tag}-ring')
    sheet = pg.locator('.project a.frame[data-sheet]').first
    if await sheet.count():
        await sheet.scroll_into_view_if_needed(); await pg.wait_for_timeout(900); await sheet.click(); await pg.wait_for_timeout(1200)
        await shot(pg, f'{tag}-sheet')
        await pg.keyboard.press('Escape'); await gone(pg)
    check(f'{tag}: nothing in the console', not errors, errors[:3])
    await b.close()


async def at_the_head(p, engine, base, found):
    """The picture at the head of a project page, a photograph or a drawing, does not open. The pictures below it
    do, and a page that is its lead and nothing else has no viewer at all."""
    b = await launch(p, engine)
    photo = next((f for f in found if HEADS[f[0]] == 'photo' and f[1] > 1), None)
    drawing = next((f for f in found if HEADS[f[0]] == 'drawing' and f[1] > 1), None)
    alone = next((f for f in found if f[1] == 0), None)
    for kind, page in (('photograph', photo), ('drawing', drawing)):
        if not page:
            continue
        slug, n, _, _ = page
        pg = await (await b.new_context(viewport={'width': 1440, 'height': 900})).new_page(); errors = []; watch(pg, errors)
        await pg.goto(f'{base}/work/{slug}/index.html'); await pg.wait_for_timeout(900)
        lead = pg.locator('.project-hero .frame')
        what = await lead.evaluate('el => [el.tagName, el.hasAttribute("href"), getComputedStyle(el).cursor, el.tabIndex]')
        check(f'{engine}: a {kind} at the head is a plain picture, not a link', what[0] == 'DIV' and not what[1] and what[2] not in ('zoom-in', 'pointer') and what[3] < 0, what)
        url = pg.url
        await lead.click(); await pg.wait_for_timeout(700)
        check(f'{engine}: and a click on the {kind} opens nothing', await gone(pg, 100) and pg.url == url and await pg.evaluate('JSON.stringify(history.state)') == 'null')
        await pg.locator(LINKS).first.scroll_into_view_if_needed(); await pg.wait_for_timeout(700)
        await pg.locator(LINKS).first.click(); await pg.wait_for_timeout(1000)
        s = await state(pg)
        want = await pg.locator(LINKS).first.get_attribute('href')
        check(f'{engine}: the first picture below the {kind} is the first in the viewer', bool(s) and s['counter'] == f'1 / {n}' and (s['src'] or '').split('-')[0] == want.split('/')[-1].split('-')[0], s and [s['counter'], s['src']])
        await pg.keyboard.press('End'); await pg.keyboard.press('ArrowRight'); await pg.wait_for_timeout(600)
        s = await state(pg)
        lead_file = (await pg.evaluate('document.querySelector(".project-hero img").currentSrc')).split('/')[-1].split('-')[0]
        check(f'{engine}: and the {kind} at the head is not among the viewer\'s pictures', bool(s) and s['counter'] == f'1 / {n}' and (s['src'] or '').split('-')[0] != lead_file, s and [s['counter'], s['src'], lead_file])
        check(f'{engine}: nothing in the console under a {kind} at the head', not errors, errors[:3])
        await pg.context.close()
        if engine != 'firefox':
            ctx = await b.new_context(**p.devices['iPhone 13']); pg = await ctx.new_page()
            await pg.goto(f'{base}/work/{slug}/index.html'); await pg.wait_for_timeout(900)
            url = pg.url
            await pg.locator('.project-hero .frame').tap(); await pg.wait_for_timeout(700)
            check(f'{engine} as a phone: a tap on the {kind} at the head opens nothing', await gone(pg, 100) and pg.url == url)
            await ctx.close()
    if alone:
        pg = await (await b.new_context(viewport={'width': 1440, 'height': 900})).new_page(); errors = []; watch(pg, errors)
        await pg.goto(f'{base}/work/{alone[0]}/index.html'); await pg.wait_for_timeout(900)
        what = await pg.evaluate('() => [document.querySelectorAll(".project .frame").length, document.querySelectorAll(".project a.frame").length, document.querySelector(".project-hero .frame").tagName, !!(window.PhotoSwipe || window.PhotoSwipeLightbox), !!document.querySelector("link[href*=photoswipe], script[src*=photoswipe]")]')
        check(f'{engine}: a page that is its lead and nothing else has no link and does not load the viewer', what == [1, 0, 'DIV', False, False], what)
        url = pg.url
        await pg.locator('.project-hero .frame').click(); await pg.wait_for_timeout(700)
        check(f'{engine}: and a click on its picture opens nothing', await gone(pg, 100) and pg.url == url and not errors, errors[:3])
        await pg.context.close()
    await b.close()


async def special(p, base, many, single, lifted, found):
    """One picture alone; a drawing on gray paper; less motion; a slow and a missing file; no scripts."""
    b = await launch(p, 'chromium')
    if single:
        pg = await (await b.new_context(viewport={'width': 1440, 'height': 900})).new_page()
        await pg.goto(f'{base}/work/{single[0]}/index.html'); await pg.wait_for_timeout(700)
        await pg.locator(LINKS).first.click(); await pg.wait_for_timeout(1100)
        s = await state(pg)
        check('one picture alone: no number, no arrows', bool(s) and not s['counterShown'] and all(a.endswith('/none') for a in s['arrows']), s and s['arrows'])
        await pg.context.close()
    # A drawing on gray paper keeps its lift in the viewer. Where no such drawing opens on any page (on December 3,
    # 2026 the one on the site, the Lime Kiln plan, stands at the head of its page), the check lends the lift to a
    # picture that does open, so that the day a gray sheet is set below a lead the viewer is known to carry it.
    pg = await (await b.new_context(viewport={'width': 1440, 'height': 900})).new_page()
    await pg.goto(f'{base}/work/{(lifted or many)[0]}/index.html'); await pg.wait_for_timeout(700)
    link = pg.locator('.project a.frame[style*="--lift"]').first if lifted else pg.locator(LINKS).first
    if not lifted:
        await link.evaluate('el => el.style.setProperty("--lift", "1.2")')
    lift = (await link.evaluate('el => el.style.getPropertyValue("--lift")')).strip()
    await link.scroll_into_view_if_needed(); await pg.wait_for_timeout(700); await link.click(); await pg.wait_for_timeout(1100)
    s = await state(pg)
    check('a drawing on gray paper keeps its lift in the viewer', bool(s) and bool(lift) and f'brightness({lift})' in (s['filter'] or ''), s and s['filter'])
    await shot(pg, 'lifted')
    await pg.context.close()
    # A picture whose file is smaller than its place on the page opens at the size it has on the page: at the
    # file's size it shrank under the click. (On December 3, 2026 the second photograph of Courthouse Square is one:
    # 640 pixels wide, 1,025 on the page in this window. With larger originals the check finds none and says so.)
    pg = await (await b.new_context(viewport={'width': 1440, 'height': 900})).new_page(); tried = False
    for slug, n, sizes, _ in found:
        if tried or not any(w < 1000 for w, h in sizes):
            continue
        await pg.goto(f'{base}/work/{slug}/index.html'); await pg.wait_for_timeout(600)
        i = await pg.evaluate(f'[...document.querySelectorAll("{LINKS}")].findIndex(a => a.querySelector("img").getBoundingClientRect().width > +a.dataset.pswpWidth + 1)')
        if i < 0:
            continue
        link = pg.locator(LINKS).nth(i)
        await link.scroll_into_view_if_needed(); await pg.wait_for_timeout(700)
        on = await link.evaluate('a => [a.querySelector("img").getBoundingClientRect().width, +a.dataset.pswpWidth]')
        await link.click(); await pg.wait_for_timeout(1100)
        s = await state(pg); tried = True
        check('a picture whose file is smaller than its place on the page opens as large as it stands there', bool(s) and abs(s['rect'][2] - on[0]) <= 1.5 and s['rect'][2] > on[1], [slug, s and s['rect'][2], round(on[0]), on[1]])
        await shot(pg, 'small-file')
    if not tried:
        print('note: no picture stands larger on the page than its file in a window 1,440 wide; nothing to check there')
    await pg.context.close()
    ctx = await b.new_context(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce')
    pg = await ctx.new_page()
    await pg.goto(f'{base}/work/{many[0]}/index.html'); await pg.wait_for_timeout(700)
    await pg.locator(LINKS).first.click(); await pg.wait_for_timeout(80)
    m = await pg.evaluate('() => { const p = document.querySelector(".pswp"); return p ? [getComputedStyle(p).opacity, p.style.getPropertyValue("--pswp-transition-duration")] : null; }')
    check('less motion: the viewer appears at once', bool(m) and float(m[0]) == 1 and m[1] == '0ms', m)
    await ctx.close()
    await b.close()


async def slow(p, base, many):
    """A file that arrives late shows "Loading"; one that never arrives says so."""
    slug, n, _, _ = many
    b = await launch(p, 'chromium')
    ctx = await b.new_context(viewport={'width': 1440, 'height': 900})
    pg = await ctx.new_page()
    await pg.goto(f'{base}/work/{slug}/index.html'); await pg.wait_for_timeout(1200)
    names = await pg.evaluate(f'[...document.querySelectorAll("{LINKS}")].map(a => a.getAttribute("href").split("/").slice(-1)[0].split("-")[0])')
    lost = names[n - 2]   # the last two pictures stand far down the page, which has not asked for their files yet

    async def handler(route):
        if route.request.resource_type == 'image' and '/photos/' in route.request.url:
            if f'/{lost}-' in route.request.url:
                await route.abort(); return
            await asyncio.sleep(3.2)
        await route.continue_()
    await ctx.route('**/*.jpg', handler)
    await pg.locator(LINKS).first.click(); await pg.wait_for_timeout(700)
    await pg.evaluate(f'window.pswp.goTo({n - 1})'); await pg.wait_for_timeout(2600)
    w = await pg.evaluate('() => { const w = document.querySelector(".pswp__preloader"); return [w.classList.contains("pswp__preloader--active"), getComputedStyle(w.querySelector(".pswp__word")).opacity, w.innerText]; }')
    check('a slow file: "Loading" stands beside the number', w[0] and float(w[1]) == 1 and w[2] == 'Loading', w)
    await pg.wait_for_timeout(2500)
    w = await pg.evaluate('() => { const w = document.querySelector(".pswp__preloader"); return [w.classList.contains("pswp__preloader--active"), getComputedStyle(w.querySelector(".pswp__word")).opacity]; }')
    check('and leaves when the file has arrived', not w[0] and float(w[1]) == 0, w)
    await pg.evaluate(f'window.pswp.goTo({n - 2})'); await pg.wait_for_timeout(1500)
    msg = await pg.evaluate('() => { const e = document.querySelector(".pswp .pswp__error-msg"); return e ? e.innerText : null; }')
    check('a file that never arrives: the viewer says so', msg == 'This picture could not be loaded.', msg)
    await b.close()
    b = await launch(p, 'chromium')
    pg = await (await b.new_context(viewport={'width': 1440, 'height': 900}, java_script_enabled=False)).new_page()
    await pg.goto(f'{base}/work/{slug}/index.html'); await pg.wait_for_timeout(500)
    await pg.locator(LINKS).nth(1).click(); await pg.wait_for_timeout(700)
    check('without scripts a picture\'s link opens its file', pg.url.endswith('.jpg'), pg.url.split('/')[-1])
    await b.close()


async def by_touch(p, engine, base, many):
    """A phone: a tap, a swipe, a double tap, two fingers, a drag down, Back."""
    tag = f'{engine} as a phone'
    slug, n, sizes, _ = many
    b = await launch(p, engine)
    ctx = await b.new_context(**p.devices['iPhone 13'])
    pg = await ctx.new_page(); errors = []; watch(pg, errors)
    await pg.goto(f'{base}/work/{slug}/index.html'); await pg.wait_for_timeout(900)
    frames = pg.locator(LINKS)
    await frames.nth(1).scroll_into_view_if_needed(); await pg.wait_for_timeout(900)
    await frames.nth(1).tap(); await pg.wait_for_timeout(1200)
    t = await state(pg)
    width = await pg.evaluate('innerWidth')
    check(f'{tag}: a tap opens the picture', bool(t and t['open']) and t['counter'] == f'2 / {n}')
    if not t:
        await b.close(); return
    check(f'{tag}: no arrows', all(a.startswith('hidden') for a in t['arrows']), t['arrows'])
    check(f'{tag}: the picture runs the width of the window', t['rect'][0] == 0 and t['rect'][2] == min(width, sizes[1][0]), t['rect'])
    await shot(pg, f'{engine}-phone')
    if engine == 'chromium':   # the gestures are sent through Chrome's own channel
        cdp = await ctx.new_cdp_session(pg)

        async def swipe(x0, y0, x1, y1, steps=8):
            await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x0, 'y': y0}]})
            for i in range(1, steps + 1):
                await cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x0 + (x1 - x0) * i / steps, 'y': y0 + (y1 - y0) * i / steps}]})
                await pg.wait_for_timeout(16)
            await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        await swipe(330, 420, 60, 420); await pg.wait_for_timeout(900)
        check(f'{tag}: a swipe moves on', (await state(pg))['counter'] == f'3 / {n}')
        await swipe(60, 420, 330, 420); await pg.wait_for_timeout(900)
        check(f'{tag}: a swipe the other way moves back', (await state(pg))['counter'] == f'2 / {n}')
        await pg.touchscreen.tap(195, 120); await pg.wait_for_timeout(700)
        check(f'{tag}: a tap hides the words', (await state(pg))['words'] is False)
        await shot(pg, f'{engine}-phone-bare')
        await pg.touchscreen.tap(195, 120); await pg.wait_for_timeout(700)
        check(f'{tag}: and a tap brings them back', (await state(pg))['words'] is True)
        before = (await state(pg))['rect']

        async def pinch(d0, d1, cx=195, cy=330, steps=12):
            await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': cx - d0, 'y': cy, 'id': 0}, {'x': cx + d0, 'y': cy, 'id': 1}]})
            for i in range(1, steps + 1):
                d = d0 + (d1 - d0) * i / steps
                await cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': cx - d, 'y': cy, 'id': 0}, {'x': cx + d, 'y': cy, 'id': 1}]})
                await pg.wait_for_timeout(16)
            await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        # A double tap is two taps and enlarges nothing. Two fingers are the one way to enlarge an open picture
        # (Thomas kept the pinch for phones, December 3, 2026): spread, they enlarge it toward its file's own
        # size and never past it; brought together, they return it; brought together again, they close it.
        await pg.touchscreen.tap(195, 330); await pg.wait_for_timeout(90); await pg.touchscreen.tap(195, 330); await pg.wait_for_timeout(800)
        d = await state(pg)
        check(f'{tag}: a double tap does not enlarge (two taps: the words go and return)', bool(d) and not d['zoomed'] and d['rect'] == before and d['words'] is True, d and [d['rect'], d['words']])
        await pinch(30, 90); await pg.wait_for_timeout(900)
        d = await state(pg)
        check(f'{tag}: two fingers spread enlarge the picture', bool(d) and d['zoomed'] and before[2] < d['rect'][2] <= sizes[1][0] + 1, d and f"{before[2]} to {d['rect'][2]} of {sizes[1][0]}")
        for _ in range(20):   # the caption fades out; give the fade time to end
            if not d or float(d['captionOpacity']) < 0.05:
                break
            await pg.wait_for_timeout(100); d = await state(pg)
        check(f'{tag}: the caption leaves while it is enlarged', bool(d) and float(d['captionOpacity']) < 0.05, d and d['captionOpacity'])
        await shot(pg, f'{engine}-phone-enlarged')
        await pinch(30, 190); await pg.wait_for_timeout(900)
        await pinch(30, 190); await pg.wait_for_timeout(900)
        d = await state(pg)
        check(f'{tag}: and never past its file\'s own size', bool(d) and d['zoomed'] and abs(d['rect'][2] - sizes[1][0]) <= 1, d and f"{d['rect'][2]} of {sizes[1][0]}")
        await pinch(170, 30); await pg.wait_for_timeout(900)
        d = await state(pg)
        for _ in range(20):
            if not d or float(d['captionOpacity']) > 0.95:
                break
            await pg.wait_for_timeout(100); d = await state(pg)
        check(f'{tag}: two fingers brought together return it, and its caption', bool(d) and not d['zoomed'] and d['rect'] == before and float(d['captionOpacity']) > 0.95, d and [d['rect'], d['captionOpacity']])
        await pinch(170, 30)
        check(f'{tag}: brought together again, they close the viewer', await gone(pg))
        await pg.wait_for_timeout(300)
        check(f'{tag}: and the history is as it was', await pg.evaluate('JSON.stringify(history.state)') == 'null' and slug in pg.url)
        await frames.nth(1).tap(); await pg.wait_for_timeout(1100)
        await swipe(195, 300, 195, 640, steps=10)
        check(f'{tag}: a drag down closes', await gone(pg))
        await pg.wait_for_timeout(300)
        await frames.nth(1).tap(); await pg.wait_for_timeout(1000)
    await pg.go_back()
    check(f'{tag}: Back closes the viewer and stays on the page', await gone(pg) and slug in pg.url)
    check(f'{tag}: nothing in the console', not errors, errors[:3])
    await ctx.close()
    # A phone held sideways.
    ctx = await b.new_context(viewport={'width': 844, 'height': 390}, device_scale_factor=3, is_mobile=engine != 'firefox', has_touch=True)
    pg = await ctx.new_page()
    await pg.goto(f'{base}/work/{slug}/index.html'); await pg.wait_for_timeout(900)
    await pg.locator(LINKS).nth(1).tap(); await pg.wait_for_timeout(1200)
    s = await state(pg)
    check(f'{tag}, held sideways: the picture keeps clear of the bar and the caption', bool(s) and s['rect'][1] >= 44 and s['rect'][1] + s['rect'][3] <= 390 - 44 + 1, s and s['rect'])
    await shot(pg, f'{engine}-phone-sideways')
    await b.close()


async def sweep(p, engine, base, found):
    """Every picture of every project page: it opens, loads, carries its own caption and number, and closes."""
    b = await launch(p, engine)
    pg = await (await b.new_context(viewport={'width': 1440, 'height': 900})).new_page(); errors = []; watch(pg, errors)
    # A video still loading when the sweep leaves its page is cut off by the browser, which reports the request as
    # failed; that is the leaving, not a fault of the page.
    pg.on('requestfailed', lambda r: None if r.url.endswith('.mp4') else errors.append('request failed: ' + r.url))
    bad = []; pictures = 0; plain = 0
    for slug, n, _, _ in found:
        await pg.goto(f'{base}/work/{slug}/index.html'); await pg.wait_for_timeout(350)
        links = await pg.evaluate(f'[...document.querySelectorAll("{LINKS}")].map(a => [a.getAttribute("href").split("/").slice(-1)[0], a.getAttribute("data-caption") || "", +a.dataset.pswpWidth, +a.dataset.pswpHeight, a.querySelector("img").getBoundingClientRect().width])')
        if len(links) != n: bad.append(f'{slug}: {len(links)} links in the page, {n} in its file')
        if not links:   # the page is its lead and nothing else: nothing opens, and the viewer is not loaded
            plain += 1
            if await pg.evaluate('!!(window.PhotoSwipe || window.PhotoSwipeLightbox)'): bad.append(f'{slug}: loads the viewer with nothing to open')
            continue
        await pg.locator(LINKS).first.click(); await pg.wait_for_timeout(500)
        for i, (name, cap, w, h, on_page) in enumerate(links):
            s = None
            for _ in range(50):
                s = await state(pg)
                if s and (s['error'] or s['loaded']):
                    break
                await pg.wait_for_timeout(100)
            pictures += 1
            wrong = []
            if not s or not (s['error'] or s['loaded']): wrong.append('did not load')
            else:
                if s['error']: wrong.append('could not be loaded')
                if len(links) > 1 and s['counter'] != f'{i + 1} / {len(links)}': wrong.append(f"number {s['counter']}")
                if s['caption'] != cap: wrong.append(f"caption {s['caption']!r}")
                if (s['src'] or '').split('-')[0] != name.split('-')[0]: wrong.append(f"file {s['src']}")
                if s['natural'] and s['natural'][0] and abs(s['natural'][0] / s['natural'][1] - w / h) > 0.004: wrong.append('proportions')
                # As large as its room allows (1,288 by 776 in this window) and no larger than its file; and where
                # the page shows a small file larger than the file is, as large as the page shows it and no larger.
                most = max(w, on_page); room = min(1440 - 152, (900 - 124) * w / h); due = min(most, room)
                if s['rect'] and s['rect'][2] > most + 1: wrong.append(f"enlarged past its file ({s['rect'][2]} of {w})")
                if s['rect'] and (s['rect'][2] > 1440 - 152 + 1 or s['rect'][3] > 900 - 124 + 1): wrong.append(f"outside its room {s['rect']}")
                if s['rect'] and s['rect'][2] < min(on_page, room) - 1.5: wrong.append(f"smaller than it stands on the page ({s['rect'][2]} against {on_page:.0f})")
                if s['rect'] and abs(s['rect'][2] - due) > 1.5: wrong.append(f"{s['rect'][2]} wide where {due:.0f} is due")
            if wrong: bad.append(f'{slug} {name}: ' + ', '.join(wrong))
            if i < len(links) - 1:
                await pg.keyboard.press('ArrowRight'); await pg.wait_for_timeout(60)
        await pg.keyboard.press('Escape')
        if not await gone(pg): bad.append(f'{slug}: did not close')
    check(f'{engine}: every picture that opens, on every project page ({len(found)} pages, {pictures} pictures, {plain} pages with nothing to open)', not bad and not errors, (bad + errors)[:4])
    await b.close()


async def main():
    built = subprocess.run(['node', 'build.js', '--portable', '--no-notes'], cwd=ROOT, capture_output=True, text=True)
    if built.returncode:
        sys.exit(built.stdout + built.stderr)
    found = pages()
    many = max(found, key=lambda f: f[1])
    single = next((f for f in found if f[1] == 1 and not f[3]), None)
    lifted = next((f for f in found if f[3]), None)
    sock = socket.socket(); sock.bind(('127.0.0.1', 0)); port = sock.getsockname()[1]; sock.close()
    server = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1', '--directory', BUILD], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f'http://127.0.0.1:{port}'
    await asyncio.sleep(1.0)
    try:
        async with async_playwright() as p:
            engines = []
            for engine in ('chromium', 'webkit', 'firefox'):
                try:
                    b = await launch(p, engine); await b.close(); engines.append(engine)
                except Exception as e:   # not installed here
                    print(f'skip {engine}: it is not installed ({str(e).splitlines()[0][:90]})')
            if 'chromium' not in engines:
                sys.exit('Chrome\'s engine is needed: python3 -m playwright install chromium')
            for engine in engines:
                await by_mouse(p, engine, base, many)
                await at_the_head(p, engine, base, found)
            await special(p, base, many, single, lifted, found)
            await slow(p, base, many)
            for engine in [e for e in engines if e != 'firefox']:   # Firefox has no phone to imitate
                await by_touch(p, engine, base, many)
            for engine in engines:
                await sweep(p, engine, base, found)
    finally:
        server.terminate()
    failed = [name for name, ok in results if not ok]
    print(f'\n{len(results) - len(failed)} of {len(results)} checks passed' + (': ' + '; '.join(failed) if failed else ''))
    sys.exit(1 if failed else 0)


asyncio.run(main())
