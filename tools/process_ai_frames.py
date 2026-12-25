# -*- coding: utf-8 -*-
"""处理 AI 生成的白底关键帧序列图：去白底 -> 自动切帧 -> 像素化 -> 预览条。"""
import os, glob
import numpy as np
from PIL import Image
from collections import deque

CUT = r"D:\战斗\assets\_work\cut"
OUT = r"D:\战斗\assets\_work"

try:
    from scipy import ndimage as ndi
    HAS_SCIPY = True
except Exception:
    HAS_SCIPY = False


def white_bg_to_alpha(im, v_th=0.45, s_th=0.20):
    """从四边泛洪填充白/灰背景（含投影），返回 RGBA。"""
    rgb = np.asarray(im.convert('RGB')).astype(np.float32) / 255.0
    mx = rgb.max(axis=2); mn = rgb.min(axis=2)
    s = (mx - mn) / np.maximum(mx, 1e-4)
    bglike = (mx > v_th) & (s < s_th)
    h, w = bglike.shape
    if HAS_SCIPY:
        lab, n = ndi.label(bglike)
        border = np.unique(np.concatenate([lab[0, :], lab[-1, :], lab[:, 0], lab[:, -1]]))
        border = border[border > 0]
        bg = np.isin(lab, border)
    else:
        bg = np.zeros_like(bglike)
        dq = deque()
        for x in range(w):
            for y in (0, h - 1):
                if bglike[y, x] and not bg[y, x]:
                    bg[y, x] = True; dq.append((y, x))
        for y in range(h):
            for x in (0, w - 1):
                if bglike[y, x] and not bg[y, x]:
                    bg[y, x] = True; dq.append((y, x))
        while dq:
            y, x = dq.popleft()
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                ny, nx = y + dy, x + dx
                if 0 <= ny < h and 0 <= nx < w and bglike[ny, nx] and not bg[ny, nx]:
                    bg[ny, nx] = True; dq.append((ny, nx))
    # 全局纯白/近白像素（例如两腿之间封闭的白色区域）直接去掉
    pure = (mx > 0.90) & (s < 0.10)
    bg = bg | pure
    out = np.zeros((h, w, 4), np.uint8)
    out[..., :3] = (rgb * 255).astype(np.uint8)
    out[..., 3] = np.where(bg, 0, 255)
    return Image.fromarray(out, 'RGBA')


def green_bg_to_alpha(im, g_th=60, diff_th=36):
    """绿幕抠图：绿色通道明显高于红蓝的像素视为背景；同时做去绿溢色。"""
    rgb = np.asarray(im.convert('RGB')).astype(np.float32) / 255.0
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    bg = (g > g_th / 255.0) & ((g - np.maximum(r, b)) > diff_th / 255.0)
    # 去溢色：非背景像素中 g 超过 max(r,b) 的，压回 max(r,b)
    mx = np.maximum(r, b)
    g2 = np.where(bg, g, np.minimum(g, mx * 1.03))
    out_rgb = np.stack([r, g2, b], axis=-1)
    out = np.zeros(rgb.shape[:2] + (4,), np.uint8)
    out[..., :3] = (np.clip(out_rgb, 0, 1) * 255).astype(np.uint8)
    out[..., 3] = np.where(bg, 0, 255)
    return Image.fromarray(out, 'RGBA')


def split_frames(im, n=None, alpha_min=110, margin=130):
    """按列投影在 n 等分中心附近找最低谷切帧（帧间火焰可能轻微相连，取谷底切）。"""
    a = np.asarray(im)[..., 3] > alpha_min
    col = a.sum(axis=0).astype(int)
    w = im.size[0]
    if n is None:
        # 自动：先找零列段，若不足 2 帧则按近似宽度估算
        zero = col == 0
        runs = []
        s = None
        for x, v in enumerate(zero):
            if v and s is None: s = x
            elif not v and s is not None: runs.append((s, x)); s = None
        inner = [r for r in runs if r[0] > 0 and r[1] < w and r[1] - r[0] >= 10]
        n = len(inner) + 1
    cuts = [0]
    for k in range(1, n):
        c = int(round(w * k / n))
        lo, hi = max(1, c - margin), min(w - 2, c + margin)
        best = min(range(lo, hi), key=lambda x: (col[x], abs(x - c)))
        cuts.append(best)
    cuts.append(w)
    return [im.crop((cuts[i], 0, cuts[i + 1], im.size[1])) for i in range(len(cuts) - 1)]


def crop_alpha(im, pad=4, th=20):
    a = im.split()[3].point(lambda v: 255 if v > th else 0)
    bb = a.getbbox()
    if not bb: return im
    return im.crop((max(0, bb[0] - pad), max(0, bb[1] - pad), min(im.size[0], bb[2] + pad), min(im.size[1], bb[3] + pad)))


def premul_resize(im, size):
    a = np.asarray(im.convert('RGBA')).astype(np.float32) / 255.0
    rgb = a[..., :3] * a[..., 3:4]
    al = a[..., 3]
    rgb_im = Image.fromarray((rgb * 255).astype(np.uint8)).resize(size, Image.LANCZOS)
    al_im = Image.fromarray((al * 255).astype(np.uint8)).resize(size, Image.LANCZOS)
    r = np.asarray(rgb_im).astype(np.float32) / 255.0
    a2 = np.asarray(al_im).astype(np.float32) / 255.0
    out_rgb = np.where(a2[..., None] > 1e-3, r / np.maximum(a2[..., None], 1e-3), 0.0)
    out = np.concatenate([np.clip(out_rgb, 0, 1), a2[..., None]], axis=-1)
    return Image.fromarray((out * 255).astype(np.uint8), 'RGBA')


def despeckle(mask, min_nb=1):
    m = mask.astype(np.uint8)
    p = np.pad(m, 1)
    nb = sum(p[1 + dy:1 + dy + m.shape[0], 1 + dx:1 + dx + m.shape[1]] for dy in (-1, 0, 1) for dx in (-1, 0, 1) if not (dx == 0 and dy == 0))
    return mask & (nb > min_nb)


def pixelize_scaled(im, scale, colors=16, outline=True, alpha_th=0.5):
    """按给定缩放系数把 RGBA 变成像素图（alpha 阈值化 + 调色板量化 + 描边）。"""
    w, h = im.size
    tw, th = max(1, round(w * scale)), max(1, round(h * scale))
    small = premul_resize(im, (tw, th))
    arr = np.asarray(small).astype(np.float32)
    mask = (arr[..., 3] / 255.0) > alpha_th
    mask = despeckle(mask)
    rgb = arr[..., :3].astype(np.uint8)
    # 透明像素的 RGB 不参与调色板：用可见像素的均值填充
    if mask.any():
        rgb[~mask] = rgb[mask].mean(axis=0).astype(np.uint8)
    q = Image.fromarray(rgb).quantize(colors=colors, method=Image.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
    qarr = np.asarray(q)
    res = np.zeros((th, tw, 4), np.uint8)
    res[..., :3] = qarr
    res[..., 3] = np.where(mask, 255, 0)
    if outline:
        out = np.zeros((th + 2, tw + 2, 4), np.uint8)
        out[1:-1, 1:-1] = res
        m = out[..., 3] > 0
        nb = np.zeros_like(m)
        nb[1:, :] |= m[:-1, :]; nb[:-1, :] |= m[1:, :]; nb[:, 1:] |= m[:, :-1]; nb[:, :-1] |= m[:, 1:]
        edge = nb & ~m
        out[..., 3] = np.where(edge, 255, out[..., 3])
        out[..., :3][edge] = (24, 18, 28)
        res = out
    return Image.fromarray(res, 'RGBA')


if __name__ == '__main__':
    import sys
    name = sys.argv[1] if len(sys.argv) > 1 else 'hero1_jump'
    key = name.split('_')[0] + '_' + name.split('_')[1] if name.startswith('hero') else name
    src = os.path.join(OUT, 'raw', name + '_ai.png')
    img = Image.open(src)
    rgb = np.asarray(img.convert('RGB')).astype(np.float32) / 255.0
    is_green = ((rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2])) > 0.2).mean() > 0.2
    im = green_bg_to_alpha(img) if is_green else white_bg_to_alpha(img)
    n = int(sys.argv[2]) if len(sys.argv) > 2 else 5
    frames = split_frames(im, n=n)
    print('frames', len(frames), [f.size for f in frames])
    ref = 'hero1_chixiao_base__base__c0.png'
    stand = Image.open(os.path.join(CUT, ref))
    sbb = stand.split()[3].point(lambda v: 255 if v > 20 else 0).getbbox()
    sh = sbb[3] - sbb[1]
    target_h = 56
    scale = target_h / sh
    tiles = []
    for i, f in enumerate(frames):
        f = crop_alpha(f)
        px = pixelize_scaled(f, scale, colors=20)
        tiles.append(px)
        print(i, f.size, px.size)
    H = 300
    canvas = Image.new('RGBA', (sum(int(t.size[0] * H / t.size[1]) + 10 for t in tiles) + 10, H + 20), (58, 62, 72, 255))
    x = 5
    for t in tiles:
        s = t.resize((int(t.size[0] * H / t.size[1]), H), Image.NEAREST)
        canvas.alpha_composite(s, (x, 10)); x += s.size[0] + 10
    canvas.convert('RGB').save(os.path.join(OUT, 'test_%s_pixel.png' % name))
    print('saved')