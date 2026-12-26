# 官方 57 项冒烟 · 预修基线（Pre-fix Baseline）

- 任务：T-6（用户已批准安装 `playwright-core` 跑官方验收脚本）
- 负责人：quality-lead（严守真）｜ 日期：2026-12-25
- 被测对象：`coastline-runner-2d` @ **`858e529`**（修复前 HEAD，与 T-1 报告同一版本，未被 engineering-lead 的 B1–B5 改动污染）
- 脚本：`tools/adv_smoke_test.js` —— **未修改**（本次在快照目录里原样运行）

---

## 0. 一句话结论

**官方验收套件 57/57 全绿（0 失败、0 报错运行 3/6 次），但三个真实缺陷依然在**（BUG-01 丢金币、BUG-02 skip+autoplay 卡死、BUG-03 Boss 出场大字死代码）——**这是"假绿"的实测确认，不是推测**。
另附带发现一条**环境侧 flaky**（Python 静态服务的 listen backlog 被 150 张并发图打满 → 偶发 `ERR_CONNECTION_REFUSED` console error → 脚本 exit 1，但断言一条都没挂），已定位并给出 A/B 对照与运行规范。

---

## 1. 环境

| 项 | 值 |
|---|---|
| OS / Shell | Windows · Git Bash（tools 走 `/tmp` 映射到 `C:/Users/22792/AppData/Local/Temp`） |
| Node / npm | `v22.22.2` / `10.9.7` |
| Python（本地静态服务） | `3.13.14`（`python -m http.server`，默认 `request_queue_size = 5`） |
| 浏览器 | 本机 `C:\Program Files\Google\Chrome\Application\chrome.exe` → **Chrome/159.0.8154.113**（脚本默认 `CHROME_PATH`，无需覆盖） |
| 依赖安装位置 | **仓库外**：`C:/Users/22792/AppData/Local/Temp/wb-coastline-qa/`（仓库内 `node_modules` 始终不存在） |
| 依赖内容 | `playwright-core@1.49.1`，**8.4 MB**，`PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1` → **未下载任何浏览器** |
| 兼容垫片 | 脚本写死 `require('playwright')`，我未改脚本，而是在临时目录造了一个 1 行垫片：`node_modules/playwright/index.js` → `module.exports = require('playwright-core')`（`package.json` 同名） |
| 运行方式 | `NODE_PATH=<临时目录>/node_modules node tools/adv_smoke_test.js`（脚本头部注释指定的做法） |

> 说明：`playwright-core@1.49.1` 与本机 Chrome 159 存在版本差，实测全部 API（`chromium.launch({executablePath})` / `context({hasTouch,isMobile})` / `page.route` / `screenshot`）**工作正常**，无兼容告警。

---

## 2. 快照（避免污染工作区）

```bash
# 仓库内只读操作；不写 .git（不用 worktree，避免残留 worktrees 元数据）
git archive 858e529 | tar -x -C /tmp/wb-coastline-qa/snapshot-858e529
```
- 快照内容：**376 个文件**（含 `src/`、`assets/`、`docs/preview/` 33 张、`tools/`、两个单文件 HTML）
- 仓库侧 `git status --porcelain` 全程只有 `?? production/`（我的 QA 产出）→ **仓库 docs/preview 未被官方脚本重写**
- 官方脚本会把截图写回 `<脚本所在目录>/../docs/preview`，所以"在快照里跑"这一步是必须的：本次它重写了快照内 **20 个** `12_adv_* ~ 30_adv_*`（含 `14b`），仓库里的 `docs/preview` 保持干净。

---

## 3. 命令（可复跑）

```bash
TD=/tmp/wb-coastline-qa ; SNAP=$TD/snapshot-858e529 ; QADIR=<repo>/production/polish/qa

# ① 依赖（一次性，仓库外）
mkdir -p $TD && cd $TD && npm init -y && PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm i playwright-core@1.49.1
mkdir -p $TD/node_modules/playwright \
  && printf '{"name":"playwright","version":"0.0.0-shim","main":"index.js"}' > $TD/node_modules/playwright/package.json \
  && printf "module.exports = require('playwright-core');\n" > $TD/node_modules/playwright/index.js

# ② 快照
cd <repo> && git archive 858e529 | tar -x -C $SNAP

# ③ 起服务（⚠ 必须与 ④ 在同一个 shell 会话，会话结束服务即退）
cd $SNAP && python -m http.server 8765 --bind 127.0.0.1 &

# ④ 开发页 57 项
export NODE_PATH=$TD/node_modules
cd $SNAP && node tools/adv_smoke_test.js

# ⑤ 单文件版 56 项
export ADV_URL='http://127.0.0.1:8765/%E6%B5%B7%E5%B2%B8%E7%96%BE%E8%B7%91%E5%86%92%E9%99%A9%E7%89%88.html'
cd $SNAP && node tools/adv_smoke_test.js
```

**更稳的服务启动方式（推荐，见 §5 的 flaky 归因）**：用 `$TD/serve_tuned.py`（ThreadingTCPServer + `request_queue_size = 512`）替代 `python -m http.server`。

---

## 4. 结果摘要（11 次运行，原始日志全部留档）

| # | 目标 | 服务 | 断言 | console/page errors | 退出码 | 耗时 | 日志 |
|---|---|---|---|---|---|---|---|
| 1 | 开发页 | 默认 | **57/57 pass, 0 fail** | 0 | **0** | 19s（含冷启） | `log_official_smoke_pre.txt` |
| 2 | 开发页 | 默认 | **57/57** | 0 | **0** | 11s | `log_official_smoke_pre_run2.txt` |
| 3 | 开发页 | 默认 | **57/57** | 2 | **1** | 12s | `log_official_smoke_pre_run3.txt` |
| 4 | 开发页 | 默认 | **57/57** | 0 | **0** | 13s | `log_official_smoke_pre_run4.txt` |
| 5 | 开发页 | 默认 | **57/57** | 1 | **1** | 12s | `log_official_smoke_pre_run5.txt` |
| 6 | 开发页 | 默认 | **57/57** | 3 | **1** | 13s | `log_official_smoke_pre_run6.txt` |
| 7 | 开发页 | **tuned** | **57/57** | 0 | **0** | 12s | `log_official_smoke_tuned_run7.txt` |
| 8 | 开发页 | **tuned** | **57/57** | 0 | **0** | 11s | `log_official_smoke_tuned_run8.txt` |
| 9 | 开发页 | **tuned** | **57/57** | 0 | **0** | 15s | `log_official_smoke_tuned_run9.txt` |
| 10 | 单文件版 | tuned | **56/56** | 0 | **0** | 13s | `log_official_smoke_single_run1.txt` |
| 11 | 单文件版 | tuned | **56/56** | 0 | **0** | 11s | `log_official_smoke_single_run2.txt` |

机器可读汇总：`official_smoke_summary.json`

**断言层面：0 个失败，11/11 次运行全部 57/57（或 56/56）。**
**失败项：无。**（退出码非 0 的 3 次，全部是 console error 导致，断言一条没挂，见 §5）
**耗时：冷启 19s；热跑 11~15s。**

> 另有一次**早期失败未计入上表**（保留在过程记录里）：`run2/run3` 初次编排时因为我没在同一条命令里起服务 + 一次 `browserType.launch` 180s 超时，出现 `ERR_CONNECTION_REFUSED` / `Timeout` 两次 crash —— 属我的编排问题，不是产品/脚本问题；修正编排后 11 次运行零 crash。

---

## 5. Flaky 归因：**环境侧，不是游戏缺陷**（已定位 + A/B 对照）

**现象**：默认 `python -m http.server` 下 6 次运行有 3 次退出码 1，报错形如
```
ERR: console.error: Failed to load resource: net::ERR_CONNECTION_REFUSED   （1~3 条）
total=57 pass=57 fail=0
```
**关键事实**：这 3 次里 **57 条断言全部通过**；`imgs:150`、`fails:0`（三次日志的 `imgs/fails` 实测均为 `150/0`）→ 游戏侧素材加载并未失败，报错来自浏览器网络层。

**机制**：`python -m http.server` 的 `socketserver.TCPServer.request_queue_size` 默认只有 **5**；页面一次并发拉 **150 张**图，Chrome 的并发连接会把 listen backlog 打满，个别连接被内核拒掉 → Chrome 以 `console.error` 级别打 `Failed to load resource` → 脚本的 `page.on('console')` 收进 `errs` → **退出码 1**（脚本收尾是 `process.exit(fails.length || errs.length ? 1 : 0)`，把"网络噪声"和"断言失败"混成了一根信号线）。

**A/B 对照（唯一变量 = 服务端 backlog）**

| 服务端 | 运行次数 | exit 0 | exit 1（仅 console error） | 断言失败 |
|---|---|---|---|---|
| `python -m http.server`（backlog 5） | 6 | 3 | **3** | 0 |
| `serve_tuned.py`（ThreadingTCPServer, backup **512**） | 3 | **3** | 0 | 0 |

**结论与建议**
1. 这**不是**产品缺陷、**不是**脚本断言问题 —— 是本地静态服务的连接排队能力问题。
2. CI / 评审复跑**务必**用 threaded + 大 backlog 的服务（或换 `http-server`/`nginx`）。命令：
   `python <tmp>/serve_tuned.py <snapshot-root>`（脚本内容见 §7 附录）。
3. 建议脚本侧（属 engineering-lead，非我修改）：把 `errs` 的判据收窄——忽略 `net::ERR_CONNECTION_REFUSED` 这类**网络层**噪声，或改为「只有 `pageerror` 与白名单外的 `console.error` 才影响退出码」，并把 `errs` 拆成 `netErrs / appErrs` 两类打印。否则每次跑 CI 都有 ~50% 概率假红。

---

## 6. 基线对照：**57/57 全绿 ⇕ 三个真缺陷仍在**

这是本次预修基线最重要的产出：把 T-1 的"证据评审 = INCOMPLETE"从推断变成实测对照。

| T-1 登记的缺陷 | 官方 57 项是否有断言覆盖 | 本次实测 |
|---|---|---|
| **BUG-01** 中途退出丢金币 | **无**。全脚本只有 3 处读 `G.meta.coins`（`:620-622`，全在 `buyMeta` 之后），没有任何"局中退出后金币是否入账"的断言 | 57/57 绿，缺陷仍在（`cdp_baseline_probe.mjs` B11 实测丢 18 枚） |
| **BUG-02** `skip()+autoplay` 卡死三选一 | **无**。脚本 `grep "skip(\|autoplay"` 只命中 1 处 —— `chromium.launch` 的 `--autoplay-policy` 参数，**从未调用 `skip(...,{autoplay:true})`**；所有用例都手动 `step()` | 57/57 绿，缺陷仍在（`cdp_claim_probe.mjs` 6/6 卡死） |
| **BUG-03** Boss 出场大字死代码 | **有断言，但只查数据不查绘制**。日志第 30 行实测：`PASS A5 Boss 出场演出：G.cine 携带区域名 + BOSS 大字，期间 Boss 不出招 {"c":{"zoneName":"熔炉深处","sub":"BOSS · 熔岩巨灵  地底熔岩的暴君","dur":1.2,"to":1100},...}` —— 断言名里写着"大字"，判据只有 `G.cine` 四个字段 | 57/57 绿，但**官方脚本自己重拍的 `14b_adv_boss_banner.png` 里依然没有 BOSS 名**（我逐张目视确认：只有「熔炉深处 / BOSS 房」+ 暗红 `BOSS 出现！熔岩巨灵`） |

**额外收获（在官方自己的产物里二次取证）**：快照里被官方脚本重写的那张 `14b_adv_boss_banner.png`，HUD 上同时带着「**最高 17,777**」和「**音效:关**」—— 正是 BUG-11（脚本不清 `localStorage`，用例间互相污染）的现场证据；它在**本次全新快照**里原样复现，说明这不是历史遗留，而是脚本每次都会这么干。

**→ 门控含义**：绝不能把"官方 57/57"当作放行依据。修完 B1–B5 后必须同时满足：
1. 官方 57 项仍全绿（无回归）；
2. `cdp_baseline_probe.mjs` **15/15**（BUG-01/03/04 转绿）；
3. `cdp_claim_probe.mjs` 不再卡死（BUG-02 转绿）；
4. 新增覆盖上述 3 点的断言（补在官方脚本里，见 T-1 `bug_triage.md` BUG-10 的清单）。

---

## 7. 附录

### 7.1 `serve_tuned.py`（放在仓库外临时目录，不进仓库）

```python
import functools, http.server, socketserver, sys

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True
    request_queue_size = 512   # 默认 5 → Chrome 并发拉 150 图会打满

if __name__ == '__main__':
    h = functools.partial(Quiet, directory=sys.argv[1])
    with Server(('127.0.0.1', 8765), h) as s:
        s.serve_forever()
```

### 7.2 本次交付的文件（均在 `production/polish/qa/`）

| 文件 | 内容 |
|---|---|
| `official_smoke_baseline_pre.md` | 本报告 |
| `official_smoke_summary.json` | 11 次运行的机器可读汇总（total/pass/fail/errs/crash） |
| `log_official_smoke_pre.txt` `…_run2~run6.txt` | 开发页 6 次运行完整 stdout |
| `log_official_smoke_tuned_run7~9.txt` | 调大 backlog 的 3 次对照 |
| `log_official_smoke_single_run1~2.txt` | 单文件版 2 次（56 项） |

### 7.3 清理

- 临时目录 `C:/Users/22792/AppData/Local/Temp/wb-coastline-qa/`（含 8.4MB `node_modules`、快照约 60MB）**保留**，便于后续 T-6 复验直接复用 playwright-core；如需清理由主理人一句话即可。
- 仓库内**无任何新增临时文件**（`git status` 只有 `?? production/`）。

### 7.4 局限

- 单文件版少 1 项（56 vs 57）：缺的是「素材加载失败 → 重试/继续」页，因为单文件版把素材内联成 data URI，`page.route` 拦不到（脚本注释里已写明，本次实测一致）。
- 未测「官方脚本在**修复后**工作区运行」—— 那是 T-6 的后半段（等 engineering-lead 交付 B1–B5 后，我在**工作区**复跑官方冒烟 + 三条 CDP 探针并签收）。
- 未验证脚本在 `--headed` / 真实 GPU 下的表现（全程 headless）。

### 7.5 快照时点说明（重要）

本次基线取自 `git archive 858e529`（**修复前**）。快照生成时仓库工作区是干净的；到我写完本报告时，`git status` 显示 engineering-lead 已开始改 `src/adventure.js` / `adventure.html`（`BUG-01/03/04/12` + B5 可访问性等），**均发生在我取完快照之后**，故本报告数据不受影响。

### 7.6 ⚠ 一个正在成形的回归（写报告时观察到，请转 engineering-lead）

截至本报告写完，工作区里 BUG-03 只改了**一半**：

```js
// bossWake() 里已加（正确方向）：
G.banner = null;   // 压掉跨区横幅，避免两条横幅抢同一位置
// 但 drawBanner() 的入口条件还是原样（未改）：
if (G.state === 'cine' && G.cine) { … big = true … } else if (G.banner) { … } else return;
```
`G.state` 仍然永远不会等于 `'cine'` → 现在 `G.banner` 又被压成 `null`，于是 **Boss 出场那 1.2s 里一条横幅都不会画**（改动前至少还会画那条"熔炉深处 / BOSS 房"的普通横幅）。
→ 需把 `drawBanner` 的判据一并改成 `if (G.cine)`（T-1 `bug_triage.md` BUG-03 的建议修法），否则这个"半修"比原来更差。我在 T-6 复验时会用探针 B4 的色带像素断言（期望 `bandTopY=148 / bandH=178`）直接卡这一条。
