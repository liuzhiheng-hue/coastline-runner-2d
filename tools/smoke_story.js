// 故事模式无头冒烟测试：用最小 DOM 垫片跑 src/story-data.js + src/adventure.js，
// 走「标题 → 选英雄 → 归潮村 → 风蚀站一路向右 → 交互 → 存档」，任何绘制/逻辑抛错都会打印出来。
// 用法：node tools/smoke_story.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function makeCtx(canvas) {
  const grad = { addColorStop() {} };
  const store = {
    canvas: canvas, font: '10px sans-serif', fillStyle: '#000', strokeStyle: '#000',
    globalAlpha: 1, lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', miterLimit: 10,
    textAlign: 'left', textBaseline: 'alphabetic', shadowBlur: 0, shadowColor: '#000',
    globalCompositeOperation: 'source-over', imageSmoothingEnabled: true, filter: 'none',
    direction: 'ltr'
  };
  const noop = function () {};
  return new Proxy(store, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'measureText') return function () { return { width: 8, actualBoundingBoxAscent: 6, actualBoundingBoxDescent: 2 }; };
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') return function () { return grad; };
      if (k === 'getImageData' || k === 'createImageData') return function (a, b, w, h) {
        w = w || 1; h = h || 1;
        return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
      };
      if (k === 'getLineDash') return function () { return []; };
      return noop;
    },
    set(t, k, v) { t[k] = v; return true; }
  });
}

function makeCanvas(w, h) {
  const c = {
    width: w || 1280, height: h || 720, style: {},
    clientWidth: w || 1280, clientHeight: h || 720,
    addEventListener() {}, removeEventListener() {}, focus() {}, blur() {},
    getBoundingClientRect() { return { left: 0, top: 0, width: c.clientWidth, height: c.clientHeight }; },
    toDataURL() { return ''; }
  };
  c.getContext = function () { if (!c.__ctx) c.__ctx = makeCtx(c); return c.__ctx; };
  return c;
}

const listeners = { keydown: [], keyup: [], blur: [], mousedown: [], mousemove: [], resize: [] };
const docListeners = { keydown: [], keyup: [], click: [] };
let clock = 1000;
let rafQueue = [];

const gameCanvas = makeCanvas(1280, 720);
const document = {
  readyState: 'complete',
  title: 'smoke',
  documentElement: { style: {} },
  body: { style: {}, classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } }, appendChild() {}, innerText: '' },
  getElementById(id) { return id === 'game' ? gameCanvas : null; },
  createElement(tag) { return tag === 'canvas' ? makeCanvas(64, 64) : { style: {}, appendChild() {}, innerText: '', setAttribute() {} }; },
  addEventListener(t, f) { (docListeners[t] = docListeners[t] || []).push(f); },
  removeEventListener() {},
  querySelector() { return null; },
  querySelectorAll() { return []; }
};

const storage = {};
const localStorage = {
  getItem(k) { return Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null; },
  setItem(k, v) { storage[k] = String(v); },
  removeItem(k) { delete storage[k]; }
};

class ImageShim {
  constructor() { this.width = 64; this.height = 64; this.naturalWidth = 64; this.naturalHeight = 64; this.complete = false; }
  set src(v) { this._src = v; this.complete = true; if (this.onload) this.onload(); }
  get src() { return this._src || ''; }
  addEventListener(t, f) { if (t === 'load') this.onload = f; }
}

const windowObj = {
  devicePixelRatio: 1,
  innerWidth: 1280,
  innerHeight: 720,
  location: { search: '', href: 'file:///story.html' },
  navigator: { userAgent: 'node-smoke', maxTouchPoints: 0 },
  __STORY_MODE__: 1,
  addEventListener(t, f) { (listeners[t] = listeners[t] || []).push(f); },
  removeEventListener() {},
  setTimeout: setTimeout,
  clearTimeout: clearTimeout,
  requestAnimationFrame(cb) { rafQueue.push(cb); return rafQueue.length; },
  cancelAnimationFrame() {},
  Image: ImageShim,
  localStorage: localStorage,
  performance: { now() { return clock; } },
  matchMedia() { return { matches: false, addEventListener() {} }; }
};
windowObj.window = windowObj;

const sandbox = {
  window: windowObj,
  document,
  localStorage,
  Image: ImageShim,
  performance: windowObj.performance,
  requestAnimationFrame: windowObj.requestAnimationFrame,
  cancelAnimationFrame: windowObj.cancelAnimationFrame,
  navigator: windowObj.navigator,
  location: windowObj.location,
  setTimeout, clearTimeout, console, Math, Date, JSON, parseInt, parseFloat, isNaN, Uint8ClampedArray, Uint8Array, Float32Array
};
vm.createContext(sandbox);

const root = path.join(__dirname, '..', 'src');

// 素材表在打包单文件里是 <script id="asset-data">，dev 页没有；从打包产物里取出来喂给垫片
const bundle = path.join(__dirname, '..', '归潮海岸余烬.html');
const m = /<script id="asset-data">([\s\S]*?)<\/script>/.exec(fs.readFileSync(bundle, 'utf8'));
vm.runInContext(m[1], sandbox, { filename: 'asset-data' });

for (const f of ['story-data.js', 'adventure.js']) {
  const code = fs.readFileSync(path.join(root, f), 'utf8');
  vm.runInContext(code, sandbox, { filename: f });
}

function pump(frames, ms) {
  ms = ms || 16.7;
  for (let i = 0; i < frames; i++) {
    const batch = rafQueue; rafQueue = [];
    clock += ms;
    for (const cb of batch) cb(clock);
  }
}

function key(code, type) {
  const ev = { code: code, key: code, repeat: false, preventDefault() {}, clientX: 640, clientY: 360, button: 0 };
  const list = (type === 'keydown' ? listeners.keydown : listeners.keyup) || [];
  for (const f of list) f(ev);
  if (type === 'keydown') for (const f of docListeners.keydown || []) f(ev);
}

const api = () => (windowObj.__story ? windowObj.__story() : null);
const out = { steps: [], errors: [] };

function step(name, fn) {
  try {
    const v = fn();
    out.steps.push({ step: name, ok: true, value: v === undefined ? null : v });
    return v;
  } catch (e) {
    out.errors.push({ step: name, err: e && e.message, stack: (e && e.stack || '').split('\n').slice(0, 4).join(' | ') });
    return null;
  }
}

// 1) 加载与标题
(async function run() {
  await new Promise(function (r) { setTimeout(r, 0); });
  pump(120);

step('boot', () => (api() ? { hasApi: true, ui: api().state && api().state.ui, scene: api().scene() } : { hasApi: false }));

// 2) 标题 → 新旅程 → 选英雄
step('title_confirm', () => { key('Enter', 'keydown'); pump(3); key('Enter', 'keyup'); return api().state.ui; });
step('hero_pick', () => { key('ArrowRight', 'keydown'); pump(2); key('ArrowRight', 'keyup'); key('ArrowUp', 'keydown'); pump(2); key('ArrowUp', 'keyup'); key('Enter', 'keydown'); pump(3); key('Enter', 'keyup'); return { ui: api().state.ui, scene: api().scene() }; });

// 3) 归潮村：走到岑伯面前按 E
step('village_walk', () => {
  key('ArrowRight', 'keydown'); pump(40); key('ArrowRight', 'keyup'); pump(2);
  return { scene: api().scene(), target: api().target() };
});
step('village_interact', () => { key('KeyE', 'keydown'); pump(3); key('KeyE', 'keyup'); pump(2); return { panel: api().panel, dlg: api().dlg }; });
step('village_advance', () => { for (let i = 0; i < 12; i++) { key('Enter', 'keydown'); pump(2); key('Enter', 'keyup'); } return { panel: api().panel, ui: api().state.ui }; });

// 4) 进风蚀站
step('enter_w1', () => { api().enter('w1'); pump(4); return { scene: api().scene(), target: api().target(), coins: api().coins() }; });

// 5) 一路向右：每 60 帧记录一次位置/目标，遇 E 可交互就按一次
step('walk_right', () => {
  const log = [];
  key('ArrowRight', 'keydown');
  for (let seg = 0; seg < 26; seg++) {
    pump(50);
    const t = api().target();
    const s = api().state;
    log.push({ seg: seg, x: Math.round(s.flags.px || 0), zone: s.zone, target: t, panel: api().panel });
    if (t) {
      key('KeyE', 'keydown'); pump(4); key('KeyE', 'keyup'); pump(4);
      log.push({ seg: seg, afterE: { target: t, panel: api().panel, dlg: (api().dlg || '').slice(0, 40) } });
      // 把对话/面板一路推进到关闭（不再按 Esc，避免误开暂停面板）
      for (let i = 0; i < 14 && (api().panel || api().dlg); i++) { key('Enter', 'keydown'); pump(2); key('Enter', 'keyup'); pump(2); }
      key('ArrowRight', 'keydown');
    }
  }
  key('ArrowRight', 'keyup');
  return log;
});

step('final', () => ({ scene: api().scene(), panel: api().panel, coins: api().coins(), flags: Object.keys(api().state.flags).length, chests: Object.keys(api().state.chests).length }));

// 5c) NPC 交互抽测：有活怪时应只说拒绝语，清怪后给一次性奖励
step('npc_probe', () => {
  const rows = [];
  api().enter('w1'); pump(4);
  rows.push({ phase: 'scene', scene: api().scene(), coins: api().coins() });
  api().heal();
  for (const px of [690, 1120, 1245, 1900]) {
    api().pos(px); pump(6);
    const tgt = api().target();
    key('KeyE', 'keydown'); pump(2); key('KeyE', 'keyup'); pump(3);
    rows.push({ phase: 'alive', target: tgt, dlg: (api().dlg || '').slice(0, 24), dbg: api().dbgNpc(String(tgt || '').split(':')[1]) });
    for (let i = 0; i < 10 && (api().panel || api().dlg); i++) { key('Enter', 'keydown'); pump(2); key('Enter', 'keyup'); pump(2); }
  }
  api().clearMobs();
  const coinsBefore = api().coins();
  for (const px of [690, 1120, 1245, 1900]) {
    api().heal(); api().pos(px); pump(6);
    const tgt = api().target();
    key('KeyE', 'keydown'); pump(2); key('KeyE', 'keyup'); pump(3);
    rows.push({ phase: 'cleared', target: tgt, dlg: (api().dlg || '').slice(0, 24), coins: api().coins() });
    for (let i = 0; i < 12 && (api().panel || api().dlg); i++) { key('Enter', 'keydown'); pump(2); key('Enter', 'keyup'); pump(2); }
  }
  return { rows: rows, coinsBefore: coinsBefore, coinsAfter: api().coins() };
});


// 5b) 地形抽查：斜坡/台地是否贴地、不陷不飞
step('terrain', () => {
  const probes = [];
  const at = [0, 900, 1500, 1600, 1700, 1820, 1900, 1980, 2100, 2300, 2600];
  for (const x0 of at) {
    api().pos(x0); pump(30);
    probes.push(api().pos());
  }
  return probes;
});

// 6) 存档：写一遍再读
step('save', () => { api().coins(api().coins()); const raw = localStorage.getItem('coast_story_v1'); return { key: 'coast_story_v1', bytes: raw ? raw.length : 0 }; });

console.log(JSON.stringify(out, null, 2));
if (out.errors.length) { console.log('FAILED'); process.exit(1); }
console.log('OK');
})();



