// 音频 P0 落盘验收探针（零外部依赖）：本机 Chrome + raw CDP(WebSocket) 直连，不依赖 Playwright。
// 用途：对 adventure.html 实跑 P0 补丁的 CDP 断言（对应 p0_patch_spec.md §5 的 V1–V15），
//       以及（PROBE_MODE=single）对重打包后的单文件版 海岸疾跑冒险版.html 做加载冒烟。
// 只读仓库：仅向 production/polish/audio/ 写结果 JSON（不改 src / 不改产物）。
//
// 用法：
//   node production/polish/audio/audio_verify_probe.mjs                     → 开发版 adventure.html 音频断言
//   PROBE_MODE=single node production/polish/audio/audio_verify_probe.mjs  → 单文件版加载冒烟
// 环境变量：ADV_URL（默认 http://127.0.0.1:8765/adventure.html）、CDP_PORT（默认 9334）、
//           CHROME_PATH（默认 C:/Program Files/Google/Chrome/Application/chrome.exe）
//
// 说明：
//  - 静态服务：若 127.0.0.1:8765 已有服务（QA 的 serve_tuned.py）则复用；否则探针自起一个 Node 静态服务（仓库根）。
//  - Chrome 用独立 profile（os.tmpdir()/coastline_audio_verify_profile），不污染 QA 的基线 profile（M 键会写 localStorage.muted）。
//  - 注入脚本只拦 WebAudio 原型工厂与 connect（不改源文件）：统计 osc/noise/comp/bufSec、记录每个振荡器首个
//    frequency.setValueAtTime 值（f0 指纹）、把直达 destination 的输出改挂一个 AnalyserNode 采样峰值 maxPeak（约 16ms 一次）。
//  - 页面 rAF 冻结后全部用 __adv.step / __adv.skip 确定性驱动；maxPeak 场景需真实等待音频渲染（见各处 sleep）。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const MODE = process.env.PROBE_MODE === 'single' ? 'single' : 'audio';
const HTTP_PORT = 8765;
const SINGLE_FILE = '海岸疾跑冒险版.html';
const URL_ = process.env.ADV_URL || (MODE === 'single'
  ? `http://127.0.0.1:${HTTP_PORT}/${encodeURIComponent(SINGLE_FILE)}`
  : `http://127.0.0.1:${HTTP_PORT}/adventure.html`);
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = Number(process.env.CDP_PORT || 9334);
const PROFILE = path.join(os.tmpdir(), 'coastline_audio_verify_profile');
const OUT_JSON = path.join(HERE, MODE === 'single' ? 'single_smoke_result.json' : 'audio_verify_result.json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- 注入脚本（页面脚本执行前）----------
// 相对 p0_patch_spec.md §5.1 追加：__alog.ac（拿到 AudioContext 看 state/currentTime）、
// __alog.master / cfg（connect 时识别 masterGain→DynamicsCompressorNode，校验 0.85 与 −16dB/8:1/3ms/120ms/knee12）。
const INJECT = `(() => {
  window.__alog = { osc: 0, noise: 0, comp: 0, bufSec: 0, f0: [], maxPeak: 0, ac: null, master: null, cfg: null, errs: [] };
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  const P = AC.prototype;
  const cOsc = P.createOscillator, cBufSrc = P.createBufferSource, cComp = P.createDynamicsCompressor, cBuf = P.createBuffer;
  P.createOscillator = function () {
    const o = cOsc.call(this); window.__alog.osc++; window.__alog.ac = this;
    const s = o.frequency.setValueAtTime.bind(o.frequency);
    o.frequency.setValueAtTime = function (v, t) { window.__alog.f0.push(Math.round(v)); return s(v, t); };
    return o;
  };
  P.createBufferSource = function () { window.__alog.noise++; window.__alog.ac = this; return cBufSrc.call(this); };
  P.createDynamicsCompressor = function () { window.__alog.comp++; window.__alog.ac = this; return cComp.call(this); };
  P.createBuffer = function (ch, len, sr) { window.__alog.bufSec = Math.max(window.__alog.bufSec, len / sr); window.__alog.ac = this; return cBuf.apply(this, arguments); };
  const oc = AudioNode.prototype.connect;
  let an = null;
  AudioNode.prototype.connect = function (dest) {
    try {
      if (window.DynamicsCompressorNode && dest instanceof DynamicsCompressorNode) {
        window.__alog.master = this; window.__alog.compNode = dest;
        window.__alog.cfg = { threshold: dest.threshold.value, knee: dest.knee.value, ratio: dest.ratio.value, attack: dest.attack.value, release: dest.release.value };
      }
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
    } catch (e) { window.__alog.errs.push(String(e)); }
    return oc.apply(this, arguments);
  };
})();`;

// ---------- 自起静态服务（若 8765 未就绪）----------
function startStatic(root, port) {
  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
  const ROOT_N = path.resolve(root);
  const srv = http.createServer((req, res) => {
    try {
      const u = new URL(req.url, 'http://127.0.0.1');
      let rel = decodeURIComponent(u.pathname);
      if (rel === '/') rel = '/adventure.html';
      const fp = path.resolve(path.join(ROOT_N, rel));
      if (!fp.startsWith(ROOT_N)) { res.writeHead(403); res.end(); return; }
      fs.stat(fp, (err, st) => {
        if (err || !st.isFile()) { res.writeHead(404); res.end('404'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-store' });
        if (req.method === 'HEAD') { res.end(); return; }
        fs.createReadStream(fp).pipe(res);
      });
    } catch (e) { try { res.writeHead(500); res.end('500'); } catch (e2) { } }
  });
  return new Promise((resolve, reject) => { srv.once('error', reject); srv.listen(port, '127.0.0.1', () => resolve(srv)); });
}
async function ensureServer() {
  try { const r = await fetch(`http://127.0.0.1:${HTTP_PORT}/adventure.html`, { method: 'HEAD' }); if (r.ok) return { reused: true, srv: null }; } catch (e) { }
  const srv = await startStatic(ROOT, HTTP_PORT);
  return { reused: false, srv };
}

// ---------- 结果记录 ----------
const results = [];
function check(id, name, pass, detail) {
  results.push({ id, name, pass: !!pass, detail: detail === undefined ? null : detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${name} :: ${JSON.stringify(detail).slice(0, 420)}`);
}

// ---------- CDP 客户端 ----------
const chrome = spawn(CHROME, [
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${PROFILE}`,
  '--headless=new', '--no-first-run', '--no-default-browser-check',
  '--disable-gpu', '--hide-scrollbars', '--mute-audio',
  '--autoplay-policy=no-user-gesture-required', '--remote-allow-origins=*',
  '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
  '--window-size=1280,720', '--no-sandbox', 'about:blank'
], { stdio: 'ignore' });

let ws, nextId = 1, sessionId = null;
const pending = new Map();
const consoleErrors = [], consoleWarns = [], pageErrors = [], failedRequests = [];

async function waitPort() {
  for (let i = 0; i < 100; i++) {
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
    pending.set(id, { res: (v) => { clearTimeout(t); res(v); }, rej: (e) => { clearTimeout(t); rej(e); } });
  });
}
async function ev(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: false, userGesture: true });
  if (r.exceptionDetails) throw new Error('EVAL: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text) + ' :: ' + expr.slice(0, 160));
  return r.result ? r.result.value : undefined;
}

// ---------- 主流程 ----------
let srvHandle = null;
(async () => {
  const srvInfo = await ensureServer(); srvHandle = srvInfo.srv;
  console.log(`[probe] mode=${MODE} url=${URL_} server=${srvInfo.reused ? 'reused(8765)' : 'self'}`);

  const ver = await waitPort();
  ws = new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('WS 连接超时')), 15000);
    ws.onopen = () => { clearTimeout(t); res(); };
    ws.onerror = (e) => { clearTimeout(t); rej(new Error('WS 连接失败: ' + (e.message || e.type))); };
  });
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id); pending.delete(m.id);
      m.error ? p.rej(new Error(m.error.message)) : p.res(m.result);
      return;
    }
    if (m.method === 'Runtime.consoleAPICalled') {
      const txt = m.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
      if (m.params.type === 'error') consoleErrors.push(txt);
      else if (m.params.type === 'warning') consoleWarns.push(txt);
    }
    if (m.method === 'Runtime.exceptionThrown') {
      pageErrors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    }
    if (m.method === 'Network.loadingFailed') failedRequests.push(m.params.errorText + ' ' + (m.params.requestId || ''));
  };

  const { targetId } = await send('Target.createTarget', { url: 'about:blank' }, null);
  const att = await send('Target.attachToTarget', { targetId, flatten: true }, null);
  sessionId = att.sessionId;
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: INJECT });
  await send('Page.navigate', { url: URL_ });

  // ---- 启动进入 menu ----
  let booted = false;
  for (let i = 0; i < 140; i++) {
    try { booted = await ev(`!!(window.__adv && window.__adv.G && window.__adv.G.state === 'menu')`); } catch (e) { }
    if (booted) break;
    await sleep(250);
  }
  check('A0', '页面加载进入 menu（真实 rAF 主循环）', booted, { consoleErrors: consoleErrors.length, pageErrors: pageErrors.slice(0, 2) });
  if (!booted) throw new Error('未能进入 menu，探针中止');

  // 冻结 rAF → 改为确定性 step/render
  await ev(`window.requestAnimationFrame = function(){ return 0; };`);
  await sleep(120);

  const boot = await ev(`(function(){var a=window.__adv,G=a.G;return {state:G.state,fails:G.loadFails.length,imgs:Object.keys(a.IMG).length,total:G.total,keys:a.assetKeys().length,muted:G.muted};})()`);
  check('A0b', '素材零失败 + 150 图（IMG 键 = 150）', boot.fails === 0 && boot.imgs === 150, boot);

  if (MODE === 'single') {
    // ======== 单文件版冒烟：menu 0 报错、150 图 0 失败、无外链 script、音频链可用 ========
    const ext = await ev(`({srcScripts: document.querySelectorAll('script[src]').length, links: document.querySelectorAll('link[rel="stylesheet"]').length, alog: !!window.__alog})`);
    check('S1', '单文件版：无外链 script / 无外链样式（内联）', ext.srcScripts === 0 && ext.links === 0, ext);
    const warm = await ev(`(function(){var a=window.__adv,G=a.G;G.just={};a.start(0,0);G.just={};G.just.up=true;a.step(2);a.start(0,0);G.just={};G.just.down=true;a.step(2);return {state:G.state};})()`);
    await sleep(500);
    const au = await ev(`({osc:__alog.osc,noise:__alog.noise,comp:__alog.comp,bufSec:__alog.bufSec,acState:__alog.ac&&__alog.ac.state,acTime:__alog.ac&&+__alog.ac.currentTime.toFixed(3),masterGain:__alog.master?+__alog.master.gain.value.toFixed(3):null,cfg:__alog.cfg})`);
    check('S2', '单文件版：音频总线 + 压缩器 + NOISE 1.6s 可用', au.comp >= 1 && au.osc > 0 && au.bufSec >= 1.5 && au.masterGain === 0.85, au);
    const auOk = await ev(`(function(){var a=window.__adv,G=a.G;G.just={};a.step(20);return {state:G.state,fails:G.loadFails.length};})()`);
    check('S3', '单文件版：进入游玩 20 帧无异常', auOk.state === 'play' && auOk.fails === 0, auOk);
    finish(ver);
    return;
  }

  // ============ 音频断言（开发版 adventure.html）============

  // ---- V2 静态（只读 src 文本）----
  const srcTxt = fs.readFileSync(path.join(ROOT, 'src', 'adventure.js'), 'utf8');
  const cnt = (re) => (srcTxt.match(re) || []).length;
  const stat = {
    caseN: cnt(/case '/g),
    bareBoss: cnt(/sfx\('boss'\)/g),
    teleSfx: cnt(/TELE_SFX\[name\]/g),
    connectDest: cnt(/connect\(ac\.destination\)/g),
    syncMuteBus: cnt(/syncMuteBus\(\)/g),
    ensureBusCalls: cnt(/ensureBus\(ac\)/g)
  };
  check('V2', '静态：connect(ac.destination) 仅 1（ensureBus）；case 42 / 裸 sfx(boss) 0 / TELE_SFX 2 / syncMuteBus 3',
    stat.connectDest === 1 && stat.caseN === 42 && stat.bareBoss === 0 && stat.teleSfx === 2 && stat.syncMuteBus === 3, stat);

  // ---- 预热：第一发声 → 建总线/压缩器/NOISE ----
  await ev(`(function(){var a=window.__adv,G=a.G;G.just={};a.start(0,0);G.just={};G.just.up=true;a.step(2);a.start(0,0);G.just={};G.just.down=true;a.step(2);return 1;})()`);
  await sleep(450);
  let acState = await ev(`(__alog.ac && __alog.ac.state) || null`);
  if (acState && acState !== 'running') {
    await ev(`__alog.ac.resume()`);
    await sleep(500);
    acState = await ev(`__alog.ac.state`);
  }
  const v1 = await ev(`({osc:__alog.osc,noise:__alog.noise,comp:__alog.comp,bufSec:__alog.bufSec,acState:__alog.ac&&__alog.ac.state,acTime:__alog.ac&&+__alog.ac.currentTime.toFixed(3),masterGain:__alog.master?+__alog.master.gain.value.toFixed(3):null,cfg:__alog.cfg,errs:__alog.errs})`);
  check('V1', '总线存在：comp≥1 且 osc>0', v1.comp >= 1 && v1.osc > 0, v1);
  check('V1b', '链路参数：master=0.85，压缩器 threshold=-16 / knee=12 / ratio=8 / attack=3ms / release=120ms',
    v1.masterGain === 0.85 && !!v1.cfg && v1.cfg.threshold === -16 && v1.cfg.knee === 12 && v1.cfg.ratio === 8 && Math.abs(v1.cfg.attack - 0.003) < 1e-6 && Math.abs(v1.cfg.release - 0.12) < 1e-6, v1.cfg);
  check('V4', 'NOISE 缓冲 ≥ 1.5s（0.6s → 1.6s）', v1.bufSec >= 1.5, { bufSec: v1.bufSec });

  // ---- V3a 大招清场（最坏叠加①）：先 autoplay 25s 混音，再重置峰值做一次大招清场 ----
  const pre3a = await ev(`(function(){var a=window.__adv,G=a.G;G.train=false;G.just={};a.start(2,0);G.just={};a.god(true);var r=a.skip(25,{autoplay:true,god:true});return {stalled:r.stalled,picked:r.picked,state:G.state,kills:G.kills,runT:+G.runT.toFixed(1)};})()`);
  await sleep(1500);
  const s3a = await ev(`(function(){var a=window.__adv,G=a.G;__alog.maxPeak=0;__alog.f0=[];a.start(2,0);G.just={};a.god(true);a.setX(720);a.gauge(100);G.just={};G.just.ult=true;a.step(1);a.step(45);return {kills:G.kills,state:G.state,nf0:__alog.f0.length,f0:__alog.f0.slice(0,18)};})()`);
  await sleep(1500);
  const pk3a = await ev(`+__alog.maxPeak.toFixed(4)`);
  check('V3a', '大招清场叠加：maxPeak ≤ 0.95', pk3a <= 0.95, { maxPeak: pk3a, pre: pre3a, scene: s3a });

  // ---- V3b 三桶同帧（最坏叠加②，构造：map1 三桶聚到一次普攻范围）----
  const s3b = await ev(`(function(){var a=window.__adv,G=a.G;G.just={};a.start(2,0);G.just={};a.god(true);
    var bars=G.interactables.filter(function(it){return it.kind==='barrel';});
    for(var i=1;i<bars.length;i++){bars[i].x=bars[0].x+i*24;bars[i].y=bars[0].y;}
    var p=G.player;a.setX(bars[0].x-16);G.just={};p.face=1;p.vx=0;p.attackCd=0;p.attackT=0;p.rolling=false;p.chainT=0;p.chainIdx=0;p.skillT=0;p.ultT=0;p.airAtk=false;
    __alog.maxPeak=0;__alog.f0=[];G.just.attack=true;a.step(20);
    return {barrels:bars.length,deadBars:bars.filter(function(b){return b.dead;}).length,f0:__alog.f0.slice(0,24)};})()`);
  await sleep(1400);
  const pk3b = await ev(`+__alog.maxPeak.toFixed(4)`);
  check('V3b', '三桶同帧爆炸：3 桶全爆 且 maxPeak ≤ 0.95', s3b.deadBars === 3 && pk3b <= 0.95, { maxPeak: pk3b, ...s3b });

  // ---- V3c 狂暴 4 陨石同帧砸地（最坏叠加③：真实出招路径）----
  await ev(`(function(){var a=window.__adv,G=a.G;G.train=false;G.just={};a.start(0,0);G.just={};a.god(true);a.toBoss();a.step(90);return {awake:G.boss.awake,state:G.boss.state};})()`);
  await sleep(400);
  const s3c = await ev(`(function(){var a=window.__adv,G=a.G;__alog.f0=[];G.boss.hp=Math.floor(G.boss.maxHp*0.4)+1;a.hitBoss(10);
    __alog.maxPeak=0;__alog.f0=[];a.forceAttack('meteor');a.step(180);
    var n1400=0,n120=0;for(var i=0;i<__alog.f0.length;i++){if(__alog.f0[i]===1400)n1400++;if(__alog.f0[i]===120)n120++;}
    return {enraged:G.boss.enraged,hp:G.boss.hp,maxHp:G.boss.maxHp,n1400:n1400,nExplode:n120,meteors:G.meteors.length};})()`);
  await sleep(1700);
  const pk3c = await ev(`+__alog.maxPeak.toFixed(4)`);
  check('V3c', '狂暴 4 陨石同帧砸地：maxPeak ≤ 0.95 且 1400 出现', s3c.enraged === true && s3c.n1400 >= 1 && pk3c <= 0.95, { maxPeak: pk3c, ...s3c });

  // ---- V5a 六招前摇（真实生产路径①：练习房 forceTrainAttack → sfx(TELE_SFX[name])；两只 Boss 合起来覆盖 6 招）----
  const TEXP = { meteor: 560, wave: 170, summon: 320, barrage: 1200, sweep: 340, shield: 620 };
  const trainRows = [];
  const TM = [{ mi: 0, boss: 'magma', exp: [560, 170, 320, 170, 170, 320] }, { mi: 1, boss: 'void', exp: [1200, 1200, 620, 1200, 340, 620] }];
  for (const tm of TM) {
    const st = await ev(`(function(){var a=window.__adv,G=a.G;G.train=false;G.just={};a.startTrain(0,${tm.mi});G.just={};return {boss:G.boss.id,train:G.train};})()`);
    for (let i = 0; i < 6; i++) {
      await sleep(220);   // 跨过墙钟 150ms 节流窗口，每次都是干净一发
      const row = await ev(`(function(){var a=window.__adv,G=a.G;__alog.f0=[];a.trainAttack(${i});return {i:${i},action:G.boss.action,f0:__alog.f0[0]};})()`);
      trainRows.push({ boss: st.boss, exp: tm.exp[i], ...row });
    }
  }
  const trainOk = trainRows.length === 12 && trainRows.every((r) => r.f0 === r.exp);
  check('V5a', '六招前摇（练习房真实路径，2 Boss × 6 键）：f0 依次 [560,170,320,170,170,320] / [1200,1200,620,1200,340,620]',
    trainOk && trainRows.map((r) => r.f0).filter((v, i, a) => a.indexOf(v) === i).length === 6, trainRows);

  // ---- V5b 六招前摇（真实生产路径②：updateBoss 自然循环 → startBossAttack → sfx(TELE_SFX[name])）----
  // 每轮前后 busy-wait 170ms：跨过 A-12 墙钟节流窗口（tele_* 最大 150ms），保证每招都能被听见；固定种子 → 出招序列可复现。
  const natural = {};
  for (const [mi, name] of [[0, 'magma'], [1, 'void']]) {
    natural[name] = await ev(`(function(){var a=window.__adv,G=a.G;G.train=false;G.just={};a.setSeed(20261226);a.start(0,${mi});G.just={};a.god(true);a.toBoss();a.step(90);
      G.mobs.length=0;G.orbs.length=0;   // 隔离：只测 Boss 出招路径，避免邻近小怪 mob_warn/出弹 混入 f0[0]
      var seen={},mism=[],picks=0;
      for(var k=0;k<44;k++){
        var tw=performance.now();while(performance.now()-tw<170){}
        G.boss.state='idle';G.boss.t=0.0001;G.just={};__alog.f0=[];a.step(1);
        var act=G.boss.action;
        if(G.boss.state==='windup'&&act){picks++;var f=__alog.f0.length?__alog.f0[0]:null;
          if(f==null)mism.push(act+':empty');else if(seen[act]==null)seen[act]=f;else if(seen[act]!==f)mism.push(act+':'+f);}
      }
      return {boss:G.boss.id,seen:seen,mism:mism,picks:picks,cycle:G.boss.cycle};})()`);
  }
  await ev(`(function(){var G=window.__adv.G;G.seedFixed=false;G.train=false;return 1;})()`);
  {
    const all = { ...natural.magma.seen, ...natural.void.seen };
    const acts = Object.keys(all);
    const mism = [...natural.magma.mism, ...natural.void.mism];
    const ok = mism.length === 0 && acts.length === 6 && acts.every((k) => all[k] === TEXP[k]);
    check('V5b', '六招前摇（自然循环真实路径，固定种子）：两 Boss 共观察到 6 种招式，f0 = [560,170,320,1200,340,620]，无兜底 90', ok, natural);
  }

  // ---- V6 狂暴（enrage 70）----
  await ev(`(function(){var a=window.__adv,G=a.G;G.train=false;G.just={};a.start(0,0);G.just={};a.god(true);G.mobs.length=0;G.orbs.length=0;a.toBoss();a.step(90);return {boss:G.boss.id,awake:G.boss.awake,state:G.boss.state,hp:G.boss.hp,maxHp:G.boss.maxHp};})()`);
  await sleep(400);
  const v6 = await ev(`(function(){var a=window.__adv,G=a.G;__alog.f0=[];G.boss.hp=Math.floor(G.boss.maxHp*0.4)+1;a.hitBoss(10);return {enraged:G.boss.enraged,hp:G.boss.hp,maxHp:G.boss.maxHp,f0:__alog.f0.slice(0,20)};})()`);
  check('V6', '狂暴：enraged=true 且 f0 含 70（enrage）', v6.enraged === true && v6.f0.indexOf(70) >= 0, v6);

  // ---- V7/V8 破绽开/合（880 / 840）与陨石落点音（1400），承 V6（已狂暴）----
  const v7a = await ev(`(function(){var a=window.__adv,G=a.G;__alog.f0=[];a.forceAttack('meteor');a.step(70);return {state:G.boss.state,f0:__alog.f0.slice(0,40)};})()`);
  const v7b = await ev(`(function(){var a=window.__adv,G=a.G;__alog.f0=[];a.step(40);return {state:G.boss.state,f0:__alog.f0.slice(0,40)};})()`);
  {
    const fA = v7a.f0, fB = v7b.f0, all = fA.concat(fB);
    const hasVuln = fA.indexOf(880) >= 0 || fB.indexOf(880) >= 0;
    const hasEnd = all.indexOf(840) >= 0;
    check('V7', '破绽：f0 含 880（vuln），随后含 840（vuln_end）', hasVuln && hasEnd, { phase1: fA, phase2: fB });
    check('V8', '陨石落点音：forceAttack(meteor) 后 f0 含 1400（meteor_warn）', all.indexOf(1400) >= 0, { phase1: fA, phase2: fB });
  }

  // ---- V9 冲击波 / 紫弧斩生成（110 / 430）----
  await sleep(170);
  const v9w = await ev(`(function(){var a=window.__adv,G=a.G;__alog.f0=[];a.forceAttack('wave');a.step(70);return {f0:__alog.f0.slice(0,40),waves:G.waves.length};})()`);
  await sleep(170);
  const v9s = await ev(`(function(){var a=window.__adv,G=a.G;__alog.f0=[];a.forceAttack('sweep');a.step(70);return {f0:__alog.f0.slice(0,40),waves:G.waves.length};})()`);
  check('V9', '冲击波/紫弧斩生成：wave f0 含 110（wave_fire）；sweep f0 含 430（sweep_fire）',
    v9w.f0.indexOf(110) >= 0 && v9s.f0.indexOf(430) >= 0, { wave: v9w, sweep: v9s });

  // ---- V10 弹幕出弹合声（700 出现 ≤2 次：60ms 墙钟节流把同帧两发合 1）----
  await sleep(170);
  const v10 = await ev(`(function(){var a=window.__adv,G=a.G;__alog.f0=[];a.forceAttack('barrage');a.step(70);var n=0;for(var i=0;i<__alog.f0.length;i++)if(__alog.f0[i]===700)n++;return {n700:n,f0:__alog.f0.slice(0,40),orbs:G.orbs.length};})()`);
  check('V10', '弹幕出弹：f0 含 700 且 700 出现 ≤2 次（节流合声）', v10.n700 >= 1 && v10.n700 <= 2, v10);

  // ---- V11 小怪前摇（900 mob_warn）----
  await sleep(170);
  const v11 = await ev(`(function(){var a=window.__adv,G=a.G;G.train=false;G.just={};a.start(0,0);G.just={};a.god(true);
    var ms=G.mobs.filter(function(q){return q.kind==='wolf'&&!q.dead;});
    if(!ms.length)return {ok:false,kinds:G.mobs.map(function(q){return q.kind;})};
    var m=ms[0];a.setX(m.x+90);G.just={};__alog.f0=[];a.step(60);
    return {ok:true,wolfX:Math.round(m.x),px:Math.round(G.player.x),state:m.state,f0:__alog.f0.slice(0,30)};})()`);
  check('V11', '小怪前摇：f0 含 900（mob_warn）', v11.ok === true && v11.f0.indexOf(900) >= 0, v11);

  // ---- V12 岩甲兵抛石（210 rock_toss）----
  await sleep(170);
  const v12 = await ev(`(function(){var a=window.__adv,G=a.G;G.train=false;G.just={};a.start(0,2);G.just={};a.god(true);
    var ms=G.mobs.filter(function(q){return q.kind==='golem'&&!q.dead;});
    if(!ms.length)return {ok:false,kinds:G.mobs.map(function(q){return q.kind;})};
    var m=ms[0];m.affix=null;m.shieldCharge=0;m.state='idle';m.stateT=0;a.setX(m.x+100);G.just={};__alog.f0=[];a.step(90);
    return {ok:true,golemX:Math.round(m.x),px:Math.round(G.player.x),rocks:G.rocks.length,f0:__alog.f0.slice(0,40)};})()`);
  check('V12', '岩甲兵抛石：f0 含 210（rock_toss）', v12.ok === true && v12.f0.indexOf(210) >= 0, v12);

  // ---- V13 自爆精英倒计时（220 elite + 1300/1500/1750/1900 boom_tick 一次排程 4 声）----
  await sleep(170);
  const v13 = await ev(`(function(){var a=window.__adv,G=a.G;G.train=false;G.just={};a.start(0,2);G.just={};a.god(true);
    var ms=G.mobs.filter(function(q){return !q.dead&&!q.def.fly;});
    if(!ms.length)return {ok:false};
    var m=ms[0];m.affix='volatile';m.shieldCharge=0;m.hp=1;m.state='idle';m.stateT=0;m.flung=0;m.x=G.player.x+80;m.homeX=m.x;
    var p=G.player;p.face=1;p.vx=0;p.rolling=false;p.attackCd=0;p.attackT=0;p.chainT=0;p.chainIdx=0;p.skillT=0;p.ultT=0;
    G.kills=0;G.boostCount=0;G.choice=null;G.hitstop=0;G.just={};__alog.f0=[];G.just.attack=true;a.step(14);
    return {ok:true,kind:m.kind,mstate:m.state,boomT:m.boomT,hp:m.hp,f0:__alog.f0.slice(0,40)};})()`);
  {
    const f = v13.f0 || [];
    const need = [220, 1300, 1500, 1750, 1900];
    check('V13', '自爆精英：f0 含 220（elite）且含 1300/1500/1750/1900（boom_tick 四滴答）', v13.ok === true && need.every((v) => f.indexOf(v) >= 0), v13);
  }

  // ---- V14 落地（190 恰 1 次）----
  await sleep(170);
  const v14 = await ev(`(function(){var a=window.__adv,G=a.G;G.train=false;G.just={};a.start(0,0);G.just={};a.god(true);a.setX(550);
    var p=G.player;p.grapple=null;p.rolling=false;p.dropT=0;p.skillT=0;p.ultT=0;p.y=200;p.vy=0;p.onGround=false;p.onPlat=null;p.jumps=1;p.coyoteT=0;
    __alog.f0=[];a.step(60);
    var n=0;for(var i=0;i<__alog.f0.length;i++)if(__alog.f0[i]===190)n++;
    return {n190:n,onGround:p.onGround,py:Math.round(p.y),y0:p.groundY,f0:__alog.f0.slice(0,20)};})()`);
  check('V14', '落地：f0 中 190（land）恰好 1 次且已着地', v14.n190 === 1 && v14.onGround === true, v14);

  // ---- V15 静音即止 + 静音总线即时压 0 + 取消静音确认音（真实键盘路径 KeyM）----
  await sleep(200);
  const v15 = await ev(`(function(){var a=window.__adv,G=a.G;G.train=false;G.just={};a.start(0,0);G.just={};a.step(2);
    var o0=__alog.osc;G.just={};G.just.up=true;a.step(3);var o1=__alog.osc;var jumpedOn=!G.player.onGround&&G.muted===false;
    G.just={};a.start(0,0);G.just={};a.step(2);
    window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyM'}));
    var m0=G.muted,mg0=__alog.master?+__alog.master.gain.value.toFixed(3):null;
    var oA=__alog.osc;G.just={};G.just.up=true;a.step(3);var oB=__alog.osc;var jumpedMuted=!G.player.onGround;
    __alog.f0=[];window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyM'}));
    var m1=G.muted,mg1=__alog.master?+__alog.master.gain.value.toFixed(3):null;
    var oC=__alog.osc;var lastF=__alog.f0.length?__alog.f0[__alog.f0.length-1]:null;
    return {unmutedJumpDelta:o1-o0,jumpedOn:jumpedOn,muted0:m0,mg0:mg0,jumpedMuted:jumpedMuted,deltaMuted:oB-oA,muted1:m1,mg1:mg1,deltaUnmute:oC-oB,lastF0:lastF,osc:__alog.osc};})()`);
  check('V15', '静音：真 M 键 → muted=true & masterGain=0；静音中跳跃 osc 增量=0；再按 M → muted=false & masterGain=0.85 & ui_on(660) 发声',
    v15.muted0 === true && v15.mg0 === 0 && v15.jumpedMuted === true && v15.deltaMuted === 0 &&
    v15.muted1 === false && v15.mg1 === 0.85 && v15.deltaUnmute >= 1 && v15.lastF0 === 660, v15);

  // ---- 收尾：console/page error 必须为 0 ----
  await sleep(300);
  check('V0', '全程无 console error / 无未捕获异常 / 无网络失败', consoleErrors.length === 0 && pageErrors.length === 0 && failedRequests.length === 0,
    { consoleErrors: consoleErrors.slice(0, 5), pageErrors: pageErrors.slice(0, 5), failedRequests: failedRequests.slice(0, 5), consoleWarns: consoleWarns.slice(0, 3) });

  finish(ver);
})().catch(async (e) => {
  console.error('PROBE CRASH', e);
  try { ws && ws.close(); } catch (e2) { }
  try { chrome.kill(); } catch (e2) { }
  try { srvHandle && srvHandle.close(); } catch (e2) { }
  process.exit(2);
});

function finish(ver) {
  const summary = {
    mode: MODE, url: URL_, chrome: ver.Browser, time: new Date().toISOString(),
    total: results.length, pass: results.filter((r) => r.pass).length, fail: results.filter((r) => !r.pass).length,
    results, consoleErrors, pageErrors, failedRequests
  };
  fs.writeFileSync(OUT_JSON, JSON.stringify(summary, null, 2));
  console.log(`\n===== [${MODE}] total=${summary.total} pass=${summary.pass} fail=${summary.fail} consoleErrors=${consoleErrors.length} pageErrors=${pageErrors.length} =====`);
  console.log('result ->', OUT_JSON);
  try { ws.close(); } catch (e) { }
  try { send('Browser.close', {}, null).catch(() => { }); } catch (e) { }
  setTimeout(() => { try { chrome.kill(); } catch (e) { } try { srvHandle && srvHandle.close(); } catch (e) { } process.exit(summary.fail === 0 ? 0 : 1); }, 300);
}
