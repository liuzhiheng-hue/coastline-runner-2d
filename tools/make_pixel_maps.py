# -*- coding: utf-8 -*-
"""把像素风背景原图（image_edit 生成的 2047×1152 PNG）量化成游戏用的 2D 像素网格背景：
 - 用 BOX 平均缩到 640×360 的像素网格（中景层按 2048 宽绘制 → 1 个像素 ≈ 3.2 逻辑 px）
 - 自适应色板 64 色、无抖动 → 硬边色块（有限色板像素风）
 - 存成无损 webp：assets/maps/map1_ruin_city_px.webp / map2_ruin_overpass_px.webp / map3_ruin_village_px.webp
用法: python tools/make_pixel_maps.py <原图目录>   （目录里放 map1.png / map2.png / map3.png）
"""
import os
import sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "maps")
PAIRS = [
    ("map1.png", "map1_ruin_city_px.webp"),
    ("map2.png", "map2_ruin_overpass_px.webp"),
    ("map3.png", "map3_ruin_village_px.webp"),
]
GRID = (640, 360)
COLORS = 64


def convert(src, dst):
    im = Image.open(src).convert("RGB")
    small = im.resize(GRID, Image.BOX)
    dither = getattr(getattr(Image, "Dither", Image), "NONE", Image.NONE) if hasattr(Image, "NONE") else Image.Dither.NONE
    q = small.quantize(colors=COLORS, method=Image.MEDIANCUT, dither=dither).convert("RGB")
    q.save(dst, "WEBP", lossless=True, method=6)
    print("saved", os.path.basename(dst), q.size, os.path.getsize(dst) // 1024, "KB")


def main():
    src_dir = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "assets", "maps", "px_src")
    for a, b in PAIRS:
        s = os.path.join(src_dir, a)
        if not os.path.exists(s):
            print("missing", s)
            continue
        convert(s, os.path.join(OUT, b))


if __name__ == "__main__":
    main()