# -*- coding: utf-8 -*-
"""像素化原型测试：把 1 张切图转成像素风，输出放大预览。"""
import sys, os
import numpy as np
from PIL import Image

CUT = r"D:\战斗\assets\_work\cut"
OUT = r"D:\战斗\assets\_work"


def premul_resize(im, size):
    """预乘 alpha 后 LANCZOS 缩小，避免黑边。"""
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


def pixelize(im, target_h=64, colors=24, outline=True, alpha_th=0.45):
    im = im.convert('RGBA')
    bb = im.split()[3].point(lambda v: 255 if v > 20 else 0).getbbox()
    im = im.crop(bb)
    w, h = im.size
    tw = max(1, round(w * target_h / h))
    small = premul_resize(im, (tw, target_h))
    arr = np.asarray(small).astype(np.float32)
    alpha = arr[..., 3] / 255.0
    mask = alpha > alpha_th
    rgb = arr[..., :3].copy()
    # 量化（只在可见像素上建立调色板）
    q = Image.fromarray(rgb.astype(np.uint8)).quantize(colors=colors, method=Image.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
    qarr = np.asarray(q).astype(np.uint8)
    res = np.zeros((target_h, tw, 4), np.uint8)
    res[..., :3] = qarr
    res[..., 3] = np.where(mask, 255, 0)
    if outline:
        # 向外扩一圈 1px 深色描边
        out = np.zeros((target_h + 2, tw + 2, 4), np.uint8)
        out[1:-1, 1:-1] = res
        m = out[..., 3] > 0
        # 4 邻域
        nb = np.zeros_like(m)
        nb[1:, :] |= m[:-1, :]
        nb[:-1, :] |= m[1:, :]
        nb[:, 1:] |= m[:, :-1]
        nb[:, :-1] |= m[:, 1:]
        edge = nb & ~m
        out[..., 3] = np.where(edge, 255, out[..., 3])
        out[..., :3][edge] = (26, 20, 30)
        res = out
    return Image.fromarray(res, 'RGBA')


def preview(im, scale=4, bg=(58, 62, 72)):
    w, h = im.size
    canvas = Image.new('RGBA', (w * scale, h * scale), bg + (255,))
    canvas.alpha_composite(im.resize((w * scale, h * scale), Image.NEAREST))
    return canvas.convert('RGB')


if __name__ == '__main__':
    tests = [
        ('hero1_chixiao_actions__actions__c0.png', 72),
        ('hero1_chixiao_moves__moves__c2.png', 72),
        ('hero2_linjing_actions__actions__c2.png', 72),
        ('hero3_yezhi_turnaround__turnaround__r0c0.png', 72),
        ('boss1_rongyan_actions__actions__c0.png', 104),
        ('boss2_xukong_actions__actions__c1.png', 104),
        ('mob1_drone_actions__actions__c0.png', 56),
        ('mob2_ironwolf_actions__actions__c0.png', 52),
        ('mob3_cultist_actions__actions__c0.png', 64),
        ('mob4_stonegolem_actions__actions__c0.png', 60),
    ]
    tiles = []
    for fn, th in tests:
        im = Image.open(os.path.join(CUT, fn))
        px = pixelize(im, target_h=th, colors=20 if th < 100 else 28)
        tiles.append(preview(px, 4 if th < 100 else 3))
    W = sum(t.size[0] for t in tiles[:5]) + 60
    W = max(W, sum(t.size[0] for t in tiles[5:]) + 60)
    H = max(t.size[1] for t in tiles[:5]) + max(t.size[1] for t in tiles[5:]) + 30
    canvas = Image.new('RGB', (W, H), (58, 62, 72))
    x = 10
    for t in tiles[:5]:
        canvas.paste(t, (x, 10)); x += t.size[0] + 8
    x = 10
    y = 10 + max(t.size[1] for t in tiles[:5]) + 10
    for t in tiles[5:]:
        canvas.paste(t, (x, y)); x += t.size[0] + 8
    canvas.save(os.path.join(OUT, 'pixelize_test.png'))
    print('saved', canvas.size)