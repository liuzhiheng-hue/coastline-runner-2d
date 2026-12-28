# -*- coding: utf-8 -*-
"""按 6 位 w1 NPC 分组生成带文件名标签的选角图（8 倍最近邻）。"""
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "assets", "_work", "pixel_pick", "raw")
OUT = os.path.join(ROOT, "assets", "_work", "pixel_pick")

GROUPS = {
    "pick_1_liuqing": ["woman_18", "woman_22", "woman_01", "woman_08",
                       "woman_21", "woman_10", "scout_00", "scout_10"],
    "pick_2_apo": ["woman_26", "woman_20", "woman_04", "woman_06",
                   "woman_24", "woman_25", "woman_27", "woman_07"],
    "pick_3_ahai": ["worker_16", "worker_06", "worker_12", "worker_10",
                    "worker_18", "worker_00", "mechanic_01", "mechanic_07"],
    "pick_4_shentang": ["woman_01", "woman_08", "woman_21", "woman_29",
                        "scout_23", "scout_02", "scout_05", "scout_10"],
    "pick_5_moqing": ["girl_25", "girl_08", "girl_22", "girl_28",
                      "girl_13", "girl_03", "girl_09", "scout_00"],
    "pick_6_hejiu": ["soldier_00", "soldier_01", "soldier_02", "soldier_03",
                     "soldier_04", "guard_21", "guard_18", "guard_27"],
}

SCALE, CELL, LABEL, COLS = 8, 16 * 8, 22, 4
for name, files in GROUPS.items():
    rows = (len(files) + COLS - 1) // COLS
    sheet = Image.new("RGBA", (COLS * CELL, rows * (CELL + LABEL)), (20, 20, 24, 255))
    dr = ImageDraw.Draw(sheet)
    for j, fn in enumerate(files):
        fp = os.path.join(RAW, fn + ".png")
        cx = (j % COLS) * CELL
        cy = (j // COLS) * (CELL + LABEL)
        if os.path.exists(fp):
            im = Image.open(fp).convert("RGBA").resize((CELL, CELL), Image.NEAREST)
            sheet.alpha_composite(im, (cx, cy))
        else:
            dr.rectangle([cx, cy, cx + CELL, cy + CELL], outline=(255, 80, 80, 255), width=3)
        dr.rectangle([cx, cy + CELL, cx + CELL, cy + CELL + LABEL], fill=(0, 0, 0, 210))
        dr.text((cx + 6, cy + CELL + 5), fn, fill=(255, 226, 150, 255))
    out = os.path.join(OUT, name + ".png")
    sheet.convert("RGB").save(out)
    print(out)
