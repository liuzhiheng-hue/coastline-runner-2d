# -*- coding: utf-8 -*-
"""把像素帧序列拼成 GIF，检查跳跃/翻滚动作是否连贯。"""
import os
from PIL import Image, ImageDraw

ROOT = r"D:\战斗"
SPR = os.path.join(ROOT, r"assets\sprites")
PREV = os.path.join(ROOT, r"assets\preview")
BG = (52, 56, 66)

HEROES = [('hero1_chixiao', 'chixiao'), ('hero2_linjing', 'linjing'), ('hero3_yezhi', 'yezhi'), ('hero4_liangzi', 'liangzi')]
ZOOM = 2.6


def make_gif(act, name, durations, y_offsets=None, x_offsets=None):
    n_frames = 5
    cell_w = 300
    cell_h = 230
    W = cell_w
    H = cell_h * len(HEROES)
    out_frames = []
    for k in range(n_frames):
        canvas = Image.new('RGB', (W, H), BG)
        d = ImageDraw.Draw(canvas)
        for r, (key, label) in enumerate(HEROES):
            d.text((8, r * cell_h + 8), label, fill=(230, 230, 235))
            d.line([(0, (r + 1) * cell_h - 24), (W, (r + 1) * cell_h - 24)], fill=(90, 96, 110))
            p = os.path.join(SPR, 'heroes', key, act, '%s_%d.png' % (act, k))
            im = Image.open(p).convert('RGBA')
            z = ZOOM
            im = im.resize((int(im.size[0] * z), int(im.size[1] * z)), Image.NEAREST)
            x = (cell_w - im.size[0]) // 2 + (x_offsets[k] if x_offsets else 0)
            y = (r + 1) * cell_h - 24 - im.size[1] + (y_offsets[k] if y_offsets else 0)
            canvas.paste(im, (x, y), im)
        out_frames.append(canvas)
    out_frames[0].save(os.path.join(PREV, name), save_all=True, append_images=out_frames[1:], duration=durations, loop=0)
    print('saved', name, out_frames[0].size)


if __name__ == '__main__':
    make_gif('jump', 'pixel_anim_jump.gif', [130, 110, 160, 110, 130], y_offsets=[0, -48, -88, -48, 0])
    make_gif('roll', 'pixel_anim_roll.gif', [110, 90, 90, 90, 120])