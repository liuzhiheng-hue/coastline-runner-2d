# -*- coding: utf-8 -*-
"""高清像素立绘：处理 4 个英雄样本，存到 assets/sprites_hd/，并生成新旧对比预览。"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from process_ai_frames import green_bg_to_alpha, crop_alpha, premul_resize, despeckle

try:
    from scipy import ndimage as ndi
    HAS_SCIPY = True
except Exception:
    HAS_SCIPY = False


def green_key_hd(im, dist_th=80):
    """按与四角背景色的色距做绿幕抠图 + 边缘泛洪，保留青色光环。"""
    rgb = np.asarray(im.convert('RGB')).astype(np.float32)
    corners = np.concatenate([rgb[:12, :12].reshape(-1, 3), rgb[:12, -12:].reshape(-1, 3),
                              rgb[-12:, :12].reshape(-1, 3), rgb[-12:, -12:].reshape(-1, 3)])
    bgc = np.median(corners, axis=0)
    dist = np.sqrt(((rgb - bgc) ** 2).sum(axis=2))
    bglike = dist < dist_th
    if HAS_SCIPY:
        lab, n = ndi.label(bglike)
        border = np.unique(np.concatenate([lab[0, :], lab[-1, :], lab[:, 0], lab[:, -1]]))
        border = border[border > 0]
        bg = np.isin(lab, border)
    else:
        from collections import deque
        h, w = bglike.shape
        bg = np.zeros_like(bglike)
        dq = deque()
        for x in range(w):
            for y in (0, h - 1):
                if bglike[y, x] and not bg[y, x]: bg[y, x] = True; dq.append((y, x))
        for y in range(h):
            for x in (0, w - 1):
                if bglike[y, x] and not bg[y, x]: bg[y, x] = True; dq.append((y, x))
        while dq:
            y, x = dq.popleft()
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                ny, nx = y + dy, x + dx
                if 0 <= ny < h and 0 <= nx < w and bglike[ny, nx] and not bg[ny, nx]:
                    bg[ny, nx] = True; dq.append((ny, nx))
    # 身体缝隙里被包住的纯背景色（连不到外边界）也去掉
    bg = bg | (dist < 46)
    out = np.zeros(rgb.shape[:2] + (4,), np.uint8)
    out[..., :3] = rgb.astype(np.uint8)
    out[..., 3] = np.where(bg, 0, 255)
    return Image.fromarray(out, 'RGBA')

ROOT = r"D:\战斗"
RAW = os.path.join(ROOT, r"assets\_work\raw")
OUT = os.path.join(ROOT, r"assets\sprites_hd\heroes")
PREV = os.path.join(ROOT, r"assets\preview")
os.makedirs(OUT, exist_ok=True)

HEROES = [('hero1_chixiao', 'chixiao'), ('hero2_linjing', 'linjing'), ('hero3_yezhi', 'yezhi'), ('hero4_liangzi', 'liangzi')]
TARGET_H = 128
COLORS = 32


def hd_pixelize(im, target_h=TARGET_H, colors=COLORS, alpha_th=0.5):
    im = crop_alpha(im.convert('RGBA'), pad=2)
    w, h = im.size
    tw = max(1, round(w * target_h / h))
    small = premul_resize(im, (tw, target_h))
    arr = np.asarray(small).astype(np.float32)
    mask = (arr[..., 3] / 255.0) > alpha_th
    mask = despeckle(mask)
    rgb = arr[..., :3].astype(np.uint8)
    if mask.any():
        rgb[~mask] = rgb[mask].mean(axis=0).astype(np.uint8)
    q = Image.fromarray(rgb).quantize(colors=colors, method=Image.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
    qarr = np.asarray(q)
    res = np.zeros((target_h, tw, 4), np.uint8)
    res[..., :3] = qarr
    res[..., 3] = np.where(mask, 255, 0)
    return Image.fromarray(res, 'RGBA')


def build():
    news = []
    for i, (key, label) in enumerate(HEROES, 1):
        src = os.path.join(RAW, 'hero%d_pixelhd_test.png' % i)
        cut = crop_alpha(green_key_hd(Image.open(src)), pad=2)
        px = hd_pixelize(cut)
        d = os.path.join(OUT, key); os.makedirs(d, exist_ok=True)
        px.save(os.path.join(d, 'idle.png'))
        news.append((key, label, px))
        print(key, px.size)
    # 预览
    BG = (52, 56, 66)
    Z_OLD, Z_NEW = 1.7, 1.7
    col_w = 340
    W = col_w * len(news)
    H = 300
    canvas = Image.new('RGB', (W, H), BG)
    d = ImageDraw.Draw(canvas)
    for idx, (key, label, px) in enumerate(news):
        old = Image.open(os.path.join(ROOT, r'assets\sprites\heroes', key, 'base', 'base_0.png')).convert('RGBA')
        o = old.resize((int(old.size[0] * Z_OLD), int(old.size[1] * Z_OLD)), Image.NEAREST)
        n = px.resize((int(px.size[0] * Z_NEW), int(px.size[1] * Z_NEW)), Image.NEAREST)
        x0 = idx * col_w
        canvas.paste(o, (x0 + 10, H - 14 - o.size[1]), o)
        canvas.paste(n, (x0 + 10 + o.size[0] + 12, H - 14 - n.size[1]), n)
        d.text((x0 + 10, 8), label + '   old 56px | new HD %dpx' % TARGET_H, fill=(230, 230, 235))
    canvas.save(os.path.join(PREV, 'pixelhd_heroes_compare.png'))
    print('saved preview', canvas.size)


if __name__ == '__main__':
    build()