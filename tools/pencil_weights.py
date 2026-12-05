#!/usr/bin/env python3
"""Draws the site's two pencil lines from one master.

The master (tools/pencil-master.png) is a stretch of the ground line from the firm's Jackson Avenue sections
(February 2019), straightened and made to repeat without a seam: 771 by 52 pixels, the line in rows 36 to 47,
at the strength every rule on the site had from November 22 to December 3, 2026.

The site draws two weights from it, as the firm's own sections do (on that sheet the ground line is twice the
width of the house's linework, 4 pixels against 2 in the 2,560-pixel scan, at nearly the same tone):

  static/assets/img/pencil-heavy.png  the line under a heading and any line a drawing stands on
  static/assets/img/pencil-light.png  the lines between the items of a list

Both keep the master's canvas and the line's place in it, so the stylesheet draws either as a background
14 pixels tall and nothing that stands on a line has to move. Change the numbers below and run

  python3 tools/pencil_weights.py

only when the firm asks for the lines darker, lighter, thicker or thinner; then build and look at Capabilities,
which carries both weights.
"""
import os
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MASTER = os.path.join(ROOT, 'tools', 'pencil-master.png')
OUT = os.path.join(ROOT, 'static', 'assets', 'img')

BAND = (33, 51)          # the rows that hold the line and its soft edges; scanner dust outside them is dropped
# "tone" darkens the graphite (1 leaves the master's gray, less is darker); "strength" is how much of the line is
# laid down (1 is the master's); "width" squeezes the line about its middle. The two below reproduce the mock-up
# Thomas approved on December 3, 2026 ("strength C" for the heavy line; the light line as a browser drew it there,
# two rows of pixels on an ordinary screen against the heavy line's three, with a little under half its ink).
HEAVY = dict(tone=0.60, strength=1.40)
LIGHT = dict(tone=0.78, strength=0.96, width=0.71)


def weight(master, tone, strength, width=1.0):
    a = master.astype(np.float64)
    top, bottom = BAND
    band = a[top:bottom]
    if width != 1.0:
        # Squeeze the line about its own middle. The work is done on color multiplied by opacity, so that the
        # white of the transparent paper does not bleed into the line's edges.
        pre = band.copy()
        pre[..., :3] *= pre[..., 3:4] / 255.0
        rows = max(1, int(round(band.shape[0] * width)))
        squeezed = np.stack([
            np.asarray(Image.fromarray(pre[..., c]).resize((band.shape[1], rows), Image.LANCZOS), dtype=np.float64)
            for c in range(4)
        ], axis=-1)
        alpha = np.clip(squeezed[..., 3:4], 0, 255)
        color = np.where(alpha > 0.5, squeezed[..., :3] / np.maximum(alpha, 0.5) * 255.0, 255.0)
        band = np.concatenate([np.clip(color, 0, 255), alpha], axis=-1)
        start = top + int(round((bottom - top - rows) / 2.0))
    else:
        start = top
    out = np.zeros_like(a)
    out[..., :3] = 255
    out[start:start + band.shape[0]] = band
    out[..., :3] = np.clip(out[..., :3] * tone, 0, 255)
    out[..., 3] = np.clip(out[..., 3] * strength, 0, 255)
    return Image.fromarray(np.rint(out).astype(np.uint8), 'RGBA')


def main():
    master = np.asarray(Image.open(MASTER).convert('RGBA'))
    for name, settings in (('pencil-heavy.png', HEAVY), ('pencil-light.png', LIGHT)):
        path = os.path.join(OUT, name)
        weight(master, **settings).save(path, optimize=True)
        print('wrote', os.path.relpath(path, ROOT))


if __name__ == '__main__':
    main()
