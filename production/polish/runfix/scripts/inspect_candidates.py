# -*- coding: utf-8 -*-
"""盘点：把每个英雄的候选帧（cut 原图）等高拼成对比条，便于目检跑姿舞相与朝向。
只读 D:/战斗/assets/_work/cut 与 D:/running 概念图；输出到 production/polish/runfix/raw/_inspect/。
"""
import os
from PIL import Image, ImageDraw

CUT = r"D:/战斗/assets/_work/cut"
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "raw", "_inspect")
os.makedirs(OUT, exist_ok=True)

HEROES = {
    "hero1_chixiao": {
        "idle": ["base__base__c0"],
        "cand": ["base__base__c1", "base__base__c2", "actions__actions__c0", "actions__actions__c1",
                 "moves__moves__c0", "moves__moves__c1", "moves__moves__c2"],
    },
    "hero2_linjing": {
        "idle": ["base__base__c0"],
        "cand": ["base__base__c1", "base__base__c2", "base__base__c4", "actions__actions__c0",
                 "actions__actions__c1", "moves__moves__c0", "moves__moves__c1"],
    },
    "hero3_yezhi": {
        "idle": ["base__base__c0"],
        "cand": ["base__base__c1", "base__base__c2", "actions__actions__c0", "actions__actions__c1",
                 "moves__moves__c0", "moves__moves__c1", "moves__moves__c2"],
    },
    "hero4_liangzi": {
        "idle": ["base__base__c0"],
        "cand": ["base__base__c1", "base__base__c2", "actions__actions__c0", "actions__actions__c1",
                 "moves__moves__c0", "moves__moves__c1", "moves__moves__c2"],
    },
}

H = 360
BG = (46, 50, 60, 255)


def load(hero, tag):
    p = os.path.join(CUT, "%s_%s.png" % (hero, tag))
    im = Image.open(p).convert("RGBA")
    z = H / im.size[1]
    return im.resize((max(1, int(im.size[0] * z)), H), Image.LANCZOS)


for hero, cfg in HEROES.items():
    tags = [("idle:" + cfg["idle"][0], cfg["idle"][0])] + [(t.split("__")[0] + ":" + t.split("__")[-1], t) for t in cfg["cand"]]
    tiles = [(lab, load(hero, t)) for lab, t in tags]
    W = sum(t.size[0] + 12 for _, t in tiles) + 12
    c = Image.new("RGBA", (W, H + 46), BG)
    d = ImageDraw.Draw(c)
    x = 10
    for lab, t in tiles:
        c.alpha_composite(t, (x, 30))
        d.text((x, 8), lab, fill=(235, 235, 240, 255))
        x += t.size[0] + 12
    # 基线（脚底）
    d.line([(0, 30 + H), (W, 30 + H)], fill=(255, 120, 120, 255))
    c.convert("RGB").save(os.path.join(OUT, hero + "_candidates.png"))
    print("saved", hero, c.size)
