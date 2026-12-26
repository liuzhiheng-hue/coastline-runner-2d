# 音频 P0 补丁落盘报告（T-7 第二步）

> 出稿：阮和鸣（audio-director） · 2026-12-26 · 对应任务：T-7 第二步「可以改 src，现在落盘音频 P0」
> 规格来源：`production/polish/audio/p0_patch_spec.md`（§1 S1 整段 + §2 T-01…T-14 + §3 OPT-1/OPT-2）
> 验收判据（QA 可复用）：`production/polish/audio/audio_acceptance.md`

---

## 1. 结论

- **已落盘**：`src/adventure.js`（在 engineering-lead T-8 冻结版之上，BOM + CRLF 保持不变，ES5、零外部音频文件）。
- **实跑验证**：CDP 探针 `audio_verify_probe.mjs` → **22/22 PASS**（含 3 个最坏叠加 `maxPeak` 0.43–0.59 ≤ 0.95、6 招分声指纹、狂暴/破绽/预警族/落地/静音总线）；全程 **console error 0 / 未捕获异常 0 / 网络失败 0**。
- **重打包**：`python build_adventure.py` → `海岸疾跑冒险版.html`；`verify_build_logic.js` + `measure_bundle.js` 复验通过（js/css identical=true、内联 150、缺 0）；单文件版 CDP 冒烟 **5/5 PASS**（menu 0 报错、150 图 0 失败、无外链 script/CSS、音频总线可用）。
- **未验证**：真机听感（iOS / Android / 微信内置浏览器、手机外放盲听分辨 6 招、压缩器是否"闷"）——仍为【待听】，见 §6。
- **未提交**：按要求不 commit / 不 push。

---

## 2. 落盘方式与文件变更

### 2.1 落盘前备份（回滚锚点）

| 文件 | 值 |
|---|---|
| `production/polish/audio/_backup/adventure.T8.js` | T-8 冻结后的 `src/adventure.js` 原样备份：210229 bytes，BOM=是，CRLF 3439，sha256 `e1ec09e93869572634910dad...`（与落盘前源文件逐字节一致） |

### 2.2 落盘工具

`production/polish/audio/apply_p0_patch.mjs`（Node，零依赖）：

1. 读 `src/adventure.js`（UTF-8，断言纯 CRLF）→ 内存转 LF（去 BOM）；
2. 用 `p0_patch_spec.md` §1 的 `S1` 代码块**整段替换**旧音效段（`// ==================== 音效 ====================` 到 `// ==================== 绘制小工具 ====================` 之前；旧 3937 字符 → 新 9736 字符）；
3. 解析并应用 §2 + §3 的 **19 组 old→new 触发点补丁**（任一组 old 命中次数 ≠ 1 立即 abort，不写文件）；
4. 把两处静音点的 `syncMuteBus(); return; }` 升级为 OPT-2（`syncMuteBus(); if (!G.muted) sfx('ui_on'); return; }`）；
5. 结构断言（case 42 / 裸 `sfx('boss')` 0 / `TELE_SFX` 2 / `connect(ac.destination)` 1 / `syncMuteBus` 3 / 各新音触发次数…）+ `new Function(src)` 语法校验；
6. 转回 CRLF + 补 BOM 写回（dry-run 为默认，`--write` 才写）。

落盘命令与输出（节选）：

```
$ node production/polish/audio/apply_p0_patch.mjs --write
S1 replaced: old 3937 chars → new 9736 chars
T pairs applied: 19 / 19
OPT-2 upgraded 2 mute sites
struct: {"cases":42,"bareBossSfx":0,"teleSfx":2,"connectDest":1,"destRefs":2,"syncMuteBus":3,"land":2,"mobWarn":3,"vuln":1,"vulnEnd":1,"enrage":1,"boomTick":1,"bossdie":1,"meteorWarn":1,"uiOn":2,"bossWake":1}
syntax OK (new Function)
out bytes 217154 CR 3502 BOM true
```

### 2.3 改动清单（只碰这些）

| 文件 | 改动 | 落盘后状态 |
|---|---|---|
| `src/adventure.js` | S1 音效段整段替换 + 19 组触发点 + OPT-2 ×2 | 217154 bytes，BOM=是，CRLF 3502 / LF 3502 / 裸 LF 0 / 3503 行；sha256 `10db97bd12c0211d4f93014e...`；`git diff --numstat` = **+245 / −117**（仅该段与触发点，无整文件换行变更）；`node --check` 通过 |
| `海岸疾跑冒险版.html` | `python build_adventure.py` 重打包（产物） | 2436930 bytes（2.32 MB），sha256 `4b47573d84c726310d90a090...`（重打包前为 2430005 bytes / sha256 `d6cb8ff8…`；重打包输出：`inline assets: 300 -> 150 (dropped 150 unused, base64 2883 KB -> 2158 KB)`） |
| `production/polish/audio/*` | 新增：`apply_p0_patch.mjs`、`audio_verify_probe.mjs`、`audio_acceptance.md`、`p0_apply_report.md`、`_backup/adventure.T8.js`、结果 `audio_verify_result.json` / `audio_verify.log` / `single_smoke_result.json` / `single_smoke.log`；更新 `p0_patch_spec.md` 顶部「落盘状态」 | — |

**未动**：`assets/`、`adventure.html`、`src/style.css`、`src/game.js`、`README.md`、`build*.py`、`tools/`、`docs/`、`production/polish/qa/*`、`production/polish/engineering/*`。`git status --short` 中除 `src/adventure.js`、`海岸疾跑冒险版.html` 外，其余 M 项（README / adventure.html / docs/preview/* / style.css / tools/adv_smoke_test.js）均为**其他成员此前已有的未提交改动**，与本补丁无关。

### 2.4 落盘后关键锚点（行号）

| 锚点 | 行 |
|---|---|
| `// ==================== 音效 ====================`（段头） | 338 |
| `ensureBus / outNode / syncMuteBus / getAC` | 353–375 |
| `sfx()` 及其 42 个 case | 413–463 |
| `// ==================== 绘制小工具 ====================` | 465 |
| 落地 `sfx('land')`（平台 / 地面） | 735 / 739 |
| `boom_tick`（自爆精英，紧跟 `sfx('elite')`） | 1083–1084 |
| `mob_warn`（drone / wolf / 近战） | 1164 / 1168 / 1171 |
| `rock_toss`（岩甲兵抛石） | 1195 |
| `boss_wake`（`bossWake`，替代原 `sfx('boss')`） | 1227 |
| `startBossAttack` → `sfx(TELE_SFX[name] \|\| 'boss')` | 1235 |
| `vuln` / `vuln_end`（recover 进出） | 1301 / 1305 |
| `meteor_warn`（陨石落点圈生成） | 1324 |
| `enrage`（damageBoss 狂暴分支） | 1371 |
| `bossdie`（bossDie，OPT-1） | 1386 |
| `orb_fire`（spawnOrb） | 1394 |
| `wave_fire` / `sweep_fire`（spawnWave） | 1399 |
| 静音点：键盘 `KeyM` / 菜单热区 `mute` | 1812 / 1968 |
| `forceTrainAttack` → `sfx(TELE_SFX[name] \|\| 'boss')` | 2020 |

---

## 3. 静态自检（落盘后实测）

```
$ node --check src/adventure.js                       → OK
$ grep -c "case '"            src/adventure.js       → 42   （旧 22，新增 20）
$ grep -n  "sfx('boss')"      src/adventure.js       → 0 处裸调用（仅注释/case 定义 'boss' 兜底）
$ grep -c "TELE_SFX\[name\]"  src/adventure.js       → 2    （startBossAttack / forceTrainAttack）
$ grep -c "syncMuteBus()"     src/adventure.js       → 3    （定义 1 + 键盘 1 + 热区 1）
$ grep -n "connect(ac.destination)" src/adventure.js → 1 行（ensureBus 内 c.connect(ac.destination)）
BOM=是 / CRLF=3502 / LF=3502 / 裸 LF=0 / 3503 行
```

---

## 4. 运行验证（实跑，非推演）

### 4.1 开发版 adventure.html · CDP 断言（`node production/polish/audio/audio_verify_probe.mjs`）

- 结果：**`total=22 pass=22 fail=0`**，`consoleErrors=0`，`pageErrors=0`，`failedRequests=0`；耗时约 **30s**；Chrome 159.0.8154.113（headless=new）；`2026-12-26T01:49Z`。
- 证据：`production/polish/audio/audio_verify_result.json`（结构化）与 `audio_verify.log`（逐条 PASS/FAIL）。
- 摘要（判据与操作见 `audio_acceptance.md` §2）：

| 组 | 实测 |
|---|---|
| 总线/限幅（V1/V1b） | `comp=1, osc>0, ac.state=running`；`masterGain=0.85`；压缩器 `threshold=-16, knee=12, ratio=8, attack=0.003, release=0.12`（与原设计值浮点一致） |
| NOISE（V4） | `bufSec=1.6`（≥1.5） |
| 最坏叠加 maxPeak（V3a/V3b/V3c） | **0.5096**（大招清场，含 `skip(25)` 混音后重置）、**0.4291**（三桶同帧）、**0.5931**（狂暴 4 陨石同帧砸地，实测 `nExplode=4`）——全部 ≤ 0.95 |
| 六招前摇（V5a 练习房 / V5b 自然循环） | magma `{meteor:560, wave:170, summon:320}`、void `{barrage:1200, shield:620, summon:320, sweep:340}`；去重 6 个指纹；无兜底 90 |
| 狂暴（V6） | `enraged=true`，f0 `[150,450,70,140,400,720]` 含 70 |
| 破绽 + 陨石落点（V7/V8） | phase1 `[1400,880,1320]`（含 1400、880）、phase2 `[840,120,…]`（含 840） |
| 冲击波/紫弧斩/弹幕（V9/V10） | wave 含 110；sweep 含 430；barrage `n700=1`（≤2，同帧两发被 60ms 节流合 1） |
| 小怪前摇/抛石/自爆（V11/V12/V13） | 900；210（rocks=3）；`[520,900,220,440,1300,1500,1750,1900]`（elite + boom_tick 四滴答） |
| 落地（V14） | `n190=1`，`onGround=true`，`py=606` |
| 静音（V15，真键盘 KeyM） | 静音：`muted=true, masterGain=0`，静音中跳跃 `Δosc=0`（人确实跳了）；取消：`muted=false, masterGain=0.85, Δosc=1, 末个 f0=660`（ui_on） |

> 说明：探针用**同步 `step()`** 驱动，所有 `tone/noiseSnd` 都排在几乎同一 `currentTime`，因此 `maxPeak` 是**比真机逐帧更狠的保守叠加**；实测 0.43–0.59 说明压缩器（−16dB/8:1）确实把原推演 1.0–1.2 的叠峰压住了。判据是「不削波 ≤0.95」，不是精确峰值（16ms 轮询，见 acceptance §5.4）。

### 4.2 重打包复验

```
$ python build_adventure.py
inline assets: 300 -> 150 (dropped 150 unused, base64 2883 KB -> 2158 KB)
built: ...\海岸疾跑冒险版.html 2.32 MB

$ node production/polish/engineering/tools/verify_build_logic.js
collectKeys() 耗时: 257 ms  返回 key 数: 150
collectKeys 有但 assets/ 缺失: 0 []
源码字符串字面量素材路径: 11 → 不在白名单: 0 / assets 不存在: 0
FX_NAMES: 21 代码实际用到: 21
src/adventure.js 行尾: CRLF  行数: 3503
锚点 adventure.html："<link rel=\"stylesheet\" href=\"src/style.css\">" → 1；"<script src=\"src/adventure.js\"></script>" → 1

$ node production/polish/engineering/tools/measure_bundle.js
file bytes 2436930 (2.32 MB) / gzip 1.63 MB / brotli 1.56 MB
js  identical (CRLF-normalized) : true
css identical (CRLF-normalized) : true
bundle contains CRLF count 3609 (src/adventure.js CRLF: 3502)
js len src/bundle 199285 199285 ; js first diff idx (normalized) -1
内联素材 count 150 ; base64 2.10 MB ; raw 1616 KB
```

### 4.3 单文件版冒烟（`PROBE_MODE=single node production/polish/audio/audio_verify_probe.mjs`）

- 结果：**`total=5 pass=5 fail=0`**，`consoleErrors=0`，`pageErrors=0`；证据 `single_smoke_result.json` / `single_smoke.log`。
- 摘要：加载进 `menu`（0 报错）；`fails=0, imgs=150, keys=150`；无外链 `script[src]` / `link[rel=stylesheet]`（`srcScripts=0, links=0`）；音频总线可用（`comp=1, osc=1, bufSec=1.6, masterGain=0.85`）；进入 `play` 跑 20 帧无异常。

---

## 5. 参数初始值（听感微调时只改这些）

### 5.1 总线 / 限幅（`ensureBus`，src 353–363）

| 参数 | 初始值 | 说明 |
|---|---|---|
| `sfx`（音效汇总 Gain） | `1.0` | 所有 `tone/noiseSnd` 经 `outNode(ac)` 接到这里 |
| `master`（总线增益） | `0.85` | `syncMuteBus()` 在 0 / 0.85 之间切换（静音 = 0） |
| `DynamicsCompressor` | `threshold −16 dB, knee 12, ratio 8:1, attack 3 ms, release 120 ms` | 压缩器在 master 之后、`destination` 之前；`c.connect(ac.destination)` 全文件仅此 1 处 |
| 失败回退 | `BUS=null → outNode 返回 ac.destination` + `console.info('[audio] bus', …)` 一次 | 极老环境无 `DynamicsCompressorNode` 时不崩、直连 |

> 若实听觉得"压扁/发闷"：`threshold −16→−10`、`ratio 8→4`（只改 `ensureBus` 两行）；若觉得不够稳：`master 0.85→0.9`。

### 5.2 合成器（`tone` / `noiseSnd`）

| 参数 | 初始值 |
|---|---|
| `tone` attack | `vol` 在 `t0 → t0 + min(0.012, dur*0.3)` 指数上升（原瞬时起音已加软起音） |
| `noiseSnd` 缓冲 | `NOISE` 长度 `floor(sampleRate × 1.6)`（原 0.6s；覆盖 0.9–1.2s 长音，约 307KB@48k，全局复用单声道） |
| `noiseSnd` attack | `t0` 置 `0.0001` → `t0 + min(0.005, dur*0.25)` 线性升到 `vol`（消起始 click） |
| 既有 case 重标（A-06 / A-02） | 见 `p0_patch_spec.md` §1.2 峰值对照表（单发峰值上限从 0.24 压到 ≤0.10，`explode` 不再高于 `hurt`/预警） |

### 5.3 墙钟节流 `SFX_GAP`（ms；`performance.now()`，不受 hitstop/暂停/后台标签页逻辑时间影响）

```
coin:35  bosshit:30  break:40  heal:60  attack:30  swing:30  land:60
mob_warn:90  orb_fire:60  rock_toss:80  meteor_warn:150  wave_fire:120  sweep_fire:120
tele_meteor:150  tele_wave:150  tele_sweep:150  tele_barrage:120  tele_summon:150  tele_shield:150
enrage:300  vuln:150
（未列出的音效不节流；被节流时不更新 SFX_LOG）
```

### 5.4 新增 20 个音（case：指纹 = 第一个振荡器的起始频率）

| 指纹 Hz | case | 触发点（行） |
|---:|---|---|
| 70 | `enrage` | `damageBoss` 狂暴分支 1371 |
| 80 | `bossdie` | `bossDie` 1386（OPT-1） |
| 95 | `boss_wake` | `bossWake` 1227 |
| 110 / 430 | `wave_fire` / `sweep_fire` | `spawnWave` 1399 |
| 190 | `land` | 落地 735 / 739（阈值 `vy > 620`，仅真正下坠） |
| 210 | `rock_toss` | 岩甲兵 `mobHit` 1195 |
| 320 | `tele_summon` | `startBossAttack`/`forceTrainAttack` 经 `TELE_SFX` |
| 340 | `tele_sweep` | 同上 |
| 560 | `tele_meteor` | 同上 |
| 620 | `tele_shield` | 同上 |
| 660 | `ui_on` | 取消静音（键盘 1812 / 热区 1968，OPT-2） |
| 700 | `orb_fire` | `spawnOrb` 1394 |
| 840 | `vuln_end` | recover → idle 1305 |
| 880 | `vuln` | cast → recover 1301 |
| 900 | `mob_warn` | 小怪进入 windup 1164 / 1168 / 1171 |
| 1200 | `tele_barrage` | `TELE_SFX` |
| 1300/1500/1750/1900 | `boom_tick` | 自爆精英倒计时 1084（一次调用 0/0.18/0.36/0.54s 四滴答） |
| 1400 | `meteor_warn` | 陨石落点圈生成 1324（每轮一次，不逐圈叠） |

---

## 6. 未验证 / 待用户审批 / 下一步

### 6.1 未验证（真机人工项 —— 仍为【待听】）

- iOS Safari / Android Chrome / 微信内置浏览器：清 `localStorage` 冷启 → 首次点「开始」有声；按 `M` 两下取消静音有 `ui_on` 一声。
- 手机外放 30%：Boss 6 招前摇能否盲听分辨；狂暴/破绽是否明显；被陨石砸 vs 被波打是否分得出。
- 压缩器音色（−16dB / 8:1 / 3ms / 120ms）是否"闷/压扁"；`land` 是否偏吵（阈值 620 可调）；`vuln_end` 是否多余。
- 以上全部 22 条 CDP 断言与 5 条单文件冒烟为**实跑**；但所有**频率/峰值/听感**判断仍是代码推演 + 探针度量，不是人耳。

### 6.2 待用户拍板

1. 压缩器初始参数是否接受（−16dB/8:1）——实听若闷，按 §5.1 两行改 −10dB/4:1。
2. 是否需要后续 P1/P2：BGM、三级音量档位、评级揭示音、连击音（见 `audio_polish_backlog.md`）——本轮按批复范围**未做**。
3. 真机试听是否安排（Lean 版可抽 1 台 Android + 1 台 iOS）。

### 6.3 给 QA / 工程的下一步

- QA 全量回归时可直接复用 `node production/polish/audio/audio_verify_probe.mjs`（约 30s，CDP 9334 + 独立 profile；8765 没起服务时探针会自起 Node 静态服务），以及 `PROBE_MODE=single …`（约 8s）。
- 若 QA 后续再改 `src/adventure.js`（非音频部分）：`SFX_GAP` 的键是 case 名、`TELE_SFX` 的键是招式名——改名/新增招式需同步这两张表；`ensureBus` 之后所有新音必须走 `tone/noiseSnd/sfx`，**不要**再直接 `connect(ac.destination)`。
- `adventure.html` 仍引用 `src/adventure.js`，无需改 HTML。

---

## 7. 回滚方法（⚠️ 禁止 `git checkout -- src/adventure.js`）

工作区还有其他成员**未提交**的修复；`git checkout -- src/adventure.js` 会把这些一并抹掉。正确回滚：

```bash
cd C:/Users/22792/WorkBuddy/2026-12-25-21-59-09/coastline-runner-2d
# ① 恢复 T-8 冻结态的 src/adventure.js（逐字节等于落盘前）
cp production/polish/audio/_backup/adventure.T8.js src/adventure.js
# ② 重新打包，让单文件版回到对应状态
python build_adventure.py
# （可选）复验：node --check src/adventure.js 且 sha256 前缀应为 e1ec09e938695726
```

- 只回滚单文件产物：改回 `src/adventure.js` 后重跑 `python build_adventure.py` 即可（不要手工改 `海岸疾跑冒险版.html`）。
- 仅回滚某个新音（如觉得 `land` 太吵）：按 §5.3/§5.4 定位行号改/删对应一行即可，不必整段回滚；删 `land` 的两个 `if (lvP > 620) sfx('land');` 后 `T-13` 的 `var lvP/lvG` 留存也无副作用。
