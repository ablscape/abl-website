#!/usr/bin/env python3
"""Prepare a full-sheet scan of one of the firm's drawings.

Trim the scanner's white margins from a sheet scan, measure its paper, and
write web sizes named NN-<width>.jpg into a project's photos folder.

Usage: prep_scans.py <scan.jpg> <photos_dir> <NN> [--white]

--white marks a sheet on white paper: no trim beyond the scanner's edge shadow,
and no lift. Prints the lift (255 / paper brightness) for gray paper.
"""
import os
import sys

import numpy as np
from PIL import Image, ImageOps

WIDTHS = (640, 1280, 1920, 2560)


def trim_box(gray, white=False):
    a = np.asarray(gray, dtype=np.float32)
    h, w = a.shape
    rows = np.median(a, axis=1)
    cols = np.median(a, axis=0)
    thr = 236
    if white:
        # White paper is the scanner's own white; cut only the dark edge of the bed.
        return (8, 8, w - 8, h - 8)
    t = 0
    while t < h and rows[t] >= thr:
        t += 1
    b = h
    while b > 0 and rows[b - 1] >= thr:
        b -= 1
    l = 0
    while l < w and cols[l] >= thr:
        l += 1
    r = w
    while r > 0 and cols[r - 1] >= thr:
        r -= 1
    pad = 6
    return (l + pad, t + pad, r - pad, b - pad)


def main():
    src, photos, nn = sys.argv[1:4]
    white = '--white' in sys.argv
    im = ImageOps.exif_transpose(Image.open(src)).convert('RGB')
    box = trim_box(im.convert('L'), white)
    im = im.crop(box)
    # Level the paper to white, channel by channel, so no lift is needed and a
    # blue-gray cast in the paper comes out with it.
    arr = np.asarray(im, dtype=np.float32)
    paper = [float(np.percentile(arr[..., c], 92)) for c in range(3)]
    for c in range(3):
        arr[..., c] = np.clip(arr[..., c] * (255.0 / paper[c]), 0, 255)
    im = Image.fromarray(arr.astype(np.uint8))
    lift = [round(255 / p, 2) for p in paper]
    os.makedirs(photos, exist_ok=True)
    widths = [w for w in WIDTHS if w <= im.width] or [im.width]
    for w in widths:
        hgt = round(im.height * w / im.width)
        out = im if w == im.width else im.resize((w, hgt), Image.LANCZOS)
        out.save(os.path.join(photos, f'{nn}-{w}.jpg'), 'JPEG', quality=82, progressive=True, optimize=True)
    print(f'{nn} {os.path.basename(src)} crop={box} size={im.size} paper={[round(p) for p in paper]} lift={lift}{" (white)" if white else ""}')


if __name__ == '__main__':
    main()
