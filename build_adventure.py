# -*- coding: utf-8 -*-
"""把 adventure.html + src/adventure.js + src/style.css + assets 打包成单文件 HTML：海岸疾跑冒险版.html
 - 素材(sprites / fx / maps) 全部内联成 data URI，双击即可离线游玩
 - 只内联 collectKeys() 真正用到的素材（用 node 在沙箱里跑一遍 src/adventure.js 取 window.__adv.assetKeys()），
   没用到的 150 个素材不再塞进单文件；node 不可用时自动回退为内联全部
 - 输出拆成两个 <script>：① window.__ASSET_DATA__ ② 游戏代码（方便单独维护）
 - 跑酷版仍用 build.py 打 海岸疾跑2D.html，两者互不影响
用法: python build_adventure.py
"""
import base64
import json
import os
import subprocess

ROOT = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(ROOT, "assets")
JS = os.path.join(ROOT, "src", "adventure.js")
OUT = os.path.join(ROOT, "海岸疾跑冒险版.html")
MIME = {".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg"}

# 在 node 的 vm 沙箱里加载游戏脚本（不启动 boot），拿到 collectKeys() 的素材白名单
NODE_SNIPPET = r"""
const fs = require('fs'), vm = require('vm');
const js = fs.readFileSync(process.argv[1], 'utf8');
const sandbox = { window: {}, document: { readyState: 'loading', addEventListener() {} }, navigator: {}, console };
sandbox.window.window = sandbox.window;
vm.createContext(sandbox);
try {
  vm.runInContext(js, sandbox, { timeout: 8000 });
  const keys = sandbox.window.__adv.assetKeys();
  process.stdout.write(JSON.stringify(keys));
} catch (e) { process.stderr.write(String((e && e.stack) || e)); process.exit(1); }
"""


def collect_assets():
    data = {}
    for sd in ["sprites", "fx", "maps"]:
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


def used_keys():
    """返回 collectKeys() 的结果集合；失败返回 None（调用方回退为全部内联）"""
    try:
        p = subprocess.run(["node", "-e", NODE_SNIPPET, JS], capture_output=True, text=True, timeout=20)
    except Exception as e:  # node 不存在 / 超时
        print("[warn] node 运行失败，回退为内联全部素材:", e)
        return None
    if p.returncode != 0 or not p.stdout.strip():
        print("[warn] 提取 collectKeys 失败，回退为内联全部素材:", (p.stderr or "").strip()[:300])
        return None
    try:
        return set(json.loads(p.stdout))
    except Exception as e:
        print("[warn] collectKeys 输出解析失败，回退为内联全部素材:", e)
        return None


def main():
    with open(os.path.join(ROOT, "adventure.html"), "r", encoding="utf-8") as f:
        html = f.read()
    with open(os.path.join(ROOT, "src", "style.css"), "r", encoding="utf-8") as f:
        css = f.read()
    with open(JS, "r", encoding="utf-8") as f:
        js = f.read()

    all_assets = collect_assets()
    raw_size = sum(len(v) for v in all_assets.values())
    used = used_keys()
    if used is not None:
        missing = sorted(k for k in used if k not in all_assets)
        if missing:
            print("[warn] collectKeys 里有 %d 个 key 在 assets/ 找不到: %s" % (len(missing), ", ".join(missing[:6])))
        assets = {k: v for k, v in all_assets.items() if k in used}
        dropped = len(all_assets) - len(assets)
        new_size = sum(len(v) for v in assets.values())
        print("inline assets: %d -> %d (dropped %d unused, base64 %.0f KB -> %.0f KB)" % (
            len(all_assets), len(assets), dropped, raw_size / 1024.0, new_size / 1024.0))
    else:
        assets = all_assets
        print("inline assets (all, fallback):", len(assets))

    html = html.replace('<link rel="stylesheet" href="src/style.css">', "<style>\n" + css + "\n</style>")
    # 两个独立 <script>：① 素材映射（纯数据，单独换素材不用动游戏代码）② 游戏代码
    inject = ("<script id=\"asset-data\">window.__ASSET_DATA__=" +
              json.dumps(assets, ensure_ascii=False, separators=(",", ":")) + ";</script>\n"
              "<script id=\"game-code\">\n" + js + "\n</script>")
    html = html.replace('<script src="src/adventure.js"></script>', inject)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(html)
    print("built:", OUT, "%.2f MB" % (os.path.getsize(OUT) / 1048576.0))


if __name__ == "__main__":
    main()