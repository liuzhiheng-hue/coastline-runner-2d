# QA 基线回归报告 · 海岸疾跑 2D（冒险版）

- 项目：`coastline-runner-2d`（冒险版为唯一主线；跑酷版冻结只读）
- 阶段：Phase 6 打磨 / 评审强度 Lean
- 负责人：quality-lead（严守真）
- 报告日期：2026-12-25
- 仓库 HEAD：`858e529 冒险版阶段A/B/C玩法增强 + 修复跑步贴图反向/弹簧压出生点`
- 约束遵守：未修改 `src/`、`assets/`、`README.md`、构建脚本；未 `git commit/push`；未安装任何 npm 依赖；全部写入均在 `production/polish/qa/` 下。

---

## 0. 结论速览

| 项目 | 结果 |
|---|---|
| 官方冒烟脚本 `tools/adv_smoke_test.js` 能否原样实跑 | **不能**（缺 `playwright` 依赖，见 §1.1） |
| 替代方案：自建零依赖 CDP 探针（本机 Chrome） | **可跑通**，15 项核心检查 → **13 PASS / 2 FAIL** |
| 素材完整性（150 个图片键，真实加载） | **0 失败，150/150** |
| 页面启动 / 主循环 / 菜单 | PASS（console.error 0、pageerror 0） |
| 探针发现的真实缺陷 | **2 个**（B9b 固定种子对 map3 无效、B11 中途退出丢金币）+ **1 个死代码**（A5 Boss 出场大字，见 §3.1） |
| 证据评审（对 57 项官方断言） | 缺口 4 处（详见 §4） |
| 质量门判定 | **CONCERNS**（详见 `gate_decision.md`） |

> 所有动态结论均来自本机 Chrome 159 headless + CDP，脚本与原始结果已留档：
> `cdp_baseline_probe.mjs` / `cdp_probe_result.json` / `cdp_sim_probe.mjs` / `cdp_sim_result.json` / `evidence/*.png`

---

## 1. 环境与可执行性

### 1.1 官方冒烟脚本的环境阻塞（实测）

| 依赖 | 期望 | 实测结果 |
|---|---|---|
| Node | 可用 | ✅ `v22.22.2`，`npm 10.9.7` |
| `playwright` | `require('playwright')` | ❌ **未安装**：无 `node_modules/`，全局只有 `@tencent/slidep`、`corepack`、`npm`；`npx --no-install playwright` → `npx canceled due to missing packages`；npm 缓存仅有 registry 元数据，无 tarball |
| Playwright 浏览器缓存 | `%LOCALAPPDATA%/ms-playwright` | ❌ 目录不存在 |
| 本机 Chrome | `C:\Program Files\Google\Chrome\Application\chrome.exe` | ✅ 存在，`Chrome/159.0.8154.113` |
| Python（起本地静态服务） | 可用 | ✅ `Python 3.13.14` |

**结论**：按硬约束「不得安装大型依赖」，`npm i playwright` 不在允许范围（会写入 `node_modules/` 并改动仓库依赖面）。因此：

- `tools/adv_smoke_test.js`（57 项断言）**本次未实跑**；其 57 项断言的有效性只能做静态审查（见 §4）。
- 为不把基线停在"纯静态"，改用**零依赖方案**：本机 Chrome `--headless=new --remote-debugging-port` + Node 22 内置 `WebSocket` 直连 CDP，驱动同一份 `src/adventure.js`（同一入口 `adventure.html`，同一 `window.__adv` 调试接口，与官方脚本同源策略：加载后覆写 `requestAnimationFrame` 改为手动 `step()/render()`）。
  - 需要在 Chrome 启动参数里加 `--remote-allow-origins=*`（否则 Node 的 WebSocket 握手被 DevTools 端点拒绝——这是本次踩到的坑，留给后续复用）。
  - 已知限制：未复跑 **触屏/竖屏**（需 `hasTouch` 设备仿真 + CDP `Input.dispatchTouchEvent` 多点序列）与 **素材失败页 `Page.route` 拦截**（CDP 需 `Fetch.enable` 拦截），这两块标记为「基线未复跑」，沿用官方脚本的自述结论但未经独立验证。

### 1.2 本次实跑清单（`cdp_probe_result.json`）

启动本地服务：`python -m http.server 8765 --bind 127.0.0.1`（仓库根目录，只读服务，无写入）。

| # | 检查项 | 结果 | 关键实测值 |
|---|---|---|---|
| B0 | 页面加载 → `G.state==='menu'`（真实 rAF 主循环） | PASS | console.error 0，pageerror 0 |
| B1 | 素材零失败 + 图片键 150 | PASS | `fails=0, imgs=150, total=150`；5 英雄 / 3 地图 / 2 Boss / 4 小怪 |
| B2 | 开局 2s 保护：`start(0,0)` 静止 120 帧 | PASS | `hp=5, guardT≈0.08` |
| B3 | Boss 出场演出：`cine.to=1100 / dur=1.2`，演出后 `cam=1100`、`cine=null`、输入解锁 | PASS | 演出期间 `state='play'`、`boss.state='idle'`、`boss.t>2` |
| B4 | Boss 出场横幅色带高度像素实测 | PASS（结论=**普通 130px**） | `bandTopY=158, bandH=130`；设计 big 分支应为 `bandY=148 / bandH=178` → 见 §3.1 |
| B5 | 三段连击数值 | PASS | `w=124/142/166`，实伤 `10/12/18` |
| B6 | 翻滚无敌帧穿水平弹幕 | PASS | 翻滚 `hp=5` 保持；站桩 `hp=4` |
| B7 | 4 击杀 → 三选一 | PASS | 3 选项、热点 `pick0-2` 可点、选后写 `mods` |
| B8 | 工坊：扣费 / 第 5 英雄 / 存档键 | PASS | `600→480(hp1)→80(hero5)`；不足 → `金币不足`；`ling` 开局 `maxHp=6`；`coast_adv_v1.meta.hero5=true` |
| B9a | 固定种子：同 seed 两次开局词缀/位置一致 | PASS | 词缀串完全一致 |
| B9b | 固定种子 + map3 随机 Boss | **FAIL** | 同 seed 12 次：`magma×6 / void×6` → 种子失效 |
| B10 | 评级 S/A/B/C 与边界 | PASS | `S/A/B/C`；另测「无伤+70s+8 金币+0 连击」→ **仍为 S** |
| B11 | 中途返回主菜单，本局金币是否入账 | **FAIL** | `coinCount=18`，`meta.coins 0 → 0`，**18 枚丢失** |
| B12 | 击杀 Boss → 通关结算 | PASS | 15 金币 → `coinBonus=750`，`meta=20`（含通关 +5），评级 S |
| B13 | 主循环抛错：只 `console.error` 一次 + 画布错误页 | PASS | `consoleErrors=1`，错误页暗底占比 0.68 |

**汇总：total=15 / pass=13 / fail=2 / consoleErrors=1（B13 预期内）**

复跑结果一致（连续两次 13/15，失败项固定为 B9b、B11）→ **不是 flaky**。

### 1.3 复现命令（无需安装任何依赖）

```bash
cd <repo>                                     # 仓库根目录，只读
python -m http.server 8765 --bind 127.0.0.1 &  # 必须与探针在同一 shell 会话内，会话结束服务会退出
node production/polish/qa/cdp_baseline_probe.mjs   # 15 项，约 35s；结果写 cdp_probe_result.json + evidence/*.png
node production/polish/qa/cdp_sim_probe.mjs        # 机器人推演 + Boss 节奏 + 木桩 DPS，约 3~4 分钟
```

> 注：两份探针共用系统临时目录下的 Chrome profile（`os.tmpdir()/coastline_qa_chrome_profile`），**不要并发运行**。Chrome 启动参数里的 `--remote-allow-origins=*` 是必需的，去掉后 Node 的 WebSocket 握手会被 DevTools 拒绝（表现为脚本静默挂住）。

---

## 2. 验收面的静态核查（对照 57 项官方断言）

### 2.1 断言清单结构（静态统计）

`tools/adv_smoke_test.js` 共 862 行，`check(` 出现 **57** 次（与脚本注释「开发页 57 项 / 单文件版 56 项」一致）。分组实际数量：

| 分组 | 断言行 | 条数 | 覆盖内容 |
|---|---|---|---|
| P0-1/2/3 启动·Boss 出场·触屏 | 43 ~ 851 | 15 | 菜单静音、开局保护、Boss 演出/镜头/输入锁/弹幕不出画、竞技场左边界、触屏 9 项 |
| P1-4~P1-10 会话控制·护盾·技能 | 117 ~ 337 | 11 | R 重开、P/Esc 暂停、护盾不回能、技能 reach、大招清场、Boss 接触伤、金币结算/失败记 best、HUD 静音、翻滚躲弹 |
| P2-12/14/15/16 | 249 ~ 749 | 6 | 陨石预警对齐、胜利结算、失败记 best、错误页、加载失败页（仅开发页） |
| A1~A5 手感五件套 | 359 ~ 464 | 6 | hitstop/破绽+35%/白条、三段连击+下劈+翻滚取消、土狼+跳跃缓冲、镜头前瞻、Boss 出场大字 |
| B1~B6 关卡结构 | 438 ~ 592 | 8 | 单向平台、土狼、跳跃缓冲、钩索+回退、可互动物 5 类、zone+精英词缀、预警语言统一、Boss 读招+狂暴换表 |
| C1~C5 系统与留存 | 611 ~ 713 | 8 | 三选一、金币局外成长+第 5 英雄、固定种子、招式练习、评级、工坊热点、贴图朝向 |

### 2.2 未覆盖 / 覆盖偏薄的面

1. **`G.state` 状态机本身**：没有断言「哪些 state 会出现」。因此 A5 依赖 `G.state === 'cine'`（该值永不出现）时测试照样 PASS —— 这是 §3.1 死代码没被发现的原因。
2. **暂停 → 返回主菜单 的金币结算**：只测了 `P`/`Esc` 的 flag 与回菜单（`P1-5`），没测「结算也没结算」。
3. **`?seed=` 的完整复现语义**：`C3` 只断言 map1 的「小怪词缀串一致」，没断言 `map3` 的 Boss 选择、也没断言 `patrolDir`（这两处走 `Math.random`）。
4. **触屏互斥 / 多点**：`P0-3` 用单点 touch 依次点按钮，没有「摇杆按住 + 同时按攻击」的并发用例（真实手机最常见操作），也没断言触屏 UI 在 Boss 演出/三选一面板期间不穿透。
5. **死亡即失败的可达性**：没有断言从 5 血到 0 的完整链路（`dying` → `defeat` → `settleMeta(false)`）——只测了「把 hp 设成 1 再撞」。
6. **结算面板文案与实际数值一致**：`P2-16` 断言内部数值，未断言面板上的 `金币 × 50`、`受伤次数`、`评级文案` 与数值一致。
7. **性能/帧率**：全套无帧耗时断言（属 engineering-lead 的 T-2 范围）。

### 2.3 与 `src/adventure.js` 的接口核对（`window.__adv`）

已导出：`G / IMG / HERO_LIST / MAP_LIST / BOSS_DEFS / MOB_DEFS / render / step / start / menu / toBoss / god / gauge / hp / setX / hitBoss / forceAttack / skip / setInput / assetKeys / enterMenu / setSeed / pickUpgrade / openChoice / startTrain / trainAttack / buyMeta / computeGrade / snapshot`。

- 官方脚本用到的接口全部存在，无「调用未定义方法」风险（`a.HERO_LIST`、`a.BOSS_DEFS.void.attacksEnraged`、`a.snapshot().mods` 等均已核对）。
- **接口侧缺陷（供后续补测试用）**：
  - `skip(sec,{autoplay:true})` **不会处理 `G.choice`**。本次推演实测：一旦累计 4 杀弹出三选一，`update()` 走 `G.choice` 分支提前返回，`runT` 不再推进，`skip(240s)` 只推进约 **11~18 秒**就"原地踏步"到帧数耗尽。→ 任何用 `skip+autoplay` 做回归/自动通关的脚本都会**静默卡死在三选一面板**（`state` 仍为 `play`，不报错）。这是一枚定时炸弹，写入 `bug_triage.md`（BUG-04）。
  - `snapshot()` 未暴露 `G.grade` 的判定分解、未暴露 `G.metaMsg`、未暴露 `G.loadFails`（只能读 `G` 本体），断言可读性一般但可接受。

---

## 3. 本次实跑新发现（详版见 `bug_triage.md`）

### 3.1 A5「Boss 出场大字」是死代码（P2，静态+像素双重取证）

- `src/adventure.js:3118`：`if (G.state === 'cine' && G.cine) { ... big = true; bandH = 178; bandY = 148; }`
- 但 `G.state` 的取值全集只有：`loading / menu / play / dying / victory / defeat`（赋值点：`1626 play`、`958 dying`、`2029 victory`、`2041 defeat`、`3304/3341 menu`、`3351/3368 loading`）。**`'cine'` 从不出现**，全仓库仅此一处引用（grep 只有 1 条命中）。
- 现场表现：Boss 醒来那一刻，玩家看到的是**普通尺寸的跨区横幅**（"熔炉深处 / BOSS 房"，玩家跨进 x≥1140 时由 `showBanner` 触发，`src/adventure.js:2003`），而不是 `bossWake()` 精心拼好的 `G.cine.zoneName + 'BOSS · 熔炉巨灵  地底熔岩的暴君'` 大字（`1161`）。
- 像素取证（B4）：色带 `bandTopY=158 / bandH=130` = 普通分支；设计 big 分支应为 `bandY=148 / bandH=178`。
- 附带观测：`1166` 的飘字 `'BOSS 出现！' + 名称` 用 `b.def.color`（`#ff7a3c`）**无描边**画在 `GY-300`（屏幕 y≈306），在废墟背景+横幅压暗区里几乎读不出来（见 `evidence/ev_01_boss_cine_banner.png` 与 `docs/preview/14b_adv_boss_banner.png`，两者一致）。
- 影响：A5 的「Boss 出场仪式感」这一打磨项**实际未交付**；而官方断言 A5 只查 `G.cine.zoneName/sub/dur/to` 四个字段，**不查绘不绘**，所以门一直是绿的。→ 证据评审结论：**INCOMPLETE**。

### 3.2 固定种子对 map3 无效（P2，实测）

`src/adventure.js:61` `function pick(arr){ return arr[Math.floor(Math.random()*arr.length)]; }` 走 `Math.random`，而 `newRun` 的 Boss 选择 `1611`（`G.map.boss === 'random' ? pick(['magma','void']) : ...`）与 `spawnMob` 的 `patrolDir`（`970`）都调用它。
实测 B9b：`setSeed(424242)` 下 map3 连续 12 次开局 → `magma×6 / void×6`。
影响：`?seed=` 的对外承诺是「复现同一局（小怪词缀 / 三选一 / Boss 选招顺序）」（README 与 `3361` 注释），map3 的 **Boss 本体**无法复现 → 每日种子/复盘/自动回归都不可信。`C3` 只测 map1 词缀，覆盖不到。

### 3.3 中途退出丢金币（P1，实测）

`settleMeta()`（`1941`）只在 `victory`（`2032`）与 `defeat`（`2043`）被调用；`goMenu()`（`1640`）直接 `clearWorld()` 把 `coinCount` 归零，没有任何结算或提示。
实测 B11：`coinCount=18` → `按菜单返回` → `meta.coins` 仍为 0，**18 枚静默丢失**。
影响：本作唯一的局外成长货币来源是「打完一局」。玩家在 Boss 房残血、或随手按了 Esc（`Esc` 在游玩中是暂停，暂停面板第三个按钮是「返回主菜单(Esc)」）就会丢光本局收益，且没有任何确认弹窗。这是最容易被真实玩家投诉的一条。

### 3.4 三选一第二次（8 杀）实际不可达（P2，推演）

`KILLS_PER_BOOST = 4`、每局最多 2 次（`1566-1570`）。但每图小怪只有 4~5 只（`MAP_LIST[].zones[].mobs`），唯一额外兵源是 Boss 的 `summon`（2 只，且仅当玩家距离 >560px 时权重才抬升到 1.4/1.6）。
27 局推演（15 非无敌 + 9 无敌 + 3 金币拆解）里 `choices` 最大值 = 1，`kills` 最大值 = 6 —— **没有任何一局触发过第 2 次三选一**。设计上"每局最多 2 次强化"的第二个强化槽是空头支票。

### 3.5 其它静态发现（不阻塞，已归档）

- `src/adventure.js:59` 与 `:74` **重复声明 `rand()`**：前一份（`Math.random` 版）因函数提升被后者（`rng()` 版）覆盖 → 死代码，且`randi`（`60`）用的是 `rand`，行为上跟随 seed（这点是好的，但可读性陷阱明显）。
- 第 5 英雄「零·影」`frames` 完全复用 `hero3_yezhi`（`170-183`），`drawPlayer`（`2395+`）无任何换色/tint → **局内与夜织像素完全一致**，只有 HUD 名字与配色不同。400 金币的解锁奖励缺少可感知差异。
- 菜单里「工坊花费 400 金币解锁」为**硬编码文案**（`2982`），与 `META_DEFS.hero5.cost=[400]`（`54`）双份维护，改价必失配。
- `grantKill` 精英飘字写「精英击破 金币 +2」（`992`），实际仅额外 `+1`（基础 +1 已在 `991` 计入）——总收益确实是 2，但文案读起来像"这次给了 2"，容易误读。
- 陨石预警圈 `r=62`（`1257`）< 实际伤害半径 `70`（`1410`）——视觉比判定小 8px，边缘站位会被"圈外"打到。
- 跳跃可用窗口：`JUMP_V=-840 / GRAV=2400` → 滞空 0.70s、顶点 147px；陨石要求 `GY-p.y>112`（`1410`）→ 安全窗口只有起跳后 **0.179s ~ 0.521s**（宽 0.34s），而预警圈存在 0.95s。**过早起跳必然落回地面吃伤害**（详见 `playtest_findings.md` §2.3，机器人 0/5 通关 map1 的主因）。

---

## 4. 证据评审（对官方 57 项断言的评审结论）

| Story / 模块 | 断言存在 | 断言充分性 | 判定 |
|---|---|---|---|
| P0-1 Boss 出场演出 | 5 条 | 断言覆盖「状态字段」，**不覆盖「画了什么」**；且此路径已死 | **INCOMPLETE** |
| P0-2 开局保护 | 1 条 | 覆盖（静止 2s hp=5），未覆盖"保护期内攻击不掉血/不受伤" | ADEQUATE |
| P0-3 触屏 | 9 条 | 覆盖单点按钮与摇杆，未覆盖并发多点、竖屏→横屏后热点坐标 | ADEQUATE（有缺口） |
| A1 顿帧 | 1 条 | 覆盖当帧 hitstop 数值区间 | ADEQUATE |
| A2 土狼/缓冲 | 3 条 | 覆盖（土狼 0.1s、落地前 0.12s 缓冲） | ADEQUATE |
| A4 三段连击 | 1 条（打包 3 段+下劈+翻滚取消） | 数值覆盖好；打包成一条，失败定位困难 | ADEQUATE（可读性差） |
| A5 Boss 大字 | 1 条 | **只查 `G.cine` 字段，不查渲染** → 死代码漏过 | **INCOMPLETE** |
| B1-B3 平台/钩索/互动物 | 5 条 | 数值与状态覆盖扎实（含"油桶炸怪 26""宝箱 +5 金币 +25 能量"） | ADEQUATE |
| B4/B6 分区/词缀/预警 | 5 条 | 覆盖 zone 名/数量/平台数/钩点数/互动物数；词缀 1~2 只与 ×1.2 | ADEQUATE |
| B5 Boss 读招/狂暴 | 1 条 | 只跑 10 次抽样的"无相邻重复"；`sameNext===0` 是概率性断言 | **FLAKY 风险**（见 §5） |
| C1 三选一 | 2 条 | 覆盖面板/选项数/热点/写 mods；未覆盖"同 ID 不重复出现" | ADEQUATE |
| C2 局外成长 | 2 条 | 覆盖扣费/解锁/不足提示/localStorage 键；未覆盖"中途退出是否入账" | INCOMPLETE |
| C3 固定种子 | 1 条 | 只覆盖 map1 词缀；map3 Boss、patrolDir 无效 | **INCOMPLETE** |
| C4 练习房 | 1 条 | 覆盖直送/锁 1 血/回满/强制出招 | ADEQUATE |
| C5 评级 | 1 条 | 覆盖 S/A/B/C 四档；未覆盖"最高连击 15 在实战是否可达" | ADEQUATE（数值另议） |
| C2 工坊面板热点 | 1 条 | 覆盖 7 个热点 id 齐全（但 `G.metaOpen` 在渲染后才读，靠顺序脆弱） | ADEQUATE（脆弱） |
| P2-12 加载失败页 | 1 条 | 仅开发页可跑；断言 `imgs===150` | ADEQUATE |

---

## 5. 测试稳定性（flaky）评估

1. **`B5 Boss 读招`**：`sameNext === 0` 依赖 10 次抽样的实际结果。`pickBossAttack` 有"绝不连续重复"硬规则（`1205-1213`），所以它不是纯概率；但在"同表仅剩 1 个可用招"的边界（如 void 护盾 CD 未好时表内可出招变少）仍可能出现 `cand.length===0` 而放行重复。建议改为**跑 200 次取断言**或直接断言规则分支，降低偶然失败面。
2. **`B4 zone`**：`new Set(bossAI.seq).size >= 2` 同属抽样断言。
3. **`C3 固定种子`**：断言通过但语义不全（`Math.random` 分支未覆盖）——不是 flaky，是**假绿**。
4. **`A1 hitstop` 断言区间 `0.05~0.105`**：`hitStop()` 用 `Math.max` 累加 + `HITSTOP_MAX=0.12` 截断（`489`），若上一帧残留 hitstop 未清，可能超出区间。当前用例顺序下稳定，但**用例顺序耦合**（依赖前面用例恰好把 hitstop 清干净），属结构性脆弱。
5. **多文件共享 `localStorage`**：`C2` 直接写 `G.meta` 后再断言 `localStorage.coast_adv_v1`，且脚本**没有在开始时清 localStorage**。证据：官方截图 `docs/preview/14b_adv_boss_banner.png` 的 HUD 上显示「最高 17,777」且「音效:关」，正是前面 `P2-16` 用例（把 best 写成 17777）与静音用例留下的脏状态——说明同一次运行内用例之间已经互相污染，且这份状态会留到下一次运行（本次自建探针用全新 Chrome profile，`best` 为 0，可作对照）。建议 `addInitScript` 里 `localStorage.clear()`。
6. **`skip()+autoplay` 卡死三选一**（§2.3）：不是 flaky，是**必现**，但目前没有任何用例踩到它——因为用例都是手动 `step()`。一旦有人用 `skip` 写自动通关回归就会踩。

---

## 6. 基线建议（按优先级）

1. **P1** 修 `settleMeta` 覆盖「中途退出」（`goMenu` 前结算或弹确认），并补回归用例。
2. **P2** 修 `drawBanner` 的 `G.state==='cine'` 条件（改成 `if (G.cine)`），或在 `update()` 进演出时真的把 `G.state` 设为 `'cine'`（注意 `update()`/`render()` 里所有 `state==='play'` 分支都要跟着改，前者改动面更小 = 推荐改 `drawBanner`）。
3. **P2** `pick()` 改走 `rng()`（`61`），让 `?seed=` 的承诺对 map3 也成立；同时删掉重复的 `rand`（`59`）。
4. **P2** `skip()` 在 `G.choice` 时自动选第一项（或抛错），避免自动回归静默卡死。
5. **P3** 官方脚本补 3 条断言：`G.state` 取值域、退出是否结算、`drawBanner` 的绘制分支（可用 canvas 像素或把 `big` 拆成可测的纯函数）。
6. **P3** 断言前置：`localStorage.clear()`；把打包断言拆成单条。
