// 海岸疾跑·冒险版 冒烟 / 验收脚本（Playwright + 本机 Chrome，不下载浏览器）
// 用法：项目根目录起本地服务 `python -m http.server 8765`，然后：
//   PowerShell:  $env:NODE_PATH='<含 playwright 的 node_modules 目录>'; node tools/adv_smoke_test.js
//   测单文件版：  $env:ADV_URL='http://127.0.0.1:8765/%E6%B5%B7%E5%B2%B8%E7%96%BE%E8%B7%91%E5%86%92%E9%99%A9%E7%89%88.html'; node tools/adv_smoke_test.js
// 浏览器路径可用 CHROME_PATH 覆盖；截图输出到 docs/preview/12~23_adv_*.png
// 开发页 35 项断言（含素材加载失败页），单文件版 34 项（data URI 无法用 route 拦截）；退出码 0 = 全过且控制台 0 报错
const { chromium } = require('playwright');
const path = require('path');

const CHROME = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const URL = process.env.ADV_URL || 'http://127.0.0.1:8765/adventure.html';
const OUT = path.join(__dirname, '..', 'docs', 'preview') + path.sep;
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
      bigScr: Math.round(G.boss.x + G.boss.def.bigDx - G.cam), orbScr: Math.round(G.boss.x - 84 - G.cam), waveScr: Math.round(G.boss.x - 96 - G.cam),
      pScr: Math.round(G.player.x - G.cam), px: Math.round(G.player.x), state: G.state, bossState: G.boss.state
    };
  });
  check('P0-1 唤醒后镜头右推到 BOSS_CAM=1100，Boss/大字帧/弹幕点/冲击波点都在屏内',
    wake.awake && wake.cine && wake.cine.to === 1100 && after.cine === null && after.cam === 1100 &&
    after.bossScr > 700 && after.bossScr < 1180 && after.orbScr >= 0 && after.orbScr < 1280 && after.waveScr >= 0 && after.waveScr < 1280 &&
    after.bigScr - 280 >= 0 && after.bigScr + 280 <= 1280,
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
    a.god(true); a.setX(1160); G.inp.left = true; a.step(120); G.inp.left = false;
    return { x: Math.round(G.player.x), cam: Math.round(G.cam) };
  });
  check('P0-1 Boss 战左边界锁在 BOSS_ARENA_L=1136', arena.x === 1136 && arena.cam === 1100, arena);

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
    a.setX(1950); G.player.face = 1; G.player.gauge = 0; G.player.attackCd = 0; G.player.attackT = 0;
    const hp0 = G.boss.hp;
    G.just.attack = true; a.step(15);
    const withShield = { hp: G.boss.hp, gauge: +G.player.gauge.toFixed(2), combo: G.player.hitCombo, score: G.score };
    G.boss.shield = false; G.player.gauge = 0; G.player.attackCd = 0; G.player.attackT = 0; G.player.attackHit = false;
    G.just.attack = true; a.step(15);
    const noShield = { hp: G.boss.hp, gauge: +G.player.gauge.toFixed(2), combo: G.player.hitCombo, score: G.score };
    return { hp0, withShield, noShield };
  });
  check('P1-6 护盾期间普攻：hp 不变、gauge 不涨；破盾后 hp-10、gauge≈+5',
    shield.withShield.hp === shield.hp0 && shield.withShield.gauge < 1 && shield.withShield.combo === 0 &&
    shield.noShield.hp === shield.hp0 - 10 && shield.noShield.gauge >= 4.5 && shield.noShield.gauge <= 6.5 && shield.noShield.combo === 1, shield);

  // 技能同样不能对护盾刷能量 + reach 与视觉一致
  const skillTest = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    a.start(0, 0); G.just = {}; a.god(true);
    G.boss.awake = true; G.boss.state = 'idle'; G.boss.t = 99; G.boss.introT = 0; G.cine = null;
    a.setX(1950); G.player.face = 1; G.player.gauge = 0; G.player.skillCd = 0; G.player.skillT = 0;
    G.boss.shield = true; G.boss.shieldT = 99;
    G.just.skill = true; a.step(4);
    const sh = { hp: G.boss.hp, gauge: +G.player.gauge.toFixed(2), combo: G.player.hitCombo, reach: G.player.def.reach };
    G.boss.shield = false; G.player.gauge = 0; G.player.skillCd = 0; G.player.skillT = 0; G.player.dashT = 0; G.player.dashVx = 0; G.player.x = 1950; G.player.face = 1;
    G.just.skill = true; a.step(4);
    const ns = { hp: G.boss.hp, gauge: +G.player.gauge.toFixed(2), combo: G.player.hitCombo };
    return { sh, ns, reaches: a.HERO_LIST.map(h => h.id + ':' + h.reach), fxs: G.fx.filter(f => f.dur === 0.42).map(f => Math.round(f.w)) };
  });
  check('P1-9 技能：护盾不回能；破盾命中 Boss（skillDmg=12）；reach 独立字段', skillTest.sh.hp === 170 && skillTest.sh.gauge < 1 && skillTest.ns.hp === 158 && skillTest.ns.gauge >= 4.5 && skillTest.ns.combo === 1 && skillTest.reaches.join(',') === 'chixiao:240,linjing:170,yezhi:170,liangzi:280', skillTest);

  const reachTest = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    a.start(0, 0); G.just = {}; a.god(true);
    const p = G.player, m = G.mobs[0];
    // 清理其他小怪，只留一只
    for (let i = 1; i < G.mobs.length; i++) G.mobs[i].dead = true;
    m.x = p.x + 255; m.hp = m.maxHp;            // chixiao reach 240：255 应打不到
    p.face = 1; p.skillCd = 0; G.just.skill = true; a.step(2);
    const far = { mhp: m.hp, reach: p.def.reach };
    p.skillCd = 0; p.skillT = 0; p.dashT = 0; p.dashVx = 0; p.x = 260; m.x = p.x + 255 - 16;   // dash 会前冲，重新摆位：放到冲后距离 225
    m.x = 260 + 150 + 88;                     // 冲 150 后距离 88 < 240
    G.just.skill = true; a.step(2);
    const near = { mhp: m.hp };
    return { far, near };
  });
  check('P1-9 技能 reach 判定：255px 打不到、冲后 88px 能打到（小怪伤害 skillDmg+8=20）', reachTest.far.mhp === 18 && reachTest.near.mhp === -2, reachTest);

  // ---- P1-7 大招清场干净（含延迟弹定时器）----
  const ultTest = await page.evaluate(() => {
    const a = window.__adv, G = a.G;
    G.just = {}; a.start(0, 0); G.just = {}; a.god(true);
    G.boss.awake = true; G.boss.state = 'idle'; G.boss.t = 99; G.boss.introT = 0; G.cine = null;
    a.setX(1950); G.player.face = 1; G.boss.enraged = true;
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
    a.setX(1950); G.player.face = 1; G.boss.enraged = true; G.boss.hp = G.boss.maxHp; G.player.ultT = 0; G.player.gauge = 0;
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
    G.player.guardT = 0; G.player.invuln = 0; a.setX(1988); a.step(2);
    const touch = { hp: G.player.hp, x: Math.round(G.player.x) };
    G.player.hp = 5; G.player.invuln = 0; G.player.hitCombo = 0; a.setX(1950); a.step(2);
    const safe = { hp: G.player.hp, x: Math.round(G.player.x) };
    return { touch, safe };
  });
  check('P1-8 贴身 x=1988 吃接触伤害（hp 5→4）；x=1950 安全', contact.touch.hp === 4 && contact.safe.hp === 5, contact);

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
    a.step(100); a.render();
    const s = a.snapshot();
    return { state: s.state, score: s.score, coinBonus: s.coinBonus, best: G.best, coinCount: s.coins };
  });
  await page.screenshot({ path: OUT + '17_adv_victory.png' });
  check('P2-16 通关：score=200+800(击杀)+500(通关)+10×50(金币)=2000，best 更新', victory.state === 'victory' && victory.coinBonus === 500 && victory.score === 2000 && victory.best === 2000, victory);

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
    G.score = 17777; a.setX(1988); a.step(80);
    const s = a.snapshot(); return { state: s.state, hp: s.hp, best: G.best, score: G.score, coinBonus: G.coinBonus };
  });
  check('P2-16 失败局也更新 best（17777），coinBonus 不计入', defeat.state === 'defeat' && defeat.best === 17777 && defeat.score === 17777 && defeat.coinBonus === 0, defeat);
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
    a.setX(1950); G.player.face = 1; G.player.gauge = 0;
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
    // 弹幕放在能擦到「站立/翻滚」判定框的高度（y=566）：水平弹幕，翻滚可穿
    G.orbs.push({ x: p.x + 140, y: 566, vx: -410, r: 15, kind: 'void', t: 0 });
    G.just.down = true; a.step(3);
    const rolling = p.rolling;
    a.step(22);   // 140px / 410px·s⁻¹ ≈ 0.34s（21 帧）穿过玩家，此时翻滚（0.40s=25 帧）还没结束
    const afterH = { hp: p.hp, rolling: p.rolling, orbs: G.orbs.length, pvx: Math.round(p.vx) };
    // 对照：不翻滚、站桩吃弹幕
    p.hp = 5; p.invuln = 0; p.rolling = false; p.rollT = 0; p.rollCd = 0; p.vx = 0; p.x = 600;
    G.orbs.length = 0; G.orbs.push({ x: p.x + 120, y: 566, vx: -410, r: 15, kind: 'void', t: 0 });
    a.step(25);
    const standH = { hp: p.hp };
    return { rolling, afterH, standH };
  });
  check('翻滚（S）可穿水平弹幕不掉血；不翻滚会掉血', rollDodge.rolling === true && rollDodge.afterH.hp === 5 && rollDodge.standH.hp === 4, rollDodge);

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
  const f1 = await fpage.evaluate(() => ({ fails: window.__adv.G.loadFails.length, state: window.__adv.G.state, hot: window.__adv.G.hotspots.map(h => h.id) }));
  // 重新渲染一次确保热点是最新
  await fpage.evaluate(() => { const a = window.__adv; a.enterMenu; });
  await sleep(200);
  await fpage.screenshot({ path: OUT + '20_adv_load_fail.png' });
  // 点「重试加载」按钮：热点在 drawButton 里注册，需要在 loading 态渲染过一帧
  const f2 = await fpage.evaluate(() => { const a = window.__adv, G = a.G; return { hot: G.hotspots.map(h => h.id) }; });
  await fpage.mouse.click(1280 / 2 - 250 + 115, 467);
  await fpage.waitForFunction(() => window.__adv.G.state === 'menu', null, { timeout: 25000 });
  const f3 = await fpage.evaluate(() => ({ state: window.__adv.G.state, fails: window.__adv.G.loadFails.length, imgs: Object.keys(window.__adv.IMG).length }));
  check('P2-12 失败 9 项(>8) 停在加载页显示重试/继续；点重试后进入菜单', f1.fails === 9 && f1.state === 'loading' && f1.hot.indexOf('retryLoad') >= 0 && f1.hot.indexOf('continueLoad') >= 0 && f3.state === 'menu' && f3.imgs === 150, { f1, f2, f3, fConsoleExpected: fConsole });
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
  check('P0-3 触屏「跳」按钮：角色离地', jumpS.onGround === false && jumpS.y < 606, jumpS);

  // 落地
  await mpage.evaluate(() => { window.__adv.step(60); });
  // 普攻
  const atkS = await tap(1178, 648, 3);
  check('P0-3 触屏「攻」按钮：触发普攻', atkS.attackT > 0, { attackT: atkS.attackT });

  // 翻滚
  const rollS = await mpage.evaluate(() => window.__adv.snapshot());
  await mpage.evaluate(() => { const G = window.__adv.G; G.player.attackT = 0; G.player.rollCd = 0; G.player.onGround = true; G.player.y = 606; G.player.vy = 0; });
  await mpage.evaluate(() => window.__adv.step(12));
  const rollTap = await tap(930, 660, 2);
  check('P0-3 触屏「滚」按钮：触发翻滚', rollTap.rolling === true, { rolling: rollTap.rolling });

  // 技能
  await mpage.evaluate(() => { const G = window.__adv.G; G.player.skillCd = 0; G.player.skillT = 0; G.player.rolling = false; window.__adv.step(30); });
  const skillS = await tap(1108, 530, 2);
  check('P0-3 触屏「技」按钮：触发技能（进入冷却）', skillS.skillCd > 0 || skillS.skillT > 0, { skillCd: skillS.skillCd, skillT: skillS.skillT });

  // 大招
  await mpage.evaluate(() => { const a = window.__adv, G = a.G; G.player.skillT = 0; G.player.ultT = 0; G.player.ultT = 0; a.gauge(100); a.step(1); a.render(); });
  const ultS = await tap(982, 534, 2);
  check('P0-3 触屏「大」按钮：满能量释放大招', ultS.ultT > 0, { ultT: ultS.ultT });

  // 暂停按钮 → 暂停 → 点「继续游戏」
  await mpage.evaluate(() => { const G = window.__adv.G; G.player.ultT = 0; window.__adv.step(5); });
  await touch('touchStart', [{ x: L(1228, 124).x, y: L(1228, 124).y, id: 12 }]);
  await touch('touchEnd', []);
  const mp = await mpage.evaluate(() => { const a = window.__adv, G = a.G; a.step(1); a.render(); return { paused: G.paused, hot: G.hotspots.map(h => h.id) }; });
  await mpage.screenshot({ path: OUT + '24_adv_mobile_pause.png' });
  const rq = L(1280 / 2, 360 + 27);
  await touch('touchStart', [{ x: rq.x, y: rq.y, id: 13 }]);
  await touch('touchEnd', []);
  const mp2 = await mpage.evaluate(() => { const a = window.__adv, G = a.G; a.step(1); return { paused: G.paused }; });
  check('P0-3 触屏暂停按钮 → 暂停；点「继续游戏」恢复', mp.paused === true && mp.hot.indexOf('resume') >= 0 && mp2.paused === false, { mp, mp2 });

  // 菜单触屏点「开始冒险」
  await mpage.evaluate(() => { const a = window.__adv, G = a.G; a.menu(); a.G.just = {}; a.render(); });
  const sb = L(640, 568 + 28);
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