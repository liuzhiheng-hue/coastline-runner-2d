# 海岸疾跑 2D · 冒险版 音频 P0 补丁规格（可直接落地）

## 落盘状态（T-7 第二步 · 已应用 · 2026-12-26）

| 项 | 结果 |
|---|---|
| 状态 | **已应用**到 `src/adventure.js`（在 engineering-lead T-8 冻结版之上；本文件 §1/§2/§3 的锚点行号是 T-7 第一步写的 HEAD 行号，实际落盘行号见下表与 `p0_apply_report.md`） |
| 落盘方式 | `node production/polish/audio/apply_p0_patch.mjs --write`（读 `src/adventure.js` → 内存 LF → 整段替换 S1（339–404 旧段，3937 → 9736 字符）+ 应用 19 组 T old/new 对 + OPT-2 升级 2 处静音点 + `new Function` 语法校验 → CRLF + BOM 写回；任一 old 块命中 ≠1 即 abort） |
| 补丁前备份（T-8 冻结态） | `production/polish/audio/_backup/adventure.T8.js`（210229 bytes，CRLF 3439，sha256 `e1ec09e938695726…`）；**回滚 = 覆盖回此文件后重跑 `python build_adventure.py`**；⚠️ 禁止 `git checkout -- src/adventure.js`（会抹掉其他成员未提交的修复） |
| 落盘后 | `src/adventure.js` 217154 bytes，BOM=是，CRLF 3502 / 裸 LF 0 / 3503 行，`node --check` 通过，sha256 `10db97bd12c0211d…`；`git diff --numstat` = +245 / −117（仅本段与 19 处触发点） |
| 关键锚点（落盘后行号） | 音效段头 **338**（`// ==================== 音效 ====================`）、绘制小工具段头 **465**、`sfx()` case 数 **42**、`ensureBus/outNode` 353–364、`sfx()` 413–463、`syncMuteBus` 365、静音点 **1812**（键盘 M）/ **1968**（热区 mute）、`forceTrainAttack` 的 `sfx(TELE_SFX…)` **2020**、`bossWake` `boss_wake` **1227**、`startBossAttack` `TELE_SFX` **1235**、破绽 `vuln` **1301** / `vuln_end` **1305**、`meteor_warn` **1324**、`enrage` **1371**、`bossdie` **1386**、`orb_fire` **1394**、`wave_fire/sweep_fire` **1399**、`rock_toss` **1195**、`boom_tick` **1084**、`land` **735 / 739**、`mob_warn` **1164 / 1168 / 1171** |
| 静态自检 | `grep -c "case '"`=42；裸 `sfx('boss')`=0；`TELE_SFX[name]`=2；`syncMuteBus()`=3；`connect(ac.destination)`=1（仅 `ensureBus`） |
| CDP 验收 | `node production/polish/audio/audio_verify_probe.mjs` → **22/22 PASS**（`audio_verify_result.json`）；`PROBE_MODE=single …` 单文件版 **5/5 PASS**（`single_smoke_result.json`） |
| 重打包 | `python build_adventure.py` → `海岸疾跑冒险版.html` 2436930 bytes（sha256 `4b47573d84c72631…`）；`verify_build_logic.js`：collectKeys 150 / 缺失 0 / 锚点各 1；`measure_bundle.js`：js/css identical=true、内联 150、js first diff −1 |
| 未验证 | 真机听感（iOS Safari / Android Chrome / 微信内置浏览器、手机外放 30% 能否盲听分辨 6 招）——见 §5.4，仍为【待听】 |
| 说明 | ① `__adv.forceAttack(name)` 只设 `b.action/state/t`、**不经过 `startBossAttack`**，因此不会播前摇提示音——§5.2 V5 原写的 `forceAttack → f0[0]` 实跑不成立，已改由两条**真实生产路径**验证（练习房 `trainAttack` + 自然循环 `updateBoss→startBossAttack`），详见 `audio_acceptance.md` 的 V5a/V5b；② 其余断言按 §5 全部实跑通过 |

<details><summary>以下为 T-7 第一步原文（保留，行号为 T-8 之前 HEAD）</summary>

> 出稿：阮和鸣（audio-director） · 任务：T-7 · 状态：**未应用**（等 team-lead 放行后由工程侧落盘 `src/adventure.js`）
> 基线：当前 HEAD（`git status` 仅新增 `production/`）。**行号 = 当前 HEAD 的 `src/adventure.js`**。
> **串行约定**：engineering-lead 正在同文件上改 B1–B5，行号会漂移 → 本文件所有补丁块同时给「当前行号 + 唯一文本锚点」。**落盘前先跑 §7 的唯一性校验 `grep -cF`**；锚点全部为 1 才可动手（我已对当前 HEAD 验证过一遍，全部 = 1）。
> 约束复核：只改 `src/adventure.js`；ES5 语法（`var`/`function`、无箭头/let/模板串，与全文件一致）；**零外部音频文件**（README:288 仍成立）；不动 `assets/`、`build*.py`、`README.md`、`src/game.js`。
> 覆盖范围（用户已批的 P0）：A-01 总线+限幅、A-08 噪声缓冲/attack、A-02 移动端谐波层、A-06 层级重标、A-03（狂暴/破绽）、A-04（六招分声前摇）、A-05（预警族）、A-12 墙钟节流；另含 2 个「0 成本 / 顺手」可选块（OPT-1 `bossdie`、OPT-2 取消静音确认音）。**不做**：BGM、音量档位、P1/P2 其余项。
> **未实听**：参数与峰值均为代码推演；响度/听感验收需 QA 按 §5 实跑 + 真机复核。

---

## 0. 变更总览

| 补丁块 | 覆盖 | 位置（HEAD 行） | 唯一锚点（起始文本） | 动作 |
|---|---|---|---|---|
| **S1** `CORE` | A-01 / A-08 / A-02 / A-06 / A-12 + 全部新 case | 335–404 | `// ==================== 音效 ====================` | **整段替换**（70 行 → 新段） |
| **T-01** | A-04 出场音解绑 | 1165 | `shake(0.5, 12); sfx('boss');` | 改 1 词 |
| **T-02** | A-04 六招分声前摇 | 1171–1172 | `addText(b.x - 90, GY - 300, ATTACK_TITLE[name] \|\| '', b.def.color, 30);` | 改 `sfx('boss')` → `sfx(TELE_SFX[name] \|\| 'boss')` |
| **T-03** | A-04 练习模式同源 | 1937–1938 | `addText(b.x - 90, GY - 300, (ATTACK_TITLE[name] \|\| name) + '（练习）', b.def.color, 30);` | 同上 |
| **T-04** | A-03 破绽开始 | 1236–1237 | `b.state = 'recover'; b.t = b.enraged ? 0.42 : 0.58; b.recoverT = b.t;` | 加 1 行 `sfx('vuln');` |
| **T-05** | A-03 破绽结束 | 1241 | `if (b.t <= 0) { b.state = 'idle'; b.t = b.enraged ? 0.80 : 1.25; b.action = null; }` | 加 `sfx('vuln_end');` |
| **T-06** | A-05 陨石落点 | 1253–1258 | `if (name === 'meteor') {` | 循环后加 1 行 `sfx('meteor_warn');` |
| **T-07** | A-03 狂暴 | 1302–1305 | `if (!b.enraged && b.hp <= b.maxHp * 0.4) {` | 加 `sfx('enrage');` |
| **T-08** | A-05 冲击波/紫弧斩生成 | 1328–1331 | `function spawnWave(x, dir, spd, kind) {` | 函数末尾加 1 行 |
| **T-09** | A-05 弹幕/小怪出弹 | 1325–1327 | `function spawnOrb(x, y, vx, kind) {` | 函数末尾加 1 行 |
| **T-10a/b/c** | A-05 小怪前摇（飞/狼/近战 3 处） | 1104 / 1108 / 1111 | `if (m.fireT <= 0) { m.state = 'windup'; ...` 等 3 条 | 各加 `sfx('mob_warn');` |
| **T-11** | A-05 岩甲兵抛石 | 1134 | `G.rocks.push({ x: sx, y: GY - 86, vx: vx, vy: -520, r: 22, t: 0 });` | 下加 1 行 `sfx('rock_toss');` |
| **T-12** | A-05 自爆倒计时过程 | 1024 | `addText(m.x, GY - 140, '自爆倒计时!', '#ff6b5a', 24);` | 在 `sfx('elite');` 后加 `sfx('boom_tick');` |
| **T-13a/b** | A-05 玩家落地 | 676 / 680 | `p.y = landY; p.vy = 0; ...` / `p.y = GY; p.vy = 0; ...` | 落地前存 `vy`，`>620` 才 `sfx('land')` |
| **T-14a/b** | A-22 静音总线联动（0 成本） | 1733 / 1886 | `if (a === 'mute') { G.muted = !G.muted; saveState(); return; }` / `if (id === 'mute') {...}` | 加 `syncMuteBus();` |
| **OPT-1**（可选，建议随 P0） | A-13 Boss 死亡专属音 | 1319 | `hitStop(0.12); shakeTier('boss'); sfx('explode');` | `sfx('explode')` → `sfx('bossdie')`（`bossdie` case 已在 S1 中，不做则不被调用） |
| **OPT-2**（可选，0 成本） | A-07 取消静音即时有声 | 1733 / 1886 | 同 T-14 | 加 `if (!G.muted) sfx('ui_on');` |

> 推荐落盘顺序：**S1 →（`node --check`）→ T-01…T-14 →（重新 `node --check`）→ OPT**。S1 单独落盘即"行为兼容"（原有 22 个 case 全部保留、只改数值 + 加新 case，没有任何新触发点），可单独提交、单独回归。

---

## 1. S1 · 核心音频段（整段替换 335–404）

**定位**：从 `  // ==================== 音效 ====================`（335）到 `sfx()` 的收尾 `  }`（404）。替换为下面整块（缩进 2 格，与原文件一致）。

```js
  // ==================== 音效 ====================
  // Phase 6 P0 音频补丁：总线+限幅(A-01) / noise 1.6s+attack(A-08) / 移动端谐波层与层级重标(A-02/A-06)
  // / 墙钟节流(A-12) / 新增状态与预警音色(A-03/A-04/A-05)。全部 WebAudio 实时合成，零外部文件。
  var AC = null, NOISE = null, BUS = null, RESUME_P = null;
  var WARNED = {};
  var SFX_LOG = {};                         // A-12：name → 上次播放时刻(ms，墙钟 performance.now，不受 hitstop/暂停影响)
  var SFX_GAP = {                           // A-12：同音最小间隔(ms)；未列出 = 不节流
    coin: 35, bosshit: 30, break: 40, heal: 60, attack: 30, swing: 30, land: 60,
    mob_warn: 90, orb_fire: 60, rock_toss: 80, meteor_warn: 150, wave_fire: 120, sweep_fire: 120,
    tele_meteor: 150, tele_wave: 150, tele_sweep: 150, tele_barrage: 120, tele_summon: 150, tele_shield: 150,
    enrage: 300, vuln: 150
  };
  var TELE_SFX = { meteor: 'tele_meteor', wave: 'tele_wave', summon: 'tele_summon', barrage: 'tele_barrage', sweep: 'tele_sweep', shield: 'tele_shield' };
  function nowMs() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); }
  function aWarn(key, e) { if (WARNED[key]) return; WARNED[key] = 1; try { console.info('[audio] ' + key, e); } catch (x) { } }
  function ensureBus(ac) {
    if (BUS) return BUS;
    try {
      var s = ac.createGain(), m = ac.createGain(), c = ac.createDynamicsCompressor();
      s.gain.value = 1; m.gain.value = G.muted ? 0 : 0.85;
      c.threshold.value = -16; c.knee.value = 12; c.ratio.value = 8; c.attack.value = 0.003; c.release.value = 0.12;
      s.connect(m); m.connect(c); c.connect(ac.destination);
      BUS = { sfx: s, master: m, lim: c };
    } catch (e) { BUS = null; aWarn('bus', e); }
    return BUS;
  }
  function outNode(ac) { var b = ensureBus(ac); return (b && b.sfx) ? b.sfx : ac.destination; }
  function syncMuteBus() { if (BUS && BUS.master) { try { BUS.master.gain.value = G.muted ? 0 : 0.85; } catch (e) { } } }
  function getAC() {
    if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; aWarn('ac', e); } }
    if (AC && AC.state === 'suspended' && !RESUME_P) {
      try {
        var rp = AC.resume();
        if (rp && rp.then) RESUME_P = rp.then(function () { RESUME_P = null; }, function (e) { RESUME_P = null; aWarn('resume', e); });
      } catch (e) { RESUME_P = null; aWarn('resume-throw', e); }
    }
    return AC;
  }
  function tone(f0, f1, dur, type, vol, when) {
    if (G.muted) return;
    var ac = getAC(); if (!ac) return;
    try {
      var t0 = ac.currentTime + (when || 0);
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(Math.max(20, f0), t0);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.07, t0 + Math.min(0.012, dur * 0.3));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(outNode(ac));
      o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) { aWarn('tone', e); }
  }
  function noiseSnd(dur, vol, when, cutoff) {
    if (G.muted) return;
    var ac = getAC(); if (!ac) return;
    try {
      if (!NOISE) {
        var len = Math.floor(ac.sampleRate * 1.6);        // A-08：0.6s → 1.6s（覆盖 0.9–1.2s 长音，约 307KB@48k）
        NOISE = ac.createBuffer(1, len, ac.sampleRate);
        var d = NOISE.getChannelData(0);
        for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      var t0 = ac.currentTime + (when || 0);
      var s = ac.createBufferSource(); s.buffer = NOISE;
      var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff || 1200;
      var g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t0);                  // A-08：短 attack，消除噪声起始 click
      g.gain.linearRampToValueAtTime(vol || 0.1, t0 + Math.min(0.005, dur * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      s.connect(f); f.connect(g); g.connect(outNode(ac));
      s.start(t0); s.stop(t0 + dur + 0.02);
    } catch (e) { aWarn('noise', e); }
  }
  function sfx(name) {
    if (G.muted) return;
    var gap = SFX_GAP[name] || 0;
    if (gap) { var tm = nowMs(); if (SFX_LOG[name] != null && tm - SFX_LOG[name] < gap) return; SFX_LOG[name] = tm; }
    switch (name) {
      case 'jump': tone(330, 560, 0.11, 'square', 0.05); break;
      case 'jump2': tone(480, 760, 0.1, 'square', 0.045); break;
      case 'roll': noiseSnd(0.18, 0.07, 0, 900); break;
      case 'attack': tone(520, 240, 0.09, 'square', 0.05); noiseSnd(0.07, 0.05, 0, 2600); break;
      case 'coin': tone(980, 980, 0.06, 'square', 0.045); tone(1480, 1480, 0.09, 'square', 0.045, 0.055); break;
      case 'hurt': tone(200, 60, 0.22, 'sawtooth', 0.09); tone(600, 300, 0.20, 'square', 0.035); noiseSnd(0.20, 0.10, 0, 700); break;
      case 'break': noiseSnd(0.16, 0.085, 0, 1400); tone(180, 90, 0.12, 'square', 0.045); tone(360, 180, 0.10, 'triangle', 0.035); break;
      case 'skill': tone(300, 880, 0.26, 'sawtooth', 0.05); tone(600, 1760, 0.26, 'triangle', 0.03); noiseSnd(0.22, 0.05, 0, 2400); break;
      case 'ult': tone(180, 720, 0.5, 'sawtooth', 0.06); tone(360, 1440, 0.5, 'square', 0.03); noiseSnd(0.45, 0.09, 0, 3000); break;
      case 'block': tone(760, 420, 0.12, 'sine', 0.07); break;
      case 'bosshit': tone(150, 80, 0.1, 'square', 0.065); tone(450, 260, 0.08, 'square', 0.03); noiseSnd(0.08, 0.06, 0, 1800); break;
      case 'explode': noiseSnd(0.4, 0.09, 0, 900); tone(120, 40, 0.35, 'sawtooth', 0.05); tone(240, 120, 0.32, 'triangle', 0.045); break;
      case 'boss': tone(90, 55, 0.9, 'sawtooth', 0.07); tone(180, 110, 0.9, 'triangle', 0.045); noiseSnd(0.55, 0.07, 0.05, 500); break;   // 兼容兜底（出场/分招改用 boss_wake / TELE_SFX）
      case 'win': [523, 659, 784, 1047].forEach(function (f, i) { tone(f, f, 0.18, 'square', 0.065, i * 0.13); }); break;
      case 'lose': tone(400, 90, 0.7, 'sawtooth', 0.07); tone(800, 200, 0.6, 'triangle', 0.045); break;
      case 'shieldup': tone(500, 1100, 0.25, 'sine', 0.07); break;
      // 阶段 A/B/C 新增音效（全部 WebAudio 合成，无外部文件）
      case 'swing': noiseSnd(0.1, 0.07, 0, 3200); tone(240, 420, 0.1, 'triangle', 0.045); break;   // 重击三段斩
      case 'spring': tone(260, 900, 0.16, 'sine', 0.065); noiseSnd(0.08, 0.04, 0, 2000); break;    // 弹簧板
      case 'heal': tone(660, 990, 0.16, 'sine', 0.055); tone(990, 1320, 0.14, 'sine', 0.045, 0.08); break;
      case 'grapple': tone(420, 780, 0.14, 'triangle', 0.06); noiseSnd(0.2, 0.05, 0.04, 2600); break;
      case 'elite': tone(220, 560, 0.22, 'sawtooth', 0.08); tone(440, 1120, 0.20, 'square', 0.03); break;
      case 'upgrade': [523, 784, 1047].forEach(function (f, i) { tone(f, f, 0.14, 'triangle', 0.065, i * 0.07); }); break;
      // ---- P0 新增：状态/分招前摇/预警族（每句第一个 tone 的 f0 即"指纹"，见 §5.3）----
      case 'boss_wake': tone(95, 58, 0.9, 'sawtooth', 0.08); tone(190, 116, 0.9, 'triangle', 0.045); noiseSnd(0.55, 0.07, 0.05, 500); break;   // 指纹 95
      case 'enrage': tone(70, 34, 1.1, 'sawtooth', 0.07); tone(140, 69, 1.1, 'square', 0.035); tone(400, 720, 0.5, 'triangle', 0.05, 0.05); tone(720, 520, 0.45, 'triangle', 0.045, 0.55); noiseSnd(0.42, 0.08, 0, 420); break;   // 70（低频轰 + 上扫警笛）
      case 'vuln': tone(880, 1320, 0.12, 'triangle', 0.075); tone(1320, 1760, 0.14, 'triangle', 0.07, 0.10); break;   // 880（双上行高音「叮铃」）
      case 'vuln_end': tone(840, 520, 0.10, 'triangle', 0.045); break;   // 840
      case 'tele_meteor': tone(560, 1120, 0.42, 'sine', 0.06); tone(280, 560, 0.42, 'triangle', 0.05); noiseSnd(0.35, 0.045, 0, 2400); break;   // 560 上行啸叫
      case 'tele_wave': tone(170, 85, 0.38, 'sawtooth', 0.075); tone(340, 170, 0.38, 'square', 0.04); noiseSnd(0.35, 0.06, 0, 700); break;   // 170 下滑（地面推进）
      case 'tele_sweep': tone(340, 1500, 0.30, 'triangle', 0.075); noiseSnd(0.28, 0.085, 0, 3600); break;   // 340 上扫「唰」
      case 'tele_barrage': tone(1200, 900, 0.05, 'square', 0.045); tone(1200, 900, 0.05, 'square', 0.04, 0.08); tone(1200, 900, 0.05, 'square', 0.04, 0.16); tone(600, 450, 0.05, 'square', 0.04, 0.24); break;   // 1200 机械四连点射
      case 'tele_summon': tone(320, 640, 0.30, 'square', 0.05); tone(640, 320, 0.25, 'triangle', 0.045, 0.30); break;   // 320 往返召唤
      case 'tele_shield': tone(620, 980, 0.30, 'sine', 0.065); tone(310, 490, 0.30, 'triangle', 0.04); noiseSnd(0.22, 0.04, 0, 1800); break;   // 620 蓄盾嗡鸣
      case 'meteor_warn': tone(1400, 700, 0.30, 'sine', 0.05); noiseSnd(0.20, 0.04, 0, 2000); break;   // 1400 下坠哨音（落点生成）
      case 'wave_fire': tone(110, 70, 0.28, 'sawtooth', 0.06); noiseSnd(0.28, 0.07, 0, 800); break;   // 110 冲击波生成
      case 'sweep_fire': tone(430, 1800, 0.22, 'triangle', 0.07); noiseSnd(0.22, 0.07, 0, 3800); break;   // 430 紫弧斩生成
      case 'orb_fire': tone(700, 420, 0.06, 'square', 0.045); break;   // 700 弹幕/小怪出弹
      case 'mob_warn': tone(900, 1150, 0.07, 'square', 0.04); break;   // 900 小怪前摇
      case 'rock_toss': tone(210, 150, 0.12, 'triangle', 0.055); noiseSnd(0.10, 0.045, 0, 1200); break;   // 210 抛石
      case 'boom_tick': tone(1300, 1300, 0.035, 'square', 0.045); tone(1500, 1500, 0.035, 'square', 0.05, 0.18); tone(1750, 1750, 0.04, 'square', 0.055, 0.36); tone(1900, 1900, 0.045, 'square', 0.06, 0.54); break;   // 1300 起：0/0.18/0.36/0.54s 递增滴答，覆盖 0.65s 读条
      case 'bossdie': tone(80, 28, 1.2, 'sawtooth', 0.065); tone(160, 56, 1.2, 'square', 0.035); tone(320, 120, 0.6, 'triangle', 0.04, 0.10); noiseSnd(0.55, 0.09, 0, 380); noiseSnd(0.45, 0.08, 0.5, 900); break;   // 80 长尾 + 二次爆
      case 'land': tone(190, 90, 0.07, 'triangle', 0.045); noiseSnd(0.06, 0.04, 0, 1300); break;   // 190 落地
      case 'ui_on': tone(660, 880, 0.10, 'triangle', 0.055); break;   // 660 取消静音确认（OPT-2 用）
    }
  }
```

### 1.1 S1 内部逐项说明（对应验收）

| 子项 | 代码位置（新段内） | 做了什么 | 为什么这样定 |
|---|---|---|---|
| **A-01 总线** | `ensureBus` / `outNode` / `tone` 的 `g.connect(outNode(ac))` / `noiseSnd` 同理 | 首次取 `AudioContext` 时创建 `sfxGain(1.0) → masterGain(0.85) → DynamicsCompressor(−16dB, knee12, 8:1, 3ms/120ms) → destination`；`tone/noiseSnd` 不再直连 `ac.destination`；`ensureBus` 失败则回退直连（保底，不出声总比崩掉好） | 单发峰值不超 1，但同帧叠加（大招清场 / 三桶 / 连按练习 / 四陨石）可到 1.0–1.2（mix 评审 §3）。−16dB≈0.158 线性，1.2 输入经 8:1 后 ≈0.20 输出；若实听觉得压扁，放宽到 −10dB/4:1（仅改 `ensureBus` 两行）【待听】 |
| **A-01 兼容** | `outNode` | 若 `createDynamicsCompressor` 不存在（极老浏览器）则 `BUS=null` → `outNode` 返回 `ac.destination` | 不引入硬依赖 |
| **A-08 缓冲** | `len = Math.floor(ac.sampleRate * 1.6)` | 0.6→1.6s | 旧缓冲 0.6s：`boss`(0.9s+延迟0.1) 实际噪声只 0.5s 就断；新的 `enrage`(1.1s 主音)、`bossdie`(噪声至 0.95s) 都需要 ≥1.0s |
| **A-08 attack** | `noiseSnd` 的 `0.0001 → linearRamp(vol, t0+min(5ms, dur*0.25))` | 噪声包络加 5ms 起音 | 旧写法 `setValueAtTime(vol, t0)` 直接起 → 起始跳变，可能听成「咔」 |
| **A-02 谐波层** | `hurt` +`tone(600,300,square .035)`；`break` +`tone(360,180,triangle .035)`；`bosshit` +`tone(450,260,square .03)`；`explode` +`tone(240,120,triangle .045)`；`lose` +`tone(800,200,triangle .045)`；`elite` 起点 140→220；`boss_wake/boss` +`tone(190/180,116/110,triangle .045)`；`skill` +`tone(600,1760,triangle .03)` | 每个 40–200Hz 主导的音加 2×–4× 谐波层（手机小扬声器能听到的高频成分） | 手机小喇叭 <300Hz 衰减 −10dB 级（mix 评审 §5.1）→ 危险/状态音在真机最弱；谐波层让"走向"仍可听 |
| **A-06 层级** | 见 §1.2 表 | `explode` 0.24→≈0.185、`hurt` 0.22→≈0.225（加了谐波但析出主层能量: saw 0.10→0.09、noise 0.12→0.10）、`boss` 0.20→≈0.19、`ult` 0.205→0.18；`coin` 0.04→0.045、`heal`→0.055/0.045、`upgrade`→0.065、`win`→0.065、`block/shieldup`→0.07、`elite`→0.08 | 把「环境爆炸 > 受击 > 前摇 ≫ 奖励」的倒挂拉平；`explode` 不再是全表最响（让位给 `enrage`/`bossdie` 这类状态突变） |
| **A-12 节流** | `SFX_GAP` + `SFX_LOG` + `nowMs()`（**墙钟** `performance.now`，不用 `G.tGlobal`——后者在 `hitstop`/暂停/`choice` 时被冻结，会漏节流） | 同名音 ≥gap ms 内只播一次；0/未列出即不节流 | 4 只小怪同帧 `windup`、大招同帧 `break`×N、barrage 同帧 2 发 `orb_fire` 等都会相位叠加成"闷响"；`nowMs()` 同时不受 `G.paused` 影响 |
| **A-03/A-04/A-05 新 case** | 20 个新 case（见代码注释里的「指纹」）；case 总数 22 → 42 | 全部沿用现有 `tone/noiseSnd` 两件套，零新节点类型 | 保持"同一种合成器语法"，后续维护一致 |

> **为什么不把 `syncMuteBus` 放 `tone/noiseSnd` 里**：`G.muted` 早退已挡住所有新音；`syncMuteBus` 只在切换静音的 2 个入口调用（T-14），并处理"已排程的短尾音（`win` 0.39s / `upgrade` 0.14s）在静音瞬间还继续响"的问题（A-22，0 成本）。

### 1.2 改前 / 改后单发峰值对照（linear sum，推演上界）

| case | 改前 | 改后 | 备注 |
|---|---:|---:|---|
| `enrage`（新） | — | **≈0.24** | 新表最高（状态突变 L0） |
| `bossdie`（新，OPT-1） | — | ≈0.23 | Boss 死亡 L0 |
| `hurt` | 0.22 | ≈0.225 | 加了 600→300 谐波层；总量持平（主层降 0.01/0.02） |
| `explode` | 0.24 | **≈0.185** | 环境爆炸降级（L3） |
| `boss`（兜底） / `boss_wake` | 0.20 | ≈0.185 / ≈0.195 | 解耦成 2 个音 |
| `ult` | 0.205 | ≈0.18 | — |
| `bosshit` | 0.14 | ≈0.155 | +450 谐波层 |
| `break` | 0.15 | ≈0.165 | +360 谐波层 |
| `tele_wave`（新） | — | ≈0.175 | — |
| `tele_sweep`（新） / `tele_meteor`（新） / `tele_shield`（新） | — | ≈0.16 / ≈0.155 / ≈0.145 | 前摇族 L1 |
| `vuln`（新） | — | ≈0.145 | 破绽 L0（靠音区与走向而不是音量突出） |
| `skill` | 0.12 | ≈0.13 | +谐波层 |
| `win` / `upgrade` | 0.11 | ≈0.13 | — |
| `swing` / `attack` / `grapple` / `spring` | 0.115 / 0.10 / 0.11 / 0.105 | 同前 | 不变 |
| `heal` | 0.09 | ≈0.10 | — |
| `coin` | 0.08 | ≈0.09 | — |
| `lose` | 0.08 | ≈0.115 | +800→200 谐波层 |
| `block` / `shieldup` | 0.06 | 0.07 | — |
| `elite` | 0.06 | ≈0.11 | 起点 140→220（不再贴低频底） |
| `land`（新） / `rock_toss`（新） / `meteor_warn`（新） / `wave_fire`（新） / `sweep_fire`（新） | — | ≈0.085 / ≈0.10 / ≈0.09 / ≈0.13 / ≈0.14 | — |
| `tele_barrage` / `orb_fire` / `mob_warn` / `boom_tick` / `vuln_end` | — | ≈0.045 / 0.045 / 0.04 / ≤0.06 / 0.045 | 单脉冲小音；`boom_tick` 4 脉冲互不重叠 |
| `jump` / `jump2` / `roll` / `coin` | 0.05 / 0.045 / 0.07 / 0.08 | 同前 | 不变 |

> 以上是**限幅前**的线性上界；经过 `ensureBus` 的 −16dB/8:1 后，所有 >0.158 的瞬时峰值被压到 ≈0.16–0.25 区间（`enrage` 0.24 → 输出 ≈0.18）。**具体听感需实听**（若整体变平：把 `threshold` 调到 −10、`ratio` 4，或把 `master.gain` 0.85→0.9）。

---

## 2. S2 · 触发点补丁（逐条 old → new）

> 每条同时给 HEAD 行号与唯一锚点；`old` 为当前文件**逐字**内容（含缩进），`new` 为替换后内容。若 engineering-lead 已改同行上下文，按锚点所在函数的语义落到对应语句即可。

### T-01 · Boss 出场改用专属 `boss_wake`（A-04 解绑）
- 位置：`1165`（`bossWake`）
- old：
```js
    shake(0.5, 12); sfx('boss');
```
- new：
```js
    shake(0.5, 12); sfx('boss_wake');
```

### T-02 · 六招前摇分声（A-04）
- 位置：`1171–1172`（`startBossAttack`）
- old：
```js
    addText(b.x - 90, GY - 300, ATTACK_TITLE[name] || '', b.def.color, 30);
    sfx('boss');
```
- new：
```js
    addText(b.x - 90, GY - 300, ATTACK_TITLE[name] || '', b.def.color, 30);
    sfx(TELE_SFX[name] || 'boss');
```
- 备注：`name` ∈ {`meteor`,`wave`,`summon`,`barrage`,`sweep`,`shield`}（`BOSS_DEFS` 的 `attacks/attacksEnraged`，`TRAIN_ATTACKS`）；`TELE_SFX` 已覆盖全部 6 个，`|| 'boss'` 仅兜底。

### T-03 · 练习模式强制出招同源（A-04）
- 位置：`1937–1938`（`forceTrainAttack`；注意 `name` 已先被映射到该 Boss 的等价招式 1934–1935）
- old：
```js
    addText(b.x - 90, GY - 300, (ATTACK_TITLE[name] || name) + '（练习）', b.def.color, 30);
    sfx('boss');
```
- new：
```js
    addText(b.x - 90, GY - 300, (ATTACK_TITLE[name] || name) + '（练习）', b.def.color, 30);
    sfx(TELE_SFX[name] || 'boss');
```

### T-04 · 破绽窗口开启（A-03）
- 位置：`1236–1237`（`updateBoss` 的 `cast → recover`）
- old：
```js
        b.state = 'recover'; b.t = b.enraged ? 0.42 : 0.58; b.recoverT = b.t;
        addText(b.x - 120, GY - 250, '破绽!', '#ffe066', 26);
```
- new：
```js
        b.state = 'recover'; b.t = b.enraged ? 0.42 : 0.58; b.recoverT = b.t;
        addText(b.x - 120, GY - 250, '破绽!', '#ffe066', 26);
        sfx('vuln');
```

### T-05 · 破绽窗口结束（A-03 收束）
- 位置：`1241`（`recover → idle`）
- old：
```js
      if (b.t <= 0) { b.state = 'idle'; b.t = b.enraged ? 0.80 : 1.25; b.action = null; }
```
- new：
```js
      if (b.t <= 0) { b.state = 'idle'; b.t = b.enraged ? 0.80 : 1.25; b.action = null; sfx('vuln_end'); }
```

### T-06 · 陨石落点预警音（A-05）
- 位置：`1258–1265`（T-8 后行号；`executeBossAttack` 的 `meteor` 分支。**注意**：engineering-lead 的 BUG-08 已把 `r: 62` 改为 `r: 70` 并加了 1 行注释，本块按 T-8 版源码逐字对齐）
- old：
```js
    if (name === 'meteor') {
      var offs = b.enraged ? [-170, -60, 60, 170] : [-90, 0, 90];
      for (var i = 0; i < offs.length; i++) {
        var wx = clamp(p.x + offs[i] + rand(-14, 14), 70, P_MAX_X - 10);
        // BUG-08：预警圈半径与伤害判定 |p.x - x| < 70 对齐（原 r=62，站圈外 8px 也会被砸）
        G.warnRings.push({ x: wx, t: 0.95, tMax: 0.95, r: 70, kind: 'meteor' });
      }
    } else if (name === 'wave') {
```
- new：
```js
    if (name === 'meteor') {
      var offs = b.enraged ? [-170, -60, 60, 170] : [-90, 0, 90];
      for (var i = 0; i < offs.length; i++) {
        var wx = clamp(p.x + offs[i] + rand(-14, 14), 70, P_MAX_X - 10);
        // BUG-08：预警圈半径与伤害判定 |p.x - x| < 70 对齐（原 r=62，站圈外 8px 也会被砸）
        G.warnRings.push({ x: wx, t: 0.95, tMax: 0.95, r: 70, kind: 'meteor' });
      }
      sfx('meteor_warn');   // 落点圈生成（0.95s 反应窗口起点）；每轮只播一次，不逐圈叠
    } else if (name === 'wave') {
```
- 备注：`meteor_warn` 的间隔节流 150ms，不会与 `tele_meteor`（前摇、0.35s 前）互相吞掉。

### T-07 · Boss 狂暴（A-03）
- 位置：`1302–1305`（`damageBoss` 尾部）
- old：
```js
    if (!b.enraged && b.hp <= b.maxHp * 0.4) {
      b.enraged = true; addText(b.x - 90, GY - 330, '狂暴!', '#ff5a4a', 38); shake(0.4, 10);
      addFx('hit_red', b.x - 86, GY - 130, { w: 360, h: 360, dur: 0.5, add: true, alpha: 0.8 });
    }
```
- new：
```js
    if (!b.enraged && b.hp <= b.maxHp * 0.4) {
      b.enraged = true; addText(b.x - 90, GY - 330, '狂暴!', '#ff5a4a', 38); shake(0.4, 10);
      addFx('hit_red', b.x - 86, GY - 130, { w: 360, h: 360, dur: 0.5, add: true, alpha: 0.8 });
      sfx('enrage');
    }
```

### T-08 · 冲击波 / 紫弧斩生成音（A-05，在生成函数统一落点）
- 位置：`1328–1331`（`spawnWave`；覆盖 `wave` 1259–1261 与 `sweep` 1272–1273，含狂暴延迟二连）
- old：
```js
  function spawnWave(x, dir, spd, kind) {
    G.waves.push({ x: x, vx: dir * spd, kind: kind, t: 0 });
    addFx(kind === 'lava' ? 'dust' : 'purple_smoke', x, GY - (kind === 'lava' ? 10 : 60), { w: 170, h: 120, dur: 0.3, add: false, alpha: 0.7 });
  }
```
- new：
```js
  function spawnWave(x, dir, spd, kind) {
    G.waves.push({ x: x, vx: dir * spd, kind: kind, t: 0 });
    addFx(kind === 'lava' ? 'dust' : 'purple_smoke', x, GY - (kind === 'lava' ? 10 : 60), { w: 170, h: 120, dur: 0.3, add: false, alpha: 0.7 });
    sfx(kind === 'lava' ? 'wave_fire' : 'sweep_fire');
  }
```

### T-09 · 弹幕 / 小怪出弹生成音（A-05，在生成函数统一落点）
- 位置：`1325–1327`（`spawnOrb`；覆盖 Boss `barrage` 1267–1270 与飞行小怪 1128）
- old：
```js
  function spawnOrb(x, y, vx, kind) {
    G.orbs.push({ x: x, y: y, vx: vx, r: 15, kind: kind, t: 0 });
  }
```
- new：
```js
  function spawnOrb(x, y, vx, kind) {
    G.orbs.push({ x: x, y: y, vx: vx, r: 15, kind: kind, t: 0 });
    sfx('orb_fire');
  }
```
- 备注：同帧 2 发（`barrage` 1267/1269）会被 `orb_fire` 的 60ms 节流合为 1 声，正合"一次齐射一声"。

### T-10a/b/c · 小怪前摇提示（A-05）——`updateMobs` 三处进入 `windup`，各加一个 `sfx('mob_warn');`
- 位置：`1104`（飞行怪 drone/cultist）、`1108`（铁狼）、`1111`（近战）

**T-10a · 1104（飞行怪 `fireT<=0`）**
- old：
```js
        if (m.fireT <= 0) { m.state = 'windup'; m.stateT = 0.4 / m.spdMul; }
```
- new：
```js
        if (m.fireT <= 0) { m.state = 'windup'; m.stateT = 0.4 / m.spdMul; sfx('mob_warn'); }
```

**T-10b · 1108（铁狼冲刺）**
- old：
```js
        if (adx < 110 && Math.abs(GY - p.y) < 90) { m.state = 'windup'; m.stateT = 0.3 / m.spdMul; }
```
- new：
```js
        if (adx < 110 && Math.abs(GY - p.y) < 90) { m.state = 'windup'; m.stateT = 0.3 / m.spdMul; sfx('mob_warn'); }
```

**T-10c · 1111（近战爪击）**
- old：
```js
        if (adx < 120 && Math.abs(GY - p.y) < 90) { m.state = 'windup'; m.stateT = 0.32 / m.spdMul; }
```
- new：
```js
        if (adx < 120 && Math.abs(GY - p.y) < 90) { m.state = 'windup'; m.stateT = 0.32 / m.spdMul; sfx('mob_warn'); }
```
- 备注：`mob_warn` 90ms 节流 → 同帧多只小怪只出一声。

### T-11 · 岩甲兵抛石声（A-05；落点圈 0.80s 已有视觉）
- 位置：`1134`（`mobHit` 的 `golem` 分支）
- old：
```js
      G.rocks.push({ x: sx, y: GY - 86, vx: vx, vy: -520, r: 22, t: 0 });
```
- new：
```js
      G.rocks.push({ x: sx, y: GY - 86, vx: vx, vy: -520, r: 22, t: 0 });
      sfx('rock_toss');
```

### T-12 · 自爆精英 0.65s 倒计时滴答（A-05）
- 位置：`1024`（`damageMob` 的 `volatile` 分支）
- old：
```js
        addText(m.x, GY - 140, '自爆倒计时!', '#ff6b5a', 24);
        sfx('elite');
```
- new：
```js
        addText(m.x, GY - 140, '自爆倒计时!', '#ff6b5a', 24);
        sfx('elite');
        sfx('boom_tick');
```
- 备注：`boom_tick` 用 `when` 在 0 / 0.18 / 0.36 / 0.54s 排程 4 下递增滴答，正好铺满 0.65s 读条；`elite` 0.22s 起点音 + 4 滴答 = "起始—倒计时—引爆(`explode`)"三段。

### T-13a/b · 玩家落地声（A-05/A-11；阈值 620，仅"真正的下坠"触发）
- 位置：`676`（落地到平台）与 `680`（落地到地面）
- old（a）：
```js
          p.y = landY; p.vy = 0; p.onGround = true; p.onPlat = landPlat; p.groundY = landY; p.jumps = 1; p.landT = 0.09;
```
- new（a）：
```js
          var lvP = p.vy; p.y = landY; p.vy = 0; p.onGround = true; p.onPlat = landPlat; p.groundY = landY; p.jumps = 1; p.landT = 0.09; if (lvP > 620) sfx('land');
```
- old（b）：
```js
          p.y = GY; p.vy = 0; p.onGround = true; p.onPlat = null; p.groundY = GY; p.jumps = 1; p.landT = 0.09;
```
- new（b）：
```js
          var lvG = p.vy; p.y = GY; p.vy = 0; p.onGround = true; p.onPlat = null; p.groundY = GY; p.jumps = 1; p.landT = 0.09; if (lvG > 620) sfx('land');
```
- 备注：满跳回落落地速度 ≈840（>620 → 有落地声）；短跳（`canCut` 截到 −320）≈320（无声）；平台/高台/弹簧落地更响。变量名 `lvP`/`lvG` 错开，避免 ES5 函数作用域重复 `var` 告警。

### T-14a/b · 静音切换联动总线（A-22，0 成本）+ 可选 OPT-2
- 位置：`1733`（键盘 M）与 `1886`（按钮）

**T-14a · 1733（键盘）**
- old：
```js
      if (a === 'mute') { G.muted = !G.muted; saveState(); return; }
```
- new（基础，必做）：
```js
      if (a === 'mute') { G.muted = !G.muted; saveState(); syncMuteBus(); return; }
```
- OPT-2 追加（可选，在上一行 `syncMuteBus();` 后插 `if (!G.muted) sfx('ui_on');`）：
```js
      if (a === 'mute') { G.muted = !G.muted; saveState(); syncMuteBus(); if (!G.muted) sfx('ui_on'); return; }
```

**T-14b · 1886（按钮 `doAction('mute')`）**
- old：
```js
    if (id === 'mute') { G.muted = !G.muted; saveState(); return; }
```
- new（基础，必做）：
```js
    if (id === 'mute') { G.muted = !G.muted; saveState(); syncMuteBus(); return; }
```
- OPT-2 追加（可选）：
```js
    if (id === 'mute') { G.muted = !G.muted; saveState(); syncMuteBus(); if (!G.muted) sfx('ui_on'); return; }
```
- 备注：这两个入口在 `getAC()` 之后（1732 键盘先 `getAC()`；`mousedown`/`pointerdown` 外层也已 `getAC()`），因此取消静音当帧 `ui_on` 可正常出声。`OPT-2 追加` 块是"最终整行"写法，直接替换 old 即可（与基础版二选一）。

---

## 3. OPT 可选块（0 成本，建议随 P0 一起）

### OPT-1 · Boss 死亡专属音 `bossdie`（A-13；P1 项，但 S1 的 1.6s 缓冲正是为它准备）
- 位置：`1319`（`bossDie`）
- old：
```js
    hitStop(0.12); shakeTier('boss'); sfx('explode');
```
- new：
```js
    hitStop(0.12); shakeTier('boss'); sfx('bossdie');
```
- 影响：`bossdie` 1.2s 长尾 + 0.5s 二次爆，`endT = 1.5s` 后进结算（2029 的 `win` 四音 ~0.57s 起于 `bossdie` 尾部），不会打架；若觉得尾音压到 `win`，把 `bossdie` 主 saw 时长 1.2→1.0。

### OPT-2 · 取消静音即时确认音（A-07 的一半，见 T-14 new(a)/new(b) + S1 的 `ui_on` case）
- 仅在 `!G.muted`（刚取消静音）时播 `ui_on`（660→880 triangle 0.055）；静音方向不出声（本来就要静）。
- 说明：这不是"给静音加声音"，而是在**关闭静音的那一刻**证明"设备/浏览器音频确实可用"，解决"关掉静音后毫无反馈、无法确认"的问题。若认为多余，删掉两处 `if (!G.muted) sfx('ui_on');` 即可，`syncMuteBus();` 保留。

### 不在本轮（明确不做）
- BGM / 环境声（需用户拍板）；音量 3 档 UI（跨职能）；A-07 的 `ui_confirm`/UI 语义拆分（A-09，P1）；A-10 评级音；A-14 连击/大招就绪；A-15 及以后全部 P2。

---

## 4. 预期行为（落盘后应看到）

1. 首次按键/触摸后照旧才出声；此前零节点创建（`ensureBus` 只在 `tone/noiseSnd` 首次调用时执行）。
2. 任意时刻音频节点链路：`osc/gain → sfxGain → masterGain → compressor → destination`；`grep -n "connect(ac.destination)" src/adventure.js` 只剩 `ensureBus` 与 `outNode` 的回退分支。
3. Boss 出场只响一声 `boss_wake`（低 95→58Hz），0.75s 后首个招式前摇响的是各招专属 `tele_*`，两者不再同音。
4. 狂暴瞬间（HP≤40% 那一击的命中处理内）响 `enrage`（低频轰 + 0.05s 起上扫警笛 400→720→回落 520）；此后每次 `cast→recover` 响 `vuln`（880→1320→1760 双上行），`recover→idle` 响 `vuln_end`（840→520）。
5. 陨石：前摇 `tele_meteor`(560→1120) → 0.35s 后落点圈生成 `meteor_warn`(1400→700) → 0.95s 后落地 `explode`；冲击波：前摇 `tele_wave` → 生成 `wave_fire`；紫弧斩：`tele_sweep` → `sweep_fire`；弹幕：`tele_barrage` → cast 时 `orb_fire`（同帧 2 发合 1 声）；护盾：`tele_shield` → 生效 `shieldup`（1277 原样）。
6. 小怪前摇响 `mob_warn`（同帧 4 只 → 1 声）；岩甲兵抛石 `rock_toss`；飞行小怪出弹 `orb_fire`。
7. 自爆精英：倒下 `elite` + 4 滴答（0/0.18/0.36/0.54s，1300→1900 递增）；引爆仍是 `explode`。
8. 落地只在 `vy>620` 时响 `land`；短跳无。
9. M / 按钮：静音瞬间把 `master.gain` 压 0（已排程的 `win`/`upgrade` 尾巴立即静），取消静音恢复 0.85 并响一声 `ui_on`。
10. 墙钟节流生效：同一音在 gap 内的重复调用被丢弃（`coin` 35ms、`bosshit` 30ms、`mob_warn` 90ms…），`hitstop` 期间不失效。

---

## 5. 验收方式（QA · CDP，不改 src）

### 5.1 注入脚本（`Page.addScriptToEvaluateOnNewDocument`，页面脚本执行前）

```js
(() => {
  window.__alog = { osc: 0, noise: 0, comp: 0, bufSec: 0, f0: [], maxPeak: 0 };
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  const P = AC.prototype;
  const cOsc = P.createOscillator, cBufSrc = P.createBufferSource, cComp = P.createDynamicsCompressor, cBuf = P.createBuffer;
  P.createOscillator = function () {
    const o = cOsc.call(this); window.__alog.osc++;
    const s = o.frequency.setValueAtTime.bind(o.frequency);
    o.frequency.setValueAtTime = function (v, t) { window.__alog.f0.push(Math.round(v)); return s(v, t); };
    return o;
  };
  P.createBufferSource = function () { window.__alog.noise++; return cBufSrc.call(this); };
  P.createDynamicsCompressor = function () { window.__alog.comp++; return cComp.call(this); };
  P.createBuffer = function (ch, len, sr) { window.__alog.bufSec = Math.max(window.__alog.bufSec, len / sr); return cBuf.apply(this, arguments); };
  const oc = AudioNode.prototype.connect;
  let an = null;
  AudioNode.prototype.connect = function (dest) {
    try {
      if (dest === this.context.destination) {
        if (!an) {
          an = this.context.createAnalyser(); an.fftSize = 2048; oc.call(an, this.context.destination);
          window.__alog._poll = setInterval(() => {
            const a = new Float32Array(an.fftSize); an.getFloatTimeDomainData(a);
            for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); if (v > window.__alog.maxPeak) window.__alog.maxPeak = v; }
          }, 16);
        }
        oc.call(this, an); return dest;
      }
    } catch (e) { }
    return oc.apply(this, arguments);
  };
})();
```
> 说明：只在页面里拦 `AudioNode.prototype.connect`/原型工厂，**不改源文件**；`AnalyserNode` 是直通节点，不会改变声音。测力峰值是 16ms 采样（约 1.3k 样本窗口），对 20–300Hz 低频足够，但**极限峰值**可能略低估，判据用「不削波」而非「精确峰值」。

### 5.2 断言矩阵（CDP `Runtime.evaluate`；`__adv` = `window.__adv`，3221–3290）

| # | 验收项 | 操作 | 断言 | 对应 |
|---|---|---|---|---|
| V1 | 总线存在 | 任一发声音后：`__alog.comp` | `>= 1`；同时 `__alog.osc > 0` | A-01 |
| V2 | 直连 destination 已消除 | 静态：`grep -n "connect(ac.destination)" src/adventure.js` | 仅出现在 `ensureBus`（`c.connect(ac.destination)`）与 `outNode` 回退（`ac.destination` 返回，不 connect）；`grep -c "connect(ac.destination)"` = 1 | A-01 |
| V3 | 不削波（最坏叠加） | 重置 `__alog.f0=[]; __alog.maxPeak=0`；`__adv.start(2,0); __adv.god(true); __adv.skip(25,{autoplay:true,god:true})`；再手动三连：`__adv.start(2,0); __adv.setX(720); __adv.gauge(100); var g=__adv.G; g.just.ult=true; __adv.step(1);` | `__alog.maxPeak <= 0.95`（预期实测 0.20–0.35） | A-01 |
| V4 | 噪声缓冲加长 | `__adv.start(); __adv.toBoss(); __adv.step(90);`（触发 `boss_wake`） | `__alog.bufSec >= 1.5` | A-08 |
| V5 | 六招分声前摇 | 循环 `['meteor','wave','summon','barrage','sweep','shield']`：`__alog.f0=[]; __adv.forceAttack(n); __adv.step(1);` 取 `__alog.f0[0]` | 依次 = `[560,170,320,1200,340,620]` | A-04 |
| V6 | 狂暴 | `__adv.start(); __adv.toBoss(); __adv.step(90);`（Boss 醒）→ `__alog.f0=[]; __adv.G.boss.hp = Math.floor(__adv.G.boss.maxHp*0.4)+1; __adv.hitBoss(10);`（会走 `damageBoss` 的 1302 分支） | `__alog.f0` 含 `70`（且 `__adv.G.boss.enraged === true`） | A-03 |
| V7 | 破绽开/合 | 承 V6：`__alog.f0=[]; __adv.forceAttack('meteor'); __adv.step(70);` | `f0` 含 `880`；再 `__adv.step(40)` 后 `f0` 含 `840` | A-03 |
| V8 | 陨石落点音 | 承 V7 同段 | `f0` 同时含 `560`（前摇）与 `1400`（cast 落点） | A-05 |
| V9 | 冲击波 / 紫弧斩生成 | `__alog.f0=[]; __adv.forceAttack('wave'); __adv.step(70);`；`__adv.forceAttack('sweep'); __adv.step(70);` | 各含 `170`+`110` / `340`+`430` | A-05 |
| V10 | 弹幕出弹合声 | `__alog.f0=[]; __adv.forceAttack('barrage'); __adv.step(70);` | 含 `1200` 且 `f0` 中 `700` 出现 **≤2 次**（同帧两发被 60ms 节流合 1） | A-05/A-12 |
| V11 | 小怪前摇 | `__adv.start(0,0);` 找到最近 wolf/cultist 的 x，`__adv.setX(x+90)`；`__alog.f0=[]; __adv.step(60);` | `f0` 含 `900`（`mob_warn`），且若多只同帧触发仍只 1 次/90ms | A-05 |
| V12 | 岩甲兵抛石 | `__adv.start(0,2)`（map3 第 3 区有 golem）；`g.mobs` 里筛 `kind==='golem'` 的 x，`__adv.setX(x+100)`；`__alog.f0=[]; __adv.step(120);` | `f0` 含 `210` | A-05 |
| V13 | 自爆倒计时 | `__adv.start(0,2); var g=__adv.G; var m=g.mobs.filter(function(q){return q.kind==='wolf';})[0]; m.affix='volatile'; m.hp=1; g.player.x=m.x+40; g.player.face=-1; g.just.attack=true;` `__alog.f0=[]; __adv.step(12);`（起手 0.1s 结算一次 10 伤害即击杀） | `f0` 含 `220`（elite）且含 `1300,1500,1750,1900`（4 滴答一次性排程） | A-05 |
| V14 | 落地 | `__adv.start(); __adv.god(true); var g=__adv.G; g.player.y=200; g.player.vy=0; g.player.onGround=false; __alog.f0=[]; __adv.step(60);` | `f0` 中 `190` 恰好 1 次 | A-05/A-11 |
| V15 | 静音即止 | `g.muted=true; __adv.step(1);` 后 `__alog.osc` 不再增长；再切回 `false` 后正常增长 | osc 增量 = 0 / > 0 | A-01/A-22 |
| V16 | 静音总线即时压 0 | `g.muted=true;` 调键盘 M 路径（或直接 `__adv.G.muted=true` + 触发任意音）| 听感/录屏确认 `win` 尾巴立刻消失（非断言项，记录） | A-22 |

### 5.3 「音色指纹」对照（`__alog.f0` 里首个振荡器频率 → 判定是哪个 case 响了）

| 指纹 Hz | case | 指纹 Hz | case |
|---:|---|---:|---|
| 70 | `enrage` | 210 | `rock_toss` |
| 80 | `bossdie` | 220 | `elite`（改后） |
| 90 | `boss`（兜底，正常不应出现） | 320 | `tele_summon` |
| 95 | `boss_wake` | 340 | `tele_sweep` |
| 110 | `wave_fire` | 430 | `sweep_fire` |
| 170 | `tele_wave` | 560 | `tele_meteor` |
| 190 | `land` | 620 | `tele_shield` |
| 700 | `orb_fire` | 840 | `vuln_end` |
| 880 | `vuln` | 900 | `mob_warn` |
| 1200 | `tele_barrage` | 1300/1500/1750/1900 | `boom_tick`（一次调用连推 4 个） |
| 1400 | `meteor_warn` | 660 | `ui_on`（与 `heal` 同指纹，仅在静音切换场景出现） |

> 既有音冲突提醒（用于区分，不是缺陷）：`180` 同时是 `ult`/`break` 的起点；`523` 是 `win`/`upgrade`；`300` 是 `skill`；`520` 是 `attack`；`150` 是 `bosshit`；`200` 是 `hurt`；`330`/`480` 是 `jump`/`jump2`；`500` 是 `shieldup`；`760` 是 `block`；`980` 是 `coin`。新音指纹已避开以上全部（`boss_wake` 特意用 95 而不是 90，避免与兜底 `boss` 同指纹）。

### 5.4 真机人工验收（不可自动化，Lean 版可抽做）
- iOS Safari / Android Chrome / 微信内置浏览器 各 1 次：清 localStorage 冷启 → 首次点「开始」→ 是否有声；按 `M` 两下 → 取消静音是否久违地"叮"一声（OPT-2）。
- 手机外放 30% 音量：Boss 战 6 招前摇能否**盲听分辨**（至少区分 "上升/啸叫类"(陨石) vs "下滑类"(冲击波) vs "高频唰"(紫弧斩) vs "点射"(弹幕)）；狂暴/破绽是否明显；被陨石砸 vs 被波打是否听得出。
- 狂暴四陨石 + 同时被击：无破音/爆音。

---

## 6. 落盘前自检清单（给 engineering-lead）

1. `grep -cF "<锚点>" src/adventure.js` 对 S1 与 T-01…T-14 的每个锚点都 = 1（§7 有命令）。
2. 替换 S1 后：`node --check src/adventure.js` 通过。
3. `grep -c "case '" src/adventure.js`：落盘前 = **22**，S1 落盘后 = **42**（新增 20：boss_wake, enrage, vuln, vuln_end, tele_meteor, tele_wave, tele_sweep, tele_barrage, tele_summon, tele_shield, meteor_warn, wave_fire, sweep_fire, orb_fire, mob_warn, rock_toss, boom_tick, bossdie, land, ui_on）。若不做 OPT-1（不调用 `bossdie`），case 仍在但不被调用，无害（可删）。
4. `grep -n "sfx('boss')" src/adventure.js` → 应只剩 `sfx(TELE_SFX[name] || 'boss')` 两处（T-02/T-03）与 case 定义的兜底；不再有裸调用。
5. `grep -n "connect(ac.destination)" src/adventure.js` → 1 处（`ensureBus` 里的 `c.connect(ac.destination)`）。
6. 未动：`assets/`、`build*.py`、`README.md`、`src/game.js`、`src/style.css`（`git status --short` 应只有 `src/adventure.js` + `production/`）。
   **行尾提醒**：当前 `src/adventure.js` 为 **CRLF**（`\r` 3374 个 = 每行一个）。粘贴/打补丁时请保持 CRLF（编辑器默认按原文件行尾保存；若用脚本，请对 `\r\n` 归一后再按 `\r\n` 写回），否则 `git diff` 会显示整文件换行变更。
7. 如果要求构建产物同步：`python build_adventure.py`（按仓库既有流程；不属本补丁范围）。

---

## 7. 锚点唯一性校验命令（对当前 HEAD 已跑过，全部 = 1）

```bash
cd C:/Users/22792/WorkBuddy/2026-12-25-21-59-09/coastline-runner-2d
for s in \
"// ==================== 音效 ====================" \
"shake(0.5, 12); sfx('boss');" \
"addText(b.x - 90, GY - 300, ATTACK_TITLE[name] || '', b.def.color, 30);" \
"addText(b.x - 90, GY - 300, (ATTACK_TITLE[name] || name) + '（练习）', b.def.color, 30);" \
"b.state = 'recover'; b.t = b.enraged ? 0.42 : 0.58; b.recoverT = b.t;" \
"if (b.t <= 0) { b.state = 'idle'; b.t = b.enraged ? 0.80 : 1.25; b.action = null; }" \
"if (name === 'meteor') {" \
"if (!b.enraged && b.hp <= b.maxHp * 0.4) {" \
"function spawnWave(x, dir, spd, kind) {" \
"function spawnOrb(x, y, vx, kind) {" \
"if (m.fireT <= 0) { m.state = 'windup'; m.stateT = 0.4 / m.spdMul; }" \
"if (adx < 110 && Math.abs(GY - p.y) < 90) { m.state = 'windup'; m.stateT = 0.3 / m.spdMul; }" \
"if (adx < 120 && Math.abs(GY - p.y) < 90) { m.state = 'windup'; m.stateT = 0.32 / m.spdMul; }" \
"G.rocks.push({ x: sx, y: GY - 86, vx: vx, vy: -520, r: 22, t: 0 });" \
"p.y = landY; p.vy = 0; p.onGround = true; p.onPlat = landPlat;" \
"p.y = GY; p.vy = 0; p.onGround = true; p.onPlat = null;" \
"if (a === 'mute') { G.muted = !G.muted; saveState(); return; }" \
"if (id === 'mute') { G.muted = !G.muted; saveState(); return; }" \
"hitStop(0.12); shakeTier('boss'); sfx('explode');" \
; do printf "%2s  %s\n" "$(grep -cF "$s" src/adventure.js)" "$s"; done
```
> 当前 HEAD 输出全部为 `1`。若 engineering-lead 改动导致某个字段数 ≠ 1，按同一锚点语义（同一函数内）手工定位即可，代码块本身不需要改。

---

## 8. 风险 / 回滚 / 未验证

| 风险 | 级别 | 处置 |
|---|---|---|
| 压缩器把整体压"平"/变闷【待听】 | 中 | 单点调参：`ensureBus` 的 `threshold: -16→-10`、`ratio: 8→4`；或 `master.gain 0.85→0.9`；不动调用侧 |
| `enrage`（≈0.24 叠峰）被压缩后不够"炸"【待听】 | 低 | 提高 `enrage` 的 `saw 0.07→0.09`；或把 `bossdie`/`enrage` 的 `master` 走独立 `sfx` 音量（现无此需求，先不做） |
| `land` 在满跳时每次都响，可能偏吵【待听】 | 低 | 把阈值 `620→760`（只让平台/高台/弹簧落地响）；或删除 T-13 的 `if` 语句 |
| `tele_*` 与 `vuln` 音区相近导致"预警 vs 奖赏"混淆【待听】 | 低 | 实听若混：`vuln` 改「高—更高」三连（880/1320/1760 再叠一个 1760 短音）或降到 660→990；`tele_sweep` 上扫 340→1500 是噪声主导、`vuln` 是纯三角波，音色差异应够 |
| `spawnOrb` 给小怪也加了 `orb_fire`，Boss 弹幕 + 小怪弹同屏偏多【推演】 | 低 | 60ms 节流已合并同帧齐射；若仍多，把 `orb_fire` 间隔 60→90，或只在 `spawnOrb` 里加 `if (G.boss && G.boss.awake) sfx('orb_fire');` |
| 墙钟节流用 `performance.now()`：后台标签页 `performance.now()` 变慢/正常、不影响正确性 | 低 | 无 |
| `ensureBus` 的 `try` 在无 `DynamicsCompressorNode` 的极老环境抛错 → `BUS=null` → 直连；不影响旧行为 | 低 | 无 |
| 回滚 | — | 单文件：`git checkout -- src/adventure.js` 即完全回滚（本补丁未触碰其他文件/资产） |

**本次未验证（必须声明）**：以上所有频率/峰值/轴向/听感判断均为**代码推演**，没有实听；压缩后真实输出峰值与"压扁感"、真机扬声器可听度、`vuln` 与 `tele_*` 的主观可辨度、`land` 是否偏吵、`vuln_end` 是否多余，均需 §5.4 真机确认后再微调参数。S1 若先单独落盘，可先跑 V1–V4、V15 验证总线/缓冲/静音，再合 T 系列跑 V5–V14。

> **落盘后更正（T-7 第二步，2026-12-26）**：以上 §8 的「回滚 = `git checkout -- src/adventure.js`」**已作废** —— 工作区还有其它成员未提交的改动，`git checkout` 会一并抹掉。回滚请用 `production/polish/audio/_backup/adventure.T8.js` 覆盖 `src/adventure.js`，再 `python build_adventure.py`（详见 `p0_apply_report.md` §5）。§5.2 的 V5 表项也以 `audio_acceptance.md` 的 V5a/V5b 为准（`__adv.forceAttack` 不走 `startBossAttack`，不会播前摇音）。

</details>
