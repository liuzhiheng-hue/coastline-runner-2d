# -*- coding: utf-8 -*-
"""把 sheets 大图按格切成单姿态（保留原分辨率），输出到 assets/_work/cut/ 并打印体检报告。"""
import os, sys, json
from PIL import Image

SRC = r"D:\running\coastline-runner\assets\concepts\sheets"
OUT = r"D:\战斗\assets\_work\cut"
os.makedirs(OUT, exist_ok=True)

ALPHA_TH = 18

# name: (cols, rows, kind)  kind: char / boss / mob / fx
SPECS = {}
for i, n in enumerate(['hero1_chixiao', 'hero2_linjing', 'hero3_yezhi', 'hero4_liangzi'], 1):
    SPECS[n] = {'turnaround': (4, 2, 'char'), 'actions': (6, 1, 'char'), 'moves': (4, 1, 'char'),
                'base': (6, 1, 'char'), 'cast': (6, 1, 'char')}
for n in ['boss1_rongyan', 'boss2_xukong']:
    SPECS[n] = {'turnaround': (4, 2, 'boss'), 'actions': (6, 1, 'boss'), 'cast': (1, 1, 'boss'),
                'state': (4, 1, 'boss'), 'fx': (4, 1, 'fx')}
for n in ['mob1_drone', 'mob2_ironwolf', 'mob3_cultist', 'mob4_stonegolem']:
    SPECS[n] = {'turnaround': (4, 2, 'mob'), 'actions': (6, 1, 'mob'), 'state': (4, 1, 'mob')}
SPECS['fx_env'] = {'environment': (4, 1, 'fx'), 'feedback': (5, 1, 'fx')}


def profile(im, axis):
    """axis=0: 每列 alpha 像素数; axis=1: 每行 alpha 像素数"""
    w, h = im.size
    a = im.split()[3]
    if axis == 0:
        return [sum(1 for y in range(0, h, 3) if a.getpixel((x, y)) > ALPHA_TH) for x in range(w)]
    return [sum(1 for x in range(0, w, 3) if a.getpixel((x, y)) > ALPHA_TH) for y in range(h)]


def find_cuts(prof, n, w, margin):
    """在 n 等分中心附近找 profile 最低点作为分割线"""
    cuts = []
    for k in range(1, n):
        c = int(round(w * k / n))
        lo, hi = max(1, c - margin), min(w - 2, c + margin)
        best = min(range(lo, hi), key=lambda x: (prof[x], abs(x - c)))
        cuts.append(best)
    return [0] + cuts + [w]


def bbox(im, th=ALPHA_TH):
    a = im.split()[3].point(lambda v: 255 if v > th else 0)
    return a.getbbox()


def process(full_key, state, cols, rows, kind):
    path = os.path.join(SRC, full_key + '.png')
    if not os.path.exists(path):
        print('MISSING', path); return []
    im = Image.open(path).convert('RGBA')
    w, h = im.size
    row_cuts = find_cuts(profile(im, 1), rows, h, 150) if rows > 1 else [0, h]
    out = []
    for r in range(rows):
        band = im.crop((0, row_cuts[r], w, row_cuts[r + 1]))
        col_cuts = find_cuts(profile(band, 0), cols, w, 110)
        for c in range(cols):
            cell = band.crop((col_cuts[c], 0, col_cuts[c + 1], band.size[1]))
            bb = bbox(cell)
            if not bb:
                print('  EMPTY cell', full_key, state, r, c); continue
            x0, y0, x1, y1 = bb
            tag = 'r%dc%d' % (r, c) if rows > 1 else 'c%d' % c
            # 截断体检：bbox 是否顶到格子边
            touch = []
            if x0 <= 1: touch.append('L')
            if x1 >= cell.size[0] - 1: touch.append('R')
            if y0 <= 1: touch.append('T')
            if y1 >= cell.size[1] - 1: touch.append('B')
            pad = 2
            crop = cell.crop((max(0, x0 - pad), max(0, y0 - pad), min(cell.size[0], x1 + pad), min(cell.size[1], y1 + pad)))
            name = '%s__%s__%s.png' % (full_key, state, tag)
            crop.save(os.path.join(OUT, name))
            out.append({'file': name, 'w': crop.size[0], 'h': crop.size[1], 'touch': ''.join(touch), 'idx': (r, c)})
    return out


def main():
    report = {}
    for key, states in SPECS.items():
        for state, (cols, rows, kind) in states.items():
            full = (key + '_' + state) if not key.startswith('fx_env') else (key + '_' + state)
            items = process(full, state, cols, rows, kind)
            report[full] = items
            bad = [it['idx'] for it in items if it['touch']]
            sizes = [(it['w'], it['h']) for it in items]
            print('%-30s n=%d/%-2d touch=%-20s sizes=%s' % (full, len(items), cols * rows, str(bad), sizes[:9]))
    with open(os.path.join(OUT, '_report.json'), 'w', encoding='utf-8') as f:
        json.dump(report, f, ensure_ascii=False, indent=1)
    print('total cells', sum(len(v) for v in report.values()))


if __name__ == '__main__':
    main()