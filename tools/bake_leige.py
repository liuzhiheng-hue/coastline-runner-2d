# -*- coding: utf-8 -*-
"""把豆包《雷霆斧战士》素材包烘焙成游戏规格的像素帧（第 6 英雄「雷戈」）

输入：解压后的《雷霆斧战士》素材包目录（需包含 透明底/ 子目录）
      python tools/bake_leige.py <素材目录> [--preview <预览输出目录>]
      素材目录也可用环境变量 LEIGE_SRC 指定。

输出：assets/sprites/heroes/hero6_leige/
       base/    待机 6 帧（84×108 画布，原生朝左）+ portrait.png（待机首帧按内容紧裁，供 HUD/菜单头像）
       run/     奔跑 8 帧（96×64 统一画布，原生朝右，脚底=最后一行）
       jump/    跳跃 5 帧（取自下劈空中/落地帧：0 团身 1 翻转 2/3 朝下 4 落地屈膝）
       attack/  普攻 6 帧
       skill/   回旋雷斧 6 帧
       bolt/    雷力状态远程雷电 6 帧
       ult/     雷霆审判 8 帧
       dive/    二段跳下雷（带斧）6 帧
       divebare/二段跳下雷（空手）6 帧
       hurt/    受击倒地 4 帧（同时作为 dead 序列）
       fx/      飞斧 axe_0..7 / 光环 aura_0..5 / 雷暴 storm_0..5 / 眩晕 stun_0..5 /
                冲击波 shock_0..5 / 光束 beam_0..5 / 图标 icon_0..3

处理要点：
 1) 切帧：优先按「透明列空隙」切（多张素材总宽不能整除帧数、或帧间距不均，均分必切歪）；
    07_大招 用均分（543×8 刚好整除）。可整除且间隙规则的也用空隙切，结果一致。
 2) 缩放：全部用预乘 alpha 的 LANCZOS 重采样，再按 alpha 阈值二值化（保留硬边像素风，不产生半透明毛边）。
 3) 对齐：角色帧按「脚底贴画布最后一行 + 脚底区域水平居中」对齐（消除原素材逐帧脚底漂移）；
    特效/投掷物按中心对齐；雷暴按底边对齐；光束按束流轴线垂直居中、左缘对齐。
 4) 朝向：原素材所有动作都原生朝「右」。按引擎约定（见 src/adventure.js HERO_LIST 注释）——
    除 run 之外的英雄帧原生朝「左」、面向右时翻转；run 帧原生朝「右」。
    因此这里把除 run 以外的角色帧全部水平镜像；fx/beam 仍按「向右射出」烘焙（引擎按朝向镜像绘制）。
 5) 尺寸：所有非 run 角色帧共用同一画布高度（108），角色站高约 58px（与现有英雄 59px 同高），
    引擎 computeHeroScales 会让各状态显示身高一致；run 固定 96×64（与现有英雄跑动帧一致）。
 6) HUD/菜单头像用 base/portrait.png（内容紧裁），避免大画布留白把头像画小。
"""
import argparse
import os
import sys
from pathlib import Path

try:
    from PIL import Image
    import numpy as np
except Exception as e:  # pragma: no cover
    print("需要 Pillow 与 numpy：", e)
    sys.exit(2)

ROOT = Path(__file__).resolve().parent.parent
OUT_HERO = ROOT / "assets" / "sprites" / "heroes" / "hero6_leige"

# ---------------- 角色动作表（源文件 / 帧数 / 画布 / 参照身高 / 目标身高 / 切帧空隙阈值） ----------------
CHAR_SPECS = [
    # name,       src file,                       n,  canvas(W,H), ref_h, target_h, gap, mode
    ("base",     "02_待机循环_6帧_透明.png",          6, (84, 108),  452, 58, 10, "auto"),
    ("run",      "03_奔跑循环_8帧_透明.png",          8, (96, 64),   357, 56, 10, "auto"),
    ("attack",   "04_普攻_雷电斧挥砍_6帧_透明.png",    6, (112, 108), 440, 58, 10, "auto"),
    ("skill",    "05_技能_回旋飞斧_6帧_透明.png",      6, (132, 108), 560, 58, 10, "auto"),
    ("bolt",     "06_雷力状态_双手远程雷电_6帧_透明.png", 6, (136, 108), 494, 58, 10, "auto"),
    ("ult",      "07_大招_雷霆审判_8帧_透明.png",       8, (132, 108), 329, 58, 10, "equal"),
    ("dive",     "08_二段跳下雷_带斧_6帧_透明.png",     6, (132, 108), 600, 58, 10, "auto"),
    ("divebare", "08b_二段跳下雷_空手_6帧_透明.png",   6, (140, 108), 500, 58, 10, "auto"),
    ("hurt",     "09_受击倒地_4帧_透明.png",          4, (152, 108), 432, 58, 10, "auto"),
]

# ---------------- 特效/投掷物 ----------------
FX_SPECS = [
    # name,  src file,                        n,  canvas(W,H), anchor,      scale or target
    ("axe",  "11_雷电战斧投掷物_8帧_透明.png",   8, (64, 64),   "center",  ("maxdim", 54)),
    ("aura", "12_雷力状态光环_6帧_透明.png",     6, (72, 72),   "center",  ("maxdim", 68)),
    ("storm", "13b_大招雷电风暴_纯特效_6帧_透明.png", 6, (200, 200), "bottom", ("maxw", 180)),
    ("stun", "14_眩晕特效_6帧_透明.png",         6, (40, 40),   "center",  ("maxdim", 36)),
    ("shock", "15_二段跳下劈冲击波_6帧_透明.png", 6, (160, 80),  "feet",    ("maxw", 150)),
]
FX_GAP = {"shock": 24}
ICON_SPEC = ("icon", "16_技能图标_4个_透明.png", 4, (64, 64), "center", ("maxdim", 58))


def slice_cells(alpha, n, gap, mode):
    """返回 n 个 (x0, x1) 列区间（闭区间）"""
    W = alpha.shape[1]
    if mode == "equal":
        return [(round(i * W / n), round((i + 1) * W / n) - 1) for i in range(n)]
    col = (alpha > 16).sum(axis=0) > 0
    runs, st = [], None
    for x in range(W):
        if col[x] and st is None:
            st = x
        if not col[x] and st is not None:
            runs.append((st, x - 1))
            st = None
    if st is not None:
        runs.append((st, W - 1))
    merged = []
    for r in runs:
        if merged and r[0] - merged[-1][1] - 1 <= gap:
            merged[-1] = (merged[-1][0], r[1])
        else:
            merged.append(r)
    runs = [r for r in merged if r[1] - r[0] >= 6]
    if len(runs) == n:
        return runs
    # 回退：均分
    return [(round(i * W / n), round((i + 1) * W / n) - 1) for i in range(n)]


def resize_premul(crop, size):
    """预乘 alpha 的 LANCZOS 缩放 → 按 alpha 阈值二值化（硬边）"""
    pm = crop.convert("RGBa").resize(size, Image.LANCZOS).convert("RGBA")
    arr = np.array(pm)
    a = arr[:, :, 3]
    mask = a >= 120
    arr[~mask] = 0
    arr[mask, 3] = 255
    return Image.fromarray(arr, "RGBA")


def alpha_bbox(im):
    a = np.array(im)[:, :, 3] > 0
    ys = np.where(a.any(1))[0]
    xs = np.where(a.any(0))[0]
    return int(xs[0]), int(xs[-1]), int(ys[0]), int(ys[-1])


def feet_anchor(im):
    """脚底锚点：bbox 底部 8% 行带内不透明像素的水平中点；返回 (ax, bottom_row)"""
    a = np.array(im)[:, :, 3] > 0
    ys = np.where(a.any(1))[0]
    if len(ys) == 0:
        return None
    x0 = int(np.where(a.any(0))[0][0]); x1 = int(np.where(a.any(0))[0][-1])
    y0, y1 = int(ys[0]), int(ys[-1])
    band = max(2, round((y1 - y0 + 1) * 0.08))
    sub = a[max(y0, y1 - band + 1):y1 + 1, :]
    xs = np.where(sub.any(0))[0]
    if len(xs) == 0:
        ax = (x0 + x1 + 1) / 2.0
    else:
        ax = (int(xs[0]) + int(xs[-1]) + 1) / 2.0
    return ax, y1


def bake_char_frame(crop, scale, canvas, anchor="feet"):
    """crop: 原始分辨率的内容切片（含透明边）; 返回 (baked_img, info)"""
    cw, ch = canvas
    arr = np.array(crop)
    ys = np.where((arr[:, :, 3] > 16).any(1))[0]
    xs = np.where((arr[:, :, 3] > 16).any(0))[0]
    if len(ys) == 0:
        return Image.new("RGBA", canvas, (0, 0, 0, 0)), {"empty": True}
    tight = crop.crop((int(xs[0]), int(ys[0]), int(xs[-1]) + 1, int(ys[-1]) + 1))
    tw, th = max(1, round(tight.width * scale)), max(1, round(tight.height * scale))
    rs = resize_premul(tight, (tw, th))
    bx0, bx1, by0, by1 = alpha_bbox(rs)
    warn = []
    out = Image.new("RGBA", canvas, (0, 0, 0, 0))
    if anchor == "feet":
        ax, bottom = feet_anchor(rs)
        px = round(cw / 2.0 - ax)
        py = (ch - 1) - bottom
    else:  # center
        ax = (bx0 + bx1 + 1) / 2.0
        ay = (by0 + by1 + 1) / 2.0
        px = round(cw / 2.0 - ax)
        py = round(ch / 2.0 - ay)
    if px + bx0 < 0 or px + bx1 >= cw or py + by0 < 0 or py + by1 >= ch:
        warn.append("clip(px=%d,py=%d,bbox=%d,%d..%d,%d canvas=%dx%d)" % (px, py, bx0, by0, bx1, by1, cw, ch))
        lx, ty = max(0, -px), max(0, -py)
        big = Image.new("RGBA", (max(cw, px + bx1 + 1), max(ch, py + by1 + 1)), (0, 0, 0, 0))
        big.alpha_composite(rs, (px + lx, py + ty))
        out = big.crop((lx, ty, lx + cw, ty + ch))
    else:
        out.alpha_composite(rs, (px, py))
    info = {"w": int(bx1 - bx0 + 1), "h": int(by1 - by0 + 1), "bottom_gap": int(ch - 1 - (py + by1)), "warn": warn}
    return out, info


def bake_simple_frame(crop, scale, canvas, anchor="center", extra=None):
    """特效/投掷物：按 bbox 缩放并锚定"""
    cw, ch = canvas
    arr = np.array(crop)
    ys = np.where((arr[:, :, 3] > 16).any(1))[0]
    xs = np.where((arr[:, :, 3] > 16).any(0))[0]
    if len(ys) == 0:
        return Image.new("RGBA", canvas, (0, 0, 0, 0)), {"empty": True}
    tight = crop.crop((int(xs[0]), int(ys[0]), int(xs[-1]) + 1, int(ys[-1]) + 1))
    tw, th = max(1, round(tight.width * scale)), max(1, round(tight.height * scale))
    # 防止因取整超过画布
    tw, th = min(tw, cw), min(th, ch)
    rs = resize_premul(tight, (tw, th))
    bx0, bx1, by0, by1 = alpha_bbox(rs)
    out = Image.new("RGBA", canvas, (0, 0, 0, 0))
    warn = []
    if anchor == "center":
        px = round(cw / 2.0 - (bx0 + bx1 + 1) / 2.0)
        py = round(ch / 2.0 - (by0 + by1 + 1) / 2.0)
    elif anchor == "bottom":
        px = round(cw / 2.0 - (bx0 + bx1 + 1) / 2.0)
        py = (ch - 2) - by1
    elif anchor == "feet":
        ax, bottom = feet_anchor(rs)
        px = round(cw / 2.0 - ax)
        py = (ch - 2) - bottom
    else:
        px, py = 0, 0
    if px + bx0 < 0 or px + bx1 >= cw or py + by0 < 0 or py + by1 >= ch:
        warn.append("clip(px=%d,py=%d,bbox=%d,%d..%d,%d canvas=%dx%d)" % (px, py, bx0, by0, bx1, by1, cw, ch))
        lx, ty = max(0, -px), max(0, -py)
        big = Image.new("RGBA", (max(cw, px + bx1 + 1), max(ch, py + by1 + 1)), (0, 0, 0, 0))
        big.alpha_composite(rs, (px + lx, py + ty))
        out = big.crop((lx, ty, lx + cw, ty + ch))
    else:
        out.alpha_composite(rs, (px, py))
    return out, {"w": tw, "h": th, "warn": warn}


def bake_beam(src_im, n, canvas):
    """光束：去掉左侧手部，只保留束流；按亮度加权行求束流轴，垂直居中、左缘贴齐"""
    arr = np.array(src_im).astype(np.int32)
    A = arr[:, :, 3]
    W, H = src_im.size
    cells = slice_cells(A, n, 10, "auto")
    R, G, B = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    skin = (A > 128) & (R > G + 25) & (R > B + 25) & (R > 110) & (G > 60)
    crops = []
    for (x0, x1) in cells:
        sc = skin[:, x0:x1 + 1].sum(0)
        cols = np.where(sc > 2)[0]
        skin_end = x0 + int(cols[-1]) if len(cols) else x0
        cx0 = skin_end + 1
        sub = A[:, cx0:x1 + 1] > 16
        # 用亮度加权求光束轴线（亮核）
        ys = np.where(sub.any(1))[0]
        lum = (R[:, cx0:x1 + 1] + G[:, cx0:x1 + 1] + B[:, cx0:x1 + 1]) * (A[:, cx0:x1 + 1] > 16)
        rowsum = lum.sum(1).astype(np.float64)
        yy = np.arange(H)
        axis = float((rowsum * yy).sum() / max(1.0, rowsum.sum()))
        y0 = max(0, int(round(axis)) - 130)
        y1 = min(H - 1, int(round(axis)) + 130)
        xs = np.where(sub.any(0))[0]
        crops.append((cx0 + int(xs[0]), y0, cx0 + int(xs[-1]) + 1, y1 + 1))
    maxw = max(c[2] - c[0] for c in crops)
    cw, ch = canvas
    S = (cw - 8) / maxw
    frames, infos = [], []
    for (cx0, cy0, cx1, cy1) in crops:
        sub = src_im.crop((cx0, cy0, cx1, cy1))
        tw, th = max(1, round((cx1 - cx0) * S)), max(1, round((cy1 - cy0) * S))
        tw, th = min(tw, cw), min(th, ch)
        rs = resize_premul(sub, (tw, th))
        bx0, bx1, by0, by1 = alpha_bbox(rs)
        out = Image.new("RGBA", canvas, (0, 0, 0, 0))
        px = 4 - bx0
        py = round(ch / 2.0 - (by0 + by1 + 1) / 2.0)
        if px + bx0 < 0 or px + bx1 >= cw or py + by0 < 0 or py + by1 >= ch:
            lx, ty2 = max(0, -px), max(0, -py)
            big = Image.new("RGBA", (max(cw, px + bx1 + 1), max(ch, py + by1 + 1)), (0, 0, 0, 0))
            big.alpha_composite(rs, (px + lx, py + ty2))
            out = big.crop((lx, ty2, lx + cw, ty2 + ch))
            infos.append({"w": tw, "h": th, "warn": ["clip"]})
        else:
            out.alpha_composite(rs, (px, py))
            infos.append({"w": tw, "h": th, "warn": []})
        frames.append(out)
    return frames, infos, S


def contact_sheet(frames, out_path, scale=3, bg=(56, 64, 80), label=""):
    """把一组帧拼成预览条（最近邻放大）"""
    if not frames:
        return
    fw, fh = frames[0].size
    pad = 8
    W = sum(f.width for f in frames) + pad * (len(frames) + 1)
    H = max(f.height for f in frames) + pad * 2
    sheet = Image.new("RGB", (W * scale, H * scale), bg)
    x = pad
    for f in frames:
        b = Image.new("RGBA", f.size, (0, 0, 0, 0))
        b.alpha_composite(f)
        bgf = Image.new("RGB", f.size, bg)
        bgf.paste(b, (0, 0), b)
        if scale != 1:
            bgf = bgf.resize((f.width * scale, f.height * scale), Image.NEAREST)
        sheet.paste(bgf, (x * scale, pad * scale))
        x += f.width + pad
    sheet.save(out_path, quality=92)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src", nargs="?", default=os.environ.get("LEIGE_SRC", ""))
    ap.add_argument("--preview", default="")
    args = ap.parse_args()
    src = Path(args.src)
    if not (src / "透明底").is_dir():
        # 允许直接传 透明底 目录
        if src.name == "透明底" and src.is_dir():
            src = src.parent
        else:
            print("素材目录无效（需包含 透明底/）：", src)
            sys.exit(2)
    tdir = src / "透明底"
    prev = Path(args.preview) if args.preview else None
    if prev:
        prev.mkdir(parents=True, exist_ok=True)

    warnings = []
    print("== 角色动作帧 ==")
    for name, fn, n, canvas, ref_h, target_h, gap, mode in CHAR_SPECS:
        im = Image.open(tdir / fn).convert("RGBA")
        A = np.array(im)[:, :, 3]
        cells = slice_cells(A, n, gap, mode)
        S = target_h / float(ref_h)
        outdir = OUT_HERO / name
        outdir.mkdir(parents=True, exist_ok=True)
        frames = []
        print("[%s] src=%s %dx%d frames=%d scale=%.4f canvas=%dx%d" % (name, fn, im.width, im.height, n, S, canvas[0], canvas[1]))
        for i, (x0, x1) in enumerate(cells):
            crop = im.crop((max(0, x0 - 2), 0, min(im.width, x1 + 3), im.height))
            f, info = bake_char_frame(crop, S, canvas, "feet")
            if name != "run":
                # 引擎约定：非 run 英雄帧原生朝左（原素材全部朝右）；run 保持原生朝右
                f = f.transpose(Image.FLIP_LEFT_RIGHT)
            f.save(outdir / ("%s_%d.png" % (name, i)), optimize=True)
            frames.append(f)
            flag = ("  ⚠ " + "; ".join(info["warn"])) if info.get("warn") else ""
            print("   f%d bbox=%dx%d bottom_gap=%d%s" % (i, info.get("w", 0), info.get("h", 0), info.get("bottom_gap", 0), flag))
            if info.get("warn"):
                warnings.append("%s_%d: %s" % (name, i, "; ".join(info["warn"])))
        if prev:
            contact_sheet(frames, prev / ("sheet_%s.jpg" % name), 3)

    # ---- jump：从已烘好的 dive 帧派生（0 团身 / 1 翻转 / 2,3 朝下 / 4 落地屈膝） ----
    jdir = OUT_HERO / "jump"
    jdir.mkdir(parents=True, exist_ok=True)
    jmap = [0, 1, 2, 2, 5]
    for i, di in enumerate(jmap):
        Image.open(OUT_HERO / "dive" / ("dive_%d.png" % di)).save(jdir / ("jump_%d.png" % i), optimize=True)
    print("[jump] 由 dive 帧派生: %s" % jmap)

    # ---- portrait：待机首帧按内容紧裁（HUD 46×62 / 菜单卡片头像用；大画布留白会把头像画小） ----
    p0 = Image.open(OUT_HERO / "base" / "base_0.png").convert("RGBA")
    bx0, bx1, by0, by1 = alpha_bbox(p0)
    port = p0.crop((max(0, bx0 - 1), max(0, by0 - 1), min(p0.width, bx1 + 2), min(p0.height, by1 + 2)))
    port.save(OUT_HERO / "base" / "portrait.png", optimize=True)
    print("[portrait] base_0 紧裁 -> %dx%d" % port.size)

    # ---- 特效 ----
    print("== 特效 / 投掷物 ==")
    for name, fn, n, canvas, anchor, (how, val) in FX_SPECS:
        im = Image.open(tdir / fn).convert("RGBA")
        A = np.array(im)[:, :, 3]
        cells = slice_cells(A, n, FX_GAP.get(name, 10), "auto")
        # 先量最大内容尺寸定统一缩放
        dims = []
        for (x0, x1) in cells:
            sub = A[:, max(0, x0 - 2):min(im.width, x1 + 3)] > 16
            ys = np.where(sub.any(1))[0]; xs = np.where(sub.any(0))[0]
            dims.append((int(xs[-1] - xs[0] + 1), int(ys[-1] - ys[0] + 1)))
        if how == "maxdim":
            S = val / float(max(max(w, h) for w, h in dims))
        else:  # maxw
            S = val / float(max(w for w, h in dims))
        outdir = OUT_HERO / "fx"
        outdir.mkdir(parents=True, exist_ok=True)
        frames = []
        print("[%s] src=%s frames=%d scale=%.4f canvas=%dx%d" % (name, fn, n, S, canvas[0], canvas[1]))
        for i, (x0, x1) in enumerate(cells):
            crop = im.crop((max(0, x0 - 2), 0, min(im.width, x1 + 3), im.height))
            f, info = bake_simple_frame(crop, S, canvas, anchor)
            f.save(outdir / ("%s_%d.png" % (name, i)), optimize=True)
            frames.append(f)
            flag = ("  ⚠ " + "; ".join(info["warn"])) if info.get("warn") else ""
            print("   f%d -> %dx%d%s" % (i, info.get("w", 0), info.get("h", 0), flag))
            if info.get("warn"):
                warnings.append("%s_%d: %s" % (name, i, "; ".join(info["warn"])))
        if prev:
            contact_sheet(frames, prev / ("sheet_fx_%s.jpg" % name), 3 if name not in ("storm", "shock") else 2)

    # ---- 图标 ----
    print("== 技能图标 ==")
    name, fn, n, canvas, anchor, (how, val) = ICON_SPEC
    im = Image.open(tdir / fn).convert("RGBA")
    A = np.array(im)[:, :, 3]
    cells = slice_cells(A, n, 10, "auto")
    dims = []
    for (x0, x1) in cells:
        sub = A[:, max(0, x0 - 2):min(im.width, x1 + 3)] > 16
        ys = np.where(sub.any(1))[0]; xs = np.where(sub.any(0))[0]
        dims.append((int(xs[-1] - xs[0] + 1), int(ys[-1] - ys[0] + 1)))
    S = val / float(max(max(w, h) for w, h in dims))
    frames = []
    for i, (x0, x1) in enumerate(cells):
        crop = im.crop((max(0, x0 - 2), 0, min(im.width, x1 + 3), im.height))
        f, info = bake_simple_frame(crop, S, canvas, anchor)
        f.save(OUT_HERO / "fx" / ("icon_%d.png" % i), optimize=True)
        frames.append(f)
        print("   icon_%d -> %dx%d %s" % (i, info.get("w", 0), info.get("h", 0), info.get("warn") or ""))
    if prev:
        contact_sheet(frames, prev / "sheet_fx_icon.jpg", 3)

    # ---- 光束（去手裁切） ----
    print("== 雷电光束 ==")
    bim = Image.open(tdir / "10_双手雷电光束_6帧_透明.png").convert("RGBA")
    bframes, binfo, bs = bake_beam(bim, 6, (192, 156))
    for i, f in enumerate(bframes):
        f.save(OUT_HERO / "fx" / ("beam_%d.png" % i), optimize=True)
        print("   beam_%d -> %dx%d scale=%.3f %s" % (i, binfo[i]["w"], binfo[i]["h"], bs, binfo[i]["warn"]))

    if prev:
        contact_sheet(bframes, prev / "sheet_fx_beam.jpg", 3, bg=(48, 54, 68))
        print("preview ->", prev)
    print("\n完成。警告数：%d" % len(warnings))
    for w in warnings:
        print("  !", w)


if __name__ == "__main__":
    main()
