// 针对 README 声明的实测探针（零依赖，Chrome + CDP）
// 验证：「自动演示 skip(60,{autoplay:true}) 不开无敌能打通第一张图」（README:133）
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL_ = process.env.ADV_URL || 'http://127.0.0.1:8765/adventure.html';
const PORT = Number(process.env.CDP_PORT || 9337);
const PROFILE = path.join(os.tmpdir(), 'coastline_qa_chrome_profile_claims');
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
    const t = setTimeout(() => { pending.delete(id); rej(new Error('TIMEOUT ' + method)); }, 180000);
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

  // 声明 A：README:133 「自动演示 skip(60,{autoplay:true}) 遇三选一会自动抽一张卡继续（opt.autoPick 默认随 autoplay 开启）
  //        实测种子 3000+13i（i=0..5）共 6 局、不开无敌 6/6 在 60s 内打通第一张图（用时 26.6~34.0s，各抽 1 张卡）」
  const claimA = await evalJs(`(function(){
    var a=window.__adv,G=a.G,out=[];
    for(var si=0;si<6;si++){
      G.just={};a.enterMenu();G.just={};
      G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};
      a.setSeed(3000+si*13);a.start(0,0);G.just={};G.debug.invincible=false;
      var ret=a.skip(60,{autoplay:true});                 // 完全按 README 写法（不开无敌）
      var s=a.snapshot();
      out.push({seed:3000+si*13,state:s.state,runT:+G.runT.toFixed(1),choiceOpen:!!G.choice,
                stalled:ret&&ret.stalled,picked:ret&&ret.picked,
                hp:s.hp,kills:s.kills,coins:s.coins,choices:G.boostCount,
                bossHp:s.boss?Math.ceil(s.boss.hp):null,bossMax:s.boss?s.boss.maxHp:null,
                grade:s.grade,maxCombo:G.player?G.player.maxCombo:-1});
    }
    return out;
  })()`);
  console.log('===== 声明 A：skip(60,{autoplay:true}) 不开无敌打 map1（完全按 README 写法）=====');
  for (const r of claimA) console.log(JSON.stringify(r));
  const stuck = claimA.filter(r => r.choiceOpen || r.state === 'play').length;
  const win = claimA.filter(r => r.state === 'victory').length;
  const runMin = Math.min(...claimA.map(r => r.runT)), runMax = Math.max(...claimA.map(r => r.runT));
  const allStalledFalse = claimA.every(r => r.stalled === false && r.picked >= 1);
  console.log(`\n结论：6 次里 victory=${win}，卡住(state=play 或 choiceOpen)=${stuck}，runT 区间 ${runMin}~${runMax}s，stalled=false 且 picked≥1：${allStalledFalse}`);
  console.log(`断言：6/6 victory=${win === 6}；无卡死=${stuck === 0}；runT∈[26.6,34.0]=${runMin >= 26.6 && runMax <= 34.0}；stalled/picked=${allStalledFalse}`);

  // 声明 B：autoPick:false 时提前返回 {stalled:true}
  const claimB = await evalJs(`(function(){
    var a=window.__adv,G=a.G,out=[];
    G.just={};a.enterMenu();G.just={};G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};
    a.setSeed(3000);a.start(0,0);G.just={};a.god(true);G.player.mods={};a.openChoice();a.render();
    var hot=G.hotspots.map(function(h){return h.id;}).filter(function(x){return /^pick/.test(x);});
    var ret=a.skip(5,{autoplay:true,autoPick:false});
    out.push({stalled:ret&&ret.stalled,picked:ret&&ret.picked,choiceStill:!!G.choice,hot:hot,runT:+G.runT.toFixed(1)});
    return out[0];
  })()`);
  console.log('===== 声明 B：skip(5,{autoplay:true,autoPick:false}) 遇三选一 =====');
  console.log(JSON.stringify(claimB));
  console.log(`断言：stalled=true=${claimB.stalled === true}；picked=0=${claimB.picked === 0}；G.choice 仍在=${claimB.choiceStill === true}`);

  // 补充：允许脚本替它选卡后（同一批种子、同样 60s 预算），再看能否打通
  const claimA2 = await evalJs(`(function(){
    var a=window.__adv,G=a.G,out=[];
    for(var si=0;si<6;si++){
      G.just={};a.enterMenu();G.just={};
      G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};
      a.setSeed(3000+si*13);a.start(0,0);G.just={};G.debug.invincible=false;
      var used=0;
      while(used<60){
        if(G.choice){ a.pickUpgrade(0); continue; }
        if(G.state==='victory'||G.state==='defeat') break;
        a.skip(0.32,{autoplay:true}); used+=0.32;
      }
      var s=a.snapshot();
      out.push({seed:3000+si*13,state:s.state,runT:+G.runT.toFixed(1),hp:s.hp,coins:s.coins,grade:s.grade,
                bossHp:s.boss?Math.ceil(s.boss.hp):null,bossMax:s.boss?s.boss.maxHp:null,dmgTaken:G.player?G.player.dmgTaken:-1});
    }
    return out;
  })()`);
  console.log('===== 对照：同一批种子，脚本替它选卡后（60s 预算）=====');
  for (const r of claimA2) console.log(JSON.stringify(r));

  // 对照 C：同一批种子，skip(60,{autoplay:true,god:true}) —— 用来归因 README 的「26.6~34.0s」
  const claimC = await evalJs(`(function(){
    var a=window.__adv,G=a.G,out=[];
    for(var si=0;si<6;si++){
      G.just={};a.enterMenu();G.just={};
      G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:false};
      a.setSeed(3000+si*13);a.start(0,0);G.just={};G.debug.invincible=false;
      var ret=a.skip(60,{autoplay:true,god:true});
      var s=a.snapshot();
      out.push({seed:3000+si*13,state:s.state,runT:+G.runT.toFixed(1),hp:s.hp,coins:s.coins,grade:s.grade,
                bossHp:s.boss?Math.ceil(s.boss.hp):null,maxCombo:G.player?G.player.maxCombo:-1,
                stalled:ret&&ret.stalled,picked:ret&&ret.picked,dmgTaken:G.player?G.player.dmgTaken:-1});
    }
    G.debug.invincible=false;
    return out;
  })()`);
  console.log('===== 对照 C：skip(60,{autoplay:true,god:true})（归因 README 的 6/6 与 26.6~34.0s）=====');
  for (const r of claimC) console.log(JSON.stringify(r));
  const winC = claimC.filter(r => r.state === 'victory').length;
  console.log(`对照 C 结论：victory=${winC}/6，runT 区间 ${Math.min(...claimC.map(r => r.runT))}~${Math.max(...claimC.map(r => r.runT))}s，picked=${claimC.map(r => r.picked).join(',')}`);
  // claimB 结束时已恢复 invincible=false，但为稳妥显式归零，避免污染再次运行
  await evalJs(`(function(){ window.__adv.G.debug.invincible=false; window.__adv.G.just={}; })()`);

  fs.writeFileSync(path.join(HERE, 'cdp_claim_result.json'), JSON.stringify({
    time: new Date().toISOString(),
    verdict: { total: 6, victory: win, stuck, runMin, runMax, allStalledFalse, claimB,
               claimC: { victory: winC, runMin: Math.min(...claimC.map(r => r.runT)), runMax: Math.max(...claimC.map(r => r.runT)) } },
    claimA, claimB, claimA2, claimC
  }, null, 2));
  ws.close();
  try { await send('Browser.close', {}, null); } catch (e) { }
  chrome.kill();
  process.exit(0);
})().catch((e) => { console.error('CLAIM PROBE CRASH', e); try { chrome.kill(); } catch (e2) { } process.exit(2); });
