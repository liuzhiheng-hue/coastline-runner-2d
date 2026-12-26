// QA 推演探针（零依赖，Chrome + CDP）：用游戏内置的 autoplay 机器人做多局推演，
// 为 Playtest 报告提供「基于真实运行」的量化数据（非真人实测）。
// 用法： python -m http.server 8765 → node production/polish/qa/cdp_sim_probe.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL_ = process.env.ADV_URL || 'http://127.0.0.1:8765/adventure.html';
const PORT = Number(process.env.CDP_PORT || 9335);
const PROFILE = path.join(os.tmpdir(), 'coastline_qa_chrome_profile');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const chrome = spawn(CHROME, [
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
  '--headless=new', '--no-first-run', '--no-default-browser-check',
  '--disable-gpu', '--hide-scrollbars', '--mute-audio', '--remote-allow-origins=*',
  '--window-size=1280,720', '--no-sandbox', 'about:blank'
], { stdio: 'ignore' });

let ws, nextId = 1, pending = new Map(), sessionId = null;
function send(method, params = {}, sess = sessionId) {
  const id = nextId++;
  const msg = { id, method, params }; if (sess) msg.sessionId = sess;
  ws.send(JSON.stringify(msg));
  return new Promise((res, rej) => {
    const t = setTimeout(() => { pending.delete(id); rej(new Error('TIMEOUT ' + method)); }, 120000);
    pending.set(id, { res: (v) => { clearTimeout(t); res(v); }, rej: (e) => { clearTimeout(t); rej(e); } });
  });
}
async function evalJs(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
  if (r.exceptionDetails) throw new Error('EVAL ' + JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result?.value;
}

(async () => {
  let ver = null;
  for (let i = 0; i < 80 && !ver; i++) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) ver = await r.json(); } catch (e) { }
    if (!ver) await sleep(250);
  }
  ws = new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('WS timeout')), 15000); ws.onopen = () => { clearTimeout(t); res(); }; ws.onerror = () => rej(new Error('WS error')); });
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } };
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' }, null);
  sessionId = (await send('Target.attachToTarget', { targetId, flatten: true }, null)).sessionId;
  await send('Runtime.enable'); await send('Page.enable');
  await send('Page.navigate', { url: URL_ });
  for (let i = 0; i < 120; i++) { try { if (await evalJs(`!!(window.__adv && window.__adv.G.state==='menu')`)) break; } catch (e) { } await sleep(250); }
  await evalJs(`window.requestAnimationFrame = function(){ return 0; };`);
  await sleep(100);

  // ---- 1) 机器人推演：正常模式（不无敌）+ 无敌模式 ----
  // 关键：内置 skip()+autoplay 不会处理 C1 三选一面板（G.choice 时世界暂停且不推进 runT），
  // 所以必须在外层循环里替它选掉，否则推演会永久卡在第一次三选一。
  const simAll = await evalJs(`(function(){
    function run(mapIdx, seed, god){
      var a=window.__adv,G=a.G;
      G.just={};a.enterMenu();G.just={};
      G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};
      a.setSeed(seed);a.start(0,mapIdx);G.just={};
      var choices=0,tFirstChoice=null,frames=0,maxF=Math.round(300/0.016);
      while(frames<maxF){
        if(G.state==='victory'||G.state==='defeat') break;
        if(G.choice){ a.pickUpgrade(0); choices++; if(tFirstChoice==null) tFirstChoice=+G.runT.toFixed(1); continue; }
        a.skip(0.32,{autoplay:true, god:god}); frames+=20;
      }
      var s=a.snapshot();
      return {map:mapIdx,seed:seed,god:!!god,state:s.state,runT:+G.runT.toFixed(1),hp:s.hp,coins:s.coins,kills:s.kills,
              grade:s.grade,choices:choices,tFirstChoice:tFirstChoice,
              dmgTaken:G.player?G.player.dmgTaken:-1,maxCombo:G.player?G.player.maxCombo:-1,
              bossHp:s.boss?Math.ceil(s.boss.hp):null,bossMax:s.boss?s.boss.maxHp:null,bossEnraged:s.boss?s.boss.enraged:null,
              score:s.score,meta:G.meta.coins};
    }
    var out={normal:[],god:[]};
    for(var mi=0;mi<3;mi++) for(var si=0;si<5;si++) out.normal.push(run(mi,1000+si*37,false));
    for(var mi2=0;mi2<3;mi2++) for(var si2=0;si2<3;si2++) out.god.push(run(mi2,2000+si2*11,true));
    return out;
  })()`);
  const simNormal = simAll.normal, simGod = simAll.god;
  console.log('===== 机器人推演（非无敌，300s 上限）=====');
  for (const r of simNormal) console.log(JSON.stringify(r));
  console.log('===== 机器人推演（无敌，测机制通关耗时）=====');
  for (const r of simGod) console.log(JSON.stringify(r));

  // ---- 3) Boss 出招节奏实测（正常 / 狂暴），统计 30s 内出招次数与招式分布 ----
  const cadence = await evalJs(`(function(){
    function run(enraged){
      var a=window.__adv,G=a.G;
      G.just={};a.enterMenu();G.just={};G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};
      a.setSeed(77);a.start(0,0);G.just={};a.god(true);
      a.toBoss();a.step(1);a.step(90);                  // 走完演出
      G.boss.hp=G.boss.maxHp*(enraged?0.3:1);G.boss.enraged=enraged;G.boss.shield=false;G.boss.stunT=0;
      var seen=[],last=null,wind=0,windows=[];
      var frames=Math.round(40/0.016);
      for(var f=0;f<frames;f++){
        a.step(1);
        if(G.boss.state==='windup'&&last!=='windup'){ wind++; if(G.boss.action) seen.push(G.boss.action); }
        if(G.boss.action!==last){ if(G.boss.action) windows.push({action:G.boss.action,t:+G.runT.toFixed(1)}); }
        last=G.boss.state;
      }
      var dist={}; seen.forEach(function(n){dist[n]=(dist[n]||0)+1;});
      return {enraged:enraged,windupCountIn40s:wind,actions:dist,seq:seen,t0:windows.length?windows[0].t:null};
    }
    return {normal:run(false),enraged:run(true)};
  })()`);
  console.log('===== Boss 出招节奏（40s 窗口）=====');
  console.log(JSON.stringify(cadence));

  // ---- 4) 玩家极限输出（对 Boss 桩）实测 DPS：连按 J 10s ----
  const dps = await evalJs(`(function(){
    var a=window.__adv,G=a.G;
    G.just={};a.enterMenu();G.just={};G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};
    a.setSeed(31);a.start(0,0);G.just={};a.god(true);
    a.toBoss();a.step(95);
    G.boss.state='idle';G.boss.t=600;G.boss.shield=false;G.boss.hp=1e9;G.boss.maxHp=1e9;
    a.setX(1950);var p=G.player;p.face=1;
    var hp0=G.boss.hp, hits=0, combos=0;
    for(var f=0;f<625;f++){          // 10s
      if(p.attackCd<=0&&p.attackT<=0) G.just.attack=true;
      a.step(1);
    }
    var dealt=hp0-G.boss.hp;
    return {seconds:10,dmg:Math.round(dealt),dps:+(dealt/10).toFixed(1),maxCombo:p.maxCombo,chainIdx:p.chainIdx};
  })()`);
  console.log('===== 玩家木桩 DPS（10s 连按 J）=====');
  console.log(JSON.stringify(dps));

  // ---- 5) 金币收入实测：一局完整跑完（机器人，无敌）的 coinCount 拆解 ----
  const coins = await evalJs(`(function(){
    var a=window.__adv,G=a.G,out=[];
    for(var mi=0;mi<3;mi++){
      G.just={};a.enterMenu();G.just={};G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};
      a.setSeed(555+mi);a.start(0,mi);G.just={};
      var frames=0;
      while(frames<Math.round(200/0.016)){
        if(G.state==='victory'||G.state==='defeat') break;
        if(G.choice){ a.pickUpgrade(0); continue; }
        a.skip(0.32,{autoplay:true,god:true}); frames+=20;
      }
      var s=a.snapshot();
      var chests=G.interactables.filter(function(it){return it.kind==='chest'&&it.open;}).length;
      var crates=G.interactables.filter(function(it){return it.kind==='crate'&&it.dead;}).length;
      out.push({map:mi,state:s.state,runT:+G.runT.toFixed(1),coins:s.coins,kills:s.kills,chestsOpened:chests,cratesBroken:crates,meta:G.meta.coins,coinBonus:s.coinBonus});
    }
    return out;
  })()`);
  console.log('===== 单局金币收入（机器人）=====');
  for (const r of coins) console.log(JSON.stringify(r));

  fs.writeFileSync(path.join(HERE, 'cdp_sim_result.json'), JSON.stringify({ time: new Date().toISOString(), simNormal, simGod, cadence, dps, coins }, null, 2));
  ws.close();
  try { await send('Browser.close', {}, null); } catch (e) { }
  chrome.kill();
  process.exit(0);
})().catch((e) => { console.error('SIM CRASH', e); try { chrome.kill(); } catch (e2) { } process.exit(2); });
