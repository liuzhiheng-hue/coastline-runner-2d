# -*- coding: utf-8 -*-
"""按游戏坐标拼 w1 美术静态预览（不跑引擎），自查 NPC 比例/贴地/背景点缀。
用法：python tools/preview_w1_art.py [cam]
输出：assets/_work/pixel_pick/preview_w1_<cam>.png
"""
import os, sys
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = os.path.join(ROOT, "assets")
OUTD = os.path.join(A, "_work", "pixel_pick")
W, H, GY = 1280, 720, 505

cam = int(sys.argv[1]) if len(sys.argv) > 1 else 0

def load(p):
    return Image.open(os.path.join(A, p)).convert("RGBA")

canvas = Image.new("RGBA", (W, H), (20, 16, 12, 255))
try:
    bg = load("maps/w1_highway.webp").resize((int(W * 1.12), H), Image.LANCZOS)
    maxoff = W * 0.12
    off = -min(maxoff, max(0, cam * 0.12))
    canvas.alpha_composite(bg, (int(off), 0))
except Exception as e:
    print("bg fail", e)

dr = ImageDraw.Draw(canvas, "RGBA")
# 近似 tint 渐变
for y in range(H):
    t = y / H
    if t < 0.55:
        k = t / 0.55
        c0 = (52, 36, 18, 128); c1 = (92, 58, 28, 36)
    else:
        k = (t - 0.55) / 0.45
        c0 = (92, 58, 28, 36); c1 = (24, 13, 7, 148)
    c = tuple(int(c0[i] + (c1[i] - c0[i]) * k) for i in range(4))
    dr.line([(0, y), (W, y)], fill=c)

def ground_y(wx):
    # 与 story-data w1.terrain 一致
    segs = [(1620, 505, 1820, 470), (1820, 470, 1980, 470), (1980, 470, 2100, 505)]
    for x0, y0, x1, y1 in segs:
        if x0 <= wx <= x1:
            return y0 + (y1 - y0) * (wx - x0) / (x1 - x0)
    return GY

# 地面带（按地形高度填）
pts = [(0, H)]
for sx in range(0, W + 8, 8):
    wx = cam + sx
    pts.append((sx, ground_y(wx)))
pts += [(W, H)]
dr.polygon(pts, fill=(110, 82, 48, 255))
for sx in range(0, W, 4):
    wx = cam + sx
    gy = ground_y(wx)
    dr.line([(sx, gy), (sx + 4, gy)], fill=(214, 176, 112, 255), width=3)

def put(rel, wx, by, h, par=1.0):
    sx = wx - cam * par
    if sx < -120 or sx > W + 120:
        return
    im = load(rel)
    w = max(1, int(h * im.width / im.height))
    im = im.resize((w, h), Image.NEAREST)
    canvas.alpha_composite(im, (int(sx - w / 2), int(by - h)))

# 中景（par 0.5，底边 GY+4；坡段不放）
mid = [
    ("sprites/story/bg_fence_a.png", 180, 34), ("sprites/story/bg_cactus_a.png", 520, 40),
    ("sprites/story/bg_tree_a.png", 760, 46), ("sprites/story/bg_fence_b.png", 980, 32),
    ("sprites/story/bg_cactus_b.png", 1150, 38),
    ("sprites/story/bg_tree_b.png", 2150, 44), ("sprites/story/bg_cactus_a.png", 2290, 36),
    ("sprites/story/bg_fence_a.png", 2520, 32),
]
for rel, x, s in mid:
    if 1500 <= x <= 2120:
        continue
    put(rel, x, GY + 4, s, 0.5)

# NPC（par 1.0，74 高，贴各自地面）
npcs = [
    ("npc_w1_1_liuqing.png", 250), ("npc_w1_2_apo.png", 690), ("npc_w1_3_ahai.png", 1120),
    ("npc_w1_4_shentang.png", 1245), ("npc_w1_5_moqing.png", 1900), ("npc_w1_6_hejiu.png", 2480),
]
for fn, x in npcs:
    gy = ground_y(x)
    # 暖光圈
    sx = x - cam
    if -60 < sx < W + 60:
        dr.ellipse([sx - 26, gy - 4, sx + 26, gy + 8], fill=(255, 214, 160, 40))
    put("sprites/story/" + fn, x, gy, 74, 1.0)

out = os.path.join(OUTD, "preview_w1_%d.png" % cam)
canvas.convert("RGB").save(out)
print(out)
