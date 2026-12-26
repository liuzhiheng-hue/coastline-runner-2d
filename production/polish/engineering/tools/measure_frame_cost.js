// 无浏览器帧成本测量：在 node vm 里用 mock Canvas2D 真跑 src/adventure.js，
// 统计典型画面每帧的 Canvas API 调用量（重绘/渐变/文字/合成/状态切换）与逻辑耗时、堆分配。
// 用法: node --expose-gc production/polish/engineering/tools/measure_frame_cost.js
// 说明：mock ctx 不做光栅化，因此只测「调用次数 / 状态切换 / JS 逻辑耗时 / 分配」，不代表 GPU 光栅化耗时。
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'src', 'adventure.js'), 'utf8');

let counting = false;
const counters = {};
function bump(name, n) { if (counting) counters[name] = (counters[name] || 0) + (n || 1); }
function reset() { for (const k in counters) delete counters[k]; }

const GRAD_METHODS = ['createLinearGradient', 'createRadialGradient'];
const PATH_METHODS = ['beginPath', 'moveTo', 'lineTo', 'arcTo', 'arc', 'ellipse', 'closePath', 'rect', 'quadraticCurveTo', 'bezierCurveTo'];
const PAINT_METHODS = ['fill', 'stroke', 'fillRect', 'strokeRect', 'fillText', 'strokeText', 'clip', 'clearRect', 'drawImage'];
const STATE_METHODS = ['save', 'restore', 'translate', 'scale', 'rotate', 'setLineDash', 'setTransform', 'transform'];
const STATE_PROPS = ['fillStyle', 'strokeStyle', 'font', 'globalAlpha', 'globalCompositeOperation', 'imageSmoothingEnabled', 'lineWidth', 'textAlign', 'textBaseline', 'lineJoin', 'lineCap'];

function makeGrad() { const g = { addColorStop() { bump('addColorStop'); } }; return g; }
function makeCtx() {
  const target = {
    canvas: null,
    measureText(s) { bump('measureText'); return { width: String(s).length * 10 }; },
  };
  for (const m of GRAD_METHODS) target[m] = function () { bump(m); return makeGrad(); };
  for (const m of PATH_METHODS) target[m] = function () { bump('path.' + m); };
  for (const m of STATE_METHODS) target[m] = function () { bump(m); };
  for (const m of PAINT_METHODS) target[m] = function () { bump(m); };
  // 额外统计「填充面积」（像素覆盖率 = GPU 填充率的代理指标）；按 translate 栈把目标矩形裁到画布内
  let curTx = 0, curTy = 0; const txStack = [];
  const clipArea = (x, y, w, h) => {
    const x0 = curTx + x, y0 = curTy + y;
    const ax = Math.max(x0, 0), ay = Math.max(y0, 0);
    const bx = Math.min(x0 + Math.abs(w), 1280), by = Math.min(y0 + Math.abs(h), 720);
    return Math.max(0, bx - ax) * Math.max(0, by - ay);
  };
  target.fillRect = function (x, y, w, h) { bump('fillRect'); bump('px.fillRect', clipArea(x, y, w, h)); };
  target.drawImage = function (img, a, b, c, d) {
    bump('drawImage');
    if (arguments.length >= 5) bump('px.drawImage', clipArea(a, b, c, d));
    else bump('px.drawImage', clipArea(0, 0, img && img.width || 0, img && img.height || 0));
  };
  target.fill = function () { bump('fill'); };
  target.stroke = function () { bump('stroke'); };
  target.save = function () { bump('save'); txStack.push([curTx, curTy]); };
  target.restore = function () { bump('restore'); const s = txStack.pop(); if (s) { curTx = s[0]; curTy = s[1]; } };
  target.translate = function (dx, dy) { bump('translate'); curTx += dx; curTy += dy; };
  target.setTransform = function (a, b, c, d, e, f) { bump('setTransform'); curTx = e || 0; curTy = f || 0; };
  const props = {};
  for (const p of STATE_PROPS) props[p] = undefined;
  return new Proxy(target, {
    get(t, p) {
      if (p in t) return t[p];
      if (p in props) return props[p];
      return t[p];
    },
    set(t, p, v) {
      if (STATE_PROPS.includes(p)) { bump('set.' + p); props[p] = v; return true; }
      t[p] = v; return true;
    },
  });
}

const ctx = makeCtx();
const canvas = {
  width: 1280, height: 720, style: {},
  getContext() { return ctx; },
  addEventListener() { }, removeEventListener() { },
  getBoundingClientRect() { return { left: 0, top: 0, width: 1280, height: 720 }; },
};
ctx.canvas = canvas;

class ImageMock {
  constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; this._src = ''; }
  set src(v) {
    this._src = v;
    this.width = /maps\//.test(v) ? 1600 : 100;
    this.height = /maps\//.test(v) ? 900 : 100;
    if (this.onload) this.onload();
  }
  get src() { return this._src; }
}

const listeners = {};
const sandbox = {
  console,
  Math, Date, JSON, Promise, Object, Array, String, Number, Boolean, RegExp, Error, TypeError, isNaN, parseInt, parseFloat,
  setTimeout, clearTimeout,
  performance: { now: () => Number(process.hrtime.bigint() / 1000n) / 1000 },
  requestAnimationFrame: () => 0,
  Image: ImageMock,
  document: {
    readyState: 'complete',
    getElementById: (id) => (id === 'game' ? canvas : null),
    addEventListener() { },
    body: { classList: { toggle() { } } },
  },
  navigator: { maxTouchPoints: 0 },
  localStorage: { _d: {}, getItem(k) { return this._d[k] || null; }, setItem(k, v) { this._d[k] = String(v); } },
  location: { search: '' },
};
sandbox.window = sandbox;
sandbox.window.addEventListener = (t, f) => { (listeners[t] = listeners[t] || []).push(f); };
sandbox.window.matchMedia = () => ({ matches: false });
sandbox.window.innerWidth = 1280; sandbox.window.innerHeight = 720;
sandbox.window.requestAnimationFrame = sandbox.requestAnimationFrame;
sandbox.self = sandbox;

vm.createContext(sandbox);
vm.runInContext(SRC, sandbox, { filename: 'adventure.js' });

(async () => {
  await new Promise(r => setTimeout(r, 10));
  const adv = sandbox.window.__adv;
  const G = adv.G;
  console.log('boot 后状态:', G.state, ' 已加载图片:', Object.keys(adv.IMG).length);

  // ---------- 场景构造 ----------
  function measure(label, nFrames, setup, perFrame) {
    if (setup) setup();
    reset(); counting = true;
    const t0 = process.hrtime.bigint();
    for (let i = 0; i < nFrames; i++) {
      if (perFrame) perFrame(i);
      adv.step(1);
      adv.render();
    }
    const t1 = process.hrtime.bigint();
    counting = false;
    const ms = Number(t1 - t0) / 1e6 / nFrames;
    const snap = {};
    for (const k in counters) snap[k] = +(counters[k] / nFrames).toFixed(1);
    return { label, msPerFrame: +ms.toFixed(3), snap };
  }

  const results = [];
  // 1) 菜单帧
  adv.menu(); adv.render();
  results.push(measure('menu 菜单', 120, null, () => { }));
  // 2) 普通关卡战斗（小怪在场）
  results.push(measure('play 关卡战斗', 240, () => { adv.start(0, 0); adv.setInput({ right: true }); }, (i) => { adv.setInput({ right: (i % 60) < 50 }); if (i % 30 === 0) adv.G.just.attack = true; }));
  // 3) Boss 战（陨石/弹幕/冲击波同时在场，含演出帧）
  results.push(measure('boss 战（弹幕+陨石+特效）', 240, () => {
    adv.start(0, 0); adv.god(true); adv.toBoss(); adv.step(1);
    G.boss.awake = true; G.boss.state = 'idle'; G.boss.t = 0.2;
  }, (i) => {
    adv.god(true);
    if (i % 20 === 0) { adv.forceAttack(['meteor', 'wave', 'barrage', 'sweep', 'summon'][i / 20 % 5]); }
    adv.setInput({ right: i % 80 < 30, left: i % 80 >= 40 });
    if (i % 15 === 0) { G.just.attack = true; }
    if (i % 40 === 5) { adv.gauge(100); G.just.ult = true; }
  }));
  // 4) 结算面板
  results.push(measure('victory 结算面板', 60, () => { G.state = 'victory'; G.grade = 'S'; G.boss.dead = true; }, () => { }));

  for (const r of results) {
    const s = r.snap;
    const total = Object.keys(s).filter(k => !k.startsWith('px.')).reduce((a, k) => a + s[k], 0);
    console.log('\n=== ' + r.label + ' === 逻辑+render 调用耗时 ' + r.msPerFrame + ' ms/帧（node，无光栅化）');
    console.log('  总 API 调用/帧:', total);
    console.log('  drawImage:', s.drawImage || 0, ' fillRect:', s.fillRect || 0, ' fillText:', s.fillText || 0, ' strokeText:', s.strokeText || 0);
    console.log('  createLinearGradient:', s.createLinearGradient || 0, ' addColorStop:', s.addColorStop || 0, ' createRadialGradient:', s.createRadialGradient || 0);
    console.log('  save:', s.save || 0, ' restore:', s.restore || 0, ' clip:', s.clip || 0, ' path 顶点操作:', (s['path.moveTo'] || 0) + (s['path.lineTo'] || 0) + (s['path.arc'] || 0) + (s['path.ellipse'] || 0) + (s['path.arcTo'] || 0) + (s['path.bezierCurveTo'] || 0));
    console.log('  fill/stroke:', (s.fill || 0) + (s.stroke || 0), ' 状态属性写入:', Object.keys(s).filter(k => k.startsWith('set.')).reduce((a, k) => a + s[k], 0));
    console.log('  字体设置(set.font):', s['set.font'] || 0, ' composite 切换:', s['set.globalCompositeOperation'] || 0, ' smoothing 切换:', s['set.imageSmoothingEnabled'] || 0);
    const pxFill = (s['px.fillRect'] || 0), pxImg = (s['px.drawImage'] || 0);
    console.log('  像素覆盖/帧: fillRect ' + (pxFill / (1280 * 720)).toFixed(2) + ' 屏 + drawImage ' + (pxImg / (1280 * 720)).toFixed(2) + ' 屏 = ' + ((pxFill + pxImg) / (1280 * 720)).toFixed(2) + ' 屏/帧');
  }

  // ---------- 逻辑 update 纯耗时 ----------
  adv.start(0, 0); adv.god(true); adv.toBoss(); G.boss.awake = true;
  const N = 6000;
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < N; i++) { adv.god(true); if (i % 20 === 0) adv.forceAttack(['meteor', 'wave', 'summon'][i / 20 % 3]); adv.step(1); }
  const t1 = process.hrtime.bigint();
  console.log('\n纯 update 逻辑耗时 (Boss 战链路):', (Number(t1 - t0) / 1e6 / N).toFixed(4), 'ms/步 (含 mock ctx 无 render)');

  // ---------- 堆分配估算（每帧 GC 压力）----------
  if (global.gc) {
    adv.menu(); adv.render();
    adv.start(0, 0); adv.god(true); adv.toBoss(); G.boss.awake = true;
    for (let i = 0; i < 200; i++) { adv.god(true); adv.step(1); adv.render(); }
    global.gc(); const h0 = process.memoryUsage().heapUsed;
    const M = 600;
    for (let i = 0; i < M; i++) { adv.god(true); if (i % 20 === 0) adv.forceAttack('meteor'); adv.step(1); adv.render(); }
    const h1 = process.memoryUsage().heapUsed; counting = false;
    console.log('Boss 战 每帧 JS 堆分配 ≈', ((h1 - h0) / M / 1024).toFixed(1), 'KB/帧（[0,' + (0) + '] 为未触发 GC 的净增长，含 survivor 噪声）');
    global.gc();
    const h2 = process.memoryUsage().heapUsed;
    console.log('  强制 GC 后净增量 ≈', ((h2 - h0) / M / 1024).toFixed(2), 'KB/帧（≈ 稳态每帧真正存活的对象）');
  } else {
    console.log('（未用 --expose-gc，跳过堆分配测量）');
  }

  // ---------- 峰值俯冲：不同出招节奏下的对象峰值 ----------
  adv.start(0, 0); adv.god(true); adv.toBoss(); G.boss.awake = true;
  let peak = { fx: 0, parts: 0, texts: 0, orbs: 0, warn: 0, meteors: 0, rocks: 0, timers: 0, mobs: 0 };
  for (let i = 0; i < 3600; i++) {
    adv.god(true);
    // 每 ~0.62s 强制一次出招（> windup 0.35s，保证真的执行 executeBossAttack）
    if (i % 39 === 0) adv.forceAttack(['meteor', 'barrage', 'summon', 'wave', 'sweep'][(i / 39) % 5]);
    adv.step(1); adv.render();
    peak.fx = Math.max(peak.fx, G.fx.length); peak.parts = Math.max(peak.parts, G.parts.length);
    peak.texts = Math.max(peak.texts, G.texts.length); peak.orbs = Math.max(peak.orbs, G.orbs.length);
    peak.warn = Math.max(peak.warn, G.warnRings.length); peak.meteors = Math.max(peak.meteors, G.meteors.length);
    peak.rocks = Math.max(peak.rocks, G.rocks.length); peak.timers = Math.max(peak.timers, G.timers.length);
    peak.mobs = Math.max(peak.mobs, G.mobs.length);
  }
  console.log('\n高压 58s 模拟（每 0.62s 一次 Boss 出招，Boss 打不死玩家）对象峰值:', JSON.stringify(peak));
  console.log('代码中 G.fx / G.parts / G.texts / G.orbs / G.warnRings / G.meteors 均无长度上限，峰值随出招与道具触发频率线性增长');

  // 极限：一次性堆叠（大招 + 油桶爆炸 + 自爆精英 + Boss 死亡 同帧）的瞬时对象数
  adv.start(0, 0); adv.god(true); adv.toBoss(); G.boss.awake = true;
  adv.step(2);
  // 触发 Boss 死亡（40 粒子 + 3 个大特效）
  adv.hitBoss(9999);
  adv.render();
  console.log('Boss 死亡瞬间: fx=' + G.fx.length + ' parts=' + G.parts.length + ' texts=' + G.texts.length + ' (drawFxLayer 会遍历 G.fx 两遍: back/front)');
})().catch(e => { console.error('HARNESS ERROR', e); process.exit(1); });
