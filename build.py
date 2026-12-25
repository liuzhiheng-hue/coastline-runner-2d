# -*- coding: utf-8 -*-
"""把 index.html + src/game.js + src/style.css + assets 打包成单文件 HTML：海岸疾跑2D.html
 - 素材(sprites / fx / maps) 全部内联成 data URI，双击即可离线游玩
用法: python build.py
"""
import base64
import json
import mimetypes
import os

ROOT = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(ROOT, "assets")
OUT = os.path.join(ROOT, "海岸疾跑2D.html")

MIME = {".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg"}


def collect_assets():
    data = {}
    subdirs = ["sprites", "fx", "maps"]
    for sd in subdirs:
        base = os.path.join(ASSETS, sd)
        for dp, _, files in os.walk(base):
            for fn in sorted(files):
                ext = os.path.splitext(fn)[1].lower()
                if ext not in MIME:
                    continue
                full = os.path.join(dp, fn)
                rel = os.path.relpath(full, ASSETS).replace("\\", "/")
                with open(full, "rb") as f:
                    b64 = base64.b64encode(f.read()).decode("ascii")
                data[rel] = "data:%s;base64,%s" % (MIME[ext], b64)
    return data


def main():
    with open(os.path.join(ROOT, "index.html"), "r", encoding="utf-8") as f:
        html = f.read()
    with open(os.path.join(ROOT, "src", "style.css"), "r", encoding="utf-8") as f:
        css = f.read()
    with open(os.path.join(ROOT, "src", "game.js"), "r", encoding="utf-8") as f:
        js = f.read()

    assets = collect_assets()
    print("inline assets:", len(assets))

    html = html.replace('<link rel="stylesheet" href="src/style.css">', "<style>\n" + css + "\n</style>")
    inject = "<script>window.__ASSET_DATA__=" + json.dumps(assets, ensure_ascii=False, separators=(",", ":")) + ";</script>\n<script>\n" + js + "\n</script>"
    html = html.replace('<script src="src/game.js"></script>', inject)

    with open(OUT, "w", encoding="utf-8") as f:
        f.write(html)
    print("built:", OUT, "%.2f MB" % (os.path.getsize(OUT) / 1048576.0))


if __name__ == "__main__":
    main()