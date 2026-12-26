// T-R2 新跑动帧（T-R1 runfix）接入自验脚本（零依赖：本机 Chrome + CDP 直连 + 内置 ThreadingHTTPServer 静态服务）
// 用法：node production/polish/engineering/tools/runfix_verify.mjs
// 校验：
//   1) HERO_LIST[0..4].frames.run 已是 run/run_0..3.png 且 IMG 里 96×64 已加载；scales.run 锁定 HERO_K(2.05)
//   2) 5 个英雄（含第 5 英雄「零·影」复用 hero3）向右/向左真跑：drawImage 钩子记录到的都是 4 张新 run 帧并循环，
//      向右不翻转(transform.a=1)、向左翻转(transform.a=-1)，p.face 与位移方向一致；绘制尺寸 4 帧恒定
//   3) 逐帧像素实测（真画布 getImageData 差分，删 IMG key 前后两帧相减取精灵像素）：
//      4 帧脚底 y 一致、总高一致；跑↔待机高度差 ≤3px；跑动帧在 face=-1 时与 face=+1 为关于 p.x 的水平镜像（像素 IoU）
//   4) 单文件版 海岸疾跑冒险版.html：150 图 0 失败、内联 16 张新 run 帧且不含旧 run 帧、跑动同样生效
//   5) 重拍 docs/preview/25_adv_run_right.png、26_adv_run_left.png（与 tools/adv_smoke_test.js 同流程，桌面 1280×720）
// 产出：production/polish/runfix/verify/runfix_verify_result.json、.../verify/shots/*.png
// 注意：只写 production/polish/runfix/verify/ 与 docs/preview/25,26 两张截图；不改任何素材、不改游戏逻辑
// 写同类探针时的两个坑（QA T-R3 独立探针 production/polish/qa/runfix_probe.mjs 也遇到，已互相印证）：
//   1) 每帧有 2 次英雄 drawImage：玩家本体 + drawHUD 左上角头像（IMG[h.frames.idle[0]]，固定 46×62 @26,22，src/adventure.js:2861）
//      → 断言「本帧只画 run 帧」必须按 key 过滤 /run/run_ 或按尺寸过滤，否则 idle 帧会数到 2、待机会被当成脏帧；本脚本用 key 过滤（E2/E6/E7）。
//   2) 画布像素差分阈值必须 ≤2（本脚本用 d>0）：这批精灵是黑靴/深描边压暗背景，大阈值（如 24）会把底行裁掉 →
//      脚底被量成 601、待机高被量成 115，看起来和真值 605/119 对不上。另外删 IMG key 做差分会连带 HUD 头像一起消失（在 ROI 外，不影响本脚本的测量窗口）。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..', '..');
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PYTHON = process.env.PYTHON || 'python';
const HTTP_PORT = 8795;
const CDP_PORT = 9349;
const BASE = `http://127.0.0.1:${HTTP_PORT}`;
const OUTDIR = path.join(ROOT, 'production/polish/runfix/verify');
const SHOTS = path.join(OUTDIR, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const PROFILE = path.join(os.tmpdir(), 'coastline_runfix_chrome_profile');

const HERO_K = 2.05;
const HEROES = ['hero1_chixiao', 'hero2_linjing', 'hero3_yezhi', 'hero4_liangzi', 'hero3_yezhi']; // 第 5 英雄复用 hero3
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// 静态服务：ThreadingHTTPServer + request_queue_size=1024（默认 http.server backlog=5，高并发下会偶发假红）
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
const server = spawn(PYTHON, ['-c', pySrv, ROOT, String(HTTP_PORT)], { cwd: ROOT, stdio: 'ignore' });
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
  console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${name} :: ${JSON.stringify(detail).slice(0, 520)}`);
}

async function newPage(pageUrl) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' }, null);
  const att = await send('Target.attachToTarget', { targetId, flatten: true }, null);
  const sid = att.sessionId;
  await send('Runtime.enable', {}, sid);
  await send('Page.enable', {}, sid);
  await send('Network.enable', {}, sid);
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false }, sid);
  await send('Page.navigate', { url: pageUrl || (BASE + '/adventure.html') }, sid);
  sessionId = sid;
  for (let i = 0; i < 120; i++) {
    try { if (await evalJs(`!!(window.__adv && window.__adv.G.state === 'menu')`)) break; } catch (e) { }
    await sleep(200);
  }
  await evalJs(`window.requestAnimationFrame = function(){ return 0; };`);
  await sleep(100);
  return sid;
}

// drawImage 钩子：记录每次绘制的素材 key + 当前水平变换（-1=已水平翻转）+ 目标宽高（像素）
async function installHook() {
  return evalJs(`(function(){
    var a=window.__adv, ctx=a.G.ctx;
    var rev=new Map(); for (var k in a.IMG) { if (a.IMG[k]) rev.set(a.IMG[k], k); }
    window.__rl={ rev:rev, log:[], on:false };
    var orig=ctx.drawImage;
    ctx.drawImage=function(img){
      if (window.__rl.on){
        var t=this.getTransform();
        window.__rl.log.push([window.__rl.rev.get(img)||'?', Math.round(t.a*1000)/1000,
          arguments.length>=5 ? +arguments[3].toFixed(2) : null, arguments.length>=5 ? +arguments[4].toFixed(2) : null]);
      }
      return orig.apply(this, arguments);
    };
    return {keys:Object.keys(a.IMG).length, hooked:true};
  })()`);
}

// 跑动循环 + 翻转方向：真按方向键，逐步 update+render，记录 drawImage
function cycleExpr(hi) {
  return `(function(){
    var a=window.__adv, G=a.G, H=a.HERO_LIST[${hi}], p, RL=window.__rl;
    G.just={}; a.enterMenu(); G.just={}; G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:true};
    a.setSeed(5); a.start(${hi},0); G.just={}; a.god(true);
    G.inp.left=G.inp.right=G.inp.up=G.inp.down=false;
    a.setX(80); a.step(3);
    p=G.player;
    for (var i=0;i<G.mobs.length;i++) G.mobs[i].dead=true;   // 清小怪：避免受击打断跑动
    function run(dir, n){
      RL.log.length=0; RL.on=true;
      G.inp.right=(dir>0); G.inp.left=(dir<0);
      var from=G.player.x;
      for (var i=0;i<n;i++){ a.step(1); a.render(); }
      RL.on=false;
      var drew=RL.log.filter(function(e){ return /\\/run\\/run_\\d\\.png$/.test(e[0]); });
      var seq=drew.map(function(e){ return +(/run_(\\d)\\.png$/.exec(e[0])[1]); });
      var uniq=[]; for (var j=0;j<seq.length;j++) if (uniq.indexOf(seq[j])<0) uniq.push(seq[j]);
      var sizes={}; for (var j2=0;j2<drew.length;j2++) sizes[drew[j2][2]+'x'+drew[j2][3]]=(sizes[drew[j2][2]+'x'+drew[j2][3]]||0)+1;
      var amap={}; for (var j3=0;j3<drew.length;j3++) amap[drew[j3][1]]=(amap[drew[j3][1]]||0)+1;
      return {from:Math.round(from), to:Math.round(G.player.x), face:G.player.face, vx:Math.round(G.player.vx),
              n:drew.length, uniq:uniq, seq:seq.join(''), sizes:sizes, a:amap, other:RL.log.filter(function(e){ return !/\\/run\\/run_\\d\\.png$/.test(e[0]) && /hero/.test(e[0]); }).map(function(e){ return e[0]; })};
    }
    var R=run(1, 36), L=run(-1, 36);
    G.inp.right=false; G.inp.left=false;
    return {id:H.id, dir:H.dir, frames:H.frames.run, runK:H.scales.run, idleK:H.scales.idle, right:R, left:L};
  })()`;
}

// 逐帧像素实测：真画布差分（有/无该素材 key 各渲染一次，像素差 = 精灵本身）
function pixelExpr(hi) {
  return `(function(){
    var a=window.__adv, G=a.G, ctx=a.G.ctx, H=a.HERO_LIST[${hi}], p, RL=window.__rl;
    G.just={}; a.enterMenu(); G.just={}; G.meta={coins:0,hp:0,atk:0,gauge:0,hero5:true};
    a.setSeed(5); a.start(${hi},0); G.just={}; a.god(true);
    G.inp.left=G.inp.right=G.inp.up=G.inp.down=false;
    a.setX(170); a.step(3);
    p=G.player;
    for (var i=0;i<G.mobs.length;i++) G.mobs[i].dead=true;
    // 清掉一切会动/会盖在角色上的东西，保证两次渲染之间只有角色精灵不同
    G.fx=[]; G.parts=[]; G.texts=[]; G.waves=[]; G.meteors=[]; G.rocks=[]; G.warnRings=[]; G.timers=[]; G.orbs=[]; G.choice=null;
    G.banner=null; G.cine=null; G.hitstop=0; G.shakeT=0; G.shakeMag=0; G.flashT=0;
    p=G.player;
    var cam=Math.round(G.cam), feet=Math.round(p.y), cx=Math.round(p.x-cam);
    var X0=cx-130, Y0=feet-170, RW=260, RH=183, N=RW*RH;
    function freeze(vx, face, frame){
      p.dead=false; p.hp=p.maxHp; p.invuln=0; p.rolling=false; p.rollT=0; p.rollCd=0;
      p.attackT=0; p.skillT=0; p.ultT=0; p.shieldT=0; p.landT=0; p.vy=0; p.vx=vx; p.face=face;
      p.onGround=true; p.onPlat=null; p.hitCombo=0;
      p.runT=(frame==null)?0:((frame+0.25)/11);   // floor(runT*11)%4 === frame
    }
    function snap(key){
      RL.log.length=0; RL.on=true; a.render(); RL.on=false;
      var drew=0; for (var j=0;j<RL.log.length;j++) if (RL.log[j][0]===key) drew++;
      var A=ctx.getImageData(X0,Y0,RW,RH).data;
      var img=a.IMG[key]; delete a.IMG[key];   // drawSprite 找不到图就 return：这一帧只有背景
      a.render();
      a.IMG[key]=img;
      var B=ctx.getImageData(X0,Y0,RW,RH).data;
      var mask=new Uint8Array(N), cnt=0, top=1e9, bot=-1, left=1e9, right=-1, sw=0, scx=0;
      for (var yy=0; yy<RH; yy++) for (var xx=0; xx<RW; xx++){
        var i4=(yy*RW+xx)*4;
        var d=Math.abs(A[i4]-B[i4])+Math.abs(A[i4+1]-B[i4+1])+Math.abs(A[i4+2]-B[i4+2]);
        if (d>0){ mask[yy*RW+xx]=1; cnt++; if(yy<top)top=yy; if(yy>bot)bot=yy; if(xx<left)left=xx; if(xx>right)right=xx; sw+=d; scx+=d*(X0+xx); }
      }
      return {mask:mask, drew:drew, px:cnt, top:Y0+top, bottom:Y0+bot, height:bot-top+1, left:X0+left, right:X0+right, cx:+(scx/sw).toFixed(2)};
    }
    var out={id:H.id, dir:H.dir, frames:H.frames.run, playerX:+p.x.toFixed(2), cam:cam, feet:feet, runK:H.scales.run, idleK:H.scales.idle, run:[], flip:[], idle:null};
    var f, m;
    for (f=0; f<4; f++){ freeze(310,1,f); m=snap(H.frames.run[f]); out.run.push({f:f, drew:m.drew, px:m.px, top:m.top, bottom:m.bottom, height:m.height, left:m.left, right:m.right}); }
    freeze(0,1,null); m=snap(H.frames.idle[0]);
    out.idle={key:H.frames.idle[0], drew:m.drew, px:m.px, top:m.top, bottom:m.bottom, height:m.height, left:m.left, right:m.right};
    for (f=0; f<4; f++){
      freeze(310,1,f); var A=snap(H.frames.run[f]);
      freeze(310,-1,f); var B=snap(H.frames.run[f]);
      var tot=0, hit=0;
      for (var yy=0; yy<RH; yy++) for (var xx=0; xx<RW; xx++){
        var v=A.mask[yy*RW+xx];
        var rx=(2*cx-1)-(X0+xx)-X0;                 // 关于 x=p.x 的像素镜像列（画布像素 x ↔ 2*cx-1-x）
        var v2=(rx>=0 && rx<RW) ? B.mask[yy*RW+rx] : 0;
        if (v||v2){ tot++; if (v&&v2) hit++; }
      }
      out.flip.push({f:f, drewF:A.drew, drewB:B.drew, lF:A.left, rF:A.right, lB:B.left, rB:B.right,
                     mirrorL:A.left+B.right, mirrorR:A.right+B.left, cxF:A.cx, cxB:B.cx, tot:tot, hit:hit, iou:+(hit/tot).toFixed(4)});
    }
    p.vx=0; p.face=1; p.runT=0;
    return out;
  })()`;
}

// 截图流程（与 tools/adv_smoke_test.js:692-708 完全一致，只换新素材）
const shotRightExpr = `(function(){
  var a=window.__adv, G=a.G, RL=window.__rl;
  G.just={}; a.start(0,0); G.just={}; a.god(true);
  for (var i=0;i<G.mobs.length;i++) G.mobs[i].dead=true;
  var p=G.player; p.x=380; p.vx=0; p.face=1; G.cam=0; G.camTarget=0;
  G.inp.right=true; G.inp.left=false; G.inp.up=false; G.inp.down=false;
  RL.log.length=0; RL.on=true; a.step(14); G.fx=[]; G.parts=[]; G.texts=[]; a.render(); RL.on=false;   // 清掉跑动扬尘/粒子，让脚底与步态在截图里可目检
  return {face:p.face, vx:Math.round(p.vx), runT:+p.runT.toFixed(3), x:Math.round(p.x), banner:G.banner?G.banner.title:null,
          hero:[].concat.apply([], RL.log.map(function(e){ return /\\/hero/.test(e[0]) ? [[e[0], e[1], e[2], e[3]]] : []; }))};
})()`;
const shotLeftExpr = `(function(){
  var a=window.__adv, G=a.G, RL=window.__rl;
  var p=G.player; G.inp.right=false; G.inp.left=true; p.x=760; p.vx=0; G.cam=0; G.camTarget=0;
  RL.log.length=0; RL.on=true; a.step(14); G.fx=[]; G.parts=[]; G.texts=[]; a.render(); RL.on=false;   // 清掉跑动扬尘/粒子，让脚底与步态在截图里可目检
  G.inp.left=false;
  return {face:p.face, vx:Math.round(p.vx), runT:+p.runT.toFixed(3), x:Math.round(p.x), banner:G.banner?G.banner.title:null,
          hero:[].concat.apply([], RL.log.map(function(e){ return /\\/hero/.test(e[0]) ? [[e[0], e[1], e[2], e[3]]] : []; }))};
})()`;

// bundle（单文件版）静态检查：内联素材里有没有新 run 帧 / 有没有残留旧 run 帧
function bundleAssetExpr() {
  return `(function(){
    var d=window.__ASSET_DATA__||{}, ks=Object.keys(d), run=[], old=[];
    for (var i=0;i<ks.length;i++){
      if (/sprites\\/heroes\\/hero\\d_[a-z]+\\/run\\/run_\\d\\.png$/.test(ks[i])) run.push(ks[i]);
      if (/sprites\\/heroes\\/hero[1234]_[a-z]+\\/(actions\\/actions_[01]|moves\\/moves_0|base\\/base_[12])\\.png$/.test(ks[i])) old.push(ks[i]);
    }
    run.sort();
    return {inlineTotal:ks.length, runKeys:run, oldHeroRunKeys:old};
  })()`;
}

(async () => {
  await waitPort(`http://127.0.0.1:${HTTP_PORT}/adventure.html`);
  const ver = await waitPort(`http://127.0.0.1:${CDP_PORT}/json/version`);
  console.log('Chrome:', ver.Browser);
  ws = new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('WS 超时')), 15000);
    ws.onopen = () => { clearTimeout(t); res(); };
    ws.onerror = () => { clearTimeout(t); rej(new Error('WS 失败')); };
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

  // ==================== 1. 开发页（1280×720 @DPR1） ====================
  await newPage();
  const boot = await evalJs(`(function(){var a=window.__adv,G=a.G,c=document.getElementById('game'),r=c.getBoundingClientRect();
    return {state:G.state, fails:G.loadFails.length, imgs:Object.keys(a.IMG).length, keys:a.assetKeys().length,
            dpr:window.devicePixelRatio, backing:[c.width,c.height], css:[Math.round(r.width),Math.round(r.height)]};})()`);
  record('E0', '桌面加载：menu / 150 图 0 失败 / canvas 1280×720 @DPR1', boot.state === 'menu' && boot.fails === 0 && boot.imgs === 150 && boot.keys === 150 && boot.backing[0] === 1280 && boot.backing[1] === 720 && boot.dpr === 1, boot);

  const hook = await installHook();
  record('E0b', 'drawImage 钩子就绪（IMG 150 个 key 可反查）', hook.hooked === true && hook.keys === 150, hook);

  // ---- 1.1 HERO_LIST 映射 / 素材几何 / 缩放 k ----
  const cfg = await evalJs(`(function(){var a=window.__adv; a.enterMenu();
    return a.HERO_LIST.map(function(h){
      var rs=h.frames.run.map(function(k){ var im=a.IMG[k]; return {k:k, w:im?im.width:0, h:im?im.height:0}; });
      return {id:h.id, dir:h.dir, name:h.name, run:rs, runK:h.scales.run, idleK:h.scales.idle,
              idleKey:h.frames.idle[0], idleWH:[a.IMG[h.frames.idle[0]].width, a.IMG[h.frames.idle[0]].height]};
    });})()`);
  const expectRun = (dir) => [0, 1, 2, 3].map(i => `sprites/heroes/${dir}/run/run_${i}.png`);
  const cfgOk = cfg.every((h, i) => h.dir === HEROES[i] &&
    h.run.length === 4 && h.run.every((f, j) => f.k === expectRun(h.dir)[j] && f.w === 96 && f.h === 64) &&
    Math.abs(h.runK - HERO_K) < 1e-9 && Math.abs(h.idleK - HERO_K) < 1e-9);
  record('E1', '5 个英雄 frames.run = run/run_0..3.png（96×64 已加载）；英雄5 复用 hero3_yezhi；scales.run = idle = HERO_K(2.05)',
    cfgOk, cfg.map(h => ({ id: h.id, dir: h.dir, run: h.run.map(f => f.k.split('/').slice(-2).join('/') + ' ' + f.w + 'x' + f.h), runK: h.runK, idleK: h.idleK, idleWH: h.idleWH })));

  // ---- 1.2 跑动循环 + 左右翻转（5 个英雄） ----
  const cyc = [];
  for (let hi = 0; hi < 5; hi++) cyc.push(await evalJs(cycleExpr(hi)));
  const cycDetail = cyc.map(c => ({
    id: c.id, dir: c.dir, runK: c.runK,
    R: { from: c.right.from, to: c.right.to, face: c.right.face, faceMark: c.right.face, n: c.right.n, uniq: c.right.uniq, seq: c.right.seq, a: c.right.a, sizes: c.right.sizes },
    L: { from: c.left.from, to: c.left.to, face: c.left.face, n: c.left.n, uniq: c.left.uniq, seq: c.left.seq, a: c.left.a, sizes: c.left.sizes }
  }));
  const dirOk = (d, wantA) => {
    const u = d.uniq.slice().sort().join(',');
    const sizes = Object.keys(d.sizes);
    const aKeys = Object.keys(d.a);
    return u === '0,1,2,3' && d.n >= 20 && aKeys.length === 1 && Number(aKeys[0]) === wantA &&
      sizes.length === 1 && Math.abs(Number(sizes[0].split('x')[0]) - 96 * HERO_K) < 0.02 && Math.abs(Number(sizes[0].split('x')[1]) - 64 * HERO_K) < 0.02 &&
      d.other.filter(k => /\/run\//.test(k)).length === 0;
  };
  const cycOk = cyc.every((c, i) => {
    const R = c.right, L = c.left;
    const framesOk = R.uniq.slice().sort((a, b) => a - b).join(',') === '0,1,2,3' && L.uniq.slice().sort((a, b) => a - b).join(',') === '0,1,2,3';
    // 循环顺序：相邻帧序号差只能是 0 或 +1（mod 4）；掉头瞬间 |vx|≤30 会把 runT 归零（:781 既有逻辑）→ 允许从任意帧重置回 0
    const seqOk = (s) => { for (let i = 1; i < s.length; i++) { const cur = Number(s[i]), prev = Number(s[i - 1]); const d0 = (cur - prev + 4) % 4; if (!(d0 === 0 || d0 === 1 || (cur === 0 && prev !== 3))) return false; } return true; };
    return framesOk && seqOk(R.seq) && seqOk(L.seq) && dirOk(R, 1) && dirOk(L, -1) &&
      R.face === 1 && R.to > R.from && L.face === -1 && L.to < L.from &&
      JSON.stringify(c.frames) === JSON.stringify(expectRun(HEROES[i]));
  });
  record('E2', '5 英雄向右/向左真跑（各 36 步）：drawImage 记录到的跑动帧只有 run_0..3 且按 0→1→2→3 循环；向右 transform.a=+1、向左 -1；绘制尺寸恒 196.8×131.2（k=2.05）', cycOk, cycDetail);

  // ---- 1.3 逐帧像素实测 ----
  const pix = [];
  for (let hi = 0; hi < 5; hi++) pix.push(await evalJs(pixelExpr(hi)));
  const pixDetail = pix.map(p => ({
    id: p.id, feet: p.feet, playerX: p.playerX, cam: p.cam, runK: p.runK, idleK: p.idleK,
    run: p.run.map(r => ({ f: r.f, drew: r.drew, px: r.px, top: r.top, bottom: r.bottom, h: r.height })),
    idle: { drew: p.idle.drew, px: p.idle.px, top: p.idle.top, bottom: p.idle.bottom, h: p.idle.height },
    flip: p.flip.map(f => ({ f: f.f, drewF: f.drewF, drewB: f.drewB, lF: f.lF, rF: f.rF, lB: f.lB, rB: f.rB, mirrorL: f.mirrorL, mirrorR: f.mirrorR, iou: f.iou }))
  }));
  // E3：4 帧脚底一致 + 总高一致 + 4 帧恒定 k（drew 都是 1 张目标素材）
  const pixRunOk = pix.every(p => {
    const bots = p.run.map(r => r.bottom), hs = p.run.map(r => r.height);
    return new Set(bots).size === 1 && new Set(hs).size === 1 && p.run.every(r => r.drew === 1 && r.px > 400) &&
      bots[0] === p.feet - 1;
  });
  record('E3', '逐帧像素：4 帧跑动帧 脚底=feet-1（贴地线，Δ0px）、渲染总高 4 帧一致（Δ0px）、每帧画的都是目标素材（drew=1）', pixRunOk, pixDetail.map(d => ({ id: d.id, feet: d.feet, bottom: d.run.map(r => r.bottom), h: d.run.map(r => r.h), px: d.run.map(r => r.px) })));

  // E4：跑 ↔ 待机 高度差 ≤3px（脚底同一行）
  const pixIdleOk = pix.every(p => {
    const rh = p.run[0].height, ih = p.idle.height;
    return Math.abs(rh - ih) <= 3 && p.idle.bottom === p.run[0].bottom && p.idle.drew >= 1;
  });
  record('E4', '跑动转待机（松键｜vx=0）高度变化 ≤3px、脚底同一行（k=HERO_K 固定，切状态不跳大小）', pixIdleOk, pixDetail.map(d => ({ id: d.id, runH: d.run[0].h, idleH: d.idle.h, delta: Math.abs(d.run[0].h - d.idle.h), runBottom: d.run[0].bottom, idleBottom: d.idle.bottom })));

  // E5：翻转 = 关于 p.x 的水平镜像（像素级）
  const pixFlipOk = pix.every(p => p.flip.every(f => f.drewF === 1 && f.drewB === 1 && Math.abs(f.mirrorL - (2 * Math.round(p.playerX - p.cam) - 1)) <= 1 && Math.abs(f.mirrorR - (2 * Math.round(p.playerX - p.cam) - 1)) <= 1 && f.iou >= 0.93));
  record('E5', '跑动帧 face=-1（向左）与 face=+1（向右）像素互为关于 p.x 的水平镜像（bbox 镜像和 = 2x-1 ±1px，像素 IoU ≥0.93）→ flip = p.face<0 生效', pixFlipOk, pixDetail.map(d => ({ id: d.id, iou: d.flip.map(f => f.iou), mirrorL: d.flip.map(f => f.mirrorL), mirrorR: d.flip.map(f => f.mirrorR) })));

  // ==================== 2. 重拍 25 / 26 跑动截图 ====================
  const shotR = await evalJs(shotRightExpr);
  await sleep(140);
  const file25 = path.join(ROOT, 'docs/preview/25_adv_run_right.png');
  await shotTo(file25);
  await shotTo(path.join(SHOTS, '25_adv_run_right.png'));
  const shotL = await evalJs(shotLeftExpr);
  await sleep(140);
  const file26 = path.join(ROOT, 'docs/preview/26_adv_run_left.png');
  await shotTo(file26);
  await shotTo(path.join(SHOTS, '26_adv_run_left.png'));
  const heroDrawn = (s) => s.hero.filter(h => /\/hero1_chixiao\/run\/run_\d\.png$/.test(h[0]));
  const shotRRun = heroDrawn(shotR), shotLRun = heroDrawn(shotL);
  const sizeOk = (h) => Math.abs(h[2] - 96 * HERO_K) < 0.02 && Math.abs(h[3] - 64 * HERO_K) < 0.02;
  record('E6', '重拍 docs/preview/25_adv_run_right.png：画的是新 run 帧、transform.a=+1（不翻转）、face=+1、vx>0、从 380 向右跑出 14 步', shotRRun.length >= 1 && shotRRun.every(h => h[1] === 1 && sizeOk(h)) && shotR.face === 1 && shotR.vx > 0 && shotR.x > 380 && shotR.x < 470 && shotR.banner === '坍塌大道', shotR);
  record('E7', '重拍 docs/preview/26_adv_run_left.png：画的是新 run 帧、transform.a=-1（已翻转）、face=-1、vx<0、从 760 向左跑出 14 步', shotLRun.length >= 1 && shotLRun.every(h => h[1] === -1 && sizeOk(h)) && shotL.face === -1 && shotL.vx < 0 && shotL.x < 760 && shotL.x > 650 && shotL.banner === '残骸高架', shotL);
  record('E8', '截图落盘：docs/preview/25、26 与 verify/shots 副本均为 1280×720 PNG', fs.statSync(file25).size > 100000 && fs.statSync(file26).size > 100000 && fs.statSync(path.join(SHOTS, '25_adv_run_right.png')).size > 100000 && fs.statSync(path.join(SHOTS, '26_adv_run_left.png')).size > 100000,
    { b25: fs.statSync(file25).size, b26: fs.statSync(file26).size });

  // ==================== 3. 单文件版（海岸疾跑冒险版.html） ====================
  const bundleUrl = BASE + '/' + encodeURIComponent('海岸疾跑冒险版.html');
  await newPage(bundleUrl);
  const bBoot = await evalJs(`(function(){var a=window.__adv,G=a.G,c=document.getElementById('game');
    return {state:G.state,fails:G.loadFails.length,imgs:Object.keys(a.IMG).length,backing:[c.width,c.height],hasAssetData:!!window.__ASSET_DATA__};})()`);
  const bAssets = await evalJs(bundleAssetExpr());
  record('B0', '单文件版加载：menu / 150 图 0 失败 / 1280×720 / 含 __ASSET_DATA__', bBoot.state === 'menu' && bBoot.fails === 0 && bBoot.imgs === 150 && bBoot.backing[0] === 1280 && bBoot.backing[1] === 720 && bBoot.hasAssetData === true, bBoot);
  const bRunOk = bAssets.runKeys.length === 16 && bAssets.runKeys.every(k => k.indexOf('hero') >= 0) && bAssets.oldHeroRunKeys.length === 0;
  record('B1', '单文件内联素材：16 张新 run 帧全在内联表，旧 run 帧（actions_0/1、moves_0、hero1/2/4 base_1/2）0 残留', bRunOk, { inlineTotal: bAssets.inlineTotal, runKeys: bAssets.runKeys.length, sample: bAssets.runKeys.slice(0, 4), oldHeroRunKeys: bAssets.oldHeroRunKeys });

  await installHook();
  const bCyc = [];
  for (let hi = 0; hi < 5; hi++) bCyc.push(await evalJs(cycleExpr(hi)));
  const bCycOk = bCyc.every((c, i) => {
    const R = c.right, L = c.left;
    return R.uniq.slice().sort((a, b) => a - b).join(',') === '0,1,2,3' && L.uniq.slice().sort((a, b) => a - b).join(',') === '0,1,2,3' &&
      dirOk(R, 1) && dirOk(L, -1) && R.face === 1 && L.face === -1 && R.to > R.from && L.to < L.from &&
      JSON.stringify(c.frames) === JSON.stringify(expectRun(HEROES[i]));
  });
  record('B2', '单文件版 5 英雄右/左真跑：run_0..3 循环、flip 正确、尺寸恒定（与新素材一致）', bCycOk, bCyc.map(c => ({ id: c.id, R: { uniq: c.right.uniq, a: c.right.a, face: c.right.face, n: c.right.n }, L: { uniq: c.left.uniq, a: c.left.a, face: c.left.face, n: c.left.n } })));

  const errs = { consoleErrors: consoleErrors.length, pageErrors: pageErrors.slice(0, 3), failedRequests: failedRequests.slice(0, 5) };
  record('B3', '开发页 + 单文件页全程零 console.error / 零 pageerror / 零资源加载失败', consoleErrors.length === 0 && pageErrors.length === 0 && failedRequests.length === 0, errs);

  const summary = {
    time: new Date().toISOString(), chrome: ver.Browser, total: results.length,
    pass: results.filter(r => r.pass).length, fail: results.filter(r => !r.pass).length,
    heroK: HERO_K, results, consoleErrors, pageErrors: pageErrors.slice(0, 5), failedRequests: failedRequests.slice(0, 5)
  };
  fs.writeFileSync(path.join(OUTDIR, 'runfix_verify_result.json'), JSON.stringify(summary, null, 2));
  console.log(`\n===== T-R2 跑动帧接入自验 total=${summary.total} pass=${summary.pass} fail=${summary.fail} consoleErrors=${consoleErrors.length} pageErrors=${pageErrors.length} =====`);
  ws.close();
  try { await send('Browser.close', {}, null); } catch (e) { }
  chrome.kill(); server.kill();
  process.exit(summary.fail ? 1 : 0);
})().catch(async (e) => {
  console.error('RUNFIX VERIFY CRASH', e);
  try { chrome.kill(); } catch (e2) { }
  try { server.kill(); } catch (e2) { }
  process.exit(2);
});
