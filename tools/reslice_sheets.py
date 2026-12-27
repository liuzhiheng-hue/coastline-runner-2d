# -*- coding: utf-8 -*-
"""按连通域从原始动作设定表重新切片（替代旧的等宽切列）。

旧切法按固定列宽（2047/4）一刀切，设定表里宽幅的招式/技能画面会跨列，
导致帧被截断或混入相邻帧碎片。这里改为：
  1) 背景色 = 顶行中位数；diff = |rgb-bg| 之和 > 60 视为前景；
  2) 膨胀后做连通域标记（2x 降采样提速）；
  3) 面积大的连通域 = 帧主体（Boss 7 个 / 小怪 4 个），小的碎屑按包围盒距离并入最近的帧；
  4) 每帧单独出 RGBA（alpha = 前景 & 该帧区域），裁 bbox，高度缩到目标值，存 webp。

用法: python tools/reslice_sheets.py <dry_out_dir>   # 输出到 dry_out_dir 不覆盖正式素材
      python tools/reslice_sheets.py                  # 直接覆盖 assets/sprites 下 wb*/wm*
"""
import os
import sys
from collections import deque

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PACK = os.path.join(ROOT, "_wasteland_pack", "末世废土素材包")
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


def dilate(mask, r):
    out = mask.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            if dx * dx + dy * dy > r * r:
                continue
            out |= np.roll(np.roll(mask, dy, axis=0), dx, axis=1)
    return out


def label(mask):
    h, w = mask.shape
    lab = np.zeros((h, w), np.int32)
    cur = 0
    ys, xs = np.nonzero(mask)
    for y0, x0 in zip(ys, xs):
        if lab[y0, x0]:
            continue
        cur += 1
        dq = deque([(y0, x0)])
        lab[y0, x0] = cur
        while dq:
            y, x = dq.popleft()
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not lab[ny, nx]:
                    lab[ny, nx] = cur
                    dq.append((ny, nx))
    return lab, cur


def bbox_gap(a, b):
    """两个 bbox (x0,y0,x1,y1) 之间的最小距离（不相交时为斜边欧氏距离，相交为 0）"""
    dx = max(0, max(a[0] - b[2], b[0] - a[2]))
    dy = max(0, max(a[1] - b[3], b[1] - a[3]))
    return (dx * dx + dy * dy) ** 0.5


def slice_sheet(png_path, expected, target_h, dilate_r):
    im = Image.open(png_path).convert("RGB")
    a = np.asarray(im).astype(np.int16)
    bg = np.median(a[:8].reshape(-1, 3), axis=0)
    m = np.abs(a - bg).sum(axis=2) > 60
    md = dilate(m, dilate_r)
    lab, k = label(md[::2, ::2])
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
    big.sort(key=lambda c: (int(((c[2] + c[4]) * 0.5) // (H * 0.5)), c[1]))
    frames = []
    lab_up = np.repeat(np.repeat(lab, 2, axis=0), 2, axis=1)[:m.shape[0], :m.shape[1]]
    for c in big:
        regions = np.isin(lab_up, members[c[5]])
        alpha = (m & regions).astype(np.uint8) * 255
        ys, xs = np.nonzero(alpha)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        rgba = np.dstack([a[y0:y1, x0:x1].astype(np.uint8), alpha[y0:y1, x0:x1]])
        # 透明处 RGB 填背景色，避免压缩后边缘发黑
        bgu = bg.astype(np.uint8)
        rgba[rgba[..., 3] == 0, :3] = bgu
        out = Image.fromarray(rgba, "RGBA")
        if out.height > target_h:
            w2 = max(1, round(out.width * target_h / out.height))
            out = out.resize((w2, target_h), Image.LANCZOS)
        frames.append(out)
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