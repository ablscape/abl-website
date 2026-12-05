#!/usr/bin/env python3
"""Level the plan of the Virginia Tech War Memorial Honor Court.

The sheet was scanned about half a degree clockwise: its frame, its title and
the drawing all fall to the right (the Alumni Mall by 0.6 degrees, the plaza by
0.5). The twelve labels inside the plan were set on a computer after the scan
and are level, which is what makes the slope show. This turns the drawing by
0.55 degrees, which levels the plaza and the mall to within a pixel, and keeps
each label level by moving it as a block to where its middle lands. Nothing is
redrawn.

Usage:
    python3 tools/level_vt_plan.py "<VT VA Tech War Mem small.tif>" plan.png
    python3 tools/prepare_photos.py content/projects/virginia-tech-war-memorial plan.png

The original is the firm's file "VT VA Tech War Mem small.tif" (3300 x 2049
pixels, the whole sheet with its frame and title), in the firm's Dropbox under
img/Originals. The site shows the part of the sheet inside its frame (CROP).

Needs numpy, Pillow and OpenCV:  pip install numpy pillow opencv-python-headless
"""
import math
import sys

import cv2
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None

THETA = 0.55                               # degrees the drawing is turned, counterclockwise
CROP = (98.2, 194.9, 3235.0, 1763.3)       # the part of the sheet the site shows, in the sheet's pixels
OUT = (3137, 1568)                         # that part at the sheet's own resolution
LABELS = {                                 # the level labels: tight boxes of their letters, in the sheet's pixels
    'DRILL FIELD': (127, 904, 237, 962),
    'WAR MEMORIAL COURT': (703, 912, 836, 990),
    'TORGERSEN HALL': (1488, 368, 1783, 381),
    'GARDEN north': (1624, 586, 1747, 599),
    'STONE PLAZA': (1295, 856, 1729, 869),
    'BOLLARD (TYP.)': (2243, 861, 2390, 877),
    'FLUSH LIGHT BAND': (1307, 1038, 1498, 1052),
    'ALUMNI MALL': (2494, 959, 2864, 972),
    'GARDEN south': (1613, 1259, 1750, 1273),
    'BRIDGE': (1919, 1224, 1987, 1237),
    'NEWMAN LIBRARY': (1485, 1547, 1787, 1560),
    'SQUIRES STUDENT CENTER': (2681, 1628, 3143, 1645),
}
MX, MY, SIGMA = 12, 9, 2.0                 # margin around a label's letters, and the softness of the patch's edge


def level(source, theta_deg=THETA, keep_labels=True):
    src = np.asarray(Image.open(source).convert('RGB')).astype(np.float32)
    th = math.radians(theta_deg)
    cs, sn = math.cos(th), math.sin(th)
    cx, cy = (CROP[0] + CROP[2]) / 2, (CROP[1] + CROP[3]) / 2
    c0x, c0y = OUT[0] / 2, OUT[1] / 2
    # output -> source: a level line in the output is a line falling to the right by theta in the source
    inv = np.float32([[cs, -sn, cx - cs * c0x + sn * c0y], [sn, cs, cy - sn * c0x - cs * c0y]])
    out = cv2.warpAffine(src, inv, OUT, flags=cv2.INTER_LANCZOS4 | cv2.WARP_INVERSE_MAP,
                         borderMode=cv2.BORDER_REPLICATE)
    if keep_labels and theta_deg:
        for x0, y0, x1, y1 in LABELS.values():
            lx, ly = (x0 + x1) / 2, (y0 + y1) / 2                      # the label's middle on the sheet
            px = c0x + cs * (lx - cx) + sn * (ly - cy)                  # where that middle lands after the turn
            py = c0y - sn * (lx - cx) + cs * (ly - cy)
            hw, hh = (x1 - x0) / 2 + MX, (y1 - y0) / 2 + MY
            pad = int(4 * SIGMA) + 2
            u0, v0 = int(math.floor(px - hw)) - pad, int(math.floor(py - hh)) - pad
            u1, v1 = int(math.ceil(px + hw)) + pad, int(math.ceil(py + hh)) + pad
            u0, v0, u1, v1 = max(u0, 0), max(v0, 0), min(u1, OUT[0]), min(v1, OUT[1])
            w, h = u1 - u0, v1 - v0
            shift = np.float32([[1, 0, lx - px + u0], [0, 1, ly - py + v0]])   # patch pixel -> sheet pixel, no turn
            patch = cv2.warpAffine(src, shift, (w, h), flags=cv2.INTER_LANCZOS4 | cv2.WARP_INVERSE_MAP,
                                   borderMode=cv2.BORDER_REPLICATE)
            mask = np.zeros((h, w), np.float32)
            a0, b0 = int(round(px - hw - u0)), int(round(py - hh - v0))
            a1, b1 = int(round(px + hw - u0)), int(round(py + hh - v0))
            mask[max(b0, 0):b1, max(a0, 0):a1] = 1
            mask = cv2.GaussianBlur(mask, (0, 0), SIGMA)[..., None]
            out[v0:v1, u0:u1] = out[v0:v1, u0:u1] * (1 - mask) + patch * mask
    return Image.fromarray(np.clip(np.rint(out), 0, 255).astype(np.uint8), 'RGB')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    level(sys.argv[1]).save(sys.argv[2])
    print('wrote', sys.argv[2])
