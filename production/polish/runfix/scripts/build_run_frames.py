# -*- coding: utf-8 -*-
"""跑动帧修复构建脚本（art-director / T-R1）。

做什么
-----
1) 读取「现有真跑姿 cut 原图」与「新生成的白底跑姿关键帧」；
2) 去白底 -> 去杂质连通域 -> 分帧/选帧 -> 需要时水平镜像（一律得到朝右素材）；
3) 逐帧按「躯干主体高度」归一化缩放（各帧像素密度一致，不再忽大忽小），
   复用 tools/process_ai_frames.py 的去背/缩放/去噪函数；
4) 像素化：20 色、二值 alpha、深色描边 (24,18,28)（与 tools/pixelize_all.py 同款参数，
   含各英雄的 sat/bri 调色）；逐帧迭代收敛到统一主体高度；
5) 摆到统一画布 96x64：脚底贴画布最后一行（y=63），主体水平重心对齐画布中心 x=48；
6) 输出 assets/sprites/heroes/<hero>/run/run_0..N.png + production/polish/runfix/run_manifest.json
   + preview 预览条 / GIF + raw/sel 中间帧。

约束：只读 D:/战斗 与 D:/running；只写本仓库 assets/sprites/heroes/*/run/ 与 production/polish/runfix/。
"""
import os, sys, json
import numpy as np
from PIL import Image, ImageDraw, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
from process_ai_frames import white_bg_to_alpha, green_bg_to_alpha, split_frames, crop_alpha, premul_resize, despeckle

from scipy import ndimage as ndi

CUT = r"D:/战斗/assets/_work/cut"
RUNFIX = os.path.join(ROOT, 'production', 'polish', 'runfix')
GEN = os.path.join(RUNFIX, 'raw', 'gen')
SEL = os.path.join(RUNFIX, 'raw', 'sel')
OUT_SPR = os.path.join(ROOT, 'assets', 'sprites', 'heroes')
PREV = os.path.join(RUNFIX, 'preview')
os.makedirs(SEL, exist_ok=True); os.makedirs(PREV, exist_ok=True)

CANVAS_W, CANVAS_H = 96, 64
FEET_ROW = CANVAS_H - 1          # 脚底基线：内容最低像素所在行
CENTER_X = CANVAS_W // 2         # 主体水平中心
COLORS = 20
OUTLINE_RGB = (24, 18, 28)

# 与 tools/pixelize_all.py 的 AI_TUNE 一致的调色（对生成帧同样生效，保证同角色同色感）
TUNE = {'hero1_chixiao': (1.0, 1.0), 'hero2_linjing': (1.0, 1.0),
        'hero3_yezhi': (1.45, 1.25), 'hero4_liangzi': (2.4, 1.05)}
# 生成帧的调色（生成图本身比概念图亮，避免过曝；逐英雄目检后定）
TUNE_GEN = {'hero1_chixiao': (1.0, 1.0), 'hero2_linjing': (1.0, 1.0),
            'hero3_yezhi': (1.0, 1.0), 'hero4_liangzi': (1.0, 1.0)}
TARGET_SOLID = {'hero1_chixiao': 55, 'hero2_linjing': 54, 'hero3_yezhi': 56, 'hero4_liangzi': 54}

# 每帧来源：kind=cut(现有 cut 原图) / gen(新生成图)
#   cut: name=cut 文件名（不含 .png），flip=是否镜像
#   gen: name=生成图文件名，n=图内帧数，idx=取第几帧
FRAMES = {
    'hero1_chixiao': [
        dict(kind='cut', name='hero1_chixiao_base__base__c1', flip=False, role='contact A（前腿前伸落地，后腿折叠抬起）'),
        dict(kind='gen', name='hero1_run_ai_v1.png', n=2, idx=0, role='passing A（支撑腿垂直，另一膝前顶）'),
        dict(kind='gen', name='hero1_run_ai_v1.png', n=2, idx=1, role='contact B（换腿前伸落地）'),
        dict(kind='cut', name='hero1_chixiao_actions__actions__c0', flip=False, role='passing B（前膝前顶 / 后腿蹬地）'),
    ],
    'hero2_linjing': [
        dict(kind='cut', name='hero2_linjing_base__base__c1', flip=False, role='contact A（盾在前，前腿前伸）'),
        dict(kind='gen', name='hero2_run_passingA_v2.png', n=1, idx=0, role='passing A（支撑腿垂直，另一膝前顶，剑后摆）'),
        dict(kind='cut', name='hero2_linjing_moves__moves__c0', flip=True, role='contact B（镜像自原生朝左素材，剑在前）'),
        dict(kind='gen', name='hero2_run_passingB_v2.png', n=1, idx=0, role='passing B（紧凑过渡，盾前收）'),
    ],
    'hero3_yezhi': [
        dict(kind='cut', name='hero3_yezhi_actions__actions__c0', flip=False, role='contact A（前腿前伸，后腿折叠）'),
        dict(kind='gen', name='hero3_run_ai_v1.png', n=2, idx=0, role='passing A（支撑腿垂直，另一膝前顶，拳收胸前）'),
        dict(kind='gen', name='hero3_run_ai_v1.png', n=2, idx=1, role='contact B（换腿前伸落地）'),
        dict(kind='gen', name='hero3_run_passingB_v1.png', n=1, idx=0, role='passing B（另一膝前顶，拳收胸前）'),
    ],
    'hero4_liangzi': [
        dict(kind='cut', name='hero4_liangzi_base__base__c1', flip=False, role='contact A（前腿前伸落地，全息环在身后）'),
        dict(kind='gen', name='hero4_run_ai_v1.png', n=2, idx=0, role='passing A（支撑腿垂直，另一膝前顶）'),
        dict(kind='gen', name='hero4_run_ai_v1.png', n=2, idx=1, role='contact B（换腿前伸落地）'),
        dict(kind='cut', name='hero4_liangzi_actions__actions__c0', flip=False, role='passing B（前膝前顶 / 后腿蹬地）'),
    ],
}
HERO_ORDER = ['hero1_chixiao', 'hero2_linjing', 'hero3_yezhi', 'hero4_liangzi']


# ------------------------------------------------------------------ 图像工具
def keep_main_components(im, rel=0.02):
    """去掉零散噪点/独立细线（如脱离的刀光、地面线），只留面积 >= 最大连通域 2% 的连通域。"""
    arr = np.asarray(im.convert('RGBA')).copy()
    m = arr[..., 3] > 30
    lab, n = ndi.label(m)
    if n <= 1:
        return im
    sizes = ndi.sum(m, lab, range(1, n + 1))
    keep = np.zeros(n + 1, bool)
    mx = sizes.max()
    for k in range(1, n + 1):
        if sizes[k - 1] >= mx * rel:
            keep[k] = True
    drop = m & ~keep[lab]
    arr[..., 3][drop] = 0
    return Image.fromarray(arr, 'RGBA')


def solid_height(im, frac=0.01):
    """主体高度：alpha 掩膜做一次腐蚀后，最大连通域的高度（屏蔽细碎火焰/刀光/飘带尖端）。"""
    arr = np.asarray(im.convert('RGBA'))
    m = arr[..., 3] > 60
    r = max(1, int(round(min(arr.shape[0], arr.shape[1]) * frac)))
    m2 = ndi.binary_erosion(m, iterations=r)
    lab, n = ndi.label(m2)
    if n == 0:
        return None
    sizes = ndi.sum(m2, lab, range(1, n + 1))
    k = int(np.argmax(sizes)) + 1
    ys, xs = np.where(lab == k)
    return int(ys.max() - ys.min() + 1)


def pixelize_scaled(im, scale, colors, outline=True, alpha_th=0.5, sat=1.0, bri=1.0):
    """镜像自 tools/pixelize_all.py::pixelize_scaled（加 sat/bri 调色；输出含 1px 深色描边）。"""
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
        out[..., :3][edge] = OUTLINE_RGB
        res = out
    return Image.fromarray(res, 'RGBA')


def load_raw_frame(spec):
    """读来源 -> 去背 -> 去杂质 -> （多帧图按列切分选帧）-> 镜像 -> 紧致裁剪。返回 RGBA。"""
    if spec['kind'] == 'cut':
        im = Image.open(os.path.join(CUT, spec['name'] + '.png')).convert('RGBA')
        im = keep_main_components(im)
        if spec.get('flip'):
            im = ImageOps.mirror(im)
        return crop_alpha(im, pad=2, th=20)
    else:
        src = Image.open(os.path.join(GEN, spec['name'])).convert('RGB')
        rgb = np.asarray(src).astype(np.float32) / 255.0
        is_green = ((rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2])) > 0.2).mean() > 0.2
        im = green_bg_to_alpha(src) if is_green else white_bg_to_alpha(src)
        im = keep_main_components(im, rel=0.02)
        if spec.get('n', 1) > 1:
            parts = split_frames(im, n=spec['n'], alpha_min=110, margin=140)
            im = parts[spec['idx']]
        im = keep_main_components(im, rel=0.02)
        if spec.get('flip'):
            im = ImageOps.mirror(im)
        return crop_alpha(im, pad=2, th=20)


def normalize_pixelize(raw, target_solid, sat, bri, tag=''):
    """迭代缩放：让像素化后主体高度收敛到 target_solid（±0.5px）。返回 (pixel_img, scale, solid_px)。
    量化高度是整数，可能 54/55 之间来回跳，所以保留「离目标最近」的一版。"""
    s_raw = solid_height(raw, 0.01)
    scale = target_solid / float(s_raw)
    best = None
    best_err = 1e9
    for it in range(8):
        px = pixelize_scaled(raw, scale, COLORS, sat=sat, bri=bri)
        s_out = solid_height(px, 0.02)  # 56px 高：r=max(1, round(min(w,h)*0.02))=1~2 → 用 0.02 保证 r=1
        if s_out is None:
            break
        err = abs(s_out - target_solid)
        if err < best_err:
            best_err = err; best = (px, scale, s_out)
        if err == 0:
            break
        scale *= target_solid / float(s_out)
    return best


def place_on_canvas(px):
    """把像素帧摆到 96x64 画布：内容最低像素=FEET_ROW；主体（腐蚀去描边后的最大连通域）bbox 水平中心=CENTER_X。"""
    arr = np.asarray(px.convert('RGBA'))
    h, w = arr.shape[:2]
    m = arr[..., 3] > 0
    ys, xs = np.where(m)
    bot = ys.max()
    # 主体区域（用于水平对齐）：去掉描边环 -> 腐蚀 1 次取最大连通域
    m2 = ndi.binary_erosion(m, iterations=1)
    lab, n = ndi.label(m2)
    if n > 0:
        sizes = ndi.sum(m2, lab, range(1, n + 1))
        k = int(np.argmax(sizes)) + 1
        ys2, xs2 = np.where(lab == k)
        cx = (xs2.min() + xs2.max()) / 2.0
        core_top, core_bot = ys2.min(), ys2.max()
    else:
        cx = (xs.min() + xs.max()) / 2.0
        core_top, core_bot = ys.min(), ys.max()
    ox = int(round(CENTER_X - cx))
    # 裁剪越界保护
    if ox < 0:
        arr = arr[:, -ox:]; w = arr.shape[1]; ox = 0
    if ox + w > CANVAS_W:
        arr = arr[:, :CANVAS_W - ox]; w = arr.shape[1]
    canvas = np.zeros((CANVAS_H, CANVAS_W, 4), np.uint8)
    # 纵向：内容最低像素落在 FEET_ROW（画布最后一行）
    if bot >= FEET_ROW:
        arr = arr[bot - FEET_ROW:, :] if bot > FEET_ROW else arr  # 过高时裁掉最顶上的火焰尖
        bot = FEET_ROW
    y0 = FEET_ROW - bot
    if y0 < 0:
        arr = arr[-y0:, :]; y0 = 0
    hh = min(arr.shape[0], CANVAS_H - y0)
    ww = min(arr.shape[1], CANVAS_W - ox)
    canvas[y0:y0 + hh, ox:ox + ww] = arr[:hh, :ww]
    return Image.fromarray(canvas, 'RGBA'), dict(offset_x=ox, crop_top=(bot > FEET_ROW))


def measure_frame(im):
    arr = np.asarray(im.convert('RGBA'))
    m = arr[..., 3] > 0
    ys, xs = np.where(m)
    bbox = [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())]
    # 主体（去 1px 描边后最大连通域）
    m2 = ndi.binary_erosion(m, iterations=1)
    lab, n = ndi.label(m2)
    sizes = ndi.sum(m2, lab, range(1, n + 1))
    k = int(np.argmax(sizes)) + 1
    ys2, xs2 = np.where(lab == k)
    return dict(
        bbox=bbox, bbox_w=bbox[2] - bbox[0] + 1, bbox_h=bbox[3] - bbox[1] + 1,
        feet_y=int(bbox[3]), top_y=int(bbox[1]),
        body_top=int(ys2.min()), body_bottom=int(ys2.max()),
        body_h=int(ys2.max() - ys2.min() + 1),
        body_cx=float((xs2.min() + xs2.max()) / 2.0),
        alpha_pixels=int(m.sum()),
    )


def main():
    manifest = {
        'meta': {
            'task': 'T-R1 跑动帧修复：真跑姿关键帧 + 统一画布/脚底基线',
            'author': 'art-director（林绘澄）',
            'canvas': {'w': CANVAS_W, 'h': CANVAS_H},
            'face': 'right',       # 所有 run 帧素材原生朝右（与现有待机/跳跃等朝左的素材相反）
            'feet_row': FEET_ROW,  # 脚底基线：内容最低像素所在行（画布最后一行）
            'center_x': CENTER_X,
            'pixel_style': {'colors': COLORS, 'outline_rgb': list(OUTLINE_RGB), 'alpha': 'binary (0/255)'},
            'run_fps_suggest': 11,
            'loop': '0→1→2→3→0（contact A → passing A → contact B → passing B）',
            'notes': '像素高度按「主体高度」逐帧归一（同一角色各帧像素密度一致）；runtime k 只需按画布高度固定即可。',
        },
        'heroes': {}
    }
    for hero in HERO_ORDER:
        out_dir = os.path.join(OUT_SPR, hero, 'run')
        os.makedirs(out_dir, exist_ok=True)
        sat, bri = TUNE[hero]
        satg, brig = TUNE_GEN[hero]
        frames_meta = []
        for i, spec in enumerate(FRAMES[hero]):
            raw = load_raw_frame(spec)
            raw.save(os.path.join(SEL, '%s_run_%d_raw.png' % (hero, i)))
            if spec['kind'] == 'gen':
                px, scale, s_out = normalize_pixelize(raw, TARGET_SOLID[hero], satg, brig)
            else:
                px, scale, s_out = normalize_pixelize(raw, TARGET_SOLID[hero], sat, bri)
            canvas, pinfo = place_on_canvas(px)
            out_path = os.path.join(out_dir, 'run_%d.png' % i)
            canvas.save(out_path)
            m = measure_frame(canvas)
            frames_meta.append(dict(
                file='run_%d.png' % i,
                assetKey='sprites/heroes/%s/run/run_%d.png' % (hero, i),
                role=spec['role'],
                source=('existing:' + spec['name'] + ('.png' if spec['kind'] == 'cut' else '')) if spec['kind'] == 'cut' else ('generated:' + spec['name'] + '#%d' % spec['idx']),
                flip=bool(spec.get('flip')),
                scale=round(scale, 5), **m))
            print('%-16s run_%d  %-38s bbox_h=%2d body_h=%2d feet_y=%2d body_cx=%.1f scale=%.4f'
                  % (hero, i, spec['role'], m['bbox_h'], m['body_h'], m['feet_y'], m['body_cx'], scale))
        fs = frames_meta
        manifest['heroes'][hero] = dict(
            dir='sprites/heroes/%s/run/' % hero,
            canvas={'w': CANVAS_W, 'h': CANVAS_H},
            feet_row=FEET_ROW, center_x=CENTER_X, face='right',
            frames=fs,
            stats=dict(
                frames=len(fs),
                bbox_h_range=[min(f['bbox_h'] for f in fs), max(f['bbox_h'] for f in fs)],
                body_h_range=[min(f['body_h'] for f in fs), max(f['body_h'] for f in fs)],
                feet_y_unique=sorted(set(f['feet_y'] for f in fs)),
                body_cx_range=[min(f['body_cx'] for f in fs), max(f['body_cx'] for f in fs)],
            ),
        )
    with open(os.path.join(RUNFIX, 'run_manifest.json'), 'w', encoding='utf-8') as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
    print('manifest saved')


if __name__ == '__main__':
    main()
