# -*- coding: utf-8 -*-
"""对比不同像素粒度 / 调色板 / 去噪的像素化效果。"""
import os
import numpy as np
from PIL import Image

CUT = r"D:\战斗\assets\_work\cut"
OUT = r"D:\战斗\assets\_work"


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
    """去掉孤立的孤立像素（8 邻域邻居数 <= min_nb）。"""
    m = mask.astype(np.uint8)
    p = np.pad(m, 1)
    nb = sum(p[1 + dy:1 + dy + m.shape[0], 1 + dx:1 + dx + m.shape[1]] for dy in (-1, 0, 1) for dx in (-1, 0, 1) if not (dx == 0 and dy == 0))
    return mask & (nb > min_nb)


def pixelize(im, target_h=56, colors=16, outline=True, alpha_th=0.5):
    im = im.convert('RGBA')
    bb = im.split()[3].point(lambda v: 255 if v > 20 else 0).getbbox()
    im = im.crop(bb)
    w, h = im.size
    tw = max(1, round(w * target_h / h))
    small = premul_resize(im, (tw, target_h))
    arr = np.asarray(small).astype(np.float32)
    mask = (arr[..., 3] / 255.0) > alpha_th
    mask = despeckle(mask)
    rgb = arr[..., :3].astype(np.uint8)
    q = Image.fromarray(rgb).quantize(colors=colors, method=Image.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
    qarr = np.asarray(q)
    res = np.zeros((target_h, tw, 4), np.uint8)
    res[..., :3] = qarr
    res[..., 3] = np.where(mask, 255, 0)
    if outline:
        out = np.zeros((target_h + 2, tw + 2, 4), np.uint8)
        out[1:-1, 1:-1] = res
        m = out[..., 3] > 0
        nb = np.zeros_like(m)
        nb[1:, :] |= m[:-1, :]; nb[:-1, :] |= m[1:, :]; nb[:, 1:] |= m[:, :-1]; nb[:, :-1] |= m[:, 1:]
        edge = nb & ~m
        out[..., 3] = np.where(edge, 255, out[..., 3])
        out[..., :3][edge] = (24, 18, 28)
        res = out
    return Image.fromarray(res, 'RGBA')


def preview(im, scale, bg=(58, 62, 72)):
    w, h = im.size
    c = Image.new('RGBA', (w * scale, h * scale), bg + (255,))
    c.alpha_composite(im.resize((w * scale, h * scale), Image.NEAREST))
    return c.convert('RGB')


if __name__ == '__main__':
    fns = ['hero1_chixiao_actions__actions__c0.png', 'hero1_chixiao_moves__moves__c2.png', 'hero2_linjing_actions__actions__c2.png']
    configs = [(44, 14), (52, 16), (60, 18), (68, 22)]
    rows = []
    for th, col in configs:
        tiles = [preview(pixelize(Image.open(os.path.join(CUT, f)), target_h=th, colors=col), 5) for f in fns]
        rows.append((th, col, tiles))
    W = max(sum(t.size[0] for t in tiles) + 40 for _, _, tiles in rows)
    H = sum(max(t.size[1] for t in tiles) for _, _, tiles in rows) + 20 * len(rows)
    canvas = Image.new('RGB', (W, H), (58, 62, 72))
    y = 10
    for th, col, tiles in rows:
        x = 10
        for t in tiles:
            canvas.paste(t, (x, y)); x += t.size[0] + 8
        y += max(t.size[1] for t in tiles) + 20
    canvas.save(os.path.join(OUT, 'pixelize_test2.png'))
    print('saved', canvas.size)