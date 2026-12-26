# 终验（T-6 最终全量回归）· 2026-12-26

## 最终判定：**PASS**（四项签收条件全部满足；附 2 项非阻断文档订正，见 §F-5）

> 判定口径沿用 team-lead：「官方 57 全绿 + cdp_baseline 15/15 + cdp_claim 不卡死 + 3 个阻断项新断言通过」四条同时成立 → PASS。本轮四条全部成立；另独立复跑 audio-director 验收探针 22/22 + 单文件 5/5；终态一致性（src ↔ 单文件逐字节）通过。**唯一遗留为 README 2 处数字/陈述过时（纯文档，不影响代码/产物/验收）**；若用户要求「文档零漂移」才放行，可先做 §F-5 的一行订正后再签。
>
> 终验对象：工作区（`HEAD 858e529` + T-5/T-8/T-9/音频 P0 全部落盘；`src/adventure.js` 217,154 B / 3503 行；单文件 2,436,930 B / 2.32 MB）。src 已冻结，本轮我**只读 src/README/构建脚本**，仅改 `tools/adv_smoke_test.js`（T-9，用户批准）与 `production/polish/qa/` 下探针/报告。未 commit/push。

### F-1 官方 57 项（B6 修正版，`tools/adv_smoke_test.js`）

| 运行 | 结果 | 耗时 | 日志 |
|---|---|---|---|
| 开发页 ×2 | **57/57** exit 0 · **57/57** exit 0，console/page errors **0** | 15.7 s / 14.6 s | `log_official_smoke_final_dev1.txt` / `…dev2.txt` |
| 单文件 ×1（`ADV_URL` → 海岸疾跑冒险版.html） | **56/56** exit 0，errors **0** | 12.3 s | `log_official_smoke_final_single1.txt` |

- B6（T-9 后）detail：`affMobs=[{kind:"wolf",affix:"swift",baseHp:28,maxHp:34,hp:34}]`、`affHpOk:true`、`ratio:1.214`（信息值）。
- `docs/preview` 被官方脚本重写：脚本每次写 `12~30_adv_*.png`；本轮与运行前做 md5 对比实际变化 **14 张**：`12,13,14b,15,16,17,18,21,22,23,24,28,29,30`（`14_adv_boss_cine` 内容与上一轮一致未变；`19/20/25/26/27` 官方脚本不写）。均为修后 UI（HUD 字号 / 静音按钮 168×38 / 音频无画面变化）。

### F-2 QA 探针（tuned 服务 127.0.0.1:8765，零依赖 CDP）

| 探针 | 结果 | 日志 / 结果 |
|---|---|---|
| `cdp_baseline_probe.mjs` | **15/15**（B4：`148/325/178`、`G.banner=null`；B9b `magma×12`；B11 `lost=0`；B13 为故意抛错 1 条 + `darkRatio 0.68`） | `log_baseline_probe_final.txt` / `cdp_probe_result.json` |
| `cdp_claim_probe.mjs` | 6 种子 **0 卡死**、6/6 到 victory/defeat、`stalled=false`；不开无敌 1/6 胜（runT 14.7–26.5 s）；`god:true` 6/6 胜（26.3–34.1 s）；`autoPick:false` → `{stalled:true}` | `log_claim_probe_final.txt` / `cdp_claim_result.json` |
| `cdp_postfix_probe.mjs` | **26/26**（未改探针即通过，说明 T-8/音频未破坏旧断言） | `log_postfix_probe_final.txt` / `cdp_postfix_result.json` |

- 终验时 postfix 关键项：A1–A9 全过（含真实 mousedown 重启 (640,455)、KeyR×3、dying、不双计、练习局不入账）；B2a 6/6 无卡死；C1/C2 Boss 大字 `148/325/178`；F1–F3 陨石（r=70 / dropped t=0.63 / 3 条「跳！」/ hitstop 冻结）；M0 后备缓冲 2560×1440@DPR2；M1–M4 真实 CDP 触摸（开始 / 选卡∩技钮 / 按钮恢复 / Ⅱ 暂停继续）；D0/D1 桌面 1280×720 pixelated、金币行 18 vs 24px、连击行 17 vs 23px；Z1 两目标 0 报错。
- **M5（触屏字号，T-8 后）**：手机端 play / choice / pause / menu 四屏字符串级采样 **min = 19 逻辑 px = 10.29 CSS px**，`small: []`（**零条 < 10.29 CSS px**）——T-6 时残留的「分数 / 最高 15px、英雄称号 / 强化徽章 14px」已全部纳入 `ts()`，README:75 的「HUD 全部文字与按钮/提示 ≥10 CSS px」与实测一致。（工坊面板内文与练习房底部键位提示为 README 声明的桌面字号例外，M5 未采样这两屏。）

### F-3 音频验收（独立复跑 audio-director 的 `production/polish/audio/audio_verify_probe.mjs`）

| 模式 | 结果 | 日志 |
|---|---|---|
| 开发版（V1–V15 + A0/A0b + V0） | **22/22**，exit 0，console/page/network errors 0 | `log_audio_verify_final.txt` |
| `PROBE_MODE=single` 单文件冒烟（A0/A0b/S1/S2/S3） | **5/5**，exit 0，errors 0 | `log_audio_single_final.txt` |

- 关键读数：`connectDest=1`（ensureBus 单总线）、`comp=1`（threshold −16 / knee 12 / ratio 8 / attack 3 ms / release 120 ms）、`masterGain=0.85`、`bufSec=1.6`（NOISE）、`caseN=42`、`bareBoss=0`、`TELE_SFX=2`；叠加峰值 `maxPeak`：大招 0.493 / 三桶 0.497 / 狂暴 4 陨石 0.554（均 ≤0.95）；六招 f0 指纹（560/170/320 + 1200/620/340）练习房与自然循环均无兜底 90；V15 静音：M 键 → `masterGain=0`、静音中跳跃 osc 增量 0、再按恢复 0.85 且 `ui_on(660)` 发声。（探针若遇 8765 被占会复用 tuned 服务，本次由探针自起 Node 静态服务，端口探测正常。）

### F-4 终态一致性抽验

| 项 | 结果 |
|---|---|
| `node --check src/adventure.js` | ✅ |
| `measure_bundle.js` | file **2,436,930 B (2.32 MB)**；gzip-9 1,713,879 (1.63 MB)；brotli-11 1,638,304 (1.56 MB)；**js identical (CRLF-normalized) true；css identical true**；base64 2,206,616 chars / raw 1,654,803 B / 150 张 |
| 独立字节比对（Python 抽 `<script id="game-code">` / `<style>` 内部） | js 内联 217,154 B **== `src/adventure.js`**（去首尾 CRLF 后逐字节相等）；css 内联 1,763 B **== `src/style.css`** |
| `verify_build_logic.js` | 候选 300 → 内联 150；`src/adventure.js` 3503 行 CRLF；`</script>`/`<!--` 均无；`adventure.html` 锚点各 1 处；字面量引用缺失 0；FX_NAMES 21/21 |
| README 与实测 | ✅ `:75`（HUD 全部 ≥10 CSS px、静音按钮 168×38、钩索/拉杆/↑ 已纳入；仅工坊/练习房提示桌面字号）与 M5 一致；✅ `:133`（开无敌 6/6 26.3–34.1 s；不开无敌 1/6 14.7–26.5 s；0 卡死）与 claim 一致；✅ `:288`「音效是 WebAudio 现场合成的，没有独立音频文件」已注明；❌ `:13 / :130 / :261` 仍写 **2,430,005 字节**（音频补丁重打包后实际 **2,436,930**，+6,925 B；gzip/brotli 1.63/1.56 MB 仍对）；⚠️ `:131` 仍写「本轮环境无 playwright，未实跑该脚本…待有 playwright 的环境复跑」（现已实跑：dev 57/57 ×5+、单文件 56/56 ×3、B6 已由 T-9 修正） |
| `git status`（终验时） | 已跟踪改动 21 个文件：`README.md`、`adventure.html`、`docs/preview` 15 张（12/13/14/14b/15/16/17/18/21/22/23/24/28/29/30）、`src/adventure.js`、`src/style.css`、`tools/adv_smoke_test.js`、`海岸疾跑冒险版.html`；未跟踪 `production/`（QA/工程/音频留档）。**跑酷版四文件 `src/game.js`/`build.py`/`index.html`/`海岸疾跑2D.html` 均未出现在 git status → 未被改动**（冻结守约）。`+516 / −255` 行 |

### F-5 遗留（非阻断）与 仍未覆盖

**文档订正（建议签收前由 README 维护人一行改；README 对我只读，我未改）**
1. `README.md:13`、`:130`、`:261`：`2,430,005 字节` → **`2,436,930 字节`**（gzip 1.63 / brotli 1.56 MB 不变）。
2. `README.md:131`：把「本轮环境无 playwright，未实跑该脚本…待有 playwright 的环境复跑」更新为「终验已实跑：开发页 57/57、单文件 56/56（零 console 报错）；B6 精英词缀断言已修正为 `maxHp === Math.round(baseHp×1.2)`（T-9）」。
3. 可选：README 未列出音频 P0 的四项改进（总线+限幅 / NOISE 1.6 s / 六招分声 / 静音总线），仅在 `:288` 注明「WebAudio 现场合成」；可按需补一句。

**仍未覆盖（不因 PASS 而消失）**
- 真机帧率/发热（DPR2 2560×1440 后备缓冲、音频压缩器+Analyzer 注入外的真实负载）；
- iOS Safari / 刘海 SafeArea / 静音物理拨片（`AudioContext` 被系统静音时行为）/ 蓝牙音频延迟；
- 音频**实听主观项**（音色好不好听、响度是否与 BGM/环境音平衡——仅测了合成路径、f0 指纹与峰值 ≤0.95，无法替代人耳）；
- 真人 Playtest 三轮（`playtest_plan.md` R1–R3；`playtest_findings.md` 全部仍为推演）；
- 多指同时按、旋屏瞬间、工坊面板/练习房提示的触屏字号目检（README 已声明为桌面字号例外）；
- 桌面旧预览 `19/20/25/26/27` 未重拍（官方脚本不写这几张；滑块/素材失败页逻辑未变）。

### F-6 结论

- **最终判定：PASS**（四项签收条件全部满足：官方 57 全绿 ×2 + 单文件 56/56；baseline 15/15；claim 6/6 不卡死；BUG-01/02/03/04/08 + B4/B5/DPR 26/26；另音频 22/22 + 5/5；src↔单文件逐字节一致；无新回归、无 console/page 报错）。
- 待用户/team-lead：① 批准 README 上述 3 处一行订正（不触碰 src，可即刻完成）；② 如无异议即可签收放行；真机帧率 / iOS / 实听 / 真人 Playtest 为已知未覆盖面，建议作为发布后/下一轮补测项。
- 本轮新增日志：`log_official_smoke_final_dev1/dev2/single1.txt`、`log_baseline_probe_final.txt`、`log_claim_probe_final.txt`、`log_postfix_probe_final.txt`、`log_audio_verify_final.txt`、`log_audio_single_final.txt`；结果 JSON：`cdp_probe_result.json`、`cdp_claim_result.json`、`cdp_postfix_result.json`（均为终验最新覆盖）。

---

# 质量门判定 · 修后复验（T-6 第 2 部分）

> **T-9 更新（2026-12-26 00:4x）**：用户已批准并完成 `tools/adv_smoke_test.js` B6 断言修正（改为精确关系 `maxHp === Math.round(baseHp*1.2)` 且 `hp===maxHp`，不再硬等 ratio 1.2；详见 `b6_fix_note.md`）。快速验证：开发页 **57/57 exit 0**（`log_official_smoke_t9_dev1.txt`）、单文件 **56/56 exit 0**（`log_official_smoke_t9_single1.txt`），console/page errors 0。**§6 的 B6 阻断项视为已关闭（待 T-8/音频补丁落盘后的终验全量复跑确认）**；本页正文保留 T-6 时点记录。

**判定：`CONCERNS`** —— 代码级阻断项与全部探针断言已通过；签收四条件中仅第 1 条「官方 57 全绿」未满足（**56/57**，单文件 55/56）：唯一失败为 **B6 精英词缀 `ratio === 1.2`（实测 1.21）**，已归因为官方脚本断言对「`Math.round(hp×1.2)`」取整过敏 + BUG-04 种子化改动后 rng 流位移，**不是玩法回归**。另发现 README:133 文案与实测不符 1 处。需 team-lead / 用户就 B6 处置做决定（建议批准官方脚本一行容差修正；见 §6）。

- 复验对象：工作区（`HEAD 858e529` + engineering-lead 未提交的 B1–B5 / BUG-04 / 陨石预警 / 全路径 `bankRunCoins()` / README / 重打包 2,428,876 B）
- 复验时间：2026-12-25 23:52 – 2026-12-26 00:30（本地）
- 环境：Node v22.22.2 · Chrome/159.0.8154.113 `--headless=new` · `serve_tuned.py`（`ThreadingTCPServer`，`request_queue_size=512`，127.0.0.1:8765）· `playwright-core@1.49.1`（装在仓库外 `%TEMP%/wb-coastline-qa/`，`NODE_PATH` + 一行垫片，不下载浏览器）· 探针零依赖（Node 内置 WebSocket + CDP）
- 未改动 `src/`、`README.md`、构建脚本、`tools/`（本报告所有数字均来自工作区实际运行；`docs/preview` 15 张被官方脚本重写，见 §5）

---

## 1. 复验矩阵（全部实际运行，含日志文件）

| # | 套件 / 命令 | 结果 | 耗时 | 备注 |
|---|---|---|---|---|
| 1 | 官方 `tools/adv_smoke_test.js` · 开发页 **run1** | **56/57**，fail 1，exit 1 | 15.2 s | console/page errors **0**；唯一 FAIL = B6 `ratio=1.21` |
| 2 | 官方 `tools/adv_smoke_test.js` · 开发页 **run2** | **56/57**，fail 1，exit 1 | 15.4 s | 与 run1 逐项一致（**不 flaky**） |
| 3 | 官方 `tools/adv_smoke_test.js` · **单文件版** `ADV_URL=…%E6%B5%B7…%E7%89%88.html` | **55/56**，fail 1，exit 1 | 13.8 s | 同一 FAIL = B6；errors 0 |
| 4 | 官方冒烟 · **旧代码快照对照**（`/tmp/wb-coastline-qa/snapshot-858e529`，同环境同脚本） | **57/57**，exit 0 | — | B6 `affs:["shield","shield"], ratio:1.2` → 证明 B6 失败由本次改动引起 |
| 5 | `cdp_baseline_probe.mjs`（B4 已改为 `G.cine` 做差） | **15/15** | ~35 s | B4：`bandTopY=148 / bandBottomY=325 / bandH=178`、`sub="BOSS · 熔岩巨灵  地底熔岩的暴君"`、`G.banner=null`；B9b 同 seed map3 → `magma×12`；B11 `lost=0` |
| 6 | `cdp_claim_probe.mjs`（已适配 `{stalled,picked}` 并新增对照 B/C） | 0/6 卡死；6/6 到 victory/defeat；`stalled=false` 全真 | ~30 s | 见 §3 表 |
| 7 | `cdp_sim_probe.mjs` | 24 局跑完（普通 15 + 无敌 9）+ 节奏/DPS，无崩溃无卡死 | ~3.5 min | 普通 7/15 胜（map1 1/5、map2 3/5、map3 3/5）；DPS 30.2 |
| 8 | `cdp_postfix_probe.mjs`（本轮新写，桌面 + 844×390@DPR2 触屏双目标） | **26/26** | ~40 s | 覆盖 B1/B2/B3/B4/B5/DPR/陨石/Z1（详见 §2、§4） |

日志：`log_official_smoke_post_dev1.txt`、`…dev2.txt`、`…single1.txt`、`log_baseline_probe_post.txt`、`log_claim_probe_post.txt`、`log_sim_probe_post.txt`、`log_postfix_probe.txt`；机器可读汇总 `official_smoke_post_summary.json`、`cdp_probe_result.json`、`cdp_claim_result.json`、`cdp_postfix_result.json`（pre 版均另存 `*_pre.json`）。

复跑方式（同一 Bash/终端会话内，服务器必须与探针同会话；官方脚本需 `NODE_PATH`）：

```bash
cd <repo>
python /tmp/wb-coastline-qa/serve_tuned.py "$PWD" >/dev/null 2>&1 &   # 127.0.0.1:8765, backlog 512
node production/polish/qa/cdp_baseline_probe.mjs      # 15 项
node production/polish/qa/cdp_claim_probe.mjs         # README:133 声明
node production/polish/qa/cdp_sim_probe.mjs           # 机器人推演
node production/polish/qa/cdp_postfix_probe.mjs       # 26 项（桌面 + 手机 844×390@DPR2 触屏）
NODE_PATH=/tmp/wb-coastline-qa/node_modules node tools/adv_smoke_test.js                      # 开发页（会重写 docs/preview/12~30）
ADV_URL='http://127.0.0.1:8765/%E6%B5%B7%E5%B2%B8%E7%96%BE%E8%B7%91%E5%86%92%E9%99%A9%E7%89%88.html' \
  NODE_PATH=/tmp/wb-coastline-qa/node_modules node tools/adv_smoke_test.js                    # 单文件版
```

---

## 2. 签收四条件对照

| 条件 | 结果 | 证据 |
|---|---|---|
| ① 官方 57 全绿 | ❌ **未满足**：开发页 56/57 ×2（一致）；单文件 55/56 | 唯一 FAIL `B6 精英词缀 … ratio:1.21`（见 §6 归因）；其余 56 项含触屏 CDP 真实触摸、A5 Boss 大字、C1–C5、素材失败页等全绿；console/page errors 0 |
| ② cdp_baseline 15/15 | ✅ | `cdp_probe_result.json`：`total=15 pass=15 fail=0`（B13 为故意抛错 1 条 console.error，`darkRatio 0.68`） |
| ③ cdp_claim 不卡死 | ✅ | `cdp_claim_result.json`：6 种子 `stalled=false`、0 卡死；6/6 跑到 victory/defeat（1 胜 5 负）；`autoPick:false` → `{stalled:true}` 且 `G.choice` 与 `pick0-2` 热点保留 |
| ④ 3 个阻断项新断言 | ✅ | BUG-01：A1–A9 共 9/9；BUG-02：B2a–c 3/3；BUG-03：baseline B4 + postfix C1/C2 3/3（像素级 `148/325/178`） |

> 依 team-lead 口径「四条同时满足才 PASS」：当前宜判 **CONCERNS**（1 条测试级断言未绿），而非 FAIL —— 所有已认定缺陷的修复均经实证通过，且唯一失败项已证明与玩法无关、附带一行修复方案。

---

## 3. BUG-01 / BUG-02 修复断言明细（postfix 探针 + claim 探针）

### BUG-01 全路径 `bankRunCoins()`（`cdp_postfix_probe.mjs` A 组，桌面 1280×720@DPR1）

| ID | 路径（真实输入 / 公开 API） | 断言 | 实测 |
|---|---|---|---|
| A1 | 暂停 → 主菜单 `a.menu()`（goMenu） | 18 枚入账、`coinCount` 清零、`state=menu`、`localStorage coast_adv_v1.meta.coins=18` | ✅ `{meta:18, coinCount:0, state:"menu", saved:18}` |
| A2 | 已入账后再次开/退（`coinCount=0`） | 不双计 | ✅ 18→18 |
| A3 | 暂停面板「重新开始」按钮（**真实 `mousedown` 命中热点 (640,455)**） | 12 枚入账、直接新局 | ✅ `{hot:["resume","restart","menu"], meta:12, state:"play"}` |
| A4 | 游玩中 **KeyR** | 18 入账、新局 | ✅ |
| A5 | 暂停态 **KeyR** | 9 入账、恢复 play | ✅ |
| A6 | **dying** 态 KeyR | 7 入账、新局 play（不记失败） | ✅ |
| A7 | 胜利结算（15+5=20）后再开新局 | 仍 20，不双计 | ✅ |
| A8 | 练习局（`startTrain`）KeyR | 不入账（meta 0） | ✅ |
| A9 | 普通局（9 枚）→ 局中 `startTrain` → 退出 | 普通局 9 入账；练习中 5 枚不入账 | ✅ `{afterTrain:9, after:9}` |

### BUG-02 `skip()` 三选一（B2 组 + `cdp_claim_probe.mjs`）

| ID | 断言 | 实测 |
|---|---|---|
| B2a | `skip(60,{autoplay:true})` × 6 种子（3000+13i）：6/6 跑到 victory/defeat、`stalled=false`、无 `G.choice` 残留、每个三选一恰好自动抽 1 张（`picked===choices`） | ✅（1 胜 5 负，runT 14.7–26.5 s） |
| B2b | `skip(...,{autoPick:false})` 与 `{autoplay:true,autoPick:false}` → `{stalled:true, picked:0}`、卡面仍在、`pick0/1/2` 热点仍在 | ✅ |
| B2c | `skip(...,{autoPick:true,pick:2})` → 精确选第 3 张（`opts[2].id` 写入 `player.mods`） | ✅ `want=tripleJump → mods=["tripleJump"]` |

### BUG-03 Boss 出场大字（`G.cine` 承接）

- baseline B4（改动后）：`hasCine:true, hasBanner:false, cineZone:"熔炉深处", cineSub:"BOSS · 熔岩巨灵  地底熔岩的暴君", bandTopY:148, bandBottomY:325, bandH:178`（做差对象换成 `G.cine` 后与 C2 一致）。
- postfix C1：`G.cine.sub` 含 `BOSS · 熔岩巨灵`、`G.banner=null`、`BOSS 出现` 旧飘字计数 0；C2 像素带 `148/325/178`。
- 目检 `evidence/ev_03_boss_cine_banner_fixed.png`、官方重拍 `docs/preview/14b_adv_boss_banner.png`：单条大横幅「熔炉深处 / BOSS · 熔岩巨灵 地底熔岩的暴君」，无重叠/裁切，旧「BOSS 出现」飘字消失。

---

## 4. 其余修复项断言（均 PASS）

| 组 | 断言 | 实测摘要 |
|---|---|---|
| BUG-04 | 固定种子 + map3 的 Boss 为种子决定 | baseline B9b：`setSeed(424242)+start(0,2)` × 12 → `magma×12`（pre：magma×6/void×6） |
| BUG-08 / 陨石预警 | F1 预警圈 3 个 `r=70 tMax=0.95 kind=meteor`；F2 落石生成帧 `ring.dropped=true`、`t=0.63`（≈`METEOR_FALL 0.642`）、同时 3 条「跳！」；F3 `hitstop=0.12` 期间 `ring.t` 冻结（0.63→0.63）恢复后 0.614 继续 | ✅ 3/3 |
| B4 触屏选卡 | M1 DPR2 触屏点「开始冒险」(640,596)→play（`toLogical` 正确）；M2 点 (1108,530)=第 3 张卡∩「技」按钮圆心 → 选卡成功、`skillCd` 仍 0、`just.skill=false`；M3 同点再点 → `just.skill=true`（按钮恢复）；M4 触屏「Ⅱ」(1228,124)→`paused`，点「继续游戏」(640,387)→恢复 | ✅ 4/4（真实 CDP `Input.dispatchTouchEvent` → `pointerdown`） |
| B5 / DPR | D0 桌面 DPR1：canvas 1280×720、`image-rendering:pixelated`、`touch=false`；M0 手机 844×390@DPR2：canvas **2560×1440**、CSS 693.3×390、`touch=true`、`image-rendering:auto`、150 图 0 失败；D1 差分：金币行桌面 **18px** / 手机 **24px**（ts(18)=24），连击行桌面 **17px** / 手机 **23px**；桌面 menu min 12（仅桌面 skillNote）/ play min 14（原值），手机含 19/23/28/35 放大档 | ✅ |
| B5 关键文字 | M5 字符串级采样（hook `ctx.fillText`）：手机端 `开局保护中 2.0s`22px、`× N`24px、`连击 ×4 +8 分/击`23px、`连段 2/3 · 窗口…`23px、Boss 名 30px、副标题 19px、血量 `170 / 170` 19px、狂暴状态 24px、`点击选择`22px、`点卡片选择`24px、`点下方按钮继续 / 重开 / 返回主菜单`24px、暂停按钮 27px、`…枚金币存入工坊`22px → 全部 ≥19 逻辑 px = **≥10.29 CSS px**（k=0.5417） | ✅（keyFail 空） |
| Z1 | 两目标 console.error / pageerror = 0 | ✅ |
| 官方套件其它 | 官方 56 项（A5 大字断言、B6 预警统一、P0-3 CDP 触摸、平台/钩索等）全绿 | ✅ |

**B5 残留清单（非阻断，见 §7 注 2）**：手机 play/pause/choice 屏仍有 6 类未包 `ts()` 的小字（同一帧实测）：`分数` 15px=8.12 CSS、`最高 2,280` 15px=8.12、`· 焰刃 ·`（HUD 英雄称号）14px=7.58、`强化徽章名` 14px=7.58、`音效:开 (M)` 16px=8.67（fix_report 已声明保留）、世界层 `↑` 18px=9.75 / `拉杆` 14px=7.58 / `钩索` 16px / `精英·自爆` 14px。`fix_report §5` 只声明排除「大标题 / mute 16px / 工坊面板 / 世界层飘字招牌」，**HUD 标签（分数、最高、英雄称号、强化徽章）不在排除清单内**。

---

## 5. 回归检查

| 面向 | 结论 | 依据 |
|---|---|---|
| DPR 改动 → 桌面截图/观感 | 无回归 | D0（canvas 1280×720、pixelated、DPR1）；D1（桌面字号 = 原始逻辑值）；官方 12–18 桌面帧重拍正常（含 14b 大字帧）；`setTransform(DPR,…)` 在 DPR=1 时退化为单位矩阵 |
| DPR → 触屏坐标/命中 | 无回归 | M1/M2/M3/M4 全部真实触摸命中正确；`toLogical` 用 `getBoundingClientRect()` 归一化，DPR2 下 (844×390) 命中 (640,596)/(1108,530)/(1228,124) |
| 触屏 UI 溢出/重叠 | 目检通过 | `evidence/ev_06_mobile_hud.png`、`ev_07_mobile_hud_combo.png`、`ev_08_mobile_choice.png`、`ev_09_mobile_pause.png`、官方 `22/23/24/28` 重拍：连击行右对齐不顶边；三选一三张卡描述行在卡内；暂停按钮/底部金币提示行不越界 |
| 修复 BUG-03 → 跨区横幅 | 无回归 | 普通 zone 横幅仍走 `G.banner`（官方 B4 区名牌断言通过）；Boss 房 `bossWake` 清 `G.banner`、由 `G.cine` 出大字；`drawBanner` 淡出与 `CINE_DUR` 同长 |
| 单文件版一致性 | 与开发页同结果（55/56 vs 56/57，差 1 项即素材失败页） | 官方单文件 run |
| 新 console / page 报错 | 无 | 官方 dev/single errors 0；postfix Z1 两目标 0 |
| **本次唯一回归** | **官方 B6 断言由绿转红**（测试级，非玩法） | 旧代码快照同环境 57/57（B6 ratio 1.2）；工作区 56/57（B6 ratio 1.21）；归因见 §6 |

---

## 6. 唯一未满足项：官方 B6 深度归因与处置建议

**现象**：`B6 精英词缀：每局 1~2 只小怪带 shield/swift/volatile，满血 ×1.2` 在开发页 ×2、单文件 ×1 稳定失败，detail `{"affs":["swift"],"ratio":1.21}`；同一时刻其余 56 项全绿、0 console error。

**用例逻辑**（`tools/adv_smoke_test.js:532-547`，未改动）：
```js
a.setSeed(20261225); a.start(0, 0);
const am = G.mobs.filter(m => m.affix)[0];
const ratio = +(am.maxHp / am.def.hp).toFixed(2);
check('B6 …', … && zoneT.ratio === 1.2, …);
```
**代码**（`src/adventure.js:990`，未改动）：`m.maxHp = Math.round(m.maxHp * 1.2); m.hp = m.maxHp;`

**根因链**：
1. `assignAffixes()` 用 `rng()` 选词缀怪；BUG-04 修复把 `pick()` 从 `Math.random` 改为种子 `rng()`，**同种子下 rng 流整体位移**，seed 20261225 的词缀怪从「基础血量 20/44 的怪」变成「**28 血的冲锋铁狼**」（并另有 1 只）。
2. 28×1.2=33.6 → `Math.round` = **34** → 34/28 = 1.2143 → `toFixed(2)` = **1.21** ≠ 1.2。
3. 该断言对「取整后比值」才恰好等于 1.2 的怪种（20 血→24/20=1.20；44 血→53/44=1.2045→"1.20"）才成立，对 18 血（1.22）与 28 血（1.21）必红；旧 rng 流下 seed 恰好落在可过的怪种上，所以此前 57/57 是**偶然绿**。
4. 老快照同脚本同环境复跑 57/57（B6 `ratio:1.2, affs:["shield","shield"]`）→ 确认非环境/flaky，且是本次改动暴露的测试脆弱性。

**影响**：玩法/数值规则未变（满血 ×1.2 后取整，与代码、README 描述一致）；仅官方断言与 BUG-04 种子化后的确定性词缀分配不再兼容。**不涉及任何已认定缺陷的修复质量**。

**处置建议（需 team-lead 决策；`tools/` 对我只读，我未改脚本）**：二选一
- **（推荐）官方脚本一行修正**（改后应恢复开发页 57/57、单文件 56/56）：
  - 方案 A：`zoneT.ratio === 1.2` → `Math.abs(zoneT.ratio - 1.2) <= 0.03`（18 血 1.222、28 血 1.214 均在容差内；仍能抓住“没乘 1.2”这类错误）
  - 方案 B（更贴规格）：让 `zoneT` 额外返回 `maxHp: am.maxHp, baseHp: am.def.hp`，断言 `maxHp === Math.round(baseHp * 1.2)`
- **或** 由用户在签收中显式豁免 B6（记录「因 BUG-04 种子化导致断言脆弱，代码规则正确」）。

---

## 7. 文档不一致 2 处（README 冻结，未改，建议随 B6 决策一并处理）

1. **README:133「不开无敌 6/6 通关第一张图（26.6~34.0s，各抽 1 张卡）」与实测不符**（`cdp_claim_probe.mjs` 三组对照，同批种子 3000+13i）：
   - `skip(60,{autoplay:true})`（**不开无敌，干净状态**）：**1/6 victory**，5/6 defeat，runT 14.7–26.5 s，picked 0–1；**0/6 卡死、stalled=false**（BUG-02 修复成立）。（其中 seed 3039/3065 死于 14.7 s、仅 1 杀、未到三选一）
   - `skip(60,{autoplay:true,god:true})`：**6/6 victory**，runT **26.3–34.1 s**，各 picked=1 —— 与 README 的「6/6 / 26.6~34.0s / 各抽 1 张卡」几乎逐项吻合 → 该组数字来自**开了无敌**的运行（可能因同进程内 `G.debug.invincible` 未复位）。建议改写为：「遇三选一自动抽卡继续…；开无敌演示 6/6 在 60 s 内通关（26.3–34.1 s）；不开无敌同批种子 1/6 通关（均不卡死）」。
   - 注：`skip` 的 `opt.god` 语义与 `autoPick` 默认值本身正常（`autoPick:false` → `{stalled:true}` 已实测）。
2. **README:75「触屏 UI 字号 ×1.35（844×390 横屏下关键文字 ≥10 CSS px）」**：主读数/按钮/提示等 59 处 `ts()` 调用均 ≥10.29 CSS px（实测），但 **HUD 标签**「分数」「最高」15px=8.12、「英雄称号」「强化徽章名」14px=7.58 未纳入 `ts()`（`fix_report §5` 排除清单未列这 4 类）；如按「关键文字」从宽解释可接受，严格解释则 B5 未完全收尾。建议后续把这几处包进 `ts()`，或 README 措辞改为「主要 HUD 读数与按钮文字 ≥10 CSS px」。

---

## 8. 工作区副作用与证据索引

- **官方脚本重写 `docs/preview` 15 张**（`git status` 现为 M）：`12_adv_menu_v2`、`13_adv_guard`、`14_adv_boss_cine`、`14b_adv_boss_banner`、`15_adv_boss_fight`、`16_adv_pause`、`17_adv_victory`、`18_adv_defeat`、`21_adv_mobile_portrait`、`22_adv_mobile_landscape`、`23_adv_mobile_joystick`、`24_adv_mobile_pause`、`28_adv_choice`、`29_adv_workshop`、`30_adv_train`；未变：`19/20/25/26/27`。由 `tools/adv_smoke_test.js` 自身写出（非我手改），重拍后为修后 UI（14b 大字、24 触屏暂停金币提示行等目检正常）。注意官方截图里仍有 profile localStorage 残留（14b 显示「最高 17,777 / 音效:关」）
- 新证据：`evidence/ev_03_boss_cine_banner_fixed.png`、`ev_04_mobile_menu.png`、`ev_05_mobile_pause.png`、`ev_06_mobile_hud.png`、`ev_07_mobile_hud_combo.png`、`ev_08_mobile_choice.png`、`ev_09_mobile_pause.png`；pre 版保留为 `ev_00_menu_pre.png`、`ev_01_boss_cine_banner_pre.png`、`ev_02_error_banner_pre.png`；`ev_00/01/02` 已被复跑覆盖为修后画面
- 探针与本轮改动：`cdp_baseline_probe.mjs`（B4 做差对象改 `G.cine` + 断言 148/325/178 + sub）；`cdp_claim_probe.mjs`（记录 `{stalled,picked}`、每轮复位 `invincible`、新增对照 C `god:true`）；`cdp_postfix_probe.mjs`（新写，26 项）

---

## 9. 仍未覆盖（不因本轮通过而消失）

1. **真机帧率/发热**：DPR2 下后备缓冲 2560×1440（像素填充 ×4）在真机中端机的帧率未测（headless 无帧率意义）。
2. **iOS SafeArea / 刘海 / Safari 地址栏与触摸事件差异**：仅 Chromium 触屏仿真（`Emulation.setTouchEmulationEnabled` + `Input.dispatchTouchEvent`）；iOS 真机未测。
3. **真机触摸 + 系统键盘**：R 键/重开等用合成 `KeyboardEvent` 与 CDP 触摸，未在真机物理键盘验证（代码路径同一监听器）。
4. **真人 Playtest 三轮**（`playtest_plan.md` R1 新手前 10 分钟 / R2 手感与 Boss / R3 局外成长与重玩）与 `playtest_findings.md` 的推演结论均未经真人核实；难度/手感/经济主观结论仍为推演。
5. **竖屏 → 横屏旋转、多指同时按（移动+攻击）** 的实际手感未验（仅单点触摸序列）。
6. **桌面旧预览图 19/20/25/26/27 未重拍/未逐像素 diff**（官方脚本未覆盖）；14b/24 等已目检，未做逐像素 diff（除 B4/C2 横幅色带）。

---

## 10. 结论与下一步

- **最终判定：`CONCERNS`**
  - 已实证通过：BUG-01（9/9 路径）、BUG-02（3/3 + 声明组 0 卡死）、BUG-03（像素 148/325/178）、BUG-04、BUG-08 陨石预警（r=70 / dropped / 「跳！」/ hitstop 稳定）、B4 触屏选卡优先、B5 主要文字 ≥10.29 CSS px、DPR 后备缓冲与坐标命中、桌面无回归、零 console error。
  - 未满足：官方 57 全绿 —— 仅 B6 `ratio===1.2` 断言因 BUG-04 种子化后 rng 流位移 + `Math.round` 取整而红（56/57；旧快照 57/57），需按 §6 处置。
- **升级为 PASS 的条件（建议）**：team-lead 批准 §6 方案 A/B 一行修正（或用户书面豁免 B6）→ 复跑官方 dev ×2 + 单文件 ×1 应得 57/57 与 56/56 → 其余三条件本轮已满足，即可签收 PASS；同时按 §7 更正 README:133 文案（及可选 §7-2）。
- **待用户审批**：① `tools/adv_smoke_test.js` B6 容差修正（官方验收脚本，需人工批准后由 engineering-lead 或授权方执行）；② README:133 文案更正；③ B5 残留 HUD 标签是否本轮补 `ts()`（可选，不影响签收）。
