// T-R3 独立回归探针：run 新跑动帧接入（零外部依赖：本机 Chrome + CDP 直连，不依赖 Playwright）
// 不引用 engineering 的 runfix_verify 结果；全部断言由本探针自己采样（drawImage 钩子 + 画布像素差分 + 素材像素）。
// 覆盖：
//   S1-S4 静态：src/adventure.js 5 英雄 frames.run / 无旧跑动帧引用 / 素材 96×64 / 单文件内联表
//   D0-D7 开发页（adventure.html，1280×720@DPR1）：
//     D0 加载 150 图 0 失败 + 5 英雄 run=run_0..3 96×64 + scales.run===scales.idle===2.05
//     D1/D2 5 英雄按住右 / 按住左 各 36 步：只画 run_0..3、按 0→1→2→3 循环、右 a=+1 / 左 a=-1、尺寸恒 196.8×131.2
//     D3 逐帧画布像素：脚底行一致（=p.y-1）、4 帧高度 Δ≤1px、每帧画的图 = run_i；素材像素 bbox 脚底=63、高度 Δ≤1px
//     D4 跑↔待机：渲染高度 Δ≤3px、脚底同一行
//     D5 朝向：face=+1 / face=-1 画布像素互为关于 p.x 的水平镜像（IoU）
//     D6 4 帧确实不同 + 跨步/收腿（下肢带列跨度 / 腿间空隙）
//     D7 跑动 30 步期间零新增 WebAudio 音源（脚步/落地音无变化）
//   B0-B3 单文件版（海岸疾跑冒险版.html）：150 图 0 失败 / 16 新 run 内联 0 旧残留 / 5 英雄右左真跑 / 渲染像素与开发页一致
//   M0-M2 手机 844×390@DPR2 跑动（hero1/hero4）a=±2、尺寸不变 + 截图
//   Z1 三目标 console.error / pageerror = 0
// 用法：起 tuned 静态服务后 node production/polish/qa/runfix_probe.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = process.env.ADV_BASE || 'http://127.0.0.1:8765/adventure.html';
const SINGLE = process.env.SINGLE_URL || 'http://127.0.0.1:8765/' + encodeURIComponent('海岸疾跑冒险版.html');
const PORT = Number(process.env.CDP_PORT || 9351);
const EVID = path.join(HERE, 'evidence');
fs.mkdirSync(EVID, { recursive: true });
const PROFILE = path.join(os.tmpdir(), 'coastline_qa_chrome_profile_runfix');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// ==================== 静态检查（Node 读文件，不修改仓库）====================
const results = [];
function chk(id, name, pass, detail) {
  results.push({ id, name, pass: !!pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${name} :: ${JSON.stringify(detail).slice(0, 640)}`);
}

const SRC = fs.readFileSync(path.join(ROOT, 'src', 'adventure.js'), 'utf8');
const EXPECT_DIRS = ['hero1_chixiao', 'hero2_linjing', 'hero3_yezhi', 'hero4_liangzi', 'hero3_yezhi'];
const EXPECT_HERO_IDS = ['chixiao', 'linjing', 'yezhi', 'liangzi', 'ling'];
const EXPECT_HEROES = EXPECT_HERO_IDS;

// S1：5 条 run: HF(dir,'run',[0,1,2,3])
const runLines = SRC.split(/\r?\n/).map((l, i) => ({ l, n: i + 1 })).filter(o => /^\s*run:\s*HF\(/.test(o.l));
const runParse = runLines.map(o => {
  const m = /run:\s*HF\('([a-z0-9_]+)',\s*'([a-z]+)',\s*\[([0-9,\s]+)\]\)/.exec(o.l);
  return m ? { line: o.n, dir: m[1], st: m[2], arr: m[3].split(',').map(s => +s.trim()), raw: o.l.trim().slice(0, 110) } : { line: o.n, raw: o.l.trim().slice(0, 110), bad: true };
});
const runOk = runParse.length === 5 && runParse.every((r, i) => !r.bad && r.dir === EXPECT_DIRS[i] && r.st === 'run' && r.arr.join(',') === '0,1,2,3' && !/base|actions|moves/.test(r.raw.replace(/\/\/.*$/, '')));
chk('S1', '静态：HERO_LIST 5 个英雄 frames.run 均为 HF(dir, \'run\', [0, 1, 2, 3])（hero5 复用 hero3_yezhi；无 base/actions/moves 拼接）', runOk, runParse);

// S2：无旧跑动帧 HF 引用 + runT 公式 + sc.run 锁定 + 跑动 flip
const oldHF = [...SRC.matchAll(/HF\('hero\d_[a-z]+',\s*'(actions|moves)'/g)].map(m => m[0]);
const baseHF = [...SRC.matchAll(/HF\('(hero\d_[a-z]+)',\s*'base',\s*\[([0-9,\s]+)\]/g)].map(m => ({ dir: m[1], arr: m[2].split(',').map(s => +s.trim()) }));
const baseBad = baseHF.filter(b => !(b.arr.join(',') === '0' || b.arr.join(',') === '5'));
const scRun = /var sc = \{ idle: HERO_K, run: HERO_K \};/.test(SRC);
const scaleList = /\[('jump', 'roll', 'attack', 'skill', 'ult', 'dead')\]\s*\.forEach/.test(SRC);
const runBranch = /Math\.floor\(p\.runT \* 11\) % F\.run\.length; key = F\.run\[i2\]; k = K\.run; flip = p\.face < 0;/.test(SRC);
const s2ok = oldHF.length === 0 && baseBad.length === 0 && scRun && scaleList && runBranch;
chk('S2', '静态：hero 素材无 actions/moves 的 HF 引用；base 只 [0]/[5]；sc.run=HERO_K 且 run 已从自动缩放列表移除；跑动分支 flip=p.face<0、runT*11 % F.run.length', s2ok,
  { oldHF, baseBad, baseHF: baseHF.map(b => b.dir + ':' + b.arr.join(',')), scRun, scaleList, runBranch });

// S3：素材文件 4 目录 × run_0..3.png，PNG IHDR = 96×64
const pngHdr = (p) => {
  const b = fs.readFileSync(p);
  const sig = b.slice(0, 8).toString('hex') === '89504e470d0a1a0a';
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
  return { bytes: b.length, w, h, sig };
};
const assetDirs = ['hero1_chixiao', 'hero2_linjing', 'hero3_yezhi', 'hero4_liangzi'];
const assetRows = [];
for (const d of assetDirs) {
  const dir = path.join(ROOT, 'assets', 'sprites', 'heroes', d, 'run');
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).sort() : [];
  const info = files.map(f => ({ f, ...pngHdr(path.join(dir, f)) }));
  assetRows.push({ dir: d, files, info });
}
const assetOk = assetRows.every(r => r.files.join(',') === 'run_0.png,run_1.png,run_2.png,run_3.png' && r.info.every(i => i.sig && i.w === 96 && i.h === 64));
chk('S3', '静态：4 英雄 run 目录各恰好 run_0..3.png、PNG 头 96×64', assetOk,
  { totalBytes: assetRows.reduce((s, r) => s + r.info.reduce((q, i) => q + i.bytes, 0), 0), rows: assetRows.map(r => ({ dir: r.dir, n: r.files.length, dims: r.info.map(i => i.w + 'x' + i.h).filter((v, i, a) => a.indexOf(v) === i), bytes: r.info.map(i => i.bytes) })) });

// S4：单文件内联表（直接解析 海岸疾跑冒险版.html 的 __ASSET_DATA__）
const SINGLE_FILE = path.join(ROOT, '海岸疾跑冒险版.html');
const singleHtml = fs.readFileSync(SINGLE_FILE, 'utf8');
const am = /<script id="asset-data"[^>]*>([\s\S]*?)<\/script>/.exec(singleHtml);
const assetJson = am ? am[1] : '';
const inlineKeys = [...assetJson.matchAll(/"((?:sprites|fx|maps)\/[^"]+)"\s*:/g)].map(m => m[1]);
const inlineRun = inlineKeys.filter(k => /sprites\/heroes\/hero\d_[a-z]+\/run\/run_[0-3]\.png$/.test(k));
const inlineOld = inlineKeys.filter(k => /sprites\/heroes\/hero\d_[a-z]+\/(actions\/actions_[01]|moves\/moves_0|base\/base_[12])\.png$/.test(k));
const inlineRunDirs = [...new Set(inlineRun.map(k => /hero\d_[a-z]+/.exec(k)[0]))].sort();
chk('S4', '静态单文件：内联素材表 150 项、16 张新 run 帧在表内（4 个 hero 目录各 4 张）、旧跑动帧（actions_0/1、moves_0、base_1/2）0 残留', inlineKeys.length === 150 && inlineRun.length === 16 && inlineRunDirs.join(',') === assetDirs.slice().sort().join(',') && inlineOld.length === 0,
  { inlineTotal: inlineKeys.length, run: inlineRun.length, runDirs: inlineRunDirs, old: inlineOld, singleBytes: fs.statSync(SINGLE_FILE).size, singleScriptBytes: singleHtml.length });

// ==================== Chrome + CDP ====================
try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch (e) { }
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
    const t = setTimeout(() => { pending.delete(id); rej(new Error('TIMEOUT ' + method)); }, 90000);
    pending.set(id, { res: (v) => { clearTimeout(t); res(v); }, rej: (e) => { clearTimeout(t); rej(e); } });
  });
}
async function ev(sid, expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, userGesture: true }, sid);
  if (r.exceptionDetails) throw new Error('EVAL ' + JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result?.value;
}

// 装钩子：drawImage 记录 + 音频计数（新文档注入）
const AUDIO_INJECT = `(() => {
  window.__ac = { osc: 0, buf: 0 };
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  const P = AC.prototype;
  const co = P.createOscillator; P.createOscillator = function () { window.__ac.osc++; return co.apply(this, arguments); };
  const cb = P.createBufferSource; P.createBufferSource = function () { window.__ac.buf++; return cb.apply(this, arguments); };
})();`;

const PAGE_INSTALL = `(function(){
  var a = window.__adv, G = a.G, ctx = G.ctx;
  var keyByImg = new Map();
  Object.keys(a.IMG).forEach(function(k){ keyByImg.set(a.IMG[k], k); });
  ctx.__rfOrig = ctx.__rfOrig || ctx.drawImage.bind(ctx);
  var st = { log: [], logging: false, skip: null, skipCount: 0 };
  ctx.drawImage = function(img){
    var key = keyByImg.get(img) || '';
    if (st.logging) {
      var t = this.getTransform();
      var args = Array.prototype.slice.call(arguments, 1);
      st.log.push({ k: key, a: +t.a.toFixed(3), e: +t.e.toFixed(2),
        w: args.length >= 4 ? +Number(args[2]).toFixed(2) : null,
        h: args.length >= 4 ? +Number(args[3]).toFixed(2) : null });
    }
    if (st.skip && key && st.skip(key)) { st.skipCount++; return; }
    return ctx.__rfOrig.apply(null, arguments);
  };
  var RF = window.__RF = { st: st, keyByImg: keyByImg, masks: {} };

  RF.neutralize = function(){
    G.cam = 0; G.camTarget = 0; G.shakeT = 0; G.shakeMag = 0; G.flashT = 0;
    G.cine = null; G.banner = null; G.hitstop = 0; G.paused = false;
    G.warnRings.length = 0; G.meteors.length = 0; G.rocks.length = 0; G.orbs.length = 0; G.waves.length = 0;
    G.fx.length = 0; G.parts.length = 0; G.texts.length = 0;
    for (var i = 0; i < G.mobs.length; i++) G.mobs[i].dead = true;
    var keys = ['left','right','up','down','attack','skill','ult','jump','roll','pause'];
    for (var j = 0; j < keys.length; j++) { if (keys[j] in G.inp) G.inp[keys[j]] = false; }
  };

  RF.begin = function(hi){
    G.just = {}; a.enterMenu(); G.just = {};
    G.meta = { coins: 0, hp: 0, atk: 0, gauge: 0, hero5: true };
    a.start(hi, 0); G.just = {}; a.god(true);
    G.boss.awake = false; G.boss.dead = false;
    RF.neutralize();
    return { state: G.state, hero: a.HERO_LIST[hi].id, dir: a.HERO_LIST[hi].dir };
  };

  RF.doRun = function(hi, dir, steps){
    var info = RF.begin(hi);
    var p = G.player;
    p.x = dir > 0 ? 80 : 760; p.vx = 0; p.vy = 0; p.y = 606; p.onGround = true; p.onPlat = null; p.groundY = 606;
    p.face = dir > 0 ? 1 : -1; p.runT = 0; p.invuln = 0; p.landT = 0; p.rolling = false; p.dead = false;
    p.ultT = 0; p.skillT = 0; p.attackT = 0; p.dashT = 0; p.grapple = null; p.guardT = 0;
    G.cam = 0; G.camTarget = 0;
    var x0 = p.x;
    if (window.__ac) { window.__ac.osc = 0; window.__ac.buf = 0; }
    RF.st.log = []; RF.st.logging = true;
    if (dir > 0) G.inp.right = true; else G.inp.left = true;
    for (var s = 0; s < steps; s++) { a.step(1); a.render(); }
    RF.st.logging = false;
    G.inp.right = false; G.inp.left = false;
    var ac = window.__ac ? { osc: window.__ac.osc, buf: window.__ac.buf } : null;
    // HUD 左上英雄头像每帧都会画一次当前英雄 base_0（固定 46×62、x=26），不属于玩家场景精灵 → 排除
    var allHero = RF.st.log.filter(function(e){ return e.k.indexOf('sprites/heroes/') === 0; });
    var horn = allHero.filter(function(e){ return e.w === 46 && e.h === 62 && e.e < 100; });
    var heroLog = allHero.filter(function(e){ return !(e.w === 46 && e.h === 62 && e.e < 100); });
    var prefix = 'sprites/heroes/' + info.dir + '/';
    var bad = heroLog.filter(function(e){ return e.k.indexOf(prefix) !== 0 || e.k.indexOf('/run/run_') < 0; });
    var idx = heroLog.map(function(e){
      var m = /\\/run\\/run_([0-3])\\.png$/.exec(e.k);
      return m ? +m[1] : -1;
    });
    var aSet = {}, sizeSet = {}, keySet = {}, uniq = {};
    heroLog.forEach(function(e){ aSet[e.a] = (aSet[e.a] || 0) + 1; keySet[e.k] = (keySet[e.k] || 0) + 1; uniq[e.k] = 1;
      if (e.w != null) { var z = e.w + 'x' + e.h; sizeSet[z] = (sizeSet[z] || 0) + 1; } });
    var cyclic = true;
    for (var i = 1; i < idx.length; i++) { if (((idx[i] - idx[i - 1]) + 4) % 4 > 1) cyclic = false; }
    return { hero: info.hero, dir: info.dir, n: heroLog.length, hudPortraitDraws: horn.length, bad: bad.length, badSample: bad.slice(0, 3).map(function(e){ return e.k; }),
      idx: idx, unique: Object.keys(uniq).map(function(k){ return +(/run_([0-3])/.exec(k) || [0, -1])[1]; }).sort(),
      cyclic: cyclic, a: aSet, sizes: sizeSet, keys: Object.keys(keySet).sort(),
      x0: Math.round(x0), x1: Math.round(G.player.x), face: G.player.face, vx: Math.round(G.player.vx), ac: ac };
  };

  RF.heroInfo = function(){
    return a.HERO_LIST.map(function(h){
      return { id: h.id, dir: h.dir, run: h.frames.run.slice(), runLen: h.frames.run.length,
        scales: h.scales ? { run: h.scales.run, idle: h.scales.idle } : null,
        imgs: h.frames.run.map(function(k){ var im = a.IMG[k]; return im ? im.naturalWidth + 'x' + im.naturalHeight : 'MISSING'; }) };
    });
  };

  RF.assetStats = function(hi){
    var h = a.HERO_LIST[hi], out = [];
    h.frames.run.forEach(function(k){
      var img = a.IMG[k];
      var c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
      var x = c.getContext('2d'); x.drawImage(img, 0, 0);
      var d = x.getImageData(0, 0, c.width, c.height).data;
      var top = -1, bottom = -1, left = -1, right = -1, px = 0;
      for (var y = 0; y < c.height; y++) for (var xx = 0; xx < c.width; xx++) {
        var o = (y * c.width + xx) * 4;
        if (d[o + 3] > 0) { px++; if (top < 0 || y < top) top = y; if (y > bottom) bottom = y; if (left < 0 || xx < left) left = xx; if (xx > right) right = xx; }
      }
      out.push({ k: k.split('/').slice(-2).join('/'), w: c.width, h: c.height, top: top, bottom: bottom, left: left, right: right, hgt: bottom - top + 1, px: px });
    });
    return out;
  };

  // 画布像素差分（有/无目标英雄素材各渲染一次相减）→ 只留目标英雄的渲染像素
  RF.renderAndMask = function(tag, dir, face, kind, idx, cx){
    var p = G.player;
    p.x = cx == null ? 380 : cx; p.y = 606; p.vy = 0; p.onGround = true; p.onPlat = null; p.groundY = 606;
    p.face = face; p.dead = false; p.ultT = 0; p.skillT = 0; p.attackT = 0; p.rolling = false; p.landT = 0; p.invuln = 0; p.dashT = 0;
    p.grapple = null; p.airAtk = false; p.attackCd = 0; p.rollT = 0;
    if (kind === 'run') { p.vx = 310 * face; p.runT = (idx + 0.5) / 11; }
    else { p.vx = 0; p.runT = 0; }
    var RX = 250, RY = 440, RW = 260, RH = 180;
    RF.st.log = []; RF.st.logging = true; RF.st.skip = null;
    a.render();
    RF.st.logging = false;
    var allHero = RF.st.log.filter(function(e){ return e.k.indexOf('sprites/heroes/') === 0; });
    var drawn = allHero.filter(function(e){ return !(e.w === 46 && e.h === 62 && e.e < 100); });
    var A = G.ctx.getImageData(RX, RY, RW, RH).data;
    var skipKey = kind === 'run' ? ('sprites/heroes/' + dir + '/run/run_' + idx + '.png') : ('sprites/heroes/' + dir + '/base/base_0.png');
    RF.st.skip = function(k){ return k === skipKey; };
    RF.st.skipCount = 0;
    a.render();
    var skipN = RF.st.skipCount;
    RF.st.skip = null;
    var B = G.ctx.getImageData(RX, RY, RW, RH).data;
    var mask = new Uint8Array(RW * RH);
    var top = -1, bottom = -1, left = -1, right = -1, px = 0;
    for (var y = 0; y < RH; y++) {
      for (var x = 0; x < RW; x++) {
        var o = (y * RW + x) * 4;
        var d = Math.abs(A[o] - B[o]) + Math.abs(A[o + 1] - B[o + 1]) + Math.abs(A[o + 2] - B[o + 2]);
        if (d > 2) {
          mask[y * RW + x] = 1; px++;
          if (top < 0 || y < top) top = y;
          if (y > bottom) bottom = y;
          if (left < 0 || x < left) left = x;
          if (x > right) right = x;
        }
      }
    }
    RF.masks[tag] = { mask: mask, RW: RW, RH: RH, RX: RX, RY: RY, top: top, bottom: bottom, left: left, right: right };
    return { tag: tag, drawn: drawn.map(function(e){ return e.k; }),
      a: drawn.length ? drawn[0].a : null, w: drawn.length ? drawn[0].w : null, h: drawn.length ? drawn[0].h : null,
      skipN: skipN, px: px, topY: RY + top, bottomY: RY + bottom, leftX: RX + left, rightX: RX + right,
      height: bottom - top + 1, width: right - left + 1, face: face };
  };

  RF.legStats = function(tag){
    var M = RF.masks[tag], m = M.mask, RW = M.RW, RH = M.RH;
    var top = M.top, bottom = M.bottom, left = M.left, right = M.right;
    var hh = bottom - top + 1;
    var rows = Math.max(2, Math.round(hh * 0.30));
    var y0 = bottom - rows + 1;
    var col = new Uint8Array(RW);
    var cnt = 0;
    for (var y = y0; y <= bottom; y++) for (var x = left; x <= right; x++) if (m[y * RW + x]) { col[x] = 1; cnt++; }
    var first = -1, last = -1;
    for (x = left; x <= right; x++) if (col[x]) { if (first < 0) first = x; last = x; }
    var maxGap = 0, gapAt = -1, cur = 0;
    for (x = first; x <= last; x++) { if (!col[x]) { cur++; if (cur > maxGap) { maxGap = cur; gapAt = x - cur + 1; } } else cur = 0; }
    // 连续非空列段（腿的簇）数：空隙 >= 3px 视为分腿
    var clusters = 0, inSeg = false, gapRun = 0;
    for (x = first; x <= last; x++) {
      if (col[x]) { if (!inSeg) { clusters++; inSeg = true; } gapRun = 0; }
      else { gapRun++; if (gapRun >= 3) inSeg = false; }
    }
    return { bandRows: rows, bandY0: M.RY + y0, span: last - first + 1, firstX: M.RX + first, lastX: M.RX + last,
      maxGap: maxGap, gapAtX: gapAt >= 0 ? M.RX + gapAt : -1, clusters: clusters, bandPx: cnt };
  };

  RF.pairIoU = function(tagA, tagB){
    var A = RF.masks[tagA], B = RF.masks[tagB];
    var RW = A.RW, RH = A.RH, inter = 0, uni = 0;
    if (A.RX !== B.RX || A.RY !== B.RY) return -1;
    for (var i = 0; i < RW * RH; i++) { var va = A.mask[i], vb = B.mask[i]; if (va && vb) inter++; if (va || vb) uni++; }
    return uni ? +(inter / uni).toFixed(4) : 0;
  };

  RF.mirrorCompare = function(tagR, tagL, px){
    var A = RF.masks[tagR], B = RF.masks[tagL];
    var RW = A.RW, RH = A.RH;
    var best = { S: 0, iou: -1, inter: 0, uni: 0 };
    for (var S = 2 * px - 4; S <= 2 * px + 4; S++) {
      var inter = 0, uni = 0;
      for (var y = 0; y < RH; y++) {
        for (var x = 0; x < RW; x++) {
          var va = A.mask[y * RW + x];
          var xb = S - (x + A.RX) - B.RX;
          var vb = (xb >= 0 && xb < RW) ? B.mask[y * RW + xb] : 0;
          if (va && vb) inter++;
          if (va || vb) uni++;
        }
      }
      var iou = uni ? inter / uni : 0;
      if (iou > best.iou) best = { S: S, iou: +iou.toFixed(4), inter: inter, uni: uni };
    }
    return best;
  };
  return 'installed';
})()`;

async function openTarget(label, url, emu) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' }, null);
  const { sessionId: sid } = await send('Target.attachToTarget', { targetId, flatten: true }, null);
  consoleErrors[sid] = []; pageErrors[sid] = [];
  await send('Runtime.enable', {}, sid); await send('Page.enable', {}, sid);
  const e = emu || { w: 1280, h: 720, dpr: 1, mobile: false, touch: false };
  await send('Emulation.setDeviceMetricsOverride', { width: e.w, height: e.h, deviceScaleFactor: e.dpr, mobile: !!e.mobile }, sid);
  if (e.touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 }, sid);
  await send('Page.addScriptToEvaluateOnNewDocument', { source: AUDIO_INJECT }, sid);
  await send('Page.navigate', { url }, sid);
  for (let i = 0; i < 160; i++) {
    try {
      const ok = await ev(sid, `!!(window.__adv && window.__adv.G && window.__adv.G.state==='menu' && window.__adv.G.loadingDone)`);
      if (ok) break;
    } catch (e) { }
    await sleep(200);
  }
  await ev(sid, `window.requestAnimationFrame = function(){ return 0; }; window.__adv.G.just = {};`);
  await sleep(120);
  return { sid, label };
}

async function shot(sid, name, clip) {
  const params = { format: 'png' };
  if (clip) params.clip = clip;
  const r = await send('Page.captureScreenshot', params, sid);
  const buf = Buffer.from(r.data, 'base64');
  fs.writeFileSync(path.join(EVID, name), buf);
  return { name, bytes: buf.length };
}

(async () => {
  let ver = null;
  for (let i = 0; i < 80 && !ver; i++) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) ver = await r.json(); } catch (e) { }
    if (!ver) await sleep(250);
  }
  if (!ver) throw new Error('Chrome CDP not reachable on ' + PORT);
  ws = new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('WS timeout')), 15000); ws.onopen = () => { clearTimeout(t); res(); }; ws.onerror = () => rej(new Error('WS error')); });
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result); return; }
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') (consoleErrors[d.sessionId] || (consoleErrors[d.sessionId] = [])).push(d.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 200));
    if (d.method === 'Runtime.exceptionThrown') (pageErrors[d.sessionId] || (pageErrors[d.sessionId] = [])).push((d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text || '').slice(0, 300));
  };

  // ==================== 开发页（adventure.html）====================
  const D = await openTarget('dev', BASE);
  const DS = D.sid;
  await ev(DS, PAGE_INSTALL);

  // D0 加载 + 英雄元数据
  const d0 = await ev(DS, `(function(){
    var a=window.__adv,G=a.G,c=document.getElementById('game');
    var info=window.__RF.heroInfo();
    return { state:G.state, imgs:Object.keys(a.IMG).length, fails:G.loadFails.length, keys:a.assetKeys().length,
      cw:c.width, ch:c.height, dpr:devicePixelRatio,
      heroes:info.map(function(h){ return { id:h.id, dir:h.dir, run:h.run.map(function(k){return k.split('/').slice(-2).join('/');}), runLen:h.runLen, imgs:h.imgs, scales:h.scales }; }) };
  })()`);
  const d0ok = d0.state === 'menu' && d0.imgs === 150 && d0.fails === 0 && d0.cw === 1280 && d0.ch === 720 && d0.dpr === 1 &&
    d0.heroes.length === 5 && d0.heroes.every((h, i) => h.dir === EXPECT_DIRS[i] && h.runLen === 4 &&
      h.run.join(',') === 'run/run_0.png,run/run_1.png,run/run_2.png,run/run_3.png' &&
      h.imgs.every(s => s === '96x64') && h.scales && h.scales.run === 2.05 && h.scales.idle === 2.05);
  chk('D0', '开发页加载：menu / 150 图 0 失败 / 1280×720@DPR1；5 英雄 frames.run=run_0..3（96×64 已加载）、hero5=hero3_yezhi、scales.run=scales.idle=2.05', d0ok, d0);

  // D1/D2 5 英雄右/左真跑（各 36 步）
  const runR = [], runL = [];
  for (let hi = 0; hi < 5; hi++) {
    runR.push(await ev(DS, `window.__RF.doRun(${hi}, 1, 36)`));
    runL.push(await ev(DS, `window.__RF.doRun(${hi}, -1, 36)`));
  }
  const checkRun = (list, dirSign) => list.every(r =>
    r.n >= 30 && r.bad === 0 && r.unique.join(',') === '0,1,2,3' && r.cyclic === true &&
    Object.keys(r.a).length === 1 && r.a[String(dirSign)] === r.n &&
    Object.keys(r.sizes).length === 1 && Object.keys(r.sizes)[0] === '196.8x131.2' &&
    (dirSign > 0 ? (r.x1 > r.x0 && r.face === 1 && r.vx > 0) : (r.x1 < r.x0 && r.face === -1 && r.vx < 0))
  );
  const slim = (r) => ({ hero: r.hero, n: r.n, hud: r.hudPortraitDraws, bad: r.bad, unique: r.unique, cyclic: r.cyclic, a: r.a, sizes: r.sizes, x0: r.x0, x1: r.x1, face: r.face, vx: r.vx, seq: (r.idx || []).join('') });
  chk('D1', '开发页 5 英雄按住右 36 步：只画 run_0..3（bad=0）、按 0→1→2→3 循环、transform.a=+1、尺寸恒 196.8×131.2、x 向右', checkRun(runR, 1), runR.map(slim));
  chk('D2', '开发页 5 英雄按住左 36 步：只画 run_0..3（bad=0）、按 0→1→2→3 循环、transform.a=-1（水平翻转）、尺寸恒 196.8×131.2、x 向左', checkRun(runL, -1), runL.map(slim));

  // D3 逐帧画布像素（5 英雄 × 4 帧）+ 素材像素 bbox
  const perHero = [];
  for (let hi = 0; hi < 5; hi++) {
    await ev(DS, `(function(){ window.__RF.begin(${hi}); window.__RF.st.skip=null; return 1; })()`);
    const dir = EXPECT_DIRS[hi];
    const frames = [];
    for (let fi = 0; fi < 4; fi++) {
      frames.push(await ev(DS, `window.__RF.renderAndMask('h${hi}_r${fi}_R', '${dir}', 1, 'run', ${fi})`));
      await ev(DS, `(function(){ window.__adv.render(); return 1; })()`);
    }
    const idle = await ev(DS, `window.__RF.renderAndMask('h${hi}_idle', '${dir}', 1, 'idle', 0)`);
    await ev(DS, `(function(){ window.__adv.render(); return 1; })()`);
    const asset = await ev(DS, `window.__RF.assetStats(${hi})`);
    perHero.push({ hi, hero: EXPECT_HEROES[hi], frames, idle, asset });
  }
  const d3ok = perHero.every(h => {
    const f = h.frames;
    const drawnOk = f.every((r, i) => r.drawn.length === 1 && r.drawn[0] === `sprites/heroes/${EXPECT_DIRS[h.hi]}/run/run_${i}.png` && r.a === 1 && r.w === 196.8 && r.h === 131.2 && r.skipN === 1);
    const bottoms = f.map(r => r.bottomY);
    const hs = f.map(r => r.height);
    const bottomEq = bottoms.every(b => b === bottoms[0]) && bottoms[0] === 605;
    const hDelta = Math.max(...hs) - Math.min(...hs);
    const aTop = Math.min(...h.asset.map(x => x.top)), aBot = Math.max(...h.asset.map(x => x.bottom));
    const aH = h.asset.map(x => x.hgt);
    const assetOk = h.asset.every(x => x.w === 96 && x.h === 64 && x.bottom === 63 && x.top === aTop) && (Math.max(...aH) - Math.min(...aH) <= 1);
    return drawnOk && bottomEq && hDelta <= 1 && assetOk;
  });
  chk('D3', '开发页逐帧画布像素（5 英雄×4 帧）：每帧只画 1 次目标 run_i（a=+1、196.8×131.2）、脚底行恒 605(=p.y-1)、4 帧渲染高度 Δ≤1px；素材像素 96×64 脚底=63、高度 Δ≤1px', d3ok,
    perHero.map(h => ({ hero: h.hero, drawn: h.frames.map(r => (r.drawn[0] || '').split('/').slice(-1)[0]), topY: h.frames.map(r => r.topY), bottomY: h.frames.map(r => r.bottomY), h: h.frames.map(r => r.height), px: h.frames.map(r => r.px),
      assetTop: h.asset.map(x => x.top), assetBottom: h.asset.map(x => x.bottom), assetH: h.asset.map(x => x.hgt), assetPx: h.asset.map(x => x.px) })));

  // D4 跑↔待机高度
  const d4 = perHero.map(h => {
    const runH = h.frames.map(r => r.height);
    const idleH = h.idle.height;
    return { hero: h.hero, runH, idleH, delta: Math.abs(runH[0] - idleH), runBottom: h.frames[0].bottomY, idleBottom: h.idle.bottomY,
      idleDrawn: h.idle.drawn[0], idleA: h.idle.a };
  });
  const d4ok = d4.every(x => x.delta <= 3 && x.runBottom === x.idleBottom &&
    x.idleDrawn === `sprites/heroes/${EXPECT_DIRS[d4.indexOf(x)]}/base/base_0.png` && x.idleA === -1);
  chk('D4', '开发页 跑↔待机（face=+1，向右）：渲染高度差 ≤3px、脚底同一行（605）；待机画 base_0（原生朝左→a=-1 翻转）', d4ok, d4);

  // D5 朝向镜像 + D6 帧差异/跨步指标
  const d5 = [], d6 = [];
  for (let hi = 0; hi < 5; hi++) {
    const dir = EXPECT_DIRS[hi];
    await ev(DS, `(function(){ window.__RF.begin(${hi}); return 1; })()`);
    const fr = [], fl = [];
    for (let fi = 0; fi < 4; fi++) {
      fr.push(await ev(DS, `window.__RF.renderAndMask('h${hi}_r${fi}_R', '${dir}', 1, 'run', ${fi})`));
      fl.push(await ev(DS, `window.__RF.renderAndMask('h${hi}_r${fi}_L', '${dir}', -1, 'run', ${fi})`));
    }
    const mir = await ev(DS, `(function(){
      var out=[];
      for (var i=0;i<4;i++) out.push(window.__RF.mirrorCompare('h${hi}_r'+i+'_R','h${hi}_r'+i+'_L',380));
      return out; })()`);
    const pair = await ev(DS, `(function(){
      var out={};
      for (var i=0;i<4;i++) for (var j=i+1;j<4;j++) out[i+'-'+j]=window.__RF.pairIoU('h${hi}_r'+i+'_R','h${hi}_r'+j+'_R');
      return out; })()`);
    const legs = await ev(DS, `(function(){ var o=[]; for (var i=0;i<4;i++) o.push(window.__RF.legStats('h${hi}_r'+i+'_R')); return o; })()`);
    d5.push({ hero: EXPECT_HEROES[hi], aR: fr.map(r => r.a), aL: fl.map(r => r.a), mirror: mir });
    d6.push({ hero: EXPECT_HEROES[hi], pairIoU: pair, legs: legs.map(l => ({ span: l.span, maxGap: l.maxGap, clusters: l.clusters, bandPx: l.bandPx })) });
  }
  const d5ok = d5.every(h => h.aR.every(a => a === 1) && h.aL.every(a => a === -1) &&
    h.mirror.every(m => m.iou >= 0.95 && m.S >= 2 * 380 - 2 && m.S <= 2 * 380));
  chk('D5', '开发页朝向：4 帧×5 英雄 face=+1 → a=+1 / face=-1 → a=-1；左右画布像素互为关于 p.x=380 的水平镜像（最佳镜像轴 S∈{758..760}、IoU≥0.95）', d5ok,
    d5.map(h => ({ hero: h.hero, aR: h.aR.join(','), aL: h.aL.join(','), S: h.mirror.map(m => m.S), iou: h.mirror.map(m => m.iou) })));

  const d6ok = d6.every(h => {
    const adj = ['0-1', '1-2', '2-3'].map(k => h.pairIoU[k]);
    const spans = h.legs.map(l => l.span);
    const minSpan = Math.min(...spans), maxSpan = Math.max(...spans);
    const gapAtMinSpan = h.legs[spans.indexOf(minSpan)].maxGap;
    const maxGap = Math.max(...h.legs.map(l => l.maxGap));
    return adj.every(v => v <= 0.8) && maxSpan >= 80 && minSpan <= 40 && maxGap >= 6 && gapAtMinSpan <= 2;
  });
  chk('D6', '开发页跑动循环确实是「跨步→收腿」交替：相邻帧 0→1→2→3 轮廓 IoU 均 ≤0.8（每步都换姿）；跨步帧下肢带列跨度 ≥80px 且腿间空隙 ≥6px；收腿帧跨度 ≤40px 且空隙 ≤2px', d6ok, d6);

  // D7 跑动期间无新增音源
  const d7 = await ev(DS, `(function(){
    var a=window.__adv,G=a.G;
    window.__RF.begin(0);
    var p=G.player; p.x=80; p.vx=0; p.vy=0; p.onGround=true; p.face=1; p.runT=0;
    window.__ac.osc=0; window.__ac.buf=0;
    G.inp.right=true; for (var s=0;s<30;s++){ a.step(1); a.render(); } G.inp.right=false;
    var runOsc=window.__ac.osc, runBuf=window.__ac.buf;
    window.__RF.begin(0);
    p=G.player; p.x=80; p.vx=0; p.onGround=true; p.face=1;
    window.__ac.osc=0; window.__ac.buf=0;
    for (var s2=0;s2<30;s2++){ a.step(1); a.render(); }
    return { runOsc:runOsc, runBuf:runBuf, idleOsc:window.__ac.osc, idleBuf:window.__ac.buf };
  })()`);
  chk('D7', '开发页跑动 30 步期间零新增 WebAudio 音源（osc=0 / buf=0，与站立 30 步相同）→ 新跑动帧未引入脚步/落地音', d7.runOsc === 0 && d7.runBuf === 0 && d7.idleOsc === 0 && d7.idleBuf === 0, d7);

  // ===== 截图证据：hero1 / hero2 逐帧（run_0..3 + idle），另加 hero5 一帧 =====
  const rect = await ev(DS, `(function(){var r=document.getElementById('game').getBoundingClientRect();return {l:r.left,t:r.top,w:r.width,h:r.height};})()`);
  const clip = { x: rect.l + 180 / 1280 * rect.w, y: rect.t + 430 / 720 * rect.h, width: 320 / 1280 * rect.w, height: 195 / 720 * rect.h, scale: 3 };
  const shots = [];
  for (const hi of [0, 1, 4]) {
    const pair = hi === 4 ? [{ idx: 1, name: 'run_1' }] : [0, 1, 2, 3].map(i => ({ idx: i, name: 'run_' + i }));
    await ev(DS, `(function(){ window.__RF.begin(${hi}); window.__RF.st.skip=null; return 1; })()`);
    const dir = EXPECT_DIRS[hi];
    for (const f of pair) {
      const r = await ev(DS, `(function(){ var r = window.__RF.renderAndMask('shot_h${hi}_${f.name}', '${dir}', 1, 'run', ${f.idx}, 320); window.__adv.render(); return r.drawn; })()`);
      const s = await shot(DS, `ev_runfix_${EXPECT_HERO_IDS[hi]}_${f.name}.png`, clip);
      shots.push({ ...s, hero: EXPECT_HERO_IDS[hi], frame: f.name, drawn: r[0], drawnCount: r.length, expectDrawn: `sprites/heroes/${dir}/run/run_${f.idx}.png` });
    }
    if (hi !== 4) {
      const rin = await ev(DS, `(function(){ var r = window.__RF.renderAndMask('shot_h${hi}_idle', '${dir}', 1, 'idle', 0, 320); window.__adv.render(); return r.drawn; })()`);
      const s = await shot(DS, `ev_runfix_${EXPECT_HERO_IDS[hi]}_idle.png`, clip);
      shots.push({ ...s, hero: EXPECT_HERO_IDS[hi], frame: 'idle', drawn: rin[0], drawnCount: rin.length, expectDrawn: `sprites/heroes/${dir}/base/base_0.png` });
    }
  }
  chk('D8', '截图证据：hero1(赤霄)/hero2(凛晶) 各 run_0..3 + idle、hero5(零·影，复用 hero3_yezhi) run_1，均为「当前帧=目标素材」干净渲染（3× 放大裁切）',
    shots.every(s => s.drawnCount === 1 && s.drawn === s.expectDrawn) && shots.every(s => s.bytes > 8000),
    shots);

  // ==================== 单文件版（海岸疾跑冒险版.html）====================
  const B = await openTarget('single', SINGLE);
  const BS = B.sid;
  await ev(BS, PAGE_INSTALL);

  const b0 = await ev(BS, `(function(){
    var a=window.__adv,G=a.G,c=document.getElementById('game');
    var ad=window.__ASSET_DATA__||{};
    var keys=Object.keys(ad);
    var run=keys.filter(function(k){return /sprites\\/heroes\\/hero\\d_[a-z]+\\/run\\/run_[0-3]\\.png$/.test(k);});
    var old=keys.filter(function(k){return /sprites\\/heroes\\/hero\\d_[a-z]+\\/(actions\\/actions_[01]|moves\\/moves_0|base\\/base_[12])\\.png$/.test(k);});
    var dataUri=keys.every(function(k){return String(ad[k]).indexOf('data:image/')===0;});
    return { state:G.state, imgs:Object.keys(a.IMG).length, fails:G.loadFails.length, adKeys:keys.length, run:run.length, old:old.length, dataUri:dataUri,
      cw:c.width, ch:c.height, heroes:window.__RF.heroInfo().map(function(h){return {id:h.id, run:h.run.map(function(k){return k.split('/').slice(-2).join('/');}), imgs:h.imgs};}) };
  })()`);
  const b0ok = b0.state === 'menu' && b0.imgs === 150 && b0.fails === 0 && b0.adKeys === 150 && b0.run === 16 && b0.old === 0 && b0.dataUri &&
    b0.heroes.every((h, i) => h.run.join(',') === 'run/run_0.png,run/run_1.png,run/run_2.png,run/run_3.png' && h.imgs.every(s => s === '96x64'));
  chk('B0', '单文件版加载：menu / 150 图 0 失败 / __ASSET_DATA__ 150 项全为 data:image / 16 张新 run 在表内、旧跑动帧 0 残留 / 5 英雄 run 96×64 已解码', b0ok, b0);

  const bR = [], bL = [];
  for (let hi = 0; hi < 5; hi++) {
    bR.push(await ev(BS, `window.__RF.doRun(${hi}, 1, 36)`));
    bL.push(await ev(BS, `window.__RF.doRun(${hi}, -1, 36)`));
  }
  chk('B1', '单文件版 5 英雄右/左真跑 36 步：只画 run_0..3（bad=0）、0→1→2→3 循环、a=±1、尺寸恒 196.8×131.2', checkRun(bR, 1) && checkRun(bL, -1), { R: bR.map(slim), L: bL.map(slim) });

  // 单文件版 hero1 逐帧渲染像素（与开发页对照）
  await ev(BS, `(function(){ window.__RF.begin(0); window.__RF.st.skip=null; return 1; })()`);
  const bFrames = [];
  for (let fi = 0; fi < 4; fi++) bFrames.push(await ev(BS, `window.__RF.renderAndMask('b_r${fi}', 'hero1_chixiao', 1, 'run', ${fi})`));
  const bIdle = await ev(BS, `window.__RF.renderAndMask('b_idle', 'hero1_chixiao', 1, 'idle', 0)`);
  const bCompare = (() => {
    const dev = perHero[0];
    const same = bFrames.every((r, i) => r.bottomY === dev.frames[i].bottomY && r.height === dev.frames[i].height && r.px === dev.frames[i].px && r.a === 1 &&
      r.drawn[0] === `sprites/heroes/hero1_chixiao/run/run_${i}.png`) && bIdle.height === dev.idle.height && bIdle.bottomY === dev.idle.bottomY &&
      bFrames.every((r, i) => r.drawn.length === 1) && bIdle.drawn.length === 1;
    return { same, single: { bottom: bFrames.map(r => r.bottomY), h: bFrames.map(r => r.height), px: bFrames.map(r => r.px), idleH: bIdle.height },
      dev: { bottom: dev.frames.map(r => r.bottomY), h: dev.frames.map(r => r.height), px: dev.frames.map(r => r.px), idleH: dev.idle.height } };
  })();
  chk('B2', '单文件版 hero1 逐帧画布像素与开发页逐项一致（脚底 605、高度、像素数、待机高度；每帧只画目标 run_i）', bCompare.same, bCompare);

  // 单文件版 hero5（复用 hero3_yezhi）截图
  await ev(BS, `(function(){ window.__RF.begin(4); window.__RF.st.skip=null; window.__adv.render(); return 1; })()`);

  // ==================== 手机端 844×390 @DPR2（触屏仿真）跑动 ====================
  const Mo = await openTarget('mobile', BASE, { w: 844, h: 390, dpr: 2, mobile: true, touch: true });
  const MS = Mo.sid;
  await ev(MS, PAGE_INSTALL);
  const m0 = await ev(MS, `(function(){ var a=window.__adv,G=a.G,c=document.getElementById('game'); return { state:G.state, cw:c.width, ch:c.height, dpr:devicePixelRatio, touch:G.touch, imgs:Object.keys(a.IMG).length, fails:G.loadFails.length }; })()`);
  chk('M0', '手机 844×390@DPR2：后备缓冲 2560×1440、touch=true、150 图 0 失败', m0.state === 'menu' && m0.cw === 2560 && m0.ch === 1440 && m0.dpr === 2 && m0.touch === true && m0.imgs === 150 && m0.fails === 0, m0);

  const mR = [], mL = [];
  for (const hi of [0, 3]) { mR.push(await ev(MS, `window.__RF.doRun(${hi}, 1, 36)`)); mL.push(await ev(MS, `window.__RF.doRun(${hi}, -1, 36)`)); }
  const mChk = (list, sign) => list.every(r => r.n >= 30 && r.bad === 0 && r.unique.join(',') === '0,1,2,3' && r.cyclic === true &&
    Object.keys(r.a).length === 1 && r.a[String(2 * sign)] === r.n && Object.keys(r.sizes).length === 1 && Object.keys(r.sizes)[0] === '196.8x131.2');
  chk('M1', '手机 DPR2 下真跑（hero1 赤霄 + hero4 量子，右/左各 36 步）：只画 run_0..3、0→1→2→3 循环、transform.a=+2（右）/ -2（左）、尺寸仍 196.8×131.2（逻辑尺寸不随 DPR 变）', mChk(mR, 1) && mChk(mL, -1), { R: mR.map(slim), L: mL.map(slim) });

  await ev(MS, `(function(){ window.__RF.doRun(0, 1, 14); return 1; })()`);
  const mshot = await shot(MS, 'ev_runfix_mobile_run_right.png');
  chk('M2', '手机横屏跑动截图落盘（844×390@DPR2，新 run 帧）', mshot.bytes > 20000, mshot);

  // ==================== 报错统计 ====================
  const dErr = { console: consoleErrors[DS] || [], page: pageErrors[DS] || [] };
  const bErr = { console: consoleErrors[BS] || [], page: pageErrors[BS] || [] };
  const mErr = { console: consoleErrors[MS] || [], page: pageErrors[MS] || [] };
  chk('Z1', '开发页 + 单文件页 + 手机 DPR2 页全程 console.error = 0、pageerror = 0', dErr.console.length === 0 && dErr.page.length === 0 && bErr.console.length === 0 && bErr.page.length === 0 && mErr.console.length === 0 && mErr.page.length === 0, { dErr, bErr, mErr });

  const summary = {
    url: BASE, single: SINGLE, chrome: ver.Browser, time: new Date().toISOString(),
    total: results.length, pass: results.filter(r => r.pass).length, fail: results.filter(r => !r.pass).length,
    results, errors: { dev: dErr, single: bErr, mobile: mErr }, shots
  };
  fs.writeFileSync(path.join(HERE, 'runfix_probe_result.json'), JSON.stringify(summary, null, 2));
  console.log(`\n===== 汇总 total=${summary.total} pass=${summary.pass} fail=${summary.fail} =====`);
  results.filter(r => !r.pass).forEach(r => console.log('  FAILED: ' + r.id + ' ' + r.name));

  ws.close();
  try { await send('Browser.close', {}, null); } catch (e) { }
  chrome.kill();
  process.exit(summary.fail === 0 ? 0 : 1);
})().catch((e) => { console.error('RUNFIX PROBE CRASH', e); try { chrome.kill(); } catch (e2) { } process.exit(2); });
