# Bug Triage · 海岸疾跑 2D（冒险版）

- 版本：`858e529` ｜ 日期：2026-12-25 ｜ 报告人：quality-lead（严守真）
- 分级口径：**P0** 阻断（不能玩/丢档/数据损坏）｜**P1** 严重（核心体验受损，玩家会投诉）｜**P2** 中等（明显缺陷/设计不闭环）｜**P3** 轻微（文案/可维护性/边角）
- 所有 `文件:行` 均指 `src/adventure.js`（除特别注明）。
- 状态列：`CONFIRMED` = 本次实跑复现；`STATIC` = 代码静态取证（未实跑复现）；`PROJECTED` = 数值推演。

## 汇总表

| ID | 严重级 | 标题 | 状态 | 建议归属 |
|---|---|---|---|---|
| BUG-01 | **P1** | 中途退出（暂停→回主菜单）本局金币静默丢失 | CONFIRMED | 程基岩（+ 文策渊确认规则） |
| BUG-02 | **P1** | `skip()+autoplay` 卡死在三选一面板（README:133 的自动演示声明因此不成立） | CONFIRMED | 程基岩（+ README 文案） |
| BUG-03 | **P2** | A5「Boss 出场大字」是死代码，Boss 出场仪式感未交付 | CONFIRMED（像素实测） | 程基岩 |
| BUG-04 | **P2** | `?seed=` 固定种子对 map3 无效（Boss 随机化） | CONFIRMED | 程基岩 |
| BUG-05 | **P2** | 第二次三选一（8 杀）实际不可达，设计承诺落空 | PROJECTED（27 局） | 文策渊 / 程基岩 |
| BUG-06 | **P2** | 工坊定价 vs 单局金币产出严重失衡（解锁零·影需 ~28 局） | PROJECTED（实测均值） | 文策渊 |
| BUG-07 | **P2** | 第 5 英雄「零·影」局内贴图与夜织完全一致（付费解锁无视觉差异） | STATIC | art-director / 程基岩 |
| BUG-08 | **P2** | 陨石"早跳惩罚"：安全窗口 0.34s / 预警 0.95s，且圈比判定小 8px | PROJECTED（数学解算） | 文策渊 |
| BUG-09 | **P2** | 评级 S 的实际语义塌缩成"无伤"（连击≥15 在 Boss 战不可达） | CONFIRMED（B10） | 文策渊 |
| BUG-10 | P3 | 官方 57 项断言存在 4 处覆盖盲区（含 A5 假绿、C3 假绿） | STATIC | quality-lead（补断言） |
| BUG-11 | P3 | 冒烟脚本不清 `localStorage`，状态跨用例/跨运行污染 | CONFIRMED（截图取证） | quality-lead |
| BUG-12 | P3 | `rand()` 重复声明（死代码）+ `pick()` 走 `Math.random` 破坏种子语义 | STATIC | 程基岩 |
| BUG-13 | P3 | 工坊价格 400 在两处硬编码维护 | STATIC | 程基岩 |
| BUG-14 | P3 | 精英击杀飘字「金币 +2」与实际增量 +1 不符（易误读） | STATIC | 程基岩（文案） |
| BUG-15 | P3 | `'BOSS 出现！xxx'` 飘字用 Boss 主题色且无描边，几乎读不出来 | CONFIRMED（截图） | art-director |
| BUG-16 | P3 | `sameNext===0` 等抽样断言存在 flaky 面；`A1` 断言依赖用例顺序 | STATIC | quality-lead |
| BUG-17 | P3 | 结算/暂停面板文案与数值双份维护，缺一致性断言 | STATIC | quality-lead |

---

## BUG-01 中途退出丢失本局金币 —— P1 · CONFIRMED

**现象**：玩家在局中通过「暂停 → 返回主菜单(Esc)」退出时，本局赚到的金币**不会**存入工坊，且没有任何提示。

**复现步骤**
1. 打开 `adventure.html`，点「开始冒险」，选地图 1。
2. 打掉 2~3 只怪 / 开一个宝箱（右上 HUD 金币数 N ≥ 10）。
3. 按 `Esc` 或 `P` 暂停 → 点「返回主菜单 (Esc)」。
4. 点菜单左上「工坊 (B)」，看「持有金币」。

**预期**：持有金币增加 N（或在退出前弹确认："本局金币 N 将丢失，确定离开？"）。
**实际**：持有金币不变，N 枚静默消失。

**证据（实跑）**
```
B11 FAIL {"coinCountBeforeQuit":18,"metaBefore":0,"metaAfterMenu":0,"lost":18}
```
`cdp_probe_result.json` → `results[B11]`（脚本：`cdp_baseline_probe.mjs` 第 B11 项）。

**代码定位**
- `settleMeta()` `:1941-1945`（唯一把 `coinCount` 写进 `G.meta.coins` 的地方）
- 仅在 `:2032`（victory）与 `:2043`（defeat/dying 结束）被调用
- `goMenu()` `:1640-1643` → `clearWorld()` `:1414-1420` 直接把 `G.coinCount = 0`，**无 `settleMeta`、无确认弹窗**
- 暂停面板按钮：`drawButton(ctx,'menu',...,'返回主菜单 (Esc)')` `:3100`；`handlePauseInput` `:1918-1923` 里 `G.just.esc` 直接 `goMenu()`

**影响**：本作唯一局外货币，收益只发放在"分出胜负"那一刻。Boss 房残血按 Esc 是最常见的退出时机（正是攒得最多的时候），玩家会认为"游戏吞我金币"。

**建议修复（二选一）**
- A（推荐）：`goMenu()` 里若 `G.state === 'play' || G.state === 'dying'` 且 `G.coinCount > 0`，先 `settleMeta(false)`（与失败一致的规则：**金币照存、通关 +5 不给**），并在暂停面板按钮上写清"（本局金币 N 会存入工坊）"。
- B：加二次确认弹窗，明确告知会丢失 N 枚。

**回归用例**：`start(0,0)` → `G.coinCount=18` → `a.menu()` → `assert G.meta.coins >= 18`（就是本次 B11 的断言，把它挪进 `adv_smoke_test.js`）。

---

## BUG-02 `skip()+autoplay` 在三选一面板处静默卡死（README:133 声明不成立）—— P1 · CONFIRMED

**现象**：`__adv.skip(sec, {autoplay:true})` 不会处理三选一。累计 4 杀弹出面板后，`update()` 走 `G.choice` 分支**提前 return**，世界与 `runT` 全部冻结；`skip()` 仍按帧数空转，最后"什么都没发生"——状态还是 `play`，不报错。

**复现步骤**
1. 起本地服务，打开页面，等在 `menu`。
2. 控制台：`__adv.start(0,0); __adv.skip(240, {autoplay:true, god:true});`
3. 观察 `__adv.G.state === 'play'`、`__adv.G.runT ≈ 11~18`、`__adv.G.choice !== null`。

**预期**：自动模式下自动选卡（或至少抛错/返回"未完成"标志），让自动通关脚本跑到底。
**实际**：静默停在 `runT≈12s`，240 秒的 `skip` 白跑。

**证据（实跑）**
首次推演 15 局全部 `state:"play"`、`runT` 停在 2.6~21.4s、`kills:4`；外层加上"检测 `G.choice` 就 `pickUpgrade(0)`"之后，同一批种子全部跑出胜利/失败（见 `cdp_sim_result.json` 与报告 §1.5 对比）。

**额外实跑（直接对着 README 的声明验）**：`README.md:133` 写「自动演示 `skip(60,{autoplay:true})` 不开无敌能打通第一张图」。按**完全相同的写法**跑 map1 六个种子（`cdp_claim_probe.mjs` / `cdp_claim_result.json`）：

| seed | state | runT | choiceOpen | hp | bossHp |
|---|---|---|---|---|---|
| 3000 | play | 12.7s | **true** | 1 | 170/170 |
| 3013 | play | 18.7s | **true** | 2 | 170/170 |
| 3026 | play | 12.0s | **true** | 2 | 170/170 |
| 3039 | play | 11.7s | **true** | 2 | 170/170 |
| 3052 | play | 14.4s | **true** | 4 | 170/170 |
| 3065 | play | 14.9s | **true** | 3 | 170/170 |

→ **6/6 全部卡在三选一面板**，`victory = 0`，Boss 一滴血没掉。
对照实验（同批种子、只加"自动选卡"这一条）：`victory 2 / defeat 4`（通关率 33%）。
→ **README 该句既不成立也不是"难度问题"，而是这条调用本身走不下去**；即便修了自动选卡，不开无敌的通关率也只有 2/6，README 用"能打通"这种绝对表述也不妥，建议改成"允许自动选卡后约 1/3 概率通关"。

**代码定位**
- `update()` `:1966-1973`：`if (G.choice) { ...; G.just = {}; return; }`
- `skip()` `:3291-3301`：循环只判 `G.state === 'victory' || 'defeat'`，不看 `G.choice`

**影响**：这是"未来的 CI 会被静默骗过"的典型。目前 57 项断言全手动 `step()`，所以没踩到；一旦有人写"自动通关回归"（最自然的选择），脚本会**永远绿**或**永远卡**。

**建议修复**：`skip()` 里加
```js
if (G.choice) { pickUpgrade(0); continue; }   // opt.autoPick 可控；默认在 autoplay 下开启
```
并在 `skip` 返回值里带上 `{stalled:true}` 之类标志，让调用方能断言。

**归属**：程基岩（`src/adventure.js`）。

---

## BUG-03 A5「Boss 出场大字」是死代码 —— P2 · CONFIRMED

**现象**：设计上 Boss 醒来时应有一段 1.2s 镜头演出 + **大号（178px 色带）区域名 + "BOSS · 名称 副标题"** 横幅。实际只显示**普通跨区横幅**（130px 色带，"熔炉深处 / BOSS 房"），`G.cine.sub` 里的 Boss 名从未被画出来；另有一行几乎读不出的 `BOSS 出现！xxx` 飘字。

**复现步骤**
1. `__adv.start(0,0)`; 把玩家推到 Boss 房：`__adv.toBoss()` 或 `G.player.x = 1140; __adv.step(20);`
2. 截图/读 `G.cine`（`zoneName/sub/dur/to` 都在）与 `G.banner`。
3. 查看 `docs/preview/14b_adv_boss_banner.png`：屏幕上只有"熔炉深处 / BOSS 房"。

**预期**：屏幕中部出现 178px 高色带大字横幅（区域名 + `BOSS · 熔岩巨灵 地底熔岩的暴君`）。
**实际**：130px 普通横幅；`sub` 丢失。

**证据（像素实测，非人工目视）**
```
B4 {"hasCine":true,"hasBanner":true,"bannerTitle":"熔炉深处","bannerSub":"BOSS 房",
    "bandTopY":158,"bandBottomY":287,"bandH":130,"stateDuringCine":"play"}
```
对照 `drawBanner` 常量：`big ? bandY=148 / bandH=178 : bandY=158 / bandH=130` → 实测值与 false 分支逐像素吻合。
截图：`production/polish/qa/evidence/ev_01_boss_cine_banner.png`（与 `docs/preview/14b_adv_boss_banner.png` 一致）。

**代码定位**
- `drawBanner()` `:3116-3122`：`if (G.state === 'cine' && G.cine) { ... big = true; ... }`
- `G.state` 的全部赋值点：`:1626 ('play')`、`:958 ('dying')`、`:2029 ('victory')`、`:2041 ('defeat')`、`:3304/:3341 ('menu')`、`:3351/:3368 ('loading')` → **`'cine'` 永不出现**（全文件 `grep "'cine'"` 仅此 1 处命中）
- 演出实体是 `G.cine`（`bossWake` `:1161` 设置），不是 `G.state`

**影响**：A5「Boss 出场演出」这条打磨项的**核心呈现没做出来**。而官方断言 A5（`adv_smoke_test.js:464`）只校验 `G.cine.zoneName / sub / dur / to`，所以门一直是绿的 → 见 BUG-10。

**文档冲突（README 声明与实现不符）**
- `README.md:34-35`：以「**Boss 出场大字（区域名 + BOSS 名）**」为标题展示 `docs/preview/14b_adv_boss_banner.png` —— 但该截图里屏幕上只有"熔炉深处 / **BOSS 房**"（普通横幅），**没有任何 BOSS 名大字**。
- `README.md:55`：「`bossWake()` … 弹出「区域名 + BOSS · 名称」大字」——实际不弹。
即 README 把一张"没拍到大字"的图当作大字已交付的证据。

**建议修复（改动最小、风险最低）**
```js
// :3118
if (G.cine) {   // 去掉 G.state === 'cine'
  dur = G.cine.dur + 0.8; t = G.cine.t; title = G.cine.zoneName || '';
  sub = G.cine.sub || ''; col = G.cine.color || '#ffd166'; big = true;
}
```
注意：此时 `G.banner`（跨区横幅）也处于激活状态（`zone 5` 刚触发过），两者会叠加。建议 `bossWake()` 里 `G.banner = null;`，或在 `drawBanner` 里给 `G.cine` 更高优先级（当前已有优先级，`if / else if` 结构，`G.cine` 分支在前 → 只需改条件即可）。
**不要**改 `G.state = 'cine'` —— `update()`/`render()`/`doAction()` 有多处 `state === 'play'` 判断（`:1758, :1962, :1963`），改状态会波及输入锁与暂停逻辑。

**回归用例**：`__adv.toBoss(); __adv.step(20);` 后取画布列像素，断言横幅色带上沿 `== 148` 且高度 `== 178`（本次 B4 的写法可直接搬）。

---

## BUG-04 `?seed=` 对 map3 的 Boss 不生效 —— P2 · CONFIRMED

**复现步骤**
1. `__adv.setSeed(424242)`（等价于 `?seed=424242`），`__adv.start(0, 2)` 反复 12 次。
2. 统计 `G.boss.id`。

**预期**：12 次都是同一个 Boss（固定种子的承诺）。
**实际**：`magma×6 / void×6`。

**证据（实跑）**
```
B9b FAIL {"magma":6,"void":6}      // cdp_probe_result.json results[B9b]
B9a PASS {"sameAffix":true,...}     // 同种子对"小怪词缀/位置"是有效的
```

**代码定位**
- `pick()` `:61`：`return arr[Math.floor(Math.random()*arr.length)];`（走 `Math.random`，不受 `seedRng` 控制）
- `newRun()` `:1611`：`var bid = G.map.boss === 'random' ? pick(['magma','void']) : G.map.boss;`
- 同类问题：`spawnMob()` `:970` 的 `patrolDir: pick([-1,1])`（影响小怪初始巡逻方向）
- 对照：`rand()/randi()` 在 `:74-...` 走 `rng()`，是正确做法

**影响**：`README.md:66` 承诺「`?seed=12345` 复现同一局词缀 / 小怪分配」——这一条**仍然成立**（B9a 实测 `sameAffix=true`）；但 `src/adventure.js:3361` 的注释承诺的是「复现同一局（小怪词缀 / 三选一 / Boss 选招顺序）」，而 map3 的 **Boss 本体**不可复现，于是"同一局"在 map3 上不成立。任何依赖固定种子的复盘/每日种子/自动回归在 map3 上都会失效。官方断言 C3 只测 map1 词缀，覆盖不到（BUG-10）。
（附：README 里也没有承诺 map3 的 Boss 固定，所以这是**代码注释与行为**的冲突，不是 README 的硬伤 —— 但 `README:66` 与 `:66` 描述的"老玩家会理解成整局固定"。）

**建议修复**：把 `pick()` 改成走 `rng()`（一行）：
```js
function pick(arr){ return arr[Math.floor(rng() * arr.length)]; }
```
并检查 `pick` 的所有调用点是否都在 `seedRng()` 之后（`newRun` 内 `seedRng(G.seed)` 在 `:1609`，早于 `:1611` 与 `spawnMob`，OK）。

---

## BUG-05 第二次三选一（8 杀）实际不可达 —— P2 · PROJECTED

**现象**：`KILLS_PER_BOOST = 4` + `boostCount < 2` → 设计上每局可给 2 次强化（4 杀 / 8 杀）。但每图小怪只有 4~5 只，`summon` 是唯一额外兵源（每 3s 才可能出一次，且要求玩家距离 >560px）。

**推演证据**：27 局（`cdp_sim_result.json`）内 `G.boostCount` 最大值 = **1**，`G.kills` 最大值 = **6**（4 杀 23 局、5 杀 1 局、6 杀 1 局、3 杀 1 局、2 杀 1 局）。**0 次**触发第 2 次三选一。

**代码定位**：`:52`（`KILLS_PER_BOOST=4`）、`:1566-1570`（`onKillCheck`）、`:1931-1939`（召唤数量 `:1263-1264`）、`MAP_LIST[].zones[].mobs` `:193-245`

**建议**：① `KILLS_PER_BOOST` 改 3（一局 6 杀即可给两次）；或 ② 每图小怪提到 7~8 只；或 ③ 把第 2 次改为"通关后奖励"；或 ④ 至少在 HUD 显示「强化进度 6/8」让玩家知道还有第二次。**需文策渊定夺**（属设计数值）。

---

## BUG-06 工坊定价与单局产出失衡 —— P2 · PROJECTED（数据为实测）

**实测数据**
| 项 | 值 |
|---|---|
| 单局入账（15 局均值） | **14.1**（范围 4~20；`cdp_sim_result.json` → `simNormal[].meta`） |
| 单局理论最高 | 26（击杀 5 + 精英 2 + 宝箱 10 + 木箱 4 + 通关 5） |
| 工坊总价 | **1510**（`:54`） |
| 解锁零·影 400 | 均值下 **28 局**；理想下 15 局 |
| 工坊全清 | 均值下 **108 局**；理想下 58 局 |

**代码定位**：`:54`（`META_DEFS`）、`:991-992/:1504/:1492-1493`（金币来源）、`:1943`（`settleMeta` 只加 `coinCount + (win?5:0)`）

**建议（择一或组合，交 文策渊）**：hero5 400 → 200~240；或 `settleMeta` 加系数；或首通关红包 +100；并在工坊显示进度（"距解锁还差 XXX"）。

---

## BUG-07 第 5 英雄「零·影」与夜织同贴图 —— P2 · STATIC

**现象**：`ling.frames` 逐条等于 `hero3_yezhi`（`HERO_LIST[4].frames` 与 `HERO_LIST[2].frames` 完全相同，`:170-183` vs `:137-150`）；`drawPlayer()` `:2395-2440` 无任何染色/着色处理。局内二人轮廓完全一致，仅 HUD 名称与技能配色（`#ff6fd8`）不同。

**影响**：花 400 金币解锁的奖励缺乏可感知差异；两位英雄技能形态不同（`dash 170/reach 250/skillCd 5.5` vs `leap 170/钩索`）但**视觉上"就是同一个人换了颜色"**。属于 art-director 的资产分级范围，我在此登记为 QA 可感知缺陷。

**建议**：给 `ling` 加一层 `globalCompositeOperation` 染色 / 描边光晕（代码侧 15 行内可做），或补一套专属贴图（成本高）。

---

## BUG-08 陨石「早跳惩罚」与预警圈尺寸不一致 —— P2 · PROJECTED（数学解算）

**事实**
- 判定：`|p.x - x| < 70 && (GY - p.y) < 112` → 命中（`:1410`）
- 跳跃：`h(t)=840t-1200t²` → `h>112` 的区间是 **t ∈ (0.179s, 0.521s)**，即**安全窗口仅 0.34s**
- 预警：`G.warnRings.push({t:0.95, r:62, kind:'meteor'})`（`:1257`）；落石在 `r.t = 0.642` 才生成（`:21`, `:1378`）
- 结论：**圈刚出现就起跳 → 0.70s 后落地 → 比落石早 0.25s → 必吃伤害**；必须"等圈缩到很小时再跳"，但画面上没有任何"该跳了"的信号。
- 附带：预警圈 `r=62` < 伤害 `70`，站圈外 8px 会被打到。

**推演佐证**：机器人按"见圈就跳"（`:3268`）→ map1 **0/5 通关**（4 局死在 Boss 剩 84~100 血）。

**建议**：① 预警圈 `r: 62 → 70`；② 落地前 0.15s 让圈变色/变实线（或把已有 `lava_crack` 提前到落地前播）；③ 判定高度 112 → 95（安全窗 0.34s → 0.44s）。三条都不改则需在练习房用文案明确"等圈缩小再跳"。

---

## BUG-09 评级 S 塌缩为「无伤」 —— P2 · CONFIRMED

**实测**：`computeGrade` 在「用时 70s + 0 受伤 + 8 金币 + **最高连击 0**」→ **返回 S**（`cdp_probe_result.json` → `B10.gNoCombo = "S"`）。另一组「150s + 3 次受伤 + 20 连击 + 2 金币」→ B（`gComboOnly = "B"`）。

**原因**：7 分制中「用时≤75s(+2)」「金币≥8(+1)」几乎恒得（无敌模式实测通关 12.2~33.5s，金币 10~20），于是 S 等价于「无伤」；而「连击≥15(+2)」在纯 Boss 战**不可达**（Boss 170HP ÷ 平均 13.3 伤/击 ≈ 13 击即死，必须靠砍弹幕续）。

**代码定位**：`:1591-1599`（评分表）、`:732-733`（`maxCombo` 记录）、`:779-786`（砍弹幕计命中）

**建议（文策渊）**：连击阈值 15 → 10~12；或把「金币≥8」改成「金币≥15」（区分"到底有没有捡东西"）；或把「用时」阈值收紧到 60s。

---

## BUG-10 官方断言覆盖盲区（含 2 处假绿）—— P3 · STATIC

| 缺口 | 后果 | 建议补的断言 |
|---|---|---|
| A5 只查 `G.cine` 字段，不查绘制 | **假绿**：死代码被放过（BUG-03） | 渲一帧后取画布像素验横幅色带（见 BUG-03 回归用例） |
| C3 只查 map1 小怪词缀 | **假绿**：种子语义不全（BUG-04） | 加断言 `map3 × 12 次同 seed → 同一 Boss` |
| 未断言 `G.state` 取值域 | 任何新增 state 都能悄悄变成死代码 | `assert(['loading','menu','play','dying','victory','defeat'].includes(G.state))` + 全局 `grep` 检查 |
| 未测「中途退出是否结算」 | BUG-01 前一直是绿 | 即探针 B11 |
| 未测 `skip+autoplay` 端到端 | BUG-02 静默卡死无人知 | 加一条 `skip(60,{autoplay:true})` 后断言 `G.state!=='play' \|\| G.runT>30` |

---

## BUG-11 冒烟脚本不清 `localStorage` —— P3 · CONFIRMED（截图取证）

**现象**：`adv_smoke_test.js` 从头到尾没有清 `localStorage`。`P2-16` 会把 `best` 写成 `17777`、静音用例会把 `muted` 写进存档。
**证据**：`docs/preview/14b_adv_boss_banner.png` 的 HUD 显示「最高 17,777」+「音效:关」——这份脏状态是在 A5 用例执行时读到的（A5 在 P2-16 之后跑）。本次自建探针用全新 Chrome profile，`best=0`（B1）可作对照。
**影响**：跨用例、跨运行的状态污染；`C2` 读 `localStorage` 的断言实际依赖执行顺序。
**建议**：脚本开头 `await page.evaluate(() => localStorage.clear())` 或 `context.addInitScript` 里清。

---

## BUG-12 `rand()` 重复声明 + `pick()` 破坏种子语义 —— P3 · STATIC

- `:59` 定义 `function rand(a,b){ return a + Math.random()*(b-a); }`
- `:74` **再次**定义 `function rand(a,b){ return a + rng()*(b-a); }` → 函数提升使前者完全失效（死代码）。`:60` 的 `randi` 依赖 `rand`，因此行为上跟随种子（OK），但可读性陷阱明显。
- `:61` 的 `pick` 仍走 `Math.random` → 见 BUG-04。
**建议**：删掉 `:59` 那份；`pick` 改走 `rng()`。

---

## BUG-13 工坊价格双份维护 —— P3 · STATIC

- 数据：`META_DEFS.hero5.cost = [400]`（`:54`）
- 文案硬编码：`txt(ctx,'工坊花费 400 金币解锁', ...)`（`:2982`）；工坊面板按钮用 `md.cost[lv]`（`:2925`）是正确的
**风险**：改价必然漏一处 → 玩家看到"400"但实际扣 200（或反向）。
**建议**：文案改成 `'工坊花费 ' + META_DEFS.hero5.cost[0] + ' 金币解锁'`。

---

## BUG-14 精英飘字「金币 +2」与实际增量不符 —— P3 · STATIC

- `grantKill()` `:991`：`G.coinCount++`（+1，所有击杀）
- `:992`：`if (m.affix) { G.coinCount++; addText(...,'精英击破 金币 +2',...) }` → 该行**只加了 1 枚**，"2" 是"含前面的基础 1 枚"的口径。
**影响**：玩家看到"+2"但 HUD 只涨了 1（若同帧结算），或在快速连读时对不上账。
**建议**：文案改「精英击破 额外金币 +1」。

---

## BUG-15 Boss 出场飘字读不出来 —— P3 · CONFIRMED（截图）

`addText(b.x - 60, GY - 300, 'BOSS 出现！' + b.def.name, b.def.color, 34)`（`:1166`）——飘字系统（`drawTexts`）不带描边，用 `#ff7a3c`（熔岩）/`#b07cff`（虚空）压在废墟背景 + 横幅压暗带上，屏幕位置 y≈306 正好落在 130px 横幅下沿附近。
**证据**：`evidence/ev_01_boss_cine_banner.png` 与 `docs/preview/14b_adv_boss_banner.png`（右中偏上那行暗红字，几乎不可读）。
**建议**：`addText` 增加可选 `stroke` 参数，或该处改用亮白 + 描边。**注意**：修了 BUG-03 之后这条飘字的位置可能与大字横幅重叠，需一起调。

---

## BUG-16 断言稳定性（flaky 面） —— P3 · STATIC

1. `B5 Boss 读招`：`sameNext === 0` 与 `new Set(seq).size >= 2` 是 10 次抽样的结果断言。`pickBossAttack` 有硬规则（`:1205-1213`）但存在 `cand.length === 0` 的退化路径（表内仅剩 1 个可出招时），届时会放行重复 → 偶发失败。建议跑 200 次或直接断言规则分支。
2. `A1 hitstop` 区间 `0.05~0.105`：`hitStop()` 用 `Math.max` 累加（`:489`），若上一用例残留 hitstop 未清零就会越界 → **用例顺序耦合**。
3. `B4 精英词缀`：`affs.length >= 1 && <= 2` 依赖 `rng() < 0.45` 的分支，属抽样断言。

**建议**：① 抽样类断言放大样本或改判规则；② 每个用例开头显式 `G.hitstop = 0`（本次探针 B5/B6/A1 复刻时都这样做了）；③ 把 `setSeed` 用于所有含随机的用例。

---

## BUG-17 结算/暂停面板文案与数值双份维护 —— P3 · STATIC

`drawPanel` 的行内容（`:3029-3039`）与内部数值是两套逻辑（例如「金币：N 枚 × 50 = +X 分」），当前断言只查内部值（B12 查 `coinBonus === coinCount*50`），没有断言"面板上真的这么写"。
**建议**：把行文案抽成纯函数（如 `panelRows(win)`）后导出到 `__adv`，断言数值与文案同源——顺带能测到 BUG-06 的"金币 +5 已存入工坊"提示是否与实际一致。

---

## 优先级建议（若只做三件事）

1. **BUG-01**（P1，丢金币）—— 影响真实玩家信任，改动 <10 行。
2. **BUG-03**（P2，Boss 出场仪式感）—— 打磨期最"显眼"的一项，改动 1 行（改条件）+ 清 banner。
3. **BUG-02**（P1，自动回归卡死）—— 不改，后续任何自动化都会被静默骗过。

> 需主理人裁决后再动 `src/`；本次我**未修改**任何源码。
