// T-6 第二阶段 · 修复后复验探针（零依赖：本机 Chrome + CDP）
// 覆盖：B1 金币路径 / B2 skip 三选一 / B3 Boss 大字像素 / B4 触屏选卡+DPR / B5 触屏字号 / BUG-08 陨石预警
// 用法：起服务后：  node production/polish/qa/cdp_postfix_probe.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = process.env.ADV_BASE || 'http://127.0.0.1:8765/adventure.html';
const PORT = Number(process.env.CDP_PORT || 9341);
const EVID = path.join(HERE, 'evidence');
fs.mkdirSync(EVID, { recursive: true });
const PROFILE = path.join(os.tmpdir(), 'coastline_qa_chrome_profile_postfix');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const chrome = spawn(CHROME, [
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
  '--headless=new', '--no-first-run', '--no-default-browser-check',
  '--disable-gpu', '--hide-scrollbars', '--mute-audio', '--remote-allow-origins=*',
  '--autoplay-policy=no-user-gesture-required', '--window-size=1280,720', '--no-sandbox', 'about:blank'
], { stdio: 'ignore' });

let ws, nextId = 1, pending = new Map();
const consoleErrors = {}, pageErrors = {};
function send(method, params = {}, sid) {
  const id = nextId++;
  const msg = { id, method, params }; if (sid) msg.sessionId = sid;
  ws.send(JSON.stringify(msg));
  return new Promise((res, rej) => {
    const t = setTimeout(() => { pending.delete(id); rej(new Error('TIMEOUT ' + method)); }, 60000);
    pending.set(id, { res: (v) => { clearTimeout(t); res(v); }, rej: (e) => { clearTimeout(t); rej(e); } });
  });
}
const results = [];
function chk(id, name, pass, detail) {
  results.push({ id, name, pass: !!pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${name} :: ${JSON.stringify(detail).slice(0, 420)}`);
}
function savePng(sid, name) {
  return send('Page.captureScreenshot', { format: 'png' }, sid).then(r => {
    fs.writeFileSync(path.join(EVID, name), Buffer.from(r.data, 'base64'));
    return name;
  });
}

async function openTarget(label, url, emu) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' }, null);
  const { sessionId: sid } = await send('Target.attachToTarget', { targetId, flatten: true }, null);
  consoleErrors[sid] = []; pageErrors[sid] = [];
  await send('Runtime.enable', {}, sid); await send('Page.enable', {}, sid);
  if (emu) {
    await send('Emulation.setDeviceMetricsOverride', { width: emu.w, height: emu.h, deviceScaleFactor: emu.dpr, mobile: !!emu.mobile }, sid);
    if (emu.touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 }, sid);
  }
  await send('Page.navigate', { url }, sid);
  for (let i = 0; i < 140; i++) {
    try {
      const ok = await ev(sid, `!!(window.__adv && window.__adv.G.state==='menu')`);
      if (ok) break;
    } catch (e) { }
    await sleep(200);
  }
  // 冻结 rAF → 确定性 step/render（与官方冒烟脚本同策略）
  await ev(sid, `window.requestAnimationFrame = function(){ return 0; }; window.__adv.G.just = {};`);
  await sleep(80);
  return { sid, label };
}

async function ev(sid, expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, userGesture: true }, sid);
  if (r.exceptionDetails) throw new Error('EVAL ' + JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result?.value;
}
async function rectOf(sid) {
  return ev(sid, `(function(){var r=document.getElementById('game').getBoundingClientRect();return {l:r.left,t:r.top,w:r.width,h:r.height};})()`);
}
// 逻辑坐标 → CSS 坐标发真实 touch（CDP Input.dispatchTouchEvent，走 pointerdown{touch}）
async function tap(sid, lx, ly) {
  const r = await rectOf(sid);
  const x = r.l + lx / 1280 * r.w, y = r.t + ly / 720 * r.h;
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1, radiusX: 1, radiusY: 1, force: 1 }] }, sid);
  await sleep(30);
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }, sid);
  await sleep(40);
  return { x: +x.toFixed(1), y: +y.toFixed(1) };
}
// 桌面：真实 mousedown（走 canvas.mousedown → toLogical → 热点/攻击）
async function click(sid, lx, ly) {
  const r = await rectOf(sid);
  const x = r.l + lx / 1280 * r.w, y = r.t + ly / 720 * r.h;
  await ev(sid, `document.getElementById('game').dispatchEvent(new MouseEvent('mousedown',{clientX:${x},clientY:${y},bubbles:true}))`);
}
async function key(sid, code) {
  await ev(sid, `window.dispatchEvent(new KeyboardEvent('keydown',{code:'${code}',bubbles:true}))`);
}

(async () => {
  let ver = null;
  for (let i = 0; i < 80 && !ver; i++) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) ver = await r.json(); } catch (e) { }
    if (!ver) await sleep(250);
  }
  ws = new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('WS timeout')), 15000); ws.onopen = () => { clearTimeout(t); res(); }; ws.onerror = () => rej(new Error('WS error')); });
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result); return; }
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') (consoleErrors[d.sessionId] || (consoleErrors[d.sessionId] = [])).push(d.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 200));
    if (d.method === 'Runtime.exceptionThrown') (pageErrors[d.sessionId] || (pageErrors[d.sessionId] = [])).push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
  };

  // ==================== 桌面端 1280×720 @DPR1 ====================
  const D = await openTarget('desktop', BASE, { w: 1280, h: 720, dpr: 1, mobile: false, touch: false });
  const DS = D.sid;

  // ---- D0 桌面 DPR=1 不受 B5 影响 ----
  const d0 = await ev(DS, `(function(){var a=window.__adv,G=a.G,c=document.getElementById('game'),r=c.getBoundingClientRect();return {cw:c.width,ch:c.height,dpr:devicePixelRatio,css:[Math.round(r.width),Math.round(r.height)],touch:G.touch,ir:getComputedStyle(c).imageRendering,imgs:Object.keys(a.IMG).length,fails:G.loadFails.length};})()`);
  chk('D0', '桌面 1280×720@DPR1：canvas 后备缓冲仍 1280×720、DPR=1、touch=false、image-rendering=pixelated', d0.cw === 1280 && d0.ch === 720 && d0.dpr === 1 && d0.touch === false && /pixel/.test(d0.ir), d0);

  // ---- A 组：B1 金币入账各路径 ----
  const a1 = await ev(DS, `(function(){var a=window.__adv,G=a.G;G.just={};a.enterMenu();G.just={};
    G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};a.start(0,0);G.just={};G.coinCount=18;var before=G.meta.coins;
    a.menu();var saved=null;try{saved=JSON.parse(localStorage.getItem('coast_adv_v1')||'null');}catch(e){}
    return {before:before,meta:G.meta.coins,coinCount:G.coinCount,state:G.state,saved:saved&&saved.meta?saved.meta.coins:null};})()`);
  chk('A1', 'BUG-01 暂停→主菜单（goMenu）：coinCount=18 → meta.coins=18、coinCount 清零、存档同步', a1.meta === 18 && a1.coinCount === 0 && a1.state === 'menu' && a1.saved === 18, a1);

  const a2 = await ev(DS, `(function(){var a=window.__adv,G=a.G;var m0=G.meta.coins;a.start(0,0);G.just={};a.menu();return {m0:m0,m1:G.meta.coins,coinCount:G.coinCount};})()`);
  chk('A2', '不双计：金币已入账后再次开/退（coinCount=0）→ meta.coins 不变', a2.m1 === a2.m0, a2);

  // A3：暂停面板「重新开始」按钮（真实 mousedown 打热点）
  const a3 = await ev(DS, `(function(){var a=window.__adv,G=a.G;
    G.just={};a.enterMenu();G.just={};G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};
    a.start(0,0);G.just={};a.god(true);G.coinCount=12;G.paused=true;a.render();
    var hot=G.hotspots.map(function(h){return h.id;}).filter(function(x){return /resume|restart|menu/.test(x);});
    var c=document.getElementById('game'),r=c.getBoundingClientRect();
    var x=r.left+640/1280*r.width,y=r.top+455/720*r.height;
    c.dispatchEvent(new MouseEvent('mousedown',{clientX:x,clientY:y,bubbles:true}));
    return {hot:hot,meta:G.meta.coins,coinCount:G.coinCount,state:G.state,paused:G.paused};})()`);
  chk('A3', '暂停面板「重新开始」按钮（真实 mousedown 热点 640,455）→ 金币入账 12、继续新局', a3.meta === 12 && a3.coinCount === 0 && a3.state === 'play' && a3.paused === false, a3);

  // A4：游玩中按 R
  const a4 = await ev(DS, `(function(){var a=window.__adv,G=a.G;G.just={};G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};a.start(0,0);G.just={};a.god(true);G.coinCount=18;
    window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyR',bubbles:true}));a.step(1);
    return {meta:G.meta.coins,coinCount:G.coinCount,state:G.state};})()`);
  chk('A4', '游玩中按 R（真实 KeyR）→ 金币入账 18、新局开始', a4.meta === 18 && a4.coinCount === 0 && a4.state === 'play', a4);

  // A5：暂停态按 R
  const a5 = await ev(DS, `(function(){var a=window.__adv,G=a.G;G.just={};G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};a.start(0,0);G.just={};a.god(true);G.coinCount=9;G.paused=true;G.just={};
    window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyR',bubbles:true}));a.step(1);
    return {meta:G.meta.coins,coinCount:G.coinCount,state:G.state,paused:G.paused};})()`);
  chk('A5', '暂停态按 R → 金币入账 9、恢复 play', a5.meta === 9 && a5.coinCount === 0 && a5.state === 'play' && a5.paused === false, a5);

  // A6：倒下令牌态（dying）按 R
  const a6 = await ev(DS, `(function(){var a=window.__adv,G=a.G;G.just={};G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};a.start(0,0);G.just={};a.god(true);G.coinCount=7;G.state='dying';G.dyingT=0;G.just={};
    window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyR',bubbles:true}));a.step(1);
    return {meta:G.meta.coins,coinCount:G.coinCount,state:G.state};})()`);
  chk('A6', 'dying 态按 R → 金币入账 7、新局 play（不记为失败）', a6.meta === 7 && a6.coinCount === 0 && a6.state === 'play', a6);

  // A7：结算已入账后再开新局不双计
  const a7 = await ev(DS, `(function(){var a=window.__adv,G=a.G;G.just={};G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};a.start(0,0);G.just={};a.god(true);
    G.boss.awake=true;G.boss.state='idle';G.boss.t=99;G.cine=null;G.boss.shield=false;G.coinCount=15;a.hitBoss(999);a.step(140);
    var won={state:G.state,meta:G.meta.coins,grade:G.grade};a.start(0,0);G.just={};a.step(2);
    return {won:won,metaAfter:G.meta.coins,state:G.state};})()`);
  chk('A7', '胜利结算（15+5=20）后再开新局 → meta 仍 20（不双计）', a7.won.state === 'victory' && a7.won.meta === 20 && a7.metaAfter === 20, a7);

  // A8：练习局不入账
  const a8 = await ev(DS, `(function(){var a=window.__adv,G=a.G;G.just={};G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};a.startTrain(0,0);G.just={};G.coinCount=9;G.just={};
    window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyR',bubbles:true}));a.step(1);
    return {meta:G.meta.coins,coinCount:G.coinCount,train:G.train,state:G.state};})()`);
  chk('A8', '练习局（train）按 R → 金币不入账（meta 仍 0）', a8.meta === 0 && a8.train === true, a8);

  // A9：局中直接 startTrain → 普通局金币入账、练习局不计
  const a9 = await ev(DS, `(function(){var a=window.__adv,G=a.G;G.just={};G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};G.train=false;a.start(0,0);G.just={};a.god(true);G.coinCount=9;
    a.startTrain(0,0);G.just={};var m1=G.meta.coins;G.coinCount=5;a.menu();G.just={};
    return {afterTrain:m1,after: G.meta.coins,train:G.train};})()`);
  chk('A9', '局中 startTrain：普通局 9 枚入账；练习局 5 枚不入账', a9.afterTrain === 9 && a9.after === 9, a9);

  // ---- B 组：BUG-02 skip 三选一 ----
  const b2 = await ev(DS, `(function(){var a=window.__adv,G=a.G,out=[];
    for(var i=0;i<6;i++){G.just={};a.enterMenu();G.just={};G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};
      G.train=false;a.setSeed(3000+i*13);a.start(0,0);G.just={};G.debug.invincible=false;
      var r=a.skip(60,{autoplay:true});
      var s=a.snapshot();
      out.push({seed:3000+i*13,state:s.state,runT:+G.runT.toFixed(1),stalled:r?r.stalled:null,picked:r?r.picked:null,choices:G.boostCount,choice:!!G.choice,grade:s.grade});}
    return out;})()`);
  const b2ok = b2.every(r => r.state !== 'play' && r.stalled === false && r.choice === false && r.picked === r.choices) && b2.some(r => r.picked >= 1);
  chk('B2a', 'skip(60,{autoplay:true})×6 种子：6/6 跑到 victory/defeat（无卡死）、stalled=false、每个三选一恰好自动抽 1 张（picked===choices）', b2ok, b2);

  const b2b = await ev(DS, `(function(){var a=window.__adv,G=a.G;G.just={};a.enterMenu();G.just={};G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};
    a.setSeed(11);a.start(0,0);G.just={};a.god(true);var p=G.player;p.mods={};a.openChoice();a.render();
    var hot=G.hotspots.map(function(h){return h.id;}).filter(function(x){return /^pick/.test(x);});
    var opts=G.choice?G.choice.opts.length:0;
    var r=a.skip(5,{autoPick:false});
    var r2=a.skip(5,{autoplay:true,autoPick:false});
    return {opts:opts,hot:hot,stalled:r.stalled,picked:r.picked,stalled2:r2.stalled,choiceStill:!!G.choice,runT:+G.runT.toFixed(1)};})()`);
  chk('B2b', 'skip(...,{autoPick:false}) → 返回 {stalled:true}、不吞卡（G.choice 仍在、pick0-2 热点在）', b2b.stalled === true && b2b.picked === 0 && b2b.stalled2 === true && b2b.choiceStill === true && b2b.hot.join(',') === 'pick0,pick1,pick2', b2b);

  const b2c = await ev(DS, `(function(){var a=window.__adv,G=a.G;G.just={};a.enterMenu();G.just={};G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};
    a.setSeed(22);a.start(0,0);G.just={};a.god(true);G.player.mods={};a.openChoice();var want=G.choice.opts[2].id;
    var r=a.skip(1,{autoPick:true,pick:2});
    return {want:want,picked:r.picked,mods:Object.keys(G.player.mods),choice:!!G.choice};})()`);
  chk('B2c', 'skip(...,{autoPick:true,pick:2}) → 精确抽第 3 张卡（mods 命中该 id）', b2c.picked === 1 && b2c.mods.length === 1 && b2c.mods[0] === b2c.want && b2c.choice === false, b2c);

  // ---- C 组：BUG-03 Boss 出场大字（像素做差对象 = G.cine）----
  const c1 = await ev(DS, `(function(){var a=window.__adv,G=a.G;G.just={};a.enterMenu();G.just={};G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:0};G.train=false;a.setSeed(5);a.start(0,0);G.just={};
    G.player.x=1140;G.zoneIdx=0;a.step(20);
    return {hasCine:!!G.cine,hasBanner:!!G.banner,zoneName:G.cine&&G.cine.zoneName,sub:G.cine&&G.cine.sub,state:G.state,
      bossTexts:G.texts.filter(function(t){return String(t.str).indexOf('BOSS 出现')>=0;}).length};})()`);
  chk('C1', 'Boss 出场：G.cine 生效、G.banner 被清、sub 含「BOSS · 熔岩巨灵」、旧的暗红飘字已删除',
    c1.hasCine && c1.hasBanner === false && /BOSS · 熔岩巨灵/.test(c1.sub || '') && c1.state === 'play' && c1.bossTexts === 0, c1);

  const c2 = await ev(DS, `(function(){var a=window.__adv,G=a.G;
    function col(){G.shakeT=0;G.shakeMag=0;G.flashT=0;a.render();
      var d=G.ctx.getImageData(4,120,1,260).data,out=[];for(var i=0;i<260;i++)out.push([d[i*4],d[i*4+1],d[i*4+2]]);return out;}
    var withC=col();
    var keep=G.cine;G.cine=null;var noC=col();G.cine=keep;
    G.shakeT=0;G.shakeMag=0;G.flashT=0;a.render();
    var first=-1,last=-1;
    for(var i=0;i<260;i++){var s=Math.abs(withC[i][0]-noC[i][0])+Math.abs(withC[i][1]-noC[i][1])+Math.abs(withC[i][2]-noC[i][2]);if(s>10){if(first<0)first=i;last=i;}}
    return {bandTopY:120+first,bandBottomY:120+last,bandH:last>=0?last-first+1:0};})()`);
  chk('C2', '像素实测 Boss 大字色带：bandTopY=148 / bandBottomY=325 / bandH=178', c2.bandTopY === 148 && c2.bandBottomY === 325 && c2.bandH === 178, c2);
  await savePng(DS, 'ev_03_boss_cine_banner_fixed.png');

  // ---- F 组：BUG-08 陨石预警 ----
  const f1 = await ev(DS, `(function(){var a=window.__adv,G=a.G;G.just={};a.enterMenu();G.just={};G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};
    a.setSeed(9);a.start(0,0);G.just={};a.god(true);a.toBoss();a.step(1);G.just={};a.step(95);
    G.boss.state='idle';G.boss.t=50;G.boss.shield=false;G.warnRings.length=0;G.meteors.length=0;G.texts.length=0;
    a.forceAttack('meteor');a.step(25);       // 前摇 0.75 → 出招
    var rings=G.warnRings.map(function(r){return {r:r.r,t:+r.t.toFixed(2),tMax:r.tMax,kind:r.kind,dropped:!!r.dropped};});
    return {n:rings.length,rings:rings};})()`);
  const f1ok = f1.n === 3 && f1.rings.every(r => r.r === 70 && r.tMax === 0.95 && r.kind === 'meteor');
  chk('F1', '陨石预警圈：3 个落点、r=70（与伤害判定一致）、tMax=0.95', f1ok, f1);

  const f2 = await ev(DS, `(function(){var a=window.__adv,G=a.G;
    var t0=null,frames=0,dropTexts=null,meteors=0,dropT=null;
    while(frames<80){a.step(1);frames++;
      if(G.meteors.length>meteors){ meteors=G.meteors.length;
        if(dropT==null) dropT=+(G.warnRings[0]?G.warnRings[0].t:0).toFixed(2);
        dropTexts=G.texts.filter(function(t){return t.str==='跳！';}).length; }
      if(G.meteors.length>=3 && dropTexts!=null) break;
    }
    var ringsAfter=G.warnRings.map(function(r){return {dropped:!!r.dropped,t:+r.t.toFixed(2)};});
    return {dropRingT:dropT,jumpTexts:dropTexts,meteors:G.meteors.length,ringsAfter:ringsAfter,frames:frames};})()`);
  chk('F2', '落石生成帧：ring.dropped=true、t≈0.62~0.64（METEOR_FALL）、同时出现 3 条「跳！」', f2.meteors === 3 && f2.jumpTexts === 3 && f2.dropRingT >= 0.60 && f2.dropRingT <= 0.66, f2);

  const f3 = await ev(DS, `(function(){var a=window.__adv,G=a.G;if(!G.warnRings.length) return {skip:true};
    var t0=G.warnRings[0].t;G.hitstop=0.12;a.step(1);var tHit=G.warnRings[0].t;
    G.hitstop=0;a.step(1);var tFree=G.warnRings[0].t;
    var errBefore=(window.__errCount||0);a.render();
    return {t0:+t0.toFixed(3),tHit:+tHit.toFixed(3),tFree:+tFree.toFixed(3),
      frozen:tHit===t0,resumed:tFree<tHit};})()`);
  chk('F3', 'hitstop 冻结期预警圈 t 完全静止（不闪不抖），解除后单调继续', f3.frozen === true && f3.resumed === true, f3);

  // 桌面字号基线（供 B5 对照：ts() 对桌面必须恒等）
  const dfont = await ev(DS, `(function(){var a=window.__adv,G=a.G;
    var ctx=G.ctx,proto=Object.getPrototypeOf(ctx),d=Object.getOwnPropertyDescriptor(proto,'font');
    if(!window.__flog){window.__flog=[];window.__tlog=[];var dft=proto.fillText;Object.defineProperty(ctx,'font',{configurable:true,get:function(){return d.get.call(this);},
      set:function(v){var m=/([\\d.]+)px/.exec(String(v));this.__fpx=m?+m[1]:0;if(m)window.__flog.push(+m[1]);d.set.call(this,v);}});
      ctx.fillText=function(s,x,y){window.__tlog.push([this.__fpx||0,String(s).slice(0,28)]);return dft.call(this,s,x,y);};}
    function rec(fn){window.__flog.length=0;if(window.__tlog)window.__tlog.length=0;fn();var s=window.__flog.slice();var pairs=(window.__tlog||[]).map(function(p){return {px:p[0],s:p[1]};}).filter(function(o){return o.px>0;});
      var seen={}, un=[];pairs.forEach(function(o){var k=o.px+'|'+o.s;if(!seen[k]){seen[k]=1;un.push(o);}});
      return {min:Math.min.apply(null,s),max:Math.max.apply(null,s),uniq:s.filter(function(v,i,arr){return arr.indexOf(v)===i;}).sort(function(x,y){return x-y;}),pairs:un};}
    var out={};
    G.just={};a.enterMenu();G.just={};out.menu=rec(function(){a.render();});
    a.start(0,0);G.just={};a.god(true);G.player.hitCombo=4;G.player.chainIdx=2;G.player.chainT=0.30;out.play=rec(function(){a.render();});
    G.paused=true;out.pause=rec(function(){a.render();});G.paused=false;
    return out;})()`);

  // ==================== 手机端 844×390 @DPR2 + touch ====================
  const M = await openTarget('mobile', BASE, { w: 844, h: 390, dpr: 2, mobile: true, touch: true });
  const MS = M.sid;

  const m0 = await ev(MS, `(function(){var a=window.__adv,G=a.G,c=document.getElementById('game'),r=c.getBoundingClientRect();
    return {cw:c.width,ch:c.height,dpr:devicePixelRatio,cssW:+r.width.toFixed(1),cssH:+r.height.toFixed(1),left:+r.left.toFixed(1),top:+r.top.toFixed(1),
      touch:G.touch,ir:getComputedStyle(c).imageRendering,mtp:navigator.maxTouchPoints,imgs:Object.keys(a.IMG).length,fails:G.loadFails.length};})()`);
  chk('M0', '手机 844×390@DPR2：后备缓冲 2560×1440、CSS 693×390、touch=true、image-rendering=auto、150 图零失败',
    m0.cw === 2560 && m0.ch === 1440 && m0.dpr === 2 && m0.touch === true && /auto/.test(m0.ir) && m0.imgs === 150 && m0.fails === 0, m0);
  await savePng(MS, 'ev_04_mobile_menu.png');

  // M1：DPR2 下 toLogical 命中正确 —— 点菜单「开始冒险」中心（逻辑 640,596）
  const m1 = await ev(MS, `(function(){var a=window.__adv,G=a.G;a.step(0);var h=G.hotspots.map(function(x){return x.id;});return {hot:h.slice(0,20),state:G.state};})()`);
  const m1tap = await tap(MS, 640, 596);
  const m1b = await ev(MS, `(function(){var a=window.__adv,G=a.G;a.step(1);return {state:G.state,seed:G.seed};})()`);
  chk('M1', 'DPR2 触屏点「开始冒险」逻辑中心(640,596) → 命中开始按钮进入 play（toLogical 正确）', m1b.state === 'play', { tap: m1tap, before: m1.state, after: m1b.state });

  // M2/M3：三选一卡片压在「技/大」按钮圆上 —— 触屏必须选卡不误触技能
  const m2 = await ev(MS, `(function(){var a=window.__adv,G=a.G;G.just={};a.god(true);G.player.mods={};G.player.skillCd=0;G.player.skillT=0;
    a.openChoice();a.render();
    return {opts:G.choice?G.choice.opts.map(function(o){return o.id;}):null,hot:G.hotspots.map(function(h){return h.id;}).filter(function(x){return /^pick/.test(x);}),skillCd:G.player.skillCd};})()`);
  const tapPt = await tap(MS, 1108, 530);   // 第 3 张卡 ∩「技」按钮圆心（r=40）
  const m2b = await ev(MS, `(function(){var a=window.__adv,G=a.G;return {choice:G.choice?true:false,mods:Object.keys(G.player.mods),skillCd:G.player.skillCd,justSkill:!!G.just.skill};})()`);
  chk('M2', '触屏点 (1108,530)＝第3张卡∩「技」按钮圆心 → 选卡成功、skillCd 仍 0、不误触发技能',
    m2b.choice === false && m2b.mods.length === 1 && m2b.skillCd === 0 && m2b.justSkill === false, { tap: tapPt, opts: m2.opts, after: m2b });

  const tapPt2 = await tap(MS, 1108, 530);
  const m3 = await ev(MS, `(function(){var a=window.__adv,G=a.G;return {justSkill:!!G.just.skill,justUlt:!!G.just.ult,choice:!!G.choice};})()`);
  chk('M3', '选卡结束后同一点再点 → 按钮恢复生效（just.skill=true）', m3.justSkill === true && m3.choice === false, { tap: tapPt2, after: m3 });

  // M4：触屏暂停键 → 暂停；点「继续游戏」→ 恢复
  const pt = await tap(MS, 1228, 124);
  const m4a = await ev(MS, `(function(){var a=window.__adv,G=a.G;a.step(6);a.render();return {paused:G.paused,justPause:!!G.just.pause,hitstop:G.hitstop,hot:G.hotspots.map(function(h){return h.id;})};})()`);
  const m4b = await tap(MS, 640, 387);
  const m4c = await ev(MS, `(function(){var a=window.__adv,G=a.G;a.step(1);return {paused:G.paused,state:G.state};})()`);
  chk('M4', '触屏「Ⅱ」暂停键(1228,124) → paused；点「继续游戏」(640,387) → 恢复', m4a.paused === true && m4c.paused === false, { p1: pt, a: m4a, p2: m4b, c: m4c });
  await savePng(MS, 'ev_05_mobile_pause.png');

  // M5：触屏字号测量（独立复核 ts()×1.35 → CSS px，字符串级采样：px + 文本）
  const m5 = await ev(MS, `(function(){var a=window.__adv,G=a.G,c=document.getElementById('game'),r=c.getBoundingClientRect();
    var ctx=G.ctx,proto=Object.getPrototypeOf(ctx),df=Object.getOwnPropertyDescriptor(proto,'font'),dft=proto.fillText;
    if(!window.__tlog){window.__tlog=[];
      Object.defineProperty(ctx,'font',{configurable:true,get:function(){return df.get.call(this);},set:function(v){var m=/([\\d.]+)px/.exec(String(v));this.__fpx=m?+m[1]:0;df.set.call(this,v);}});
      ctx.fillText=function(s,x,y){window.__tlog.push([this.__fpx||0,String(s).slice(0,28)]);return dft.call(this,s,x,y);};}
    var k=r.width/1280,out={k:+k.toFixed(4)};
    function snap(fn){window.__tlog.length=0;fn();var m={};for(var i=0;i<window.__tlog.length;i++){var px=window.__tlog[i][0],s=window.__tlog[i][1];if(!px)continue;var key=px+'|'+s;if(!m[key])m[key]=1;}
      var arr=Object.keys(m).map(function(key){var p=key.split('|');return {px:+p[0],s:p.slice(1).join('|'),css:+(+p[0]*k).toFixed(2)};});
      var uniq=arr.map(function(o){return o.px;}).filter(function(v,i,aa){return aa.indexOf(v)===i;}).sort(function(x,y){return x-y;});
      return {min:Math.min.apply(null,uniq),minCss:+(Math.min.apply(null,uniq)*k).toFixed(2),uniq:uniq,pairs:arr};}
    G.just={};a.enterMenu();G.just={};out.menu=snap(function(){a.render();});
    a.start(0,0);G.just={};a.god(true);
    var p=G.player;p.mods={};p.hitCombo=4;p.chainIdx=2;p.chainT=0.30;p.airAtk=0;
    G.boss.awake=true;G.boss.state='idle';G.boss.t=50;G.boss.enraged=true;G.boss.shield=false;
    out.play=snap(function(){a.render();});
    G.hoverId=null;a.openChoice();out.choice=snap(function(){a.render();});
    G.choice=null;G.paused=true;out.pause=snap(function(){a.render();});G.paused=false;
    return out;})()`);
  const KEY_RE = /^× \d+|连击 ×|^连段 \d\/3|开局保护中|熔岩巨灵|地底熔岩的暴君|\d+ \/ 170|狂暴|点击选择|按 \d 选择|点卡片选择|点下方按钮继续|枚金币存入工坊|继续游戏|重新开始|返回主菜单|点下方按钮|练习模式/;
  const audit = {};
  let keyFail = [];
  for (const scr of ['play', 'choice', 'pause']) {
    const pairs = m5[scr].pairs;
    const small = pairs.filter(o => o.px < 19).map(o => o.px + 'px(' + o.css + 'css) ' + o.s);
    const keys = pairs.filter(o => KEY_RE.test(o.s));
    const keysSmall = keys.filter(o => o.px < 19).map(o => o.px + 'px=' + o.css + 'css {' + o.s + '}');
    audit[scr] = { min: m5[scr].min, minCss: m5[scr].minCss, uniq: m5[scr].uniq, keyCount: keys.length, keySample: keys.slice(0, 6).map(o => o.px + 'px:' + o.s), small };
    keysSmall.forEach(x => keyFail.push(scr + ' ' + x));
  }
  audit.menu = { min: m5.menu.min, minCss: m5.menu.minCss, uniq: m5.menu.uniq, small: m5.menu.pairs.filter(o => o.px < 19).map(o => o.px + 'px(' + o.css + 'css) ' + o.s) };
  chk('M5', '触屏关键文字（金币/连击/连段/开局保护/Boss 名·副标题·血量·狂暴/选卡提示/暂停按钮与提示）逻辑字号全部 ≥19（≥10.29 CSS px）',
    keyFail.length === 0 && audit.play.keyCount >= 5 && audit.choice.keyCount >= 2 && audit.pause.keyCount >= 4, { k: m5.k, audit, keyFail });

  // 手机截图（供目检：溢出/重叠）
  await ev(MS, `(function(){var a=window.__adv,G=a.G;G.paused=false;G.choice=null;a.god(true);a.render();})()`);
  await savePng(MS, 'ev_06_mobile_hud.png');
  await ev(MS, `(function(){var a=window.__adv,G=a.G;G.player.mods={};G.player.hp=5;G.player.maxHp=5;G.player.hitCombo=4;G.player.chainT=0.3;G.player.chainIdx=2;G.player.airAtk=0;a.render();})()`);
  await savePng(MS, 'ev_07_mobile_hud_combo.png');
  await ev(MS, `(function(){var a=window.__adv,G=a.G;G.player.mods={};a.openChoice();a.render();})()`);
  await savePng(MS, 'ev_08_mobile_choice.png');
  await ev(MS, `(function(){var a=window.__adv,G=a.G;G.choice=null;G.paused=true;a.render();})()`);
  await savePng(MS, 'ev_09_mobile_pause.png');

  // 桌面字号对照（ts() 在桌面必须恒等：与 pre-fix 逻辑一致）
  const auditD = {};
  for (const scr of ['menu', 'play', 'pause']) {
    auditD[scr] = { min: dfont[scr].min, uniq: dfont[scr].uniq, small: dfont[scr].pairs.filter(o => o.px < 19).map(o => o.px + 'px ' + o.s) };
  }
  // 差分断言：同一段文字（金币「× N」与连击行）桌面 = 逻辑原值，手机 = ts()×1.35
  const pickPx = (arr, re) => { const o = (arr || []).find(x => re.test(x.s)); return o ? o.px : -1; };
  const dCoin = pickPx(dfont.play.pairs, /^× \d/), mCoin = pickPx(m5.play.pairs, /^× \d/);
  const dCombo = pickPx(dfont.play.pairs, /连击 ×/), mCombo = pickPx(m5.play.pairs, /连击 ×/);
  chk('D1', '桌面端字号未被 ts() 放大：金币行桌面 18px / 手机 24px，连击行桌面 17px / 手机 23px；桌面 menu min=12（skillNote）；手机 play 含 ts 放大档 19/23/28/35',
    dCoin === 18 && mCoin === 24 && dCombo === 17 && mCombo === 23 && dfont.menu.min === 12 && dfont.play.min === 14 && m5.play.uniq.indexOf(19) >= 0 && m5.play.uniq.indexOf(23) >= 0,
    { dCoin, mCoin, dCombo, mCombo, desktop: { menuMin: dfont.menu.min, playMin: dfont.play.min }, mobileUniq: m5.play.uniq });

  // ==================== 收尾：报错统计 ====================
  const dErr = { console: consoleErrors[DS] || [], page: pageErrors[DS] || [] };
  const mErr = { console: consoleErrors[MS] || [], page: pageErrors[MS] || [] };
  chk('Z1', '两目标 console.error / pageerror 均为 0', dErr.console.length === 0 && dErr.page.length === 0 && mErr.console.length === 0 && mErr.page.length === 0, { dErr, mErr });

  const summary = {
    url: BASE, chrome: ver.Browser, time: new Date().toISOString(),
    total: results.length, pass: results.filter(r => r.pass).length, fail: results.filter(r => !r.pass).length,
    results, errors: { desktop: dErr, mobile: mErr }
  };
  fs.writeFileSync(path.join(HERE, 'cdp_postfix_result.json'), JSON.stringify(summary, null, 2));
  console.log(`\n===== 汇总 total=${summary.total} pass=${summary.pass} fail=${summary.fail} =====`);
  results.filter(r => !r.pass).forEach(r => console.log('  FAILED: ' + r.id + ' ' + r.name));

  ws.close();
  try { await send('Browser.close', {}, null); } catch (e) { }
  chrome.kill();
  process.exit(0);
})().catch((e) => { console.error('POSTFIX PROBE CRASH', e); try { chrome.kill(); } catch (e2) { } process.exit(2); });
