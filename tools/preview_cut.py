# -*- coding: utf-8 -*-
"""生成 cut 素材 contact sheet 预览，用于目检切图是否截断。输出到 assets/_work/preview_cut_*.png"""
import os, glob, json
from PIL import Image, ImageDraw

CUT = r"D:\战斗\assets\_work\cut"
OUT = r"D:\战斗\assets\_work"
BG = (46, 50, 58, 255)
CELL_H = 150

def preview(prefixes, out_name):
    rows = []
    for key in prefixes:
        files = sorted(glob.glob(os.path.join(CUT, key + '*__*.png')))
        if not files: continue
        by_state = {}
        for f in files:
            base = os.path.basename(f)[:-4]
            parts = base.split('__')
            by_state.setdefault(parts[1], []).append(f)
        for state, fs in by_state.items():
            rows.append((key + ' / ' + state, fs))
    # layout
    pad = 6
    row_imgs = []
    for label, fs in rows:
        ims = []
        for f in fs:
            im = Image.open(f).convert('RGBA')
            s = CELL_H / im.size[1]
            im = im.resize((max(1, int(im.size[0] * s)), CELL_H), Image.LANCZOS)
            ims.append(im)
        w = sum(i.size[0] + pad for i in ims) + 130
        h = CELL_H + pad * 2
        row = Image.new('RGBA', (w, h), BG)
        d = ImageDraw.Draw(row)
        d.text((4, h // 2 - 6), label[-26:], fill=(230, 230, 230, 255))
        x = 128
        for im in ims:
            row.alpha_composite(im, (x, pad)); x += im.size[0] + pad
        row_imgs.append(row)
    W = max(r.size[0] for r in row_imgs)
    H = sum(r.size[1] for r in row_imgs)
    canvas = Image.new('RGBA', (W, H), BG)
    y = 0
    for r in row_imgs:
        canvas.alpha_composite(r, (0, y)); y += r.size[1]
    canvas.convert('RGB').save(os.path.join(OUT, out_name))
    print('saved', out_name, canvas.size)

if __name__ == '__main__':
    preview(['hero1_chixiao', 'hero2_linjing'], 'preview_cut_hero12.png')
    preview(['hero3_yezhi', 'hero4_liangzi'], 'preview_cut_hero34.png')
    preview(['boss1_rongyan', 'boss2_xukong'], 'preview_cut_boss.png')
    preview(['mob1_drone', 'mob2_ironwolf'], 'preview_cut_mob12.png')
    preview(['mob3_cultist', 'mob4_stonegolem'], 'preview_cut_mob34.png')
    preview(['fx_env_environment', 'fx_env_feedback', 'boss1_rongyan_fx', 'boss2_xukong_fx'], 'preview_cut_fx.png')