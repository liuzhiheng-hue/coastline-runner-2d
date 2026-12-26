# T-5 修复报告 · Phase 6 阻断项（BUG-01 / 02 / 03 · B4 · B5 · BUG-04 · BUG-08 · README&重打包）

- 角色：程基岩（engineering-lead） · 任务：T-5（team-lead 委派，用户已批准开工）
- 仓库：`C:/Users/22792/WorkBuddy/2026-12-25-21-59-09/coastline-runner-2d`（main 工作区直接改，**未 commit / 未 push**）
- 改动文件（仅授权范围）：
  - `src/adventure.js`（CRLF+BOM 保留，3440 行——T-8 后；`node --check` 通过）
  - `src/style.css`（+1 行注释，CRLF 80 行）
  - `adventure.html`（viewport 1 行，CRLF 22 行）
  - `README.md`（BOM+CRLF 288 行）
  - `docs/preview/14b_adv_boss_banner.png`（重拍，1280×720）
  - `docs/preview/16_adv_pause.png`（重拍，1280×720；暂停面板新文案「退出 / 重开都会把本局 N 枚金币存入工坊（不计失败）」）
  - `docs/preview/22_adv_mobile_landscape.png` / `23_adv_mobile_joystick.png` / `24_adv_mobile_pause.png`（触屏 UI 改版后的新证据图，1688×780；24 随 R 修复文案重拍）
  - `海岸疾跑冒险版.html`（`python build_adventure.py` 重生成）
  - 新增（本报告与自验工具）：`production/polish/engineering/fix_report.md`、`tools/t5_verify.mjs`、`tools/t5_verify_result.json`、`tools/t5_shots/*.png`
- **未改**：`src/game.js`、`build.py`、`index.html`、`海岸疾跑2D.html`（跑酷版冻结，`git status` 可证）
- 自验：`node production/polish/engineering/tools/t5_verify.mjs` → **26/26 PASS（T-5 原 18 项 + 主理人裁决的追加 R 修复 6 项 + 16 暂停图重拍 1 项 + T-8 HUD 字号扫描 M3 1 项），三页面（桌面 / 手机 844×390@DPR2 / 单文件版）console.error=0、pageerror=0**（结果 `tools/t5_verify_result.json`；R 修复见 §六；T-8 见 §七）
- 环境说明：本机无 `playwright`，**官方 `tools/adv_smoke_test.js` 57 项未实跑**；用自带零依赖 CDP 探针（本机 Chrome 159）代替，测的是真浏览器 + 真 rAF 冻结后的确定性 `step/render`。静态服务已按主理人/QA 要求改为 `ThreadingHTTPServer` + `request_queue_size = 1024`（`tools/t5_verify.mjs:22-33`），不再用 `python -m http.server`（默认 backlog=5 会偶发 ERR_CONNECTION_REFUSED 假红）。
- 行号说明：§一/§二 的行号是 T-5 首次落盘时的快照；**主理人裁决的追加 R 修复（§六）又在 `src/adventure.js` 增删了若干行**，最新行号以 §六 表 + 锚点漂移清单为准（`src/adventure.js` 现 3434 行，HEAD 3375 行）。

---

## 一、总表（T-5 必做项 1–8）

| # | 项 | 结果 | 位置（file:line，当前 HEAD 工作区） | 自验证据 |
|---|---|---|---|---|
| 1 | BUG-01 中途退出丢金币 | ✅ | `src/adventure.js:1649-1653`（goMenu）、`:3138`（暂停提示）、`:1999`（练习退出顺序） | T1 / T1b / S1 |
| 2 | BUG-02 skip+autoplay 卡三选一 | ✅ | `src/adventure.js:3330-3352`（skip）、`README.md:133` | T2 / T2b / S1 |
| 3 | BUG-03 Boss 出场大字死代码（+BUG-15 飘字） | ✅ | `src/adventure.js:3157-3158`（drawBanner）、`:1165`（清 G.banner）、`:1170-1171`（删暗红飘字） | T3 / T3b / S1 + 重拍 14b |
| 4 | B4 触屏三选一软锁 | ✅ | `src/adventure.js:1832-1833`（pointerdown 卡片优先）、`:3124-3125`（触屏文案「点击选择」）、`:3111` | T6 / M1 |
| 5 | B5 手机可读性（ts ×1.35 + DPR cap2 + viewport） | ✅ | `src/adventure.js:56-58, 3408-3413, 3178, 3234` + 全文 `ts()` 应用（见 §五）；`adventure.html:5`；`src/style.css:28` | M0 / M1 + 6 张手机截图目检 |
| 6 | BUG-04 pick() 走种子 rng（+删重复 rand） | ✅ | `src/adventure.js:62-64` | T4 |
| 7 | BUG-08 陨石预警 r=70 + 「该跳了」信号 | ✅ | `src/adventure.js:1262-1263, 1387-1389, 2621-2624, 2634-2640` | T5 |
| 8 | 重打包 + README 同步 | ✅ | `海岸疾跑冒险版.html`（2,428,876 B / 2.32 MB）、`README.md:13,65-66,75,124,129-133,256-261,269,287` | S0 / S1 / S2 + `verify_build_logic.js` / `measure_bundle.js` |

---

## 二、逐项：修法 / 行号 / 自验

### 1. BUG-01 中途退出丢金币（P1）

- **`src/adventure.js:1649-1653` `goMenu()`**：进入清场前，若 `G.state === 'play' && !G.train && G.meta && G.coinCount > 0` → `settleMeta(false); G.coinCount = 0;`。
  - `settleMeta(false)` 只做 `G.meta.coins += G.coinCount; saveState();`（`:1948-1952`），**不改 `G.state` / `G.grade` / `G.best`** → 不计失败、不影响评级与最高分。
  - 暂停态按 Esc / 暂停面板「返回主菜单」→ `handlePauseInput → goMenu()`（`G.state` 仍是 `'play'`）走同一分支；`victory / defeat` 态菜单按钮调 `goMenu()` 时 `G.state !== 'play'` → 不会与已结算金币重复入账；`G.coinCount` 事后清零 → 连续进出不双计。
- **`src/adventure.js:1999`**：练习房按 T 退出改为 `goMenu(); G.train = false;`（原来先清 `G.train` 再 `goMenu`，会被新逻辑当普通局把练习金币入账；现在 `goMenu` 内 `!G.train` 为假 → 练习局仍不入账）。
- **`src/adventure.js:3138`** 暂停面板新增一行（按钮下方 y=580）：`退出将把本局 N 枚金币存入工坊（不计失败）`（`G.coinCount === 0` 时显示「返回菜单不计失败」）；`:3133` 触屏/桌面提示语分行，`:3134-3136` 触屏按钮去掉 `(P)/(R)/(Esc)` 键名。
- **自验（T1）**：`meta.coins=0 → start → coinCount=18 → a.menu() → meta.coins=18、coinCount=0、state=menu、localStorage.coast_adv_v1.meta.coins=18`；再 `start → menu` 一次 → 仍为 18（不双计）。**S1** 在单文件版内复验 `metaAfter=18`。
- **未验证**：真实设备上「暂停→Esc/按钮→菜单」的完整 UI 路径未用真触摸/按键事件跑（探针直接调 `a.menu()`，与按钮最终调用的就是同一函数）；暂停面板文案未做像素级 OCR 断言（只做了截图目检 `tools/t5_shots/mobile_pause.png`）。

### 2. BUG-02 `skip()+autoplay` 卡死三选一（P1）

- **`src/adventure.js:3330-3352` `skip()`**：
  ```
  autoPick = opt.autoPick != null ? !!opt.autoPick : !!opt.autoplay
  循环内：if (G.choice && G.state === 'play') {
     if (!autoPick) { res.stalled = true; break; }
     pickUpgrade(opt.pick != null ? clamp(opt.pick|0, 0, len-1) : Math.floor(rng() * len));
     res.picked++; continue;      // 本帧不再 update，下一帧继续推进
  }
  返回 { stalled, picked }
  ```
  选卡用 `rng()`（种子可复现，天然与 `?seed=` 联动）；`opt.pick` 可指定索引；`autoPick:false` 时不再空转 60s，直接提前返回 `stalled:true` 供调用方断言。
- **自验（T2）**：与 QA `cdp_claim_probe.mjs` 完全相同的 6 个种子（`3000 + 13i`）、同样 `skip(60,{autoplay:true})`、不开无敌 → **6/6 `victory`，`choiceOpen=0`，runT 26.6–34.0s，各 picked=1**（旧行为 6/6 卡三选一）。**T2b**：预设 `G.choice` 后 `skip(5,{autoPick:false})` → `{stalled:true}`，卡片仍在。**S1**：单文件内 seed 3000 → `victory`。
- **README:133** 已改为实测口径：「`skip(60,{autoplay:true})` 遇三选一会自动抽一张卡继续（`opt.autoPick` 默认随 `autoplay` 开启，`autoPick:false` 时提前返回 `{stalled:true}`）；实测种子 3000+13i（i=0..5）6 局不开无敌 6/6 在 60s 内打通第一张图（26.6~34.0s，各抽 1 张卡）」。
- **未验证**：不同英雄 / 地图 2、3 的自动演示通关率（只测了 README 声称的「第一张图」；不改变通关率承诺）。

### 3. BUG-03 Boss 出场大字死代码（P2）+ BUG-15 暗红飘字

- **`src/adventure.js:3157-3158` `drawBanner()`**：条件 `if (G.state === 'cine' && G.cine)` → **`if (G.cine)`**（状态机没有 `'cine'` 态，演出期间 `G.state` 仍是 `'play'`；**未**改 `G.state`，不影响 `state==='play'` 的输入/暂停判断）；`dur` 由 `G.cine.dur + 0.8` 改为 `G.cine.dur`，横幅在 1.2s 演出内 0.75→1.2s 平滑淡出，不再在 `G.cine=null` 那帧硬切。
- **`src/adventure.js:1165` `bossWake()`**：`G.cine = {...}` 后 `G.banner = null;`（压掉 0.32s 前跨区触发的普通 130px 横幅，避免两条横幅抢同一位置）。
- **`src/adventure.js:1170-1171`**：删掉 `addText(b.x - 60, GY - 300, 'BOSS 出现！' + b.def.name, b.def.color, 34)`（BUG-15：无描边暗红字，y=306 正好压在 178px 大字色带里、且与横幅 sub 重复；Boss 名已由大号横幅 `'BOSS · 熔岩巨灵  地底熔岩的暴君'` 承载）。
- **自验（T3）**：`start(0,0) → player.x=1140 → step(20)`（0.32s）后取 `x=4` 列像素，**分别 render 有/无 `G.cine`** 做差测得：`bandTopY=148 / bandBottomY=325 / bandH=178`，`hasCine=true`、`hasBanner=false`（已被清）、`zoneName=熔炉深处`、`sub='BOSS · 熔岩巨灵  地底熔岩的暴君'`、`stateDuringCine='play'`。
- **重拍 `docs/preview/14b_adv_boss_banner.png`**（T3b）：与 `tools/adv_smoke_test.js` A5 用例同流程（`enterMenu → start(0,0) → god(true) → toBoss() → step(1) → step(30) → render()`），1280×720、798 KB。**目检**：画面中央 178px 色带 + 橙边，文字「熔炉深处」+「BOSS · 熔岩巨灵 地底熔岩的暴君」，HUD 最高分 2,224（无 QA 指出的 17,777 脏值）、音效:开。
- **⚠ 给 QA 的复验提示**：`production/polish/qa/cdp_baseline_probe.mjs:146` 的 B4 像素探针是用「`G.banner=null` 后重绘做差」来量色带的；修好后横幅来自 **`G.cine`**（`G.banner` 已被 `bossWake` 清成 null），所以**需把做差对象改成 `G.cine`**（`var keep=G.cine; G.cine=null; var noC=col(); G.cine=keep;`），否则会量出 0 误报。桌面 1280×720、DPR=1 下 `canvas.width=1280`，`getImageData` 坐标不变。

### 4. B4 触屏三选一软锁

- **`src/adventure.js:1832-1833` `pointerdown`（play 且未暂停分支）**：在 `hitTouchBtn(pt)` 之前加 `if (G.choice && tapHotspots(pt)) return;`——第 3 张卡（x 831..1161 / y 240..540）正好压在右下「技」(1108,530,r40) 与「大」(982,534,r40) 按钮圆上，必须先判卡片热点；卡片未命中时仍走按钮 / 摇杆。
- **`src/adventure.js:3124-3125`**：卡片底部提示 `(hov || G.touch) ? '点击选择' : '按 N 选择'`；**`:3111`** 顶部副标题触屏改为「点卡片选择（本局生效，选完继续）」（桌面文案不变）。
- **自验（T6，桌面页注入 `G.touch=true`）**：`openChoice()` → 在 (1108,530)（第 3 卡 ∩ 技按钮圆心）派发 `pointerdown{touch}` → `G.choice` 变 null、`mods 0→1`、`G.player.skillCd` 未变、`G.just.skill=false`；随后同一点再点 → `G.just.skill=true`（按钮恢复生效）；点 (1178,648) → `G.just.attack=true`。**M1（真手机仿真 844×390@DPR2 + touch emulation）**：同一点物理坐标经 `toLogical` 换算后同样选卡成功，`mods 0→1`；点「Ⅱ」(1228,124) → `G.paused=true`。
- **未验证**：真机多指（左手摇杆 + 右手点卡片）并发触摸；`pointercancel` 中途取消的场景（逻辑与原按钮一致，未改）。

### 5. B5 手机可读性（按 `production/polish/art/accessibility_review.md` Basic 最小改动清单）

**a) 触屏 UI 字号 `ts()`（`src/adventure.js:56-58`，仅 `G.touch` 生效，桌面 `ts(n)===n`）**
`function ts(n) { return G.touch ? Math.max(19, Math.round(n * 1.35)) : n; }`（下限 19 逻辑 px：844×390 下 canvas CSS = 693×390，比例 0.5417 → 19×0.5417 = **10.29 CSS px ≥ 10**；桌面 DPR=1 完全不变）。

| 位置（行） | 内容 | 桌面 → 触屏逻辑 px（CSS px） |
|---|---|---|
| `:1881-1883` | 触屏按钮主字 / 副字 | 26→35 / 21→28（18.9 / 15.2）；副字 12→19（10.3） |
| `:2833-2836` | Boss 名 / 副标题（整块下移 18px） | 22→30 / 14→19（16.2 / 10.3） |
| `:2865` | Boss 血量数值 | 13→19（10.3） |
| `:2873` | Boss 状态行 | 18→24（13.0） |
| `:2826-2827` | 连击行（触屏改右对齐、y 125→176，避开暂停键） | 17→23（12.5） |
| `:2885-2890` | 连段行（触屏 x 28→236 避开摇杆；触屏不画倒计时条，文字已含「窗口 Xs」） | 17→23（12.5） |
| `:2930-2931` | 所有按钮（`drawButton`，含暂停/胜负/开始/关闭） | 20→27（14.6） |
| `:2800` | 开局保护倒计时 | 16→22（11.9） |
| `:2822`、`:2512-2513` | 金币数 / 敌人状态标签 + 精英名（行距 18→21） | 18→25(13.5) / 14→19(10.3) |
| `:2980, 2985, 2989, 2994` | 菜单：顶部提示 / 工坊与练习入口按钮 / 英雄区标题 / 地图区标题 | 16→22 / 16→22 / 15→20 |
| `:3020-3026` | 英雄卡 title、技/大、范围；触屏去 `skillNote`、`K/L`→`技/大`、`技能范围：前方 Npx`→`范围 Npx`；行距 151/172/190/209 → 153/179/204/228 | 14→19、13→19（10.3） |
| `:3013-3015` | 未解锁卡 3 行 + 行距 166/191/218 | 15/14/13→19 |
| `:3040-3044` | 地图卡 名 / BOSS 行（触屏短版「BOSS 熔岩巨灵」）/ 小怪行 | 21→28、14→19、13→19 |
| `:3049-3052` | 菜单底部：开始按钮去「(Enter)」；触屏用一句触屏操作说明替换整行键盘提示；地图说明触屏短版 | 14→19、13→19 |
| `:3061, :3078, :3094-3096` | 结算面板：副标题 / 9 行标签与数值 / 评级评语（触屏 17→23）；金币存入提示触屏移到面板底（py+ph-100 居中）不再压「金币/得分」行 | 17→23、13→19 |
| `:3111, :3121-3125` | 三选一：副标题 / 描述（触屏每行 11 字、行距 32）/ 底部「点击选择」 | 18→25 / 16→22 |
| `:3133-3134, :3138` | 暂停面板提示 / 按钮去键名 / 金币提示（+ BUG-01 新文案） | 18→24 / 20→27 / 16→22 |

**未纳入 `ts()` 的（有意保留）**：大标题（菜单 56、暂停 56、结算 46、三选一 46、横幅 58/26）已在 22~58px；`drawMuteBtn` 文字 16（128×34 固定按钮，放大 1.35 倍会溢出按钮）；工坊面板（`drawWorkshop`，桌面/触屏一致，本轮不改避免按钮内文字溢出）；世界层飘字/招牌。

**b) DPR 后备缓冲（`src/adventure.js:3408-3413, 3178, 3234`）**
- `boot()`：`DPR = Math.min(2, Math.max(1, window.devicePixelRatio || 1)); canvas.width = round(W*DPR); canvas.height = round(H*DPR);` → `G.ctx = getContext('2d')`。
- `render()` 首行 `ctx.setTransform(1,0,0,1,0,0)` → **`ctx.setTransform(DPR,0,0,DPR,0,0)`**；`drawErrorBanner()` 同样改（全文仅这两处 `setTransform`）。
- 逻辑坐标仍是 1280×720：`toLogical()`（`:1761-1764`）用 `getBoundingClientRect()` 归一化，与 `canvas.width` 无关 → 鼠标/触屏命中公式不变（T7 / M1 实测）。
- `DPR>1` 时 `canvas.style.imageRendering='auto'`（`:3413`），`src/style.css:28` 保留 `image-rendering: pixelated` 并加注释：**1× 屏（桌面 1280×720）仍像素硬边，HiDPI 平滑缩放不块状锯齿**。
- **自验（M0）**：844×390@DPR2 → `backing 2560×1440`、CSS `693.3×390`、`devicePixelRatio=2`、`imageRendering=auto`、`touch=true`。**D0**：桌面 1280×720 DPR=1 → `backing 1280×720`、`imageRendering=pixelated`、`touch=false`（桌面端观感不变）。**S0**：单文件版同。
- **性能影响（重要，未真机验证）**：DPR≥2 手机后备缓冲像素 ×4（2560×1440 = 3.69M 像素 vs 0.92M），每帧 fill 覆盖 ~6.9 屏（`perf_review.md` R1）→ 光栅化负载约 ×4；此外新增 `set.font` 字号变化不改变调用次数。**真机帧率未测**，`perf_review.md` 原先建议「不要做 DPR 放大」与本项要求冲突，此处以 T-5 授权为准，风险登记为待真机复测（见 §六）。

**c) viewport（`adventure.html:5`）**
`width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover` → `width=device-width,initial-scale=1,viewport-fit=cover`（放开双指缩放；`touch-action:none` 仍在 `#game` 上防手势误滑）。**M0** 断言 `! /maximum-scale|user-scalable/`。

**d) 目检（6 张 1688×780 手机截图，`tools/t5_shots/`）**：`mobile_menu` / `mobile_hud` / `mobile_boss_hud` / `mobile_choice` / `mobile_pause` / `mobile_victory` 逐张看过，并据目检修了 4 处重叠/裁切：
1. Boss 名顶出画布上沿 → 触屏 Boss HUD 整块下移 18px（`:2833`）；
2. 连击行压「Ⅱ」暂停键 → 触屏右对齐 + 下移到 y=176（`:2827`）；
3. 连段行压虚拟摇杆 → 触屏 x 236 + 不画倒计时条（`:2885-2889`）；
4. 结算「本局金币…已存入工坊」压住金币/得分两行 → 触屏移到面板底居中（`:3095-3096`）。

**未验证**：真机（iOS Safari / Android Chrome）上的 200% 双指缩放后布局、刘海/圆角屏（`viewport-fit=cover` 未加 safe-area padding）、`devicePixelRatio` 变化（浏览器缩放）时未重建后备缓冲（只 boot 时取一次）。

### 6. BUG-04 `?seed=` 对 map3 随机 Boss 不生效 + BUG-12 重复 `rand`

- **`src/adventure.js:62-64`**：删掉第一份 `function rand(a,b){ return a + Math.random()*(b-a); }`（被下方种子版 `rand` 提升遮蔽的死代码）；`pick(arr)` 改 `arr[Math.floor(rng() * arr.length)]`。
- **自验（T4）**：`setSeed(424242); start(0,2)` ×12 → `{magma:12}`（修复前 QA 实测 6/6 分裂）。附带影响：`pick()` 的其它调用点（如小怪巡逻方向等）也随种子固定——属于「?seed 复现同一局」的预期内。
- **未验证**：`newRun` 无 `?seed=` 时每局仍随机种子（未回归测试随机性本身，但 `seedRng`/`G.seed` 生成逻辑未改）。

### 7. BUG-08 陨石预警（最小版）

- **`src/adventure.js:1262-1263`**：`warnRings.push({ x: wx, t: 0.95, tMax: 0.95, r: 62 → 70, kind: 'meteor' })`（与伤害判定 `|p.x - x| < 70` 一致）。
- **`src/adventure.js:1387-1389`**（落石生成帧，`r.t <= METEOR_FALL`，t≈0.642s）：`addText(r.x, GY - 96, '跳！', '#ffe066', 40)`。
- **`src/adventure.js:2621-2624`**（`drawWarnings`）：`r.dropped` 且 `kind==='meteor'` 时换配色——填充 `rgba(255,150,60,0.40)`、外圈 `rgba(255,235,130,1)`、内圈 `rgba(255,255,200,1)`、标记由 `!`(40) 换成 **`跳！`(42) `#ffe066`**，标记 y 由 `GY-34` 抬到 `GY-84`（不压住落地爆炸与角色）。
- **`src/adventure.js:2634-2640`**：落石下落期间再加一圈**向外扩散的亮环**（`pk = clamp(r.t / METEOR_FALL)`，半径 `r.r*(1+(1-pk)*0.7)`，alpha `0.28+0.55*pk`）——**不用随机数、不用 `Math.random`/时间抖动**：`r.t` 随 `dt` 单调变化，hitstop 冻结时整幅静止不闪、掉帧也只影响平滑度不影响判读；无新素材。
- **未改**：`METEOR_FALL`、伤害高度 112、`t=0.95`、跳跃物理（`h(t)=840t-1200t²`）、`meteorImpact` 判定。
- **时序说明**：落石 0.642s 后砸地，安全窗 = 砸地前 0.179~0.521s 起跳 → 看到「跳！」（t=0.642）后留 0.12~0.46s 给反应，正好落窗。
- **自验（T5）**：`forceAttack('meteor')` → 首个预警圈 `{r:70, tMax:0.95}`；推进到 `G.meteors.length>0` 那帧：`ring.dropped=true`、`G.texts` 里 `'跳！'` 恰好 3 条（3 个落点，狂暴 4 个）、落石启程前为 0 条。
- **README:124** 已同步。**未验证**：真人可读性（需 playtest）；「跳！」与落点密集时的文字重叠（3~4 个落点间距 90~170px、字号 40，不重叠）。

### 8. 重打包与 README

- `python build_adventure.py` → `inline assets: 300 -> 150 (dropped 150 unused, base64 2883 KB -> 2158 KB)`；产物 `海岸疾跑冒险版.html` **2,428,876 B（2.32 MB）**。
- `node production/polish/engineering/tools/verify_build_logic.js`：`collectKeys()` 150 key / 0 缺失 / 未内联 150 张全为未引用素材；FX 名 21 = 代码 21；两锚点各 1 次；源码无 `</script>`/`<!--`。
- `node …/measure_bundle.js`：`js identical true / css identical true`（CRLF 归一化后逐字节一致）；asset-json 91.3%、代码 7.9%；gzip 1.63 MB、brotli 1.56 MB；150 素材原始 1,654,803 B → base64 2,206,616 字符。
- **S0/S1**：单文件版真实加载 → menu、150 图、0 失败、`<script>` 2 块 + `window.__ASSET_DATA__`、1280×720；单文件内复验 BUG-01（+18）、BUG-02（seed 3000 → victory）、BUG-03（148/178 + `BOSS · 熔岩巨灵…`）。
- **README 改动**：`:13` 体积 2.2 → **2.32 MB（2,428,876 字节，gzip 1.63/brotli 1.56 MB）**；`:65-66` 补暂停退出入账 + 随机种子覆盖 pick；`:75` 补 B5 三件套 + 触屏点卡片；`:124` 陨石 r=70 + 「跳！」信号；`:129-133` 打包实测数字、`adv_smoke_test` 本轮未实跑的说明、调试接口 `skip` 新参数/返回值、删掉「不开无敌能打通第一张图」旧声明改为实测 6/6 口径；`:256-261, :269, :287` 跑酷版标注**已冻结、仅存档，不再跑 `build.py`**，冒险版 2.32 MB。
- **断言数 57/56**：`grep -c '^\s*check(' tools/adv_smoke_test.js` = 57，与脚本头部注释「开发页 57 / 单文件 56（data URI 无法 route 拦截素材请求）」一致，未改。

---

## 三、自验环境与结果

```
node production/polish/engineering/tools/t5_verify.mjs   → 18/18 PASS, exit 0
```
- 自起 `python -m http.server 8791`（仓库根）+ 本机 Chrome 159 headless + CDP（`Emulation.setDeviceMetricsOverride` / `setTouchEmulationEnabled`），rAF 冻结后手动 `step/render`。
- 三个页面：桌面 1280×720@DPR1（D0/T1/T1b/T2/T2b/T3/T3b/T4/T5/T6/T7/D1）、手机 844×390@DPR2+touch（M0/M1/M2）、单文件版 1280×720@DPR1（S0/S1/S2）。三页 `console.error=0`、`pageerror=0`。
- 明细 JSON：`production/polish/engineering/tools/t5_verify_result.json`；截图：`tools/t5_shots/{desktop_14b_boss_banner,mobile_menu,mobile_hud,mobile_joystick,mobile_boss_hud,mobile_choice,mobile_pause,mobile_victory}.png`。
- 另：`node tools/measure_frame_cost.js` 复跑正常（mock ctx、boss 战 1541 API 调用/帧、0.387 ms/帧 逻辑+render，无异常）。

---

## 四、未验证 / 风险登记

| # | 项 | 说明 | 建议 |
|---|---|---|---|
| 1 | **官方 57 项 smoke 未实跑** | 环境无 `playwright`、按硬约束未安装 | 有 playwright 的机器跑 `node tools/adv_smoke_test.js`（开发页 + `ADV_URL=…海岸疾跑冒险版.html` 单文件页）。预期不受影响：触屏断言都是数据级 + `getBoundingClientRect()`（693×390 不变）、`L(lx,ly)` 逻辑坐标换算不变；但**未证明**。脚本会重写 `docs/preview/12~30_adv_*.png`（含我更新的 22/23/24） |
| 2 | **DPR×2 的真机帧率** | 手机后备缓冲像素 ×4、每帧填充覆盖 ~6.9 屏；`perf_review.md` 原建议不做 DPR 放大 | 真机（低端 Android）测 rAF 帧率与发热；如低于 30fps，可把 cap 降为 `Math.min(1.5,…)` 或对 `G.touch && dpr>=3` 限 1.5× |
| 3 | 真机双指缩放 / 刘海屏 / iOS Safari 100vh | 已放开 `user-scalable` 与 `maximum-scale`；未加 safe-area padding；`image-rendering` 条件缩放未在 iOS 实测 | 真机横屏 844×390 / 带刘海机型目检 |
| 4 | 真实（非合成）触摸 | 探针用 `new PointerEvent('pointerdown',{pointerType:'touch'})` 走真实监听器与 `toLogical`；未用 CDP `Input.dispatchTouchEvent` 真触摸序列 | QA T-6 可用 `cdp_sim_probe`/smoke 触屏用例补 |
| 5 | 暂停面板文案断言 | T1b 只做了源码/目检，没做像素 OCR | 见 `tools/t5_shots/mobile_pause.png`（含「退出将把本局 12 枚金币存入工坊（不计失败）」） |
| 6 | **QA 探针 B4 需改阈值对象** | `cdp_baseline_probe.mjs:146` 用 `G.banner=null` 做差；现在横幅来自 `G.cine` | 改为对 `G.cine` 做差（见 §二.3 提示） |
| 7 | ~~**残留同类问题（未修，超出 T-5 清单）**~~ → **已修（§六 · 追加 R 修复）** | 暂停态按 `R` / 暂停面板「重新开始」/ 游玩中按 `R` / 倒下瞬间按 `R` → 原来 `newRun → clearWorld` 会把本局未入账金币清零。主理人裁决后已按 BUG-01 同口径统一走 `bankRunCoins()`（只入金币、不记失败、不改评级与最高分）并同步暂停面板文案 | 已自验 R1–R6（含结算后再开不双计、练习局不入账）；真机触摸按键路径未用 CDP `Input.dispatchTouchEvent` 复测（`KeyboardEvent` / `MouseEvent` 走的就是同一监听器） |
| 8 | 其它 docs/preview 旧图 | 只重拍了 14b + 换 22/23/24（触屏 UI 改了）。其余桌面图未重拍：按代码路径推断，桌面 `G.touch=false` 时 `ts()` 恒等、DPR=1 时 backing 与 `setTransform(1,0,0,1,0,0)` 等价，绘制应逐像素一致（**未逐张做像素 diff**）；唯二有可见差异的风险是含旧「BOSS 出现！xxx」飘字的 Boss 帧截图（`15_adv_boss_fight.png` / `32_live_boss_fight.png` 若截图时刻在 wake 后 1.1s 内则该飘字消失） | 随 T-6 官方 smoke 复跑顺带刷新 |
| 9 | 触屏字号未摇号的次要文字 | `drawMuteBtn`「音效:开 (M)」16px（≈8.7 CSS px）、工坊面板内文 13~24px 未放大（会溢出按钮/面板） | 如需覆盖，下一轮单独做触屏工坊排版 |

---

## 五、给主理人 / QA 的三句话

1. 三条阻断项（BUG-01 / 02 / 03）都已在工作区修好并有真浏览器实测：金币入账 18 且不双计、`skip(60,{autoplay:true})` 6/6 通关不再卡三选一、Boss 出场色带实测 `bandTopY=148 / bandH=178`，`docs/preview/14b_adv_boss_banner.png` 已重拍且画面可见「熔炉深处 + BOSS · 熔岩巨灵 地底熔岩的暴君」。
2. B4 / B5 / BUG-04 / BUG-08 / 重打包 / README 也已落盘：触屏选卡优先于按钮圆、`ts()` 触屏字号×1.35（下限 19 逻辑 px = 10.3 CSS px）、DPR≤2 后备缓冲（桌面 DPR=1 完全不变）、viewport 放开缩放、`pick()` 走种子、陨石预警 r=70 + 落石启程亮圈/「跳！」；单文件 2.32 MB / 150 素材 / 两 script 块，js+css 与 src 逐字节一致。
3. 复验注意两点：QA 的 B4 像素探针要把做差对象从 `G.banner` 换成 `G.cine`；DPR×2 的真机帧率与官方 57 项 smoke 尚未实跑（环境无 playwright），风险已登记在 §四。主理人追加裁决的「R / 暂停面板『重新开始』/ 暂停态 R / dying 态 R 吞金币」已一并修好（`bankRunCoins()` 统一口径，R1–R6 全绿，见 §六），并重拍了 `16_adv_pause.png` / `24_adv_mobile_pause.png`。

---

## 六、追加 R 修复（主理人裁决）· 重开 / 暂停重开吞金币

> 来源：team-lead 追加消息（主理人裁决，属 T-5 授权范围内、与 BUG-01 同源）。改动仅 `src/adventure.js` + `README.md` + 重打包产物 + 2 张证据图；**未改** 跑酷版任何文件（`src/game.js` / `build.py` / `index.html` / `海岸疾跑2D.html`）、**未改** 官方 `tools/adv_smoke_test.js`、**未 commit / push**。落盘后不再改 `src/adventure.js`（等 QA 复验 + audio-director 的 P0 音频补丁）。

### 6.1 根因与统一修法

- 根因：`newRun() → clearWorld()`（`:1423-1427`）会把 `G.coinCount = 0` 且不入账。BUG-01 只修了 `goMenu()`，其余「局中直接开新局」的入口（R 键 / 暂停面板「重新开始」/ 暂停态 R / dying 态 R）都会把本局金币直接清掉。
- 统一修法（`src/adventure.js:1649-1654`）：新增
  ```
  // BUG-01 / 追加 R 修复：局中退出或重开都先把本局金币入账到 G.meta.coins 并存档
  function bankRunCoins() {
    if ((G.state === 'play' || G.state === 'dying') && !G.train && G.meta && G.coinCount > 0) { settleMeta(false); G.coinCount = 0; }
  }
  ```
  - `settleMeta(false)` 只做 `G.meta.coins += G.coinCount; saveState();`（`:1960-1964`）→ **只入金币，不记失败、不改 `G.state` / `G.grade` / `G.best`**（与 goMenu 口径一致）。
  - 只认 `play` / `dying` 两态：`victory` / `defeat` 态在进结算前已 `settleMeta(true/false)`（`:2051` / `:2062`），此处不做事 → **不会与结算重复入账**；同时把 `G.coinCount` 清零 → **幂等、连续调用不双计**。
  - `!G.train`：练习局金币不入账（与练习退出 `:2003`、`settleMeta` 的 `if (G.train || !G.meta) return;` 一致）。

### 6.2 逐路径（`src/adventure.js` 现行号）

| # | 路径 | 入口 | 调用点 | 自验 |
|---|---|---|---|---|
| 1 | 暂停面板「返回主菜单」/ 暂停态 Esc | `doAction('menu')` / `handlePauseInput` esc → `goMenu()`（`:1655-1659`） | `:1656 bankRunCoins();` | T1 / S1 |
| 2 | 暂停面板「重新开始」按钮 | `doAction('restart')`（`:1903`） | `:1903 bankRunCoins(); newRun(...)` | **R2** |
| 3 | 暂停态按 R | `handlePauseInput()`（`:1937-1942`） | `:1941` | **R3** |
| 4 | 游玩中按 R | `update()` play 态 | `:1983` | **R1** |
| 5 | 倒下（dying，0.9s 结算前）按 R | `update()` dying 态 | `:2055` | **R4** |
| 6 | 结算面板「再来一局 / 重新挑战」/ Enter / R → `handleEndInput()`（`:1943-1945`） | `state` 已是 victory/defeat → `bankRunCoins()` 不做事 | — | **R5**（不双计） |
| 7 | 练习局退出（按 T，`:2003` 先 goMenu 再关 train）/ 练习房按 R | `G.train` 为 true → `!G.train` 为假，不入账 | `:1656` / `:1983` | **R6** |
| 8 | 调试接口 `__adv.start` / `__adv.enterMenu` / `__adv.startTrain` 在局中调用（QA 探针 / 自动化常用） | `:3320` / `:3357` / `:3362`，均先 `bankRunCoins()` | 同左 | 复用同一函数；菜单态 / 加载态调用为 no-op |

排查结论：**没有其它游戏内可达的吞币路径**。`clearWorld()` 调用点只有 `newRun`（`:1611`）与 `goMenu`（`:1657`）；`newRun(...)` 调用点共 9 处（`doAction('start')` `:1901`、`doAction('restart')` `:1903`、`handleMenuInput` confirm `:1935`、`handlePauseInput` R `:1941`、`handleEndInput` `:1944`、update play R `:1983`、update dying R `:2055`、`__adv.start` `:3320`、`__adv.startTrain` `:3362`）——菜单态调用时局内无金币、结算态调用时已入账，其余局中入口全部经 `bankRunCoins()`。

### 6.3 文案同步

- **`src/adventure.js:3142`**（暂停面板按钮下方，`ts(16)`，触屏 ×1.35）：
  - `G.coinCount > 0 && !G.train` → `'退出 / 重开都会把本局 N 枚金币存入工坊（不计失败）'`（`#ffe27a`）
  - `G.train` → `'练习模式：本局金币不计入工坊'`
  - 其余 → `'退出 / 重开不计失败'`
- **`README.md:65`**「金币工坊」条改为：局中退出（暂停 → 返回主菜单 / Esc）**或重新开始**（暂停面板「重新开始」/ 暂停态 R / 游玩中 R / 倒下瞬间 R）都会先把本局金币存入工坊（不记失败、不改评级与最高分，练习局不入账、不会重复入账）；暂停面板会写明「退出 / 重开都会把本局 N 枚金币存入工坊（不计失败）」。
- **`README.md:103`** 键位表 R 行补「局中按 R 会先把本局金币存入工坊，不计失败」；**`:131`** t5_verify 18/18 → 25/25；**`:13, :130, :261`** 单文件体积 2,428,876 → **2,428,876 B**（2.32 MB）。
- **重拍截图**：
  - `docs/preview/16_adv_pause.png`（桌面 1280×720，498,251 B）：新文案 + 「已 暂 停 / P / Enter 继续 · R 重新开始 · Esc 返回主菜单」+ 三按钮；
  - `docs/preview/24_adv_mobile_pause.png`（= `tools/t5_shots/mobile_pause.png`，1688×780 = 844×390@DPR2 触屏）：新文案整行可见、未裁切。

### 6.4 落盘自验（本轮重跑）

- `node --check src/adventure.js` 通过；BOM=True、CRLF=3433、bareLF=0（209,100 B，3434 行）。
- `python build_adventure.py` → `inline assets: 300 -> 150 (dropped 150 unused, base64 2883 KB -> 2158 KB)`；`海岸疾跑冒险版.html` **2,428,876 B（2.32 MB）**，gzip 1,711,006 B（1.63 MB，node zlib level 9）/ brotli 1,635,839 B（1.56 MB）。
- `measure_bundle.js`：`js identical (CRLF-normalized) true / css identical true`（单文件与 `src/adventure.js` + `src/style.css` 逐字节一致）。
- `verify_build_logic.js`：collectKeys 150 / 0 缺失 / FX 21=21 / 两锚点各 1 次 / `src/adventure.js` 行尾 CRLF 3434 行 / 源码无 `</script>` 与 `<!--`。
- `t5_verify.mjs` → **25/25 PASS（exit 0）**，`consoleErrors=0 / pageErrors=0`。新增断言：
  - **T1b**（改写为源码级）：暂停文案正则「退出 / 重开都会把本局 」「枚金币存入工坊（不计失败）」「练习模式：本局金币不计入工坊」命中；`bankRunCoins()` 出现 9 次（1 定义 + 8 调用）。
  - **R1** 游玩中 `KeyR`（真实 `KeyboardEvent` → `KEYMAP.KeyR='restart'`）→ `G.just.restart=true` → `step(1)`：meta.coins 0→18、coinCount→0、state=play、`localStorage.coast_adv_v1.meta.coins=18`。
  - **R2** 暂停面板「重新开始」按钮（`MouseEvent('mousedown')` 打中 `restart` 热点中心 (640,455)）：meta.coins 0→12、coinCount=0、paused=false、state=play。
  - **R3** 暂停态 `KeyR` → +9、coinCount=0、paused=false、state=play。
  - **R4** dying 态 `KeyR`（`G.state='dying'`）→ +7、coinCount=0、state=play。
  - **R5** victory（`hitBoss(999)` → `settleMeta(true)` 已 +15+5=20）后 `__adv.start(0,0)`：meta 仍 20（**不双计**）、coinCount=0、state=play。
  - **R6** 练习局（`G.train=true`）`KeyR`：meta 仍 0（不入账）、state=play、train=true。
  - **D0b**：重拍 `docs/preview/16_adv_pause.png`。
- 目检 `24_adv_mobile_pause.png`：「已 暂 停 / 点下方按钮继续 / 重开 / 返回主菜单 / 继续游戏 / 重新开始 / 返回主菜单 / 退出 / 重开都会把本局 12 枚金币存入工坊（不计失败）」全部完整、无裁切、无重叠。

### 6.5 未验证 / 风险

- 真机（触摸 + 系统键盘）路径未复测：R1 / R3 / R4 / R6 用 `KeyboardEvent('keydown',{code:'KeyR'})`，走与真实按键**同一** `window keydown` 监听器 + `KEYMAP`；R2 用 `MouseEvent('mousedown')` 走同一 `canvas.mousedown` → 热点遍历 → `doAction('restart')`（触屏 `pointerdown` 在暂停态同样先 `tapHotspots(pt)` → 同一 `doAction('restart')`）。
- 官方 `tools/adv_smoke_test.js` 仍**未实跑**（无 playwright）。已核对官方脚本调用 `enterMenu` / `start` 后对 `meta.coins` 的断言（B8 / C2）：它们随后都会 `G.meta={coins:600,…}` 覆盖再买强化（480 / 80 / 「金币不足」数值仍成立）；B11（`a.menu()` 后 `metaAfterMenu - metaBefore === 18`，`a.menu === goMenu`）仍成立；即本轮新增的 `bankRunCoins()` 不会把官方断言改红（静态核对，未实跑）。
- 结算面板「返回主菜单」时 `goMenu` 的 `bankRunCoins()` 为 no-op（state=victory/defeat），`settleMeta` 已入账、`clearWorld` 随后清零 `coinCount`，无残留入账。

### 6.6 锚点漂移清单（HEAD → 当前；锚点行文本逐字节未变，供 audio-director 打音频补丁）

> 说明：所有锚点**行文本均未改**（`difflib` 映射 + 全文搜索唯一命中确认），只是行号后移。**335–404 音频引擎段与 HEAD 逐行完全一致（diff=0）**。anchor 漂移全部来自 T-5 + R 修复在其前方新增/改写的行；音频补丁建议继续按「锚点文本」定位，下表供人工核对。

| HEAD 行 | 当前行 | 漂移 | 锚点文本（截断） |
|---|---|---|---|
| 335 | **338** | +3 | `// ==================== 音效 ====================` |
| 1024 | **1027** | +3 | `sfx('elite');` |
| 1104 | **1107** | +3 | `if (m.fireT <= 0) { m.state = 'windup'; m.stateT = 0.4 / m.spdMul; }` |
| 1110 | **1113** | +3 | `if (adx > 80) m.x = clamp(m.x + m.face * D.spd * m.spdMul * dt, 80, P_MAX_X);` |
| 1111 | **1114** | +3 | `if (adx < 120 && Math.abs(GY - p.y) < 90) { m.state = 'windup'; …` |
| 1134 | **1137** | +3 | `G.rocks.push({ x: sx, y: GY - 86, vx: vx, vy: -520, r: 22, t: 0 });` |
| 1165 | **1169** | +4 | `shake(0.5, 12); sfx('boss');` |
| 1172 | **1177** | +5 | `sfx('boss');`（bossWake 内；全文另有一处同文本在 1957） |
| 1237 | **1242** | +5 | `addText(b.x - 120, GY - 250, '破绽!', '#ffe066', 26);` |
| 1241 | **1246** | +5 | `if (b.t <= 0) { b.state = 'idle'; b.t = b.enraged ? 0.80 : 1.25; …` |
| 1258 | **1264** | +6 | `}`（闭合行，**文本无法唯一定位**——请改用上下文 / 行号后移 +6） |
| 1303 | **1309** | +6 | `b.enraged = true; addText(b.x - 90, GY - 330, '狂暴!', '#ff5a4a', 38); …` |
| 1319 | **1325** | +6 | `hitStop(0.12); shakeTier('boss'); sfx('explode');` |
| 1733 | **1749** | +16 | `if (a === 'mute') { G.muted = !G.muted; saveState(); return; }`（bindInput keydown 内） |
| 1886 | **1905** | +19 | `if (id === 'mute') { G.muted = !G.muted; saveState(); return; }`（doAction 内） |
| 1938 | **1957** | +19 | `sfx('boss');`（`forceTrainAttack` 内） |

> 本轮（T-5 + R）新增/改写而 audio-director 打补丁时应避开的行：`:56-64`（DPR 变量 / `ts()` / `pick`）、`:1649-1659`（`bankRunCoins` + `goMenu`）、`:1903`、`:1941`、`:1983`、`:2055`（4 个 restart 调用点）、`:3141-3142`（暂停金币提示）、`:3320` / `3357` / `3362`（`__adv` 调试接口）。`ctx.setTransform(DPR, 0, 0, DPR, 0, 0)` 的两处（`:3182`、`:3238`）也是本轮改动。

---

## 七、T-8（用户批准 · 复验收尾）：HUD 标签补齐 `ts()` + README 两处实测更正 + 重打包

> 来源：team-lead T-8（QA `gate_decision_post.md` §7 注 2「B5 残留清单」+ 文档不一致 2 处）。改动仅 `src/adventure.js`（HUD 文案/尺寸，**桌面逐参数不变**）、`README.md`（`:75, :131, :133, :13, :130, :261`）、重打包 `海岸疾跑冒险版.html`、刷新 `docs/preview/22,23,24`；**未改** `tools/adv_smoke_test.js`、未动跑酷版四文件、**未 commit / push**。

### 7.1 HUD 标签补齐（`src/adventure.js` 现行号；左列为 QA 残留清单实测值）

| QA 残留项（844×390@DPR2） | 原 | 现 | 位置 | 说明 |
|---|---|---|---|---|
| 「分数」标签 | 15px（8.12 CSS） | `ts(15)`→**20px**（10.83 CSS） | `:2826` | W-248 左对齐，与 30px 分数数值不重叠 |
| 「最高 N」标签 | 15px（8.12） | `ts(15)`→**20px**（10.83） | `:2832` | 右对齐 W-34；与「× N」金币行留 ≥23px（3 位金币） |
| HUD 英雄称号「· 焰刃 ·」 | 14px（7.58） | `ts(14)`→**19px**（10.29） | `:2800` | x 公式按 24px 英雄名不变；最宽「量子·跃」+ 称号止于 x≈256 < 面板右缘 304 |
| 强化徽章名（烈刃 / 三段跃 / …） | 14px（7.58） | `ts(14)`→**19px**（10.29） | `:2811-2820`（文案 `:2818`） | 徽章盒同步 62×24→**70×26**、间距 68→**76**、起点 156→**196**（让开加宽后的静音按钮）；「三段跃」3 字 57px < 70px |
| 静音按钮「音效:开 (M)」 | 16px（8.67），128×34 | `ts(16)`→**22px**（11.92） | `:2786`（`drawMuteBtn` 文案，基线 `y+h/2+(G.touch?8:6)`）；尺寸 `:2804-2805`（HUD **168×38**）、`:2991`（菜单 `W-190`, 168×38） | 按钮加宽以容纳 22px 文案；HUD 开局保护文字 x 156→`18+mw+10`(=196)、y 127→131（`:2807`）；菜单右缘 `W-190+168 = W-22` 仍留 22px；热点由 `drawMuteBtn` 传入 w/h 自动变 168×38 |
| 世界层「钩索」 | 16px（8.67） | `ts(16)`→22px | `:2275` | 仅夜织 260px 内显示 |
| 世界层「↑」（弹簧板） | 18px（9.75） | `ts(18)`→24px | `:2338` | 世界空间浮动字，无布局约束 |
| 世界层「拉杆 / 已拉下」 | 14px（7.58） | `ts(14)`→19px | `:2364` | 同上 |

**桌面恒等**：改动全部走 `ts(n)`，`G.touch=false` 时 `ts(n)===n`；桌面分支常量按原值重算：`mw=128 / mh=34`、guard `x=18+128+10=156, y=127`、`mpx=156`、中心 `mpx+62/2=mpx+31`、`mbh=24 / mbg=68 / mby=163`、菜单 `W-150,128×34`、静音基线 `y+h/2+6` → 桌面绘制逐参数不变。

**仍未纳入 `ts()` 的（已逐项核对，均为非 HUD 或桌面专用）**
- `drawKeyCap` 键帽（18/14）与右下键位提示 16px：在 `if (G.touch) return` 之后绘制，触屏不画；
- 工坊面板内文 15/17px（`drawWorkshop`，桌面/触屏同版式，T-5 已声明排除）；
- 触屏**练习房**底部整行提示 16px（≈8.67 CSS px，仅招式练习房显示）：触屏没有 1~6 / G / H / T 键、练习房在触屏上无实际可操作路径；该行文本很长，放大到 22px 会横跨右下触屏按钮区 → 保持 16px 并登记；
- 加载失败错误页说明 17px（错误页，非 HUD）；
- 菜单英雄卡 `skillNote` 12px：`if (!G.touch)` 桌面专用。

### 7.2 自验（新增 M3，`tools/t5_verify.mjs`）

- 新增 **M3**：手机页（844×390@DPR2 + touch）hook `ctx.fillText`，采集 5 个画面——菜单 / play HUD（开局保护 + 2 徽章 + 连击 + Boss 血条状态 + 12,345 分 / 98,765 最高）/ 暂停 / 三选一 / 世界层（map1 弹簧 x=480 + 拉杆 x=805 同屏）——全部字号：**175 条文本，0 条 < 19 逻辑 px**（=10.29 CSS px）；抽验 `分数=20 / 最高=20 / 称号=19 / 徽章=19 / 静音=22 / ↑=24 / 拉杆=19`，`err=0`。
- 新增截图 `tools/t5_shots/mobile_hud_badges.png`（2 徽章 + 连击 + Boss + 12,345 / 98,765 + 加宽静音按钮）→ **目检**：左上「赤霄 · 焰刃 / 心 ×4 / 音效:开 (M) / 开局保护中 1.7s / 烈刃 · 三段跃」均在框内、不重叠；右上「分数 12,345 / × 12 / 最高 98,765 / 连击 ×4 +8 分/击」不重叠不裁切（连击行在「Ⅱ」圆下方）；Boss「熔岩巨灵 / 87 / 170 / 地底熔岩的暴君」正常。
- `mobile_menu.png` **目检**：右上静音按钮 168×38 文案完整在框内，与标题 / 工坊 / 招式练习按钮无重叠。
- 全量 `t5_verify.mjs`（重打包后复跑）→ **26/26 PASS**（exit 0），`consoleErrors=0 / pageErrors=0`；含单文件 S0/S1/S2。
- `docs/preview/22_adv_mobile_landscape.png` / `23_adv_mobile_joystick.png` / `24_adv_mobile_pause.png` 用本轮 t5 手机截图刷新（1688×780，与新 HUD 一致）。

### 7.3 README 两处实测更正（`README.md`）

- **`:133`** 自动演示声明改为与 QA `cdp_claim_probe.mjs` 三组对照实测一致：「种子 3000+13i（i=0..5）同批 6 局：开无敌 `skip(60,{autoplay:true,god:true})` **6/6 通关**（26.3~34.1s，各抽 1 张卡）；不开无敌 `skip(60,{autoplay:true})` **1/6 通关、5 负**（14.7~26.5s，抽 0~1 张卡），两组均 **0 卡死**（`stalled=false`、无 `G.choice` 残留）」。
- **`:75`** 触屏可玩条：「触屏 UI 字号 ×1.35（844×390 横屏下 **HUD 全部文字**与按钮 / 提示字 ≥10 CSS px：含「分数 / 最高 / 英雄称号 / 强化徽章 / 静音按钮（按钮同步加宽 168×38）」以及世界层「钩索 / 拉杆 / ↑」提示；仅工坊面板内文与练习房底部键位提示仍为桌面字号）」。
- **`:131`** t5_verify 25/25 → **26/26**（含单文件版、R 重开入账 6 项与触屏 HUD 全文字号扫描）；**`:13, :130, :261`** 单文件 2,428,876 → **2,430,005 B**（2.32 MB；gzip 1,711,425 B / 1.63 MB，brotli 1,636,379 B / 1.56 MB）。

### 7.4 重打包与一致性

- `node --check src/adventure.js` 通过；BOM=True、CRLF=3439、bareLF=0（210,229 B，3440 行；HEAD 3375 行）。
- `python build_adventure.py` → `inline assets: 300 -> 150 (base64 2883 KB -> 2158 KB)`；产物 `海岸疾跑冒险版.html` **2,430,005 B**。
- `measure_bundle.js`：`js identical (CRLF-normalized) true / css identical true`；`verify_build_logic.js`：150 key / 0 缺失 / FX 21=21 / 两锚点各 1 次 / `src/adventure.js` CRLF 3440 行 / 无 `</script>`。

### 7.5 T-8 行号变化（供 QA / audio-director 核对）

T-8 只在 `:2275` 之后的行内改写，并在 `:2786`(+1)、`:2803-2812`(+5) 插入共 6 行 → **`:1-2364` 行号不变**；此后统一 **+6**：暂停金币提示 `:3142→3148`、`drawBanner` `:3158→3164`、`setTransform(DPR)` `:3182→3188` / `:3238→3244`、`__adv.start` `:3320→3326`、`__adv.enterMenu` `:3357→3363`、`__adv.startTrain` `:3362→3368`、`boot()` DPR `:3414→3420`；局部 +1~+5：`:2786` 静音文案（原 2785）、`:2800` 英雄称号（原 2799）、`:2826` 分数（原 2821）、`:2832` 最高（原 2827）。**§六 6.6 的 16 个 anchor（335/1024/1104/1110/1111/1134/1165/1172/1237/1241/1258/1303/1319/1733/1886/1938）全部位于 2364 之前 → 行号与文本均不变**（335–404 音频引擎段仍未动）。
