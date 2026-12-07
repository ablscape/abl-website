#!/usr/bin/env python3
"""Check that no word of the returned links, and not the "abl", is cut by the side of a photograph.

Over a photograph the links and the mark are white; over the page and over drawings they are dark. Each picture
carries its own copy, so the look changes exactly at a picture's edge, and where a picture's side falls inside a
word the word came out in pieces (Thomas, December 3, 2026, of "Contact" on the Work page: "it looks weird"). The
script's "whole" (static/assets/js/site.js) lays a strip of one look over the rest of such a word. This check
builds the pages (node build.js --portable --no-notes), opens every one of them at a range of window widths and
works out, from the pictures and the strips as the browser laid them out, the look each part of each word would
be drawn in at every height of the page. A word must come out in one look at every height. It then looks at the
screen itself in two places (the Work page 780 wide, the home page's tiles in a low window): with the page's own
dark copy of the links hidden, no pixel of a word kept white may change, or the dark copy was showing through
(in Safari and Firefox it did, as a dark tick at each picture's edge, until a patch of paper went under the word).

Usage:
    python3 tools/check_whole.py            # everything (about ten minutes)
    python3 tools/check_whole.py --screen   # the two looks at the screen only

It needs Playwright, as tools/check_viewer.py does (pip install playwright; python3 -m playwright install
chromium webkit firefox), and Pillow (pip install pillow), and uses whichever of the three engines are installed.
"""
import asyncio
import glob
import os
import socket
import subprocess
import sys

try:
    from playwright.async_api import async_playwright
except ImportError:
    sys.exit(__doc__)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILD = os.path.join(ROOT, 'preview')
WIDTHS = [390, 560, 700, 780, 800, 820, 900, 1024, 1100, 1200, 1280, 1440, 1680, 1920, 2560]

# In the page: for each word and the mark, at every height between the heads and feet of the photographs near it,
# the look of each half pixel across it: a strip's if a strip lies there, else white over a photograph, else dark.
# A run of the other look narrower than a pixel and a half is let pass, as the script lets it: the seam at a
# picture's edge, or a word whose box reaches that far over one.
LOOKS = r'''() => {
  const sy = window.pageYOffset;
  const frames = [...document.querySelectorAll('.carries-mark')].map(f => { const r = f.getBoundingClientRect(); return { photo: f.hasAttribute('data-photo'), l: r.left, r: r.right, t: r.top + sy, b: r.bottom + sy }; }).filter(f => f.r - f.l >= 2 && f.b - f.t >= 2);
  const photos = frames.filter(f => f.photo);
  const strips = [...document.querySelectorAll('.look-strip')].map(s => { const r = s.getBoundingClientRect(); const c = s.classList; const pad = c.contains('fades-both') ? [14, 14] : c.contains('fades-left') ? [14, 0] : c.contains('fades-right') ? [0, 14] : [0, 0]; const w = s.querySelector('.is-whole'); return { white: c.contains('is-white'), what: w ? w.textContent : 'abl', l: r.left + pad[0], r: r.right - pad[1], t: r.top + sy, b: r.bottom + sy }; });
  const things = [...document.querySelectorAll('body > .float-links span')].map(s => { const r = s.getBoundingClientRect(); return { what: s.textContent, l: r.left, r: r.right }; });
  const m = document.querySelector('body > .travel-mark');
  if (m) { const r = m.getBoundingClientRect(); things.push({ what: 'abl', l: r.left, r: r.right }); }
  const cut = []; const kept = []; let heights = 0;
  for (const thing of things) {
    if (thing.r - thing.l < 2) continue;
    const near = photos.filter(p => p.r > thing.l - 60 && p.l < thing.r + 60);
    const edges = [...new Set(near.flatMap(p => [p.t, p.b]))].sort((a, b) => a - b);
    for (let k = 0; k < edges.length - 1; k += 1) {
      if (edges[k + 1] - edges[k] < 0.5) continue;
      const y = (edges[k] + edges[k + 1]) / 2;
      heights += 1;
      const runs = { plain: [], drawn: [] };
      for (const withStrips of [false, true]) {
        let last = null; const list = withStrips ? runs.drawn : runs.plain;
        for (let x = thing.l + 0.25; x < thing.r; x += 0.5) {
          let look = photos.some(p => p.l <= x && x < p.r && p.t <= y && y < p.b) ? 'white' : 'dark';
          if (withStrips) for (const s of strips) if (s.what === thing.what && s.l <= x && x < s.r && s.t <= y && y < s.b) look = s.white ? 'white' : 'dark';
          if (last && last.look === look) last.width += 0.5; else { last = { look, width: 0.5 }; list.push(last); }
        }
      }
      const pieces = list => { const wide = list.filter(r => r.width >= 1.5); return new Set(wide.map(r => r.look)).size; };
      if (pieces(runs.plain) > 1) kept.push(thing.what);
      if (pieces(runs.drawn) > 1) cut.push(thing.what + ' at ' + Math.round(y) + ': ' + runs.drawn.map(r => r.look + ' ' + r.width).join(', '));
    }
  }
  return { cut, kept, strips: strips.length, heights, things: things.length };
}'''

results = []


def check(name, ok, detail=''):
    results.append((name, ok))
    print(('ok   ' if ok else 'FAIL ') + name + (f'  [{detail}]' if detail != '' else ''))


async def go(pg, url):
    for attempt in range(3):            # the small server behind this check can drop a request when many pages ask at once
        try:
            await pg.goto(url); await pg.wait_for_load_state('load'); return
        except Exception:
            if attempt == 2: raise
            await pg.wait_for_timeout(1500)


HIDE_PAGE = 'body > .float-links, body > .travel-mark { visibility: hidden !important; }'
SCENES = [('work/index.html', 780, 600, 60), ('index.html', 1024, 340, 10)]     # page, width, height, how far to scroll back up (the home page's tiles reach the links only in a low window)


async def looks(pg):
    """The page's looks once it has settled: a cut seen while the strips are being laid again (after a picture
    loads, or the window changes) is looked at again, twice at most, before it counts."""
    r = await pg.evaluate(LOOKS)
    for again in range(2):
        if not r['cut']:
            break
        await pg.wait_for_timeout(700)
        r = await pg.evaluate(LOOKS)
    return r


async def one_width(b, base, pages, width):
    cut = []; kept = 0; strips = 0; heights = 0; errors = []
    pg = await (await b.new_context(viewport={'width': width, 'height': 900})).new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    for path in pages:
        await go(pg, f'{base}/{path}')
        await pg.evaluate('document.fonts.ready'); await pg.wait_for_timeout(120)
        r = await looks(pg)
        cut += [f'{path} at {width}: {c}' for c in r['cut']]; kept += len(r['kept']); strips += r['strips']; heights += r['heights']
    # The Work page's buttons rearrange its list: the strips must follow.
    await go(pg, f'{base}/work/index.html'); await pg.evaluate('document.fonts.ready')
    for i in range(await pg.locator('[data-filter]').count()):
        await pg.locator('[data-filter]').nth(i).click(); await pg.wait_for_timeout(250)
        r = await looks(pg)
        cut += [f'work, button {i + 1}, at {width}: {c}' for c in r['cut']]; kept += len(r['kept']); strips += r['strips']; heights += r['heights']
    # And a window made wider or narrower after the page has loaded.
    await pg.set_viewport_size({'width': width + 37, 'height': 900}); await pg.wait_for_timeout(350)
    r = await looks(pg)
    cut += [f'work resized to {width + 37}: {c}' for c in r['cut']]; kept += len(r['kept'])
    await pg.context.close()
    return cut, kept, strips, heights, errors


async def show_through(b, base):
    """On the screen: hide the page's own copies; a word kept white must not change by a pixel."""
    from PIL import Image, ImageChops
    import io
    worst = 0; seen = 0; notes = []
    for path, w, h, back in SCENES:
        pg = await (await b.new_context(viewport={'width': w, 'height': h})).new_page()
        await go(pg, f'{base}/{path}'); await pg.evaluate('document.fonts.ready'); await pg.wait_for_timeout(700)
        bands = sorted(set(map(tuple, await pg.evaluate('[...document.querySelectorAll(".look-strip.is-white")].map(s => [s.getBoundingClientRect().top + pageYOffset, s.getBoundingClientRect().bottom + pageYOffset])'))))
        if not bands:
            notes.append(f'{path} at {w}: no word is kept white'); await pg.context.close(); continue
        y = (bands[0][0] + bands[0][1]) / 2
        await pg.mouse.move(w / 2, h / 2)
        for attempt in range(4):        # the links return on a scroll back up; an engine under load can miss one
            await pg.evaluate(f'window.scrollTo(0, {y - 40 + back})'); await pg.wait_for_timeout(500)
            await pg.mouse.wheel(0, -back); await pg.wait_for_timeout(1200)
            if await pg.evaluate("document.documentElement.classList.contains('nav-on')"): break
            await pg.evaluate('window.scrollTo(0, 0)'); await pg.wait_for_timeout(300)
        boxes = await pg.evaluate("""() => document.documentElement.classList.contains('nav-on') ? [...document.querySelectorAll('.look-strip.is-white')].map(s => { const r = s.getBoundingClientRect(); const b = (s.querySelector('.is-whole') || s.querySelector('.travel-mark')).getBoundingClientRect(); return r.top < b.top && r.bottom > b.bottom ? [b.left - 3, b.top - 3, b.right + 3, b.bottom + 3] : null; }).filter(Boolean) : []""")
        if not boxes:
            notes.append(f'{path} at {w}: the links did not return, or no strip came under them'); await pg.context.close(); continue
        clip = {'x': 0, 'y': 0, 'width': w, 'height': 110}
        before = Image.open(io.BytesIO(await pg.screenshot(clip=clip))).convert('RGB')
        await pg.add_style_tag(content=HIDE_PAGE); await pg.wait_for_timeout(250)
        after = Image.open(io.BytesIO(await pg.screenshot(clip=clip))).convert('RGB')
        diff = ImageChops.difference(before, after).convert('L')
        for box in boxes:
            seen += 1
            worst = max(worst, diff.crop(tuple(int(round(v)) for v in box)).getextrema()[1])
        await pg.context.close()
    return worst, seen, notes


async def one_engine(p, engine, base, pages):
    try:
        kw = {'executable_path': os.environ['CHROME']} if engine == 'chromium' and os.environ.get('CHROME') else {}
        b = await getattr(p, engine).launch(**kw)
    except Exception as e:   # not installed here
        print(f'skip {engine}: it is not installed ({str(e).splitlines()[0][:90]})')
        return
    gate = asyncio.Semaphore(3)

    async def gated(width):
        async with gate:
            return await one_width(b, base, pages, width)
    parts = await asyncio.gather(*[gated(w) for w in (WIDTHS if '--screen' not in sys.argv else [])])
    cut = [c for part in parts for c in part[0]]; kept = sum(part[1] for part in parts); strips = sum(part[2] for part in parts)
    heights = sum(part[3] for part in parts); errors = [e for part in parts for e in part[4]]
    worst, seen, notes = await show_through(b, base)
    await b.close()
    if '--screen' in sys.argv:
        check(f'{engine}: on the screen the page\'s dark copy does not show through a word kept white ({seen} words looked at; a pixel changed by at most {worst} of 255)', seen >= 2 and worst <= 12, notes or [seen, worst])
        return
    check(f'{engine}: no word and no mark is cut by the side of a photograph ({len(pages)} pages at {len(WIDTHS)} widths, {heights} heights looked at)', not cut, cut[:4])
    check(f'{engine}: the rule had work to do ({kept} places where a side would have cut one, {strips} strips laid)', kept > 0 and strips > 0, [kept, strips])
    check(f'{engine}: on the screen the page\'s dark copy does not show through a word kept white ({seen} words looked at; a pixel changed by at most {worst} of 255)', seen >= 2 and worst <= 12, notes or [seen, worst])
    check(f'{engine}: nothing in the console', not errors, errors[:3])


async def main():
    built = subprocess.run(['node', 'build.js', '--portable', '--no-notes'], cwd=ROOT, capture_output=True, text=True)
    if built.returncode:
        sys.exit(built.stdout + built.stderr)
    pages = ['index.html'] + [p + '/index.html' for p in ('work', 'people', 'capabilities', 'process', 'contact')]
    pages += sorted('work/' + os.path.basename(os.path.dirname(f)) + '/index.html' for f in glob.glob(os.path.join(BUILD, 'work', '*', 'index.html')))
    sock = socket.socket(); sock.bind(('127.0.0.1', 0)); port = sock.getsockname()[1]; sock.close()
    server = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1', '--directory', BUILD], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f'http://127.0.0.1:{port}'
    await asyncio.sleep(1.0)
    try:
        async with async_playwright() as p:
            await asyncio.gather(*[one_engine(p, engine, base, pages) for engine in ('chromium', 'webkit', 'firefox')])
    finally:
        server.terminate()
    failed = [name for name, ok in results if not ok]
    print(f'\n{len(results) - len(failed)} of {len(results)} checks passed' + (': ' + '; '.join(failed) if failed else ''))
    sys.exit(1 if failed else 0)


asyncio.run(main())
