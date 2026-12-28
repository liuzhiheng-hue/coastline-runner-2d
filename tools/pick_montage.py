# -*- coding: utf-8 -*-
"""把指定原图最近邻放大拼成决选图：python tools/pick_montage.py out.png a.png b.png ..."""
import sys, os
from PIL import Image, ImageDraw

OUT = sys.argv[1]
FILES = sys.argv[2:]
SCALE = 8
CELL = 16 * SCALE
LABEL = 18
COLS = min(6, max(1, len(FILES)))
rows = (len(FILES) + COLS - 1) // COLS
sheet = Image.new("RGBA", (COLS * CELL, rows * (CELL + LABEL)), (20, 20, 24, 255))
dr = ImageDraw.Draw(sheet)
for i, fp in enumerate(FILES):
    im = Image.open(fp).convert("RGBA").resize((CELL, CELL), Image.NEAREST)
    cx = (i % COLS) * CELL
    cy = (i // COLS) * (CELL + LABEL)
    sheet.alpha_composite(im, (cx, cy))
    name = os.path.splitext(os.path.basename(fp))[0]
    dr.rectangle([cx, cy + CELL, cx + CELL, cy + CELL + LABEL], fill=(0, 0, 0, 210))
    dr.text((cx + 3, cy + CELL + 3), name, fill=(255, 230, 160, 255))
sheet.convert("RGB").save(OUT)
print(OUT)
