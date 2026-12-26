// QA 基线探针（零外部依赖）：本机 Chrome + CDP(WebSocket) 直连，不依赖 Playwright
// 用途：在不安装 playwright 的前提下，对 adventure.html 做「真实浏览器」基线复核。
// 用法： python -m http.server 8765 (仓库根目录) → node production/polish/qa/cdp_baseline_probe.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL_ = process.env.ADV_URL || 'http://127.0.0.1:8765/adventure.html';
const PORT = Number(process.env.CDP_PORT || 9333);
const EVID = path.join(HERE, 'evidence');
fs.mkdirSync(EVID, { recursive: true });
const PROFILE = path.join(os.tmpdir(), 'coastline_qa_chrome_profile');

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const chrome = spawn(CHROME, [
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${PROFILE}`,
  '--headless=new', '--no-first-run', '--no-default-browser-check',
  '--disable-gpu', '--hide-scrollbars', '--mute-audio',
  '--autoplay-policy=no-user-gesture-required', '--remote-allow-origins=*',
  '--window-size=1280,720', '--no-sandbox', 'about:blank'
], { stdio: 'ignore' });

let ws, nextId = 1, pending = new Map(), sessionId = null;
const consoleErrors = [], pageErrors = [], failedRequests = [];

async function waitPort() {
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) return await r.json(); } catch (e) { }
    await sleep(250);
  }
  throw new Error('Chrome CDP 端口未就绪');
}
function send(method, params = {}, sess = sessionId) {
  const id = nextId++;
  const msg = { id, method, params };
  if (sess) msg.sessionId = sess;
  ws.send(JSON.stringify(msg));
  return new Promise((res, rej) => {
    const t = setTimeout(() => { pending.delete(id); rej(new Error('TIMEOUT ' + method)); }, 30000);
    pending.set(id, { res: (v) => { clearTimeout(t); res(v); }, rej: (e) => { clearTimeout(t); rej(e); }, method });
  });
}
async function evalJs(expr, awaitPromise = false) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise, userGesture: true });
  if (r.exceptionDetails) throw new Error('EVAL: ' + JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result?.value;
}
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(EVID, name), Buffer.from(r.data, 'base64'));
}

const results = [];
function record(id, name, pass, detail) {
  results.push({ id, name, pass: !!pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${name} :: ${JSON.stringify(detail).slice(0, 320)}`);
}

(async () => {
  const ver = await waitPort();
  console.log('CDP ready:', ver.Browser);
  ws = new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('WS 连接超时')), 15000);
    ws.onopen = () => { clearTimeout(t); res(); };
    ws.onerror = (e) => { clearTimeout(t); rej(new Error('WS 连接失败: ' + (e.message || e.type))); };
  });
  console.log('WS connected');
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id); pending.delete(m.id);
      m.error ? p.rej(new Error(p.method + ': ' + m.error.message)) : p.res(m.result);
      return;
    }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      consoleErrors.push(m.params.args.map(a => a.value ?? a.description ?? '').join(' '));
    }
    if (m.method === 'Runtime.exceptionThrown') {
      pageErrors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    }
    if (m.method === 'Network.loadingFailed') failedRequests.push(m.params.errorText);
  };

  const { targetId } = await send('Target.createTarget', { url: 'about:blank' }, null);
  const att = await send('Target.attachToTarget', { targetId, flatten: true }, null);
  sessionId = att.sessionId;
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: URL_ });

  // ---- B0 启动 ----
  let booted = false;
  for (let i = 0; i < 120; i++) {
    try { booted = await evalJs(`!!(window.__adv && window.__adv.G.state === 'menu')`); } catch (e) { }
    if (booted) break;
    await sleep(250);
  }
  record('B0', '页面加载进入 menu（真实 rAF 主循环）', booted, { consoleErrors: consoleErrors.length, pageErrors: pageErrors.slice(0, 3) });

  if (!booted) throw new Error('未能进入 menu，基线中止');

  const boot = await evalJs(`(function(){var a=window.__adv,G=a.G;return {state:G.state,fails:G.loadFails.length,imgs:Object.keys(a.IMG).length,total:G.total,heroes:a.HERO_LIST.length,maps:a.MAP_LIST.length,bosses:Object.keys(a.BOSS_DEFS).length,mobs:Object.keys(a.MOB_DEFS).length,seed:G.seed,meta:JSON.parse(JSON.stringify(G.meta)),best:G.best,muted:G.muted,touch:G.touch,vw:innerWidth,vh:innerHeight,canvas:(function(){var r=document.getElementById('game').getBoundingClientRect();return {w:+r.width.toFixed(1),h:+r.height.toFixed(1)};})()};})()`);
  record('B1', '素材零加载失败 + 图片键 150 个', boot.fails === 0 && boot.imgs === 150, boot);
  await shot('ev_00_menu.png');

  // 冻结 rAF，改为手动 step/render（与官方冒烟脚本一致的确定性策略）
  await evalJs(`window.requestAnimationFrame = function(){ return 0; };`);
  await sleep(120);

  // ---- B2 开局保护：start(0,0) 静止 2s 不掉血 ----
  const guard = await evalJs(`(function(){var a=window.__adv,G=a.G;G.just={};a.start(0,0);G.just={};G.hoverId=null;a.step(120);var s=a.snapshot();return {hp:s.hp,guard:s.guard,x:s.x,mobs:s.mobs.length};})()`);
  record('B2', '开局 2s 保护：start(0,0) 静止 120 帧 hp 仍为 5', guard.hp === 5, guard);

  // ---- B3 Boss 出场演出：镜头推到 1100 且演出后解锁输入 ----
  const cine = await evalJs(`(function(){var a=window.__adv,G=a.G;G.just={};a.start(0,0);G.just={};a.toBoss();a.step(1);var c=G.cine?{to:Math.round(G.cine.to),dur:G.cine.dur,zoneName:G.cine.zoneName,sub:G.cine.sub,t:+G.cine.t.toFixed(2)}:null;var stateAtCine=G.state;a.step(80);return {c:c,stateAtCine:stateAtCine,awake:G.boss.awake,cam:Math.round(G.cam),bossState:G.boss.state,bossT:+G.boss.t.toFixed(2),afterCine:G.cine};})()`);
  record('B3', 'Boss 出场演出：cine.to=1100 / dur=1.2 / 1.2s 后 cam=1100 且 cine 清空', !!cine.c && cine.c.to === 1100 && cine.c.dur === 1.2 && cine.cam === 1100 && cine.afterCine === null, cine);

  // ---- B4 Boss 出场大字（T-6 后修：悬置的 drawBanner 大字分支已由 G.cine 承接 —— 做差对象 = G.cine）----
  // 像素测量大字色带：设计 big=true → 178px（bandTopY=148 / bandBottomY=325）
  const bannerH = await evalJs(`(function(){
    var a=window.__adv,G=a.G;
    // 重放一次 Boss 出场（跨进 zone5 → showBanner + bossWake → G.cine；bossWake 会把 G.banner 清 null）
    G.just={};a.start(0,0);G.just={};
    G.player.x=1140; G.zoneIdx=0;
    a.step(20);                      // 跨进 zone5 → bossWake → G.cine；推进 0.32s 让大字淡入
    var hasCine=!!G.cine, hasBanner=!!G.banner;
    var cineSub=G.cine?G.cine.sub:null, cineZone=G.cine?G.cine.zoneName:null;
    function col(){
      G.shakeT=0; G.shakeMag=0; G.flashT=0;      // 抖屏会让整幅画面随机平移，必须先归零
      a.render();
      var ctx=G.ctx, out=[];
      var d=ctx.getImageData(4,120,1,260).data;   // x=4 取一列，y 120..379
      for(var i=0;i<260;i++) out.push([d[i*4],d[i*4+1],d[i*4+2]]);
      return out;
    }
    var withC=col();
    var keep=G.cine; G.cine=null; var noC=col(); G.cine=keep;
    G.shakeT=0; G.shakeMag=0; G.flashT=0; a.render();   // 恢复大字并重绘一帧（供截图取证）
    var first=-1,last=-1;
    for(var i=0;i<260;i++){
      var d0=Math.abs(withC[i][0]-noC[i][0])+Math.abs(withC[i][1]-noC[i][1])+Math.abs(withC[i][2]-noC[i][2]);
      if(d0>10){ if(first<0) first=i; last=i; }
    }
    return {hasCine:hasCine,hasBanner:hasBanner,cineZone:cineZone,cineSub:cineSub,
            bandTopY:120+first, bandBottomY:120+last, bandH: last>=0? last-first+1 : 0,
            stateDuringCine: G.state, bannerTitle:G.banner?G.banner.title:null};
  })()`);
  record('B4', 'Boss 出场大字由 G.cine 绘制：bandTopY=148 / bandBottomY=325 / bandH=178、sub 含「BOSS · 熔岩巨灵」、G.banner=null',
    bannerH.hasCine === true && bannerH.hasBanner === false && bannerH.bandTopY === 148 && bannerH.bandBottomY === 325 && bannerH.bandH === 178 &&
    /BOSS · 熔岩巨灵/.test(bannerH.cineSub || '') && bannerH.cineZone === '熔炉深处', bannerH);
  await shot('ev_01_boss_cine_banner.png');

  // ---- B5 三段连击数值 ----
  const chain = await evalJs(`(function(){
    var a=window.__adv,G=a.G;
    G.just={};a.start(0,0);G.just={};a.god(true);
    G.boss.awake=true;G.boss.state='idle';G.boss.t=99;G.boss.introT=0;G.cine=null;G.boss.shield=false;
    a.setX(1950);var p=G.player;p.face=1;p.gauge=0;G.boss.hp=170;G.boss.maxHp=170;
    var out=[];
    for(var i=0;i<3;i++){
      p.attackCd=0;p.attackT=0;p.attackHit=false;p.comboT=9;p.vx=0;G.hitstop=0;
      var hpB=G.boss.hp; G.just.attack=true; a.step(1);
      var seg={idx:p.attackIdx,w:p.attackSpec.w};
      for(var f=0;f<14;f++){ a.step(1); if(G.boss.hp<hpB) break; }
      seg.real=hpB-G.boss.hp; out.push(seg);
    }
    return {out:out,bossHp:G.boss.hp};
  })()`);
  record('B5', '三段连击：w 124/142/166，伤害 10/12/18', chain.out.map(o => o.w).join(',') === '124,142,166' && chain.out.map(o => o.real).join(',') === '10,12,18', chain);

  // ---- B6 翻滚穿水平弹幕 ----
  const roll = await evalJs(`(function(){
    var a=window.__adv,G=a.G;
    G.just={};a.start(0,0);G.just={};a.god(false);G.debug.invincible=false;
    var p=G.player; p.guardT=0;p.invuln=0;p.shieldT=0;p.rollCd=0;p.hp=5;p.x=600;p.vx=0;
    for(var i=0;i<G.mobs.length;i++) G.mobs[i].dead=true;
    G.orbs.push({x:p.x+140,y:566,vx:-410,r:15,kind:'void',t:0});
    G.just.down=true;a.step(3); var rolling=p.rolling;
    a.step(22); var hpRoll=p.hp;
    p.hp=5;p.invuln=0;p.rolling=false;p.rollT=0;p.rollCd=0;p.vx=0;p.x=600;p.y=606;p.onGround=true;p.vy=0;
    G.orbs.length=0; G.orbs.push({x:p.x+120,y:566,vx:-410,r:15,kind:'void',t:0});
    a.step(25); var hpStand=p.hp;
    return {rolling:rolling,hpRoll:hpRoll,hpStand:hpStand};
  })()`);
  record('B6', '翻滚无敌帧可穿水平弹幕（hp 保持 5）；站桩吃弹幕 hp 4', roll.rolling === true && roll.hpRoll === 5 && roll.hpStand === 4, roll);

  // ---- B7 三选一（4 击杀触发）----
  const choice = await evalJs(`(function(){
    var a=window.__adv,G=a.G;
    G.just={};a.start(0,0);G.just={};a.god(true);
    var p=G.player; for(var i=1;i<G.mobs.length;i++) G.mobs[i].dead=true;
    G.kills=3;G.boostCount=0;G.choice=null;G.hitstop=0;
    var m=G.mobs[0];m.dead=false;m.deadT=0;m.hp=1;m.state='idle';m.stateT=0;m.affix=null;m.shieldCharge=0;m.flung=0;m.x=p.x+80;m.homeX=m.x;
    p.face=1;p.attackCd=0;p.attackT=0;p.attackHit=false;p.chainT=0;p.chainIdx=0;p.vx=0;p.rolling=false;
    G.just.attack=true;
    for(var f=0;f<24 && !G.choice;f++) a.step(1);
    var opts=G.choice?G.choice.opts.map(function(o){return o.id;}):null;
    var killsNow=G.kills, boost=G.boostCount;
    a.render(); var hot=G.hotspots.map(function(h){return h.id;}).filter(function(id){return id.indexOf('pick')===0;});
    var pick=opts?opts[0]:null; if(pick) a.pickUpgrade(0);
    var s=a.snapshot();
    return {opts:opts,kills:killsNow,boost:boost,hot:hot,pick:pick,mods:s.mods,choiceAfter:G.choice?true:false};
  })()`);
  record('B7', '4 击杀触发三选一（3 选项 / pick0-2 可点 / 选后写 mods）', !!choice.opts && choice.opts.length === 3 && choice.hot.join(',') === 'pick0,pick1,pick2' && choice.mods.length >= 1, choice);

  // ---- B8 工坊：定价 / 扣费 / 第 5 英雄 / localStorage 键 ----
  const meta = await evalJs(`(function(){
    var a=window.__adv,G=a.G;
    G.choice=null;G.train=false;G.just={};a.enterMenu();G.just={};
    G.meta={coins:600,hp:0,atk:0,gauge:0,hero5:false};
    a.buyMeta('hp'); var afterHp={coins:G.meta.coins,hp:G.meta.hp};
    a.buyMeta('hero5'); var afterH5={coins:G.meta.coins,hero5:G.meta.hero5};
    a.buyMeta('atk'); var poor={coins:G.meta.coins,atk:G.meta.atk,msg:G.metaMsg};
    a.setSeed(5);a.start(4,0);G.just={};a.step(1);
    var s=a.snapshot();
    var saved=null; try{ saved=JSON.parse(localStorage.getItem('coast_adv_v1')||'null'); }catch(e){}
    return {afterHp:afterHp,afterH5:afterH5,poor:poor,hero:s.hero,maxHp:s.maxHp,heroId:G.player.def.id,saved:saved};
  })()`);
  record('B8', '工坊：600→买生命上限(-120)→解锁零·影(-400)→不足提示；save 键 coast_adv_v1',
    meta.afterHp.coins === 480 && meta.afterHp.hp === 1 && meta.afterH5.coins === 80 && meta.afterH5.hero5 === true &&
    meta.poor.msg === '金币不足' && meta.heroId === 'ling' && meta.maxHp === 6 &&
    !!meta.saved && meta.saved.meta && meta.saved.meta.hero5 === true, meta);

  // ---- B9 固定种子复现 + 缺口取证（map3 的 Boss 由 Math.random 决定）----
  const seedRepro = await evalJs(`(function(){
    var a=window.__adv,G=a.G;
    G.train=false;a.setSeed(424242);
    a.start(0,0);G.just={};
    var r1={aff:G.mobs.map(function(m){return m.kind+':'+(m.affix||'-')+':'+Math.round(m.homeX);}).join(','),boss:G.boss.id,patrol:G.mobs.map(function(m){return m.patrolDir;}).join(',')};
    a.start(0,0);G.just={};
    var r2={aff:G.mobs.map(function(m){return m.kind+':'+(m.affix||'-')+':'+Math.round(m.homeX);}).join(','),boss:G.boss.id,patrol:G.mobs.map(function(m){return m.patrolDir;}).join(',')};
    // map3：随机 Boss 由 pick()（Math.random）决定，固定种子下应仍可能变化
    var bosses={};
    for(var i=0;i<12;i++){ a.setSeed(424242); a.start(0,2); G.just={}; bosses[G.boss.id]=(bosses[G.boss.id]||0)+1; }
    G.seedFixed=false;
    return {sameAffix:r1.aff===r2.aff,boss1:r1.boss,boss2:r2.boss,samePatrol:r1.patrol===r2.patrol,map3SeedBosses:bosses};
  })()`);
  record('B9a', '固定种子：同 seed 两次开局的词缀/位置一致', seedRepro.sameAffix, seedRepro);
  record('B9b', '固定种子 + map3（Boss 随机）：12 次同 seed 的 Boss 分布', Object.keys(seedRepro.map3SeedBosses).length === 1, seedRepro.map3SeedBosses);

  // ---- B10 评级 ----
  const grade = await evalJs(`(function(){
    var a=window.__adv,G=a.G;
    G.train=false;G.just={};a.enterMenu();G.just={};a.start(0,0);G.just={};
    var p=G.player;
    G.runT=60;p.dmgTaken=0;p.maxCombo=16;G.coinCount=9; var gS=a.computeGrade(true);
    G.runT=100;p.dmgTaken=1;p.maxCombo=15;G.coinCount=8; var gA=a.computeGrade(true);
    G.runT=200;p.dmgTaken=2;p.maxCombo=3;G.coinCount=1; var gB=a.computeGrade(true);
    var gC=a.computeGrade(false);
    // 追加：无伤+75s+金币够，但无连击 = ?
    G.runT=70;p.dmgTaken=0;p.maxCombo=0;G.coinCount=8; var gNoCombo=a.computeGrade(true);
    // 连击达标但掉血+慢
    G.runT=150;p.dmgTaken=3;p.maxCombo=20;G.coinCount=2; var gComboOnly=a.computeGrade(true);
    return {gS:gS,gA:gA,gB:gB,gC:gC,gNoCombo:gNoCombo,gComboOnly:gComboOnly};
  })()`);
  record('B10', '评级 S/A/B/C 判定与边界', grade.gS === 'S' && grade.gA === 'A' && grade.gB === 'B' && grade.gC === 'C', grade);

  // ---- B11 中途退出丢金币（静态发现的行为验证）----
  const quit = await evalJs(`(function(){
    var a=window.__adv,G=a.G;
    G.just={};a.enterMenu();G.just={};
    G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};
    a.setSeed(7);a.start(0,0);G.just={};a.god(true);
    G.coinCount=18;var before=G.meta.coins;
    a.menu();                          // 相当于暂停 → 返回主菜单
    var afterMenu=G.meta.coins;
    return {coinCountBeforeQuit:18,metaBefore:before,metaAfterMenu:afterMenu,lost:18-(afterMenu-before)};
  })()`);
  record('B11', '中途返回主菜单：本局金币是否入账', quit.metaAfterMenu - quit.metaBefore === 18, quit);

  // ---- B12 金币收支：完整通关一次实际能拿多少（模拟 autoplay 最小路径：直接结算）----
  const income = await evalJs(`(function(){
    var a=window.__adv,G=a.G;
    G.just={};a.enterMenu();G.just={};
    G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};
    a.setSeed(99);a.start(0,0);G.just={};a.god(true);
    G.boss.awake=true;G.boss.state='idle';G.boss.t=99;G.cine=null;G.boss.shield=false;
    a.setX(1800);G.coinCount=15; a.hitBoss(999);
    a.step(140);
    var s=a.snapshot();
    return {state:s.state,coinCount:s.coins,coinBonus:s.coinBonus,score:s.score,grade:s.grade,meta:G.meta.coins,runT:+G.runT.toFixed(1),kills:G.kills};
  })()`);
  record('B12', '一击击杀 Boss → 通关结算：状态/金币入账/评级', income.state === 'victory' && income.coinBonus === income.coinCount * 50 && income.meta === income.coinCount + 5, income);

  // ---- B13 稳健性：主循环抛错只报一次 + 画布错误提示（独立页面）----
  await send('Page.navigate', { url: URL_ });
  for (let i = 0; i < 80; i++) {
    const ok = await evalJs(`!!(window.__adv && window.__adv.G.state === 'menu')`);
    if (ok) break; await sleep(200);
  }
  await evalJs(`(function(){ window.__adv.start(0,0); window.__adv.G.just={}; window.__adv.G.map=null; })()`);
  await sleep(900);
  const errBanner = await evalJs(`(function(){var c=document.getElementById('game');var d=c.getContext('2d').getImageData(0,0,1280,720).data;var dark=0,tot=0;for(var i=0;i<d.length;i+=4*997){tot++;if(d[i]<40&&d[i+1]<30&&d[i+2]<30)dark++;}return {sample:tot,darkRatio:+(dark/tot).toFixed(2)};})()`);
  record('B13', '主循环抛错：console.error 计数与画布错误页（暗底占比）', consoleErrors.length >= 1, { consoleErrorCount: consoleErrors.length, errorBanner: errBanner, lastErr: (pageErrors[0] || consoleErrors[consoleErrors.length - 1] || '').slice(0, 200) });
  await shot('ev_02_error_banner.png');

  // 收尾
  const summary = { url: URL_, chrome: ver.Browser, time: new Date().toISOString(), total: results.length, pass: results.filter(r => r.pass).length, fail: results.filter(r => !r.pass).length, results, consoleErrors, pageErrors, failedRequests: failedRequests.length };
  fs.writeFileSync(path.join(HERE, 'cdp_probe_result.json'), JSON.stringify(summary, null, 2));
  console.log(`\n===== 汇总 total=${summary.total} pass=${summary.pass} fail=${summary.fail} consoleErrors=${consoleErrors.length} pageErrors=${pageErrors.length} =====`);
  ws.close();
  try { await send('Browser.close', {}, null); } catch (e) { }
  chrome.kill();
  process.exit(0);
})().catch(async (e) => {
  console.error('PROBE CRASH', e);
  try { ws && ws.close(); } catch (e2) { }
  try { chrome.kill(); } catch (e2) { }
  process.exit(2);
});
