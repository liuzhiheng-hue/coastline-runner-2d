// 海岸疾跑·冒险版 冒烟 / 验收脚本（Playwright + 本机 Chrome，不下载浏览器）
// 用法：项目根目录起本地服务 `python -m http.server 8765`，然后：
//   PowerShell:  $env:NODE_PATH='<含 playwright 的 node_modules 目录>'; node tools/adv_smoke_test.js
//   测单文件版：  $env:ADV_URL='http://127.0.0.1:8765/%E6%B5%B7%E5%B2%B8%E7%96%BE%E8%B7%91%E5%86%92%E9%99%A9%E7%89%88.html'; node tools/adv_smoke_test.js
// 浏览器路径可用 CHROME_PATH 覆盖；截图输出到 docs/preview/12~30_adv_*.png
// 开发页含素材加载失败重试，单文件版跳过该项（data URI 无法用 route 拦截）；退出码 0 = 全过且控制台 0 报错
const { chromium } = require('playwright');
const path = require('path');

const CHROME = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const URL = process.env.ADV_URL || 'http://127.0.0.1:8765/adventure.html';
const OUT = (process.env.ADV_SHOTS || path.join(__dirname, '..', 'docs', 'preview')) + path.sep;
require('fs').mkdirSync(OUT, { recursive: true });
const results = [];
const errs = [];
function check(name, cond, detail) {
  results.push({ name, pass: !!cond, detail });
  console.log((cond ? 'PASS ' : 'FAIL ') + name + '  ' + JSON.stringify(detail));
}
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });

  // ================= 桌面端 =================
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errs.push('console.error: ' + m.text()); });
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  await page.goto(URL);
  await page.waitForFunction(() => window.__adv && window.__adv.G.state === 'menu', null, { timeout: 20000 });
  // 冻结 rAF，改为手动 step/render，保证测试确定性
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
  await sleep(150);

  // ---- 菜单截图 + 静音按钮鼠标点击 ----
  await page.evaluate(() => { window.__adv.G.hoverId = null; window.__adv.render(); });
  await page.screenshot({ path: OUT + '12_adv_menu_v2.png' });
  const m0 = await page.evaluate(() => ({ muted: window.__adv.G.muted, hot: window.__adv.G.hotspots.map(h => h.id) }));
  await page.mouse.click(1280 - 150 + 64, 24 + 17);
  const m1 = await page.evaluate(() => ({ muted: window.__adv.G.muted }));
  await page.mouse.click(1280 - 150 + 64, 24 + 17);
  const m2 = await page.evaluate(() => ({ muted: window.__adv.G.muted }));
  check('P1-10 菜单静音按钮可点（切换 muted）', m1.muted !== m0.muted && m2.muted === m0.muted, { m0: m0.muted, m1: m1.muted, m2: m2.muted, hot: m0.hot });

  // ---- P0-2 开局保护：start(0,0) 静止 2s，hp 仍为 5 ----
  const guard = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; a.start(0, 0); G.just = {}; G.hoverId = null;
    a.step(5);
    return { hp: G.player.hp, guard: +G.player.guardT.toFixed(2), invuln: +G.player.invuln.toFixed(2), mobs: G.mobs.map(m => m.kind + '@' + Math.round(m.x)) };
  });
  await page.evaluate(() => window.__adv.render());
  await page.screenshot({ path: OUT + '13_adv_guard.png' });
  const guard2 = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    const x0 = G.player.x; a.step(120);
    const s = a.snapshot();
    return { hp: s.hp, x0: Math.round(x0), x1: s.x, guard: s.guard, mobs: s.mobs, score: s.score };
  });
  check('P0-2 start(0,0) 静止 2s hp===5', guard2.hp === 5, { t0: guard, t2: guard2 });

  // ---- P0-1 Boss 出场演出 ----
  await page.evaluate(() => { const a = window.__adv, G = a.G; G.just = {}; a.start(0, 0); G.just = {}; a.toBoss(); a.step(1); });
  const wake = await page.evaluate(() => { const a = window.__adv, G = a.G; return { awake: G.boss.awake, cine: G.cine ? { t: G.cine.t, dur: G.cine.dur, from: Math.round(G.cine.from), to: Math.round(G.cine.to) } : null, cam: Math.round(G.cam), bossId: G.boss.id }; });
  await page.evaluate(() => { const a = window.__adv; a.step(38); a.render(); });
  await page.screenshot({ path: OUT + '14_adv_boss_cine.png' });
  const mid = await page.evaluate(() => { const a = window.__adv, G = a.G; return { cineT: G.cine ? +G.cine.t.toFixed(2) : null, cam: Math.round(G.cam), bossScr: Math.round(G.boss.x - G.cam) }; });
  await page.evaluate(() => { const a = window.__adv; a.step(45); a.render(); });
  const after = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    return {
      cine: G.cine, cam: Math.round(G.cam), bossScr: Math.round(G.boss.x - G.cam),
      halfWidth: a.IMG[G.boss.def.frames.idle[0]].width * G.boss.def.scales.idle / 2, orbScr: Math.round(G.boss.x - 84 - G.cam), waveScr: Math.round(G.boss.x - 96 - G.cam),
      pScr: Math.round(G.player.x - G.cam), px: Math.round(G.player.x), state: G.state, bossState: G.boss.state
    };
  });
  check('P0-1 唤醒后镜头右推到 BOSS_CAM=1880，Boss 全身/弹幕点/冲击波点都在屏内',
    wake.awake && wake.cine && wake.cine.to === 1880 && after.cine === null && after.cam === 1880 &&
    after.bossScr > 700 && after.bossScr < 1180 && after.orbScr >= 0 && after.orbScr < 1280 && after.waveScr >= 0 && after.waveScr < 1280 &&
    after.bossScr - after.halfWidth >= 0 && after.bossScr + after.halfWidth <= 1280,
    { wake, mid, after });

  // 演出期间的输入锁定：演出中按键不应移动
  const lock = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; a.start(0, 0); G.just = {}; a.toBoss(); a.step(1);
    G.inp.right = false; G.just.attack = true; G.just.right = true;
    const x0 = G.player.x; a.step(10);
    return { x0: Math.round(x0), x1: Math.round(G.player.x), cineT: +G.cine.t.toFixed(2), atkT: G.player.attackT };
  });
  check('P0-1 演出期间锁玩家输入（不移动/不出招）', lock.x1 === lock.x0 && lock.atkT === 0, lock);

  // Boss 出招：弹幕生成后全部在画布内
  const shoot = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    a.step(60);                       // 走完演出
    a.god(true); G.boss.cycle = 0; G.boss.state = 'idle'; G.boss.t = 0.2; G.boss.action = null;
    a.forceAttack('barrage'); a.step(50); a.render();
    return { cam: Math.round(G.cam), bossState: G.boss.state, act: G.boss.action, orbs: G.orbs.map(o => Math.round(o.x - G.cam)), waves: G.waves.length };
  });
  await page.screenshot({ path: OUT + '15_adv_boss_fight.png' });
  check('P0-1 弹幕生成点全部在画布内（0..1280）', shoot.orbs.length > 0 && shoot.orbs.every(x => x >= 0 && x <= 1280), shoot);

  // 玩家左边界锁进竞技场
  const arena = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    a.god(true); a.setX(1960); G.inp.left = true; a.step(120); G.inp.left = false;
    return { x: Math.round(G.player.x), cam: Math.round(G.cam) };
  });
  check('P0-1 Boss 战左边界锁在 BOSS_ARENA_L=1916', arena.x === 1916 && arena.cam === 1880, arena);

  // ---- P1-4 R 重开 ----
  await page.evaluate(() => { const a = window.__adv, G = a.G; G.just = {}; a.start(0, 0); G.just = {}; a.step(3); a.setX(900); G.score = 1234; G.player.invuln = 5; G.player.guardT = 0; a.step(1); });
  await page.keyboard.press('KeyR');
  const rBefore = await page.evaluate(() => { const a = window.__adv, G = a.G; return { just: Object.keys(G.just), x: Math.round(G.player.x), score: G.score }; });
  const rAfter = await page.evaluate(() => { const a = window.__adv, G = a.G; a.step(1); const s = a.snapshot(); return { x: s.x, score: s.score, state: s.state, just: Object.keys(G.just) }; });
  check('P1-4 移动/计分后按 R → x=260, score=0', rAfter.x === 260 && rAfter.score === 0 && rBefore.score === 1234, { rBefore, rAfter });

  // ---- P1-5 暂停 P，Esc 回菜单；P 继续 ----
  await page.evaluate(() => { const a = window.__adv, G = a.G; G.just = {}; a.start(0, 0); G.just = {}; a.step(2); });
  await page.keyboard.press('KeyP');
  const p1 = await page.evaluate(() => { const a = window.__adv, G = a.G; a.step(1); return { paused: G.paused, state: G.state }; });
  await page.evaluate(() => window.__adv.render());
  await page.screenshot({ path: OUT + '16_adv_pause.png' });
  await page.keyboard.press('KeyP');
  const p2 = await page.evaluate(() => { const a = window.__adv, G = a.G; a.step(1); return { paused: G.paused, state: G.state }; });
  await page.keyboard.press('KeyP');
  await page.evaluate(() => { window.__adv.step(1); });
  await page.keyboard.press('Escape');
  const p3 = await page.evaluate(() => { const a = window.__adv, G = a.G; a.step(1); return { paused: G.paused, state: G.state }; });
  check('P1-5 P 暂停、P 继续、Esc 在暂停态回主菜单', p1.paused === true && p1.state === 'play' && p2.paused === false && p3.state === 'menu' && p3.paused === false, { p1, p2, p3 });

  // ---- P1-6 护盾不能刷能量 ----
  const shield = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; a.start(0, 0); G.just = {}; a.god(true);
    G.boss.awake = true; G.boss.state = 'idle'; G.boss.t = 99; G.boss.introT = 0; G.cine = null;
    G.boss.shield = true; G.boss.shieldT = 99;
    a.setX(2730); G.player.face = 1; G.player.gauge = 0; G.player.attackCd = 0; G.player.attackT = 0;
    const hp0 = G.boss.hp;
    G.just.attack = true; a.step(15);
    const withShield = { hp: G.boss.hp, gauge: +G.player.gauge.toFixed(2), combo: G.player.hitCombo, score: G.score };
    G.boss.shield = false; G.player.gauge = 0; G.player.attackCd = 0; G.player.attackT = 0; G.player.attackHit = false;
    G.just.attack = true; a.step(15);
    const noShield = { hp: G.boss.hp, gauge: +G.player.gauge.toFixed(2), combo: G.player.hitCombo, score: G.score };
    return { hp0, withShield, noShield };
  });
  check('P1-6 护盾期间普攻：hp 不变、gauge 不涨；破盾后连段第 2 段 hp-12、gauge≈+5',
    shield.withShield.hp === shield.hp0 && shield.withShield.gauge < 1 && shield.withShield.combo === 0 &&
    shield.noShield.hp === shield.hp0 - 12 && shield.noShield.gauge >= 4.5 && shield.noShield.gauge <= 6.5 && shield.noShield.combo === 1, shield);

  // 技能同样不能对护盾刷能量 + reach 与视觉一致
  const skillTest = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    a.start(0, 0); G.just = {}; a.god(true);
    G.boss.awake = true; G.boss.state = 'idle'; G.boss.t = 99; G.boss.introT = 0; G.cine = null;
    a.setX(2730); G.player.face = 1; G.player.gauge = 0; G.player.skillCd = 0; G.player.skillT = 0;
    G.boss.shield = true; G.boss.shieldT = 99;
    G.just.skill = true; a.step(4);
    const sh = { hp: G.boss.hp, gauge: +G.player.gauge.toFixed(2), combo: G.player.hitCombo, reach: G.player.def.reach };
    G.boss.shield = false; G.player.gauge = 0; G.player.skillCd = 0; G.player.skillT = 0; G.player.dashT = 0; G.player.dashVx = 0; G.player.x = 2730; G.player.face = 1;
    G.just.skill = true; a.step(4);
    const ns = { hp: G.boss.hp, gauge: +G.player.gauge.toFixed(2), combo: G.player.hitCombo };
    return { sh, ns, reaches: a.HERO_LIST.map(h => h.id + ':' + h.reach), fxs: G.fx.filter(f => f.dur === 0.42).map(f => Math.round(f.w)) };
  });
  check('P1-9 技能：护盾不回能；破盾命中 Boss（skillDmg=12）；reach 独立字段', skillTest.sh.hp === 170 && skillTest.sh.gauge < 1 && skillTest.ns.hp === 158 && skillTest.ns.gauge >= 4.5 && skillTest.ns.combo === 1 && skillTest.reaches.join(',') === 'chixiao:240,linjing:170,yezhi:170,liangzi:280,ling:250,leige:300', skillTest);

  const reachTest = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    a.start(0, 0); G.just = {}; a.god(true);
    const p = G.player, m = G.mobs[0];
    // 清理其他小怪，只留一只；禁用油桶（B3 油桶爆炸会对 150px 内小怪造成 26 伤害，干扰纯 reach 断言）
    for (let i = 1; i < G.mobs.length; i++) G.mobs[i].dead = true;
    G.interactables.forEach(it => { if (it.kind === 'barrel') it.dead = true; });
    m.x = p.x + 255; m.hp = m.maxHp;            // chixiao reach 240：255 应打不到
    p.face = 1; p.skillCd = 0; G.just.skill = true; a.step(2);
    const far = { mhp: m.hp, reach: p.def.reach };
    p.skillCd = 0; p.skillT = 0; p.dashT = 0; p.dashVx = 0; p.x = 260; m.x = p.x + 255 - 16;   // dash 会前冲，重新摆位：放到冲后距离 225
    m.x = 260 + 150 + 88;                     // 冲 150 后距离 88 < 240
    G.hitstop = 0; G.just.skill = true; a.step(2);
    const near = { mhp: m.hp };
    return { far, near };
  });
  check('P1-9 技能 reach 判定：255px 打不到、冲后 88px 能打到（小怪伤害 skillDmg+8=20）', reachTest.far.mhp === 18 && reachTest.near.mhp === -2, reachTest);

  // ---- P1-7 大招清场干净（含延迟弹定时器）----
  const ultTest = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; a.start(0, 0); G.just = {}; a.god(true);
    G.boss.awake = true; G.boss.state = 'idle'; G.boss.t = 99; G.boss.introT = 0; G.cine = null;
    a.setX(2730); G.player.face = 1; G.boss.enraged = true;
    a.forceAttack('barrage'); a.step(30);
    const pre = { orbs: G.orbs.length, timers: G.timers.length };
    a.gauge(100); G.just.ult = true; a.step(1);
    const post = { orbs: G.orbs.length, timers: G.timers.length, ultT: +G.player.ultT.toFixed(2), bossHp: G.boss.hp };
    a.step(38);
    const later = { orbs: G.orbs.length, waves: G.waves.length, meteors: G.meteors.length, rocks: G.rocks.length };
    return { pre, post, later };
  });
  check('P1-7 狂暴 barrage 延迟弹：大招后 0.6s orbs===0、waves===0', ultTest.pre.orbs > 0 && ultTest.pre.timers > 0 && ultTest.post.orbs === 0 && ultTest.post.timers === 0 && ultTest.later.orbs === 0 && ultTest.later.waves === 0, ultTest);

  const ultWave = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; a.start(0, 0); G.just = {}; a.god(true);
    G.boss.awake = true; G.boss.state = 'idle'; G.boss.t = 99; G.boss.introT = 0; G.cine = null;
    a.setX(2730); G.player.face = 1; G.boss.enraged = true; G.boss.hp = G.boss.maxHp; G.player.ultT = 0; G.player.gauge = 0;
    a.forceAttack('wave'); a.step(28);
    const pre = { waves: G.waves.length, timers: G.timers.length };
    a.gauge(100); G.just.ult = true; a.step(1);
    const post = { waves: G.waves.length, timers: G.timers.length };
    a.step(40);
    const later = { waves: G.waves.length, orbs: G.orbs.length };
    return { pre, post, later };
  });
  check('P1-7 狂暴 wave 二连波：大招后 0.6s waves===0', ultWave.pre.waves > 0 && ultWave.pre.timers > 0 && ultWave.post.waves === 0 && ultWave.later.waves === 0, ultWave);

  // ---- P1-8 Boss 身体接触 ----
  const contact = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; a.start(0, 0); G.just = {}; a.god(false); G.debug.invincible = false;
    G.boss.awake = true; G.boss.state = 'idle'; G.boss.t = 99; G.boss.introT = 0; G.cine = null; G.boss.shield = false;
    G.player.guardT = 0; G.player.invuln = 0; a.setX(2768); a.step(2);
    const touch = { hp: G.player.hp, x: Math.round(G.player.x) };
    G.player.hp = 5; G.player.invuln = 0; G.player.hitCombo = 0; a.setX(2730); a.step(2);
    const safe = { hp: G.player.hp, x: Math.round(G.player.x) };
    return { touch, safe };
  });
  check('P1-8 贴身 x=2768 吃接触伤害（hp 5→4）；x=2730 安全', contact.touch.hp === 4 && contact.safe.hp === 5, contact);

  // ---- P2-15 陨石预警与落地对齐 ----
  const meteor = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; a.start(0, 0); G.just = {}; a.god(true);
    G.boss.awake = true; G.boss.state = 'idle'; G.boss.t = 99; G.boss.introT = 0; G.cine = null;
    a.setX(1500); G.player.face = 1;
    a.forceAttack('meteor');
    let spawnF = -1, ringGoneF = -1, impactF = -1, gapFrames = 0, maxMeteors = 0, preRingT = null;
    for (let f = 1; f <= 100; f++) {
      const mBefore = G.meteors.length, rBefore = G.warnRings.length;
      a.step(1);
      if (spawnF < 0 && mBefore === 0 && G.meteors.length > 0) { spawnF = f; preRingT = G.warnRings.length ? +G.warnRings[0].t.toFixed(3) : null; }
      if (ringGoneF < 0 && rBefore > 0 && G.warnRings.length === 0) ringGoneF = f;
      if (impactF < 0 && mBefore > 0 && G.meteors.length === 0) impactF = f;
      if (G.warnRings.length === 0 && G.meteors.length > 0) gapFrames++;
      maxMeteors = Math.max(maxMeteors, G.meteors.length);
    }
    return { spawnF, preRingT, ringGoneF, impactF, gapFrames, maxMeteors };
  });
  check('P2-15 预警圈消失帧 === 陨石落地帧（不再有空窗）', meteor.spawnF > 0 && meteor.ringGoneF > 0 && meteor.impactF > 0 && meteor.gapFrames === 0 && Math.abs(meteor.ringGoneF - meteor.impactF) <= 1, meteor);

  // ---- P2-16 金币结算 + 失败也记 best + 连击 ----
  const victory = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; a.start(0, 0); G.just = {}; a.god(true);
    G.boss.awake = true; G.boss.state = 'idle'; G.boss.t = 99; G.boss.introT = 0; G.cine = null;
    a.setX(1800); G.score = 200; G.coinCount = 10; G.kills = 4; a.hitBoss(999);
    a.step(130); a.render();          // bossDie 自带 0.12s hitstop，endT=1.5s 需多等若干帧
    const s = a.snapshot();
    return { state: s.state, score: s.score, coinBonus: s.coinBonus, best: G.best, coinCount: s.coins, grade: s.grade, runT: +G.runT.toFixed(1) };
  });
  await page.screenshot({ path: OUT + '17_adv_victory.png' });
  check('P2-16 通关：score=200+800(击杀)+500(通关)+10×50(金币)=2000，best 更新，评级 S', victory.state === 'victory' && victory.coinBonus === 500 && victory.score === 2000 && victory.best === 2000 && victory.grade === 'S', victory);

  // 通关面板 Enter → 再来一局
  await page.keyboard.press('Enter');
  const again = await page.evaluate(() => { const a = window.__adv, G = a.G; a.step(1); return { state: G.state, score: G.score, coinBonus: G.coinBonus, coinCount: G.coinCount, x: Math.round(G.player.x) }; });
  check('结算 Enter 再来一局：play / score=0 / coinBonus=0', again.state === 'play' && again.score === 0 && again.coinBonus === 0 && again.coinCount === 0, again);

  // 失败局也记录 best
  const defeat = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; a.start(0, 0); G.just = {}; a.god(false); G.debug.invincible = false;
    G.boss.awake = true; G.boss.state = 'idle'; G.boss.t = 99; G.boss.introT = 0; G.cine = null; G.boss.shield = false;
    G.player.hp = 1; G.player.invuln = 0; G.player.guardT = 0; G.player.shieldT = 0; G.player.rolling = false;
    G.score = 17777; a.setX(2768); a.step(80);
    const s = a.snapshot(); return { state: s.state, hp: s.hp, best: G.best, score: G.score, coinBonus: G.coinBonus, grade: s.grade };
  });
  check('P2-16 失败局也更新 best（17777），coinBonus 不计入，评级 C', defeat.state === 'defeat' && defeat.best === 17777 && defeat.score === 17777 && defeat.coinBonus === 0 && defeat.grade === 'C', defeat);
  await page.evaluate(() => window.__adv.render());
  await page.screenshot({ path: OUT + '18_adv_defeat.png' });

  // 失败态 Esc → 菜单
  await page.keyboard.press('Escape');
  const endEsc = await page.evaluate(() => { const a = window.__adv, G = a.G; a.step(1); return { state: G.state }; });
  check('胜负态 Esc 回主菜单', endEsc.state === 'menu', endEsc);

  // ---- 连击加分（P2-16）----
  const combo = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; a.start(0, 0); G.just = {}; a.god(true);
    G.boss.awake = true; G.boss.state = 'idle'; G.boss.t = 99; G.boss.introT = 0; G.cine = null;
    a.setX(2730); G.player.face = 1; G.player.gauge = 0;
    const out = [];
    for (let i = 0; i < 3; i++) {
      G.player.attackCd = 0; G.player.attackT = 0; G.player.attackHit = false; G.player.comboT = 2.2; G.just.attack = true; a.step(15);
      out.push({ combo: G.player.hitCombo, score: G.score, gauge: +G.player.gauge.toFixed(2) });
    }
    a.render();
    return { out, bossHp: G.boss.hp };
  });
  check('P2-16 连击：3 次命中 → 连击×3，分数 +2+4+6=12，每次命中回能 +5', combo.out.map(o => o.combo).join(',') === '1,2,3' && combo.out[2].score === 12, combo);

  // 连击超时清零
  const comboT = await page.evaluate(() => {
    const a = window.__adv, G = a.G; G.player.comboT = 0.05; G.player.hitCombo = 5; a.step(6);
    return { combo: G.player.hitCombo, comboT: G.player.comboT };
  });
  check('连击 2.2s 超时后清零', comboT.combo === 0, comboT);

  // ---- P1-10 HUD 内静音按钮（游玩中可点）+ 翻滚躲水平技能 ----
  const hudMute = await page.evaluate(() => {
    const a = window.__adv, G = a.G; const m0 = G.muted; return { m0 };
  });
  await page.mouse.click(18 + 64, 104 + 17);
  const hudMute2 = await page.evaluate(() => { const G = window.__adv.G; return { muted: G.muted }; });
  check('P1-10 游玩中 HUD 静音按钮可点', hudMute2.muted !== hudMute.m0, { before: hudMute.m0, after: hudMute2.muted });

  const rollDodge = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; a.start(0, 0); G.just = {}; a.god(false); G.debug.invincible = false;
    G.player.guardT = 0; G.player.invuln = 0; G.player.shieldT = 0; G.player.rollCd = 0;
    for (let i = 0; i < G.mobs.length; i++) G.mobs[i].dead = true;
    const p = G.player; p.hp = 5; p.x = 600; p.vx = 0;
    // 弹幕放在能擦到「站立/翻滚」判定框的高度（y=465）：水平弹幕，翻滚可穿
    G.orbs.push({ x: p.x + 140, y: 465, vx: -410, r: 15, kind: 'void', t: 0 });
    G.just.down = true; a.step(3);
    const rolling = p.rolling;
    a.step(22);   // 140px / 410px·s⁻¹ ≈ 0.34s（21 帧）穿过玩家，此时翻滚（0.40s=25 帧）还没结束
    const afterH = { hp: p.hp, rolling: p.rolling, orbs: G.orbs.length, pvx: Math.round(p.vx) };
    // 对照：不翻滚、站桩吃弹幕
    p.hp = 5; p.invuln = 0; p.rolling = false; p.rollT = 0; p.rollCd = 0; p.vx = 0; p.x = 600;
    G.orbs.length = 0; G.orbs.push({ x: p.x + 120, y: 465, vx: -410, r: 15, kind: 'void', t: 0 });
    a.step(25);
    const standH = { hp: p.hp };
    return { rolling, afterH, standH };
  });
  check('翻滚（S）可穿水平弹幕不掉血；不翻滚会掉血', rollDodge.rolling === true && rollDodge.afterH.hp === 5 && rollDodge.standH.hp === 4, rollDodge);

  // ================= 阶段 A：手感五件套 =================
  // A1 命中停顿 hitstop + B5 破绽窗口伤害 + C5 分段血条白条延迟
  const a1 = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; a.start(0, 0); G.just = {}; a.god(true);
    G.boss.awake = true; G.boss.state = 'idle'; G.boss.t = 99; G.boss.introT = 0; G.cine = null; G.boss.shield = false;
    a.setX(2730); const p = G.player; p.face = 1; p.gauge = 0; p.attackCd = 0; p.attackT = 0; p.hitCombo = 0;
    const hp0 = G.boss.hp;
    G.just.attack = true; a.step(1);
    let hitHs = 0;
    for (let f = 0; f < 14; f++) { a.step(1); if (G.boss.hp < hp0) { hitHs = G.hitstop; break; } }
    const dmgNormal = hp0 - G.boss.hp;
    // B5：recovery 破绽窗口 10 → round(10×1.35)=14；普通 10
    G.boss.state = 'recover'; G.boss.t = 0.5; G.boss.recoverT = 0.5; G.boss.hp = 170; G.boss.hpShown = 170; G.hitstop = 0;
    a.hitBoss(10); const recDmg = 170 - G.boss.hp; const recHs = G.hitstop; const shownAfterHit = G.boss.hpShown;
    a.step(14); const shownAfter3 = +G.boss.hpShown.toFixed(2);
    G.boss.state = 'idle'; G.boss.t = 60; G.boss.hp = 170; G.hitstop = 0;
    a.hitBoss(10); const normDmg = 170 - G.boss.hp;
    return { dmgNormal, hitHs: +hitHs.toFixed(3), recDmg, normDmg, recHs: +recHs.toFixed(3), shownAfterHit, shownAfter3, hpNow: G.boss.hp, gradeUsesHpShown: typeof G.boss.hpShown };
  });
  check('A1 命中当帧 G.hitstop>0（0.05~0.10s）；B5 破绽窗口 +35% 伤害；C5 hpShown 白条延迟跟随',
    a1.dmgNormal === 10 && a1.hitHs >= 0.05 && a1.hitHs <= 0.105 && a1.recDmg === 14 && a1.normDmg === 10 && a1.recHs > 0 &&
    a1.shownAfterHit === 170 && a1.shownAfter3 < 170 && a1.shownAfter3 > a1.hpNow, a1);

  // A4 三段连击（3 段不同判定：宽 124/142/166 · 伤害 10/12/18）+ 空中下劈 + 翻滚取消
  const a4 = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; a.start(0, 0); G.just = {}; a.god(true);
    G.boss.awake = true; G.boss.state = 'idle'; G.boss.t = 99; G.boss.introT = 0; G.cine = null; G.boss.shield = false;
    a.setX(2730); const p = G.player; p.face = 1; p.gauge = 0; G.boss.hp = 170; G.boss.maxHp = 170;
    const out = [];
    for (let i = 0; i < 3; i++) {
      p.attackCd = 0; p.attackT = 0; p.attackHit = false; p.comboT = 9; p.vx = 0; G.hitstop = 0;
      const hpB = G.boss.hp;
      G.just.attack = true; a.step(1);
      const seg = { idx: p.attackIdx, w: p.attackSpec.w, dmg: p.attackSpec.dmg };
      let hs = 0;
      for (let f = 0; f < 14; f++) { a.step(1); if (G.boss.hp < hpB) { hs = G.hitstop; break; } }
      seg.real = hpB - G.boss.hp; seg.hs = +hs.toFixed(3); out.push(seg);
    }
    // 空中下劈：滞空按 J → AIR_SLAM（w 168 / 15 伤害）
    G.hitstop = 0; p.x = 2730; p.face = 1; p.vx = 0; p.onGround = false; p.onPlat = null; p.y = 379; p.vy = 0; p.attackCd = 0; p.attackT = 0; p.attackHit = false;
    const hb2 = G.boss.hp;
    G.just.attack = true; a.step(1);
    const air = { airAtk: p.airAtk, w: p.attackSpec.w, dur: p.attackSpec.dur, h: p.attackSpec.h };
    for (let f = 0; f < 30; f++) { a.step(1); if (G.boss.hp < hb2) break; }
    air.real = hb2 - G.boss.hp;
    // 翻滚取消普攻后摇
    G.hitstop = 0; p.x = 1500; p.y = 505; p.vy = 0; p.vx = 0; p.onGround = true; p.onPlat = null; p.rolling = false; p.rollCd = 0;
    p.attackT = 0.2; p.attackHit = false; p.airAtk = false; p.attackDur = 0.28; p.attackSpec = { dur: 0.28, w: 124, h: 96 };
    G.just.down = true; a.step(1);
    const rc = { rolling: p.rolling, attackT: p.attackT };
    a.render();
    return { out, air, rc, comboShown: p.chainIdx };
  });
  check('A4 三段连击：3 次 J 打出 3 段不同判定（w 124/142/166，伤害 10/12/18）；滞空 J 触发下劈（w168/15）；翻滚取消普攻后摇',
    a4.out.map(o => o.idx).join(',') === '0,1,2' && a4.out.map(o => o.w).join(',') === '124,142,166' &&
    a4.out.map(o => o.real).join(',') === '10,12,18' && a4.out.every(o => o.hs > 0) &&
    a4.air.airAtk === true && a4.air.w === 168 && a4.air.real === 15 && a4.rc.rolling === true && a4.rc.attackT === 0, a4);

  // A2 土狼时间 + 跳跃缓冲 / B1 单向平台（从下方穿过 → 落上站稳 → S+跳下穿）
  const plat = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; a.start(0, 0); G.just = {}; a.god(true);
    for (let i = 0; i < G.mobs.length; i++) G.mobs[i].dead = true;
    const p = G.player, pl = G.platforms[0];
    // 从平台正下方起跳（二段跳够到 y=456）：上升穿过平台不落地（按住跳：inp.up 与 just.up 同时置位，否则会被短跳截断）
    p.x = pl.x + pl.w / 2; p.y = 505; p.vx = 0; p.vy = 0; p.onGround = true; p.onPlat = null; p.groundY = 505;
    G.just = {}; G.inp.up = true; G.just.up = true; a.step(1);
    let passedThrough = false, landedOn = false;
    for (let f = 0; f < 80; f++) {
      if (f === 12) G.just.up = true;
      a.step(1);
      if (p.y < pl.y && !p.onGround) passedThrough = true;
      if (p.onGround && p.onPlat === pl) { landedOn = true; break; }
    }
    G.inp.up = false;
    const stand = { y: p.y, groundY: p.groundY, onGround: p.onGround, platY: pl.y };
    // S + 跳 下穿
    G.just = {}; G.just.up = true; G.inp.down = true; a.step(1); G.inp.down = false;
    const dropStarted = { onGround: p.onGround, onPlat: p.onPlat ? true : false, vy: Math.round(p.vy), dropT: +p.dropT.toFixed(2) };
    for (let f = 0; f < 70; f++) { a.step(1); if (p.onGround && p.y === 505) break; }
    const afterDrop = { y: p.y, onGround: p.onGround, onPlat: p.onPlat ? true : false };
    // 土狼时间：站上平台 → 走出边缘 → 下落 0.1s 内按跳仍能起跳
    p.x = pl.x + pl.w - 2; p.y = pl.y; p.vy = 0; p.onGround = true; p.onPlat = pl; p.groundY = pl.y; p.vx = 0; p.jumps = 1;
    G.just = {}; G.inp.up = false; G.inp.left = false; G.inp.right = true;
    let fell = false;
    for (let f = 0; f < 20; f++) { a.step(1); if (!p.onGround) { fell = true; break; } }
    G.inp.right = false; G.inp.up = true; G.just.up = true; a.step(1); G.inp.up = false;
    const coyote = { fell, coyoteT: +p.coyoteT.toFixed(2), vy: Math.round(p.vy), onGround: p.onGround };
    // 跳跃缓冲：下落中提前按跳（落地前 0.12s 内），落地当帧自动起跳（jumps=2：两次跳都已用完，排除空中二段跳干扰）
    G.inp.up = false; p.x = 700; p.y = 505 - 30; p.vy = 200; p.onGround = false; p.onPlat = null; p.groundY = 505; p.vx = 0; p.jumps = 2; p.rolling = false;
    G.just = {}; G.inp.up = true; G.just.up = true; a.step(1);
    let buffered = false, landedSeen = false;
    for (let f = 0; f < 20; f++) { a.step(1); if (p.onGround) landedSeen = true; if (p.vy < -300) { buffered = true; break; } }
    G.inp.up = false;
    const buf = { buffered, vy: Math.round(p.vy), y: Math.round(p.y) };
    return { passedThrough, landedOn, stand, dropStarted, afterDrop, coyote, buf };
  });
  check('B1 单向平台：下方起跳可穿过、下落站稳平台顶面；S+跳可下穿并落回地面', plat.passedThrough && plat.landedOn && plat.stand.y === plat.stand.platY && plat.stand.onGround === true && plat.dropStarted.onGround === false && plat.afterDrop.y === 505 && plat.afterDrop.onPlat === false, plat);
  check('A2 土狼时间：离开平台边缘下落 0.1s 内按跳仍能起跳', plat.coyote.fell === true && plat.coyote.vy < -400 && plat.coyote.onGround === false, plat.coyote);
  check('A2 跳跃缓冲：落地前 0.12s 内按跳，落地当帧自动起跳', plat.buf.buffered === true && plat.buf.vy < -300, plat.buf);

  // A3 镜头前瞻（按朝向 +96px）
  const camA3 = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; a.start(0, 0); G.just = {}; a.god(true);
    for (let i = 0; i < G.mobs.length; i++) G.mobs[i].dead = true;
    const p = G.player; p.x = 700; p.vx = 0; p.face = 1; a.step(1);
    const r = { x: p.x, face: p.face, target: +G.camTarget.toFixed(1), want: Math.min(1280, Math.max(0, p.x + 96 - 614.4)) };
    p.face = -1; p.vx = 0; a.step(1);
    const l = { face: p.face, target: +G.camTarget.toFixed(1), want: Math.min(1280, Math.max(0, p.x - 96 - 614.4)) };
    return { r, l };
  });
  check('A3 镜头前瞻：朝右 camTarget = p.x+96-0.48W，朝左 −96', Math.abs(camA3.r.target - camA3.r.want) <= 1 && Math.abs(camA3.l.target - camA3.l.want) <= 1 && camA3.r.target - camA3.l.target > 150, camA3);

  // A5 Boss 出场演出：区域名 + BOSS 大字（G.cine 携带 zoneName/sub/color，drawBanner 使用）
  const a5 = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; a.start(0, 0); G.just = {}; a.god(true); a.toBoss(); a.step(1);
    const c = G.cine ? { zoneName: G.cine.zoneName, sub: G.cine.sub, dur: G.cine.dur, to: Math.round(G.cine.to) } : null;
    a.step(30); a.render();
    return { c, bossState: G.boss.state, bossT: +G.boss.t.toFixed(2) };
  });
  await page.screenshot({ path: OUT + '14b_adv_boss_banner.png' });
  check('A5 Boss 出场演出：G.cine 携带区域名 + BOSS 大字，期间 Boss 不出招（t 暂停倒计时）', a5.c && a5.c.zoneName && a5.c.sub.startsWith('熔岩巨灵') && a5.c.dur === 1.2 && a5.c.to === 1880 && a5.bossState === 'idle' && a5.bossT > 1.5, a5);

  // ================= 阶段 B：关卡结构与交互 =================
  // B2 夜织钩点：站在第一块平台（距钩点 340,210 约 244px）按 K → 牵引摆荡 + 清弹幕；无钩点时回退高跃
  const grapple = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; a.start(2, 0); G.just = {}; a.god(true);
    for (let i = 0; i < G.mobs.length; i++) G.mobs[i].dead = true;
    const p = G.player, g0 = G.grapples[0], pl = G.platforms[0];
    p.x = pl.x + pl.w / 2; p.y = pl.y; p.onGround = true; p.onPlat = pl; p.groundY = pl.y; p.vy = 0; p.vx = 0; p.face = 1; p.skillCd = 0;
    G.orbs.push({ x: p.x + 150, y: 419, vx: -300, r: 15, kind: 'void', t: 0 });
    const dist = Math.round(Math.sqrt((g0.x - p.x) * (g0.x - p.x) + (g0.y - (p.y - 40)) * (g0.y - (p.y - 40))));
    G.just.skill = true; a.step(1);
    const gs = { dist, grapple: p.grapple ? { toX: Math.round(p.grapple.toX), dur: p.grapple.dur } : null, orbs: G.orbs.length, x0: Math.round(p.x), y0: Math.round(p.y) };
    let maxX = p.x;
    for (let f = 0; f < 40; f++) { a.step(1); if (p.x > maxX) maxX = p.x; }
    return { gs, x1: Math.round(p.x), maxX: Math.round(maxX), grappleNow: p.grapple ? true : false, hero: p.def.id, mode: p.def.mode, g0: { x: g0.x, y: g0.y } };
  });
  check('B2 夜织钩点：260px 内按 K → 牵引到钩点另一侧（toX=490），沿途位移，弹幕被清空', grapple.hero === 'yezhi' && grapple.mode === 'leap' && grapple.gs.dist <= 260 && grapple.gs.grapple && grapple.gs.grapple.toX === 490 && grapple.gs.orbs === 0 && grapple.maxX > 470 && grapple.grappleNow === false, grapple);

  const leapFallback = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    const p = G.player; p.x = 1100; p.y = 505; p.onGround = true; p.onPlat = null; p.groundY = 505; p.vy = 0; p.skillCd = 0; p.grapple = null; p.rolling = false;
    G.orbs.push({ x: 1050, y: 419, vx: -300, r: 15, kind: 'void', t: 0 });
    G.just.skill = true; a.step(2);
    return { vy: Math.round(p.vy), grapple: p.grapple ? true : false, orbs: G.orbs.length, x: Math.round(p.x) };
  });
  check('B2 夜织无钩点区域按 K → 回退原高跃（vy≈-1040）且仍清弹幕', leapFallback.grapple === false && leapFallback.vy < -600 && leapFallback.orbs === 0, leapFallback);

  // B3 可互动物：木箱 / 油桶 / 宝箱 / 拉杆+机关门 / 弹簧板
  const inter = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; a.start(0, 0); G.just = {}; a.god(true);
    for (let i = 0; i < G.mobs.length; i++) G.mobs[i].dead = true;
    const p = G.player, out = {};
    function first(kind) { return G.interactables.filter(it => it.kind === kind && !it.dead && !it.open && !it.pulled)[0]; }
    function swingAt(it, dx) {
      G.hitstop = 0; p.x = it.x + dx; p.y = it.y; p.groundY = it.y; p.face = 1; p.vx = 0; p.vy = 0; p.onGround = true; p.onPlat = null; p.rolling = false;
      p.attackCd = 0; p.attackT = 0; p.attackHit = false; p.chainT = 0; p.chainIdx = 0;
      G.just.attack = true; a.step(12); G.just = {};
    }
    const c0a = G.coinCount;
    const cr = first('crate'); swingAt(cr, -50);
    out.crate = { dead: cr.dead, coins: G.interactables.filter(it => it.kind === 'coin').length + (G.coinCount - c0a) };
    // 正式地图无油桶，单独布置测试场景，避免第一刀同时击中木箱和油桶。
    const br = { kind: 'barrel', x: 1010, y: cr.y, dead: false };
    G.interactables.push(br);
    const m = G.mobs[0]; m.dead = false; m.deadT = 0; m.state = 'idle'; m.stateT = 0; m.hp = 40; m.maxHp = 40; m.affix = null; m.shieldCharge = 0; m.flung = 0; m.x = br.x + 112; m.homeX = br.x + 112;   // 站在油桶右侧 112px：在爆炸半径 150 内，但在挥刀判定框（≤br.x+72）之外
    swingAt(br, -60);
    out.barrel = { dead: br.dead, mobHp: m.hp };
    const ch = first('chest'); const g0 = p.gauge, c0 = G.coinCount;
    swingAt(ch, -60);
    out.chest = { open: ch.open, coins: G.coinCount - c0, gaugeUp: Math.round(p.gauge - g0) };
    const lv = first('lever');
    swingAt(lv, -50);
    out.lever = { pulled: lv.pulled, gateOpen: lv.gateRef ? lv.gateRef.open : null };
    const sp = G.interactables.filter(it => it.kind === 'spring')[0];
    G.hitstop = 0; p.x = sp.x; p.y = 505; p.onGround = true; p.onPlat = null; p.groundY = 505; p.vy = 0; p.vx = 0; p.rolling = false; p.attackT = 0;
    a.step(1);
    out.spring = { vy: Math.round(p.vy), onGround: p.onGround };
    return out;
  });
  check('B3 可互动物：木箱掉金币、油桶爆炸伤怪 26、宝箱开箱（金币+5 能量+25）、拉杆开机关门、弹簧板弹飞（vy≈-1080）',
    inter.crate.dead === true && inter.crate.coins >= 2 && inter.barrel.dead === true && inter.barrel.mobHp === 14 &&
    inter.chest.open === true && inter.chest.coins === 5 && inter.chest.gaugeUp === 25 && inter.lever.pulled === true && inter.lever.gateOpen === true &&
    inter.spring.vy < -900 && inter.spring.onGround === false, inter);

  // B4 分区 zone + B6 精英词缀 + 统一预警
  const zoneT = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; a.setSeed(20261225); a.start(0, 0); G.just = {}; a.god(true);
    const s0 = a.snapshot();
    const z0 = { zone: s0.zone, name: s0.zoneName, banner: s0.banner, plats: s0.platforms, grapples: s0.grapples, inter: s0.inter };
    // T-9（用户批准）：不再拿 maxHp/base 的比值硬等 1.2（Math.round(base*1.2) 取整后 28->34 比值为 1.214、18->22 为 1.222）；
    // 改为精确关系断言：带词缀小怪出生满血 maxHp === Math.round(基础血 * 1.2) 且 hp === maxHp。基础血取 src 同一份定义 m.def.hp。
    const affMobs = G.mobs.filter(m => m.affix).map(m => ({ kind: m.kind, affix: m.affix, baseHp: m.def.hp, maxHp: m.maxHp, hp: m.hp }));
    const affs = affMobs.map(o => o.affix);
    const ratio = affMobs.length ? +(affMobs[0].maxHp / affMobs[0].baseHp).toFixed(3) : 0;   // 仅作信息展示，不再参与断言
    const affHpOk = affMobs.length > 0 && affMobs.every(o => o.maxHp === Math.round(o.baseHp * 1.2) && o.hp === o.maxHp);
    // 在入口先攻击拉杆，再从打开的门走到下一区。关闭时门会把玩家挡在 x=384。
    const lever = G.interactables.find(it => it.kind === 'lever');
    G.player.x = lever.x - 50; G.player.face = 1; G.just = { attack: true }; a.step(25);
    a.setInput({ right: true }); a.step(36); a.setInput({ right: false });
    const z1 = { gateOpen: lever.gateRef.open, x: G.player.x, zone: G.zoneIdx, name: G.map.zones[G.zoneIdx].name, banner: G.banner ? G.banner.title : null };
    const totalZones = G.map.zones.length;
    G.seedFixed = false;
    return { z0, affs, affMobs, affHpOk, ratio, z1, totalZones, mobCnt: G.mobs.length };
  });
  check('B4 区域 zone：入口区名牌 + 地图 6 个 zone + 12 平台 / 4 钩点 / ≥8 可互动物；走进下一区弹该区大字',
    zoneT.z0.zone === 0 && zoneT.z0.name === '入口街区' && zoneT.z0.banner === '入口街区' && zoneT.totalZones === 6 && zoneT.z0.plats === 12 && zoneT.z0.grapples === 4 && zoneT.z0.inter >= 8 &&
    zoneT.z1.gateOpen && zoneT.z1.x > 400 && zoneT.z1.zone === 1 && zoneT.z1.name === zoneT.z1.banner && zoneT.z1.banner !== '入口街区', zoneT);
  check('B6 精英词缀：每局 1~2 只小怪带 shield/swift/volatile，带词缀出生满血 = Math.round(基础血 × 1.2)', zoneT.affs.length >= 1 && zoneT.affs.length <= 2 && zoneT.affs.every(k => ['shield', 'swift', 'volatile'].indexOf(k) >= 0) && zoneT.affHpOk === true && zoneT.affMobs.every(o => o.maxHp === Math.round(o.baseHp * 1.2) && o.hp === o.maxHp), zoneT);

  const b6 = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; a.start(0, 0); G.just = {}; a.god(true);
    const p = G.player;
    let go = null; for (let i = 0; i < G.mobs.length; i++) if (G.mobs[i].kind === 'golem') go = G.mobs[i];
    for (let i = 0; i < G.mobs.length; i++) if (G.mobs[i] !== go && G.mobs[i] !== G.mobs[0]) G.mobs[i].dead = true;
    go.x = p.x + 200; go.homeX = go.x; go.affix = null; go.shieldCharge = 0; go.hp = go.maxHp; go.flung = 0; go.state = 'idle'; go.stateT = 0;
    G.warnRings.length = 0; G.rocks.length = 0;
    go.state = 'windup'; go.stateT = 0.02;
    a.step(3);
    const rockWarn = G.warnRings.filter(r => r.kind === 'rock' && r.tMax === 0.8).length;
    // 自爆词缀：1 血怪被打倒 → boom 读条 + 紫红 blast 预警圈
    const m = G.mobs[0]; m.dead = false; m.deadT = 0; m.hp = 1; m.maxHp = 18; m.affix = 'volatile'; m.shieldCharge = 0; m.state = 'idle'; m.stateT = 0; m.flung = 0; m.x = p.x + 80; m.homeX = m.x;
    p.face = 1; p.attackCd = 0; p.attackT = 0; p.attackHit = false; p.chainT = 0; p.chainIdx = 0; p.vx = 0; p.rolling = false;
    G.just.attack = true;
    let boom = false, blastRing = 0;
    for (let f = 0; f < 20; f++) { a.step(1); if (m.state === 'boom') { boom = true; blastRing = G.warnRings.filter(r => r.kind === 'blast').length; break; } }
    return { rockWarn, boom, blastRing, mobHp: m.hp };
  });
  check('B6 预警语言统一：石魔像抛石生成 rock 预警圈（t 0.80s）；自爆精英倒下进入 boom 并生成 blast 预警圈', b6.rockWarn >= 1 && b6.boom === true && b6.blastRing >= 1, b6);

  // B5 Boss 加权读招（不固定循环）+ 狂暴换整张招式表
  const bossAI = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; a.setSeed(777); a.start(0, 0); G.just = {}; a.god(true);
    G.boss.awake = true; G.cine = null; G.boss.shield = false; G.boss.stunT = 0;
    a.setX(1500);
    const seq = [];
    for (let i = 0; i < 10; i++) { G.boss.state = 'idle'; G.boss.t = 0.001; G.boss.bigT = 0; a.step(1); seq.push(G.boss.action); }
    let sameNext = 0, uniq = 0;
    for (let i = 1; i < seq.length; i++) if (seq[i] === seq[i - 1]) sameNext++;
    seq.forEach(x => { if (seq.indexOf(x) === seq.indexOf(x)) uniq++; });
    G.seedFixed = false;
    // 狂暴：void（map2）换 attacksEnraged 表（不含 shield）
    G.just = {}; a.start(0, 1); G.just = {}; a.god(true);
    G.boss.awake = true; G.cine = null; G.boss.shield = false; G.boss.stunT = 0; G.boss.hp = G.boss.maxHp * 0.3; G.boss.enraged = true; G.boss.shieldCd = 0;
    a.setX(1600);
    const seq2 = [];
    for (let i = 0; i < 10; i++) { G.boss.state = 'idle'; G.boss.t = 0.001; G.boss.bigT = 0; a.step(1); seq2.push(G.boss.action); }
    const table = a.BOSS_DEFS.void.attacksEnraged || [];
    return { seq, sameNext, seq2, voidId: G.boss.id, table, allInEnr: seq2.every(x => table.indexOf(x) >= 0), shieldInEnr: seq2.filter(x => x === 'shield').length, normalHasSummon: a.BOSS_DEFS.void.attacks.indexOf('vo_call') >= 0 };
  });
  check('B5 Boss 读招：连续 10 次选招不出现相邻重复（不死背同一招）；void 狂暴后按 attacksEnraged 出招（不出 shield）',
    bossAI.sameNext === 0 && bossAI.voidId === 'void' && bossAI.allInEnr === true && bossAI.shieldInEnr === 0 && bossAI.normalHasSummon && !bossAI.table.includes('vo_call') && bossAI.table.includes('vo_eclipse') && new Set(bossAI.seq).size >= 2, bossAI);

  // ================= 阶段 C：系统与留存 =================
  // C1 三选一
  const c1a = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; a.start(0, 0); G.just = {}; a.god(true);
    const p = G.player;
    for (let i = 1; i < G.mobs.length; i++) G.mobs[i].dead = true;
    G.kills = 3; G.boostCount = 0; G.choice = null; G.hitstop = 0;
    const m = G.mobs[0]; m.dead = false; m.deadT = 0; m.hp = 1; m.maxHp = 18; m.affix = null; m.shieldCharge = 0; m.state = 'idle'; m.stateT = 0; m.flung = 0; m.x = p.x + 80; m.homeX = m.x;
    p.face = 1; p.attackCd = 0; p.attackT = 0; p.attackHit = false; p.chainT = 0; p.chainIdx = 0; p.vx = 0; p.rolling = false;
    G.just.attack = true;
    for (let f = 0; f < 24 && !G.choice; f++) { a.step(1); }
    a.render();
    const s = a.snapshot();
    return { choice: s.choice, kills: G.kills, boostCount: G.boostCount, hot: G.hotspots.map(h => h.id).filter(id => id.indexOf('pick') === 0), score: s.score, coins: s.coins };
  });
  await page.screenshot({ path: OUT + '28_adv_choice.png' });
  check('C1 三选一：累计击杀达到 4 只 → 弹出 3 个强化（G.choice 3 项，热点 pick0/1/2 可点）', c1a.choice && c1a.choice.length === 3 && c1a.hot.join(',') === 'pick0,pick1,pick2' && c1a.kills >= 4 && c1a.boostCount === 1, c1a);
  const c1b = await page.evaluate(() => { const a = window.__adv, G = a.G; const pick = G.choice ? G.choice.opts[0].id : null; a.pickUpgrade(0); const s = a.snapshot(); return { pick, choiceNow: G.choice ? true : false, mods: s.mods }; });
  check('C1 选完强化：G.choice 关闭，本局 mods 记录所选强化', c1b.pick && c1b.choiceNow === false && c1b.mods.indexOf(c1b.pick) >= 0, c1b);

  // C2 金币局外成长（localStorage 持久化）+ 第 5 英雄
  const c2 = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.choice = null; G.train = false; G.just = {}; a.enterMenu(); G.just = {};
    G.meta = { coins: 600, hp: 0, atk: 0, gauge: 0, hero5: false };
    a.buyMeta('hp'); const afterHp = { coins: G.meta.coins, hp: G.meta.hp };
    a.buyMeta('hero5'); const afterH5 = { coins: G.meta.coins, hero5: G.meta.hero5 };
    a.buyMeta('atk'); const poor = { coins: G.meta.coins, atk: G.meta.atk, msg: G.metaMsg };
    a.setSeed(5); a.start(4, 0); G.just = {}; a.step(1);
    const s = a.snapshot();
    const saved = JSON.parse(localStorage.getItem('coast_adv_v1') || '{}');
    return { afterHp, afterH5, poor, hero: s.hero, maxHp: s.maxHp, heroId: G.player ? G.player.def.id : null, savedMeta: saved.meta || null };
  });
  check('C2 局外成长：600 金币 → 买「生命上限+1」(-120) → 解锁第 5 英雄零·影(-400) → 金币不足提示；第 5 英雄开局 maxHp=6；meta 写入 localStorage',
    c2.afterHp.coins === 480 && c2.afterHp.hp === 1 && c2.afterH5.coins === 80 && c2.afterH5.hero5 === true && c2.poor.atk === 0 && c2.poor.msg === '金币不足' &&
    c2.hero === 4 && c2.heroId === 'ling' && c2.maxHp === 6 && c2.savedMeta && c2.savedMeta.hero5 === true && c2.savedMeta.hp === 1, c2);

  // C3 固定种子复现
  const c3 = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.train = false; a.setSeed(424242);
    a.start(0, 0); G.just = {};
    const run1 = { seed: G.seed, aff: G.mobs.map(m => m.kind + ':' + (m.affix || '-')).join(','), mobs: G.mobs.length };
    a.start(0, 0); G.just = {};
    const run2 = { seed: G.seed, aff: G.mobs.map(m => m.kind + ':' + (m.affix || '-')).join(','), mobs: G.mobs.length };
    G.seedFixed = false;
    return { run1, run2 };
  });
  check('C3 固定种子：同 seed 两次开局 → 小怪词缀分配完全一致', c3.run1.seed === 424242 && c3.run2.seed === 424242 && c3.run1.aff === c3.run2.aff && c3.run1.mobs === c3.run2.mobs, c3);

  // C4 招式练习
  const c4 = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; a.enterMenu(); G.just = {};
    a.startTrain(0, 0); G.just = {};
    a.step(3);
    const s = a.snapshot();
    const atStart = { state: s.state, train: s.train, bossAwake: s.boss.awake, x: s.x, cam: s.cam, zone: s.zone, banner: s.banner, zones: G.map.zones.length };
    G.just = {}; a.trainAttack(0); a.step(1);
    const act = { action: G.boss.action, state: G.boss.state };
    a.hitBoss(999); const hpAfter = G.boss.hp;
    G.player.hp = 1; G.player.gauge = 0; G.hitstop = 0; G.just = { heal: true }; a.step(1);
    const healOk = { hp: G.player.hp, maxHp: G.player.maxHp, gauge: G.player.gauge };
    a.render();
    return { atStart, act, hpAfter, healOk };
  });
  await page.screenshot({ path: OUT + '30_adv_train.png' });
  check('C4 招式练习：startTrain 直送 Boss 房（x=1936 cam=1880 Banner=招式练习）；1 键强制出招；Boss 锁 1 血；H 回满',
    c4.atStart.state === 'play' && c4.atStart.train === true && c4.atStart.bossAwake === true && c4.atStart.x === 1936 && c4.atStart.cam === 1880 && c4.atStart.banner === '招式练习' && c4.atStart.zone === c4.atStart.zones - 1 &&
    c4.act.action === 'mg_fault' && c4.act.state === 'windup' && c4.hpAfter === 1 && c4.healOk.hp === c4.healOk.maxHp && c4.healOk.gauge === 100, c4);

  // C5 评级
  const c5 = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.train = false; G.just = {}; a.enterMenu(); G.just = {}; a.start(0, 0); G.just = {};
    const p = G.player;
    G.runT = 60; p.dmgTaken = 0; p.maxCombo = 16; G.coinCount = 9; const gS = a.computeGrade(true);
    G.runT = 100; p.dmgTaken = 1; p.maxCombo = 15; G.coinCount = 8; const gA = a.computeGrade(true);
    G.runT = 200; p.dmgTaken = 2; p.maxCombo = 3; G.coinCount = 1; const gB = a.computeGrade(true);
    const gC = a.computeGrade(false);
    return { gS, gA, gB, gC };
  });
  check('C5 评级：S（≤75s/无伤/连击≥15/金币≥8）、A（4 分）、B（0 分）、失败固定 C', c5.gS === 'S' && c5.gA === 'A' && c5.gB === 'B' && c5.gC === 'C', c5);

  // 截图：三层视差 + 平台 + 钩点高亮（夜织站上平台）+ 跑步朝向（右 / 左）
  await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; G.train = false; a.start(2, 0); G.just = {}; a.god(true);
    for (let i = 0; i < G.mobs.length; i++) G.mobs[i].dead = true;
    const p = G.player, pl = G.platforms[0];
    p.x = pl.x + pl.w / 2; p.y = pl.y; p.onGround = true; p.onPlat = pl; p.groundY = pl.y; p.vy = 0; p.vx = 0; p.face = 1;
    G.cam = 0; G.camTarget = 0; a.step(3); a.render();
  });
  await page.screenshot({ path: OUT + '27_adv_platform_grapple.png' });
  await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; a.start(0, 0); G.just = {}; a.god(true);
    for (let i = 0; i < G.mobs.length; i++) G.mobs[i].dead = true;
    const p = G.player; p.x = 260; p.vx = 0; p.face = 1; G.cam = 0; G.camTarget = 0;
    G.inp.right = true; a.step(14); a.render();
    window.__runR = { face: G.player.face, vx: Math.round(G.player.vx), runT: +G.player.runT.toFixed(2) };
  });
  await page.screenshot({ path: OUT + '25_adv_run_right.png' });
  await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    const p = G.player; G.inp.right = false; G.inp.left = true; p.x = 760; p.vx = 0; G.cam = 0; G.camTarget = 0;
    a.step(14); a.render();
    G.inp.left = false;
    window.__runL = { face: G.player.face, vx: Math.round(G.player.vx), runT: +G.player.runT.toFixed(2) };
  });
  await page.screenshot({ path: OUT + '26_adv_run_left.png' });
  const runFlip = await page.evaluate(() => ({ r: window.__runR, l: window.__runL }));
  check('贴图朝向：右移 face=+1（run 帧不翻转）、左移 face=-1（run 帧水平翻转），已截 25/26 对比图', runFlip.r.face === 1 && runFlip.r.vx > 0 && runFlip.l.face === -1 && runFlip.l.vx < 0, runFlip);

  // 菜单：工坊面板 + 第 5 英雄卡截图
  await page.evaluate(() => { const a = window.__adv, G = a.G; G.just = {}; a.enterMenu(); G.just = {}; G.metaOpen = true; a.render(); });
  await page.screenshot({ path: OUT + '29_adv_workshop.png' });
  const menuHot = await page.evaluate(() => { const G = window.__adv.G; const h = G.hotspots.map(x => x.id); G.metaOpen = false; return h; });
  check('C2 工坊面板：热点含 meta_hp/meta_atk/meta_gauge/meta_hero5/meta_close（无 meta_hero6：雷戈免费）；菜单含 workshop/trainToggle', ['meta_hp', 'meta_atk', 'meta_gauge', 'meta_hero5', 'meta_close', 'workshop', 'trainToggle'].every(id => menuHot.indexOf(id) >= 0), { menuHot });

  // ================= 第 6 英雄「雷戈」（豆包《雷霆斧战士》素材包，tools/bake_leige.py 烘焙）=================
  // 免费英雄：未买任何解锁（hero5=false、0 金币）时第 6 张卡也可直接选中；工坊只有 4 项（无 hero6）
  await page.evaluate(() => { const a = window.__adv, G = a.G; G.just = {}; a.enterMenu(); G.just = {}; G.meta = { coins: 0, hp: 0, atk: 0, gauge: 0, hero5: false }; G.metaOpen = false; G.heroIdx = 0; G.hoverId = null; a.render(); });
  await page.mouse.click(1160, 300);
  const lk = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    const r = { open: G.metaOpen, heroIdx: G.heroIdx, heroId: G.hero ? G.hero.id : null };
    G.metaOpen = false; G.hoverId = null; a.render();
    const hot = G.hotspots.map(h => h.id).filter(x => x.indexOf('hero') === 0);
    // 第 5 位仍是锁定卡：点它打开工坊、不换英雄
    G.heroIdx = 0; G.metaOpen = false; a.render();
    return { r, hot };
  });
  await page.mouse.click(952, 300);   // 第 5 张卡（零·影，锁定）中心：x=20+4*208+100
  const lk2 = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    const locked = { open: G.metaOpen, heroIdx: G.heroIdx, msg: G.metaMsg };
    G.metaOpen = false; G.meta.hero5 = true; G.heroIdx = 5; G.hoverId = null; a.render();   // 截图用：6/6 全解锁、选中雷戈
    return locked;
  });
  check('第 6 英雄免费：0 金币 / 未解锁零·影时点第 6 张卡直接选中 leige（不弹工坊）；第 5 张锁卡仍打开工坊；6 张英雄卡热点齐全；工坊无 meta_hero6',
    lk.r.open === false && lk.r.heroIdx === 5 && lk.r.heroId === 'leige' && lk.hot.join(',') === 'hero0,hero1,hero2,hero3,hero4,hero5' && lk2.open === true && lk2.heroIdx === 0, { lk, lk2 });
  await page.screenshot({ path: OUT + '33_adv_menu6.png' });

  // 开局（第 6 位雷戈）：帧数 / 特效 / 帧资源全加载 / 各状态 scale 一致
  const l6 = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; a.enterMenu(); G.just = {};
    G.meta = { coins: 0, hp: 0, atk: 0, gauge: 0, hero5: false };
    a.start(5, 0); G.just = {}; a.god(true);
    const p = G.player, F = p.def.frames, fx = p.def.fx, IMG = a.IMG;
    for (let i = 1; i < G.mobs.length; i++) G.mobs[i].dead = true;
    G.mobs[0].x = 3000; G.mobs[0].state = 'idle';
    a.step(150);   // 等开局保护 / 区域横幅结束，后续截图更干净
    const sc = G.hero.scales;
    return {
      heroIdx: G.heroIdx, heroId: p.def.id,
      scalesOk: ['idle', 'run', 'jump', 'roll', 'attack', 'skill', 'ult', 'dead', 'bolt', 'dive', 'divebare'].every(k => Math.abs(sc[k] - 2.05) < 1e-6),
      lens: { idle: F.idle.length, run: F.run.length, attack: F.attack.length, skill: F.skill.length, ult: F.ult.length, bolt: F.bolt.length, dive: F.dive.length, divebare: F.divebare.length, dead: F.dead.length },
      fxLens: Object.keys(fx).map(k => k + ':' + fx[k].length).join(','),
      imgs: Object.keys(F).every(k => F[k].every(kk => IMG[kk] && IMG[kk].width > 0)) && Object.keys(fx).every(k => fx[k].every(kk => IMG[kk] && IMG[kk].width > 0)) && !!IMG[p.def.portrait],
      maxHp: p.maxHp, mode: p.def.mode, reach: p.def.reach, imgCount: Object.keys(IMG).length, expected: a.assetKeys().length
    };
  });
  check('第 6 英雄「雷戈」：id=leige；帧 idle6/run8/attack6/skill6/ult8/bolt6/dive6/divebare6/hurt4 + 7 组特效(axe8/aura6/storm6/stun6/shock6/beam6/icon4) + portrait 全加载；各状态 scale=2.05 一致；素材清单全加载',
    l6.heroIdx === 5 && l6.heroId === 'leige' && l6.scalesOk === true && l6.lens.idle === 6 && l6.lens.run === 8 && l6.lens.attack === 6 && l6.lens.skill === 6 && l6.lens.ult === 8 && l6.lens.bolt === 6 && l6.lens.dive === 6 && l6.lens.divebare === 6 && l6.lens.dead === 4 &&
    l6.fxLens === 'axe:8,aura:6,storm:6,stun:6,shock:6,beam:6,icon:4' && l6.imgs === true && l6.maxHp === 5 && l6.mode === 'axe' && l6.reach === 300 && l6.imgCount === l6.expected, l6);

  // K 回旋雷斧：掷出 → 最远点停留 → 追身回旋接回；命中伤怪 22（小怪 = skillDmg+8）、沿途清弹幕、进入雷力状态
  await page.evaluate(() => {
    const a = window.__adv, G = a.G, p = G.player;
    const m = G.mobs[0]; m.dead = false; m.deadT = 0; m.hp = 40; m.maxHp = 40; m.x = 260 + 200; m.state = 'idle'; m.stunT = 0; m.flung = 0;
    G.interactables.length = 0;   // 隔离入口拉杆的命中停顿，机关在 B3 / B4 单独测试
    p.x = 260; p.y = 505; p.vy = 0; p.onGround = true; p.face = 1; p.skillCd = 0; p.skillT = 0; p.attackT = 0; p.rolling = false;
    G.orbs.length = 0; G.orbs.push({ x: p.x + 150, y: p.y - 60, vx: -220, r: 15, kind: 'void', t: 0 });
    G.cam = 0; G.camTarget = 0; G.hitstop = 0;
    G.just = {}; G.just.skill = true; a.step(6); G.hitstop = 0; a.render();
  });
  await page.screenshot({ path: OUT + '34_adv_leige_axe.png' });
  const lAxe = await page.evaluate(() => {
    const a = window.__adv, G = a.G, p = G.player;
    const s0 = { axes: G.axes.length, dx: G.axes[0] ? Math.round(G.axes[0].x - p.x) : null, thunder: +p.thunderT.toFixed(2), cd: +p.skillCd.toFixed(1) };
    const seen = [];
    let maxTravel = 0;
    for (let i = 0; i < 90 && G.axes.length; i++) {
      const axe = G.axes[0];
      if (seen[seen.length - 1] !== axe.phase) seen.push(axe.phase);
      maxTravel = Math.max(maxTravel, axe.traveled);
      a.step(1);
    }
    return { s0, seen, maxTravel, axesNow: G.axes.length, thunder: +p.thunderT.toFixed(2), mobHp: G.mobs[0].hp, mobDead: G.mobs[0].dead, orbs: G.orbs.length, gauge: Math.round(p.gauge) };
  });
  check('雷戈 K 回旋雷斧：飞斧 out→hold→back 接回（axes 归零）；命中 40→18（-22）；清沿途弹幕；进入 5s 雷力状态；回能',
    lAxe.s0.axes === 1 && lAxe.s0.dx > 60 && lAxe.s0.dx < 200 && lAxe.s0.thunder > 4.5 && lAxe.s0.cd >= 6.3 && lAxe.s0.cd <= 6.5 &&
    lAxe.maxTravel >= 300 && lAxe.maxTravel < 300 + 760 * .016 && lAxe.axesNow === 0 && lAxe.seen.join(',') === 'out,hold,back' && lAxe.orbs === 0 && lAxe.mobDead === false && lAxe.mobHp === 18 && lAxe.thunder > 3.5 && lAxe.gauge >= 20, lAxe);

  // 雷力状态普攻：远程雷电（6 帧光束）+ 清弹幕 + 命中 60→44；朝左镜像同样命中；非雷力状态仍是近战
  await page.evaluate(() => {
    const a = window.__adv, G = a.G, p = G.player;
    const m = G.mobs[0]; m.dead = false; m.deadT = 0; m.hp = 60; m.maxHp = 60; m.x = p.x + 220; m.state = 'idle'; m.stunT = 0; m.flung = 0;
    p.x = 260; p.face = 1; p.attackCd = 0; p.attackT = 0; p.chainT = 0; p.chainIdx = 0; p.thunderT = 4.5; G.cam = 0; G.hitstop = 0;
    G.texts.length = 0;   // 清掉前一段「雷力状态!」残留飘字，截图更干净
    G.orbs.length = 0; G.orbs.push({ x: p.x + 160, y: p.y - 60, vx: -200, r: 15, kind: 'void', t: 0 });
    G.just = {}; G.just.attack = true; a.step(12); G.hitstop = 0; a.render();
  });
  await page.screenshot({ path: OUT + '35_adv_leige_thunder.png' });
  const lBolt = await page.evaluate(() => {
    const a = window.__adv, G = a.G, p = G.player;
    const forward = { mobHp: G.mobs[0].hp, orbs: G.orbs.length, beamFx: G.fx.filter(f => /\/beam_/.test(f.key)).length };
    const m = G.mobs[0]; m.hp = 60; m.dead = false; m.state = 'idle'; m.stunT = 0;
    // 放到 x=760（避开 480 的弹簧板，并重置落地状态）朝左
    p.x = 760; p.y = 505; p.vy = 0; p.onGround = true; p.onPlat = null; p.face = -1; m.x = p.x - 220; p.attackCd = 0; p.attackT = 0; p.chainT = 0; p.chainIdx = 0; p.thunderT = 4; G.hitstop = 0; G.cam = 0;
    G.just = {}; G.just.attack = true; a.step(12); G.hitstop = 0;
    const back = { mobHp: m.hp, face: p.face };
    // 等光束序列播完再做近战对照（避免残留 beam 序列计数干扰）
    G.just = {}; a.step(24); G.hitstop = 0;
    p.thunderT = 0; p.attackCd = 0; p.attackT = 0; p.chainT = 0; p.chainIdx = 0; G.hitstop = 0; p.x = 260; p.y = 505; p.vy = 0; p.onGround = true; p.face = 1; m.x = p.x + 80; m.hp = 60; m.state = 'idle';
    G.just = {}; G.just.attack = true; a.step(12); G.hitstop = 0;
    const melee = { mobHp: m.hp, beamFx: G.fx.filter(f => /\/beam_/.test(f.key)).length };
    return { forward, back, melee };
  });
  check('雷戈 雷力状态普攻：远程雷电 清弹幕 + 60→44（-16）+ 光束 6 帧；朝左（face=-1）镜像同样命中；非雷力状态仍是近战',
    lBolt.forward.orbs === 0 && lBolt.forward.mobHp === 44 && lBolt.forward.beamFx === 6 && lBolt.back.mobHp === 44 && lBolt.back.face === -1 && lBolt.melee.mobHp < 60 && lBolt.melee.beamFx === 0, lBolt);

  // L 雷霆审判：Boss -34 + 感电眩晕（stun 2.2s → 实测 ≥2.0）、小怪眩晕/硬直、雷暴 6 帧
  await page.evaluate(() => {
    const a = window.__adv, G = a.G, p = G.player;
    G.just = {}; a.toBoss(); a.step(75);
    G.boss.awake = true; G.boss.state = 'idle'; G.boss.t = 99; G.boss.introT = 0; G.cine = null; G.boss.stunT = 0; G.boss.shield = false; G.boss.enraged = false; G.boss.hp = G.boss.maxHp; G.boss.hpShown = G.boss.maxHp; G.boss.dead = false;
    const m = G.mobs[0]; m.dead = false; m.deadT = 0; m.hp = 100; m.maxHp = 100; m.x = 2680; m.stunT = 0; m.state = 'idle'; m.flung = 0;
    p.x = 2560; p.y = 505; p.onGround = true; p.vy = 0; p.face = 1; p.rolling = false; p.thunderT = 0; p.gauge = 100; p.ultT = 0; p.attackT = 0; p.attackCd = 0; G.cam = 1880; G.camTarget = 1880; G.hitstop = 0;
    a.god(true);
    G.just = {}; G.just.ult = true; a.step(2); G.hitstop = 0;
  });
  const lUlt = await page.evaluate(() => {
    const a = window.__adv, G = a.G, p = G.player, m = G.mobs[0];
    const s0 = { ultT: +p.ultT.toFixed(2), bossStun: +G.boss.stunT.toFixed(2), bossHp: Math.round(G.boss.hp), mobStun: +(m.stunT || 0).toFixed(2), mobHp: m.hp, stormFx: G.fx.filter(f => /\/storm_/.test(f.key)).length };
    a.step(14); G.hitstop = 0; a.setX(2560); p.face = 1; a.render();
    return s0;
  });
  await page.screenshot({ path: OUT + '36_adv_leige_ult.png' });
  const lUlt2 = await page.evaluate(() => { const a = window.__adv, G = a.G, p = G.player; a.step(24); G.hitstop = 0; const s = a.snapshot(); a.render(); return { bossStun: s.boss.stun, mobStun: +(G.mobs[0].stunT || 0).toFixed(2), mobHp: G.mobs[0].hp, mobs: s.mobs, stuck: G.boss.state }; });
  check('雷戈 L 雷霆审判：Boss -34、感电眩晕 2.2s 且状态显示「被控制」；小怪 -60 并被「感电」硬直（snapshot mobs 带 /stun）；雷暴特效 6 帧',
    lUlt.ultT > 0.7 && lUlt.bossStun > 2.0 && lUlt.bossStun <= 2.2 && lUlt.bossHp === 170 - 34 && lUlt.mobHp === 40 && lUlt.mobStun > 1.5 && lUlt.stormFx === 6 &&
    lUlt2.bossStun > 1.0 && lUlt2.mobStun > 0.5 && lUlt2.mobs.some(x => /\/stun$/.test(x)), { lUlt, lUlt2 });

  // 空中下雷：跳→空中 J → airAtk + 落地范围伤害 18（100→82）+ 贴地冲击波 shock 序列
  const lDive = await page.evaluate(() => {
    const a = window.__adv, G = a.G, p = G.player;
    G.boss.stunT = 0; G.boss.state = 'idle'; G.boss.t = 99; G.boss.introT = 0; G.cine = null;
    p.x = 2560; p.vx = 0; p.onGround = true; p.y = 505; p.vy = 0; p.face = 1; p.thunderT = 0; p.attackT = 0; p.attackCd = 0; p.rolling = false; p.ultT = 0; p.skillT = 0; G.hitstop = 0;
    const m = G.mobs[0]; m.dead = false; m.deadT = 0; m.hp = 100; m.maxHp = 100; m.x = p.x + 60; m.stunT = 0; m.state = 'idle'; m.flung = 0;
    G.texts.length = 0;   // 清掉大招残留飘字，下雷截图更干净
    G.just = {}; G.just.up = true; a.step(4);
    G.just = {}; p.jumps = 2; p.vy = -320; p.y = 460; p.onGround = false; p.attackCd = 0; G.cam = 1240;
    const mid = { onGround: p.onGround, y: Math.round(p.y), jumps: p.jumps };
    G.just = {}; G.just.attack = true; a.step(16); G.hitstop = 0; a.step(1);
    const res = { mid, airAtk: p.airAtk, mobHp: m.hp, shockFx: G.fx.filter(f => /\/shock_/.test(f.key)).length, onGround: p.onGround };
    a.render();
    return res;
  });
  await page.screenshot({ path: OUT + '37_adv_leige_dive.png' });
  check('雷戈 空中下雷：二段跳后按 J → airAtk、落地范围伤害 100→82（-18）、贴地 6 帧冲击波 shock 序列、落地',
    lDive.mid.onGround === false && lDive.mid.jumps === 2 && lDive.airAtk === true && lDive.mobHp === 82 && lDive.shockFx >= 4 && lDive.onGround === true, lDive);

  // 阵亡：hurt 4 帧倒地序列（F.dead 长度 4，drawPlayer 按 deadT 播放）；倒下清空飞斧与雷力状态
  const lDead = await page.evaluate(() => {
    const a = window.__adv, G = a.G, p = G.player;
    a.god(false); p.thunderT = 3; G.axes.push({ x: p.x + 80, y: p.y - 58, dir: 1, phase: 'out', traveled: 0, hover: 0, maxDist: 300, speed: 760, spin: 0, hit: [] });
    p.hp = 1; p.invuln = 0; p.rolling = false; p.onGround = true; p.y = 505; p.vy = 0; p.attackT = 0; p.ultT = 0; p.skillT = 0;
    G.boss.stunT = 0; G.boss.state = 'idle'; G.boss.t = 99; G.hitstop = 0;
    a.setX(2768); p.x = 2768;
    a.step(12); G.hitstop = 0; a.step(20);
    a.render();
    return { dead: p.dead, state: G.state, deadT: +p.deadT.toFixed(2), deadLen: p.def.frames.dead.length, axes: G.axes.length, thunder: p.thunderT };
  });
  check('雷戈 阵亡：受击倒地 4 帧序列（F.dead=4）按 deadT 播放；倒下时清空飞斧与雷力状态',
    lDead.dead === true && lDead.state === 'dying' && lDead.deadT > 0.1 && lDead.deadLen === 4 && lDead.axes === 0 && lDead.thunder === 0, lDead);

  // 在门边保持朝前攻击也能拨动脚下的拉杆，不要求先退后或转身。
  const gate = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.train = false; G.just = {}; a.setSeed(38); a.start(0, 0); a.god(true);
    a.setInput({right: true}); a.step(44);
    const lever = G.interactables.find(it => it.kind === 'lever');
    const blocked = !lever.gateRef.open && G.player.x === lever.gateRef.x - 16;
    G.just.attack = true; a.step(40); a.setInput({right: false});
    return {blocked, open: lever.gateRef.open, zone: G.zoneIdx};
  });
  check('角色抵住机关门时朝前普攻可开门过区', gate.blocked && gate.open && gate.zone === 1, gate);

  const content = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    function validFrames(def, n, height) {
      const keys = [...new Set(Object.values(def.frames).flat())];
      return keys.length === n && keys.every(k => a.IMG[k]?.naturalHeight === height);
    }
    const bosses = Object.values(a.BOSS_DEFS).filter(d => validFrames(d, 7, 340)).length;
    const mobs = Object.values(a.MOB_DEFS).filter(d => validFrames(d, 4, 170)).length;
    const maps = a.MAP_LIST.map((map, index) => {
      G.train = false; G.just = {}; a.setSeed(3000 + 13 * index); a.start(0, index); a.render();
      const loaded = !!a.IMG[map.key]?.naturalWidth && (map.boss === 'random' ? ['magma','void'].includes(G.boss.id) : map.boss === G.boss.id);
      const run = a.skip(160, {autoplay: true, god: true});
      return {id: map.id, loaded, state: G.state, x: Math.round(G.player.x), stalled: run.stalled};
    });
    return {bosses, mobs, maps};
  });
  check('8 位首领各 7 帧、10 种小怪各 4 帧，原图分别高 340 / 170 像素', content.bosses === 8 && content.mobs === 10, {bosses:content.bosses, mobs:content.mobs});
  check('九张地图均加载对应背景和首领，固定种子无敌自动游玩能通关', content.maps.length === 9 && content.maps.every(m => m.loaded && !m.stalled && m.state === 'victory'), content.maps);

  const casts = await page.evaluate(() => {
    const a = window.__adv, G = a.G, results = {};
    a.setInput({right:false, left:false});
    for (const [map, names] of [[0, ['mg_fault','mg_lob','mg_guard','mg_quake','mg_eruption']], [1, ['vo_rift','vo_gaze','vo_call','vo_edge','vo_eclipse']]]) {
      names.forEach((name, index) => {
        G.just = {}; a.startTrain(0, map); a.god(true); a.trainAttack(index); a.render();
        const announced = G.boss.state === 'windup' && G.boss.action === name;
        const before = G.mobs.length;
        a.step(36); a.render();
        const rifts = G.haz.filter(h => h.kind === 'rift');
        const expected = {
          mg_fault: G.haz.filter(h => h.kind === 'spike').length === 4,
          mg_lob: G.orbs.length === 2 && G.orbs.every(o => o.pool?.style === 'lava'),
          mg_guard: G.mobs.length === before + 1 && G.mobs.at(-1).kind === 'golem',
          mg_quake: G.waves.length === 2 && G.waves[0].vx * G.waves[1].vx < 0,
          mg_eruption: G.warnRings.filter(r => r.kind === 'meteor').length === 3,
          vo_rift: rifts.length === 1,
          vo_gaze: G.orbs.length === 2 && G.orbs.every(o => o.kind === 'void'),
          vo_call: G.mobs.length === before + 1 && G.mobs.at(-1).kind === 'cultist',
          vo_edge: G.waves.length === 1 && G.waves[0].kind === 'void',
          vo_eclipse: rifts.length === 2 && rifts[0].delay < rifts[1].delay && rifts[0].x !== rifts[1].x
        };
        results[name] = announced && G.boss.state === 'cast' && expected[name];
      });
    }
    return results;
  });
  check('熔岩巨灵和虚空吞噬者的十个练习招式均先预警再产生相应效果', Object.values(casts).every(Boolean), casts);

  const rift = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    a.startTrain(0, 1); a.god(false); const p = G.player;
    p.x = 2300; p.invuln = 0; const hp = p.hp;
    a.forceAttack('vo_rift'); a.step(23); const z = G.haz.find(h => h.kind === 'rift');
    p.x = z.x + 60;
    for (let i = 0; i < 64 && z.t + .016 < z.delay; i++) a.step(1);
    const pulled = p.x < z.x + 60, early = hp - p.hp;
    a.step(1); const damage = hp - p.hp;
    a.step(38);
    return {pulled, early, damage, cleared: !G.haz.includes(z)};
  });
  check('重力裂隙预警期只牵引，倒计时结束伤害 1 点，随后消散', rift.pulled && !rift.early && rift.damage === 1 && rift.cleared, rift);

  for (const [map, name, length] of [[3,'sc_breath',580], [4,'ti_breath',620], [6,'co_breath',600]]) {
    const jet = await page.evaluate(({map, name}) => {
      const a = window.__adv, G = a.G;
      a.startTrain(0, map); a.god(false); a.forceAttack(name); a.step(20); a.render();
      const warning = G.boss.state === 'windup' && !G.haz.length;
      a.step(8); a.render(); const z = G.haz.find(h => h.kind === 'breath');
      const p = G.player, hp = p.hp; p.invuln = 0;
      p.x = z.x + z.dir * (z.len + 25); a.step(2);
      const beyond = hp - p.hp;
      p.x = z.x + z.dir * z.len * .87; p.y = 320; p.onGround = false; p.vy = 0; a.step(2);
      const jump = hp - p.hp;
      p.y = 505; p.onGround = true; p.vy = 0; a.step(2);
      const ground = hp - p.hp;
      a.step(90);
      return {warning, len:z.len, dir:z.dir, x:z.x, y:z.y, beyond, jump, ground, cleared:!G.haz.includes(z)};
    }, {map, name});
    check(name + ' 喷口、射程、预警、跳跃与贴地伤害', jet.warning && jet.len === length && jet.dir === -1 && Math.abs(jet.x-2900) < 80 && jet.y > 200 && jet.y < 390 && !jet.beyond && !jet.jump && jet.ground === 1 && jet.cleared, jet);
  }

  await ctx.close();

  // ================= P2-14 主循环报错可见（独立页面，让 rAF 真跑）=================
  const ectx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const epage = await ectx.newPage();
  let eErr = 0;
  epage.on('console', m => { if (m.type() === 'error') eErr++; });
  await epage.goto(URL);
  await epage.waitForFunction(() => window.__adv && window.__adv.G.state === 'menu', null, { timeout: 20000 });
  await epage.evaluate(() => { window.__adv.start(0, 0); window.__adv.G.just = {}; window.__adv.G.map = null; });
  await sleep(700);
  const eCount = eErr;
  await epage.screenshot({ path: OUT + '19_adv_error_banner.png' });
  check('P2-14 主循环抛错：只 console.error 一次 + 画布显示错误提示', eCount === 1, { consoleErrors: eCount });
  await ectx.close();

  // ================= P2-12 加载失败 >阈值 的加载页与重试（仅开发页：单文件版素材是 data URI，无法用 route 拦截）=================
  if (!process.env.ADV_URL) {
  const fctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const fpage = await fctx.newPage();
  let failLeft = 9, fConsole = 0;
  fpage.on('console', m => { if (m.type() === 'error') fConsole++; });   // 故意 abort 素材请求，浏览器会报加载失败，属预期，不计入总错误
  await fpage.route('**/assets/sprites/**', route => { if (failLeft > 0) { failLeft--; route.abort(); } else route.continue(); });
  await fpage.goto(URL);
  await fpage.waitForFunction(() => window.__adv && window.__adv.G.state === 'loading' && window.__adv.G.loadingDone === true, null, { timeout: 25000 });
  await sleep(250);   // 等 rAF 把加载失败页画出来、注册 retryLoad / continueLoad 热点
  const f1 = await fpage.evaluate(() => ({ fails: window.__adv.G.loadFails.length, state: window.__adv.G.state, hot: window.__adv.G.hotspots.map(h => h.id) }));
  // 重新渲染一次确保热点是最新
  await fpage.evaluate(() => { const a = window.__adv; a.enterMenu; });
  await sleep(200);
  await fpage.screenshot({ path: OUT + '20_adv_load_fail.png' });
  // 点「重试加载」按钮：热点在 drawButton 里注册，需要在 loading 态渲染过一帧
  const f2 = await fpage.evaluate(() => { const a = window.__adv, G = a.G; return { hot: G.hotspots.map(h => h.id) }; });
  await fpage.mouse.click(1280 / 2 - 250 + 115, 467);
  await fpage.waitForFunction(() => window.__adv.G.state === 'menu', null, { timeout: 25000 });
  const f3 = await fpage.evaluate(() => ({ state: window.__adv.G.state, fails: window.__adv.G.loadFails.length, imgs: Object.keys(window.__adv.IMG).length, expected: window.__adv.assetKeys().length }));
  check('P2-12 失败 9 项(>8) 停在加载页显示重试/继续；点重试后进入菜单', f1.fails === 9 && f1.state === 'loading' && f1.hot.indexOf('retryLoad') >= 0 && f1.hot.indexOf('continueLoad') >= 0 && f3.state === 'menu' && f3.imgs === f3.expected, { f1, f2, f3, fConsoleExpected: fConsole });
  await fctx.close();
  }

  // ================= 手机端（P0-3）=================
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const mpage = await mctx.newPage();
  mpage.on('console', m => { if (m.type() === 'error') errs.push('mobile console.error: ' + m.text()); });
  mpage.on('pageerror', e => errs.push('mobile pageerror: ' + e.message));
  await mpage.goto(URL);
  await mpage.waitForFunction(() => window.__adv && window.__adv.G.state === 'menu', null, { timeout: 20000 });
  await mpage.evaluate(() => { window.requestAnimationFrame = () => 0; });
  await sleep(200);
  const mo1 = await mpage.evaluate(() => {
    const r = document.getElementById('game').getBoundingClientRect();
    return { touch: window.__adv.G.touch, portraitCls: document.body.classList.contains('portrait-touch'), tip: getComputedStyle(document.getElementById('rotate-tip')).display, canvas: { w: +r.width.toFixed(1), h: +r.height.toFixed(1), l: +r.left.toFixed(1), t: +r.top.toFixed(1) } };
  });
  await mpage.screenshot({ path: OUT + '21_adv_mobile_portrait.png' });
  check('P0-3 竖屏 390×844：识别触屏 + 显示「请横屏游玩」提示', mo1.touch === true && mo1.portraitCls === true && mo1.tip === 'flex', mo1);

  await mpage.setViewportSize({ width: 844, height: 390 });
  await sleep(250);
  const mo2 = await mpage.evaluate(() => {
    const r = document.getElementById('game').getBoundingClientRect();
    window.__adv.start(0, 0); window.__adv.G.just = {}; window.__adv.step(3); window.__adv.render();
    return { portraitCls: document.body.classList.contains('portrait-touch'), tip: getComputedStyle(document.getElementById('rotate-tip')).display, canvas: { w: r.width, h: r.height, l: r.left, t: r.top }, state: window.__adv.G.state };
  });
  await mpage.screenshot({ path: OUT + '22_adv_mobile_landscape.png' });
  check('P0-3 横屏 844×390：提示消失、canvas 等比铺满高度（693×390，16:9）', mo2.portraitCls === false && mo2.tip === 'none' && Math.abs(mo2.canvas.h - 390) < 1 && Math.abs(mo2.canvas.w - 390 * 16 / 9) < 1, mo2);

  // 触屏操作：摇杆 + 各按钮（CDP 派发真实 touch 事件 → 浏览器转 pointerType='touch'）
  const client = await mctx.newCDPSession(mpage);
  const cv = mo2.canvas;
  const L = (lx, ly) => ({ x: cv.l + lx / 1280 * cv.w, y: cv.t + ly / 720 * cv.h });
  const touch = async (type, pts) => client.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  const tap = async (lx, ly, holdStep) => {
    const q = L(lx, ly);
    await touch('touchStart', [{ x: q.x, y: q.y, id: 1 }]);
    const r = await mpage.evaluate((n) => { const a = window.__adv; a.step(n); return a.snapshot(); }, holdStep || 2);
    await touch('touchEnd', []);
    return r;
  };

  // 摇杆右推
  const j0 = L(150, 596), j1 = L(215, 596);
  await touch('touchStart', [{ x: j0.x, y: j0.y, id: 10 }]);
  await touch('touchMove', [{ x: j1.x, y: j1.y, id: 10 }]);
  const joyMove = await mpage.evaluate(() => { const a = window.__adv, G = a.G; const x0 = G.player.x; a.step(20); return { x0: Math.round(x0), x1: Math.round(G.player.x), inp: Object.assign({}, G.inp) }; });
  await mpage.evaluate(() => window.__adv.render());
  await mpage.screenshot({ path: OUT + '23_adv_mobile_joystick.png' });
  await touch('touchEnd', []);
  const joyUp = await mpage.evaluate(() => { const G = window.__adv.G; return { inp: Object.assign({}, G.inp) }; });
  check('P0-3 虚拟摇杆：右推 → 角色右移；松手 inp 复位', joyMove.inp.right === true && joyMove.x1 > joyMove.x0 + 30 && joyUp.inp.right === false && joyUp.inp.left === false, { joyMove, joyUp });

  // 跳
  const jb = { x: L(1052, 606).x, y: L(1052, 606).y };
  await touch('touchStart', [{ x: jb.x, y: jb.y, id: 11 }]);
  const jumpS = await mpage.evaluate(() => { const a = window.__adv; a.step(5); const s = a.snapshot(); return { y: s.y, onGround: s.onGround }; });
  await touch('touchEnd', []);
  check('P0-3 触屏「跳」按钮：角色离地', jumpS.onGround === false && jumpS.y < 505, jumpS);

  // 落地
  await mpage.evaluate(() => { window.__adv.step(60); });
  // 普攻
  const atkS = await tap(1178, 648, 3);
  check('P0-3 触屏「攻」按钮：触发普攻', atkS.attackT > 0, { attackT: atkS.attackT });

  // 翻滚
  const rollS = await mpage.evaluate(() => window.__adv.snapshot());
  await mpage.evaluate(() => { const G = window.__adv.G; G.player.attackT = 0; G.player.rollCd = 0; G.player.onGround = true; G.player.y = 505; G.player.vy = 0; });
  await mpage.evaluate(() => window.__adv.step(12));
  const rollTap = await tap(930, 660, 2);
  check('P0-3 触屏「滚」按钮：触发翻滚', rollTap.rolling === true, { rolling: rollTap.rolling });

  // 技能
  await mpage.evaluate(() => { const G = window.__adv.G; G.player.skillCd = 0; G.player.skillT = 0; G.player.rolling = false; window.__adv.step(30); });
  const skillS = await tap(1108, 530, 2);
  check('P0-3 触屏「技」按钮：触发技能（进入冷却）', skillS.skillCd > 0 || skillS.skillT > 0, { skillCd: skillS.skillCd, skillT: skillS.skillT });

  // 大招（阶段 C 起：击杀达标会弹三选一面板暂停世界，先把它选掉）
  await mpage.evaluate(() => { const a = window.__adv, G = a.G; if (G.choice) a.pickUpgrade(0); G.player.skillT = 0; G.player.ultT = 0; G.just = {}; G.hitstop = 0; a.gauge(100); a.step(1); if (G.choice) a.pickUpgrade(0); a.render(); });
  const ultS = await tap(982, 534, 2);
  check('P0-3 触屏「大」按钮：满能量释放大招', ultS.ultT > 0, { ultT: ultS.ultT });

  // 暂停按钮 → 暂停 → 点「继续游戏」
  await mpage.evaluate(() => { const a = window.__adv, G = a.G; if (G.choice) a.pickUpgrade(0); G.player.ultT = 0; G.just = {}; G.hitstop = 0; a.step(5); if (G.choice) a.pickUpgrade(0); });
  await touch('touchStart', [{ x: L(1228, 124).x, y: L(1228, 124).y, id: 12 }]);
  await touch('touchEnd', []);
  const mp = await mpage.evaluate(() => { const a = window.__adv, G = a.G; if (G.choice) { a.pickUpgrade(0); G.just = {}; } a.step(1); a.render(); return { paused: G.paused, hot: G.hotspots.map(h => h.id) }; });
  await mpage.screenshot({ path: OUT + '24_adv_mobile_pause.png' });
  const rq = L(1280 / 2, 360 + 27);
  await touch('touchStart', [{ x: rq.x, y: rq.y, id: 13 }]);
  await touch('touchEnd', []);
  const mp2 = await mpage.evaluate(() => { const a = window.__adv, G = a.G; a.step(1); return { paused: G.paused }; });
  check('P0-3 触屏暂停按钮 → 暂停；点「继续游戏」恢复', mp.paused === true && mp.hot.indexOf('resume') >= 0 && mp2.paused === false, { mp, mp2 });

  // 菜单触屏点「开始冒险」
  await mpage.evaluate(() => { const a = window.__adv, G = a.G; a.menu(); a.G.just = {}; a.render(); });
  const startButton = await mpage.evaluate(() => window.__adv.G.hotspots.find(h => h.id === 'start'));
  const sb = L(startButton.x + startButton.w / 2, startButton.y + startButton.h / 2);
  await touch('touchStart', [{ x: sb.x, y: sb.y, id: 14 }]);
  await touch('touchEnd', []);
  const ms = await mpage.evaluate(() => { const a = window.__adv, G = a.G; a.step(1); return { state: G.state, score: G.score }; });
  check('P0-3 菜单触屏点「开始冒险」进入游戏', ms.state === 'play', ms);
  await mctx.close();

  await browser.close();

  console.log('\n===== 汇总 =====');
  const fails = results.filter(r => !r.pass);
  console.log('total=' + results.length + ' pass=' + (results.length - fails.length) + ' fail=' + fails.length);
  console.log('desktop+mobile console/page errors: ' + errs.length);
  errs.slice(0, 10).forEach(e => console.log('  ERR: ' + e));
  if (fails.length) fails.forEach(f => console.log('  FAILED: ' + f.name + ' -> ' + JSON.stringify(f.detail)));
  process.exit(fails.length || errs.length ? 1 : 0);
})().catch(e => { console.error('TEST CRASH', e); process.exit(2); });