# 构建与回归自动化评估 · 海岸疾跑 冒险版

- 评审人：程基岩（engineering-lead · 技术负责人）
- 评审对象：`build_adventure.py`、`build.py`（冻结版）、`tools/adv_smoke_test.js`、`adventure.html` / `index.html`、repo 形态（git 体积、文档一致性）
- 约束：本次**未修改**任何构建脚本 / 源码 / 产物；只做了只读复算与静态评估，复算脚本落在 `production/polish/engineering/tools/`
- 结论先行：**构建脚本「能跑对」，但既不防错也不可复现；回归脚本「能跑」，但还不能直接进 CI**。两者都不需要重写，各补 4 处硬约束即可。

---

## 0. 摘要（建议立即做的 4 件事）

| # | 动作 | 位置 | 成本 |
| --- | --- | --- | --- |
| B1 | 构建失败要**大声失败**：区分「node 不存在（可回退）」与「脚本执行抛错 / 缺素材（必须 exit 1）」；回退时产物仍生成但标记 `degraded` | `build_adventure.py` 53-67 | 30 min |
| B2 | 产物自检断言：两个替换锚点各命中 1 次、`#asset-data` / `#game-code` 存在、素材数 > 0、JS 中不含 `</script`，任一不满足 exit 1 | `build_adventure.py` 94-102 | 30 min |
| B3 | 让构建可复现（`sort_keys` + 固定 LF + 排序遍历）+ 产物注入 `build: sha=... assets=150` 注释；CI 加 `--check` 模式（重打包后 `git diff --exit-code`） | `build_adventure.py` 40-50 / 96-101 | 1 h |
| B4 | 回归脚本 CI 化 4 处改造：playwright 进 `package.json`、去掉硬编码 Chrome 路径、自带静态服务器、截图输出目录可配（默认 `artifacts/smoke/` 且 gitignore） | `tools/adv_smoke_test.js` 8-25 / 20 处截图 | 2 h |

---

## 1. `build_adventure.py` 逐项健壮性评估

| 检查项 | 现状 | 判定 | 证据 |
| --- | --- | --- | --- |
| 素材白名单提取 | 用 `node -e` 在 `vm` 沙箱里跑 `src/adventure.js`，取 `window.__adv.assetKeys()` | **思路正确**（比手写清单可靠），实测 210 ms、返回 150 个 key、0 个缺失 | `verify_build_logic.js` 输出：`collectKeys() 耗时: 210 ms 返回 key 数: 150`、`collectKeys 有但 assets/ 缺失: 0 []` |
| 裁剪效果 | 300 → 150 张，base64 2.94 MB → 2.21 MB（原始 1.65 MB） | 有效（砍掉 47% 素材；未内联 150 张里含 boss `turnaround/*` 全套、`actions_4`、2 个 fx 等确实未引用） | `measure_bundle.js` / `verify_build_logic.js` |
| `node` 缺失回退 | 回退为内联全部 300 张 | **可用但无提示成本**：产物 2.99 MB（+0.68 MB，+29%），且**退出码仍为 0** → CI 会把降级产物当成功发布 | `verify_build_logic.js`：`回退（内联全部）时 base64 约: 2.81 MB → 单文件约 2.99 MB` |
| 提取失败分支 | `returncode != 0` 或输出为空 → 同样走「内联全部」回退 | **危险**：脚本顶层抛错（=源码有 bug）也会被当成「node 环境问题」静默降级，坏 JS 照打包，构建"成功" | 60-67 |
| 沙箱能力 | 仅 `window / document(readyState, addEventListener) / navigator / console`（25 行） | **脆弱**：只要 `adventure.js` 顶层将来用到 `performance.now`、`localStorage`、`Image`、`matchMedia` 任一，白名单提取就整体失败 → 悄悄退化到全量内联 | 25-27、3356-3371（顶层只用到 `document.readyState`/`addEventListener`，当前刚好安全） |
| 缺失素材处理 | 只 `print("[warn] ...")` 然后继续，产物里缺图 | **应失败**：运行期表现为画面空白（`drawFxLayer` 对 `IMG[key]` 为空直接 `continue`，2680），线上才发现 | 82-85 |
| 模板锚点 | `html.replace('<link rel="stylesheet" href="src/style.css">', ...)` 与 `replace('<script src="src/adventure.js"></script>', ...)` | **无断言**：`str.replace` 找不到就原样返回，改了模板 → 产物没有 CSS/JS 但脚本照样打印 `built:` | 94、99；实测当前两个锚点各命中 1 次 |
| 注入安全 | `</script>` 会截断内联脚本 | 当前安全（实测 JS 内无 `</script`、无 `<!--`），但**无检查** | `verify_build_logic.js` |
| 可复现性 | `os.walk` 未排序目录 + `json.dumps` 未 `sort_keys` + 文本模式写文件（Windows 下 CRLF） | **不可复现**：同一份源码在不同 OS/文件系统上产物字节序可能不同；`src/adventure.js` 自身是 CRLF（3375 行全 CRLF），仓库无 `.gitattributes` | `measure_bundle.js`：`bundle contains CRLF count: 3480`；`verify_build_logic.js`：`src/adventure.js 行尾: CRLF` |
| 一致性（产物 vs 源码） | 实测一致 | **当前是好的**：CRLF 归一化后 `js`、`css` 与 `src/` 字节相等（`js first diff idx: -1`） | `measure_bundle.js` |
| 编码/跨平台 | 脚本内有中文 `print`；输出文件名含中文 | 在 Windows cp936 控制台正常；Linux CI（LANG=C）下 `print` 中文可能 `UnicodeEncodeError`（Python 3.13 已做 C locale 强制 UTF-8，但 stdout 重定向到 cp1252 管道时仍可能炸） | 建议 CI 里 `PYTHONUTF8=1` 并保留 ASCII 之外的兼容写法 |
| 顺序/幂等 | 覆盖写同一输出路径 | OK（幂等），但没有「产物是否真的变了」的判断（每次都会重写文件、刷新 mtime） | 100-102 |

### 建议的打分定位
- **作为本地打包脚本：够用**（学生/小团队级别，逻辑清晰，白名单思路正确）。
- **作为发布流水线的一环：不合格**（不失败、不校验、不可复现、无版本标记）。

---

## 2. 版本号 / 变更日志 / 发布可追溯性（当前缺失）

| 项 | 现状 | 风险 |
| --- | --- | --- |
| 产物版本标识 | 单文件里**没有任何构建元信息**（无 version、无 git sha、无构建时间、无素材数） | 玩家反馈"某个版本有问题"时无法对应到 commit；`__adv.G` 也没有版本字段 |
| 应用版本号 | 仓库里没有 `VERSION` / `CHANGELOG.md`；`src/adventure.js` 内 grep `version|v1\.|VERSION|__BUILD` 无命中 | 无法描述「Phase 6 打磨」相对上一版改了什么；本次评审报告要引用 hash 只能靠记忆 |
| 存档版本 | `localStorage` key 为 `coast_adv_v1`（1675、1680），但 **value 内没有 schema 版本字段**；读取时逐字段 `||` 兜底 + `clamp`（1685-1692） | 新增字段/改语义时没有迁移路径；旧存档会被静默截断（当前表现为安全，但没有守卫） |
| 文档同步 | README 写「约 2.2 MB」（13 行）与「约 2.23 MB」（261 行），实测 **2.31 MB**；README 130 行写「base64 约 2.88MB → 2.16MB」，实测 2.94 MB → 2.21 MB | 文档数字与产物漂移，属于低成本但持续累积的技术债 |
| git 历史 | 5 个 commit；`海岸疾跑冒险版.html` 在历史里有 3 个大 blob（3.06 + 2.42 + 2.33 MB），跑酷版 3.07 MB 一份 | 每次改代码重新打包都会再添一个 ~2.4 MB blob → `.git` 已 30.65 MiB |

### 建议机制（轻量、不引入工具链）
1. 产物 `<head>` 注入一行注释：`<!-- build: 冒险版 assets=150 js=185978 sha=<git short> dirty=<0/1> -->`。**不要注入时间戳**，否则破坏可复现性；时间用 `SOURCE_DATE_EPOCH` 且只在显式要求时注入。
2. 仓库根新增 `CHANGELOG.md`（Keep a Changelog 精简版：`## [Unreleased]` + `### 新增/修复/变更`），每条带日期与对应 commit；Phase 7 发布时把 `Unreleased` 切成 `v1.0.0`。
3. 存档 key 升级为 `coast_adv_v2`（或 value 内加 `ver: 1`），读取时按 `ver` 分支；配合「读旧写新」。**这一步必须在发布前做，否则上线后改 schema 会丢玩家金币**（局外成长金币是玩家资产）。
4. README 里的体积/素材数改为「以 `python build_adventure.py` 输出为准」，或直接删掉硬编码数字，避免下次又漂。

---

## 3. `tools/adv_smoke_test.js` 能否进 CI（评估结论：能，但要先改 4 处）

**现状规模**：862 行；57 项断言（开发页）/ 56 项（单文件版，`ADV_URL` 分支跳过 1 项 route 拦截类断言）；20 处 `page.screenshot()`；6 处 `sleep()`；退出码 0/1/2；`errs` 计数（console.error + pageerror）也计入失败。

**做得好的地方（要保留）**
- 冻结 `requestAnimationFrame` 后手动 `step(n)` / `render()`（33-34、760 行）→ **确定性驱动**，不是靠 sleep 赌状态，这是同类 canvas 游戏测试里少见的正确做法。
- 覆盖了 P0–P2 + 阶段 A/B/C 全部改动点，且断言带 `detail` 快照（失败时能直接看到数值）。
- 触屏用 CDP `Input.dispatchTouchEvent` 派发真实 touch 事件（780-789）→ 走的是浏览器真实 pointer 管线，不是直接调游戏函数。
- 退出码把 `console.error / pageerror` 也算失败（最后一行 `process.exit(fails.length || errs.length ? 1 : 0)`）→ 能把"静默报错"拦住。

**进 CI 的 4 个阻塞点**

| # | 问题 | 位置 | 改法 |
| --- | --- | --- | --- |
| S1 | 依赖未声明：`require('playwright')` 靠外部 `NODE_PATH`，仓库**没有 `package.json`**（已确认根目录无 package.json / node_modules） | 8-9 行 + 头部注释 | 新增 `package.json`（`devDependencies: {playwright: "^1.4x"}`），`npm ci` + `npx playwright install chromium`；或用 `puppeteer-core` 复用系统 Chrome 以免下载浏览器 |
| S2 | 浏览器路径**硬编码 Windows**：`C:\Program Files\Google\Chrome\Application\chrome.exe` | 10 行 | 自动探测：`CHROME_PATH` env → playwright 自带 chromium → 平台常见路径列表；找不到就明确报错退出 |
| S3 | 依赖外部手工起服务（`python -m http.server 8765`），端口写死 8765 | 头部注释、10 行 | 脚本内起临时静态服务（node `http` 30 行，监听 0 端口取随机端口），退出时关闭；保留 `ADV_URL` 覆盖用于测线上/单文件版 |
| S4 | **20 张截图写进 `docs/preview/`**（版本库目录） | 20 行 `OUT` + 20 处 `page.screenshot` | 输出目录改为 `process.env.SMOKE_OUT \|\| artifacts/smoke/`，`artifacts/` 进 `.gitignore`；只有人工挑选的 4–6 张再拷进 `docs/preview/` |

**次要问题（进 CI 前顺手修，成本极低）**
- 741 行是**空操作残留**：`await fpage.evaluate(() => { const a = window.__adv; a.enterMenu; });` —— 只是读了属性没调用，明显是调完一时留下的调试代码；它会让 738/742 的 `sleep(250)/sleep(200)` 变成"靠 wait 蒙"的时序依赖。改成 `waitForFunction` 等 `G.hotspots` 里出现 `retryLoad`（确定性强、且省时间）。
- 738-742 的 250ms/200ms 固定 sleep + 729-751 依赖 rAF 真跑 → 在慢 CI 上是最可能 flaky 的一段；上面那条改完即可消除。
- 715-727 的 P2-14 段（故意破坏 `G.map` 后等 rAF 报错）用 `sleep(700)` 等一次 `console.error`，断言 `eCount === 1`。这条依赖真实 rAF 节奏，CI 上建议改为 `waitForFunction(() => ...)` 轮询 console 计数，或加一次重试。
- 测试与 `window.__adv` 内部字段**强耦合**（`G.cam`、`G.hotspots`、`G.mobs`、`p.chainT`…）。这是可接受的取舍（换来确定性），但建议在测试头部加一条"接口契约"断言：先校验 `__adv` 上 20 个已知方法存在，避免以后重命名时出现 57 条雪崩式失败、看不出根因。
- 没有测单文件版的构建产物一致性：默认 `ADV_URL` 指向 `adventure.html`（开发页）。CI 里应该**两条 URL 都跑**（开发页 57 项 + 单文件版 56 项），否则发布的那个文件从来没被自动验证过（README 130 行也只说"可跑"）。
- 无性能门禁。可在 mock / 真实 rAF 下加一条软断言：例如 `step(600)` 的 JS 耗时 P95 或 `G.fx.length` 峰值 < 48（对应 `perf_review.md` 里建议的 cap），先把"性能退化"变成可见信号，阈值先设宽。

**CI 落地建议（最小可行）**
```
build:  python build_adventure.py  → git diff --exit-code 海岸疾跑冒险版.html   # B3 的可复现性门禁
audit:  node production/polish/engineering/tools/verify_build_logic.js 的等价断言（素材白名单/缺失/fx 一致性）
smoke:  node tools/adv_smoke_test.js（ADV_URL 两条：dev + 单文件）
```
> 其中 `verify_build_logic.js` 已经是一个可直接搬进 `tools/` 的零依赖检查器（只读、无副作用、纯 node，耗时 ~0.3 s），它覆盖了「collectKeys 缺失 key / 字面量引用路径是否在白名单 / FX 名单与代码是否同步 / 锚点命中次数」四件事 —— 这正是 `build_adventure.py` 目前没有的断言。

**无法本地验证**：本机没有 `node_modules`/playwright（根目录无 package.json），所以**没有实跑过 smoke test**，57/56 项断言数量与 flaky 判断来自静态阅读。请 QA（quality-lead）在真机/Chromium 上跑一遍给出实测耗时与 flake 率。

---

## 4. 冻结跑酷版后的仓库收敛建议

**现状（都是事实，Grep/du 实测）**
- 跑酷版文件仍在根目录：`build.py`、`index.html`、`src/game.js`（102,851 B / 2104 行）、`海岸疾跑2D.html`（3,071,647 B）。
- **README 仍在教人改跑酷版**：`修改与重新打包`（256 行起）写"跑 `python build.py` 会覆盖 `海岸疾跑2D.html`"，`素材管线`（263-269 行）第 5 步也是 `python build.py`。文档与"冻结只读"的现状**直接冲突**，下一个人照做就会重新生成一个 3 MB 产物并提交。
- `docs/preview/` 19 MB（实测 33 个文件 = 28 个 PNG 合计 18.6 MB，单个 0.7–1.1 MB；5 个 JPG 合计 0.87 MB，单个 0.15–0.2 MB），且其中 20 张被 smoke test 反复重写。
- `.git` 30.65 MiB（`git count-objects -vH`：in-pack 497 objects / size-pack 30.65 MiB）。

**建议（按成本从低到高，均需主理人拍板）**
1. **低成本·立刻**：`README.md` 顶部那三行「两个版本」已经在说"跑酷版保留不动"，把 256-269 行的构建/素材管线段落改标注为「⚠️ 已冻结，不要执行 `build.py`；仅作历史参考」，并把 `build.py` 头部 docstring 加一行冻结说明（本次受约束不能改，列为待办）。
2. **低成本·立刻**：`build.py` 和 `海岸疾跑2D.html` 移到 `archive/parkour/`（git mv，保留历史），根目录只留冒险版 4 件（`adventure.html`、`src/adventure.js`、`src/style.css`、`海岸疾跑冒险版.html`）。避免误跑、误改；也避免"根目录两个 build 脚本"对新人的误导（两者的 `collect_assets()` 是复制粘贴的两份，行为差异只有"是否裁剪"，长期放着必然漂移）。
3. **中成本·发布前**：`docs/preview` 瘦身。建议 smoke test 截图统一 `type:'jpeg', quality: 82`（参考仓库里已有 `01_menu.jpg` 146 KB vs 同画面 PNG ~800 KB，**约 1/5**），或在 `deviceScaleFactor:1` 下保持 1280×720 并压到 960 宽。19 MB → 约 4 MB。**不要为此改写 git 历史**（`filter-repo` 会改掉所有 hash，代价大于收益），只在后续提交里停止增长。
4. **中成本·可选**：产物 HTML 进 `.gitattributes` 标记 `binary`（或 `-diff`），避免 git 对 2.3 MB 单文件做行级 diff 卡顿；仓库加 `.gitattributes` 顺带把 `*.js text eol=lf` 定下来（当前 `src/adventure.js` 是 CRLF、无声明，任何人用不同编辑器/工具保存都会产生全文件 diff）。

---

## 5. 附：本次新写的只读检查工具（可发展为 CI 门禁）

| 文件 | 作用 | 输出 |
| --- | --- | --- |
| `production/polish/engineering/tools/measure_bundle.js` | 单文件体积构成 / gzip+brotli / 150 素材解码内存 / 与 src 一致性 | 见 `perf_review.md` §2 |
| `production/polish/engineering/tools/verify_build_logic.js` | 复算 `collect_assets` + `collectKeys`，校验缺失 key、未内联素材、FX 名单一致性、锚点命中次数、CRLF | 见本报告 §1 |
| `production/polish/engineering/tools/measure_frame_cost.js`（+ `.out.txt`） | mock Canvas2D 跑真实 `adventure.js`，量每帧 API 调用 / 渐变 / 像素覆盖 / 对象峰值 | 见 `perf_review.md` §2.3-2.4 |

三者都是**零依赖、只读、不写仓库**（除各自 stdout），可以直接被 CI 调用；`verify_build_logic.js` 里的断言建议合并进 `build_adventure.py` 的 `--check` 路径（需允许改构建脚本时再做）。
