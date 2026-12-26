# 音频 P0 验收判据（QA 可复用）· 冒险版

> 出稿：阮和鸣（audio-director） · 任务：T-7 第二步 · 2026-12-26
> 对应补丁：`production/polish/audio/p0_patch_spec.md`（S1 核心音频段 + T-01…T-14 + OPT-1/OPT-2）
> 判据实现在 **`production/polish/audio/audio_verify_probe.mjs`**（零外部依赖 raw CDP 探针）；最近一次实跑 **22/22 PASS**，单文件版冒烟 **5/5 PASS**。

---

## 1. 怎么跑（QA 直接复用）

```bash
cd C:/Users/22792/WorkBuddy/2026-12-25-21-59-09/coastline-runner-2d

# ① 开发版 adventure.html：音频 P0 断言 V1–V15（约 30s）
node production/polish/audio/audio_verify_probe.mjs
#   → 写 production/polish/audio/audio_verify_result.json（stdout 同步可看 PASS/FAIL）

# ② 单文件版 海岸疾跑冒险版.html：加载冒烟（约 8s）
PROBE_MODE=single node production/polish/audio/audio_verify_probe.mjs
#   → 写 production/polish/audio/single_smoke_result.json
```

| 前提 | 说明 |
|---|---|
| Node | ≥ 22（需全局 `WebSocket` / `fetch`；实测 v22.22.2） |
| Chrome | 默认 `C:/Program Files/Google/Chrome/Application/chrome.exe`（`CHROME_PATH` 可覆盖） |
| 静态服务 | 探针会先探 `http://127.0.0.1:8765/adventure.html`：**已在跑（QA 的 `serve_tuned.py`）就直接复用**；没跑就自起一个 Node 静态服务（仓库根，含 `assets/`、非 ASCII 文件名） |
| 互不干扰 | 探针用 **CDP 9334** + 独立 profile `%TEMP%/coastline_audio_verify_profile`（**不碰** QA 基线探针的 9333 / `coastline_qa_chrome_profile`）——因为静音用例会按 `M` 键写 `localStorage.coast_adv_v1.muted` |
| 环境变量 | `ADV_URL`（默认 `http://127.0.0.1:8765/adventure.html`）、`CDP_PORT`（默认 9334）、`CHROME_PATH`、`PROBE_MODE=single` |
| 只读性 | 探针对仓库**只读**（只写上面两个结果 JSON；`src/`、产物、`assets/` 均不动） |
| 退出码 | 全 PASS → 0；有 FAIL → 1；异常 → 2 |

> 探针内部：Chrome `--headless=new --mute-audio --autoplay-policy=no-user-gesture-required` 起页 → `Page.addScriptToEvaluateOnNewDocument` 注入（见 §5）→ 等 `__adv.G.state==='menu'` → 冻结 rAF → 全部用 `__adv.step / __adv.skip / __adv.start / __adv.toBoss / __adv.hitBoss / __adv.forceAttack / __adv.trainAttack / __adv.startTrain / __adv.setSeed` 确定性驱动。

---

## 2. 判据矩阵（实跑结果 = 2026-12-26 最后一次）

| ID | 验收项（对应 P0 项） | 探针操作（页面内） | 判据 | 最近实测 | 结果 |
|---|---|---|---|---|---|
| A0 | 页面可加载 | 导航 → 等 `__adv.G.state==='menu'` | menu 且 0 异常 | consoleErrors 0 / pageErrors 0 | PASS |
| A0b | 素材 | 读 `G.loadFails / Object.keys(IMG)` | fails=0、imgs=150 | `{fails:0,imgs:150,total:150,keys:150}` | PASS |
| V2 | 直连 destination 已消除（A-01） | 只读 `src/adventure.js` 文本 | `connect(ac.destination)`=1；`case '`=42；裸 `sfx('boss')`=0；`TELE_SFX[name]`=2；`syncMuteBus()`=3 | `{caseN:42,bareBoss:0,teleSfx:2,connectDest:1,syncMuteBus:3}` | PASS |
| V1 | 总线存在（A-01） | 预热（跳+翻滚）→ 读 `__alog` | `comp>=1 && osc>0`，AC state=running | `{osc:1,noise:1,comp:1,acState:'running'}` | PASS |
| V1b | 链路参数（A-01） | connect 拦截到 `masterGain → DynamicsCompressorNode` 时读参数 | master=0.85；threshold=-16、knee=12、ratio=8、attack=0.003、release=0.12 | `{threshold:-16,knee:12,ratio:8,attack:0.003000000026,release:0.119999997}` | PASS |
| V4 | NOISE 缓冲加长（A-08） | 读 `__alog.bufSec` | `>= 1.5`（实现 1.6s） | `1.6` | PASS |
| V3a | 大招清场不削波（A-01，最坏①） | `start(2,0); skip(25,{autoplay:true,god:true})`（混音路过）→ `sleep 1.5s` → 重置 peak → `start(2,0); setX(720); gauge(100); just.ult=true; step(1); step(45)` → `sleep 1.5s` | `maxPeak <= 0.95` | `0.5096`（pre skip 本轮到 victory） | PASS |
| V3b | 三桶同帧不削波（A-01，最坏②，构造） | `start(2,0)` → map1 三只桶聚到 `x0/x0+24/x0+48` → `setX(x0-16); face=1; just.attack=true; step(20)` → `sleep 1.4s` | 3 桶全爆 且 `maxPeak <= 0.95` | `0.4291`，deadBars=3 | PASS |
| V3c | 狂暴 4 陨石同帧不削波（A-01，最坏③，真实出招） | `start(0,0); toBoss(); step(90)` → `hp=floor(0.4max)+1; hitBoss(10)` → 重置 peak → `forceAttack('meteor'); step(180)` → `sleep 1.7s` | enraged=true、f0 含 1400、`maxPeak <= 0.95` | `0.5931`，nExplode=4（4 陨石同帧砸地） | PASS |
| V5a | 六招前摇分声（A-04）真实路径①：练习房 | 两只 Boss（map1=magma / map2=void）各 `startTrain(0,mi)` → 6 次 `trainAttack(i)`（每次间 `sleep 220ms`）读 `f0[0]` | magma `[560,170,320,170,170,320]`；void `[1200,1200,620,1200,340,620]`；去重后 6 个指纹 | 与判据逐项相等 | PASS |
| V5b | 六招前摇分声（A-04）真实路径②：自然循环 | `setSeed(20261226); start(0,mi); toBoss(); step(90); G.mobs.length=0` → 44 轮 `{busy-wait 170ms; G.boss.state='idle'; t=0.0001; step(1)}` 读 `action` 与 `f0[0]` | 两 Boss 合计覆盖 6 招；每招 f0 = `{meteor:560,wave:170,summon:320,barrage:1200,sweep:340,shield:620}`；无兜底 90；无 `:empty`（节流漏采） | magma `{meteor:560,wave:170,summon:320}`；void `{barrage:1200,shield:620,summon:320,sweep:340}`；mism=[] | PASS |
| V6 | 狂暴音（A-03） | （承上或新开）`hp=floor(0.4max)+1; hitBoss(10)` | `enraged===true` 且 f0 含 `70` | `{enraged:true,hp:59,maxHp:170,f0:[150,450,70,140,400,720]}` | PASS |
| V7 | 破绽开/合（A-03） | 承 V6：`forceAttack('meteor'); step(70)` → 再 `step(40)` | 含 `880`（vuln）且随后含 `840`（vuln_end） | phase1 `[1400,880,1320]`，phase2 `[840,120,240,…]` | PASS |
| V8 | 陨石落点音（A-05） | 同 V7 | 含 `1400`（meteor_warn） | phase1 含 1400 | PASS |
| V9 | 冲击波 / 紫弧斩生成（A-05） | `forceAttack('wave'); step(70)`；`forceAttack('sweep'); step(70)` | wave 含 `110`；sweep 含 `430` | wave `[110,880,1320]`；sweep `[430,880,1320]` | PASS |
| V10 | 弹幕出弹合声（A-05/A-12） | `forceAttack('barrage'); step(70)` | `700` 出现 1–2 次（同帧两发被 60ms 节流合 1） | `n700=1`，orbs=4 | PASS |
| V11 | 小怪前摇（A-05） | `start(0,0)` → 取首只 wolf，`setX(m.x+90); step(60)` | f0 含 `900`（mob_warn） | `[900,210]` | PASS |
| V12 | 岩甲兵抛石（A-05） | `start(0,2)` → 取首只 golem（清 affix），`setX(m.x+100); step(90)` | f0 含 `210`（rock_toss） | `[900,210,180,360]`，rocks=3 | PASS |
| V13 | 自爆精英倒计时（A-05） | `start(0,2)` → 取首只地面小怪改 `affix='volatile'; hp=1`，放到 `p.x+80`，`just.attack=true; step(14)` | f0 含 `220` 且含 `1300,1500,1750,1900` | `[520,900,220,440,1300,1500,1750,1900]`，mstate=boom | PASS |
| V14 | 玩家落地（A-05/A-11） | `start(0,0); god(true); setX(550); p.y=200; vy=0; onGround=false; step(60)` | f0 中 `190` **恰好 1 次** 且已着地 | `n190=1, onGround=true, py=606` | PASS |
| V15 | 静音即止 + 总线即时压 0 + 取消静音确认（A-01/A-22/OPT-2） | 真实键盘路径：`dispatchEvent(new KeyboardEvent('keydown',{code:'KeyM'}))` 两次，中间做一次静音中跳跃 | 静音后 `muted=true`、`master.gain=0`、跳跃 `Δosc=0`；再按 `M` → `muted=false`、`master.gain=0.85`、`Δosc>=1` 且末个 f0=`660`（ui_on） | `{muted0:true,mg0:0,jumpedMuted:true,deltaMuted:0,muted1:false,mg1:0.85,deltaUnmute:1,lastF0:660}` | PASS |
| V0 | 全程零报错 | 汇总 CDP 事件 | console error=0、未捕获异常=0、网络失败=0 | 全 0 | PASS |

单文件版冒烟（`PROBE_MODE=single`）：A0（menu 0 报错）/ A0b（150 图 0 失败）/ **S1** 无外链 `script[src]` 与 `link[rel=stylesheet]`（全内联）/ **S2** 单文件版音频总线可用（`comp>=1, osc>0, bufSec>=1.5, masterGain=0.85`）/ **S3** 进入 `play` 跑 20 帧无异常 → **5/5 PASS**（`single_smoke_result.json`）。

---

## 3. 音色指纹（`__alog.f0[0]`：该音效第一个振荡器的起始频率）

| Hz | case | Hz | case |
|---:|---|---:|---|
| 70 | `enrage` | 210 | `rock_toss` |
| 80 | `bossdie` | 220 | `elite`（改后） |
| 90 | `boss`（兜底；正常不应出现） | 320 | `tele_summon` |
| 95 | `boss_wake` | 340 | `tele_sweep` |
| 110 | `wave_fire` | 430 | `sweep_fire` |
| 170 | `tele_wave` | 560 | `tele_meteor` |
| 190 | `land` | 620 | `tele_shield` |
| 660 | `ui_on`（取消静音） | 700 | `orb_fire` |
| 840 | `vuln_end` | 880 | `vuln` |
| 900 | `mob_warn` | 1200 | `tele_barrage` |
| 1300/1500/1750/1900 | `boom_tick`（一次调用连推 4 声） | 1400 | `meteor_warn` |

> 既有音指纹（用于区分，不是缺陷）：180=`ult`/`break` 起点、523=`win`/`upgrade`、300=`skill`、520=`attack`、150=`bosshit`、200=`hurt`、330/480=`jump`/`jump2`、500=`shieldup`、760=`block`、980=`coin`、660=`heal`。

---

## 4. 实跑记录与证据文件

| 文件 | 内容 |
|---|---|
| `audio_verify_probe.mjs` | 探针源码（零依赖 raw CDP；含自起静态服务、注入脚本、V 断言） |
| `audio_verify_result.json` / `audio_verify.log` | 开发版最近一次实跑：`total=22 pass=22 fail=0`，Chrome 159.0.8154.113，`2026-12-26T01:49Z` |
| `single_smoke_result.json` / `single_smoke.log` | 单文件版冒烟：`total=5 pass=5 fail=0` |

复跑只需上面两条命令；同一台机器结果可复现（V5b 固定种子 20261226；其余断言不依赖随机）。

---

## 5. 实现细节与已知坑（QA 排障用）

1. **注入（`Page.addScriptToEvaluateOnNewDocument`，页面脚本前）**：只在页面里拦 `AudioContext.prototype.createOscillator / createBufferSource / createDynamicsCompressor / createBuffer` 与 `AudioNode.prototype.connect`，**不改源文件**。`__alog = {osc, noise, comp, bufSec, f0[], maxPeak, ac, master, cfg, errs}`。
   - `f0`：每个振荡器 `frequency.setValueAtTime` 的第一个值（`Math.round`）。
   - `maxPeak`：`connect(destination)` 时把输出改挂一个 `AnalyserNode`（直通，不改声音），`setInterval(16ms)` 读 `getFloatTimeDomainData(2048)` 取绝对值最大。**是压缩器之后的成品输出**。
   - `master`/`cfg`：拦到 `gainNode.connect(DynamicsCompressorNode)` 时记下 `masterGain` 与该压缩器参数。
2. **`__adv.forceAttack(name)` 不播前摇音**：它只写 `b.action / b.state='windup' / b.t=0.35`，**绕过 `startBossAttack`**（后者才 `sfx(TELE_SFX[name]||'boss')`）。所以六招前摇指纹必须走两条真实生产路径：**V5a** 练习房 `trainAttack(i)`（`forceTrainAttack` 内同一行 `sfx(TELE_SFX[name])`；magma 把 barrage/sweep 映射到 wave、shield 映射到 summon，void 把 meteor/wave 映射到 barrage、summon 映射到 shield → 两只 Boss 合起来正好覆盖 6 个指纹）、**V5b** 自然循环（`boss.state='idle'; boss.t=0.0001; step(1)` → `updateBoss → startBossAttack(pickBossAttack())`）。`forceAttack` 仍用于 V7–V10 测「出招那一刻」的生成音（1400/110/430/700）与破绽（880/840）。
3. **墙钟节流（A-12）会吃掉同步循环里的重复音**：`SFX_GAP` 用 `performance.now()`，同一段同步 JS 里连发同名音第二次起会被吞（且被吞时不更新 `SFX_LOG`）。所以：
   - V5a 每次 `trainAttack` 之间 `sleep 220ms`；V5b 每轮 `busy-wait 170ms`（> 最大 gap 150ms）；
   - V9/V10/V11… 之间 `sleep 170ms`；
   - 被吞的音**不出现在 `f0` 里**，故断言只判「含/次数上限」，不判次数下界（V10 用 `1 <= n700 <= 2`）。
4. **同步 step 会把整段音效排到几乎同一 `currentTime`**：`step(45)` 在几毫秒墙钟内跑完，所有 `tone/noiseSnd` 都 `ac.currentTime + when` ≈ 同一时刻。因此 `maxPeak` 是**比真实游玩更狠的保守叠加**（V3a/b/c 实测 0.43–0.59，而真机逐帧叠加上界按 mix 评审推演 ≈1.0–1.2 已被压缩器压到 <0.6）。判据取「不削波」`<=0.95` 而非精确峰值；`AnalyserNode` 16ms 轮询对 20–300Hz 足够，对极短瞬态可能略低估。
5. **音效隔离**：V5b / V6 之后先 `G.mobs.length=0; G.orbs.length=0;`，否则邻近小怪 `mob_warn`(900) / 出弹 `orb_fire`(700) 会掺进 `f0[0]`（已在 V5b 踩到过：void `summon` 被 cultist 的 700 顶掉）。
6. **`startTrain` 会留下 `G.train=true`**（之后 `start()` 仍进练习房）→ 探针每次 `start/startTrain` 前显式 `G.train=false`（或 `startTrain`）并在 V5 后复位；`setSeed` 会留 `G.seedFixed=true` → V5b 后复位 `seedFixed=false`。
7. **AudioContext 需 `running`**：探针预热后若 `ac.state!=='running'` 会 `resume()` 再等 500ms（`--autoplay-policy=no-user-gesture-required` 下实测直接 running）。
8. **maxPeak 读取要真实等待**：场景用 `step()` 同步触发后 `sleep 1.4–1.7s` 让音频线程渲染，再读 `__alog.maxPeak`；读完再开下一个场景（中间重新清零）。
9. **静音用例走真键盘**：`window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyM'}))` 命中 `bindInput` 的 `keydown` 监听（`KEYMAP.KeyM='mute'`）→ `G.muted 取反 + saveState() + syncMuteBus() + 取消静音时 sfx('ui_on')`。所以探针用独立 profile，避免把 `muted:true` 留给 QA 基线探针。
10. **V16（静音瞬间把尾巴切没）不是断言项**：`master.gain` 直接置 0 已由 V15 的 `mg0===0` 证明；"听完 `win` 尾巴立刻消失"属听感/录屏项。

---

## 6. 真机人工项（不可自动化，仍未验证 ——【待听】）

- iOS Safari / Android Chrome / 微信内置浏览器 各 1 次：清 `localStorage` 冷启 → 首次点「开始」有声；按 `M` 两下 → 取消静音是否"叮"一声（`ui_on` 660→880）。
- 手机外放 30% 音量：Boss 战 6 招前摇能否**盲听分辨**（至少区分 上升啸叫=陨石 / 下滑=冲击波 / 高频唰=紫弧斩 / 点射=弹幕 / 低频轰=盾 / 往返=召唤）。
- 狂暴（70Hz 轰+上扫警笛）与破绽（880 双上行"叮铃"）是否明显；被陨石砸 vs 被波打是否分得出。
- 狂暴 4 陨石 + 同时被击：无破音/爆音（探针已证程序峰值 ≤0.6，真机扬声器响度另说）。
- 压缩器 −16dB/8:1/3ms/120ms 是否"压扁/发闷"（若闷：`threshold -16→-10`、`ratio 8→4`，只改 `ensureBus` 两行，见 spec §8）。
