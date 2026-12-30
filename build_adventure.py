# -*- coding: utf-8 -*-
"""把页面 + src/*.js + src/style.css + assets 打包成离线单文件 HTML。

两份产物：
  1) adventure.html        -> 海岸疾跑冒险版.html      旧横版动作版（保持不变）
  2) story.html            -> 归潮海岸余烬.html         剧情冒险《归潮：海岸余烬》M1（新入口）

 - 素材(sprites / fx / maps) 全部内联成 data URI，双击即可离线游玩
 - 只内联 collectKeys() 真正用到的素材（用 node 在沙箱里跑一遍脚本取 window.__adv.assetKeys()），
   没用到的素材不再塞进单文件；node 不可用时自动回退为内联全部
 - 输出拆成两个 <script>：① window.__ASSET_DATA__ ② 游戏代码（方便单独维护）
 - 跑酷版仍用 build.py 打 海岸疾跑2D.html，互不影响

用法: python build_adventure.py            # 两份都打
      python build_adventure.py story      # 只打《归潮：海岸余烬》
      python build_adventure.py adv        # 只打旧冒险版
"""
import base64
import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(ROOT, "assets")
SRC = os.path.join(ROOT, "src")
MIME = {".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".wav": "audio/wav"}

# 在 node 的 vm 沙箱里依次加载脚本（不启动 boot），拿到 collectKeys() 的素材白名单
NODE_SNIPPET = r"""
const fs = require('fs'), vm = require('vm');
const files = process.argv.slice(1);
const storyMode = process.env.STORY_MODE === '1';
const sandbox = { window: {}, document: { readyState: 'loading', addEventListener() {} }, navigator: {}, console };
if (storyMode) sandbox.window.__STORY_MODE__ = true;
sandbox.window.window = sandbox.window;
vm.createContext(sandbox);
try {
  for (const f of files) vm.runInContext(fs.readFileSync(f, 'utf8'), sandbox, { timeout: 8000 });
  const keys = sandbox.window.__adv.assetKeys();
  process.stdout.write(JSON.stringify(keys));
} catch (e) { process.stderr.write(String((e && e.stack) || e)); process.exit(1); }
"""


def collect_assets():
    data = {}
    for sd in ["sprites", "fx", "maps", "sfx"]:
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


def used_keys(js_files, story_mode):
    """返回 collectKeys() 的结果集合；失败返回 None（调用方回退为全部内联）"""
    env = dict(os.environ)
    if story_mode:
        env["STORY_MODE"] = "1"
    try:
        p = subprocess.run(["node", "-e", NODE_SNIPPET] + js_files, capture_output=True,
                           text=True, timeout=30, env=env)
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


def build(page, out_name, js_files, story_mode=False, all_assets=None):
    with open(os.path.join(ROOT, page), "r", encoding="utf-8") as f:
        html = f.read()
    with open(os.path.join(SRC, "style.css"), "r", encoding="utf-8") as f:
        css = f.read()
    sources = []
    for fn in js_files:
        with open(os.path.join(SRC, fn), "r", encoding="utf-8") as f:
            sources.append(f.read())

    if all_assets is None:
        all_assets = collect_assets()
    used = used_keys([os.path.join(SRC, fn) for fn in js_files], story_mode)
    if used is not None:
        missing = sorted(k for k in used if k not in all_assets)
        if missing:
            print("[warn] collectKeys 里有 %d 个 key 在 assets/ 找不到: %s" % (len(missing), ", ".join(missing[:6])))
        assets = {k: v for k, v in all_assets.items() if k in used}
        print("%s inline assets: %d -> %d (dropped %d unused, base64 %.0f KB)" % (
            page, len(all_assets), len(assets), len(all_assets) - len(assets),
            sum(len(v) for v in assets.values()) / 1024.0))
    else:
        assets = all_assets
        print("%s inline assets (all, fallback): %d" % (page, len(assets)))

    html = html.replace('<link rel="stylesheet" href="src/style.css">', "<style>\n" + css + "\n</style>")
    parts = ['<script id="asset-data">window.__ASSET_DATA__=' +
             json.dumps(assets, ensure_ascii=False, separators=(",", ":")) + ';</script>']
    for i, code in enumerate(sources):
        parts.append('<script id="game-code-%d">\n%s\n</script>' % (i, code))
    if story_mode:
        # story.html 里的 src 引用全部换成内联数据层 + 引擎
        html = html.replace('<script src="src/story-data.js"></script>\n', "")
        html = html.replace('<script src="src/adventure.js"></script>', "\n".join(parts))
    else:
        html = html.replace('<script src="src/adventure.js"></script>', "\n".join(parts))

    out = os.path.join(ROOT, out_name)
    with open(out, "w", encoding="utf-8") as f:
        f.write(html)
    print("built:", out_name, "%.2f MB" % (os.path.getsize(out) / 1048576.0))


def main():
    which = (sys.argv[1] if len(sys.argv) > 1 else "both").lower()
    cache = collect_assets()
    if which in ("both", "story"):
        build("story.html", "归潮海岸余烬.html", ["story-data.js", "adventure.js"], story_mode=True, all_assets=cache)
    if which in ("both", "adv"):
        build("adventure.html", "海岸疾跑冒险版.html", ["adventure.js"], story_mode=False, all_assets=cache)


if __name__ == "__main__":
    main()
