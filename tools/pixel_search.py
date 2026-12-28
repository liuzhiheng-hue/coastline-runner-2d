# -*- coding: utf-8 -*-
"""
pixel-search 候选素材检索（HuggingFace Angais/pixel-art-atlas-1.4m）。

用法：
  python tools/pixel_search.py woman soldier desert rock
  python tools/pixel_search.py --group npc      # 跑内置 NPC 词组
  python tools/pixel_search.py --group bg       # 跑内置背景词组

每个 query：
  1) 调 datasets-server /search 取最多 N 条 16x16 结果；
  2) 原图存到 assets/_work/pixel_pick/raw/<q>_<i>.png；
  3) 拼一张最近邻放大的总览 assets/_work/pixel_pick/<q>.png（格内编号 = i）；
  4) 写 <q>.json（caption / row_id / url）。
挑中后直接把 raw 里对应文件复制成正式素材名即可。
"""
import os, sys, json, time, urllib.request, urllib.parse

# 本机 Clash 类代理（系统代理）；可用环境变量 PIXEL_PROXY 覆盖，设为 none 关闭
_PROXY = os.environ.get("PIXEL_PROXY", "http://127.0.0.1:7897")
if _PROXY and _PROXY.lower() != "none":
    _opener = urllib.request.build_opener(urllib.request.ProxyHandler({"http": _PROXY, "https": _PROXY}))
    urllib.request.install_opener(_opener)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "_work", "pixel_pick")
RAW = os.path.join(OUT, "raw")
os.makedirs(RAW, exist_ok=True)

API = "https://datasets-server.huggingface.co/search"
DS = "Angais/pixel-art-atlas-1.4m"

GROUPS = {
    "npc": [
        "woman", "girl", "grandma", "old man", "man", "worker",
        "soldier", "mechanic", "scientist", "guard", "merchant", "farmer",
    ],
    "bg": [
        "desert", "dune", "sand", "rock", "mountain", "mesa", "cactus",
        "dead tree", "tree", "ruin", "building", "factory", "chimney",
        "car", "bus", "billboard", "fence", "pole", "cloud", "canyon",
    ],
}

try:
    from PIL import Image, ImageDraw
    HAVE_PIL = True
except Exception:
    HAVE_PIL = False


def http_json(url, retries=3):
    last = None
    for k in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "pixel-pick/1.0"})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:  # noqa
            last = e
            time.sleep(1.5 * (k + 1))
    raise last


def fetch_img(url, path, retries=3):
    for k in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "pixel-pick/1.0"})
            with urllib.request.urlopen(req, timeout=30) as r:
                data = r.read()
            with open(path, "wb") as f:
                f.write(data)
            return True
        except Exception:
            time.sleep(1.0 * (k + 1))
    return False


def run_query(q, n=30):
    qs = urllib.parse.urlencode({
        "dataset": DS, "config": "default", "split": "train",
        "query": q, "length": n,
    })
    js = http_json(API + "?" + qs)
    rows = js.get("rows", []) or []
    meta = []
    tiles = []
    safe = q.replace(" ", "_")
    for i, item in enumerate(rows):
        row = item.get("row", {})
        im = row.get("image", {}) or {}
        url = im.get("src")
        cap = row.get("caption", "")
        rid = row.get("row_id", "")
        if not url:
            continue
        fn = "%s_%02d.png" % (safe, i)
        fp = os.path.join(RAW, fn)
        if not (os.path.exists(fp) and os.path.getsize(fp) > 0):
            if not fetch_img(url, fp):
                continue
        meta.append({"i": i, "file": "raw/" + fn, "caption": cap, "row_id": rid, "url": url})
        if HAVE_PIL:
            try:
                im0 = Image.open(fp).convert("RGBA")
                tiles.append((i, im0))
            except Exception:
                pass
    with open(os.path.join(OUT, safe + ".json"), "w", encoding="utf-8") as f:
        json.dump({"query": q, "rows": meta}, f, ensure_ascii=False, indent=1)
    if HAVE_PIL and tiles:
        scale = 5
        cell = 16 * scale
        label = 14
        cols = 6
        rows_n = (len(tiles) + cols - 1) // cols
        sheet = Image.new("RGBA", (cols * cell, rows_n * (cell + label)), (24, 24, 28, 255))
        dr = ImageDraw.Draw(sheet)
        for j, (i, im0) in enumerate(tiles):
            cx = (j % cols) * cell
            cy = (j // cols) * (cell + label)
            t = im0.resize((cell, cell), Image.NEAREST)
            sheet.alpha_composite(t, (cx, cy))
            dr.rectangle([cx, cy + cell, cx + cell, cy + cell + label], fill=(0, 0, 0, 200))
            dr.text((cx + 3, cy + cell + 2), str(i), fill=(255, 230, 160, 255))
        sheet.convert("RGB").save(os.path.join(OUT, safe + ".png"))
    print("[%s] %d tiles" % (q, len(meta)))
    return meta


def main():
    args = sys.argv[1:]
    if not args:
        print("usage: pixel_search.py [--group npc|bg] query ...")
        return
    qs = []
    for a in args:
        if a == "--group":
            continue
        if a in GROUPS and ("--group" in args):
            qs += GROUPS[a]
        else:
            qs.append(a)
    if "--group" in args:
        g = args[args.index("--group") + 1]
        qs = GROUPS.get(g, [])
    for q in qs:
        try:
            run_query(q)
        except Exception as e:  # noqa
            print("[%s] FAILED: %s" % (q, e))


if __name__ == "__main__":
    main()
