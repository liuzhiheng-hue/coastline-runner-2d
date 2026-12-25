# -*- coding: utf-8 -*-
"""把 cut 切图 + AI 关键帧统一像素化，输出到 assets/sprites/ 并生成预览图到 assets/preview/。"""
import os, glob, sys, json
import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from process_ai_frames import (white_bg_to_alpha, green_bg_to_alpha, split_frames,
                               crop_alpha, premul_resize, despeckle)

ROOT = r"D:\战斗"
CUT = os.path.join(ROOT, r"assets\_work\cut")
RAW = os.path.join(ROOT, r"assets\_work\raw")
OUT = os.path.join(ROOT, r"assets\sprites")
PREV = os.path.join(ROOT, r"assets\preview")
os.makedirs(OUT, exist_ok=True); os.makedirs(PREV, exist_ok=True)

# 角色配置： key -> (kind, target_height, colors, states_from_cut, 站立参考帧)
CHARS = {
    'hero1_chixiao':  ('heroes', 56, 20, ['turnaround', 'actions', 'base', 'cast', 'moves'], 'hero1_chixiao_base__base__c0.png'),
    'hero2_linjing':  ('heroes', 56, 20, ['turnaround', 'actions', 'base', 'cast', 'moves'], 'hero2_linjing_base__base__c0.png'),
    'hero3_yezhi':    ('heroes', 56, 20, ['turnaround', 'actions', 'base', 'cast', 'moves'], 'hero3_yezhi_base__base__c0.png'),
    'hero4_liangzi':  ('heroes', 56, 20, ['turnaround', 'actions', 'base', 'cast', 'moves'], 'hero4_liangzi_base__base__c0.png'),
    'boss1_rongyan':  ('bosses', 104, 24, ['turnaround', 'actions', 'cast', 'state'], 'boss1_rongyan_turnaround__turnaround__r0c0.png'),
    'boss2_xukong':   ('bosses', 96, 24, ['turnaround', 'actions', 'cast', 'state'], 'boss2_xukong_turnaround__turnaround__r0c0.png'),
    'mob1_drone':     ('mobs', 46, 16, ['turnaround', 'actions', 'state'], 'mob1_drone_turnaround__turnaround__r0c0.png'),
    'mob2_ironwolf':  ('mobs', 48, 16, ['turnaround', 'actions', 'state'], 'mob2_ironwolf_turnaround__turnaround__r0c0.png'),
    'mob3_cultist':   ('mobs', 52, 16, ['turnaround', 'actions', 'state'], 'mob3_cultist_turnaround__turnaround__r0c0.png'),
    'mob4_stonegolem': ('mobs', 58, 16, ['turnaround', 'actions', 'state'], 'mob4_stonegolem_turnaround__turnaround__r0c0.png'),
}
HERO_AI = {'hero1_chixiao': 'hero1', 'hero2_linjing': 'hero2', 'hero3_yezhi': 'hero3', 'hero4_liangzi': 'hero4'}
# AI 关键帧的颜色微调：暗色角色提亮，量子跃把青色补回来
AI_TUNE = {'hero3_yezhi': {'sat': 1.45, 'bri': 1.25}, 'hero4_liangzi': {'sat': 2.4, 'bri': 1.05}}
WEAPON_TARGET_H = 56


def stand_h(path):
    im = Image.open(path)
    bb = im.split()[3].point(lambda v: 255 if v > 20 else 0).getbbox()
    return bb[3] - bb[1]


def pixelize_scaled(im, scale, colors, outline=True, alpha_th=0.5, sat=1.0, bri=1.0):
    w, h = im.size
    tw, th = max(1, round(w * scale)), max(1, round(h * scale))
    small = premul_resize(im, (tw, th))
    arr = np.asarray(small).astype(np.float32)
    mask = (arr[..., 3] / 255.0) > alpha_th
    mask = despeckle(mask)
    rgb = arr[..., :3].astype(np.float32)
    if sat != 1.0 or bri != 1.0:
        gray = (rgb * np.array([0.299, 0.587, 0.114], np.float32)).sum(axis=2, keepdims=True)
        rgb = gray + (rgb - gray) * sat
        rgb = rgb * bri
    rgb = np.clip(rgb, 0, 255).astype(np.uint8)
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


def save_frame(im, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path)


def process_char(key):
    kind, th, colors, states, stand_ref = CHARS[key]
    scale = th / stand_h(os.path.join(CUT, stand_ref))
    base_dir = os.path.join(OUT, kind, key)
    count = 0
    for st in states:
        files = sorted(glob.glob(os.path.join(CUT, '%s_%s__%s__*.png' % (key, st, st))))
        for i, f in enumerate(files):
            im = crop_alpha(Image.open(f).convert('RGBA'))
            px = pixelize_scaled(im, scale, colors)
            save_frame(px, os.path.join(base_dir, st, '%s_%d.png' % (st, i)))
            count += 1
    # AI 关键帧 jump / roll
    if key in HERO_AI:
        tag = HERO_AI[key]
        for act in ('jump', 'roll'):
            src = os.path.join(RAW, '%s_%s_ai.png' % (tag, act))
            if not os.path.exists(src):
                print('  missing AI', src); continue
            img = Image.open(src)
            rgb = np.asarray(img.convert('RGB')).astype(np.float32) / 255.0
            is_green = ((rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2])) > 0.2).mean() > 0.2
            cutted = green_bg_to_alpha(img) if is_green else white_bg_to_alpha(img)
            frames = split_frames(cutted, n=5)
            tune = AI_TUNE.get(key, {})
            for i, fr in enumerate(frames):
                fr = crop_alpha(fr)
                px = pixelize_scaled(fr, scale, colors, sat=tune.get('sat', 1.0), bri=tune.get('bri', 1.0))
                save_frame(px, os.path.join(base_dir, act, '%s_%d.png' % (act, i)))
                count += 1
    print('%-18s scale=%.4f frames=%d' % (key, scale, count))


def process_weapons():
    for i in range(1, 5):
        src = os.path.join(RAW, 'hero%d_weapon_ai.png' % i)
        if not os.path.exists(src):
            print('missing weapon', src); continue
        img = Image.open(src)
        cutted = crop_alpha(green_bg_to_alpha(img))
        scale = WEAPON_TARGET_H / cutted.size[1]
        px = pixelize_scaled(cutted, scale, 20)
        save_frame(px, os.path.join(OUT, 'weapons', 'hero%d_weapon.png' % i))
        print('weapon hero%d -> %s' % (i, px.size))


def preview_weapons():
    imgs = [Image.open(os.path.join(OUT, 'weapons', 'hero%d_weapon.png' % i)).convert('RGBA') for i in range(1, 5)]
    labels = ['chixiao', 'linjing', 'yezhi', 'liangzi']
    rows = [strip([im], 3.6, lab) for im, lab in zip(imgs, labels)]
    stack(rows, 'pixel_weapons_preview.png')


# ---------------- 预览 ----------------
BG = (52, 56, 66, 255)


def load(key, state, idx):
    kind = CHARS[key][0]
    return Image.open(os.path.join(OUT, kind, key, state, '%s_%d.png' % (state, idx))).convert('RGBA')


def tile(im, zoom, height_px=None):
    if height_px:
        z = height_px / im.size[1]
    else:
        z = zoom
    return im.resize((max(1, int(im.size[0] * z)), max(1, int(im.size[1] * z))), Image.NEAREST)


def strip(imgs, zoom, label, h_pad=8):
    tiles = [tile(i, zoom) for i in imgs]
    w = sum(t.size[0] for t in tiles) + 6 * (len(tiles) + 1) + 120
    h = max(t.size[1] for t in tiles) + h_pad * 2
    row = Image.new('RGBA', (w, h), BG)
    d = ImageDraw.Draw(row)
    d.text((6, h // 2 - 5), label, fill=(230, 230, 235, 255))
    x = 120
    for t in tiles:
        row.alpha_composite(t, (x, h_pad + (max(tt.size[1] for tt in tiles) - t.size[1])))
        x += t.size[0] + 6
    return row


def stack(rows, name, title=None):
    W = max(r.size[0] for r in rows)
    H = sum(r.size[1] for r in rows) + (26 if title else 0)
    c = Image.new('RGBA', (W, H), BG)
    y = 0
    if title:
        ImageDraw.Draw(c).text((8, 6), title, fill=(255, 255, 255, 255))
        y = 26
    for r in rows:
        c.alpha_composite(r, (0, y)); y += r.size[1]
    c.convert('RGB').save(os.path.join(PREV, name))
    print('saved preview', name, c.size)


def preview_heroes():
    rows = []
    for key in ['hero1_chixiao', 'hero2_linjing', 'hero3_yezhi', 'hero4_liangzi']:
        rows.append(strip([load(key, 'base', 0)], 3.2, key + ' idle'))
        rows.append(strip([load(key, 'actions', 0), load(key, 'actions', 1), load(key, 'base', 1), load(key, 'base', 2), load(key, 'moves', 0)], 3.2, '   run'))
        rows.append(strip([load(key, 'base', 5)], 3.2, '   hurt'))
    stack(rows, 'pixel_heroes_overview.png')


def preview_keyframes(act, name):
    rows = []
    for key in ['hero1_chixiao', 'hero2_linjing', 'hero3_yezhi', 'hero4_liangzi']:
        imgs = [load(key, act, i) for i in range(5)]
        rows.append(strip(imgs, 3.4, key.split('_')[1]))
    stack(rows, name)


def preview_boss_mob():
    rows = []
    for key in ['boss1_rongyan', 'boss2_xukong']:
        rows.append(strip([load(key, 'turnaround', 0), load(key, 'actions', 0), load(key, 'actions', 3), load(key, 'cast', 0), load(key, 'state', 1), load(key, 'state', 3)], 2.4, key))
    for key in ['mob1_drone', 'mob2_ironwolf', 'mob3_cultist', 'mob4_stonegolem']:
        rows.append(strip([load(key, 'turnaround', 0), load(key, 'actions', 0), load(key, 'actions', 2), load(key, 'actions', 4), load(key, 'state', 1), load(key, 'state', 3)], 3.0, key))
    stack(rows, 'pixel_boss_mob_overview.png')


if __name__ == '__main__':
    for key in CHARS:
        process_char(key)
    process_weapons()
    preview_heroes()
    preview_keyframes('jump', 'pixel_keyframes_jump.png')
    preview_keyframes('roll', 'pixel_keyframes_roll.png')
    preview_boss_mob()
    preview_weapons()