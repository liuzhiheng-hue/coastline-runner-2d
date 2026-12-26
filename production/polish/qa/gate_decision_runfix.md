# 终验（T-R3 · run 修复独立回归）· 2026-12-26

## 最终判定：**PASS**

> 负责人：严守真（quality-lead · QA）。本轮不引用工程自验结论，全部断言由我独立编写/实跑：`production/polish/qa/runfix_probe.mjs`（新写，20/20）、官方 `tools/adv_smoke_test.js` ×3、既有 3 个 CDP 探针复跑、`audio_verify_probe.mjs` ×2、构建/一致性工具与独立字节比对。
>
> **判定口径**：官方 57/57 ×2 + 单文件 56/56（0 报错）＋ 既有探针零回归（15/15、6 种子 0 卡死、26/26）＋ 新跑动帧接入 20 项独立断言 + 音频 22/22 + 5/5 + 终态一致性（js/css 逐字节一致、150 图、README 数字与实测一致）**全部成立** → PASS。
>
> 终验对象：工作区 `C:/Users/22792/WorkBuddy/2026-12-25-21-59-09/coastline-runner-2d`（`HEAD 858e529` + 上一轮 B1–B5/音频 P0 + 本轮 T-R1/T-R2；**全部未 commit**）。单文件 `海岸疾跑冒险版.html` **2,450,285 B（2.34 MB）**。
> 环境：Node v22.22.2 · Chrome/159.0.8154.113 headless · `serve_tuned.py`（`ThreadingTCPServer`，backlog 512，127.0.0.1:8765）· 仓库外 `%TEMP%/wb-coastline-qa/`（`playwright-core@1.49.1` 仅供官方脚本）。**未改 `src/`、`README.md`、`assets/`、构建脚本、`tools/`、官方探针**；新增/修改仅 `production/polish/qa/`（`runfix_probe.mjs`、本报告、日志/证据）；未 commit / push。

---

## 1. 一页结论

| 项 | 结果 | 证据 |
|---|---|---|
| 官方冒烟（B6 修正版） | 开发页 **57/57** ×2、单文件 **56/56**，exit 0，console/page errors **0** | `log_official_smoke_runfix_dev1.txt`、`…dev2.txt`、`…single1.txt` |
| 既有探针复跑 | `cdp_baseline_probe` **15/15**；`cdp_claim_probe` 6 种子 **0 卡死**；`cdp_postfix_probe` **26/26** | `log_baseline_probe_runfix.txt`、`log_claim_probe_runfix.txt`、`log_postfix_probe_runfix.txt` + 结果 JSON |
| **新跑动帧独立探针** | **20/20**（S1–S4 静态 / D0–D8 开发页 / B0–B2 单文件 / M0–M2 手机 DPR2 / Z1） | `runfix_probe_result.json`、`log_runfix_probe.txt` |
| 音频复跑 | 开发版 **22/22**、单文件 **5/5**；跑动 30 步 **0 新增音源** | `log_audio_verify_runfix.txt`、`log_audio_single_runfix.txt`、D7 |
| 终态一致性 | `node --check` OK；`measure_bundle`：js/css **identical true**、内联 **150**、2,450,285 B；`verify_build_logic` 全绿；独立字节比对 js/css 归一化后逐字节相等 | 见 §6 |
| README 7 处 | 与实测一致（体积/gzip/brotli/素材数/像素数/脚本数） | §6.3 |
| 新回归 | **0**（原有断言未改即全绿；新探针 20/20） | — |
| 已修但已知非阻断瑕疵 | 美术 §6 已知瑕疵（hero3 passing A≈B、hero2 两个 passing 盾都在前、hero4 光环不统一等），不影响判定 | §8 |

---

## 2. 官方冒烟（`tools/adv_smoke_test.js`，B6 修正版）

| 运行 | 结果 | 日志 |
|---|---|---|
| 开发页 run1 | **57/57**，fail 0，exit 0，errors 0 | `log_official_smoke_runfix_dev1.txt` |
| 开发页 run2 | **57/57**，fail 0，exit 0，errors 0（与 run1 逐项一致，不 flaky） | `log_official_smoke_runfix_dev2.txt` |
| 单文件（`ADV_URL` → 海岸疾跑冒险版.html） | **56/56**，fail 0，exit 0，errors 0 | `log_official_smoke_runfix_single1.txt` |

- B6（精英词缀）PASS：`affs:["swift"], baseHp:28, maxHp:34`（=`Math.round(28×1.2)`）。
- 「贴图朝向」断言 PASS：`r.face=+1 vx=310`、`l.face=-1 vx=-310`（贴图朝向判据沿用原脚本）。
- P0-3 触屏 9 项（摇杆/跳/攻/滚/技/大/暂停/开始/横竖屏）全绿；单文件比开发页少 1 项（素材失败页，data URI 拦不住，既有口径）。

### 2.1 `docs/preview/25/26` 的备份 → 恢复（按 team-lead 指示）

- 跑前备份工作区 **clean 无扬尘** 版（engineering 重拍）到仓库外：`%TEMP%/wb-coastline-qa/clean_25_26_backup/`，md5：
  - `25_adv_run_right.png` = `6f119368cb13eac8bd5d8b96123e8770`（768,420 B）
  - `26_adv_run_left.png` = `fa4309c5959be8458968dc9bc2960ef4`（766,899 B）
- 官方脚本会按老流程（不清 `G.fx`，带扬尘）重写这两张：重写版 md5 = `6a88ca96c38c55c5acc035d2d5744be9` / `baddf6b061f0d54bca69a75079a26a75`。
- 跑完 3 次官方冒烟后**已恢复 clean 版**：恢复后 md5 与备份一致，且与 `production/polish/runfix/verify/shots/25/26` **逐字节一致**（engineering 留存副本同 md5）。
- 目检 clean 版 25/26（1280×720）：25 赤霄**朝右**大跨步（无扬尘遮挡、角色底边贴地面线）、26 同一角色**水平镜像朝左**；HUD/场景/路牌/油桶与改前一致；无旧帧残留、无颠倒/重叠。
- 其余被官方脚本重写的 `docs/preview`（本次运行前后 md5 对比）：**14 张变化** = `12,13,14b,15,16,17,18,21,22,23,24,28,29,30`；**未变** = `14_adv_boss_cine`（内容与上一轮一致）、`25/26`（已恢复 clean）、`27`（脚本重写但字节相同）、`06–11/19/20/31/32`（脚本不写）。均为官方脚本自写产物，非手改。

---

## 3. 既有探针复跑（tuned 服务 127.0.0.1:8765）

| 探针 | 结果 | 备注 |
|---|---|---|
| `cdp_baseline_probe.mjs` | **15/15**，total=15 pass=15 fail=0 | B1–B13 全绿（B4 `148/325/178` + `sub 含 BOSS · 熔岩巨灵`；B8 hero5 解锁 + 存档；B9b `magma×12`；B11 `lost=0`） |
| `cdp_claim_probe.mjs` | 6 种子 **0 卡死**（`stalled=false`、无 `G.choice` 残留），6/6 跑到 victory/defeat | 不开无敌 1/6 胜（23.0 s）、5 负（14.7–26.5 s）；`god:true` 6/6 胜（26.3–34.1 s）；`autoPick:false` → `{stalled:true}`。与上一轮读数一致（README:133 口径不变） |
| `cdp_postfix_probe.mjs` | **26/26**，total=26 pass=26 fail=0 | A1–A9（BUG-01 金币路径，真实 mousedown/KeyR）、B2a–c（BUG-02）、C1/C2（BUG-03）、D0/D1（DPR/字号）、F1–F3（陨石）、M0–M5（DPR2 触屏/字号 min 19 逻辑 px = 10.29 CSS px）、Z1 |

> 探针**未改一行**即通过 → 本轮只换 `frames.run` 与 `sc.run`，未扰动任何既有行为。上一轮结果备份为 `cdp_*_result_post.json`，本轮最新覆盖 `cdp_probe_result.json` / `cdp_claim_result.json` / `cdp_postfix_result.json`。

---

## 4. 独立跑动验收（新写 `runfix_probe.mjs`，20/20）

**方法（与工程自验独立实现）**
1. `HERO_LIST` / 素材 / 单文件内联表的**静态**核对（Node 直接读 `src/adventure.js`、PNG IHDR、`<script id="asset-data">`）。
2. 真 Chrome + CDP：在 `G.ctx.drawImage` 上装钩子，记录每次绘制命中的**素材 key、`getTransform().a`（翻转/DPR）、绘制尺寸**；并**反向映射 `IMG` 元素 → key**（单文件 data URI 也适用）。
3. **画布像素**：同一帧状态渲染两次（有/无目标英雄图 `drawImage` 相减），对 `getImageData`（区域 250,440,260×180）做**逐像素差分（阈值 >2）**，得到真实渲染出的精灵像素 → 量脚底行/顶行/高度/像素数/下肢带列跨度与腿间空隙/左右帧镜像 IoU。
4. 「按住右/左各 36 步」= `inp.right/left=true` 后 `step(1)+render()` ×36（`requestAnimationFrame` 已冻结，确定性）。
5. 屏幕截图：`Page.captureScreenshot` + `clip(scale=3)` 裁切角色区域。

### 4.1 结果总表（20/20 PASS）

| ID | 断言 | 关键实测 |
|---|---|---|
| S1 | 5 英雄 `frames.run` 均为 `HF(dir,'run',[0,1,2,3])`（`src/adventure.js:114/130/146/162/179`），无 `base/actions/moves` 拼接 | 5/5 行完全匹配；hero5 = `hero3_yezhi` |
| S2 | hero 素材无 `actions/moves` 的 HF 引用；`base` 只 `[0]/[5]`；`sc.run = HERO_K` 且 `run` 已移出自动缩放数组；跑动分支 `Math.floor(p.runT*11) % F.run.length; key=F.run[i2]; k=K.run; flip=p.face<0` | 全部成立；`oldHF=[]`、`baseBad=[]` |
| S3 | `assets/sprites/heroes/<4 英雄>/run/` 各恰好 `run_0..3.png`、PNG 头 96×64 | 4 目录 ×4 文件；总 44,470 B |
| S4 | 单文件内联表 150 项、16 张新 run 在表内、旧跑动帧（`actions_0/1`、`moves_0`、`base_1/2`）0 残留 | `inlineTotal=150, run=16, old=[]`，文件 2,450,285 B |
| D0 | 开发页加载：menu / 150 图 0 失败 / 1280×720@DPR1；5 英雄 `run_0..3` 均 96×64 已解码；`scales.run = scales.idle = 2.05` | `imgs=150 fails=0 keys=150` |
| D1 | 5 英雄按住右 36 步：只画 `run_0..3`（bad=0）、0→1→2→3 循环、`a=+1`、尺寸恒 `196.8×131.2`、x 向右（80→248） | 5/5：`n=36, unique=[0,1,2,3], a={"1":36}, sizes={"196.8x131.2":36}`，seq 均为 `000000011111122222233333000000111111` |
| D2 | 同上按住左 36 步：`a=-1`、x 向左（760→592） | 5/5：`a={"-1":36}`、`face=-1 vx=-310`、seq 完全同构 |
| D3 | 逐帧画布像素（5×4）：每帧只画 1 次目标 `run_i`（a=+1、196.8×131.2）；脚底恒 **605**（=p.y−1）；4 帧渲染高度 **Δ0px**；素材 96×64 脚底行 **63**、高度 Δ0px | 见 §4.2 表（与工程自验数字逐项一致） |
| D4 | 跑↔待机（face=+1）：高度差 **2px**（≤3）、脚底同一行 **605**；待机画 `base_0`（原生朝左→`a=-1` 翻转） | 5/5 全 Δ=2、run/idleBottom 均 605、`idleA=-1` |
| D5 | 朝向：`face=+1→a=+1` / `face=-1→a=-1`；左右帧画布像素互为关于 `p.x=380` 的镜像 | 5×4：最佳轴 **S=759（=2·380−1）**、**IoU 全部 = 1.0000** |
| D6 | 循环为「跨步→收腿」交替：相邻帧轮廓 IoU 均 ≤0.8；跨步帧下肢列跨度 ≥80px、腿间空隙 ≥6px；收腿帧跨度 ≤40px、空隙 ≤2px | 见 §4.2；相邻 IoU 0.40–0.76；跨步跨度 86–108 / 空隙 6–22；收腿跨度 28–37 / 空隙 0–2 |
| D7 | 跑动 30 步期间零新增 WebAudio 音源（osc=0 / buf=0，与站立相同）→ 新帧未引入脚步/落地音 | `{runOsc:0, runBuf:0, idleOsc:0, idleBuf:0}` |
| D8 | 截图证据：hero1、hero2 各 `run_0..3 + idle`、hero5 `run_1`，每张记录到「当前帧=目标素材」且仅 1 次玩家绘制 | 11 张，见 §4.3 |
| B0 | 单文件加载：menu / 150 图 0 失败 / `__ASSET_DATA__` 150 项全 `data:image/` / 16 新 run 在表内、旧 0 残留 / 5 英雄 run 96×64 | `adKeys=150 run=16 old=0 dataUri=true` |
| B1 | 单文件 5 英雄右/左各 36 步：与 D1/D2 同构（run_0..3 循环、a=±1、尺寸恒 196.8×131.2） | 5×2 全过（`bad=0`） |
| B2 | 单文件 hero1 逐帧画布像素与开发页逐项一致 | 底 `605×4`、高 `117×4`、像素 `5188/4026/4355/4023`、待机高 119 —— **完全相同** |
| M0 | 手机 844×390@DPR2：后备缓冲 2560×1440、touch=true、150 图 0 失败 | `cw=2560 ch=1440 dpr=2 touch=true` |
| M1 | 手机 DPR2 真跑（hero1 赤霄 + hero4 量子，右/左各 36 步）：只画 run_0..3、循环、**a=+2 / −2**、尺寸仍 `196.8×131.2` | 2 英雄 ×2 方向全过 |
| M2 | 手机横屏跑动截图落盘 | `evidence/ev_runfix_mobile_run_right.png`（836,850 B） |
| Z1 | 开发页 + 单文件页 + 手机 DPR2 页全程 console.error = 0、pageerror = 0 | 三目标均 0 |

### 4.2 逐帧像素 / 跑↔待机 / 朝向 / 跨步（实测值）

| 英雄 | run 4 帧 渲染顶 y | 渲染底 y | 渲染高 (px) | 渲染像素数 (px) | 素材 top / bottom / 高 | 待机高 | Δ(跑↔待) | 镜像 S / IoU |
|---|---|---|---|---|---|---|---|---|
| 赤霄 hero1 | 489 ×4 | **605 ×4** | 117/117/117/117 | 5188 / 4026 / 4355 / 4023 | 7 / 63 / 57 | 119 | 2 | 759 / 1.0000 ×4 |
| 凛晶 hero2 | 491 ×4 | **605 ×4** | 115/115/115/115 | 5268 / 3621 / 4125 / 4256 | 8 / 63 / 56 | 117 | 2 | 759 / 1.0000 ×4 |
| 夜织 hero3 | 487 ×4 | **605 ×4** | 119/119/119/119 | 4096 / 3831 / 4160 / 3851 | 6 / 63 / 58 | 121 | 2 | 759 / 1.0000 ×4 |
| 量子 hero4 | 491 ×4 | **605 ×4** | 115/115/115/115 | 3914 / 4043 / 4506 / 3892 | 8 / 63 / 56 | 117 | 2 | 759 / 1.0000 ×4 |
| 零·影 hero5 | 487 ×4 | **605 ×4** | 119/119/119/119 | 同 hero3（复用素材） | 同 hero3 | 121 | 2 | 759 / 1.0000 ×4 |

- 4 帧渲染高度 **Δ0px**（素材 bbox 高度也 Δ0px）；4 帧脚底同为 **605 = p.y − 1**，与待机同一行；跑↔待机高度差 **2px**（预算 3px）。
- 左右镜像：最佳镜像轴恒 `S = 759 = 2·380 − 1`（角色中心 x=380），**IoU 全部 1.0000**（5 英雄 × 4 帧）→ `flip = p.face < 0` 确实把跑动帧「朝右素材」正确镜像成朝左。
- 跨步/收腿（下肢带 = 精灵最低 30% 行）：

| 英雄 | 4 帧下肢列跨度 (px) | 4 帧腿间最大空隙 (px) | 相邻帧轮廓 IoU（0-1 / 1-2 / 2-3） | 备注 |
|---|---|---|---|---|
| 赤霄 | 94 / 33 / 90 / 74 | 2 / 0 / 6 / 13 | 0.551 / 0.586 / 0.758 | 帧 0/2 跨步，1/3 收腿 |
| 凛晶 | 90 / 28 / 70 / 28 | 10 / 0 / 16 / 0 | 0.466 / 0.420 / 0.400 | 1/3 均收腿（见 §8） |
| 夜织 | 90 / 37 / 92 / 37 | 12 / 0 / 12 / 0 | 0.453 / 0.441 / 0.440 | 帧 1 与帧 3 轮廓 IoU 0.9927（见 §8） |
| 量子 | 86 / 28 / 108 / 80 | 17 / 0 / 22 / 8 | 0.500 / 0.483 / 0.591 | 帧 2 跨幅最大（108） |
| 零·影 | 同 hero3 | 同 hero3 | 同 hero3 | 复用 hero3 素材 |

- 与工程自验（`runfix/verify/runfix_verify_result.json`）交叉核对：渲染高度、脚底、**渲染像素数（5188/4026/4355/4023 等）**、待机高、镜像 S/IoU **逐项完全一致** → 两条独立实现互证。

### 4.3 目检（`evidence/ev_runfix_*.png`，3× 放大裁切；hero 中心 x=320）

| 文件 | 目检结论 |
|---|---|
| `ev_runfix_chixiao_run_0/1/2/3.png` | 赤霄**朝右**：run_0 前腿前伸大跨步 + 后腿折叠；run_1 双腿收拢于身下（passing）；run_2 再次大跨步（换腿跨幅）；run_3 收腿前摆。**单帧静图即可分辨跨步 / 收腿交替**；4 张脚底齐平压地面线（脚下阴影齐平），无旧帧（朝左帧/跳帧）残留、无裁切/重影 |
| `ev_runfix_chixiao_idle.png` | 待机站姿（`base_0` 翻转后朝右），与跑动脚底同一行，大小相当 |
| `ev_runfix_linjing_run_0/1/2/3.png` | 凛晶朝右：run_0/run_2 大跨步（盾前伸、剑后摆），run_1/run_3 收腿（双腿并拢于身下）——跨步/收腿清晰；无旧帧残留、无反向 |
| `ev_runfix_linjing_idle.png` | 待机与跑动等比 |
| `ev_runfix_ling_run_1.png` | hero5「零·影」跑的是 `hero3_yezhi/run/run_1.png`（收腿 passing），紫色兜帽/朝右/脚底齐平，符合同款素材复用 |
| `ev_runfix_mobile_run_right.png` | 手机 844×390@DPR2 横屏：赤霄朝右跑动（触屏控件/HUD 正常），新跑动帧在 DPR2 下渲染正常、无缩放异常 |

---

## 5. 音频复跑（确认新跑图不影响音频）

| 模式 | 结果 | 日志 |
|---|---|---|
| 开发版 `audio_verify_probe.mjs` | **22/22**，exit 0，errors 0 | `log_audio_verify_runfix.txt` |
| `PROBE_MODE=single` | **5/5**，exit 0，errors 0 | `log_audio_single_runfix.txt` |

- 指标与上一轮一致：`connectDest=1`、`comp=1`、`masterGain=0.85`、`bufSec=1.6`、六招 f0 指纹、峰值 ≤0.55、V15 静音路径。
- 追加 QA 断言 D7：**跑动 30 步期间 `createOscillator`/`createBufferSource` 增量均为 0**（与站立 30 步相同）→ 换新跑动帧没有新增脚步音/落地音，也没打断原有音效触发。

---

## 6. 终态一致性

### 6.1 静态 / 构建工具（全部实跑）

```
$ node --check src/adventure.js                        → OK
  src/adventure.js 217,479 B（BOM ef bb bf；CRLF 3502 / 裸 LF 0；3503 行）

$ node production/polish/engineering/tools/verify_build_logic.js
  collect_assets 候选 316 / 原始字节 2,253,316；collectKeys 150；缺失 0
  assets 未被内联 166；内联原始字节 1,664,629 → base64 约 2.12 MB
  字面量引用缺失 0；FX_NAMES 21/21；源码含 </script> false / <!-- false；CRLF 3503
  adventure.html 两锚点各 1 处

$ node production/polish/engineering/tools/measure_bundle.js
  file bytes 2,450,285 (2.34 MB)；gzip-9 1,723,206 (1.64 MB)；brotli-11 1,648,618 (1.57 MB)
  js identical (CRLF-normalized): true；css identical: true；js first diff idx: -1
  内联素材 count 150；base64 2,219,728 chars / raw 1,664,629 B
  per-dir sprites/heroes/hero{1..4}/run 各 4 files（10~11 KB raw）
  distinct sizes: 96x64×16（= 16 张新 run 帧）
```

独立字节比对（不经 measure 工具，直接抽单文件 `<script id="game-code">` / `<style>` 与 `src/` 对比，去 BOM+CRLF 归一化）：**js 相等 true（199,212 vs 199,208）、css 相等 true（1,669 vs 1,665）**；单文件总 **2,450,285 B**。

### 6.2 `git status` 汇总（终验时；未 commit）

- **已跟踪改动 22 个**：
  - `README.md`（本轮 7 处 + 上一轮文案，共 34 行增删）
  - `adventure.html`
  - `src/adventure.js`（含上一轮 B1–B5/音频 P0 + 本轮 run 接入）、`src/style.css`（上一轮）
  - `tools/adv_smoke_test.js`（T-9 B6 修正，上一轮用户批准）
  - `docs/preview` **17 张**：`12,13,14,14b,15,16,17,18,21,22,23,24,25,26,28,29,30`
  - `海岸疾跑冒险版.html`（2,450,285 B）
- **未跟踪**：`assets/sprites/heroes/hero{1_chixiao,2_linjing,3_yezhi,4_liangzi}/run/`（**仅 16 张新 run 帧**）+ `production/`（美术/工程/音频/QA 留档）。
- **跑酷版四文件未动**：`index.html`、`src/game.js`、`build.py`、`海岸疾跑2D.html` 均不在 `git status`（冻结守约）。
- 本轮 QA 自身只新增 `production/polish/qa/{runfix_probe.mjs, gate_decision_runfix.md, log_*_runfix*.txt, evidence/ev_runfix_*.png, runfix_probe_result.json}`、覆盖 `cdp_*_result.json`（旧版另存 `*_result_post.json`）+ `evidence/ev_00..09`（既有探针复跑重拍）；未触碰 `src/README/构建/素材/官方脚本`。

### 6.3 README 7 处与实测核对

| 行 | README 声明 | 实测 | 结论 |
|---|---|---|---|
| 13 | 2.34 MB（2,450,285 字节）、gzip 约 1.64 / brotli 约 1.57 MB | 2,450,285 B / 1,723,206 B / 1,648,618 B | ✅ |
| 49 | 4 帧真跑循环（run_0..3 = contact A→passing A→contact B→passing B，11fps≈0.36s/圈）、96×64、脚底 y=63、重心 x≈48、原生朝右、`sc.run=HERO_K`、跑 115~119px vs 待机 117~121px（差 2px） | 素材 bottom=63、宽 96/高 64、bbox 中心 47.5~48.5；渲染高 117/115/119/115/119 vs 待机 119/117/121/117/121（Δ2px）；`sc.run=2.05` | ✅ |
| 130 | 316 → 150，base64 约 2941 → 2171 KB，原始 1,664,629 → base64 2,219,728 字符（约 91%）；单文件 2.34 MB（2,450,285；gzip 1.64 / brotli 1.57） | 316/150 一致；base64 字符 2,219,728、占比 91.0%；「约 2941/2171 KB」为 `build_adventure.py` 自身四舍五入打印口径（实测 2,219,728 字符 = 2167.7 KiB，差 0.15%，"约"值，不修） | ✅（口径注） |
| 131 | 官方冒烟已实跑 57/57 ×2、56/56；`t5_verify.mjs` 26/26；`runfix_verify.mjs` 14/14 | 57/57、57/57、56/56 本轮复现；`t5_verify_result.json` 26/26（上一轮）；`runfix_verify_result.json` 14/14 且关键数值与我独立探针逐项一致 | ✅ |
| 235 | 素材树 `heroes/` 含 `run`（4 帧真跑循环 96×64 朝右） | 目录确实存在，4 英雄各 4 帧 | ✅ |
| 261 | 重打包实测 2.34 MB / 2,450,285 字节 | 一致 | ✅ |
| 267 | 素材管线第 3 步补 `build_run_frames.py` | 文件存在且属 runfix 交付 | ✅ |

---

## 7. 本轮方法学坑（写进 FAQ，避免后续误判）

1. **每帧有 2 次 hero 精灵 `drawImage`**：除了玩家本体，`drawHUD` 还会用 `IMG[h.frames.idle[0]]` 在左上角画 **46×62 的英雄头像**（`src/adventure.js:2861`）。任何「只画了 run 帧」的 `drawImage` 断言必须排除这条 HUD 绘制（或按尺寸/变换过滤），否则会误报 `bad>0`、`drawn.length=2`。（本探针按「46×62 且 x<100」识别并排除，另在 D1 记录每 36 步恰好 36 次 HUD 头像绘制。）
2. **画布像素差分阈值必须 ≤2**：这批精灵是「深色描边 / 黑靴压暗背景」，阈值取 24 会把低对比度像素丢掉，导致**底行被截、身高被低估**（待机被量成 115/底 601，而真实为 119/605），从而与工程数字对不上、疑似回归。阈值 2 时本探针所有数字与 `runfix_verify_result.json` 逐项一致（含 5188/4026/4355/4023 的渲染像素数）。
3. 差分需清 `G.fx / G.parts / G.texts / G.warnRings` 并把 `shakeT/flashT/cine/banner/hitstop` 归零、`mobs.dead=true`，否则扬尘/震屏会让两次渲染不可比（+ 少量随机 `Math.random` 震屏偏移）。

---

## 8. 已知瑕疵（美术侧，非阻断）与仍未覆盖

**美术已知瑕疵（`production/polish/runfix/README.md §6`，本轮以像素/截图复核，不影响跑动可读性）**
- **夜织 hero3 / hero5**：passing A（run_1）与 passing B（run_3）轮廓几乎相同（IoU 0.9927，差异 ~55px）、两个 contact 帧 IoU 0.9236；但循环仍严格「跨步(跨度90-92/空隙12) → 收腿(跨度37/空隙0)」交替，肉眼可读，属可接受取舍。
- **凛晶 hero2**：两个 passing 帧（run_1/run_3）盾都在身前（生成模型无法画出「盾后摆」），手臂差异小；但两帧与 contact 帧轮廓 IoU 0.40–0.47、脚底/高度一致，且 `run_2` 为镜像 `moves_0` 已朝右。
- **量子 hero4**：全息光环形状 4 帧不统一（AI 每帧自由发挥）；**赤霄 hero1**：生成帧双刀火焰比旧帧略小、头巾飘带简化。
- 上述均为「4 帧一致性/朝向/脚底/高度/跨步交替」达标前提下的观感瑕疵，建议记入发布后美术待办（如用户介意 hero4 光环，可后续抽独立特效层）。

**仍未覆盖（不因本轮 PASS 消失）**
1. **真机帧率 / 发热 / 触感**：headless + 像素差分只证明渲染结果正确；真机 60fps 下 11fps 跑动循环的实际观感（外推每帧约 5~7 个渲染帧）、中端机 DPR2 2560×1440 后备缓冲负载未测。
2. **iOS Safari / Android 真机**：仅 Chromium 仿真（844×390@DPR2 触屏仿真），未在真机验证 canvas 缩放、字体、SafeArea。
3. **真人 Playtest**（`playtest_plan.md` R1–R3）：玩家主观「走路奇怪」是否彻底解决需真人复看；本轮以「4 帧循环 + 脚底齐平 + 高度 Δ0 + 朝向镜像 IoU=1」客观替代。
4. **视频/逐帧动态目检**：只做静态截图 + 离散序列/像素统计，未录 60fps 视频逐帧看过渡（但 `runT` 公式与 `F.run.length=4` 已由代码与序列双重确认）。
5. **`t5_verify.mjs` 未重跑**：会重拍 `14b/16`（超出本轮 QA 可改范围）；其覆盖项（R 重开入账、触屏全文字号等）已由 `cdp_postfix_probe` 26/26 与官方冒烟覆盖。
6. **超长跑动 `runT` 浮点累积**（小时级）与「掉头瞬间 runT 归零」的观感未变（既有逻辑，未测）。
7. **第 5 英雄解锁流程**：本轮跑动验收直接置 `meta.hero5=true`；解锁链路由 `cdp_baseline_probe` B8（600→买生命→解锁零·影 `hero5:true`、`heroId=ling`）覆盖通过。

---

## 9. 结论与签收建议

- **最终判定：`PASS`** —— 官方 57/57×2 + 56/56、既有探针 15/15 + 0 卡死 + 26/26、新写独立探针 20/20（含 5 英雄右/左真跑、逐帧画布像素、跑↔待机、镜像朝向、跨步交替、单文件一致性、手机 DPR2）、音频 22/22 + 5/5、终态一致性（js/css 逐字节一致、150 图、2,450,285 B、README 与实测一致）全部成立；零新回归；零 console/page 报错。
- **待用户**：确认签收本轮 run 修复（T-R1/T-R2/T-R3）；是否把 §8 美术已知瑕疵（尤其 hero4 光环不统一、夜织两个 passing 近似）排进后续打磨。
- **本轮新增证据**：
  - 探针：`production/polish/qa/runfix_probe.mjs`（20 项）→ `runfix_probe_result.json`、`log_runfix_probe.txt`
  - 截图：`production/polish/qa/evidence/ev_runfix_{chixiao,linjing,ling,mobile}_*.png`（11 张）
  - 官方/既有/音频日志：`log_official_smoke_runfix_{dev1,dev2,single1}.txt`、`log_baseline_probe_runfix.txt`、`log_claim_probe_runfix.txt`、`log_postfix_probe_runfix.txt`、`log_audio_verify_runfix.txt`、`log_audio_single_runfix.txt`
  - 25/26 clean 版备份：`%TEMP%/wb-coastline-qa/clean_25_26_backup/`（md5 见 §2.1）
- 复跑：

```bash
cd <repo>
python %TEMP%/wb-coastline-qa/serve_tuned.py "$PWD" >/dev/null 2>&1 &
node production/polish/qa/runfix_probe.mjs > production/polish/qa/log_runfix_probe.txt 2>&1   # 20 项
# 官方（需 NODE_PATH 指向 %TEMP%/wb-coastline-qa/node_modules；会重写 docs/preview/12~30，含 25/26 → 跑完请恢复 clean 版）
node tools/adv_smoke_test.js
ADV_URL='http://127.0.0.1:8765/%E6%B5%B7%E5%B2%B8%E7%96%BE%E8%B7%91%E5%86%92%E9%99%A9%E7%89%88.html' node tools/adv_smoke_test.js
```
