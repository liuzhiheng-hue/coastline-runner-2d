# -*- coding: utf-8 -*-
"""把切好的原特效 / 废墟地图整理成 2D 游戏用素材 (assets/fx, assets/maps)。
原特效保持未像素化 (按要求技能特效直接用原图)，只做缩尺寸 + webp 压缩；
冰系/光子系统色系用 HSV 色相旋转生成染色版本。
用法: python tools/prepare_game_assets.py
"""
import os
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CUT = os.path.join(ROOT, "assets", "_work", "cut")
FX_OUT = os.path.join(ROOT, "assets", "fx")
MAP_OUT = os.path.join(ROOT, "assets", "maps")
MAP_SRC = r"D:\running\coastline-runner\assets\concepts"

FX_SRC = {
    # 环境
    "dust": "fx_env_environment__environment__c0",
    "ring_white": "fx_env_environment__environment__c1",
    "dust_trail": "fx_env_environment__environment__c2",
    "afterimage": "fx_env_environment__environment__c3",
    # 反馈
    "hit_red": "fx_env_feedback__feedback__c0",
    "shield_blue": "fx_env_feedback__feedback__c1",
    "sparks_gold": "fx_env_feedback__feedback__c2",
    "impact_burst": "fx_env_feedback__feedback__c3",
    "coin_heap": "fx_env_feedback__feedback__c4",
    # 熔岩巨灵
    "fire_ring": "boss1_rongyan_fx__fx__c0",
    "meteor": "boss1_rongyan_fx__fx__c1",
    "lava_explosion": "boss1_rongyan_fx__fx__c2",
    "lava_crack": "boss1_rongyan_fx__fx__c3",
    # 虚空吞噬者
    "void_orb": "boss2_xukong_fx__fx__c0",
    "purple_slash": "boss2_xukong_fx__fx__c1",
    "purple_vortex": "boss2_xukong_fx__fx__c2",
    "purple_smoke": "boss2_xukong_fx__fx__c3",
}

# 染色: 输出名 <- (源名, 目标色相 0-360, 饱和倍率)
TINTS = {
    "sparks_ice": ("sparks_gold", 205, 1.0),
    "ring_ice": ("ring_white", 205, 1.2),
    "impact_ice": ("impact_burst", 205, 1.05),
    "sparks_photon": ("sparks_gold", 172, 1.0),
    "ring_photon": ("ring_white", 172, 1.2),
    "vortex_photon": ("purple_vortex", 172, 1.05),
}

MAPS = {
    "map1_ruin_city": "map1_ruin_city.png",
    "map2_ruin_overpass": "map2_ruin_overpass.png",
    "map3_ruin_village": "map3_ruin_village.png",
}


def fit(im, max_w, max_h):
    z = min(max_w / im.width, max_h / im.height, 1.0)
    if z < 1.0:
        im = im.resize((max(1, int(im.width * z)), max(1, int(im.height * z))), Image.LANCZOS)
    return im


def tint(img, target_hue, sat_mul=1.0):
    """按加权平均色相把整张图旋转到目标色相 (保留明暗与 alpha)。"""
    rgb = img.convert("RGB")
    hsv = np.asarray(rgb.convert("HSV")).astype(np.float32)
    alpha = np.asarray(img.convert("RGBA"))[:, :, 3]
    h = hsv[:, :, 0]
    s = hsv[:, :, 1] / 255.0
    v = hsv[:, :, 2] / 255.0
    w = s * v + 1e-6
    ang = h / 256.0 * 2 * np.pi
    mean_ang = np.arctan2((np.sin(ang) * w).sum(), (np.cos(ang) * w).sum())
    mean_h = (mean_ang / (2 * np.pi)) * 256.0 % 256.0
    delta = (target_hue / 360.0 * 256.0) - mean_h
    new_h = (h + delta) % 256.0
    new_s = np.clip(s * sat_mul, 0, 1) * 255.0
    out = np.stack([new_h, new_s, hsv[:, :, 2]], axis=-1).astype(np.uint8)
    res = Image.fromarray(out, "HSV").convert("RGB").convert("RGBA")
    res.putalpha(Image.fromarray(alpha, "L"))
    return res


def main():
    os.makedirs(FX_OUT, exist_ok=True)
    os.makedirs(MAP_OUT, exist_ok=True)

    loaded = {}
    for name, src in FX_SRC.items():
        p = os.path.join(CUT, src + ".png")
        im = Image.open(p).convert("RGBA")
        im = fit(im, 300, 300)
        loaded[name] = im
        im.save(os.path.join(FX_OUT, name + ".webp"), "WEBP", quality=88, method=6)

    for name, (src, hue, sm) in TINTS.items():
        im = tint(loaded[src], hue, sm)
        im.save(os.path.join(FX_OUT, name + ".webp"), "WEBP", quality=88, method=6)

    for name, fn in MAPS.items():
        im = Image.open(os.path.join(MAP_SRC, fn)).convert("RGB")
        im = im.resize((1600, 900), Image.LANCZOS)
        im.save(os.path.join(MAP_OUT, name + ".webp"), "WEBP", quality=84, method=6)

    tot = 0
    for d in (FX_OUT, MAP_OUT):
        for f in sorted(os.listdir(d)):
            sz = os.path.getsize(os.path.join(d, f)); tot += sz
            print("%-22s %6d KB" % (f, sz // 1024))
    print("total %.1f MB" % (tot / 1048576.0))


if __name__ == "__main__":
    main()