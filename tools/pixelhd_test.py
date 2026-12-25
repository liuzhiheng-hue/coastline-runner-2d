# -*- coding: utf-8 -*-
"""高清像素风测试：AI 重绘的高清像素图 -> 去绿底 -> 收敛到目标像素高度 -> 调色板量化 -> 对比预览。"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from process_ai_frames import green_bg_to_alpha, crop_alpha, premul_resize, despeckle

RAW = r"D:\战斗\assets\_work\raw"
PREV = r"D:\战斗\assets\preview"
SPR = r"D:\战斗\assets\sprites"


def hd_pixelize(im, target_h=112, colors=28, alpha_th=0.5, outline=True):
    im = crop_alpha(im.convert('RGBA'), pad=2)
    w, h = im.size
    tw = max(1, round(w * target_h / h))
    small = premul_resize(im, (tw, target_h))   # LANCZOS 预乘缩放（box 在此尺寸下等价抗混叠）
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


if __name__ == '__main__':
    src = os.path.join(RAW, 'hero1_pixelhd_test.png')
    img = Image.open(src)
    cut = green_bg_to_alpha(img)
    cut = crop_alpha(cut, pad=2)
    print('bbox src', cut.size)
    tiles = []
    for th, col in [(96, 24), (112, 28), (128, 32), (144, 36)]:
        px = hd_pixelize(cut, th, col)
        print(th, px.size)
        tiles.append((th, px))
    # 旧版 56px 对照
    old = Image.open(os.path.join(SPR, 'heroes', 'hero1_chixiao', 'base', 'base_0.png')).convert('RGBA')
    BG = (52, 56, 66)
    zoom = 3
    H = 144 * zoom + 40
    W = sum(t[1].size[0] * zoom + 16 for t in tiles) + old.size[0] * zoom + 40
    canvas = Image.new('RGB', (W, H), BG)
    d = ImageDraw.Draw(canvas)
    x = 10
    canvas.paste(old.resize((old.size[0] * zoom, old.size[1] * zoom), Image.NEAREST), (x, H - 20 - old.size[1] * zoom), old.resize((old.size[0] * zoom, old.size[1] * zoom), Image.NEAREST))
    d.text((x, 8), 'old 56px', fill=(230, 230, 235))
    x += old.size[0] * zoom + 24
    for th, px in tiles:
        big = px.resize((px.size[0] * zoom, px.size[1] * zoom), Image.NEAREST)
        canvas.paste(big, (x, H - 20 - big.size[1]), big)
        d.text((x, 8), 'hd %dpx / %d colors' % (th, 24 if th == 96 else 28 if th == 112 else 32 if th == 128 else 36), fill=(230, 230, 235))
        x += big.size[0] + 16
    canvas.save(os.path.join(PREV, 'pixelhd_compare_test.png'))
    print('saved', canvas.size)