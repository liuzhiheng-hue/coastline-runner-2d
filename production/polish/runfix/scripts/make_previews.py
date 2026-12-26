# -*- coding: utf-8 -*-
"""生成 runfix 目检预览：每英雄对比条（旧 run 帧 vs 新 run 帧 + idle）与动态 GIF。"""
import os, json
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))))
RUNFIX = os.path.join(ROOT, 'production', 'polish', 'runfix')
PREV = os.path.join(RUNFIX, 'preview')
SPR = os.path.join(ROOT, 'assets', 'sprites', 'heroes')
os.makedirs(PREV, exist_ok=True)

BG = (40, 44, 56, 255)
LINE = (255, 110, 110, 255)
Z = 5
HEROES = ['hero1_chixiao', 'hero2_linjing', 'hero3_yezhi', 'hero4_liangzi']
OLD = {
    'hero1_chixiao': ['actions/actions_0', 'actions/actions_1', 'base/base_1', 'base/base_2'],
    'hero2_linjing': ['actions/actions_0', 'actions/actions_1', 'base/base_1', 'base/base_2'],
    'hero3_yezhi': ['actions/actions_0', 'actions/actions_1', 'base/base_1', 'moves/moves_0'],
    'hero4_liangzi': ['actions/actions_0', 'actions/actions_1', 'base/base_1', 'base/base_2'],
}
CW, CH = 96, 64  # 新画布；旧帧按各自尺寸贴底


def load(path):
    return Image.open(path).convert('RGBA')


def tile(im, z=Z):
    return im.resize((im.size[0] * z, im.size[1] * z), Image.NEAREST)


def row(hero, which):
    """which='new' -> idle + run_0..3 on 96x64 canvas; 'old' -> old idle + old run frames（各自裁剪尺寸）"""
    if which == 'new':
        ims = [('idle', load(os.path.join(SPR, hero, 'base', 'base_0.png')))]
        for i in range(4):
            ims.append(('run_%d' % i, load(os.path.join(SPR, hero, 'run', 'run_%d.png' % i))))
        cell_w = CW * Z + 8
        H = CH * Z + 30
        W = cell_w * len(ims) + 8
        r = Image.new('RGBA', (W, H), BG); d = ImageDraw.Draw(r)
        for k, (lab, im) in enumerate(ims):
            t = tile(im)
            x = 8 + k * cell_w
            if im.size == (CW, CH):
                r.alpha_composite(t, (x, H - 12 - CH * Z))
            else:  # idle 旧尺寸：也按脚底对齐基线
                r.alpha_composite(t, (x + (CW * Z - t.size[0]) // 2, H - 12 - t.size[1]))
            d.text((x, 6), lab, fill=(235, 235, 240, 255))
        d.line([(0, H - 12), (W, H - 12)], fill=LINE)  # 脚底基线
        d.text((W - 300, 6), 'NEW  canvas 96x64  x5', fill=(160, 230, 180, 255))
        return r
    else:
        ims = [('old idle', load(os.path.join(SPR, hero, 'base', 'base_0.png')))]
        for f in OLD[hero]:
            ims.append(('old ' + f.split('/')[-1], load(os.path.join(SPR, hero, f + '.png'))))
        tiles = [tile(im) for _, im in ims]
        cell_w = max(t.size[0] for t in tiles) + 14
        H = CH * Z + 30
        W = cell_w * len(ims) + 8
        r = Image.new('RGBA', (W, H), BG); d = ImageDraw.Draw(r)
        for k, ((lab, im), t) in enumerate(zip(ims, tiles)):
            x = 8 + k * cell_w
            r.alpha_composite(t, (x + (cell_w - 14 - t.size[0]) // 2, H - 12 - t.size[1]))
            d.text((x, 6), lab, fill=(235, 235, 240, 255))
        d.line([(0, H - 12), (W, H - 12)], fill=LINE)
        d.text((W - 300, 6), 'OLD  cropped per frame  x5', fill=(255, 200, 140, 255))
        return r


def to_p_shared(frames_rgb, colors=128):
    """把一组 RGB 帧用同一份自适应调色板量化成 P 帧（避免多帧 GIF 各帧调色板不一致导致串色）。"""
    w, h = frames_rgb[0].size
    sb = Image.new('RGB', (w, h * len(frames_rgb)))
    for i, f in enumerate(frames_rgb):
        sb.paste(f.convert('RGB'), (0, i * h))
    pal = sb.quantize(colors=colors, method=Image.MEDIANCUT, dither=Image.Dither.NONE)
    out = []
    for f in frames_rgb:
        q = f.convert('RGB').quantize(palette=pal, dither=Image.Dither.NONE)
        out.append(q)
    return out


def main():
    all_rows = []
    for hero in HEROES:
        r_new = row(hero, 'new'); r_old = row(hero, 'old')
        W = max(r_new.size[0], r_old.size[0])
        c = Image.new('RGBA', (W, r_new.size[1] + r_old.size[1] + 26), BG)
        d = ImageDraw.Draw(c)
        d.text((10, 6), hero, fill=(255, 255, 255, 255))
        c.alpha_composite(r_old, (0, 26)); c.alpha_composite(r_new, (0, 26 + r_old.size[1]))
        c.convert('RGB').save(os.path.join(PREV, hero + '_compare.png'))
        all_rows.append(c)
    W = max(r.size[0] for r in all_rows); H = sum(r.size[1] for r in all_rows)
    ov = Image.new('RGB', (W, H), (40, 44, 56)); y = 0
    for r in all_rows:
        ov.paste(r.convert('RGB'), (0, y)); y += r.size[1]
    ov.save(os.path.join(PREV, 'runfix_overview.png'))
    print('saved compare strips', ov.size)

    # ---- 动态 GIF：每英雄 1 个（idle 停留 0.7s -> run 0..3 循环 x2，0.28s/帧，放慢便于目检） ----
    for hero in HEROES:
        frames_rgb = []
        idle = tile(load(os.path.join(SPR, hero, 'base', 'base_0.png')))
        run_ims = [tile(load(os.path.join(SPR, hero, 'run', 'run_%d.png' % i))) for i in range(4)]
        cw, ch = CW * Z, CH * Z
        W = cw + 16; H = ch + 34

        def compose(im, label):
            c = Image.new('RGBA', (W, H), BG); d = ImageDraw.Draw(c)
            x = 8 + (cw - im.size[0]) // 2
            c.alpha_composite(im, (x, H - 14 - im.size[1]))
            d.line([(0, H - 14), (W, H - 14)], fill=LINE)
            d.text((8, 6), '%s  %s' % (hero, label), fill=(240, 240, 245, 255))
            return c.convert('RGB')
        f_idle = compose(idle, 'idle')
        seq = [compose(run_ims[i], 'run_%d' % i) for i in range(4)]
        frames_rgb = [f_idle] + seq + seq
        pframes = to_p_shared(frames_rgb, 128)
        durs = [700] + [280] * 8
        pframes[0].save(os.path.join(PREV, hero + '_run_loop.gif'), save_all=True, append_images=pframes[1:],
                        duration=durs, loop=0, disposal=2)
        print('gif', hero)

    # ---- 合集 GIF：4 英雄并排同跑 ----
    cells = []
    for hero in HEROES:
        run_ims = [tile(load(os.path.join(SPR, hero, 'run', 'run_%d.png' % i))) for i in range(4)]
        cells.append(run_ims)
    cw, ch = CW * Z, CH * Z
    W = cw * 4 + 20; H = ch + 30
    comp_rgb = []
    for k in range(4):
        c = Image.new('RGBA', (W, H), BG); d = ImageDraw.Draw(c)
        for j, hero in enumerate(HEROES):
            c.alpha_composite(cells[j][k], (10 + j * cw, H - 14 - ch))
            d.text((10 + j * cw + 4, 6), '%s run_%d' % (hero.split('_')[1], k), fill=(235, 235, 240, 255))
        d.line([(0, H - 14), (W, H - 14)], fill=LINE)
        comp_rgb.append(c.convert('RGB'))
    comp = to_p_shared(comp_rgb, 128)
    comp[0].save(os.path.join(PREV, 'runfix_all_heroes_loop.gif'), save_all=True, append_images=comp[1:],
                 duration=[320] * 4, loop=0, disposal=2)
    print('all-heroes gif saved')


if __name__ == '__main__':
    main()
