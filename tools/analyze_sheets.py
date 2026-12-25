# -*- coding: utf-8 -*-
"""分析 sheets 目录各图 alpha 列投影，看能切出几格。"""
import glob, os
from PIL import Image

SRC = r"D:\running\coastline-runner\assets\concepts\sheets"

def col_segments(im, alpha_th=24, gap_merge=6):
    w, h = im.size
    a = im.split()[3]
    px = a.load()
    cols = []
    for x in range(w):
        col = False
        for y in range(0, h, 2):
            if px[x, y] > alpha_th:
                col = True
                break
        cols.append(col)
    segs = []
    s = None
    for x in range(w):
        if cols[x] and s is None:
            s = x
        elif not cols[x] and s is not None:
            segs.append([s, x - 1]); s = None
    if s is not None:
        segs.append([s, w - 1])
    # merge small gaps
    out = []
    for seg in segs:
        if out and seg[0] - out[-1][1] <= gap_merge:
            out[-1][1] = seg[1]
        else:
            out.append(seg)
    # filter tiny
    out = [s for s in out if s[1] - s[0] > 12]
    return out

for p in sorted(glob.glob(os.path.join(SRC, "*.png"))):
    im = Image.open(p).convert("RGBA")
    segs = col_segments(im)
    name = os.path.basename(p).replace(".png", "")
    print(name, im.size, "segs=%d" % len(segs), [(a, b, b - a + 1) for a, b in segs][:10])