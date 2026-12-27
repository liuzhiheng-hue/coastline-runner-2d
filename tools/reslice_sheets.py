# -*- coding: utf-8 -*-
"""按连通域从原始动作设定表重新切片（替代旧的等宽切列）。

旧切法按固定列宽（2047/4）一刀切，设定表里宽幅的招式/技能画面会跨列，
导致帧被截断或混入相邻帧碎片。这里改为：
  1) 色差阈值仅定位姿势，不参与最终透明度判定。
  2) 按连通域分配碎片，逐块从外部洪泛抠底，保留内部暗部。
  3) 半透明轮廓去底色，统一帧高。需要 Pillow、NumPy、SciPy。
可设环境变量 WASTELAND_PACK 指向含 bosses 和 minions 的素材包根目录。

用法: python tools/reslice_sheets.py <dry_out_dir>   # 输出到 dry_out_dir 不覆盖正式素材
      python tools/reslice_sheets.py                  # 直接覆盖 assets/sprites 下 wb*/wm*
"""
import os
import sys
from scipy import ndimage as ndi

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PACK = os.environ.get("WASTELAND_PACK", os.path.join(ROOT, "_wasteland_pack", "末世废土素材包"))
OUT_SPR = os.path.join(ROOT, "assets", "sprites")

# 注意：设定表按主题命名，素材目录按 Boss/小怪编号命名——对照关系必须与 BOSS_DEFS / MOB_DEFS 一致：
#   wb1 沙暴巨蝎=highway，wb5 沙海巨虫=dunes；wm1 沙豺=highway，wm5 寄居蟹=dunes
BOSS_SHEETS = [
    ("highway_boss_actions.png", "wb1"),
    ("industrial_boss_actions.png", "wb2"),
    ("toxic_boss_actions.png", "wb3"),
    ("frozen_boss_actions.png", "wb4"),
    ("dunes_boss_actions.png", "wb5"),
    ("metro_boss_actions.png", "wb6"),
]
MOB_SHEETS = [
    ("highway_minion.png", "wm1"),
    ("industrial_minion.png", "wm2"),
    ("toxic_minion.png", "wm3"),
    ("frozen_minion.png", "wm4"),
    ("dunes_minion.png", "wm5"),
    ("metro_minion.png", "wm6"),
]


def matte(rgb, distance, region, bg, threshold):
    # 只允许与外部连通的近背景色穿过。闭运算封住细小断口，保留腿间等大空隙。
    solid = (distance > threshold) & region
    sealed = ndi.binary_closing(solid, iterations=2, border_value=0)
    outside = ~ndi.binary_fill_holes(solid | sealed)
    inside = region & ~outside
    # 仅在轮廓的一个像素内做软过渡，防止把深色铠甲当成半透明。
    edge = inside & ~ndi.binary_erosion(inside)
    alpha = inside.astype(np.float32)
    alpha[edge] = np.clip((distance[edge] - threshold * .8) / 45, 0, 1)
    clean = rgb.astype(np.float32)
    clean[edge] = bg + (clean[edge] - bg) / np.maximum(.38, alpha[edge, None])
    return Image.fromarray(np.dstack((clean.clip(0, 255), alpha * 255)).astype(np.uint8))


def bbox_gap(a, b):
    """两个 bbox (x0,y0,x1,y1) 之间的最小距离（不相交时为斜边欧氏距离，相交为 0）"""
    dx = max(0, max(a[0] - b[2], b[0] - a[2]))
    dy = max(0, max(a[1] - b[3], b[1] - a[3]))
    return (dx * dx + dy * dy) ** 0.5


def slice_sheet(png_path, expected, target_h, dilate_r):
    im = Image.open(png_path).convert("RGB")
    a = np.asarray(im).astype(np.int16)
    bg = np.median(a[:8].reshape(-1, 3), axis=0)
    distance = np.abs(a - bg).sum(axis=2)
    m = distance > 60
    dy, dx = np.ogrid[-dilate_r:dilate_r + 1, -dilate_r:dilate_r + 1]
    md = ndi.binary_dilation(m, structure=dx*dx + dy*dy <= dilate_r**2)
    lab, k = ndi.label(md[::2, ::2])
    comps = []  # (area, x0, y0, x1, y1, label)
    for i in range(1, k + 1):
        ys, xs = np.nonzero(lab == i)
        if len(ys) < 30:
            continue
        comps.append([int(len(ys)), int(xs.min()) * 2, int(ys.min()) * 2, int(xs.max()) * 2 + 1, int(ys.max()) * 2 + 1, i])
    big = [c for c in comps if c[0] >= 1500]
    small = [c for c in comps if c[0] < 1500]
    if len(big) < expected:
        raise RuntimeError(f"{os.path.basename(png_path)}: 只找到 {len(big)} 个大块 < {expected}")
    if len(big) > expected:
        big.sort(key=lambda c: -c[0])
        for extra in big[expected:]:
            small.append(extra)
        big = big[:expected]
    # 小碎屑并入最近的帧
    members = {c[5]: [c[5]] for c in big}
    box = {c[5]: c[1:5] for c in big}
    for s in small:
        best, bd = None, 1e18
        for b in big:
            g = bbox_gap(s[1:5], box[b[5]])
            if g < bd:
                bd, best = g, b[5]
        if best is not None and bd <= 90:
            members[best].append(s[5])
    # 阅读顺序：按行带（高/2）再按 x
    H = im.height
    if expected == 4:  # 小怪是单行，跳跃姿势的中心可能落在中线两侧
        big.sort(key=lambda c: c[1])
    else:
        big.sort(key=lambda c: (int(((c[2] + c[4]) * 0.5) // (H * 0.5)), c[1]))
    frames = []
    lab_up = np.repeat(np.repeat(lab, 2, axis=0), 2, axis=1)[:m.shape[0], :m.shape[1]]
    for c in big:
        regions = np.isin(lab_up, members[c[5]])
        ys, xs = np.nonzero(regions)
        crop = np.s_[ys.min():ys.max()+1, xs.min():xs.max()+1]
        threshold = 34 if os.path.basename(png_path).startswith('dunes_boss') else 22
        out = matte(a[crop], distance[crop], regions[crop], bg, threshold)
        out = out.crop(out.getbbox())
        w2 = max(1, round(out.width * target_h / out.height))
        out = out.resize((w2, target_h), Image.Resampling.LANCZOS)
        # 缩图会让原来通向外缘的细缝变为封闭小孔，修复 ≤32px 的残留，保留蛛网和肢体间隙。
        pixels = np.array(out)
        mask = pixels[..., 3] >= 128
        holes, count = ndi.label(ndi.binary_fill_holes(mask) & ~mask)
        if count:
            fill = (holes > 0) & (np.bincount(holes.ravel())[holes] <= 32)
            pixels[fill, :3] = bg
            pixels[fill, 3] = 255
        frames.append(Image.fromarray(pixels))
    return frames


def main():
    dry = sys.argv[1] if len(sys.argv) > 1 else None
    jobs = [(os.path.join(PACK, "bosses", s), d, 7, 340, 6) for s, d in BOSS_SHEETS] + \
           [(os.path.join(PACK, "minions", s), d, 4, 170, 5) for s, d in MOB_SHEETS]
    ok = True
    for png, folder, expected, th, dr in jobs:
        try:
            frames = slice_sheet(png, expected, th, dr)
        except Exception as e:  # noqa: BLE001
            print("SKIP", folder, e)
            ok = False
            continue
        base = os.path.join(OUT_SPR, "bosses" if folder.startswith("wb") else "mobs", folder)
        if dry:
            base = os.path.join(dry, folder)
        os.makedirs(base, exist_ok=True)
        for i, fr in enumerate(frames, 1):
            fr.save(os.path.join(base, f"f0{i}.webp"), "WEBP", quality=92, method=6)
        print("OK", folder, [f"{f.width}x{f.height}" for f in frames])
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())