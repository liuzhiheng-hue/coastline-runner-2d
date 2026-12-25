# -*- coding: utf-8 -*-
"""高清像素跳跃帧 demo：切 5 帧 -> 统一比例像素化 -> 与高清站立像拼成预览。"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from process_ai_frames import split_frames, crop_alpha, premul_resize, despeckle
from pixelhd_build import green_key_hd, OUT, PREV, ROOT

RAW = os.path.join(ROOT, r"assets\_work\raw")
BG = (52, 56, 66)


def hd_fixed_scale(im, scale, colors=32, alpha_th=0.5):
    w, h = im.size
    tw, th = max(1, round(w * scale)), max(1, round(h * scale))
    small = premul_resize(im, (tw, th))
    arr = np.asarray(small).astype(np.float32)
    mask = (arr[..., 3] / 255.0) > alpha_th
    mask = despeckle(mask)
    rgb = arr[..., :3].astype(np.uint8)
    if mask.any():
        rgb[~mask] = rgb[mask].mean(axis=0).astype(np.uint8)
    q = Image.fromarray(rgb).quantize(colors=colors, method=Image.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
    qarr = np.asarray(q)
    res = np.zeros((th, tw, 4), np.uint8)
    res[..., :3] = qarr
    res[..., 3] = np.where(mask, 255, 0)
    return Image.fromarray(res, 'RGBA')


if __name__ == '__main__':
    sheet = green_key_hd(Image.open(os.path.join(RAW, 'hero1_jump_pixelhd.png')))
    frames = [crop_alpha(f, pad=2) for f in split_frames(sheet, n=5)]
    mx = max(f.size[1] for f in frames)
    scale = 128.0 / mx
    print('max h', mx, 'scale', round(scale, 4))
    tiles = []
    for i, f in enumerate(frames):
        px = hd_fixed_scale(f, scale)
        d = os.path.join(OUT, 'hero1_chixiao'); os.makedirs(d, exist_ok=True)
        px.save(os.path.join(d, 'jump_hd_%d.png' % i))
        tiles.append(px)
        print(i, f.size, '->', px.size)
    # 预览：站立 + 5 帧跳跃
    idle = Image.open(os.path.join(OUT, 'hero1_chixiao', 'idle.png')).convert('RGBA')
    z = 1.7
    imgs = [idle] + tiles
    W = sum(int(im.size[0] * z) + 14 for im in imgs) + 20
    H = 300
    canvas = Image.new('RGB', (W, H), BG)
    dr = ImageDraw.Draw(canvas)
    x = 10
    labels = ['idle(stand)', 'J1 crouch', 'J2 rise', 'J3 apex', 'J4 fall', 'J5 land']
    for lab, im in zip(labels, imgs):
        big = im.resize((int(im.size[0] * z), int(im.size[1] * z)), Image.NEAREST)
        canvas.paste(big, (x, H - 14 - big.size[1]), big)
        dr.text((x, 8), lab, fill=(230, 230, 235))
        x += big.size[0] + 14
    canvas.save(os.path.join(PREV, 'pixelhd_jump_demo.png'))
    print('saved', canvas.size)