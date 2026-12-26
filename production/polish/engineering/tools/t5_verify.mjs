// T-5 自验脚本（零依赖）：本机 Chrome + CDP 直连 + 内置静态服务器，验证 BUG-01/02/03/04/08 + B4 + B5(DPR/触屏字号)
// 用法：node production/polish/engineering/tools/t5_verify.mjs
// 产出：t5_verify_result.json、t5_shots/*.png、并重拍 docs/preview/14b_adv_boss_banner.png
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../../..');
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const HTTP_PORT = 8791;
const CDP_PORT = 9345;
const BASE = `http://127.0.0.1:${HTTP_PORT}`;
const SHOTS = path.join(HERE, 't5_shots');
fs.mkdirSync(SHOTS, { recursive: true });
const PROFILE = path.join(os.tmpdir(), 'coastline_t5_chrome_profile');

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// 静态服务：ThreadingHTTPServer + request_queue_size=1024（python -m http.server 默认 backlog=5，高并发下会偶发 ERR_CONNECTION_REFUSED 假红）
const pySrv = [
  'import http.server, functools, sys',
  'class S(http.server.ThreadingHTTPServer):',
  '    request_queue_size = 1024',
  '    daemon_threads = True',
  'class H(http.server.SimpleHTTPRequestHandler):',
  '    def log_message(self, *a): pass',
  'H = functools.partial(H, directory=sys.argv[1])',
  'S(("127.0.0.1", int(sys.argv[2])), H).serve_forever()'
].join('\n');
const server = spawn('python', ['-c', pySrv, ROOT, String(HTTP_PORT)], { cwd: ROOT, stdio: 'ignore' });
const chrome = spawn(CHROME, [
  `--remote-debugging-port=${CDP_PORT}`,
  `--user-data-dir=${PROFILE}`,
  '--headless=new', '--no-first-run', '--no-default-browser-check',
  '--disable-gpu', '--hide-scrollbars', '--mute-audio',
  '--autoplay-policy=no-user-gesture-required', '--remote-allow-origins=*',
  '--window-size=1280,760', '--no-sandbox', 'about:blank'
], { stdio: 'ignore' });

let ws, nextId = 1;
const pending = new Map();
const consoleErrors = [], pageErrors = [], failedRequests = [];
let sessionId = null;

async function waitPort(url, tries = 100) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) { const t = await r.text(); try { return JSON.parse(t); } catch (e) { return t.length; } }
    } catch (e) { }
    await sleep(200);
  }
  throw new Error('端口未就绪: ' + url);
}
function send(method, params = {}, sess = sessionId) {
  const id = nextId++;
  const msg = { id, method, params };
  if (sess) msg.sessionId = sess;
  ws.send(JSON.stringify(msg));
  return new Promise((res, rej) => {
    const t = setTimeout(() => { pending.delete(id); rej(new Error('TIMEOUT ' + method)); }, 30000);
    pending.set(id, { res: (v) => { clearTimeout(t); res(v); }, rej: (e) => { clearTimeout(t); rej(e); } });
  });
}
async function evalJs(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
  if (r.exceptionDetails) throw new Error('EVAL: ' + JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result?.value;
}
async function shotTo(file) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
}

const results = [];
function record(id, name, pass, detail) {
  results.push({ id, name, pass: !!pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${name} :: ${JSON.stringify(detail).slice(0, 400)}`);
}

async function newPage(metrics, pageUrl) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' }, null);
  const att = await send('Target.attachToTarget', { targetId, flatten: true }, null);
  const sid = att.sessionId;
  await send('Runtime.enable', {}, sid);
  await send('Page.enable', {}, sid);
  await send('Network.enable', {}, sid);
  if (metrics) {
    await send('Emulation.setDeviceMetricsOverride', metrics.metrics, sid);
    if (metrics.touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 }, sid);
  }
  await send('Page.navigate', { url: pageUrl || (BASE + '/adventure.html') }, sid);
  const prev = sessionId; sessionId = sid;
  for (let i = 0; i < 120; i++) {
    try { if (await evalJs(`!!(window.__adv && window.__adv.G.state === 'menu')`)) break; } catch (e) { }
    await sleep(200);
  }
  await evalJs(`window.requestAnimationFrame = function(){ return 0; };`);
  await sleep(100);
  return sid;
}

const usePage = (sid) => { sessionId = sid; };

(async () => {
  await waitPort(`http://127.0.0.1:${HTTP_PORT}/adventure.html`);
  const ver = await waitPort(`http://127.0.0.1:${CDP_PORT}/json/version`);
  console.log('Chrome:', ver.Browser);
  ws = new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('WS 超时')), 15000);
    ws.onopen = () => { clearTimeout(t); res(); };
    ws.onerror = (e) => { clearTimeout(t); rej(new Error('WS 失败')); };
  });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id); pending.delete(m.id);
      m.error ? p.rej(new Error(m.error.message)) : p.res(m.result);
      return;
    }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') consoleErrors.push(m.params.args.map(a => a.value ?? a.description ?? '').join(' '));
    if (m.method === 'Runtime.exceptionThrown') pageErrors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Network.loadingFailed') failedRequests.push(m.params.errorText);
  };

  // ============ 桌面页（DPR=1, 1280×720） ============
  const deskSid = await newPage({ metrics: { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false } });
  usePage(deskSid);

  // ---- 0 加载 / DPR=1 不变 ----
  const boot = await evalJs(`(function(){var a=window.__adv,G=a.G,c=document.getElementById('game'),r=c.getBoundingClientRect();
    return {state:G.state,fails:G.loadFails.length,imgs:Object.keys(a.IMG).length,touch:G.touch,dpr:window.devicePixelRatio,
            backing:[c.width,c.height],css:[Math.round(r.width),Math.round(r.height)],renderBgr:getComputedStyle(c).imageRendering};})()`);
  record('D0', '桌面加载：0 失败 / 150 图 / DPR=1 时 backing 仍 1280×720 / touch=false', boot.state === 'menu' && boot.fails === 0 && boot.imgs === 150 && boot.touch === false && boot.backing[0] === 1280 && boot.backing[1] === 720 && boot.css[0] === 1280 && boot.css[1] === 720, boot);

  // ---- 1 BUG-01 中途退出入账（不双计） ----
  const bug01 = await evalJs(`(function(){var a=window.__adv,G=a.G;
    G.just={};a.enterMenu();G.just={};G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};
    a.setSeed(7);a.start(0,0);G.just={};a.god(true);
    G.coinCount=18; var m0=G.meta.coins;
    a.menu(); var m1=G.meta.coins, cc1=G.coinCount, st1=G.state, saved=((JSON.parse(localStorage.getItem('coast_adv_v1')||'{}')||{}).meta||{}).coins;
    // 再进再出一次（本局没金币）
    a.start(0,0);G.just={};a.menu(); var m2=G.meta.coins;
    return {m0:m0,m1:m1,m2:m2,coinAfterQuit:cc1,stateAfterMenu:st1,savedCoins:saved};})()`);
  record('T1', 'BUG-01 中途退出：coinCount=18 → goMenu → meta.coins +18 且已存档；二次进出不双计', bug01.m1 - bug01.m0 === 18 && bug01.m2 === bug01.m1 && bug01.coinAfterQuit === 0 && bug01.stateAfterMenu === 'menu' && bug01.savedCoins === 18, bug01);

  // 源码级核对：暂停面板文案（退出 + 重开都会入账 / 练习模式不入账）+ bankRunCoins 已接到全部重开路径
  await evalJs(`(function(){var x=new XMLHttpRequest();x.open('GET','src/adventure.js',false);x.send();window.__t1bSrc=x.responseText;return window.__t1bSrc.length;})()`);
  const pauseTxt = await evalJs(`(function(){var s=window.__t1bSrc||'',calls=(s.match(/bankRunCoins\\(\\)/g)||[]).length;
    return {len:s.length,calls:calls,hasExitReopen:/退出 \\/ 重开都会把本局 /.test(s)&&/枚金币存入工坊（不计失败）/.test(s),hasTrainNote:/练习模式：本局金币不计入工坊/.test(s),hasFn:/function bankRunCoins\\(\\)/.test(s)};})()`);
  record('T1b', '暂停面板文案「退出 / 重开都会把本局 N 枚金币存入工坊（不计失败）」+ 练习模式提示；bankRunCoins() 已接 8 处重开/退出路径', pauseTxt.hasExitReopen && pauseTxt.hasTrainNote && pauseTxt.hasFn && pauseTxt.calls >= 8, pauseTxt);

  // ---- 1b 追加 R 修复：游玩中 R / 暂停面板「重新开始」/ 暂停态 R / dying 态 R 都先存金币；结算后再重开不双计 ----
  const rfix = await evalJs(`(function(){var a=window.__adv,G=a.G,c=document.getElementById('game'),out={};
    function reset(){G.just={};G.paused=false;a.enterMenu();G.just={};G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};a.setSeed(7);a.start(0,0);G.just={};a.god(true);}
    function key(code){window.dispatchEvent(new KeyboardEvent('keydown',{code:code,bubbles:true}));}
    function saved(){try{return ((JSON.parse(localStorage.getItem('coast_adv_v1')||'{}')||{}).meta||{}).coins;}catch(e){return null;}}
    // (1) 游玩中按 R（真实键盘事件 KeyR → KEYMAP.restart）
    reset(); G.coinCount=18; var m0=G.meta.coins;
    key('KeyR'); var justR=!!G.just.restart; a.step(1);
    out.playR={justR:justR,before:m0,after:G.meta.coins,coinNow:G.coinCount,state:G.state,saved:saved()};
    // (2) 暂停面板「重新开始」按钮（mousedown 命中 restart 热点 (W/2-170,428,340,54)）
    reset(); G.coinCount=12; G.paused=true; a.render();
    var r=c.getBoundingClientRect();
    c.dispatchEvent(new MouseEvent('mousedown',{clientX:r.left+640*r.width/1280,clientY:r.top+(428+27)*r.height/720,bubbles:true,cancelable:true}));
    out.pauseBtn={after:G.meta.coins,coinNow:G.coinCount,paused:G.paused,state:G.state};
    // (3) 暂停态按 R
    reset(); G.coinCount=9; G.paused=true;
    key('KeyR'); a.step(1);
    out.pauseR={after:G.meta.coins,coinNow:G.coinCount,paused:G.paused,state:G.state};
    // (4) dying 态按 R（0.9s 结算前）
    reset(); G.coinCount=7; a.step(1);
    G.player.hp=0; G.state='dying'; G.dyingT=0; key('KeyR'); a.step(1);
    out.dyingR={after:G.meta.coins,coinNow:G.coinCount,state:G.state};
    // (5) 结算态（victory，settleMeta 已入账）再点「再来一局」不双计
    reset(); G.coinCount=15;
    G.boss.awake=true;G.boss.state='idle';G.boss.t=99;G.cine=null;G.boss.shield=false;
    a.setX(1850); a.hitBoss(999); a.step(150);
    var stV=G.state, metaV=G.meta.coins, ccV=G.coinCount;
    a.start(0,0); G.just={};
    out.endRestart={stV:stV,metaV:metaV,ccV:ccV,afterRestart:G.meta.coins,stateAfter:G.state,coinNow:G.coinCount};
    // (6) 练习局按 R 不入账（G.train 时金币不存）
    reset(); G.train=true; G.coinCount=6; key('KeyR'); a.step(1);
    out.trainR={after:G.meta.coins,state:G.state,train:G.train};
    G.train=false;
    return out;})()`);
  record('R1', '游玩中按 R：coinCount=18 → meta.coins +18 并存档，新局 coinCount=0 / state=play', rfix.playR.justR === true && rfix.playR.after - rfix.playR.before === 18 && rfix.playR.coinNow === 0 && rfix.playR.state === 'play' && rfix.playR.saved === 18, rfix.playR);
  record('R2', '暂停面板「重新开始」按钮：coinCount=12 → meta.coins +12，新局 coinCount=0 / 已取消暂停', rfix.pauseBtn.after === 12 && rfix.pauseBtn.coinNow === 0 && rfix.pauseBtn.paused === false && rfix.pauseBtn.state === 'play', rfix.pauseBtn);
  record('R3', '暂停态按 R：coinCount=9 → meta.coins +9，新局 coinCount=0 / paused=false', rfix.pauseR.after === 9 && rfix.pauseR.coinNow === 0 && rfix.pauseR.paused === false && rfix.pauseR.state === 'play', rfix.pauseR);
  record('R4', 'dying 态（结算 0.9s 前）按 R：coinCount=7 → meta.coins +7（不吞币、不双计）', rfix.dyingR.after === 7 && rfix.dyingR.coinNow === 0 && rfix.dyingR.state === 'play', rfix.dyingR);
  record('R5', 'victory 结算后再「再来一局」/ start：settleMeta 已入账（meta = coinCount+5）不再重复入账', rfix.endRestart.stV === 'victory' && rfix.endRestart.metaV === rfix.endRestart.ccV + 5 && rfix.endRestart.afterRestart === rfix.endRestart.metaV && rfix.endRestart.stateAfter === 'play' && rfix.endRestart.coinNow === 0, rfix.endRestart);
  record('R6', '练习模式（G.train）按 R：金币不入账（同练习退出/结算口径）', rfix.trainR.after === 0 && rfix.trainR.state === 'play' && rfix.trainR.train === true, rfix.trainR);

  // ---- 2 BUG-02 skip+autoplay 不再卡三选一 ----
  const bug02 = await evalJs(`(function(){var a=window.__adv,G=a.G,out=[];
    for(var si=0;si<6;si++){G.just={};a.enterMenu();G.just={};
      G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};
      a.setSeed(3000+si*13);a.start(0,0);G.just={};
      var r=a.skip(60,{autoplay:true}); var s=a.snapshot();
      out.push({seed:3000+si*13,state:s.state,runT:+G.runT.toFixed(1),choiceOpen:!!G.choice,picked:r.picked,stalled:r.stalled,coins:s.coins,kills:s.kills,bossHp:s.boss?Math.ceil(s.boss.hp):null});}
    return out;})()`);
  const stuck = bug02.filter(r => r.choiceOpen).length;
  const ended = bug02.filter(r => r.state === 'victory' || r.state === 'defeat').length;
  record('T2', 'BUG-02 6 个种子 skip(60,{autoplay:true})：无一卡在三选一（choiceOpen=0），全部推进到 victory/defeat', stuck === 0 && ended === 6, { stuck, ended, runs: bug02 });

  const stallCheck = await evalJs(`(function(){var a=window.__adv,G=a.G;
    G.just={};a.enterMenu();G.just={};G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};
    a.setSeed(3000);a.start(0,0);G.just={};
    G.choice={opts:[{id:'atk',name:'x',color:'#fff',desc:'x'},{id:'rollDmg',name:'y',color:'#fff',desc:'y'},{id:'tripleJump',name:'z',color:'#fff',desc:'z'}],t:0};
    var r=a.skip(5,{autoPick:false}); var still=!!G.choice; G.choice=null; return {stalled:r.stalled,still:still};})()`);
  record('T2b', 'BUG-02 opt.autoPick=false 时 skip 返回 stalled=true 且不擅自选卡', stallCheck.stalled === true && stallCheck.still === true, stallCheck);

  // ---- 3 BUG-03 Boss 出场大字：像素实测色带 148 / 178 ----
  const bug03 = await evalJs(`(function(){var a=window.__adv,G=a.G;
    G.just={};a.enterMenu();G.just={};a.setSeed(21);a.start(0,0);G.just={};a.god(true);
    G.player.x=1140; G.zoneIdx=0;
    a.step(20);
    var hasCine=!!G.cine, hasBanner=!!G.banner, sub=G.cine?G.cine.sub:null, zone=G.cine?G.cine.zoneName:null;
    function col(){
      G.shakeT=0; G.shakeMag=0; G.flashT=0;
      a.render();
      var ctx=G.ctx, out=[], d=ctx.getImageData(4,120,1,260).data;
      for(var i=0;i<260;i++) out.push([d[i*4],d[i*4+1],d[i*4+2]]);
      return out;
    }
    var withC=col();
    var keep=G.cine; G.cine=null; var noC=col(); G.cine=keep;
    G.shakeT=0; G.shakeMag=0; G.flashT=0; a.render();
    var first=-1,last=-1;
    for(var i=0;i<260;i++){
      var d0=Math.abs(withC[i][0]-noC[i][0])+Math.abs(withC[i][1]-noC[i][1])+Math.abs(withC[i][2]-noC[i][2]);
      if(d0>10){ if(first<0) first=i; last=i; }
    }
    return {hasCine:hasCine,hasBanner:hasBanner,zone:zone,sub:sub,bandTopY:120+first,bandBottomY:120+last,bandH:last>=0?last-first+1:0,stateDuringCine:G.state};})()`);
  record('T3', 'BUG-03 drawBanner 走 big 分支：色带 bandTopY=148 / bandH=178，G.cine 携带 区域名 + BOSS 大字', bug03.hasCine && bug03.hasBanner === false && bug03.bandTopY === 148 && bug03.bandH === 178 && /^BOSS · /.test(bug03.sub || ''), bug03);

  // 重拍 14b（与 tools/adv_smoke_test.js A5 用例同流程）
  await evalJs(`(function(){var a=window.__adv,G=a.G;
    G.just={};a.enterMenu();G.just={};
    G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};
    a.setSeed(0);a.start(0,0);G.just={};a.god(true);a.toBoss();a.step(1);
    a.step(30);a.render();
    return {cine:!!G.cine,sub:G.cine?G.cine.sub:null};})()`);
  await sleep(120);
  await shotTo(path.join(ROOT, 'docs/preview/14b_adv_boss_banner.png'));
  await shotTo(path.join(SHOTS, 'desktop_14b_boss_banner.png'));
  record('T3b', '重拍 docs/preview/14b_adv_boss_banner.png（A5 流程：toBoss → step(1)+step(30) → render）', fs.statSync(path.join(ROOT, 'docs/preview/14b_adv_boss_banner.png')).size > 10000, { bytes: fs.statSync(path.join(ROOT, 'docs/preview/14b_adv_boss_banner.png')).size });

  // ---- 4 BUG-04 pick() 走种子 rng：map3 连续 12 次同 Boss ----
  const bug04 = await evalJs(`(function(){var a=window.__adv,G=a.G,ids={};
    for(var i=0;i<12;i++){G.just={};a.enterMenu();G.just={};a.setSeed(424242);a.start(0,2);G.just={};ids[G.boss.id]=(ids[G.boss.id]||0)+1;}
    return ids;})()`);
  const keys = Object.keys(bug04);
  record('T4', 'BUG-04 setSeed(424242)+start(0,2)×12：Boss 固定为同一个', keys.length === 1 && bug04[keys[0]] === 12, bug04);

  // ---- 5 BUG-08 陨石预警圈 r=70 + 落石时刻「跳！」信号 ----
  const bug08 = await evalJs(`(function(){var a=window.__adv,G=a.G;
    G.just={};a.enterMenu();G.just={};a.setSeed(11);a.start(0,0);G.just={};a.god(true);
    a.toBoss();a.step(1);a.step(90);
    G.boss.awake=true;G.boss.state='idle';G.boss.t=99;G.cine=null;G.boss.shield=false;
    a.forceAttack('meteor');
    var ring=null;
    for(var f=0;f<120 && !ring;f++){a.step(1);for(var i=0;i<G.warnRings.length;i++){if(G.warnRings[i].kind==='meteor'){ring=G.warnRings[i];break;}}}
    var r0 = ring?{r:ring.r,t:+ring.t.toFixed(3),tMax:ring.tMax}:null;
    var beforeTxt=G.texts.filter(function(t){return t.str==='跳！';}).length;
    var meteorSeen=false, dropTxt=0, dropDropped=false;
    for(var f2=0;f2<80;f2++){a.step(1);if(G.meteors.length){meteorSeen=true;dropTxt=G.texts.filter(function(t){return t.str==='跳！';}).length;dropDropped=!!ring.dropped;break;}}
    return {r0:r0,textsBeforeDrop:beforeTxt,meteorSeen:meteorSeen,dropTxt:dropTxt,dropDropped:dropDropped};})()`);
  record('T5', 'BUG-08 陨石预警圈 r=70（=伤害判定 70）；落石生成时刻出现「跳！」信号', bug08.r0 && bug08.r0.r === 70 && bug08.r0.tMax === 0.95 && bug08.meteorSeen && bug08.dropDropped && bug08.dropTxt === 3 && bug08.textsBeforeDrop === 0, bug08);   // offs 3 个落点 → 3 个「跳！」

  // ---- 6 B4 触屏三选一点卡片（卡片 3 与「技」按钮圆重叠） ----
  const b4 = await evalJs(`(function(){var a=window.__adv,G=a.G,c=document.getElementById('game');
    G.just={};a.enterMenu();G.just={};a.setSeed(5);a.start(0,0);G.just={};a.god(true);
    G.touch=true; G.choice=null;
    a.openChoice(); a.render();   // hotspots 在 render 时重建
    var rect=c.getBoundingClientRect();
    function down(lx,ly,id){var ev=new PointerEvent('pointerdown',{pointerId:id,pointerType:'touch',clientX:rect.left+lx*rect.width/1280,clientY:rect.top+ly*rect.height/720,bubbles:true,cancelable:true});c.dispatchEvent(ev);return ev.defaultPrevented;}
    function up(id){var ev=new PointerEvent('pointerup',{pointerId:id,pointerType:'touch',bubbles:true,cancelable:true});window.dispatchEvent(ev);}
    var hasChoice=!!G.choice, optName=G.choice?G.choice.opts[2].name:null;
    var modsBefore=Object.keys(G.player.mods).filter(function(k){return G.player.mods[k];}).length;
    var skillBefore=G.player.skillCd;
    // 点 (1108,530)：既在第 3 张卡（x 831..1161 / y 240..540）内，也正是「技」按钮圆心
    down(1108,530,101); up(101);
    var afterChoice=!!G.choice, modsAfter=Object.keys(G.player.mods).filter(function(k){return G.player.mods[k];}).length;
    var skillAfterCardTap=G.player.skillCd, skillJustAfterCardTap=!!G.just.skill;
    // 关掉三选一后，同一点应触发「技」按钮
    G.just={};
    var prevented=down(1108,530,102); up(102);
    var skillAfterBtnTap=G.just.skill;
    // 点「攻」按钮
    G.just={}; down(1178,648,103); up(103);
    var atkAfterBtnTap=G.just.attack;
    return {hasChoice:hasChoice,optName:optName,modsBefore:modsBefore,modsAfter:modsAfter,afterChoice:afterChoice,
            skillBefore:skillBefore,skillAfterCardTap:skillAfterCardTap,skillJustAfterCardTap:skillJustAfterCardTap,
            prevented:prevented,skillAfterBtnTap:skillAfterBtnTap,atkAfterBtnTap:atkAfterBtnTap};})()`);
  record('T6', 'B4 触屏三选一：点 (1108,530)（第 3 张卡 ∩ 技按钮圆）选中卡片、不触发技能；选完同一点按「技」才触发技能', b4.hasChoice && b4.afterChoice === false && b4.modsAfter === b4.modsBefore + 1 && b4.skillJustAfterCardTap === false && b4.skillAfterBtnTap === true && b4.atkAfterBtnTap === true, b4);

  // ---- 7 桌面 DPR=1 下鼠标命中一致性（toLogical） ----
  const mouseHit = await evalJs(`(function(){var a=window.__adv,G=a.G,c=document.getElementById('game');
    G.touch=false; G.just={};a.enterMenu();G.just={};a.render();   // 重建菜单 hotspots
    var r=c.getBoundingClientRect(), out={};
    function click(lx,ly){var ev=new MouseEvent('mousedown',{clientX:r.left+lx*r.width/1280,clientY:r.top+ly*r.height/720,bubbles:true,cancelable:true});c.dispatchEvent(ev);}
    // 菜单「工坊」按钮 (22,24,140,34) → 打开工坊；再点「关闭」按钮 (W/2-130, py+ph-74, 260, 50) py=86 ph=560
    click(92,40); out.metaOpenAfterWorkshop=!!G.metaOpen;
    a.render();   // 工坊面板打开后重绘，重建 meta_* 热点
    click(640, 86+560-74+25); out.metaOpenAfterClose=!!G.metaOpen;
    return out;})()`);
  record('T7', '桌面鼠标命中：菜单工坊按钮 / 工坊关闭按钮点击命中与改前一致（toLogical 未受 DPR 影响）', mouseHit.metaOpenAfterWorkshop === true && mouseHit.metaOpenAfterClose === false, mouseHit);

  // 重拍 16_adv_pause.png（桌面暂停面板；文案已改为「退出 / 重开都会把本局 N 枚金币存入工坊（不计失败）」）
  await evalJs(`(function(){var a=window.__adv,G=a.G;
    G.just={};G.paused=false;a.enterMenu();G.just={};a.setSeed(7);a.start(0,0);G.just={};a.god(true);
    a.step(30);G.coinCount=12;G.banner=null;G.paused=true;a.render();return 1;})()`);
  await sleep(120);
  await shotTo(path.join(ROOT, 'docs/preview/16_adv_pause.png'));
  await shotTo(path.join(SHOTS, 'desktop_pause.png'));
  record('D0b', '重拍 docs/preview/16_adv_pause.png（桌面暂停面板 1280×720，含新文案）', fs.statSync(path.join(ROOT, 'docs/preview/16_adv_pause.png')).size > 10000, { bytes: fs.statSync(path.join(ROOT, 'docs/preview/16_adv_pause.png')).size });
  await evalJs(`(function(){var a=window.__adv,G=a.G;G.paused=false;G.coinCount=0;return 1;})()`);

  const deskErr0 = { consoleErrors: consoleErrors.length, pageErrors: pageErrors.slice(0, 2) };
  record('D1', '桌面页全程零 console.error / 零 pageerror', consoleErrors.length === 0 && pageErrors.length === 0, deskErr0);

  // ============ 手机页（844×390 横屏, DPR=2, touch） ============
  const mobSid = await newPage({ metrics: { width: 844, height: 390, deviceScaleFactor: 2, mobile: true, screenWidth: 844, screenHeight: 390 }, touch: true });
  usePage(mobSid);
  await sleep(300);
  const mob = await evalJs(`(function(){var a=window.__adv,G=a.G,c=document.getElementById('game'),r=c.getBoundingClientRect();
    return {state:G.state,touch:G.touch,dpr:window.devicePixelRatio,backing:[c.width,c.height],css:[+r.width.toFixed(1),+r.height.toFixed(1)],
            imageRendering:getComputedStyle(c).imageRendering,inlineIR:c.style.imageRendering,imgs:Object.keys(a.IMG).length,fails:G.loadFails.length,
            viewport:document.querySelector('meta[name=viewport]').content};})()`);
  record('M0', '手机 844×390 @DPR2：canvas 后备缓冲 2560×1440、CSS 仍 693×390、触屏 UI 已切换、image-rendering=auto、viewport 放开缩放', mob.state === 'menu' && mob.touch === true && mob.dpr === 2 && mob.backing[0] === 2560 && mob.backing[1] === 1440 && Math.abs(mob.css[0] - 693.3) < 1 && Math.abs(mob.css[1] - 390) < 1 && mob.imageRendering === 'auto' && !/maximum-scale|user-scalable/.test(mob.viewport), mob);
  await shotTo(path.join(SHOTS, 'mobile_menu.png'));

  // 手机页：开局 → HUD 截图（含开局保护字、P 提示等）→ Boss 血条与状态行
  await evalJs(`(function(){var a=window.__adv,G=a.G;G.just={};a.enterMenu();G.just={};a.setSeed(3);a.start(0,0);G.just={};a.step(6);a.render();return 1;})()`);
  await sleep(100);
  await shotTo(path.join(SHOTS, 'mobile_hud.png'));

  // 手机页：摇杆右推（pointerdown 摇杆区 → pointermove 右推）
  await evalJs(`(function(){var a=window.__adv,G=a.G,c=document.getElementById('game'),r=c.getBoundingClientRect();
    function P(type,lx,ly,id){return new PointerEvent(type,{pointerId:id,pointerType:'touch',clientX:r.left+lx*r.width/1280,clientY:r.top+ly*r.height/720,bubbles:true,cancelable:true});}
    c.dispatchEvent(P('pointerdown',150,596,301)); window.dispatchEvent(P('pointermove',226,586,301));
    a.step(10); a.render(); return {right:G.inp.right,x:Math.round(G.player.x)};})()`);
  await sleep(80);
  await shotTo(path.join(SHOTS, 'mobile_joystick.png'));
  await evalJs(`(function(){window.dispatchEvent(new PointerEvent('pointerup',{pointerId:301,pointerType:'touch',bubbles:true,cancelable:true}));var a=window.__adv,G=a.G;G.inp.left=G.inp.right=G.inp.up=G.inp.down=false;a.step(1);a.render();return 1;})()`);

  // 手机页：Boss 战 HUD（Boss 血条数值 / 状态行 / 连段）
  await evalJs(`(function(){var a=window.__adv,G=a.G;
    var p=G.player; a.setX(1900); a.step(2);
    G.boss.awake=true;G.boss.state='idle';G.boss.t=99;G.cine=null;G.boss.shield=false;G.boss.hp=87;G.boss.hpShown=87;G.boss.maxHp=170;
    G.banner=null; p.hitCombo=3; p.chainT=0.4; p.chainIdx=2; p.gauge=100; p.skillCd=1.5; p.rollCd=0.8;
    for(var i=0;i<3;i++){a.step(1);} a.render(); return 1;})()`);
  await sleep(100);
  await shotTo(path.join(SHOTS, 'mobile_boss_hud.png'));

  // 手机页：三选一面板（触屏文案「点卡片选择」）+ 实点选卡
  await evalJs(`(function(){var a=window.__adv,G=a.G;G.choice=null;a.openChoice();a.render();return !!G.choice;})()`);
  await sleep(100);
  await shotTo(path.join(SHOTS, 'mobile_choice.png'));
  const mobTap = await evalJs(`(function(){var a=window.__adv,G=a.G,c=document.getElementById('game'),r=c.getBoundingClientRect();
    function down(lx,ly,id){var ev=new PointerEvent('pointerdown',{pointerId:id,pointerType:'touch',clientX:r.left+lx*r.width/1280,clientY:r.top+ly*r.height/720,bubbles:true,cancelable:true});c.dispatchEvent(ev);}
    function up(id){window.dispatchEvent(new PointerEvent('pointerup',{pointerId:id,pointerType:'touch',bubbles:true,cancelable:true}));}
    var before=!!G.choice, modsB=Object.keys(G.player.mods).filter(function(k){return G.player.mods[k];}).length;
    down(1108,530,201); up(201);      // 手机逻辑坐标换算后点第 3 张卡（同一物理点亦在「技」圆上）
    var after=!!G.choice, modsA=Object.keys(G.player.mods).filter(function(k){return G.player.mods[k];}).length;
    // 点触屏「Ⅱ」暂停按钮 (1228,124) r24 → G.paused
    G.just={}; G.hitstop=0; down(1228,124,202); up(202); a.step(1);
    var paused=G.paused;
    G.paused=false; a.render();
    return {before:before,after:after,modsB:modsB,modsA:modsA,pausedByTouchBtn:paused};})()`);
  record('M1', '手机 DPR2 + 触屏：点第 3 张卡（与「技」圆重叠）选中卡片；点「Ⅱ」可暂停（toLogical 命中一致）', mobTap.before === true && mobTap.after === false && mobTap.modsA === mobTap.modsB + 1 && mobTap.pausedByTouchBtn === true, mobTap);

  // B5 补齐（T-8）：触屏 HUD 全文字号扫描 —— hook ctx.fillText，记录 菜单 / play HUD / 暂停 / 三选一 / 世界层提示 的每个字号，断言 ≥19 逻辑 px（= 10.29 CSS px）
  const fontScan = await evalJs(`(function(){var a=window.__adv,G=a.G,ctx=G.ctx,orig=ctx.fillText,cur='?',map={};
    ctx.fillText=function(s,x,y){var m=/(\\d+(?:\\.\\d+)?)px/.exec(ctx.font||'');var sz=m?parseFloat(m[1]):0;var k=cur+'|'+s;if(!map[k]||map[k]<sz)map[k]=sz;return orig.apply(ctx,arguments);};
    function cap(name,fn){cur=name;try{fn();}catch(e){map[name+'|ERR:'+e.message]=0;}}
    cap('menu',function(){G.just={};G.paused=false;a.enterMenu();G.just={};a.render();});
    cap('play',function(){G.just={};a.setSeed(3);a.start(0,0);G.just={};a.god(true);
      var p=G.player;p.mods={atk:true,tripleJump:true};p.hp=Math.max(1,p.maxHp-1);p.guardT=1.8;
      a.setX(1900);a.step(2);
      G.boss.awake=true;G.boss.state='idle';G.boss.t=99;G.cine=null;G.boss.shield=false;G.boss.hp=87;G.boss.hpShown=87;
      G.banner=null;p.hitCombo=4;p.chainT=0.4;p.chainIdx=2;p.gauge=100;p.skillCd=1.5;p.rollCd=0.8;
      for(var i=0;i<3;i++)a.step(1);
      a.render();});
    cap('pause',function(){G.paused=true;G.coinCount=12;a.render();G.paused=false;});
    cap('choice',function(){G.choice=null;a.openChoice();a.render();G.choice=null;});
    cap('world',function(){G.just={};G.paused=false;a.enterMenu();G.just={};a.setSeed(3);a.start(0,0);G.just={};a.god(true);
      G.banner=null;a.setX(430);a.step(2);a.render();});   // map1 弹簧 x=480（↑）、拉杆 x=805（拉杆）同屏
    ctx.fillText=orig;
    var small=[],want={score:0,best:0,title:0,badge:0,mute:0,up:0,lever:0,err:0};
    for(var k in map){var s=k.split('|')[1];
      if(k.indexOf('ERR')>=0){want.err++;continue;}
      if(map[k]<19)small.push(s+' = '+map[k]+'px');
      if(s==='分数')want.score=map[k]; if(s.indexOf('最高 ')==0)want.best=map[k]; if(s.indexOf('· ')==0)want.title=map[k];
      if(s==='烈刃')want.badge=map[k]; if(s.indexOf('音效:')==0)want.mute=map[k]; if(s==='↑')want.up=map[k]; if(s==='拉杆')want.lever=map[k];}
    return {count:Object.keys(map).length,smallN:small.length,small:small.slice(0,20),want:want};})()`);
  record('M3', 'B5 补齐：触屏 菜单/play HUD/暂停/三选一/世界层 全部 fillText 字号 ≥19 逻辑 px（≥10.29 CSS px）；分数/最高=20、称号/徽章/拉杆=19、静音=22、↑=24', fontScan.smallN === 0 && fontScan.want.err === 0 && fontScan.want.score === 20 && fontScan.want.best === 20 && fontScan.want.title === 19 && fontScan.want.badge === 19 && fontScan.want.mute === 22 && fontScan.want.up === 24 && fontScan.want.lever === 19, fontScan);

  // 手机页：富 HUD 截图（2 枚强化徽章 + 连击 + Boss + 静音按钮加宽后），供目检无重叠
  await evalJs(`(function(){var a=window.__adv,G=a.G;G.just={};G.paused=false;a.enterMenu();G.just={};a.setSeed(3);a.start(0,0);G.just={};a.god(true);
    var p=G.player;p.mods={atk:true,tripleJump:true};p.guardT=1.8;a.setX(1900);a.step(2);
    G.boss.awake=true;G.boss.state='idle';G.boss.t=99;G.cine=null;G.boss.shield=false;G.boss.hp=87;G.boss.hpShown=87;
    G.banner=null;p.hitCombo=4;p.chainT=0.4;p.chainIdx=2;p.gauge=100;p.skillCd=1.5;p.rollCd=0.8;
    G.coinCount=12;G.score=12345;G.best=98765;
    for(var i=0;i<3;i++)a.step(1);a.render();return 1;})()`);
  await sleep(100);
  await shotTo(path.join(SHOTS, 'mobile_hud_badges.png'));

  // 手机页：暂停覆盖层面板（文案 + 按钮字号）
  await evalJs(`(function(){var a=window.__adv,G=a.G;G.paused=true;G.coinCount=12;a.render();return 1;})()`);
  await sleep(80);
  await shotTo(path.join(SHOTS, 'mobile_pause.png'));
  await evalJs(`(function(){var a=window.__adv,G=a.G;G.paused=false;return 1;})()`);

  // 手机页：招式练习 + 招式练习 HUD? 跳过；结束态结算面板
  await evalJs(`(function(){var a=window.__adv,G=a.G;
    G.just={};a.enterMenu();G.just={};a.setSeed(3);a.start(0,0);G.just={};a.god(true);
    a.toBoss();a.step(1);a.step(90);
    G.boss.awake=true;G.boss.state='idle';G.boss.t=99;G.cine=null;G.boss.shield=false;
    a.setX(1850);G.coinCount=15;G.runT=68;G.player.maxCombo=9;a.hitBoss(999);a.step(150);a.render();
    return {state:G.state,grade:G.grade};})()`);
  await sleep(100);
  await shotTo(path.join(SHOTS, 'mobile_victory.png'));

  const mobErr = { consoleErrors: consoleErrors.length, pageErrors: pageErrors.slice(0, 2) };
  record('M2', '手机页全程零 console.error / 零 pageerror', consoleErrors.length === 0 && pageErrors.length === 0, mobErr);

  // ============ 单文件版（海岸疾跑冒险版.html）冒烟 ============
  const bundleUrl = BASE + '/' + encodeURIComponent('海岸疾跑冒险版.html');
  const bndSid = await newPage({ metrics: { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false } }, bundleUrl);
  usePage(bndSid);
  const bnd = await evalJs(`(function(){var a=window.__adv,G=a.G,c=document.getElementById('game'),r=c.getBoundingClientRect();
    var boot={state:G.state,fails:G.loadFails.length,imgs:Object.keys(a.IMG).length,backing:[c.width,c.height],css:[Math.round(r.width),Math.round(r.height)],blobs:document.querySelectorAll('script').length,hasAssetData:!!window.__ASSET_DATA__};
    // BUG-01
    G.just={};a.enterMenu();G.just={};G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};
    a.setSeed(7);a.start(0,0);G.just={};a.god(true);G.coinCount=18;a.menu();var metaAfter=G.meta.coins;
    // BUG-02（1 个种子）
    G.just={};a.enterMenu();G.just={};G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};
    a.setSeed(3000);a.start(0,0);G.just={};var r2=a.skip(60,{autoplay:true});var s2=a.snapshot();
    // BUG-03 像素
    G.just={};a.enterMenu();G.just={};a.setSeed(21);a.start(0,0);G.just={};a.god(true);
    G.player.x=1140;G.zoneIdx=0;a.step(20);
    function col(){G.shakeT=0;G.shakeMag=0;G.flashT=0;a.render();var out=[],d=G.ctx.getImageData(4,120,1,260).data;for(var i=0;i<260;i++)out.push([d[i*4],d[i*4+1],d[i*4+2]]);return out;}
    var wc=col();var keep=G.cine;G.cine=null;var nc=col();G.cine=keep;a.render();
    var first=-1,last=-1;for(var i=0;i<260;i++){var d0=Math.abs(wc[i][0]-nc[i][0])+Math.abs(wc[i][1]-nc[i][1])+Math.abs(wc[i][2]-nc[i][2]);if(d0>10){if(first<0)first=i;last=i;}}
    return {boot:boot,metaAfter:metaAfter,skip2:{state:s2.state,choiceOpen:!!G.choice,picked:r2.picked},bandTopY:120+first,bandH:last>=0?last-first+1:0,sub:G.cine?G.cine.sub:null};})()`);
  record('S0', '单文件 海岸疾跑冒险版.html：menu 正常 / 150 图 / 0 失败 / 两块 script + __ASSET_DATA__ / 1280×720', bnd.boot.state === 'menu' && bnd.boot.imgs === 150 && bnd.boot.fails === 0 && bnd.boot.hasAssetData === true && bnd.boot.backing[0] === 1280 && bnd.boot.blobs >= 2, bnd.boot);
  record('S1', '单文件内：BUG-01 金币入账 18 / BUG-02 skip 通关不卡三选一 / BUG-03 色带 148+178', bnd.metaAfter === 18 && (bnd.skip2.state === 'victory' || bnd.skip2.state === 'defeat') && bnd.skip2.choiceOpen === false && bnd.bandTopY === 148 && bnd.bandH === 178 && /^BOSS · /.test(bnd.sub || ''), { metaAfter: bnd.metaAfter, skip2: bnd.skip2, bandTopY: bnd.bandTopY, bandH: bnd.bandH, sub: bnd.sub });
  record('S2', '单文件页 + 手机页 + 桌面页全程零 console.error / 零 pageerror', consoleErrors.length === 0 && pageErrors.length === 0, { consoleErrors: consoleErrors.length, pageErrors: pageErrors.slice(0, 2) });

  const summary = { time: new Date().toISOString(), chrome: ver.Browser, total: results.length, pass: results.filter(r => r.pass).length, fail: results.filter(r => !r.pass).length, results, consoleErrors, pageErrors: pageErrors.slice(0, 5), failedRequests };
  fs.writeFileSync(path.join(HERE, 't5_verify_result.json'), JSON.stringify(summary, null, 2));
  console.log(`\n===== T-5 自验 total=${summary.total} pass=${summary.pass} fail=${summary.fail} consoleErrors=${consoleErrors.length} pageErrors=${pageErrors.length} =====`);
  ws.close();
  try { await send('Browser.close', {}, null); } catch (e) { }
  chrome.kill(); server.kill();
  process.exit(summary.fail ? 1 : 0);
})().catch(async (e) => {
  console.error('T5 VERIFY CRASH', e);
  try { chrome.kill(); } catch (e2) { }
  try { server.kill(); } catch (e2) { }
  process.exit(2);
});
