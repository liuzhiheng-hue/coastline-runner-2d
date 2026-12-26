# 海岸疾跑 2D · 冒险版 音频打磨待办（Backlog）

> 审计人：阮和鸣（audio-director） · Phase 6 打磨 · 目标平台 Web + 手机横屏浏览器
> 约束：**全部建议仍用 WebAudio 现场合成**（不引入任何音频资产，保持 README:288「没有独立音频文件」的说法成立），只改 `src/adventure.js` 的音频段（335–404 及触发点），**不改 assets / 构建脚本 / 跑酷版**。
> 本文件只是**待办与参数建议**，本轮**未修改 src/**。所有参数给的是"可直接抄进 `sfx()` switch 的初值"，需实听后微调（未实听，标 `【待听】`）。
> 关联文档：`audio_event_matrix.md`（覆盖矩阵/缺失项）、`mix_and_loudness_review.md`（混音/响度/平台风险）。

---

## Top 5（若只做 5 件事）

| 序 | ID | 问题一句话 | 为什么排前面 | 改动量 |
|---|---|---|---|---|
| 1 | **A-01** | 无 master 总线 / 无限幅，4 条真实路径会硬削波（大招清场、3 桶连锁、练习连按、狂暴四陨石） | 唯一"结构性"问题；一次改动同时消除所有削波并为后续音量档位/淡入铺路 | 约 35 行 |
| 2 | **A-02** | 所有"危险/状态"类音都是低频主导（`boss` 90→55Hz、`explode` 120→40、`hurt` 200→60…），恰是手机扬声器最差频段；奖励类反而是高频清脆音 | 目标平台是手机浏览器；不修则**最该被听见的音在真机上最听不见**，与设计意图相反 | 每个受影响的 case 加 1–2 行谐波层 |
| 3 | **A-03** | Boss **狂暴**（1302）与**破绽**（1236）两个最关键的阶段/博弈反馈**完全无音** | 整局唯一机制突变 + 核心输出窗口，均纯视觉；且无 BGM 可依赖 | 新增 2 个 case + 2 行调用 |
| 4 | **A-04** | 6 个 Boss 招式共用同一个前摇音 `boss`（1172），且与出场音（1165）同音同形；陨石(要跳/走)与冲击波/紫弧斩(要滚/跳)应对方式相反 | 听觉上**无法分辨**该"跳"还是该"滚"= 现版本音频对 Boss 战决策零贡献 | 拆 1 行为按招式分派 + 新增 4 个 case |
| 5 | **A-05** | 预警族**全无音**：陨石落点 0.95s（1253）、冲击波/紫弧斩/弹幕生成（1259–1270）、小怪前摇 0.30–0.40s（1104/1108/1111）、岩甲兵抛石（1134）、自爆倒计时过程（1020–1025） | 这些事件的反应窗口 0.3–0.95s，纯视觉在手机小屏 + 多目标并发下容易漏读；其中自爆还叠加了"起点音只有 0.24s"的尴尬 | 新增 4–5 个 case + 5–7 处调用（建议加节流） |

> 做完 Top 5 的预期效果【推演】：Boss 战"听得懂"（听前摇分招 → 听破绽 → 听狂暴）；手机上危险音不再消失；并发不再削波；奖励/受击层级自洽。玩家手感层面的"打击感"**不需要改**（`bosshit`/`hurt`/`explode` 的参数本身是合理的）。
> 不建议在本轮做的：BGM/音乐（需用户拍板，见 §需拍板）、音量滑条 UI（涉及菜单布局，交主理人/美术确认）、触屏震动（不在音频范围）。

---

## P0（阻断级 / 强烈建议本轮修）

### A-01 · 无总线与限幅 → 削波（结构性）
| 项 | 内容 |
|---|---|
| 位置 | `src/adventure.js:336`（`AC/NOISE` 声明）、`337–341`（`getAC`）、`354`、`374`（两处 `connect(ac.destination)`） |
| 现状 | 每个音直连 `ac.destination`；无 master Gain、无 `DynamicsCompressorNode`。单发峰值 0.045–0.24，但同帧叠加可到 **1.0–1.2**（`mix_and_loudness_review.md` §3：大招清场 884+994+1296+1473；3 桶连锁 1473；`forceTrainAttack` 连按 1938；狂暴四陨石 1254+1407） |
| 建议改法 | 第一次 `getAC()` 成功时建总线并缓存：`BUS = { sfx: ac.createGain(), master: ac.createGain(), lim: ac.createDynamicsCompressor() }`；`sfx.gain=1.0`、`master.gain=0.85`；`lim.threshold.value=-16; lim.knee.value=12; lim.ratio.value=8; lim.attack.value=0.003; lim.release.value=0.12`；连线 `sfx→master→lim→destination`；`tone()`/`noiseSnd()` 里的 `g.connect(ac.destination)` 改为 `g.connect(BUS.sfx)`（若 `BUS` 为空则回退 `ac.destination`，保证健壮）；`G.muted` 早退逻辑保留不动（仍先于建节点） |
| 参数建议 | 阈值 −16dB / 压缩比 8:1 足够压住 3–4 路叠加而不动单发音色【待听】；若担心 `ult` 被压闷，可给 `ult` 单独 `vol` 由 0.07→0.06、`explode` noise 0.16→0.11（见 A-06） |
| 验证 | ① `node --check src/adventure.js`；② 静态：`grep -n "ac.destination" src/adventure.js` 应只剩总线一处；③ CDP：加载页注入 `AudioContext` 包装器记录 `createDynamicsCompressor` 调用=1；④ 削波：`OfflineAudioContext` 或真机录屏回放 §3 的 5 个最坏场景，取输出 max ≤ 0.99 |

### A-02 · "危险类"音效在手机扬声器上听不见（低频依赖）
| 项 | 内容 |
|---|---|
| 位置 | `380–402`：`boss`(392, 90→55)、`explode`(391, 120→40)、`hurt`(385, 200→60)、`bosshit`(390, 150→80)、`lose`(394, 400→90)、`elite`(401, 140→420)、`break`(386, 180→90)、`block`(389, 760→420 尚可) |
| 现状 | 这些 cue 的基频落在 40–200Hz；手机小扬声器 ~300Hz 以下滚降 −10dB 级【推演】。结果：最需要听清的"被打了 / Boss 动手了 / 爆炸了"在真机最弱；反而是 `coin`(980/1480) 最清晰 |
| 建议改法 | 给每个低频 cue 叠一层 **2×–4× 谐波层**（正弦/三角，峰值为主层的 40–60%），让手机也能听到"音高走向"：<br>· `boss`：+ `tone(180, 110, 0.9, 'triangle', 0.05)`、`tone(360, 220, 0.9, 'triangle', 0.03)`<br>· `explode`：+ `tone(240, 120, 0.32, 'triangle', 0.05)`；noise cutoff 900→1600、vol 0.16→0.11<br>· `hurt`：+ `tone(600, 300, 0.2, 'square', 0.035)`；noise 0.12→0.09<br>· `bosshit`：+ `tone(450, 260, 0.08, 'square', 0.04)`<br>· `lose`：+ `tone(800, 200, 0.6, 'triangle', 0.045)`<br>· `elite`：起始改 220→560（不再 140 起），`vol` 0.06→0.085<br>· `break`：+ `tone(360, 180, 0.1, 'triangle', 0.04)` |
| 验证 | ① 真机（至少 1 iOS Safari + 1 Android Chrome + 微信内置）在**媒体音量 50%** 下逐个听；② 离线模拟：对输出串一条 `BiquadFilter(highpass, 350Hz)` 后比较各 cue 是否仍可辨（可作为 QA 的自动化"手机喇叭模拟"项） |

### A-03 · Boss 狂暴 & 破绽窗口无音
| 项 | 内容 |
|---|---|
| 位置 | 狂暴：`1302–1305`（`if (!b.enraged && b.hp <= b.maxHp * 0.4) { b.enraged = true; addText(...'狂暴!'...); shake(0.4,10); addFx('hit_red', ...) }`，**无 sfx**）；破绽：`1236–1237`（`b.state='recover'; ... addText('破绽!')`，**无 sfx**）；破绽结束 `1239–1241` 也无音 |
| 现状 | 两个最关键的 Boss 状态变化只有文字与局部特效；`damageBoss` 对破绽命中只是飘字区别（1294 `bonus>0 ? '破绽 -'`），音效与普通命中同为 `bosshit`(1296) |
| 建议改法 | ① 1303 处加 `sfx('enrage')`；新增 case：`case 'enrage': tone(70, 34, 1.10, 'sawtooth', 0.10); tone(140, 69, 1.10, 'square', 0.05); tone(400, 720, 0.50, 'triangle', 0.07, 0.05); tone(720, 520, 0.45, 'triangle', 0.06, 0.55); noiseSnd(0.55, 0.11, 0, 420); break;`（低轰 + 上扫"警笛"两段；与 `boss` 的"静默下滑"完全相反方向 → 不混淆）<br>② 1237 处加 `sfx('vuln')`；新增：`case 'vuln': tone(880, 1320, 0.12, 'triangle', 0.08); tone(1320, 1760, 0.14, 'triangle', 0.075, 0.10); break;`（双上行高音"叮铃"；现有最高音只有 coin 980/1480 的 0.04，音量与走向都不同）<br>③（可选）破绽结束 `1241` 加 `sfx('vuln_end')`：`tone(660, 440, 0.10, 'triangle', 0.05)` |
| 验证 | `grep -n "sfx('enrage')\|sfx('vuln')"` 命中 1303/1237；运行时用 `__adv.hitBoss(70)` 把 Boss 打到 ≤40% 监听是否触发 `enrage`；`__adv.forceAttack('meteor')` 后等 1.1s（windup 0.75 + cast 0.35）监听 `vuln`（`__adv.G.boss.state` 变 `recover` 同一帧） |

### A-04 · 六招共用一个前摇音（无法从听觉区分招式）
| 项 | 内容 |
|---|---|
| 位置 | `1172`（`startBossAttack` 无条件 `sfx('boss')`）、`1165`（`bossWake` 同音 `boss`）、`1938`（`forceTrainAttack` 同音 `boss`）；招式名表 `284–287` |
| 现状 | "陨石落石/熔岩冲击波/召唤援兵/虚空弹幕/紫弧斩/虚空护盾" 的前摇音**完全相同**（`boss`，saw 90→55 0.9s + noise LP500）；且 Boss 出场也是它，出场后 1.1s（`t = 1.1 + CINE_DUR`，1157）又播一次 → 出场与第一招前摇"同音连播" |
| 建议改法 | 1172 改为查表：`sfx(TELE_SFX[name] || 'boss')`，`var TELE_SFX = { meteor:'tele_meteor', wave:'tele_wave', summon:'tele_summon', barrage:'tele_barrage', sweep:'tele_sweep', shield:'shieldup' };`（`shield` 已有 shieldup 1277，可在 1172 不再出音或保留）；1165 出场改 `sfx('boss_wake')`（沿用现 `boss` 但低音量 0.08，与新前摇音解绑）；`1938` 同样走 `TELE_SFX`。新增 case（均 ≤0.20 峰值）：<br>· `tele_meteor`: `tone(520, 1040, 0.42, 'sine', 0.07); tone(260, 520, 0.42, 'triangle', 0.05); noiseSnd(0.35, 0.05, 0, 2400);`（上行啸叫 = 坠物）<br>· `tele_wave`: `tone(180, 90, 0.38, 'sawtooth', 0.09); tone(360, 180, 0.38, 'square', 0.04); noiseSnd(0.35, 0.08, 0, 600);`（下滑 = 地面推进）<br>· `tele_sweep`: `tone(300, 1500, 0.30, 'triangle', 0.075); noiseSnd(0.28, 0.09, 0, 3600);`（上扫"唰" = 斩击）<br>· `tele_barrage`: `tone(1200, 900, 0.05, 'square', 0.045); tone(1200, 900, 0.05, 'square', 0.04, 0.08); tone(1200, 900, 0.05, 'square', 0.04, 0.16); tone(600, 450, 0.05, 'square', 0.04, 0.24);`（机械点射）<br>· `tele_summon`: `tone(300, 620, 0.30, 'square', 0.05); tone(620, 300, 0.25, 'triangle', 0.05, 0.30);`（往返 = 召唤） |
| 验证 | `__adv.forceAttack('meteor'|'wave'|'summon'|'barrage'|'sweep'|'shield')` 各听一次，要求 6 个前摇**两两可辨**（盲听 5/6 正确）；`grep -n "TELE_SFX"` |

### A-05 · 预警族（落点 / 生成 / 小怪前摇 / 倒计时过程）无音
| 项 | 内容 |
|---|---|
| 位置 | 陨石圈 `1253–1258`；冲击波/紫弧斩/弹幕生成 `1259–1270`（+ `spawnWave` 1328、`spawnOrb` 1325 本身无音）；小怪 `windup` 进入点 `1104`、`1108`、`1111`；岩甲兵抛石 `1134–1136`；自爆倒计时 `1020–1025`（只有起点 `elite` 0.24s） |
| 现状 | 全部只有视觉（收缩圈、紫色波、弹幕、前摇发光点、红圈） |
| 建议改法 | ① 落点=视觉已有，加"生成瞬间"音即可（不逐圈播，避免 3–4 圈同帧叠）：`1253` 循环后 `sfx('tele_meteor')` 已由 A-04 覆盖；另在 `spawnWave`（1328）加一次性 `sfx('wave_fire')`：`tone(120, 80, 0.3, 'sawtooth', 0.07); noiseSnd(0.3, 0.07, 0, 700)`（若 A-04 前摇已够，可只保留 `tele_wave` 不重复）；`spawnOrb`（1325）**不逐发加音**，改在 `executeBossAttack` 的 `barrage` 分支起点已有 `tele_barrage` → 足够；`sweep` 同理由 `tele_sweep` 覆盖<br>② 小怪前摇：在 `1104/1108/1111` 进入 `windup` 的三处后加 `sfx('mob_warn')`：`case 'mob_warn': tone(900, 1150, 0.07, 'square', 0.045); break;` **必须节流**（见 A-12），否则 4 只小怪同帧 = 4×0.045 叠加<br>③ 岩甲兵抛石：`1134` 后 `sfx('rock_toss')`：`tone(220, 150, 0.12, 'triangle', 0.06); noiseSnd(0.10, 0.05, 0, 1200);`<br>④ 自爆倒计时：`1024` 后追加 3 下滴答（利用 `when` 排程，倒计时 0.65s）：`tone(1300, 1300, 0.035, 'square', 0.045, 0.18); tone(1500, 1500, 0.035, 'square', 0.05, 0.36); tone(1750, 1750, 0.04, 'square', 0.055, 0.54);`（写进新 case `boom_tick` 或直接 `sfx` 内部处理）——这样倒计时"加速上行 + 越来越响" |
| 验证 | `__adv.start()` 后对 `G.warnRings.length` 变化打点监听；小怪前摇：靠近 wolf 触发后听是否有一声短促高频；自爆：把某只精英 `m.affix='volatile'` 后打至 0 血，听 0.65s 内是否有 3 下递增滴答 |

### A-06 · 响度层级倒挂 + 最小音量抬升（数值调整）
| 项 | 内容 |
|---|---|
| 位置 | `380–402` 各 `vol`；典型：`explode` 0.24 > `hurt` 0.22 > `ult` 0.205 > `boss` 0.20 ≫ `coin` 0.04、`heal` 0.05、`upgrade` 0.055、`win` 0.055 |
| 现状 | 环境爆炸最响、预警/受击次之、奖励最轻（相差 ~15dB）——与"危险要清楚、奖励只需轻点"的意图相反（详细见 mix §2） |
| 建议改法 | 按 mix §2.2 目标层级重标（配合 A-01 的总线后再调，否则更容易削波）：<br>`explode` 0.24→**0.17**（noise 0.16→0.11、saw 0.08→0.06）<br>`hurt` 0.22→**0.20**<br>`boss` 0.20→**0.16**（+A-02 谐波层补可听度，不靠响度）<br>`ult` 0.205→**0.18**<br>`boss_wake` 0.08（新）<br>`break` 0.15→0.13<br>`bosshit` 0.14→0.13<br>`coin` 0.04→**0.05**、`heal` 0.05→**0.065**、`upgrade` 0.055→**0.07**、`win` 0.055→**0.08**、`block`/`shieldup` 0.06→**0.07**、`elite` 0.06→**0.085**（A-05 的 `boom_tick` 0.045–0.055 保持递增） |
| 验证 | 同上真机 + 离线 peak 表复核（做一张"改动前后峰值表"附在 PR 说明里）；确认任意两两叠加上限 ≤ 总线压缩阈值 + 6dB |

---

## P1（高价值打磨）

### A-07 · 首音解锁 / 静音切换无反馈 / 静默失败无日志
| 项 | 内容 |
|---|---|
| 位置 | `337–341`（`getAC`）、`345–356`、`361–376`（try/catch 静默）、`1732`（keydown 解锁）、`1756`、`1816`、`1733`/`1886`（静音切换） |
| 现状 | ① `AC.resume()` 的 Promise 未被保存/await，`suspended` 状态下同手势内排程的音可能漏播或挤成一团【推演】；② 取消静音后没有任何声音证明"音频真的恢复了"；③ 所有异常被吞，手机没声时无法定位 |
| 建议改法 | ① `getAC()`：保留 `var RESUME_P = null;` `if (AC.state==='suspended') RESUME_P = AC.resume().catch(function(e){ console.info('[audio] resume failed', e); });`；② 取消静音时立即反馈：`1733` 与 `1886` 改为 `G.muted = !G.muted; saveState(); if (!G.muted) sfx('ui_confirm'); return;`（`ui_confirm` 见 A-09）；③ 首次 `AC` 创建失败 / 首音抛错时 `console.info('[audio] ...')` 一次（不要每次刷屏）；④ 可选在 `__adv` 暴露 `ac: function(){return AC;}` 供 QA 读 `state`（**不改行为**，仅调试） |
| 验证 | 清 localStorage → 冷启 → 首次点击/按键听是否有声；`localStorage` 设 `muted:true` → 重启 → 按 M → 应立刻听到确认音；`__adv.ac().state === 'running'` |

### A-08 · `noiseSnd` 缓冲 0.6s 截断 + 无 attack 段的 click
| 项 | 内容 |
|---|---|
| 位置 | `362–367`（`len = sampleRate * 0.6`）、`368–375`（`setValueAtTime(vol, t0)` 直接起；`s.stop(t0+dur+0.02)`） |
| 现状 | ① 缓冲 0.6s 且不 `loop` → `case 'boss'`（0.9s、延迟 0.1）实际噪声只有 **0.5s** 就硬截断，包络还在下行（新增的 `enrage`/`bossdie` 若 >0.55s 同样被截）；② 噪声层从 `vol` 直接起，理论上有起始跳变（click）【推演】 |
| 建议改法 | ① `var len = Math.floor(ac.sampleRate * 1.6);`（内存 1.6×48000×4 ≈ 307KB，仍可忽略）；或 `s.loop = true;` 并把 `s.stop(t0+dur+0.02)` 对齐（loop 会有接缝周期，不推荐）→ 优选加长缓冲；② 加 attack：`g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(vol || 0.1, t0 + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);`（短噪声 0.05–0.08s 用 0.004 的 attack） |
| 验证 | 静态读 `grep -n "createBuffer(1, len"`；听 `boss`/`enrage`/`bossdie` 尾部是否自然收；离线看起始 5ms 是否有突变（`getFloatTimeDomainData` 首样点） |

### A-09 · UI 音语义拆分（`coin` / `block` 一音多用）
| 项 | 内容 |
|---|---|
| 位置 | `coin`：384；调用 1559（金币）、1560（能量）、1879（选英雄）、1881（选地图）、1890/1909（工坊开关）、1892/1910（训练开关）、1912–1915（键盘切换）、1962（**暂停**）；`block`：389；调用 932（格挡成功）、1006（精英护盾碎）、1287（Boss 盾挡）、1350（反弹）、1878（未解锁）、1899（满级）、1901（金币不足） |
| 现状 | 7+ 种语义共用一个音色，且 `block` 是"成功"也是"失败"，`coin` 是"奖励"也是"暂停"——听觉上无法判断发生了什么 |
| 建议改法 | 新增：`ui_confirm`（660→880 triangle 0.1 / 0.06）、`ui_tick`（760 triangle 0.04 / 0.045）、`ui_deny`（220→150 square 0.14 / 0.06，下行暗色，与上行的 `block` 明确区分）、`pause`（600→420 square 0.09 / 0.05）、`resume`（420→600 square 0.09 / 0.05）；替换：1912–1915/1879/1881/1890/1909/1892/1910 → `ui_tick`；1962 → `pause`；1921/1883 恢复 → `resume`；1878/1899/1901 → `ui_deny`；金币 1559 保持 `coin`、能量 1560 可保持 `coin`（或给能量用 `coin` 的变体）；格挡成功 932 保持 `block`，反弹 1350 改 `sfx('reflect')`（= `block` + `tone(1200, 1600, 0.08, 'triangle', 0.05)`） |
| 验证 | `grep -n "sfx('coin')\|sfx('block')"` 调用点与上表一致；盲听区分 `coin`/`ui_tick`/`ui_confirm`/`ui_deny` |

### A-10 · 结算评级 / 胜败 / 开始与重开无音
| 项 | 内容 |
|---|---|
| 位置 | 胜利 `2029`（`sfx('win')`；评级 `G.grade = computeGrade(true)` 在 `2030`）；失败 `2041`（无音；`lose` 在 0.9s 前的 959 已播）；开始/继续/重开/返回菜单：`1882`、`1884`、`1885`、`1916`、`1920`、`1921`、`1922`、`1925` |
| 现状 | 结算面板出现与评级揭示没有音频回报；进出菜单/重开无确认音 |
| 建议改法 | ① 2030 后：`setTimeout(function(){ sfx(G.grade==='S'?'grade_s':(G.grade==='A'?'grade_a':'grade_b')); }, 320);`（`win` 四音总长 0.39s，错开避免叠）；失败 2041 加 `sfx('grade_c')`（单音下行 `tone(300, 180, 0.3, 'triangle', 0.06)`）；② 新增 `grade_s`（`[523,659,784,1047,1319]` triangle 0.06 / 0.11s，间隔 0.09）、`grade_a`（`[523,659,784,1047]`）、`grade_b`（`[440,523,659]`）；③ `1882/1884/1916/1925` 重开/开始 → `ui_confirm`；`1885/1920/1926` 返回菜单 → `ui_tick`；`1921/1883` 继续 → `resume` |
| 验证 | `__adv.hitBoss(999)` 结束一局，听胜利→评级是否两段分明；`__adv.hp(0)` 造失败 |

### A-11 · 玩家落地 / 空中下劈落地缺音
| 项 | 内容 |
|---|---|
| 位置 | 落地分支 `676–678`（平台）、`680–682`（地面）；`startRoll` 的落地取消 `536`；可选 `643`（短跳截断） |
| 现状 | 只有 `dust` 特效；跳跃有音、落地无声 = 动作闭环缺一半 |
| 建议改法 | 在 676/680 落地处（`p.vy` 已置 0，需先存 `var landV = p.vy;`）：`if (landV > 520) { sfx('land'); }`；新增 `case 'land': tone(190, 90, 0.07, 'triangle', 0.05); noiseSnd(0.06, 0.05, 0, 1300); break;`（落地峰值 0.10，轻于 `jump` 的 0.05 方波听感） |
| 验证 | 高台跳下听落地声；平地小跳（`vy` 小）不应触发（防噪） |

### A-12 · 同音/同帧节流（去叠加，防"糊"）
| 项 | 内容 |
|---|---|
| 位置 | `sfx()` 入口 `378` |
| 现状 | 无任何节流：4 只小怪同时 `windup`、3 只小怪同帧被大招击杀（`break`×3）、连按练习键等都会 100% 同相叠放；`damageMob` 多目标时 `bosshit` 无上限 |
| 建议改法 | 在 `sfx()` 顶部加最小间隔表：`var SFX_MIN_GAP = { coin: 0.035, mob_warn: 0.09, bosshit: 0.03, break: 0.04, land: 0.06, mob_hit: 0.05, tele_meteor: 0.2 };` + `var lastT = {};` 用 `performance.now()/1000`（或 `G.tGlobal`，但 `G.hitstop` 会冻结时间 → **必须用墙钟**）判断；超间隔直接 `return`。同帧多只小怪只出一声，避免"叠成一声闷响" |
| 验证 | 大招清 4 只怪：应只听到 1 次 `break`（不是 4 次叠加）；连续拾取 5 枚金币：不出现相位叠加的"啪"声 |

### A-13 · Boss 死亡 / 大事件专属音（`explode` 超载）
| 项 | 内容 |
|---|---|
| 位置 | `1319`（`bossDie` 用 `explode`）；`1042`（精英自爆）；`1407`（陨石）；`1473`（油桶） |
| 现状 | 四种"爆炸"完全同音同量，Boss 被击败也没有更大量级 |
| 建议改法 | 新增 `bossdie`：`tone(80, 28, 1.20, 'sawtooth', 0.10); tone(160, 56, 1.20, 'square', 0.05); noiseSnd(0.55, 0.13, 0, 380); noiseSnd(0.45, 0.11, 0.5, 900); tone(320, 120, 0.6, 'triangle', 0.05, 0.1);`（1.2s 长尾 + 二次爆；需 A-08 的缓冲加长）；1319 改 `sfx('bossdie')`（保留 `hitStop(0.12)` + `shakeTier('boss')`） |
| 验证 | `__adv.hitBoss(999)`：听是否与油桶清楚区分（更长、更低、有第二次爆）；总时长应能盖过 1.5s 的 `endT` 前期（2026–2033） |

### A-14 · 连击 / 大招就绪 的状态提示音（可选 P1）
| 项 | 内容 |
|---|---|
| 位置 | 连击：`741`（`p.hitCombo >= 2` 只飘字）；大招就绪：`p.gauge` 的所有抬升点（`725` 自然回能、`735` 命中 +5、`1506` 宝箱 +25、`1560` 能量球 +15、`1983` 练习回满） |
| 现状 | 无音；连击是评分支柱（730/1597）、大招是最高价值动作（gauge 100 才能按 L） |
| 建议改法 | ① 连击每跨 5 层：`741` 内 `if (p.hitCombo % 5 === 0) sfx('combo');` → `case 'combo': tone(880, 1175, 0.08, 'triangle', 0.05); break;`；② 大招就绪边沿：`var ready = p.gauge >= 100 && !p.ultReady; p.ultReady = p.gauge >= 100; if (ready) sfx('ult_ready');`，`case 'ult_ready': tone(1046, 1568, 0.12, 'triangle', 0.06); tone(1568, 1568, 0.10, 'triangle', 0.05, 0.11); break;`（注意 `p.ultReady` 需在 `newPlayer` 初始化） |
| 验证 | 连续命中至 5 连听是否有一声高音；自然回能到 100 时听一次提示（应只响一次，不重复） |

---

## P2（有余力再做 / 体验增强）

| ID | 项 | 位置 | 现状 | 建议 |
|---|---|---|---|---|
| A-15 | 三选一"打开"与"选定"同音 | `1579`、`1588` | 同一 `upgrade` 三音上行 | 打开用 `upgrade_open`（`392→523` + `523→659` 两音，0.06/0.055，间隔 0.08）；选定保留 `upgrade`（加长到 3 音 0.07） |
| A-16 | 开宝箱三连音 | `1503`、`1507` | `coin` + `heal` +（hp<max 时再 `heal`） | 改 `sfx('chest')`（`523→784` 0.14/0.06 + `784→1047` 0.16/0.055 @0.10），回血仍用 `heal`（小声） |
| A-17 | 拉杆/机关门借用 `shieldup` | `1519` | 开门 = 上盾音 | 新增 `lever`：`tone(320, 180, 0.12, 'square', 0.055); noiseSnd(0.08, 0.045, 0, 1400); tone(180, 620, 0.18, 'triangle', 0.05, 0.12);`（后半段为闸门升起） |
| A-18 | 区域大字无音 | `1422`（`showBanner`）、`2003` | 只绘制 | 可选 `zone` 轻提示（2 音 0.04）；**注意**与 Boss 前摇/出场撞车，建议仅非 Boss 房区域用 |
| A-19 | 菜单/按钮 hover 无音 | `1746–1754` | 只有光标变化 | 桌面端可加 `ui_tick` 极轻量（vol 0.02、间隔 ≥80ms）；**触屏态必须禁用**（无 hover 概念） |
| A-20 | 练习房 `forceTrainAttack` 连按叠 6×`boss` | `1938` | 峰值可达 1.2 | 随 A-04 换成各招前摇音 + A-12 节流 + A-01 限幅，应已消除；另可让 `forceTrainAttack` 的同名音在 0.25s 内不重播 |
| A-21 | 音量只有 0/1 | `1733`、`1886`、`2737–2756`（`drawMuteBtn`）、`2771`（HUD）、`2950`（主菜单） | 只有开关 | 加 3 档（低 0.35 / 中 0.65 / 高 0.85）映射 `master.gain`，存在 `coast_adv_v1.vol`；按钮文案「音效:高/中/低/关」。**涉及 UI 改动，需先经主理人确认是否本轮做** |
| A-22 | 静音时已排程短音仍播完 | `343`、`359` | 只做入口早退 | 用 A-01 的 `master.gain` 0.03s 淡出即自动解决（同时消除 `win` 0.39s 尾巴） |
| A-23 | 光敏/震动强度 | `948`（红闪 0.24）、`884–886`（白闪 + heavy 震） | 固定强度 | 可选设置项「减少闪烁/震动」（`flashT`、`shakeMag` × 0.3）；优先级低，但可访问性加分 |
| A-24 | 色觉依赖 | `1237`（破绽黄）、`1303`（狂暴红）、`1294`（破绽飘字黄） | 仅颜色 + 文字 | 文字前加符号或统一加描边：`「⚠ 破绽!」`、`「※ 狂暴!」`；成本近 0 |
| A-25 | 触屏静音按钮命中框偏小 | `2771`（128×34）；触屏无专门放大 | 逻辑 34px 高（≈10mm） | 触屏态（`G.touch`）把 hotspot 高度扩到 44（仅命中框，不改视觉），见 `hotspot` 2893 |
| A-26 | README 未声明"无 BGM" | `README.md:288` | 只写"音效是 WebAudio 现场合成的" | 文件头建议追加一句「本作无背景音乐，全部为一次性合成音效」——避免评审误判为漏做（**文档改动需主理人批准**） |
| A-27 | 音频调试不可观测 | `3221–3290`（`__adv`） | 无音频字段 | 在 `__adv` 加 `muted()`（已可用 `G.muted`）、`acState()`；不改玩法 |

---

## 需用户拍板（本文件不替你决定）

1. **是否做 BGM / 环境声？**（本作目前零音乐、零循环）
   - 选项 A（推荐）：维持"无音乐"，把预算放在 A-03/A-04/A-05 的关键音上（听觉方向是"干净利落的动作片"，音乐不是必须）。
   - 选项 B：程序化 drone（2 osc + LFO，gain ≤0.03，仅 `state==='play'`），Boss 战/狂暴抬 LPF。成本中，需与首触解锁、静音、`hitstop`、切后台的生命周期全部对齐；移动端 CPU 与听感风险需实测。
2. **是否加音量 3 档（A-21）？** 涉及主菜单/暂停面板的 UI 文案与布局，属跨职能改动。
3. **听感目标确认**：本轮建议的 6 个新音色（`enrage` / `vuln` / `tele_*` / `mob_warn` / `boom_tick` / `bossdie`）是"更清楚、更可辨"的方向，会略微增加战斗中的音频信息量；若用户偏好"更安静/更克制"，可只做 A-01 + A-02 + A-06（纯修复、不加新音）。

---

## 验证工具与流程（建议接进 QA/工程现有探针）

> QA 已有 `production/polish/qa/cdp_baseline_probe.mjs`（来自 quality-lead）可复用其 CDP 会话；`window.__adv`（3221–3290）提供了 `start / toBoss / hitBoss / forceAttack / hp / god / skip / step`，足以复现全部要测的状态。

- **V1 语法与静态**：`node --check src/adventure.js`；`grep -n "case '" src/adventure.js` 核对 case 数与事件矩阵一致（现 22；只做 P0 约 +13 → 35 左右；P0+P1 约 +28 → 50 左右，以实际清单为准）。
- **V2 事件对账**：改完后用 `grep -n "sfx(" src/adventure.js | grep -v "function sfx"` 逐个对回 `audio_event_matrix.md` 的行号；新增调用点补进矩阵。
- **V3 静音语义**：`__adv.G.muted = true` 后执行事件，断言无 `createOscillator` 调用（用 CDP `Runtime.evaluate` 注入 `AudioContext.prototype.createOscillator` 计数包装，**不修改 src**）；再切回 `false` 断言恢复。
- **V4 削波回归（重点）**：在页面脚本执行前用 CDP `Page.addScriptToEvaluateOnNewDocument` 把 `window.AudioContext` 换成一个记录型子类（记录每个 `GainNode.gain` 的 `setValueAtTime`/`linearRamp`/`exponentialRamp` 与 `OscillatorNode` 的起止时间），离线累加同一时刻的所有包络峰值 → 断言 max ≤ 0.99；目标场景：① `__adv.start()` + `__adv.hitBoss(999)`；② 连续 `forceAttack` 六键；③ 在地图油桶密集处 `__adv.setX(...)` 触发三桶；④ `__adv.forceAttack('meteor')` 打到狂暴（`__adv.hitBoss(70)`）。
- **V5 手机喇叭模拟**：把记录到的每次 `sfx` 序列离线渲染后过 `BiquadFilter('highpass', 350Hz)`，对比 `boss`/`hurt`/`explode` 在模拟前后可辨度（可作为 A-02 的验收）。
- **V6 首音与静音持久化**：清 localStorage → 冷启 → 首次点击；`localStorage.setItem('coast_adv_v1', '{"muted":true}')` → 刷新 → 确认 HUD/菜单显示「音效:关 (M)」且无音 → 按 M 确认能听到确认音（依赖 A-07）。
- **V7 真机**：iOS Safari / Android Chrome / 微信内置浏览器 × {静音拨片开/关} × {媒体音量 30%/70%}；至少各听 1 次 Boss 战（6 招 + 狂暴 + 破绽 + 陨石）。

---

## 实施顺序建议（若本轮只做 P0）

```
A-01（总线+限幅，先做，后续所有 vol 调整都依赖它）
  → A-08（noise buffer 1.6s + attack，后会设新音）
    → A-02（低频补谐波层）
      → A-06（层级重标）
        → A-03 / A-04 / A-05（新增音色与触发点，含 A-12 节流）
```
改动面：仅 `src/adventure.js`（音频段 335–404、触发点约 25 处、`__adv` 可选 1 行）；**不改** `assets/`、`build*.py`、`README`、`src/game.js`。
预计体量：约 +120 行 −20 行（P0 全做），单文件、无新依赖、无外部资产。
回归风险：低（音频层与玩法逻辑解耦；唯一需注意的是 A-12 节流用墙钟、不要用会被 `hitstop` 冻结的 `G.tGlobal`；以及 A-14 需在 `newPlayer` 加初始化字段）。

---

## 未验证声明

本文件所有新音色参数为**初稿**（按现有 `sfx()` 的写法直接可抄），**未实听**；峰值/响度/可辨度均为**代码推演**。特别是：
- `enrage`/`bossdie` 会有 >0.55s 的 `noiseSnd`，**必须**先做 A-08，否则被 0.6s 缓冲截断。
- `tele_meteor`/`tele_sweep` 的上行与 `vuln` 的上行在音区上接近（520→1040 vs 880→1760），需实听确认"预警"与"奖赏"不被混淆；如混淆可把 `vuln` 改下行折返或加第 3 音。
- 总线压缩阈值 −16dB / 8:1 会让叠加场景整体变"扁"，实听后可能需放宽到 −12dB / 4:1。
