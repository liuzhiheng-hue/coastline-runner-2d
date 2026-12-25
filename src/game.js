/* ============================================================
 * 海岸疾跑 2D · 末世废墟
 * 像素横版跑酷（3/4 侧视），方向键自由控制
 * 说明：角色 / Boss / 小怪 用像素化精灵，技能特效用未像素化原图（webp）
 * ============================================================ */
(function () {
  'use strict';

  // ==================== 基础常量 ====================
  var W = 1280, H = 720;
  var GROUND_TOP = 505;   // 地面带顶部
  var GY = 606;           // 角色脚底基准线
  var GRAV = 2300, JUMP_V = -820, DJUMP_V = -745, MAX_FALL = 1500;
  var P_SPEED = 315;
  var ROLL_TIME = 0.52;
  var METER_PX = 20;
  var STAGE_M = 700;
  var STAGE_PX = STAGE_M * METER_PX;
  var HERO_K = 2.0;
  var FONT = '"Microsoft YaHei","PingFang SC","Noto Sans SC","Hiragino Sans GB",sans-serif';
  var SAVE_KEY = 'coastline2d_v1';

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(rand(a, b + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function easeOut(p) { return 1 - (1 - p) * (1 - p); }

  // ==================== 素材键 ====================
  function HK(dir, st, i) { return 'sprites/heroes/' + dir + '/' + st + '/' + st + '_' + i + '.png'; }
  function BK(dir, st, i) { return 'sprites/bosses/' + dir + '/' + st + '/' + st + '_' + i + '.png'; }
  function MK(dir, st, i) { return 'sprites/mobs/' + dir + '/' + st + '/' + st + '_' + i + '.png'; }
  function FXK(name) { return 'fx/' + name + '.webp'; }

  var IMG = {};
  function assetUrl(key) {
    var d = window.__ASSET_DATA__;
    return (d && d[key]) ? d[key] : ('assets/' + key);
  }
  function collectKeys() {
    var keys = {};
    function add(k) { keys[k] = 1; }
    HERO_LIST.forEach(function (h) {
      ['idle', 'run', 'jump', 'roll', 'skill', 'ult', 'dead'].forEach(function (st) { h.frames[st].forEach(add); });
    });
    Object.keys(BOSS_DEFS).forEach(function (id) {
      var b = BOSS_DEFS[id];
      ['idle', 'windup', 'slam', 'big', 'rise', 'shield', 'hurt', 'enrage', 'burst'].forEach(function (st) {
        var v = b.frames[st]; if (!v) return;
        if (Array.isArray(v)) v.forEach(add); else add(v);
      });
    });
    Object.keys(MOB_DEFS).forEach(function (id) {
      var m = MOB_DEFS[id];
      Object.keys(m.frames).forEach(function (st) { m.frames[st].forEach(add); });
    });
    FX_NAMES.forEach(function (n) { add(FXK(n)); });
    MAP_LIST.forEach(function (m) { add(m.key); });
    return Object.keys(keys);
  }
  function loadImages(keys, onProgress) {
    var done = 0;
    return Promise.all(keys.map(function (k) {
      return new Promise(function (res) {
        var im = new Image();
        im.onload = function () { IMG[k] = im; done++; if (onProgress) onProgress(done, keys.length); res(); };
        im.onerror = function () { console.warn('[素材加载失败] ' + k); done++; if (onProgress) onProgress(done, keys.length); res(); };
        im.src = assetUrl(k);
      });
    }));
  }

  // ==================== 角色数据 ====================
  var HERO_LIST = [
    {
      id: 'chixiao', dir: 'hero1_chixiao', name: '赤霄', title: '焰刃', color: '#ff8a3d', color2: '#ffd166',
      mode: 'dash', dashDist: 150, invuln: 0.8, skillCd: 6.0, skillDmg: 12, ultDmg: 30,
      skillName: '焰刃突进', skillHint: '向前突进斩击，清掉沿途障碍（无敌 0.8 秒）',
      ultName: '烈焰环身', ultHint: '烈焰环身清场，Boss 战造成 30 伤害',
      castFx: 'sparks_gold', hitFx: 'fire_ring', ultFx: 'fire_ring', projFx: 'sparks_gold', stun: 0, stunName: '',
      frames: {
        idle: [HK('hero1_chixiao', 'base', 0)],
        run: [HK('hero1_chixiao', 'actions', 0), HK('hero1_chixiao', 'actions', 1), HK('hero1_chixiao', 'base', 1), HK('hero1_chixiao', 'base', 2)],
        jump: [0, 1, 2, 3, 4].map(function (i) { return HK('hero1_chixiao', 'jump', i); }),
        roll: [0, 1, 2, 3, 4].map(function (i) { return HK('hero1_chixiao', 'roll', i); }),
        skill: [HK('hero1_chixiao', 'cast', 1), HK('hero1_chixiao', 'cast', 3), HK('hero1_chixiao', 'cast', 3)],
        ult: [HK('hero1_chixiao', 'cast', 3), HK('hero1_chixiao', 'cast', 4), HK('hero1_chixiao', 'cast', 4)],
        dead: [HK('hero1_chixiao', 'base', 5)]
      }
    },
    {
      id: 'linjing', dir: 'hero2_linjing', name: '凛晶', title: '霜盾', color: '#7fd4ff', color2: '#d8f4ff',
      mode: 'shield', dashDist: 0, invuln: 2.2, skillCd: 7.0, skillDmg: 11, ultDmg: 28,
      skillName: '冰盾格挡', skillHint: '冰盾护身 2.2 秒，震碎周围障碍，Boss 战造成 11 伤害',
      ultName: '冰晶暴风雪', ultHint: '冰晶风暴清场并冻结 Boss 1.6 秒，造成 28 伤害',
      castFx: 'impact_ice', hitFx: 'impact_ice', ultFx: 'ring_ice', projFx: 'sparks_ice', stun: 1.6, stunName: '冻结',
      frames: {
        idle: [HK('hero2_linjing', 'base', 0)],
        run: [HK('hero2_linjing', 'actions', 0), HK('hero2_linjing', 'actions', 1), HK('hero2_linjing', 'base', 1), HK('hero2_linjing', 'base', 2)],
        jump: [0, 1, 2, 3, 4].map(function (i) { return HK('hero2_linjing', 'jump', i); }),
        roll: [0, 1, 2, 3, 4].map(function (i) { return HK('hero2_linjing', 'roll', i); }),
        skill: [HK('hero2_linjing', 'cast', 1), HK('hero2_linjing', 'cast', 3), HK('hero2_linjing', 'cast', 4)],
        ult: [HK('hero2_linjing', 'actions', 4), HK('hero2_linjing', 'cast', 4), HK('hero2_linjing', 'cast', 4)],
        dead: [HK('hero2_linjing', 'base', 5)]
      }
    },
    {
      id: 'yezhi', dir: 'hero3_yezhi', name: '夜织', title: '幽影', color: '#b07cff', color2: '#e2ccff',
      mode: 'leap', dashDist: 0, invuln: 1.1, skillCd: 6.0, skillDmg: 13, ultDmg: 28,
      skillName: '钩索摆荡', skillHint: '借钩索高高跃起（无敌 1.1 秒），清掉场上小怪与弹幕',
      ultName: '烟影迷踪', ultHint: '暗影烟雾清场，Boss 战造成 28 伤害',
      castFx: 'purple_slash', hitFx: 'purple_smoke', ultFx: 'purple_smoke', projFx: 'purple_slash', stun: 0, stunName: '',
      frames: {
        idle: [HK('hero3_yezhi', 'base', 0)],
        run: [HK('hero3_yezhi', 'actions', 0), HK('hero3_yezhi', 'actions', 1), HK('hero3_yezhi', 'base', 1), HK('hero3_yezhi', 'moves', 0)],
        jump: [0, 1, 2, 3, 4].map(function (i) { return HK('hero3_yezhi', 'jump', i); }),
        roll: [0, 1, 2, 3, 4].map(function (i) { return HK('hero3_yezhi', 'roll', i); }),
        skill: [HK('hero3_yezhi', 'cast', 1), HK('hero3_yezhi', 'cast', 3), HK('hero3_yezhi', 'cast', 3)],
        ult: [HK('hero3_yezhi', 'cast', 3), HK('hero3_yezhi', 'cast', 4), HK('hero3_yezhi', 'cast', 4)],
        dead: [HK('hero3_yezhi', 'base', 5)]
      }
    },
    {
      id: 'liangzi', dir: 'hero4_liangzi', name: '量子·跃', title: '光子', color: '#4ff0d0', color2: '#d2fff7',
      mode: 'dash', dashDist: 190, invuln: 0.9, skillCd: 7.0, skillDmg: 14, ultDmg: 28,
      skillName: '光子瞬移', skillHint: '光子瞬移（无敌 0.9 秒），清掉身前障碍，Boss 战造成 14 伤害',
      ultName: '时间凝滞', ultHint: '时间凝滞清场并定住 Boss 1.8 秒，造成 28 伤害',
      castFx: 'ring_photon', hitFx: 'vortex_photon', ultFx: 'vortex_photon', projFx: 'sparks_photon', stun: 1.8, stunName: '凝滞',
      frames: {
        idle: [HK('hero4_liangzi', 'base', 0)],
        run: [HK('hero4_liangzi', 'actions', 0), HK('hero4_liangzi', 'actions', 1), HK('hero4_liangzi', 'base', 1), HK('hero4_liangzi', 'base', 2)],
        jump: [0, 1, 2, 3, 4].map(function (i) { return HK('hero4_liangzi', 'jump', i); }),
        roll: [0, 1, 2, 3, 4].map(function (i) { return HK('hero4_liangzi', 'roll', i); }),
        skill: [HK('hero4_liangzi', 'cast', 1), HK('hero4_liangzi', 'cast', 3), HK('hero4_liangzi', 'cast', 3)],
        ult: [HK('hero4_liangzi', 'actions', 4), HK('hero4_liangzi', 'cast', 4), HK('hero4_liangzi', 'cast', 4)],
        dead: [HK('hero4_liangzi', 'base', 5)]
      }
    }
  ];

  // ==================== 地图数据 ====================
  var MAP_LIST = [
    {
      id: 'map1', key: 'maps/map1_ruin_city.webp', name: '坍塌都市主干道', sub: '废墟 · 主干道', boss: 'magma', bossName: '熔岩巨灵',
      accent: '#ffb347', mobs: { drone: 3, wolf: 3, cultist: 1.6, golem: 1.4 }
    },
    {
      id: 'map2', key: 'maps/map2_ruin_overpass.webp', name: '断裂高架', sub: '废墟 · 高架桥', boss: 'void', bossName: '虚空吞噬者',
      accent: '#b98bff', mobs: { drone: 3, wolf: 1.4, cultist: 3, golem: 1 }
    },
    {
      id: 'map3', key: 'maps/map3_ruin_village.webp', name: '城郊残村断桥', sub: '废墟 · 残村', boss: 'random', bossName: '随机 Boss',
      accent: '#e8c48a', mobs: { drone: 2, wolf: 2, cultist: 2, golem: 2 }
    }
  ];

  // ==================== Boss 数据 ====================
  var BOSS_DEFS = {
    magma: {
      id: 'magma', name: '熔岩巨灵', sub: '地底熔岩的暴君', hp: 100, x: 1012, targetH: 230, color: '#ff7a3c', color2: '#ffd166',
      frames: {
        idle: [BK('boss1_rongyan', 'actions', 0), BK('boss1_rongyan', 'actions', 5)],
        windup: [BK('boss1_rongyan', 'actions', 2), BK('boss1_rongyan', 'actions', 3)],
        slam: BK('boss1_rongyan', 'actions', 1),
        big: BK('boss1_rongyan', 'cast', 0),
        rise: BK('boss1_rongyan', 'state', 3),
        shield: null,
        hurt: BK('boss1_rongyan', 'state', 0),
        enrage: BK('boss1_rongyan', 'state', 1),
        burst: BK('boss1_rongyan', 'state', 2)
      },
      attacks: ['meteor', 'wave', 'summon', 'meteor', 'wave'],
      enrageText: '狂暴！'
    },
    void: {
      id: 'void', name: '虚空吞噬者', sub: '裂隙彼端的凝视者', hp: 110, x: 1000, targetH: 236, color: '#b07cff', color2: '#e2ccff',
      frames: {
        idle: [BK('boss2_xukong', 'actions', 0)],
        windup: [BK('boss2_xukong', 'actions', 1), BK('boss2_xukong', 'actions', 3)],
        slam: BK('boss2_xukong', 'actions', 4),
        big: BK('boss2_xukong', 'cast', 0),
        rise: BK('boss2_xukong', 'actions', 1),
        shield: BK('boss2_xukong', 'state', 3),
        hurt: BK('boss2_xukong', 'state', 2),
        enrage: BK('boss2_xukong', 'state', 2),
        burst: BK('boss2_xukong', 'state', 2)
      },
      attacks: ['barrage', 'sweep', 'shield', 'barrage', 'summon'],
      enrageText: '狂暴！'
    }
  };

  // ==================== 小怪数据 ====================
  var MOB_DEFS = {
    drone: {
      dir: 'mob1_drone', k: 1.48, hw: 28, hh: 20, fly: true, cy: 76, name: '机械蜂',
      frames: {
        idle: [MK('mob1_drone', 'actions', 0), MK('mob1_drone', 'actions', 1)],
        attack: [MK('mob1_drone', 'actions', 2), MK('mob1_drone', 'actions', 3)],
        dead: [MK('mob1_drone', 'state', 3)]
      }
    },
    wolf: {
      dir: 'mob2_ironwolf', k: 1.75, hw: 30, hh: 24, fly: false, cy: 24, name: '冲锋铁狼',
      frames: {
        idle: [0, 1, 2, 3, 4, 5].map(function (i) { return MK('mob2_ironwolf', 'actions', i); }),
        dead: [MK('mob2_ironwolf', 'state', 3)]
      }
    },
    cultist: {
      dir: 'mob3_cultist', k: 1.85, hw: 20, hh: 30, fly: true, cy: 56, name: '咒符浮士',
      frames: {
        idle: [MK('mob3_cultist', 'actions', 0)],
        attack: [MK('mob3_cultist', 'actions', 1), MK('mob3_cultist', 'actions', 2)],
        dead: [MK('mob3_cultist', 'state', 3)]
      }
    },
    golem: {
      dir: 'mob4_stonegolem', k: 2.25, hw: 32, hh: 31, fly: false, cy: 31, name: '岩甲投掷兵',
      frames: {
        idle: [MK('mob4_stonegolem', 'actions', 5), MK('mob4_stonegolem', 'actions', 0)],
        attack: [MK('mob4_stonegolem', 'actions', 1), MK('mob4_stonegolem', 'actions', 2)],
        dead: [MK('mob4_stonegolem', 'state', 3)]
      }
    }
  };

  // ==================== 特效名 ====================
  var FX_NAMES = ['dust', 'ring_white', 'dust_trail', 'afterimage', 'hit_red', 'shield_blue', 'sparks_gold', 'impact_burst', 'coin_heap',
    'fire_ring', 'meteor', 'lava_explosion', 'lava_crack', 'void_orb', 'purple_slash', 'purple_vortex', 'purple_smoke',
    'sparks_ice', 'ring_ice', 'impact_ice', 'sparks_photon', 'ring_photon', 'vortex_photon'];

  // ==================== 游戏状态 ====================
  var G = {
    ctx: null, state: 'loading', paused: false, time: 0, tGlobal: 0,
    heroIdx: 0, mapIdx: 0, map: null, bossId: 'magma', player: null, boss: null,
    worldX: 0, speed: 320, distM: 0, spawnT: 0,
    obstacles: [], mobs: [], orbs: [], coins: [], warnings: [], meteors: [], waves: [], shots: [], fx: [], parts: [], texts: [], timers: [],
    shakeT: 0, shakeMag: 0, flashT: 0,
    score: 0, coinCount: 0, kills: 0, warnT: 0, dyingT: 0, endT: 0,
    hotspots: [], hoverId: null, loading: 0, total: 0,
    best: 0, muted: false, debug: { invincible: false },
    inp: { left: false, right: false, up: false, down: false }, just: {}
  };

  // ==================== 存档 ====================
  function loadSave() {
    try {
      var s = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
      if (s && typeof s === 'object') {
        G.heroIdx = clamp(s.heroIdx | 0, 0, HERO_LIST.length - 1);
        G.mapIdx = clamp(s.mapIdx | 0, 0, MAP_LIST.length - 1);
        G.best = s.best | 0;
        G.muted = !!s.muted;
      }
    } catch (e) { /* file:// 下 localStorage 可能不可用，忽略 */ }
  }
  function saveState() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ heroIdx: G.heroIdx, mapIdx: G.mapIdx, best: G.best, muted: G.muted }));
    } catch (e) { /* ignore */ }
  }

  // ==================== 音效（WebAudio 合成，无素材） ====================
  var AC = null, NOISE = null;
  function getAC() {
    if (!AC) {
      try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; }
    }
    if (AC && AC.state === 'suspended') { try { AC.resume(); } catch (e) { } }
    return AC;
  }
  function tone(f0, f1, dur, type, vol, when) {
    if (G.muted) return;
    var ac = getAC(); if (!ac) return;
    try {
      var t0 = ac.currentTime + (when || 0);
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(Math.max(20, f0), t0);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.07, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(ac.destination);
      o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) { }
  }
  function noiseSnd(dur, vol, when, cutoff) {
    if (G.muted) return;
    var ac = getAC(); if (!ac) return;
    try {
      if (!NOISE) {
        var len = Math.floor(ac.sampleRate * 0.6);
        NOISE = ac.createBuffer(1, len, ac.sampleRate);
        var d = NOISE.getChannelData(0);
        for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      var t0 = ac.currentTime + (when || 0);
      var s = ac.createBufferSource(); s.buffer = NOISE;
      var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff || 1200;
      var g = ac.createGain();
      g.gain.setValueAtTime(vol || 0.1, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      s.connect(f); f.connect(g); g.connect(ac.destination);
      s.start(t0); s.stop(t0 + dur + 0.02);
    } catch (e) { }
  }
  function sfx(name) {
    switch (name) {
      case 'jump': tone(330, 560, 0.11, 'square', 0.05); break;
      case 'jump2': tone(480, 760, 0.1, 'square', 0.045); break;
      case 'roll': noiseSnd(0.18, 0.07, 0, 900); break;
      case 'coin': tone(980, 980, 0.06, 'square', 0.04); tone(1480, 1480, 0.09, 'square', 0.04, 0.055); break;
      case 'hit': tone(200, 60, 0.22, 'sawtooth', 0.1); noiseSnd(0.2, 0.12, 0, 700); break;
      case 'break': noiseSnd(0.16, 0.1, 0, 1400); tone(180, 90, 0.12, 'square', 0.05); break;
      case 'skill': tone(300, 880, 0.26, 'sawtooth', 0.06); noiseSnd(0.22, 0.06, 0, 2400); break;
      case 'ult': tone(180, 720, 0.5, 'sawtooth', 0.07); tone(360, 1440, 0.5, 'square', 0.035); noiseSnd(0.45, 0.1, 0, 3000); break;
      case 'block': tone(760, 420, 0.12, 'sine', 0.06); break;
      case 'bosshit': tone(150, 80, 0.1, 'square', 0.07); noiseSnd(0.08, 0.07, 0, 1800); break;
      case 'explode': noiseSnd(0.4, 0.16, 0, 900); tone(120, 40, 0.35, 'sawtooth', 0.08); break;
      case 'boss': tone(90, 55, 0.9, 'sawtooth', 0.1); noiseSnd(0.9, 0.1, 0.1, 500); break;
      case 'warn': tone(660, 660, 0.16, 'square', 0.05); tone(660, 660, 0.16, 'square', 0.05, 0.26); tone(660, 660, 0.16, 'square', 0.05, 0.52); break;
      case 'win': [523, 659, 784, 1047].forEach(function (f, i) { tone(f, f, 0.18, 'square', 0.055, i * 0.13); }); break;
      case 'lose': tone(400, 90, 0.7, 'sawtooth', 0.08); break;
      case 'shieldup': tone(500, 1100, 0.25, 'sine', 0.06); break;
    }
  }

  // ==================== 小工具 ====================
  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function txt(ctx, str, x, y, size, color, opt) {
    opt = opt || {};
    ctx.save();
    ctx.font = (opt.weight || 'bold') + ' ' + size + 'px ' + FONT;
    ctx.textAlign = opt.align || 'left';
    ctx.textBaseline = opt.base || 'alphabetic';
    if (opt.shadow !== false) {
      ctx.fillStyle = opt.shadowColor || 'rgba(0,0,0,0.7)';
      ctx.fillText(str, x + (opt.sx == null ? 2 : opt.sx), y + (opt.sy == null ? 2 : opt.sy));
    }
    if (opt.stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = opt.strokeW || 4; ctx.strokeStyle = opt.stroke; ctx.strokeText(str, x, y); }
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
    ctx.restore();
  }
  function fmt(n) { return String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  function addFx(name, x, y, opt) {
    opt = opt || {};
    G.fx.push({
      key: FXK(name), x: x, y: y, w: opt.w || 160, h: opt.h || 160, t: 0, dur: opt.dur || 0.4,
      s0: opt.s0 == null ? 1 : opt.s0, s1: opt.s1 == null ? 1 : opt.s1, rot: opt.rot || 0,
      add: opt.add !== false, ground: !!opt.ground, back: !!opt.back, alpha: opt.alpha == null ? 1 : opt.alpha
    });
  }
  function addParts(x, y, n, color, opt) {
    opt = opt || {};
    for (var i = 0; i < n; i++) {
      var a = rand(0, Math.PI * 2), s = rand(opt.spd0 || 60, opt.spd1 || 260);
      G.parts.push({
        x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (opt.up || 60), life: rand(0.25, opt.life || 0.6), t: 0,
        size: rand(2, opt.size || 5), color: color, grav: opt.grav == null ? 700 : opt.grav
      });
    }
  }
  function addText(x, y, str, color, size) {
    G.texts.push({ x: x, y: y, str: str, color: color || '#fff', size: size || 26, t: 0, dur: 1.1 });
  }
  function after(t, fn, tag) { G.timers.push({ t: t, fn: fn, tag: tag || '' }); }
  function clearTimers(tag) {
    G.timers = G.timers.filter(function (tm) { return tag ? tm.tag !== tag : false; });
  }
  function updateTimers(dt) {
    for (var i = 0; i < G.timers.length; i++) {
      var tm = G.timers[i];
      tm.t -= dt;
      if (tm.t <= 0) { tm.done = true; }
    }
    var due = G.timers.filter(function (tm) { return tm.done; });
    G.timers = G.timers.filter(function (tm) { return !tm.done; });
    due.forEach(function (tm) { try { tm.fn(); } catch (e) { console.error(e); } });
  }
  function shake(t, m) { G.shakeT = Math.max(G.shakeT, t); G.shakeMag = Math.max(G.shakeMag, m); }

  // ==================== 玩家 ====================
  function newPlayer(hero) {
    return {
      def: hero, x: 300, y: GY, vy: 0, vx: 0, onGround: true, jumps: 1, jumpT: 1, landT: 0,
      rolling: false, rollT: 0, dead: false, deadT: 0, face: 1,
      hp: 3, maxHp: 3, invuln: 0, skillCd: 0, skillT: 0, ultT: 0, dashT: 0, dashVx: 0,
      shieldT: 0, magnetT: 0, gauge: 0, runT: 0
    };
  }
  function pBox() {
    var p = G.player;
    if (p.rolling && p.onGround) return { hw: 26, hh: 21, cy: p.y - 21 };
    return { hw: 18, hh: 42, cy: p.y - 42 };
  }
  function boxHit(cx, cy, hw, hh) {
    var b = pBox(), p = G.player;
    return Math.abs(cx - p.x) < hw + b.hw && Math.abs(cy - b.cy) < hh + b.hh;
  }
  function circHitPlayer(x, y, r) {
    var b = pBox(), p = G.player;
    var cx = clamp(x, p.x - b.hw, p.x + b.hw), cy = clamp(y, b.cy - b.hh, b.cy + b.hh);
    var dx = x - cx, dy = y - cy;
    return dx * dx + dy * dy < r * r;
  }

  function startRoll() {
    var p = G.player;
    p.rolling = true; p.rollT = 0; p.landT = 0;
    addFx('dust', p.x - 10, GY + 2, { w: 110, h: 62, dur: 0.3, ground: true, add: false, alpha: 0.8 });
    sfx('roll');
  }

  function updatePlayer(dt) {
    var p = G.player, h = p.def;
    p.runT += dt;
    p.skillCd = Math.max(0, p.skillCd - dt);
    p.invuln = Math.max(0, p.invuln - dt);
    p.shieldT = Math.max(0, p.shieldT - dt);
    p.dashT = Math.max(0, p.dashT - dt);
    p.skillT = Math.max(0, p.skillT - dt);
    p.ultT = Math.max(0, p.ultT - dt);
    p.magnetT = Math.max(0, p.magnetT - dt);
    p.landT = Math.max(0, p.landT - dt);
    p.gauge = Math.min(100, p.gauge + dt * (G.state === 'boss' ? 1.9 : 0.9));
    if (p.dead) { p.deadT += dt; return; }
    if (!p.onGround) p.jumpT += dt;

    var inp = G.inp, just = G.just;
    var mv = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    var minX = 92, maxX = (G.state === 'boss' ? 738 : 640);

    if (p.dashT > 0) {
      p.x += p.dashVx * dt;
      if (Math.random() < 0.6) addFx('afterimage', p.x - 20 * p.face, p.y - 52, { w: 140, h: 100, dur: 0.22, add: true, alpha: 0.35, s0: 1, s1: 1.1 });
    } else {
      p.vx = mv * P_SPEED * (p.rolling ? 0.86 : 1);
      p.x += p.vx * dt;
      if (mv !== 0) p.face = mv;
    }
    p.x = clamp(p.x, minX, maxX);

    // 翻滚
    if (p.rolling) {
      p.rollT += dt;
      if (p.rollT >= ROLL_TIME) {
        if (inp.down && p.onGround) { p.rollT = 0; } else { p.rolling = false; p.rollT = 0; }
      }
    }
    if (just.down) {
      if (p.onGround) { if (!p.rolling) startRoll(); }
      else { p.vy = Math.min(MAX_FALL, p.vy + 900); }
    }

    // 跳跃
    if (just.up) {
      if (p.rolling) { p.rolling = false; p.rollT = 0; }
      if (p.onGround) {
        p.vy = JUMP_V; p.onGround = false; p.jumps = 1; p.jumpT = 0; p.landT = 0; p.canCut = true;
        addFx('dust', p.x, GY + 2, { w: 120, h: 66, dur: 0.3, ground: true, add: false, alpha: 0.85 });
        sfx('jump');
      } else if (p.jumps > 0) {
        p.jumps--; p.vy = DJUMP_V; p.jumpT = 0.08; p.canCut = true;
        addFx('ring_white', p.x, p.y, { w: 120, h: 46, dur: 0.28, add: true, alpha: 0.85 });
        sfx('jump2');
      }
    }
    // 松键短跳（只对跳跃生效，技能腾空不截断）
    if (p.canCut && !inp.up && p.vy < -300) { p.vy = -300; p.canCut = false; }

    // 重力
    if (!p.onGround) {
      p.vy = Math.min(MAX_FALL, p.vy + GRAV * dt);
      p.y += p.vy * dt;
      if (p.y >= GY) {
        p.y = GY; p.vy = 0; p.onGround = true; p.jumps = 1; p.landT = 0.1; p.jumpT = 1; p.canCut = false;
        addFx('dust', p.x, GY + 2, { w: 130, h: 66, dur: 0.32, ground: true, add: false, alpha: 0.85 });
        if (inp.down) startRoll();
      }
    }

    // 技能 / 大招
    if (just.skill && p.skillCd <= 0) activateSkill();
    if (just.ult && p.gauge >= 100) activateUlt();
  }

  // ---- 清理区域（技能/大招）----
  function clearArea(x0, x1, opt) {
    opt = opt || {};
    var i, o, m;
    for (i = 0; i < G.obstacles.length; i++) {
      o = G.obstacles[i];
      if (!o.dead && o.x >= x0 && o.x <= x1) destroyObstacle(o);
    }
    for (i = 0; i < G.mobs.length; i++) {
      m = G.mobs[i];
      if (!m.dead && m.x >= x0 && m.x <= x1) killMob(m, true);
    }
    for (i = G.orbs.length - 1; i >= 0; i--) {
      o = G.orbs[i];
      if (o.x >= x0 && o.x <= x1) {
        addFx(o.kind === 'void' ? 'purple_smoke' : 'sparks_gold', o.x, o.y, { w: 110, h: 110, dur: 0.28, add: true });
        G.orbs.splice(i, 1);
      }
    }
    for (i = G.waves.length - 1; i >= 0; i--) {
      o = G.waves[i];
      if (o.x >= x0 && o.x <= x1) {
        addFx('dust', o.x, GY, { w: 160, h: 90, dur: 0.35, ground: true, add: false });
        G.waves.splice(i, 1);
      }
    }
    for (i = G.meteors.length - 1; i >= 0; i--) {
      o = G.meteors[i];
      if (o.x >= x0 && o.x <= x1) { addFx('hit_red', o.x, o.y, { w: 120, h: 120, dur: 0.25 }); G.meteors.splice(i, 1); }
    }
    if (opt.magnet) p().magnetT = Math.max(p().magnetT, 1.4);
  }
  function p() { return G.player; }

  function destroyObstacle(o) {
    o.dead = true;
    var h = G.player.def;
    addFx(h.castFx, o.x, GY - o.h * 0.5, { w: 150, h: 150, dur: 0.34, add: true });
    addParts(o.x, GY - o.h * 0.5, 12, o.kind === 'wreck' ? '#8fa2b8' : (o.kind === 'barrel' ? '#ff6b3d' : '#c9c2b2'), { spd1: 320 });
    G.score += 15; G.kills++;
    sfx('break');
  }
  function killMob(m, bySkill) {
    m.dead = true;
    addFx('impact_burst', m.x, m.cy, { w: 140, h: 140, dur: 0.32, add: true });
    addParts(m.x, m.cy, 14, '#ffd166', { spd1: 300 });
    G.score += 30; G.kills++;
    if (bySkill) sfx('break');
    // 小怪掉落金币
    addCoin(m.x, m.cy - 10);
  }

  // ---- 技能 ----
  function activateSkill() {
    var p = G.player, h = p.def;
    if (p.dead) return;
    p.skillCd = h.skillCd; p.skillT = 0.5;
    p.invuln = Math.max(p.invuln, h.invuln);
    sfx('skill');
    addFx(h.castFx, p.x + p.face * 62, p.y - 54, { w: 138, h: 138, dur: 0.42, s0: 0.5, s1: 1.05, add: true, alpha: 0.8 });
    var reach = h.dashDist + 190;
    if (h.mode === 'dash') {
      p.dashT = 0.22; p.dashVx = (h.dashDist / 0.22) * p.face; p.rolling = false; p.rollT = 0;
      reach = h.dashDist + 200;
      addFx('dust', p.x, GY, { w: 140, h: 70, dur: 0.3, ground: true, add: false });
    } else if (h.mode === 'shield') {
      p.shieldT = 2.2; reach = 240;
      addFx('shield_blue', p.x, p.y - 4, { w: 200, h: 230, dur: 2.2, add: true, s0: 0.5, s1: 1.0, alpha: 0.95 });
      sfx('shieldup');
    } else if (h.mode === 'leap') {
      p.vy = -1000; p.onGround = false; p.jumps = 1; p.rolling = false; p.jumpT = 0; p.canCut = false; reach = 0;
      addFx('purple_slash', p.x, p.y - 60, { w: 230, h: 230, dur: 0.32, add: true, back: true, s0: 0.45, s1: 1.0, alpha: 0.9 });
      addFx('purple_smoke', p.x, p.y - 50, { w: 190, h: 175, dur: 0.42, add: true, back: true, s0: 0.55, s1: 1.05, alpha: 0.85 });
      // 清掉全场小怪与弹幕
      for (var i = 0; i < G.mobs.length; i++) { if (!G.mobs[i].dead) killMob(G.mobs[i], true); }
      for (var j = G.orbs.length - 1; j >= 0; j--) {
        addFx('purple_smoke', G.orbs[j].x, G.orbs[j].y, { w: 100, h: 100, dur: 0.26, add: true });
        G.orbs.splice(j, 1);
      }
      p.magnetT = Math.max(p.magnetT, 1.2);
    }
    if (h.mode === 'dash' || h.mode === 'shield') {
      var x0 = p.x - 70, x1 = p.x + reach;
      clearArea(x0, x1, {});
    }
    if (G.state === 'boss' && G.boss && !G.boss.dead) fireHeroShot(h.skillDmg, h.projFx, h.hitFx, false);
  }

  function activateUlt() {
    var p = G.player, h = p.def;
    if (p.dead) return;
    p.gauge = 0; p.ultT = 0.85; p.invuln = Math.max(p.invuln, 1.7); p.magnetT = Math.max(p.magnetT, 1.6);
    p.rolling = false; p.rollT = 0;
    sfx('ult'); shake(0.4, 12); G.flashT = 0.13; G.flashColor = '255,255,255';
    addText(p.x, p.y - 130, h.ultName, h.color, 30);
    if (h.id === 'chixiao') {
      addFx('fire_ring', p.x, p.y + 6, { w: 560, h: 320, dur: 0.75, ground: true, add: true, s0: 0.3, s1: 1.25 });
      addFx('hit_red', p.x, p.y - 60, { w: 290, h: 290, dur: 0.45, add: true, s0: 0.5, s1: 1.15, alpha: 0.85 });
      addFx('sparks_gold', p.x, p.y - 70, { w: 300, h: 300, dur: 0.6, add: true, s0: 0.5, s1: 1.3 });
    } else if (h.id === 'linjing') {
      addFx('ring_ice', p.x, p.y + 6, { w: 600, h: 280, dur: 0.8, ground: true, add: true, s0: 0.3, s1: 1.3 });
      addFx('sparks_ice', p.x + 150, p.y - 70, { w: 210, h: 210, dur: 0.55, add: true, s0: 0.5, s1: 1.15, alpha: 0.85 });
      addFx('sparks_ice', p.x - 170, p.y - 80, { w: 200, h: 200, dur: 0.6, add: true, s0: 0.5, s1: 1.15, alpha: 0.85 });
      addFx('impact_ice', p.x, p.y - 44, { w: 250, h: 250, dur: 0.5, add: true, s0: 0.45, s1: 1.2, alpha: 0.8 });
    } else if (h.id === 'yezhi') {
      addFx('purple_smoke', p.x, p.y - 70, { w: 300, h: 280, dur: 0.75, add: true, back: true, s0: 0.4, s1: 1.2, alpha: 0.72 });
      addFx('purple_slash', p.x + 20, p.y - 76, { w: 330, h: 330, dur: 0.5, add: true, s0: 0.45, s1: 1.15, alpha: 0.85 });
    } else {
      addFx('vortex_photon', p.x, p.y - 74, { w: 370, h: 370, dur: 0.8, add: true, back: true, s0: 0.35, s1: 1.25, alpha: 0.78 });
      addFx('ring_photon', p.x, p.y + 6, { w: 500, h: 240, dur: 0.7, ground: true, add: true, s0: 0.3, s1: 1.25, alpha: 0.85 });
    }
    clearArea(-200, W + 200, { magnet: true });
    if (G.state === 'boss' && G.boss && !G.boss.dead) fireHeroShot(h.ultDmg, h.projFx, h.ultFx, true);
  }

  function fireHeroShot(dmg, projFx, hitFx, isUlt) {
    var p = G.player, h = p.def, b = G.boss;
    if (!b) return;
    G.shots.push({
      x0: p.x + 30, y0: p.y - 66, x1: b.x - 90, y1: GY - 120, x: p.x + 30, y: p.y - 66, t: 0, dur: 0.24,
      fx: projFx, hitFx: hitFx, dmg: dmg, ult: isUlt, stun: (isUlt ? h.stun : 0), stunName: h.stunName, size: isUlt ? 190 : 120
    });
  }

  // ==================== 特效 / 粒子 / 文字更新 ====================
  function updateFx(dt) {
    var i;
    for (i = G.fx.length - 1; i >= 0; i--) { G.fx[i].t += dt; if (G.fx[i].t >= G.fx[i].dur) G.fx.splice(i, 1); }
    for (i = G.parts.length - 1; i >= 0; i--) {
      var q = G.parts[i]; q.t += dt;
      if (q.t >= q.life) { G.parts.splice(i, 1); continue; }
      q.vy += q.grav * dt; q.x += q.vx * dt; q.y += q.vy * dt;
      if (q.y > GY + 4) { q.y = GY + 4; q.vy *= -0.35; q.vx *= 0.6; }
    }
    for (i = G.texts.length - 1; i >= 0; i--) { G.texts[i].t += dt; G.texts[i].y -= dt * 46; if (G.texts[i].t >= G.texts[i].dur) G.texts.splice(i, 1); }
  }
  function updateShots(dt) {
    for (var i = G.shots.length - 1; i >= 0; i--) {
      var s = G.shots[i]; s.t += dt;
      var k = clamp(s.t / s.dur, 0, 1);
      s.x = lerp(s.x0, s.x1, k); s.y = lerp(s.y0, s.y1, k) - Math.sin(k * Math.PI) * 40;
      if (k >= 1) { onShotHit(s); G.shots.splice(i, 1); }
    }
  }
  function onShotHit(s) {
    var b = G.boss; if (!b) return;
    var hx = b.x - 90, hy = GY - 120;
    addFx(s.hitFx, hx, hy, { w: s.ult ? 420 : 260, h: s.ult ? 420 : 260, dur: s.ult ? 0.7 : 0.45, s0: 0.5, s1: 1.2, add: true });
    shake(s.ult ? 0.35 : 0.15, s.ult ? 10 : 4);
    if (G.player) G.player.gauge = Math.min(100, G.player.gauge + 6);
    damageBoss(s.dmg);
    if (s.ult && s.stun > 0 && !b.dead) {
      b.stunT = Math.max(b.stunT, s.stun); b.stunTMax = s.stun; b.shield = false;
      addText(b.x - 90, GY - 300, b.def.name + ' ' + s.stunName + '!', '#bfe6ff', 28);
      addFx(s.hitFx === 'ring_ice' || s.hitFx === 'impact_ice' ? 'impact_ice' : 'ring_photon', b.x - 90, GY - 10, { w: 360, h: 240, dur: 0.6, ground: true, add: true });
    }
  }

  // ==================== 实体通用更新 ====================
  function updateEntities(dt, scroll) {
    var i, o;
    // 障碍
    for (i = G.obstacles.length - 1; i >= 0; i--) {
      o = G.obstacles[i]; o.t += dt; o.x -= scroll * dt;
      if (o.dead || o.x < -260) G.obstacles.splice(i, 1);
    }
    // 小怪
    for (i = G.mobs.length - 1; i >= 0; i--) {
      o = G.mobs[i]; o.t += dt;
      if (o.vx != null) o.x += o.vx * dt; else o.x -= scroll * dt;
      if (o.state === 'attack') { o.attackT -= dt; if (o.attackT <= 0) o.state = 'idle'; }
      if (o.kind === 'cultist') {
        o.fireT -= dt;
        if (o.fireT <= 0 && o.x > 120 && o.x < 1120 && !o.dead) {
          o.fireT = o.arena ? 2.1 : 1.9; o.state = 'attack'; o.attackT = 0.35;
          spawnOrb(o.x - 18, GY - 64, -330, 'green');
        }
      }
      if (o.dead || o.x < -160) G.mobs.splice(i, 1);
    }
    // 弹幕
    for (i = G.orbs.length - 1; i >= 0; i--) {
      o = G.orbs[i]; o.t += dt; o.x += o.vx * dt; o.y += (o.vy || 0) * dt;
      if (o.x < -80 || o.x > W + 200) G.orbs.splice(i, 1);
    }
    // 金币
    for (i = G.coins.length - 1; i >= 0; i--) {
      o = G.coins[i]; o.t += dt;
      if (o.vx != null) { o.x += o.vx * dt; o.y += o.vy * dt; o.vy += 1400 * dt; o.vx *= (1 - dt * 1.5); if (o.y > GY - 14) { o.y = GY - 14; o.vy = 0; o.vx = 0; } }
      else o.x -= scroll * dt;
      var pp = G.player;
      if (pp && !pp.dead) {
        var dx = pp.x - o.x, dy = (pp.y - 52) - o.y, d = Math.sqrt(dx * dx + dy * dy);
        if (pp.magnetT > 0 && d < 420) { o.x += dx * Math.min(1, dt * 9); o.y += dy * Math.min(1, dt * 9); d = Math.sqrt((pp.x - o.x) * (pp.x - o.x) + (pp.y - 52 - o.y) * (pp.y - 52 - o.y)); }
        if (d < 40) {
          G.coins.splice(i, 1); G.coinCount++; G.score += 10; pp.gauge = Math.min(100, pp.gauge + 3.2);
          addFx('sparks_gold', o.x, o.y, { w: 80, h: 80, dur: 0.24, add: true });
          sfx('coin'); continue;
        }
      }
      if (o.x < -80) G.coins.splice(i, 1);
    }
    // 预警圈 / 陨石
    for (i = G.warnings.length - 1; i >= 0; i--) {
      o = G.warnings[i]; o.t += dt; if (o.t >= o.dur) G.warnings.splice(i, 1);
    }
    for (i = G.meteors.length - 1; i >= 0; i--) {
      o = G.meteors[i]; o.t += dt;
      var k = clamp(o.t / o.dur, 0, 1);
      o.y = lerp(-90, GY - 46, k * k);
      if (k >= 1) { meteorImpact(o.x); G.meteors.splice(i, 1); }
    }
    // 冲击波
    for (i = G.waves.length - 1; i >= 0; i--) {
      o = G.waves[i]; o.t += dt; o.x += o.vx * dt;
      if (Math.random() < dt * 30) {
        if (o.kind === 'lava') addParts(o.x + rand(-30, 30), GY - 8, 1, '#ff8a3d', { spd1: 120, up: 180, life: 0.5, size: 4 });
        else addParts(o.x + rand(-30, 30), GY - rand(10, 90), 1, '#c79bff', { spd1: 100, up: 0, life: 0.4, size: 4, grav: 0 });
      }
      if (o.x < -220 || o.t > o.dur) G.waves.splice(i, 1);
    }
    // 英雄投射
    updateShots(dt);
  }

  function spawnOrb(x, y, vx, kind) {
    G.orbs.push({ x: x, y: y, vx: vx, vy: 0, r: kind === 'void' ? 22 : 15, kind: kind, t: 0 });
  }
  function addCoin(x, y, vx, vy) {
    G.coins.push({ x: x, y: y, t: 0, vx: vx, vy: vy });
  }
  function spawnObstacle(kind, x) {
    var D = { barrier: { w: 56, h: 50 }, barrel: { w: 46, h: 60 }, rubble: { w: 86, h: 46 }, wreck: { w: 150, h: 66 } }[kind];
    G.obstacles.push({ kind: kind, x: x, w: D.w, h: D.h, t: 0, dead: false });
  }
  function spawnMob(kind, x, arena) {
    var m = MOB_DEFS[kind];
    var o = { kind: kind, x: x, cy: GY - m.cy, hw: m.hw, hh: m.hh, t: rand(0, 2), vx: 0, fireT: rand(1.0, 1.8), state: 'idle', attackT: 0, dead: false, arena: !!arena };
    G.mobs.push(o);
    return o;
  }
  function addCoinArc(cx, n) {
    n = n || 5;
    for (var i = 0; i < n; i++) {
      var x = cx + (i - (n - 1) / 2) * 42;
      var y = GY - 118 - Math.sin(i / (n - 1) * Math.PI) * 62;
      addCoin(x, y);
    }
  }
  function addCoinLine(x, n, y) {
    for (var i = 0; i < n; i++) addCoin(x + i * 42, y || GY - 96);
  }

  // ==================== 关卡节奏 ====================
  function updateSpawner(dt) {
    G.spawnT -= dt;
    if (G.spawnT > 0) return;
    if (G.worldX > STAGE_PX - 1300) { G.spawnT = 0.4; return; }
    var spd = G.speed, map = G.map, x0 = W + 100;
    var prog = G.worldX / STAGE_PX;
    var r = Math.random();
    if (r < 0.40) {
      // 地面障碍
      var kinds = ['barrier', 'barrel', 'rubble'];
      if (prog > 0.18) kinds.push('wreck');
      var k = pick(kinds);
      if (Math.random() < 0.22) {
        // 双联障碍
        spawnObstacle(pick(['barrier', 'barrel']), x0);
        spawnObstacle(pick(['barrier', 'barrel']), x0 + randi(150, 190));
        addCoinArc(x0 + 85, 5);
      } else {
        spawnObstacle(k, x0);
        if (Math.random() < 0.7) addCoinArc(x0, k === 'wreck' ? 6 : 5);
      }
    } else if (r < 0.78) {
      // 小怪
      var weights = map.mobs, pool = [], key;
      for (key in weights) { for (var i = 0; i < weights[key] * 10; i++) pool.push(key); }
      var kind = pick(pool);
      var m = spawnMob(kind, x0);
      if (kind === 'drone') { m.vx = -(spd + 35); if (Math.random() < 0.3) { var m2 = spawnMob('drone', x0 + 120); m2.vx = m.vx; } }
      else if (kind === 'wolf') { m.vx = -(spd + 140); }
      else if (kind === 'cultist') { m.vx = -(spd + 15); }
      else { m.vx = -(spd + 5); addCoinArc(x0, 4); }
      if (Math.random() < 0.35) addCoinLine(x0 + 60, 4, GY - 150);
    } else {
      // 纯金币
      if (Math.random() < 0.5) addCoinArc(x0 + 80, 6); else addCoinLine(x0, 6);
    }
    G.spawnT = rand(0.86, 1.2) - Math.min(0.12, prog * 0.14);
  }

  // ==================== 碰撞 ====================
  function collidePlayer() {
    var p = G.player; if (!p || p.dead) return;
    var i, o;
    // 障碍（AABB）
    for (i = 0; i < G.obstacles.length; i++) {
      o = G.obstacles[i]; if (o.dead) continue;
      if (boxHit(o.x, GY - o.h / 2, o.w * 0.42, o.h / 2)) { hitPlayer(1, o.x); }
    }
    // 小怪
    for (i = 0; i < G.mobs.length; i++) {
      o = G.mobs[i]; if (o.dead) continue;
      var cy = (o.kind === 'drone' || o.kind === 'cultist') ? GY - MOB_DEFS[o.kind].cy : GY - o.hh;
      if (boxHit(o.x, cy, o.hw, o.hh)) {
        hitPlayer(1, o.x);
        o.dead = true;
        addFx('dust', o.x, cy, { w: 130, h: 90, dur: 0.3, add: false });
      }
    }
    // 弹幕
    for (i = G.orbs.length - 1; i >= 0; i--) {
      o = G.orbs[i];
      if (circHitPlayer(o.x, o.y, o.r)) {
        hitPlayer(1, o.x);
        addFx(o.kind === 'void' ? 'purple_smoke' : 'sparks_gold', o.x, o.y, { w: 120, h: 120, dur: 0.3, add: true });
        G.orbs.splice(i, 1);
      }
    }
    // 冲击波
    for (i = 0; i < G.waves.length; i++) {
      o = G.waves[i];
      if (o.kind === 'lava') { if (Math.abs(o.x - p.x) < 60 && (GY - p.y) < 42) hitPlayer(1, o.x); }
      else { if (Math.abs(o.x - p.x) < 50 && (GY - p.y) < 100) hitPlayer(1, o.x); }
    }
  }

  function hitPlayer(dmg, fromX) {
    var p = G.player; if (!p || p.dead || p.invuln > 0 || G.debug.invincible) return;
    p.hp -= dmg; p.invuln = 1.6; p.shieldT = 0;
    shake(0.28, 10); G.flashT = 0.22; G.flashColor = '255,60,60';
    addFx('hit_red', p.x, p.y - 52, { w: 160, h: 160, dur: 0.36, add: true });
    addParts(p.x, p.y - 50, 10, '#ff6b6b', { spd1: 260 });
    sfx('hit');
    if (fromX !== undefined) p.x = clamp(p.x - Math.sign(fromX - p.x || 1) * 28, 80, 738);
    if (p.hp <= 0) {
      p.hp = 0; p.dead = true; p.deadT = 0; p.rolling = false;
      G.state = 'dying'; G.dyingT = 0; G.score += Math.floor(G.distM);
      clearTimers('boss'); sfx('lose');
    }
  }

  function meteorImpact(x) {
    addFx('lava_explosion', x, GY - 30, { w: 240, h: 240, dur: 0.5, add: true, s0: 0.6, s1: 1.1 });
    addFx('lava_crack', x, GY + 6, { w: 200, h: 116, dur: 1.2, ground: true, add: true });
    addFx('dust', x, GY + 2, { w: 200, h: 110, dur: 0.45, ground: true, add: false });
    addParts(x, GY - 20, 16, '#ff8a3d', { spd1: 380, up: 220 });
    shake(0.3, 10); sfx('explode');
    var p = G.player;
    if (p && !p.dead && Math.abs(p.x - x) < 74 && (GY - p.y) < 112) hitPlayer(1, x);
  }

  // ==================== 流程 ====================
  function clearWorld() {
    G.obstacles.length = 0; G.mobs.length = 0; G.orbs.length = 0; G.coins.length = 0; G.warnings.length = 0;
    G.meteors.length = 0; G.waves.length = 0; G.shots.length = 0; G.fx.length = 0; G.parts.length = 0; G.texts.length = 0; G.timers.length = 0;
  }
  function newRun(heroIdx, mapIdx) {
    G.heroIdx = clamp(heroIdx, 0, HERO_LIST.length - 1);
    G.mapIdx = clamp(mapIdx, 0, MAP_LIST.length - 1);
    saveState();
    clearWorld();
    G.map = MAP_LIST[G.mapIdx];
    G.bossId = G.map.boss === 'random' ? pick(['magma', 'void']) : G.map.boss;
    G.player = newPlayer(HERO_LIST[G.heroIdx]);
    G.boss = null;
    G.worldX = 0; G.speed = 320; G.distM = 0; G.spawnT = 1.7; G.time = 0;
    G.score = 0; G.coinCount = 0; G.kills = 0; G.warnT = 0; G.dyingT = 0; G.endT = 0;
    G.shakeT = 0; G.flashT = 0; G.paused = false;
    G.state = 'run';
    sfx('jump');
  }
  function goMenu() {
    clearWorld(); G.boss = null; G.player = null; G.state = 'menu'; G.paused = false;
    G.worldX = 0; G.speed = 0; G.time = 0;
  }
  function enterWarn() {
    G.state = 'warn'; G.warnT = 2.3;
    // 清场（把残留障碍扬掉）
    G.obstacles.forEach(function (o) { addFx('dust', o.x, GY, { w: 150, h: 80, dur: 0.45, ground: true, add: false }); });
    G.obstacles.length = 0;
    G.mobs.forEach(function (m) { addFx('dust', m.x, m.cy, { w: 130, h: 90, dur: 0.4, add: false }); });
    G.mobs.length = 0; G.orbs.length = 0;
    sfx('warn');
  }
  function startBoss() {
    var def = BOSS_DEFS[G.bossId];
    G.state = 'boss';
    G.boss = {
      def: def, hp: def.hp, maxHp: def.hp, x: def.x, state: 'intro', t: 0, introDur: 1.4, idleT: 0,
      action: null, actionDur: 0, shield: false, stunT: 0, stunTMax: 0, enraged: false, hitFlash: 0,
      dead: false, deadT: 0, lastAttack: null, bigT: 0, bigDur: 0, bigStart: 0.55
    };
    shake(0.6, 14); sfx('boss');
    if (G.bossId === 'magma') {
      addFx('lava_explosion', def.x, GY - 50, { w: 460, h: 460, dur: 0.7, add: true, s0: 0.5, s1: 1.2 });
      addFx('lava_crack', def.x, GY + 6, { w: 440, h: 230, dur: 1.8, ground: true, add: true });
      addFx('dust', def.x, GY + 2, { w: 460, h: 200, dur: 0.8, ground: true, add: false });
    } else {
      addFx('purple_vortex', def.x - 70, GY - 130, { w: 420, h: 420, dur: 0.85, add: true, s0: 0.4, s1: 1.2 });
      addFx('purple_smoke', def.x - 50, GY - 100, { w: 480, h: 420, dur: 1.5, add: true, s0: 0.6, s1: 1.3 });
      addFx('purple_slash', def.x - 110, GY - 90, { w: 420, h: 420, dur: 0.6, add: true, s0: 0.5, s1: 1.2 });
    }
  }
  function updateRun(dt) {
    G.time += dt;
    G.speed = 320 + 150 * clamp(G.worldX / STAGE_PX, 0, 1);
    G.worldX += G.speed * dt;
    G.distM = G.worldX / METER_PX;
    updatePlayer(dt);
    updateSpawner(dt);
    updateEntities(dt, G.speed);
    collidePlayer();
    if (G.state === 'run' && G.worldX >= STAGE_PX) enterWarn();
  }
  function updateWarn(dt) {
    G.time += dt;
    G.warnT -= dt;
    G.speed = Math.max(0, G.speed - 600 * dt);
    G.worldX += G.speed * dt;
    G.distM = G.worldX / METER_PX;
    updatePlayer(dt);
    updateEntities(dt, G.speed);
    if (G.warnT <= 0) startBoss();
  }
  function updateBossFight(dt) {
    G.time += dt;
    updatePlayer(dt);
    updateBossAI(dt);
    updateEntities(dt, 0);
    collidePlayer();
  }
  function updateDying(dt) {
    G.time += dt;
    G.dyingT += dt;
    G.speed = Math.max(0, G.speed - 700 * dt);
    G.worldX += G.speed * dt;
    updatePlayer(dt);
    updateEntities(dt, G.speed);
    if (G.dyingT > 1.15) { G.state = 'defeat'; G.best = Math.max(G.best, G.score); saveState(); }
  }
  function winGame() {
    G.state = 'victory';
    clearTimers('boss');
    G.score += 800;
    G.best = Math.max(G.best, Math.floor(G.score)); saveState();
    sfx('win');
  }

  // ==================== Boss AI ====================
  function updateBossAI(dt) {
    var b = G.boss; if (!b) return;
    var def = b.def;
    b.t += dt; b.hitFlash = Math.max(0, b.hitFlash - dt);
    if (b.bigDur > 0) { b.bigT += dt; }
    if (b.dead) {
      b.deadT += dt;
      if (b.deadT > 1.7 && G.state === 'boss') winGame();
      return;
    }
    if (b.state === 'intro') {
      if (b.t >= b.introDur) { b.state = 'idle'; b.t = 0; b.idleT = 1.0; }
      return;
    }
    if (b.stunT > 0) {
      b.stunT -= dt;
      if (Math.random() < dt * 8) addParts(b.x - 80 + rand(-70, 70), GY - rand(40, 200), 1, '#bfe6ff', { spd1: 60, up: 20, grav: 0, life: 0.5 });
      if (b.stunT <= 0) { b.state = 'idle'; b.t = 0; b.idleT = 0.7; }
      return;
    }
    if (b.state === 'idle') {
      b.idleT -= dt;
      if (b.idleT <= 0) chooseBossAttack();
    } else if (b.state === 'action') {
      if (b.t >= b.actionDur) {
        b.state = 'idle'; b.t = 0; b.action = null; b.shield = false;
        b.idleT = b.enraged ? rand(0.75, 1.1) : rand(1.15, 1.65);
      }
    }
  }
  function chooseBossAttack() {
    var b = G.boss, def = b.def;
    var list = def.attacks.filter(function (a) { return a !== b.lastAttack; });
    if (!list.length) list = def.attacks;
    var name = pick(list);
    b.lastAttack = name;
    b.state = 'action'; b.t = 0; b.action = name; b.bigDur = 0; b.bigT = 0; b.bigStart = 0.55;
    if (def.id === 'magma') startMagmaAttack(name); else startVoidAttack(name);
  }

  // ---- 熔岩巨灵 ----
  function startMagmaAttack(name) {
    var b = G.boss;
    if (name === 'meteor') {
      b.actionDur = 2.15; b.bigDur = 0.75; b.bigT = 0.55;
      addText(b.x - 100, GY - 280, '陨石落石!', '#ffb347', 28);
      after(0.62, function () {
        if (!b || b.dead) return;
        var pp = G.player; if (!pp) return;
        var n = b.enraged ? 4 : 3;
        var xs = [pp.x];
        for (var i = 1; i < n; i++) {
          var x = clamp(pp.x + (Math.random() < 0.5 ? -1 : 1) * rand(120, 280), 130, 1190);
          xs.push(x);
        }
        xs.forEach(function (x) {
          G.warnings.push({ x: x, t: 0, dur: 0.78, r: 76 });
          after(0.78, function () {
            if (G.state !== 'boss') return;
            G.meteors.push({ x: x, y: -90, t: 0, dur: 0.34 });
          }, 'boss');
        });
      }, 'boss');
    } else if (name === 'wave') {
      b.actionDur = 1.5;
      after(0.5, function () {
        if (!b || b.dead) return;
        spawnWave('lava', b.x - 110, 430);
        if (b.enraged) after(0.42, function () { if (b && !b.dead) spawnWave('lava', b.x - 110, 470); }, 'boss');
      }, 'boss');
    } else if (name === 'summon') {
      b.actionDur = 1.35;
      addText(b.x - 100, GY - 280, '召唤岩兵!', '#ffb347', 26);
      after(0.55, function () {
        if (!b || b.dead) return;
        var kinds = Math.random() < 0.5 ? ['golem', 'golem'] : ['golem', 'cultist'];
        kinds.forEach(function (k, i) {
          var m = spawnMob(k, b.x - 190 - i * 90, true);
          m.vx = -(b.enraged ? 100 : 78) - i * 10;
          if (k === 'cultist') { m.vx = -(b.enraged ? 85 : 66); }
          addFx('dust', m.x, GY + 2, { w: 150, h: 90, dur: 0.4, ground: true, add: false });
        });
      }, 'boss');
    }
  }
  function spawnWave(kind, x, speed) {
    G.waves.push({ kind: kind, x: x, vx: -speed, t: 0, dur: 4.6 });
    if (kind === 'lava') { addFx('lava_explosion', x, GY - 20, { w: 190, h: 190, dur: 0.4, add: true }); }
  }

  // ---- 虚空吞噬者 ----
  function startVoidAttack(name) {
    var b = G.boss;
    if (name === 'barrage') {
      b.actionDur = 2.3; b.bigDur = 1.35; b.bigT = 0.55;
      addText(b.x - 100, GY - 290, '虚空弹幕!', '#c79bff', 28);
      var count = b.enraged ? 6 : 5;
      var pat = b.enraged ? ['low', 'high', 'low', 'low', 'high', 'low'] : ['low', 'high', 'low', 'low', 'high'];
      for (var i = 0; i < count; i++) {
        (function (idx) {
          after(0.6 + idx * 0.25, function () {
            if (!b || b.dead || b.stunT > 0) return;
            var y = pat[idx] === 'high' ? GY - 136 : GY - 68;
            spawnOrb(b.x - 100, y, -440, 'void');
            addFx('void_orb', b.x - 100, y, { w: 110, h: 110, dur: 0.2, add: true, s0: 0.4, s1: 0.9 });
          }, 'boss');
        })(i);
      }
    } else if (name === 'sweep') {
      b.actionDur = 1.5;
      after(0.5, function () {
        if (!b || b.dead) return;
        spawnWave('slash', b.x - 100, 560);
        if (b.enraged) after(0.4, function () { if (b && !b.dead) spawnWave('slash', b.x - 100, 620); }, 'boss');
      }, 'boss');
    } else if (name === 'shield') {
      b.actionDur = 3.3;
      addText(b.x - 100, GY - 290, '虚空护盾!', '#9fd8ff', 28);
      b.shield = true;
      addFx('ring_photon', b.x - 80, GY - 10, { w: 360, h: 220, dur: 0.6, ground: true, add: true });
      sfx('shieldup');
      after(0.9, function () { if (b && !b.dead && b.shield) spawnOrb(b.x - 100, GY - 68, -440, 'void'); }, 'boss');
      after(1.7, function () { if (b && !b.dead && b.shield) spawnOrb(b.x - 100, GY - 136, -440, 'void'); }, 'boss');
      after(3.15, function () { if (b) b.shield = false; }, 'boss');
    } else if (name === 'summon') {
      b.actionDur = 1.35;
      addText(b.x - 100, GY - 290, '召唤咒徒!', '#c79bff', 26);
      after(0.55, function () {
        if (!b || b.dead) return;
        [0, 1].forEach(function (i) {
          var m = spawnMob('cultist', b.x - 180 - i * 80, true);
          m.vx = -(b.enraged ? 85 : 66);
          addFx('purple_smoke', m.x, GY - 60, { w: 150, h: 150, dur: 0.4, add: true });
        });
      }, 'boss');
    }
  }

  // ---- Boss 受伤 / 死亡 ----
  function damageBoss(d) {
    var b = G.boss; if (!b || b.dead) return;
    if (b.shield) {
      addText(b.x - 110, GY - 280, '护盾抵挡!', '#9fd8ff', 28);
      addFx('ring_white', b.x - 90, GY - 120, { w: 280, h: 280, dur: 0.35, add: true });
      sfx('block');
      return;
    }
    b.hp = Math.max(0, b.hp - d);
    b.hitFlash = 0.16;
    addText(b.x - 110 + rand(-24, 24), GY - 240 + rand(-10, 10), '-' + d, '#ffe066', 34);
    sfx('bosshit');
    if (b.hp <= 0) { bossDie(); return; }
    if (!b.enraged && b.hp <= b.maxHp * 0.4) {
      b.enraged = true;
      addText(b.x - 110, GY - 320, '狂暴!', '#ff5a4a', 36);
      shake(0.4, 10);
    }
  }
  function bossDie() {
    var b = G.boss; if (!b || b.dead) return;
    b.dead = true; b.deadT = 0; b.shield = false; b.stunT = 0;
    clearTimers('boss');
    var hx = b.x - 90, hy = GY - 120;
    addFx('lava_explosion', hx, hy, { w: 520, h: 520, dur: 0.9, add: true, s0: 0.4, s1: 1.3 });
    addFx('hit_red', hx, hy, { w: 480, h: 480, dur: 0.7, add: true, s0: 0.5, s1: 1.4 });
    addFx('impact_burst', hx, hy, { w: 520, h: 520, dur: 0.8, add: true, s0: 0.5, s1: 1.3 });
    addParts(hx, hy, 40, '#ffd166', { spd1: 520, up: 320, life: 1.0, size: 7 });
    shake(0.7, 16); sfx('explode');
    G.orbs.length = 0; G.waves.length = 0; G.meteors.length = 0; G.warnings.length = 0;
    G.mobs.forEach(function (m) { if (!m.dead) { addFx('impact_burst', m.x, m.cy, { w: 140, h: 140, dur: 0.3, add: true }); m.dead = true; } });
    G.score += 500;
  }

  // ==================== 输入 ====================
  var KEYMAP = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up', Space: 'up', ArrowDown: 'down', KeyS: 'down',
    KeyJ: 'skill', KeyZ: 'skill', KeyK: 'ult', KeyX: 'ult',
    KeyP: 'pause', Escape: 'pause', Enter: 'confirm', NumpadEnter: 'confirm', KeyM: 'mute', KeyR: 'restart'
  };
  function bindInput(canvas) {
    window.addEventListener('keydown', function (e) {
      var a = KEYMAP[e.code]; if (!a) return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].indexOf(e.code) >= 0) e.preventDefault();
      if (e.repeat) return;
      getAC();
      if (a === 'mute') { G.muted = !G.muted; saveState(); return; }
      G.just[a] = true;
      if (a === 'left' || a === 'right' || a === 'up' || a === 'down') G.inp[a] = true;
    });
    window.addEventListener('keyup', function (e) {
      var a = KEYMAP[e.code]; if (!a) return;
      if (a === 'left' || a === 'right' || a === 'up' || a === 'down') G.inp[a] = false;
    });
    window.addEventListener('blur', function () { G.inp.left = G.inp.right = G.inp.up = G.inp.down = false; });
    function toLogical(ev) {
      var r = canvas.getBoundingClientRect();
      var cx = (ev.clientX - r.left) / r.width, cy = (ev.clientY - r.top) / r.height;
      return { x: cx * W, y: cy * H };
    }
    canvas.addEventListener('mousemove', function (ev) {
      var p = toLogical(ev), hov = null;
      for (var i = 0; i < G.hotspots.length; i++) {
        var s = G.hotspots[i];
        if (p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h) hov = s.id;
      }
      G.hoverId = hov;
      canvas.style.cursor = hov ? 'pointer' : 'default';
    });
    canvas.addEventListener('mousedown', function (ev) {
      getAC();
      var p = toLogical(ev);
      for (var i = G.hotspots.length - 1; i >= 0; i--) {
        var s = G.hotspots[i];
        if (p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h) { doAction(s.id); break; }
      }
    });
  }
  function doAction(id) {
    if (id.indexOf('hero') === 0) { G.heroIdx = parseInt(id.slice(4), 10); saveState(); sfx('coin'); return; }
    if (id.indexOf('map') === 0) { G.mapIdx = parseInt(id.slice(3), 10); saveState(); sfx('coin'); return; }
    if (id === 'start') { newRun(G.heroIdx, G.mapIdx); return; }
    if (id === 'resume') { G.paused = false; return; }
    if (id === 'restart') { newRun(G.heroIdx, G.mapIdx); return; }
    if (id === 'menu') { goMenu(); return; }
    if (id === 'mute') { G.muted = !G.muted; saveState(); return; }
  }
  function handleMenuInput() {
    if (G.just.left) { G.heroIdx = (G.heroIdx + HERO_LIST.length - 1) % HERO_LIST.length; saveState(); sfx('coin'); }
    if (G.just.right) { G.heroIdx = (G.heroIdx + 1) % HERO_LIST.length; saveState(); sfx('coin'); }
    if (G.just.up) { G.mapIdx = (G.mapIdx + MAP_LIST.length - 1) % MAP_LIST.length; saveState(); sfx('coin'); }
    if (G.just.down) { G.mapIdx = (G.mapIdx + 1) % MAP_LIST.length; saveState(); sfx('coin'); }
    if (G.just.confirm) { newRun(G.heroIdx, G.mapIdx); }
  }
  function handleEndInput() {
    if (G.just.confirm || G.just.restart) { newRun(G.heroIdx, G.mapIdx); return; }
    if (G.just.pause) { goMenu(); return; }
  }
  function handlePauseInput() {
    if (G.just.pause) { G.paused = false; return; }
    if (G.just.restart) { newRun(G.heroIdx, G.mapIdx); return; }
    if (G.just.confirm) { G.paused = false; return; }
    if (G.just.mute) { /* 已在 keydown 处理 */ }
  }
  function handleGameInput() {
    if (G.just.pause && G.state !== 'victory' && G.state !== 'defeat' && G.state !== 'dying') {
      G.paused = true; sfx('coin');
    }
  }

  // ==================== 主循环更新 ====================
  function update(dt) {
    G.tGlobal += dt;
    if (G.shakeT > 0) G.shakeT -= dt;
    if (G.flashT > 0) G.flashT -= dt;
    if (G.state === 'loading') return;
    if (G.paused) { handlePauseInput(); G.just = {}; return; }
    if (G.state === 'menu') { G.worldX += 60 * dt; handleMenuInput(); updateFx(dt); updateParts(dt); G.just = {}; return; }
    if (G.state === 'victory' || G.state === 'defeat') { updateTimers(dt); updateFx(dt); updateParts(dt); updateTexts(dt); handleEndInput(); G.just = {}; return; }
    handleGameInput();
    if (!G.paused) {
      updateTimers(dt);
      if (G.state === 'run') updateRun(dt);
      else if (G.state === 'warn') updateWarn(dt);
      else if (G.state === 'boss') updateBossFight(dt);
      else if (G.state === 'dying') updateDying(dt);
      // 环境浮尘
      if ((G.state === 'run' || G.state === 'warn') && Math.random() < dt * 7) {
        G.parts.push({ x: W + 10, y: rand(GROUND_TOP - 40, H - 30), vx: -(G.speed * rand(0.5, 0.9)), vy: rand(-12, 12), life: rand(0.6, 1.4), t: 0, size: rand(1.5, 3.5), color: 'rgba(210,200,180,0.45)', grav: 0 });
      }
      updateFx(dt); updateParts(dt); updateTexts(dt);
    }
    G.just = {};
  }
  function updateParts(dt) { /* 粒子在 updateFx 里一起更新 */ }
  function updateTexts(dt) { /* 同上 */ }

  // ==================== 渲染：背景 / 地面 ====================
  function drawBackground(ctx) {
    var img = IMG[G.map.key]; if (!img) return;
    var zoom = 1.075, dw = W * zoom, dh = H * zoom;
    var drift = -Math.sin(G.worldX * 0.0011) * 18;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(img, (W - dw) / 2 + drift, (H - dh) / 2 - 8, dw, dh);
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(8,8,16,0.42)');
    g.addColorStop(0.5, 'rgba(8,8,16,0.20)');
    g.addColorStop(1, 'rgba(6,6,12,0.70)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  function drawGround(ctx) {
    var top = GROUND_TOP;
    var g = ctx.createLinearGradient(0, top, 0, H);
    g.addColorStop(0, 'rgba(34,35,43,0.90)');
    g.addColorStop(0.4, 'rgba(21,21,28,0.95)');
    g.addColorStop(1, 'rgba(9,9,13,0.985)');
    ctx.fillStyle = g; ctx.fillRect(0, top, W, H - top);
    ctx.fillStyle = 'rgba(140,144,160,0.55)'; ctx.fillRect(0, top, W, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.38)'; ctx.fillRect(0, top + 3, W, 8);
    // 路沿分块（滚动）
    var kOff = (G.worldX * 1.0) % 96;
    ctx.fillStyle = 'rgba(120,124,140,0.28)';
    for (var kx = -kOff; kx < W + 96; kx += 96) ctx.fillRect(kx, top + 11, 60, 4);
    // 车道虚线（近）
    var off = (G.worldX * 1.0) % 240;
    ctx.fillStyle = 'rgba(232,204,124,0.30)';
    for (var x = -off; x < W + 240; x += 240) ctx.fillRect(x, 644, 112, 6);
    // 远处虚线
    var off2 = (G.worldX * 0.86) % 170;
    ctx.fillStyle = 'rgba(200,210,225,0.16)';
    for (var x2 = -off2; x2 < W + 170; x2 += 170) ctx.fillRect(x2, 534, 74, 3);
    // 路面裂纹 / 碎屑
    for (var i = 0; i < 16; i++) {
      var span = W + 320;
      var bx = (((i * 197 - G.worldX * 1.18) % span) + span) % span - 160;
      var by = 552 + ((i * 37) % 92);
      ctx.fillStyle = 'rgba(255,255,255,0.055)';
      ctx.fillRect(bx, by, 22 + (i % 3) * 12, 3);
      if (i % 4 === 0) ctx.fillRect(bx + 14, by + 3, 3, 8);
    }
    // 近景暗角
    var vg = ctx.createLinearGradient(0, H - 70, 0, H);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg; ctx.fillRect(0, H - 70, W, 70);
  }

  // ==================== 绘制：精灵 / 实体 ====================
  function drawSprite(ctx, key, cx, feetY, k, flip) {
    var img = IMG[key]; if (!img) return;
    var w = img.width * k, h = img.height * k;
    ctx.imageSmoothingEnabled = false;
    if (flip) {
      ctx.save(); ctx.translate(cx, 0); ctx.scale(-1, 1);
      ctx.drawImage(img, -w / 2, feetY - h, w, h); ctx.restore();
    } else ctx.drawImage(img, cx - w / 2, feetY - h, w, h);
  }
  function drawSpriteC(ctx, key, cx, cy, k, flip, alpha) {
    var img = IMG[key]; if (!img) return;
    var w = img.width * k, h = img.height * k;
    ctx.imageSmoothingEnabled = false;
    if (alpha != null) ctx.globalAlpha = alpha;
    if (flip) {
      ctx.save(); ctx.translate(cx, 0); ctx.scale(-1, 1);
      ctx.drawImage(img, -w / 2, cy - h / 2, w, h); ctx.restore();
    } else ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
    if (alpha != null) ctx.globalAlpha = 1;
  }
  function drawSpriteSized(ctx, key, cx, feetY, w, h, flip) {
    var img = IMG[key]; if (!img) return;
    ctx.imageSmoothingEnabled = false;
    if (flip) { ctx.save(); ctx.translate(cx, 0); ctx.scale(-1, 1); ctx.drawImage(img, -w / 2, feetY - h, w, h); ctx.restore(); }
    else ctx.drawImage(img, cx - w / 2, feetY - h, w, h);
  }
  function shadow(ctx, x, w, a) {
    ctx.save();
    ctx.globalAlpha = a == null ? 0.4 : a;
    ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.ellipse(x, GY + 5, w / 2, w * 0.13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawPlayer(ctx) {
    var p = G.player; if (!p) return;
    var h = p.def, F = h.frames, K = h.scales;
    var air = GY - p.y;
    shadow(ctx, p.x, 48 * (1 - Math.min(0.5, air / 460)), 0.42 - Math.min(0.2, air / 1200));
    if (p.shieldT > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55 + 0.25 * Math.sin(G.tGlobal * 10);
      var sIm = IMG[FXK('shield_blue')];
      if (sIm) ctx.drawImage(sIm, p.x - 92, p.y - 222, 184, 232);
      ctx.restore();
    }
    if (p.invuln > 0 && !p.dead && Math.floor(p.invuln * 20) % 2 === 0) return;

    var key, k, flip = p.face < 0;
    if (p.dead) { key = F.dead[0]; k = K.dead; flip = false; }
    else if (p.ultT > 0) { var tu = 0.85 - p.ultT; key = F.ult[Math.min(2, Math.floor(tu / 0.28))]; k = K.ult; }
    else if (p.skillT > 0) { var ts = 0.5 - p.skillT; key = F.skill[Math.min(2, Math.floor(ts / 0.17))]; k = K.skill; }
    else if (p.rolling && p.onGround) { var i = Math.min(4, Math.floor(p.rollT / ROLL_TIME * 5)); key = F.roll[i]; k = K.roll; }
    else if (!p.onGround) {
      if (p.jumpT < 0.07) key = F.jump[0];
      else if (p.vy < -360) key = F.jump[1];
      else if (p.vy < 0) key = F.jump[2];
      else if (p.vy < 420) key = F.jump[2];
      else key = F.jump[3];
      k = K.jump;
    }
    else if (p.landT > 0) { key = F.jump[4]; k = K.jump; }
    else { var ri = Math.floor(p.runT * 11) % F.run.length; key = F.run[ri]; k = K.run; }
    drawSprite(ctx, key, p.x, p.y, k, flip);
  }

  function drawObstacles(ctx) {
    for (var i = 0; i < G.obstacles.length; i++) {
      var o = G.obstacles[i]; if (o.dead) continue;
      shadow(ctx, o.x, o.w * 0.95, 0.42);
      ctx.imageSmoothingEnabled = false;
      var x = o.x, b = GY + 2;
      if (o.kind === 'barrier') {
        var w = 56, hh = 34;
        // 支腿
        ctx.fillStyle = '#2b2d36'; ctx.fillRect(x - w / 2 + 6, b - 16, 6, 16); ctx.fillRect(x + w / 2 - 12, b - 16, 6, 16);
        // 横板（橙白条纹）
        ctx.fillStyle = '#1a1410'; ctx.fillRect(x - w / 2 - 2, b - hh - 2, w + 4, 22);
        ctx.fillStyle = '#ff8a3c'; ctx.fillRect(x - w / 2, b - hh, w, 18);
        ctx.fillStyle = '#f4efe2';
        for (var sx = 0; sx < w; sx += 16) { ctx.beginPath(); ctx.moveTo(x - w / 2 + sx + 6, b - hh); ctx.lineTo(x - w / 2 + sx + 12, b - hh); ctx.lineTo(x - w / 2 + sx + 4, b - hh + 18); ctx.lineTo(x - w / 2 + sx - 2, b - hh + 18); ctx.closePath(); ctx.fill(); }
        ctx.strokeStyle = '#1a1410'; ctx.lineWidth = 2; ctx.strokeRect(x - w / 2 - 1, b - hh - 1, w + 2, 20);
      } else if (o.kind === 'barrel') {
        var bw = 42, bh = 58;
        ctx.fillStyle = '#120d0c'; ctx.fillRect(x - bw / 2 - 2, b - bh - 2, bw + 4, bh + 2);
        ctx.fillStyle = '#3a1512'; ctx.fillRect(x - bw / 2, b - bh, bw, bh);
        ctx.fillStyle = '#c8402a'; ctx.fillRect(x - bw / 2 + 5, b - bh, bw - 10, bh);
        ctx.fillStyle = '#e8644a'; ctx.fillRect(x - bw / 2 + 10, b - bh, 8, bh);
        ctx.fillStyle = '#8a2a1c'; ctx.fillRect(x - bw / 2, b - bh, 5, bh); ctx.fillRect(x + bw / 2 - 5, b - bh, 5, bh);
        ctx.fillStyle = '#2a100e'; ctx.fillRect(x - bw / 2 - 1, b - bh, bw + 2, 6); ctx.fillRect(x - bw / 2 - 1, b - 8, bw + 2, 6);
        ctx.fillStyle = '#ffb347'; ctx.fillRect(x - bw / 2 - 1, b - bh + 1, bw + 2, 2); ctx.fillRect(x - bw / 2 - 1, b - 7, bw + 2, 2);
        ctx.fillStyle = '#ffd166'; ctx.fillRect(x - 9, b - bh / 2 - 8, 18, 17);
        ctx.fillStyle = '#1a1210'; ctx.fillRect(x - 2, b - bh / 2 - 5, 4, 7); ctx.fillRect(x - 2, b - bh / 2 + 4, 4, 3);
        ctx.strokeStyle = '#1a1210'; ctx.lineWidth = 2; ctx.strokeRect(x - bw / 2 - 1, b - bh - 1, bw + 2, bh + 2);
      } else if (o.kind === 'rubble') {
        var rw = 84, rh = 44;
        var cols = ['#6d6a66', '#8b8780', '#57534f', '#9b968d', '#4a4744'];
        var blocks = [[-30, 26, 34, 18], [-2, 14, 30, 30], [22, 24, 34, 20], [-14, 6, 22, 14], [8, 2, 20, 16]];
        for (var q = 0; q < blocks.length; q++) {
          var bl = blocks[q];
          ctx.fillStyle = '#1c1a1a'; ctx.fillRect(x + bl[0] - 2, b - bl[1] - bl[3] - 2, bl[2] + 4, bl[3] + 4);
          ctx.fillStyle = cols[q % cols.length]; ctx.fillRect(x + bl[0], b - bl[1] - bl[3], bl[2], bl[3]);
          ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(x + bl[0], b - bl[1] - bl[3], bl[2], 3);
        }
      } else if (o.kind === 'wreck') {
        var cw = 150, ch = 64;
        // 车体
        ctx.fillStyle = '#10131a'; ctx.fillRect(x - cw / 2 - 2, b - 42, cw + 4, 42);
        ctx.fillStyle = '#3a4a60'; ctx.fillRect(x - cw / 2, b - 40, cw, 38);
        ctx.fillStyle = '#27344a'; ctx.fillRect(x - cw / 2 + 2, b - 18, cw - 4, 14);
        // 车顶舱
        ctx.fillStyle = '#10131a'; ctx.fillRect(x - cw / 2 + 26, b - ch - 2, 84, 26);
        ctx.fillStyle = '#465a76'; ctx.fillRect(x - cw / 2 + 28, b - ch, 80, 22);
        // 车窗（碎）
        ctx.fillStyle = '#8fb3c9'; ctx.fillRect(x - cw / 2 + 34, b - ch + 4, 22, 14);
        ctx.fillStyle = '#6c93ad'; ctx.fillRect(x - cw / 2 + 60, b - ch + 4, 18, 14);
        ctx.fillStyle = '#2a3a4f'; ctx.fillRect(x - cw / 2 + 82, b - ch + 4, 20, 14);
        // 锈迹
        ctx.fillStyle = 'rgba(190,110,60,0.55)'; ctx.fillRect(x - 60, b - 34, 18, 10); ctx.fillRect(x + 20, b - 26, 26, 8);
        // 车轮
        ctx.fillStyle = '#0d0e12'; ctx.beginPath(); ctx.arc(x - 42, b - 2, 15, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 44, b - 2, 15, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#5b6372'; ctx.beginPath(); ctx.arc(x - 42, b - 2, 6, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 44, b - 2, 6, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function drawMobs(ctx) {
    for (var i = 0; i < G.mobs.length; i++) {
      var m = G.mobs[i]; if (m.dead) continue;
      var D = MOB_DEFS[m.kind], F = D.frames;
      var bob = 0, key;
      if (m.kind === 'drone') {
        bob = Math.sin(m.t * 7) * 5;
        key = m.state === 'attack' || m.x < 300 ? F.attack[Math.floor(m.t * 12) % 2] : F.idle[Math.floor(m.t * 12) % 2];
        shadow(ctx, m.x, 44, 0.2);
        drawSpriteC(ctx, key, m.x, GY - D.cy + bob, D.k);
        // 引擎火花
        if (Math.random() < 0.25) G.parts.push({ x: m.x + rand(-16, 16), y: GY - D.cy + 26, vx: rand(-20, 20), vy: rand(20, 60), life: 0.3, t: 0, size: 2.5, color: '#ff9a4d', grav: 0 });
      } else if (m.kind === 'wolf') {
        key = F.idle[Math.floor(m.t * 14) % 6];
        shadow(ctx, m.x, 66, 0.36);
        drawSprite(ctx, key, m.x, GY, D.k, false);
      } else if (m.kind === 'cultist') {
        bob = Math.sin(m.t * 3.2) * 5;
        key = m.state === 'attack' ? F.attack[Math.floor(m.t * 14) % 2] : F.idle[0];
        var orbGlow = m.state === 'attack';
        shadow(ctx, m.x, 44, 0.22);
        drawSpriteC(ctx, key, m.x, GY - D.cy + bob, D.k);
        if (orbGlow) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(120,255,120,0.35)'; ctx.beginPath(); ctx.arc(m.x - 22, GY - 62, 14, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
      } else {
        key = F.idle[Math.floor(m.t * 3) % 2];
        shadow(ctx, m.x, 66, 0.4);
        drawSprite(ctx, key, m.x, GY, D.k, false);
      }
    }
  }

  function drawBoss(ctx) {
    var b = G.boss; if (!b || G.state === 'warn') return;
    var def = b.def, F = def.frames, K = def.scales;
    var t = b.t;
    // 出场：0~0.4 只出特效，0.4~1.4 起身
    if (b.state === 'intro') {
      if (t < 0.4) return;
      shadow(ctx, b.x, 240, 0.45);
      drawSprite(ctx, F.rise, b.x, GY + (1 - Math.min(1, (t - 0.4) / 0.7)) * 60, K.rise, false);
      return;
    }
    if (b.dead) {
      shadow(ctx, b.x, 240, 0.35);
      var sink = Math.min(1, b.deadT / 1.2);
      ctx.save(); ctx.globalAlpha = 1 - Math.max(0, (b.deadT - 0.9) / 0.8);
      drawSprite(ctx, F.burst, b.x - 80, GY, K.burst, false);
      ctx.restore();
      return;
    }
    // 选中帧
    var key = F.idle[0], k = K.idle, drawBig = false;
    var flick = 0;
    if (b.stunT > 0) { key = F.hurt; k = K.hurt; }
    else if (b.bigDur > 0 && b.t >= b.bigStart && b.t <= b.bigStart + b.bigDur) { drawBig = true; }
    else if (b.action && b.shield) { key = F.shield || F.idle[0]; k = F.shield ? K.shield : K.idle; }
    else if (b.action) {
      if (b.t < 0.5) { key = F.windup[Math.floor(b.t / 0.12) % 2]; k = K.windup; }
      else { key = F.slam; k = K.slam; }
    } else {
      key = F.idle[Math.floor(G.time * 2.2) % F.idle.length]; k = K.idle;
      // 呼吸起伏
    }
    shadow(ctx, b.x, 250, 0.45);
    // 狂暴光环
    if (b.enraged) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var gr = ctx.createRadialGradient(b.x, GY - 110, 30, b.x, GY - 110, 220);
      gr.addColorStop(0, G.ctx ? (def.id === 'magma' ? 'rgba(255,90,40,0.22)' : 'rgba(190,120,255,0.22)') : 'rgba(255,80,40,0.2)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(b.x, GY - 110, 220, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    if (drawBig) {
      // 大招出手帧：原图 cast_0 是“带地面特效的整幅画面”，按固定尺寸画在 Boss 脚下
      var bigIm = IMG[F.big];
      var bigW = def.id === 'magma' ? 560 : 520;
      var bigH = bigIm ? bigW * bigIm.height / bigIm.width : bigW * 0.57;
      var bigCx = b.x - (def.id === 'magma' ? 90 : 0);
      ctx.imageSmoothingEnabled = false;
      if (bigIm) ctx.drawImage(bigIm, bigCx - bigW / 2, GY + 12 - bigH, bigW, bigH);
    } else {
      drawSprite(ctx, key, b.x, GY, k, false);
      if (b.hitFlash > 0) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55; drawSprite(ctx, key, b.x, GY, k, false); ctx.restore();
      }
    }
    // 护盾泡
    if (b.shield) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.42 + 0.16 * Math.sin(G.tGlobal * 8);
      var si = IMG[FXK('shield_blue')];
      if (si) ctx.drawImage(si, b.x - 190, GY - 340, 380, 380);
      ctx.restore();
      if (key) { ctx.save(); ctx.globalAlpha = 0.72; drawSprite(ctx, key, b.x, GY, k, false); ctx.restore(); }
    }
    // 冰冻/凝滞
    if (b.stunT > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35;
      ctx.fillStyle = '#9fd8ff'; ctx.beginPath(); ctx.ellipse(b.x - 30, GY - 110, 170, 130, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  function drawCoins(ctx) {
    for (var i = 0; i < G.coins.length; i++) {
      var c = G.coins[i];
      var bobY = c.vx == null ? Math.sin(c.t * 4 + i) * 3 : 0;
      drawCoin(ctx, c.x, c.y + bobY, c.t);
    }
  }
  function drawCoin(ctx, x, y, t) {
    var sw = Math.abs(Math.cos(t * 5));
    var rw = 4.5 + 6.5 * sw;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#3a2500';
    ctx.beginPath(); ctx.ellipse(x, y, rw + 2.5, 11.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffc93c';
    ctx.beginPath(); ctx.ellipse(x, y, rw, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffe98a';
    ctx.beginPath(); ctx.ellipse(x, y, rw * 0.55, 5, 0, 0, Math.PI * 2); ctx.fill();
    if (sw > 0.45) { ctx.fillStyle = '#fff6cc'; ctx.fillRect(x - 1.5, y - 4, 3, 4); }
    ctx.restore();
  }

  function drawWarnings(ctx) {
    for (var i = 0; i < G.warnings.length; i++) {
      var w = G.warnings[i];
      var k = clamp(w.t / w.dur, 0, 1), pulse = 0.55 + 0.45 * Math.sin(w.t * 26);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,90,60,' + (0.5 + 0.45 * pulse) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(w.x, GY + 4, w.r, w.r * 0.34, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,70,40,' + (0.10 + 0.14 * pulse) + ')';
      ctx.beginPath(); ctx.ellipse(w.x, GY + 4, w.r, w.r * 0.34, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,220,120,0.9)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(w.x, GY + 4, w.r * (1 - k * 0.75), w.r * 0.34 * (1 - k * 0.75), 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      // 目标标记
      txt(ctx, '!', w.x, GY - 18, 46, 'rgba(255,90,60,' + (0.6 + 0.4 * pulse) + ')', { align: 'center', stroke: 'rgba(0,0,0,0.6)', strokeW: 4 });
    }
  }

  function drawWaves(ctx) {
    for (var i = 0; i < G.waves.length; i++) {
      var w = G.waves[i];
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      if (w.kind === 'lava') {
        var im = IMG[FXK('lava_crack')];
        if (im) { ctx.imageSmoothingEnabled = true; ctx.drawImage(im, w.x - 80, GY - 88, 160, 96); }
        // 火舌
        var g = ctx.createRadialGradient(w.x, GY - 14, 4, w.x, GY - 14, 70);
        g.addColorStop(0, 'rgba(255,210,110,0.75)'); g.addColorStop(0.5, 'rgba(255,120,40,0.5)'); g.addColorStop(1, 'rgba(255,80,20,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(w.x, GY - 14, 62, 50, 0, 0, Math.PI * 2); ctx.fill();
      } else {
        var im2 = IMG[FXK('purple_slash')];
        if (im2) {
          ctx.imageSmoothingEnabled = true;
          ctx.translate(w.x, GY - 62);
          ctx.rotate(Math.sin(w.t * 16) * 0.08);
          ctx.globalAlpha = 0.95;
          ctx.drawImage(im2, -92, -92, 184, 184);
        }
      }
      ctx.restore();
    }
  }

  function drawMeteors(ctx) {
    for (var i = 0; i < G.meteors.length; i++) {
      var m = G.meteors[i]; var im = IMG[FXK('meteor')];
      if (!im) continue;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.imageSmoothingEnabled = true;
      ctx.translate(m.x, m.y); ctx.rotate(0.5 + m.t * 4);
      ctx.drawImage(im, -78, -78, 156, 156);
      ctx.restore();
    }
  }

  function drawOrbs(ctx) {
    for (var i = 0; i < G.orbs.length; i++) {
      var o = G.orbs[i];
      if (o.kind === 'void') {
        var im = IMG[FXK('void_orb')];
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.imageSmoothingEnabled = true;
        ctx.translate(o.x, o.y); ctx.rotate(o.t * 3);
        var sz = 76 + Math.sin(o.t * 20) * 5;
        if (im) ctx.drawImage(im, -sz / 2, -sz / 2, sz, sz);
        ctx.restore();
      } else {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        var g = ctx.createRadialGradient(o.x, o.y, 2, o.x, o.y, 26);
        g.addColorStop(0, 'rgba(230,255,200,0.95)'); g.addColorStop(0.4, 'rgba(130,255,120,0.8)'); g.addColorStop(1, 'rgba(40,160,60,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(o.x, o.y, 26, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#0f2f18'; ctx.beginPath(); ctx.arc(o.x, o.y, 7, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
  }

  function drawShots(ctx) {
    for (var i = 0; i < G.shots.length; i++) {
      var s = G.shots[i], im = IMG[FXK(s.fx)];
      if (!im) continue;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.imageSmoothingEnabled = true;
      ctx.translate(s.x, s.y); ctx.rotate(s.t * 12);
      ctx.drawImage(im, -s.size / 2, -s.size / 2, s.size, s.size);
      ctx.restore();
    }
  }

  function drawFx(ctx, layer) {
    layer = layer || 'front';
    for (var i = 0; i < G.fx.length; i++) {
      var f = G.fx[i]; var im = IMG[f.key]; if (!im) continue;
      if ((f.back ? 'back' : 'front') !== layer) continue;
      var k = clamp(f.t / f.dur, 0, 1);
      var sc = lerp(f.s0, f.s1, easeOut(k));
      var w = f.w * sc, h = f.h * sc;
      var a = f.alpha * (k < 0.62 ? 1 : (1 - (k - 0.62) / 0.38));
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      if (f.add) ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = clamp(a, 0, 1);
      if (f.rot) { ctx.translate(f.x, f.y); ctx.rotate(f.rot); ctx.drawImage(im, -w / 2, -h / 2, w, h); }
      else if (f.ground) ctx.drawImage(im, f.x - w / 2, f.y - h, w, h);
      else ctx.drawImage(im, f.x - w / 2, f.y - h / 2, w, h);
      ctx.restore();
    }
  }
  function drawParts(ctx) {
    for (var i = 0; i < G.parts.length; i++) {
      var q = G.parts[i], k = q.t / q.life;
      ctx.globalAlpha = clamp(1 - k * k, 0, 1);
      ctx.fillStyle = q.color;
      ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
    }
    ctx.globalAlpha = 1;
  }
  function drawTexts(ctx) {
    for (var i = 0; i < G.texts.length; i++) {
      var t = G.texts[i], k = t.t / t.dur;
      ctx.save(); ctx.globalAlpha = k < 0.7 ? 1 : (1 - (k - 0.7) / 0.3);
      txt(ctx, t.str, t.x, t.y, t.size, t.color, { align: 'center', stroke: 'rgba(0,0,0,0.75)', strokeW: 5 });
      ctx.restore();
    }
  }

  // ==================== HUD ====================
  function drawHeart(ctx, x, y, s, on) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.bezierCurveTo(-1, -3, -10, -3, -10, 4);
    ctx.bezierCurveTo(-10, 9, -4, 12, 0, 16);
    ctx.bezierCurveTo(4, 12, 10, 9, 10, 4);
    ctx.bezierCurveTo(10, -3, 1, -3, 0, 4);
    ctx.closePath();
    ctx.fillStyle = on ? '#ff4d5e' : 'rgba(255,255,255,0.14)'; ctx.fill();
    ctx.lineWidth = 1.6 / s; ctx.strokeStyle = on ? '#ffc2c8' : 'rgba(255,255,255,0.25)'; ctx.stroke();
    ctx.restore();
  }

  function drawHUD(ctx) {
    var p = G.player; if (!p) return;
    var h = p.def;
    ctx.save();
    // ---- 左上：英雄面板 ----
    roundRect(ctx, 18, 16, 268, 76, 12);
    ctx.fillStyle = 'rgba(8,10,18,0.66)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = h.color; ctx.globalAlpha = 0.85; ctx.stroke(); ctx.globalAlpha = 1;
    // 头像
    var im = IMG[h.frames.idle[0]];
    if (im) { ctx.imageSmoothingEnabled = false; ctx.drawImage(im, 26, 22, 44, 56); }
    txt(ctx, h.name, 82, 48, 24, '#fff');
    txt(ctx, '· ' + h.title + ' ·', 82 + h.name.length * 25 + 10, 47, 14, h.color, { shadow: false });
    for (var i = 0; i < p.maxHp; i++) drawHeart(ctx, 94 + i * 30, 62, 1.25, i < p.hp);

    // ---- 右上：分数 / 金币 ----
    roundRect(ctx, W - 262, 16, 244, 76, 12);
    ctx.fillStyle = 'rgba(8,10,18,0.66)'; ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.stroke();
    txt(ctx, '分数', W - 246, 44, 15, 'rgba(255,255,255,0.6)', { shadow: false });
    txt(ctx, fmt(G.score), W - 34, 46, 26, '#ffe066', { align: 'right' });
    drawCoin(ctx, W - 232, 70, G.tGlobal);
    txt(ctx, '× ' + G.coinCount, W - 214, 78, 20, '#ffd166');
    txt(ctx, '最高 ' + fmt(G.best), W - 34, 78, 14, 'rgba(255,255,255,0.55)', { align: 'right', shadow: false });

    // ---- 顶部中间：距离进度 / Boss 血条 ----
    var bx = 320, bw = 640, by = 30, bh = 18;
    if (G.state === 'boss' && G.boss) {
      var b = G.boss, def = b.def;
      txt(ctx, def.name, bx, by - 8, 22, def.color, { stroke: 'rgba(0,0,0,0.8)', strokeW: 4 });
      txt(ctx, def.sub, bx + bw, by - 8, 14, 'rgba(255,255,255,0.65)', { align: 'right', shadow: false });
      roundRect(ctx, bx - 2, by - 2, bw + 4, bh + 4, 8); ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fill();
      var ratio = clamp(b.hp / b.maxHp, 0, 1);
      roundRect(ctx, bx, by, bw, bh, 6); ctx.fillStyle = '#20141a'; ctx.fill();
      if (ratio > 0) {
        roundRect(ctx, bx, by, Math.max(8, bw * ratio), bh, 6);
        var gg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
        gg.addColorStop(0, '#ff9d3c'); gg.addColorStop(0.5, '#ff5a4a'); gg.addColorStop(1, '#c92a5a');
        ctx.fillStyle = gg; ctx.fill();
      }
      ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; roundRect(ctx, bx, by, bw, bh, 6); ctx.stroke();
      txt(ctx, Math.ceil(b.hp) + ' / ' + b.maxHp, bx + bw / 2, by + 14, 13, '#fff', { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 3 });
      // 状态标签（血条下方居中，避免和两侧面板重叠）
      var statuses = [];
      if (b.shield) statuses.push(['护盾中', '#9fd8ff']);
      if (b.enraged) statuses.push(['狂暴', '#ff5a4a']);
      if (b.stunT > 0) statuses.push(['凝滞 ' + b.stunT.toFixed(1) + 's', '#bfe6ff']);
      if (statuses.length) {
        var stStr = statuses.map(function (s) { return s[0]; }).join('  ·  ');
        txt(ctx, stStr, bx + bw / 2, by + 38, 16, statuses[0][1], { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 4 });
      }
    } else {
      var prog = clamp(G.worldX / STAGE_PX, 0, 1);
      txt(ctx, '距离 ' + Math.floor(G.distM) + ' / ' + STAGE_M + ' m', bx, by - 8, 17, 'rgba(255,255,255,0.85)', { stroke: 'rgba(0,0,0,0.7)', strokeW: 3 });
      txt(ctx, 'BOSS: ' + BOSS_DEFS[G.bossId].name, bx + bw, by - 8, 15, BOSS_DEFS[G.bossId].color, { align: 'right', stroke: 'rgba(0,0,0,0.7)', strokeW: 3 });
      roundRect(ctx, bx - 2, by - 2, bw + 4, bh + 4, 8); ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fill();
      roundRect(ctx, bx, by, bw, bh, 6); ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fill();
      roundRect(ctx, bx, by, Math.max(6, bw * prog), bh, 6);
      var g2 = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      g2.addColorStop(0, G.map.accent); g2.addColorStop(1, '#ffffff');
      ctx.fillStyle = g2; ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,0.3)'; roundRect(ctx, bx, by, bw, bh, 6); ctx.stroke();
    }

    // ---- 左下：大招 / 技能（一行紧凑排布，不挡角色）----
    var by0 = H - 86;
    var ready = p.gauge >= 100;
    // 大招
    roundRect(ctx, 28, by0, 62, 62, 12); ctx.fillStyle = 'rgba(8,10,18,0.78)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = ready ? '#ffe066' : 'rgba(255,255,255,0.22)'; ctx.stroke();
    txt(ctx, 'K', 59, by0 + 31, 24, ready ? '#ffe066' : 'rgba(255,255,255,0.5)', { align: 'center' });
    roundRect(ctx, 40, by0 + 40, 38, 6, 3); ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fill();
    roundRect(ctx, 40, by0 + 40, 38 * clamp(p.gauge / 100, 0, 1), 6, 3); ctx.fillStyle = ready ? '#ffe066' : h.color; ctx.fill();
    txt(ctx, h.ultName, 100, by0 + 26, 18, ready ? '#ffe066' : '#fff');
    txt(ctx, ready ? '大招就绪！按 K 释放' : '大招 · 能量 ' + Math.floor(p.gauge) + '%', 100, by0 + 48, 12, ready ? '#ffe066' : 'rgba(255,255,255,0.55)', { shadow: false, weight: 'normal' });
    // 技能
    var scd = p.skillCd <= 0;
    roundRect(ctx, 262, by0, 62, 62, 12); ctx.fillStyle = 'rgba(8,10,18,0.78)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = scd ? h.color : 'rgba(255,255,255,0.22)'; ctx.stroke();
    txt(ctx, 'J', 293, by0 + 36, 24, scd ? '#fff' : 'rgba(255,255,255,0.5)', { align: 'center' });
    if (p.skillCd > 0) {
      var ck = clamp(p.skillCd / h.skillCd, 0, 1);
      roundRect(ctx, 262, by0, 62, 62 * ck, 12); ctx.fillStyle = 'rgba(0,0,0,0.62)'; ctx.fill();
      txt(ctx, p.skillCd.toFixed(1), 293, by0 + 38, 20, '#fff', { align: 'center' });
    }
    txt(ctx, h.skillName, 334, by0 + 26, 18, scd ? '#fff' : 'rgba(255,255,255,0.65)');
    txt(ctx, scd ? '技能就绪 · 按 J' : '技能冷却中…', 334, by0 + 48, 12, 'rgba(255,255,255,0.55)', { shadow: false, weight: 'normal' });

    // ---- 右下：操作提示 ----
    txt(ctx, 'A/D 移动 · W 跳(二段) · S 翻滚 · J 技能 · K 大招 · P 暂停 · M 静音', W - 20, H - 14, 13, 'rgba(255,255,255,0.5)', { align: 'right', shadow: false, weight: 'normal' });
    ctx.restore();
  }

  // ==================== 菜单 / 覆盖层 ====================
  function hotspot(id, x, y, w, h) { G.hotspots.push({ id: id, x: x, y: y, w: w, h: h }); }
  function isHover(id) { return G.hoverId === id; }

  function drawMenu(ctx) {
    var map = MAP_LIST[G.mapIdx];
    // 背景：当前选中的地图
    var img = IMG[map.key];
    if (img) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(img, 0, 0, W, H);
    } else { ctx.fillStyle = '#14161f'; ctx.fillRect(0, 0, W, H); }
    ctx.fillStyle = 'rgba(6,8,14,0.74)'; ctx.fillRect(0, 0, W, H);
    var vg = ctx.createLinearGradient(0, 0, 0, H);
    vg.addColorStop(0, 'rgba(0,0,0,0.55)'); vg.addColorStop(0.35, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.6)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

    // 标题
    txt(ctx, '海岸疾跑 2D', 640, 84, 70, '#ffffff', { align: 'center', stroke: 'rgba(0,0,0,0.9)', strokeW: 10 });
    ctx.save(); ctx.globalAlpha = 0.25; ctx.fillStyle = '#ff8a3d'; ctx.fillRect(440, 96, 400, 4); ctx.restore();
    txt(ctx, '末 世 废 墟 · 像 素 横 版 跑 酷', 640, 122, 20, 'rgba(255,255,255,0.78)', { align: 'center', shadow: false, weight: 'normal' });

    // ---- 英雄卡片 ----
    txt(ctx, '选择英雄', 204, 160, 18, 'rgba(255,255,255,0.7)', { shadow: false });
    txt(ctx, '← → 切换', 1076, 160, 15, 'rgba(255,255,255,0.45)', { align: 'right', shadow: false, weight: 'normal' });
    var cw = 200, ch = 252, gap = 24, x0 = (W - (cw * 4 + gap * 3)) / 2, cy0 = 172;
    for (var i = 0; i < HERO_LIST.length; i++) {
      var h = HERO_LIST[i], x = x0 + i * (cw + gap), sel = i === G.heroIdx, hov = isHover('hero' + i);
      ctx.save();
      if (sel) { ctx.shadowColor = h.color; ctx.shadowBlur = 22; }
      roundRect(ctx, x, cy0 + (sel ? -4 : 0), cw, ch, 14);
      ctx.fillStyle = sel ? 'rgba(24,28,44,0.94)' : (hov ? 'rgba(18,22,34,0.88)' : 'rgba(12,14,24,0.82)'); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = sel ? 3 : 1.5; ctx.strokeStyle = sel ? h.color : 'rgba(255,255,255,0.16)'; ctx.stroke();
      ctx.restore();
      var yy = cy0 + (sel ? -4 : 0);
      var im = IMG[h.frames.idle[0]];
      if (im) {
        ctx.imageSmoothingEnabled = false;
        var kh = 1.75 + (sel ? 0.08 : 0);
        var w = im.width * kh, hh = im.height * kh;
        ctx.drawImage(im, x + cw / 2 - w / 2, yy + 150 - hh, w, hh);
        // 脚下光圈
        ctx.save(); ctx.globalAlpha = sel ? 0.5 : 0.2; ctx.fillStyle = h.color;
        ctx.beginPath(); ctx.ellipse(x + cw / 2, yy + 154, 48, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
      txt(ctx, h.name, x + cw / 2, yy + 186, 24, sel ? '#fff' : 'rgba(255,255,255,0.82)', { align: 'center' });
      txt(ctx, '· ' + h.title + ' ·', x + cw / 2, yy + 206, 13, h.color, { align: 'center', shadow: false });
      txt(ctx, 'J ' + h.skillName, x + cw / 2, yy + 228, 14, 'rgba(255,255,255,0.8)', { align: 'center', shadow: false });
      txt(ctx, 'K ' + h.ultName, x + cw / 2, yy + 246, 14, 'rgba(255,255,255,0.62)', { align: 'center', shadow: false });
      hotspot('hero' + i, x, cy0, cw, ch);
    }

    // ---- 地图卡片 ----
    txt(ctx, '选择地图（BOSS 随之变化）', 218, 462, 18, 'rgba(255,255,255,0.7)', { shadow: false });
    txt(ctx, '↑ ↓ 切换', 1062, 462, 15, 'rgba(255,255,255,0.45)', { align: 'right', shadow: false, weight: 'normal' });
    var mw = 272, mh = 104, mgap = 14, mx0 = (W - (mw * 3 + mgap * 2)) / 2, my0 = 474;
    for (var j = 0; j < MAP_LIST.length; j++) {
      var m = MAP_LIST[j], mx = mx0 + j * (mw + mgap), msel = j === G.mapIdx, mhov = isHover('map' + j);
      roundRect(ctx, mx, my0, mw, mh, 12);
      ctx.fillStyle = msel ? 'rgba(24,28,44,0.94)' : (mhov ? 'rgba(18,22,34,0.88)' : 'rgba(12,14,24,0.82)'); ctx.fill();
      ctx.lineWidth = msel ? 3 : 1.5; ctx.strokeStyle = msel ? m.accent : 'rgba(255,255,255,0.16)'; ctx.stroke();
      var mimg = IMG[m.key];
      if (mimg) {
        ctx.save(); roundRect(ctx, mx + 10, my0 + 12, 128, 80, 8); ctx.clip();
        ctx.imageSmoothingEnabled = true;
        var sc = Math.max(128 / mimg.width, 80 / mimg.height);
        ctx.drawImage(mimg, mx + 10 - (mimg.width * sc - 128) / 2, my0 + 12 - (mimg.height * sc - 80) / 2, mimg.width * sc, mimg.height * sc);
        ctx.restore();
      }
      txt(ctx, m.name, mx + 150, my0 + 40, 19, msel ? '#fff' : 'rgba(255,255,255,0.85)');
      txt(ctx, 'BOSS：' + (m.boss === 'random' ? '随机' : BOSS_DEFS[m.boss].name), mx + 150, my0 + 64, 14, m.accent, { shadow: false });
      txt(ctx, m.sub, mx + 150, my0 + 86, 12, 'rgba(255,255,255,0.5)', { shadow: false, weight: 'normal' });
      hotspot('map' + j, mx, my0, mw, mh);
    }

    // ---- 开始按钮 ----
    var bw = 340, bh = 58, bx = (W - bw) / 2, by = 598;
    var bhov = isHover('start');
    ctx.save();
    ctx.shadowColor = 'rgba(255,170,80,0.8)'; ctx.shadowBlur = bhov ? 26 : 14;
    roundRect(ctx, bx, by, bw, bh, 29);
    var bg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    bg.addColorStop(0, bhov ? '#ffb347' : '#ff8a3d'); bg.addColorStop(1, '#ff5a4a');
    ctx.fillStyle = bg; ctx.fill();
    ctx.restore();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,240,200,0.85)'; roundRect(ctx, bx, by, bw, bh, 29); ctx.stroke();
    txt(ctx, '开 始 游 戏  ( Enter )', 640, by + 38, 26, '#fff', { align: 'center', stroke: 'rgba(60,20,0,0.75)', strokeW: 5 });
    hotspot('start', bx, by, bw, bh);

    txt(ctx, 'A/D 或 ← → 移动 · W/↑/空格 跳跃（可二段跳） · S/↓ 翻滚（空中下压） · J 技能 · K 大招', 640, 678, 14, 'rgba(255,255,255,0.62)', { align: 'center', shadow: false, weight: 'normal' });
    txt(ctx, '跑酷段：跳过路障 / 废车，翻滚钻过机械蜂与弹幕，吃金币充能 → 尽头迎战 Boss', 640, 700, 13, 'rgba(255,255,255,0.42)', { align: 'center', shadow: false, weight: 'normal' });
    if (G.muted) txt(ctx, '已静音 (M)', W - 24, 30, 14, 'rgba(255,255,255,0.6)', { align: 'right', shadow: false });
  }

  function statRows() {
    return [
      ['英雄', HERO_LIST[G.heroIdx].name + ' · ' + HERO_LIST[G.heroIdx].title],
      ['地图', G.map ? G.map.name : '-'],
      ['距离', Math.floor(G.distM) + ' m'],
      ['金币', G.coinCount + ' 枚'],
      ['击杀 / 清理', G.kills + ' 个'],
      ['得分', fmt(G.score)]
    ];
  }
  function drawPanel(ctx, title, titleColor, sub) {
    ctx.fillStyle = 'rgba(4,6,12,0.72)'; ctx.fillRect(0, 0, W, H);
    var pw = 640, ph = 470, px = (W - pw) / 2, py = (H - ph) / 2 - 10;
    roundRect(ctx, px, py, pw, ph, 22); ctx.fillStyle = 'rgba(14,17,28,0.96)'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = titleColor; ctx.stroke();
    txt(ctx, title, W / 2, py + 74, 52, titleColor, { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 8 });
    if (sub) txt(ctx, sub, W / 2, py + 104, 16, 'rgba(255,255,255,0.65)', { align: 'center', shadow: false, weight: 'normal' });
    var rows = statRows(), ry = py + 146;
    for (var i = 0; i < rows.length; i++) {
      var y = ry + i * 36;
      ctx.fillStyle = 'rgba(255,255,255,0.045)'; roundRect(ctx, px + 70, y - 24, pw - 140, 32, 8); ctx.fill();
      txt(ctx, rows[i][0], px + 92, y, 17, 'rgba(255,255,255,0.6)', { shadow: false, weight: 'normal' });
      txt(ctx, rows[i][1], px + pw - 92, y, 19, i === rows.length - 1 ? '#ffe066' : '#fff', { align: 'right' });
    }
    return { px: px, py: py, pw: pw, ph: ph };
  }
  function drawButton(ctx, id, x, y, w, h, label, primary) {
    var hov = isHover(id);
    roundRect(ctx, x, y, w, h, 14);
    ctx.fillStyle = primary ? (hov ? '#ffb347' : '#ff8a3d') : (hov ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.08)'); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = primary ? 'rgba(255,240,200,0.9)' : 'rgba(255,255,255,0.3)'; ctx.stroke();
    txt(ctx, label, x + w / 2, y + h / 2 + 7, 20, '#fff', { align: 'center' });
    hotspot(id, x, y, w, h);
  }

  function drawOverlay(ctx) {
    var st = G.state;
    // 受击红闪
    if (G.flashT > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(' + (G.flashColor || '255,60,60') + ',' + (G.flashT * 1.5) + ')';
      ctx.fillRect(0, 0, W, H); ctx.restore();
    }
    if (st === 'warn') {
      var k = 1 - G.warnT / 2.3, pulse = 0.55 + 0.45 * Math.sin(G.tGlobal * 16);
      var def = BOSS_DEFS[G.bossId];
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 250, W, 190);
      ctx.fillStyle = 'rgba(255,60,50,' + (0.55 * pulse) + ')'; ctx.fillRect(0, 250, W, 4); ctx.fillRect(0, 436, W, 4);
      txt(ctx, 'W A R N I N G', 640, 322, 74, 'rgba(255,80,60,' + (0.75 + 0.25 * pulse) + ')', { align: 'center', stroke: 'rgba(0,0,0,0.85)', strokeW: 10 });
      txt(ctx, 'BOSS 来袭：' + def.name + ' — ' + def.sub, 640, 372, 26, '#fff', { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 5 });
      txt(ctx, '注意躲避落石与冲击波，用 J 技能 / K 大招输出', 640, 412, 18, 'rgba(255,255,255,0.8)', { align: 'center', shadow: false, weight: 'normal' });
      // 进度条
      ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(340, 470, 600, 6);
      ctx.fillStyle = '#ff5a4a'; ctx.fillRect(340, 470, 600 * clamp(k, 0, 1), 6);
      ctx.restore();
    }
    if (G.paused) {
      ctx.fillStyle = 'rgba(4,6,12,0.72)'; ctx.fillRect(0, 0, W, H);
      txt(ctx, '已 暂 停', 640, 270, 56, '#fff', { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 8 });
      txt(ctx, 'P / Esc 继续 · R 重新开始 · Enter 继续', 640, 316, 18, 'rgba(255,255,255,0.7)', { align: 'center', shadow: false, weight: 'normal' });
      drawButton(ctx, 'resume', 470, 360, 340, 54, '继续游戏 (P)', true);
      drawButton(ctx, 'restart', 470, 428, 340, 54, '重新开始 (R)', false);
      drawButton(ctx, 'menu', 470, 496, 340, 54, '返回主菜单 (Esc)', false);
    }
    if (st === 'victory') {
      var P = drawPanel(ctx, '任 务 完 成', '#ffe066', 'BOSS「' + (G.boss ? G.boss.def.name : '') + '」已被击破！');
      var by = P.py + P.ph - 86;
      drawButton(ctx, 'restart', P.px + 70, by, 240, 56, '再来一局 (Enter)', true);
      drawButton(ctx, 'menu', P.px + P.pw - 310, by, 240, 56, '返回主菜单 (Esc)', false);
    }
    if (st === 'defeat') {
      var P2 = drawPanel(ctx, '行 动 失 败', '#ff6b6b', '生命耗尽……再来一次！');
      var by2 = P2.py + P2.ph - 86;
      drawButton(ctx, 'restart', P2.px + 70, by2, 240, 56, '重新挑战 (Enter)', true);
      drawButton(ctx, 'menu', P2.px + P2.pw - 310, by2, 240, 56, '返回主菜单 (Esc)', false);
    }
    if (st === 'dying') {
      txt(ctx, '倒 下 了…', 640, 320, 46, 'rgba(255,90,90,' + clamp(G.dyingT / 0.4, 0, 1) + ')', { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 8 });
    }
  }

  // ==================== 总渲染 ====================
  function render() {
    var ctx = G.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#0a0b10'; ctx.fillRect(0, 0, W, H);
    G.hotspots = [];
    if (G.state === 'loading') {
      txt(ctx, '海岸疾跑 2D', 640, 320, 60, '#fff', { align: 'center' });
      txt(ctx, '加载素材中… ' + G.loading + ' / ' + G.total, 640, 380, 20, 'rgba(255,255,255,0.7)', { align: 'center', shadow: false, weight: 'normal' });
      roundRect(ctx, 440, 410, 400, 10, 5); ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fill();
      if (G.total) { roundRect(ctx, 440, 410, 400 * G.loading / G.total, 10, 5); ctx.fillStyle = '#ff8a3d'; ctx.fill(); }
      return;
    }
    if (G.state === 'menu') { drawMenu(ctx); return; }

    var sx = 0, sy = 0;
    if (G.shakeT > 0) { var m = G.shakeMag * clamp(G.shakeT / 0.3, 0, 1); sx = (Math.random() - 0.5) * 2 * m; sy = (Math.random() - 0.5) * 2 * m; }
    ctx.save(); ctx.translate(sx, sy);
    drawBackground(ctx);
    drawGround(ctx);
    drawWarnings(ctx);
    drawObstacles(ctx);
    drawWaves(ctx);
    drawBoss(ctx);
    drawMobs(ctx);
    drawCoins(ctx);
    drawFx(ctx, 'back');
    drawPlayer(ctx);
    drawMeteors(ctx);
    drawShots(ctx);
    drawOrbs(ctx);
    drawFx(ctx, 'front');
    drawParts(ctx);
    drawTexts(ctx);
    ctx.restore();

    drawHUD(ctx);
    drawOverlay(ctx);
  }

  // ==================== 启动 ====================
  function computeScales() {
    // 英雄：按状态组中位高度归一化，保证各状态身高一致
    HERO_LIST.forEach(function (h) {
      var ref = IMG[h.frames.idle[0]] ? IMG[h.frames.idle[0]].height : 59;
      h.scales = { idle: HERO_K };
      ['run', 'jump', 'roll', 'skill', 'ult', 'dead'].forEach(function (st) {
        var hs = h.frames[st].map(function (k) { return IMG[k] ? IMG[k].height : ref; }).sort(function (a, b) { return a - b; });
        var med = hs[Math.floor(hs.length / 2)] || ref;
        h.scales[st] = clamp(HERO_K * ref / med, HERO_K * 0.7, HERO_K * 1.32);
      });
    });
    // Boss：统一到 targetH
    Object.keys(BOSS_DEFS).forEach(function (id) {
      var b = BOSS_DEFS[id], sc = {};
      ['idle', 'windup', 'slam', 'rise', 'shield', 'hurt', 'enrage', 'burst'].forEach(function (st) {
        var v = b.frames[st]; if (!v) return;
        var arr = Array.isArray(v) ? v : [v];
        var hs = arr.map(function (k) { return IMG[k] ? IMG[k].height : 100; }).sort(function (a, b2) { return a - b2; });
        var med = hs[Math.floor(hs.length / 2)] || 100;
        sc[st] = clamp(b.targetH / med, 0.6, 4.5);
      });
      b.scales = sc;
    });
  }

  function boot() {
    var canvas = document.getElementById('game');
    if (!canvas) return;
    G.ctx = canvas.getContext('2d');
    loadSave();
    bindInput(canvas);
    G.state = 'loading';
    var keys = collectKeys();
    G.total = keys.length;
    loadImages(keys, function (d, t) { G.loading = d; G.total = t; }).then(function () {
      computeScales();
      G.state = 'menu';
      G.map = MAP_LIST[G.mapIdx];
      G.hoverId = null;
      last = performance.now();
    });
  }

  // ==================== 主循环 ====================
  var last = 0;
  function frame(now) {
    var dt = (now - last) / 1000;
    last = now;
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.05) dt = 0.05;
    try { update(dt); render(); } catch (e) { console.error(e); }
    requestAnimationFrame(frame);
  }

  // 调试 / 测试接口
  window.__game = {
    G: G, IMG: IMG, HERO_LIST: HERO_LIST, MAP_LIST: MAP_LIST, BOSS_DEFS: BOSS_DEFS,
    render: render,
    step: function (n) { for (var i = 0; i < (n || 1); i++) update(0.016); },
    start: function (hi, mi) { newRun(hi == null ? G.heroIdx : hi, mi == null ? G.mapIdx : mi); },
    menu: goMenu,
    toBoss: function () { if (G.state === 'run') G.worldX = STAGE_PX - 20; },
    bossNow: function () { if (G.state !== 'boss') { G.god(true); G.worldX = STAGE_PX; updateWarn(2.4); } },
    god: function (v) { G.debug.invincible = v !== false; },
    gauge: function (v) { if (G.player) G.player.gauge = v == null ? 100 : v; },
    hp: function (v) { if (G.player) G.player.hp = v; },
    hitBoss: function (d) { damageBoss(d == null ? 10 : d); },
    forceAttack: function (name) {
      var b = G.boss; if (!b || b.dead) return false;
      b.lastAttack = name; b.state = 'action'; b.t = 0; b.action = name; b.bigDur = 0; b.bigT = 0; b.bigStart = 0.55; b.stunT = 0;
      if (b.def.id === 'magma') startMagmaAttack(name); else startVoidAttack(name);
      return true;
    },
    skip: function (sec, opt) {
      opt = opt || {}; var t0 = performance.now();
      if (opt.god) G.debug.invincible = true;
      var n = Math.floor(sec / 0.016);
      for (var i = 0; i < n; i++) {
        if (opt.autoplay) autoplayStep();
        update(0.016);
        if (G.state === 'victory' || G.state === 'defeat') break;
      }
      if (opt.god === false) G.debug.invincible = false;
      return performance.now() - t0;
    },
    snapshot: function () {
      var p = G.player, b = G.boss;
      return {
        state: G.state, paused: G.paused, hp: p ? p.hp : null, x: p ? Math.round(p.x) : null, y: p ? Math.round(p.y) : null,
        onGround: p ? p.onGround : null, rolling: p ? p.rolling : null, gauge: p ? Math.round(p.gauge) : null, skillCd: p ? +p.skillCd.toFixed(2) : null,
        dist: Math.round(G.distM), worldX: Math.round(G.worldX), score: G.score, coins: G.coinCount, kills: G.kills,
        boss: b ? { id: b.def.id, hp: b.hp, maxHp: b.maxHp, state: b.state, action: b.action, shield: b.shield, stun: +b.stunT.toFixed(2), enraged: b.enraged, dead: b.dead } : null,
        obstacles: G.obstacles.length, mobs: G.mobs.length, orbs: G.orbs.length, waves: G.waves.length, coinsN: G.coins.length, fx: G.fx.length
      };
    },
    setInput: function (o) { for (var k in o) { if (k in G.inp) G.inp[k] = !!o[k]; } }
  };

  // 极简自动演示（测试用）：看到障碍/小怪就跳，能量满就放大招
  function autoplayStep() {
    var p = G.player; if (!p || p.dead) return;
    var inp = G.inp, danger = false;
    if (G.state === 'run') {
      var list = G.obstacles.concat(G.mobs);
      for (var i = 0; i < list.length; i++) {
        var o = list[i], dx = o.x - p.x;
        var w0 = o.w ? o.w / 2 : o.hw;
        if (dx > -24 && dx < 30 + w0 + 128) { danger = true; break; }
      }
      G.obstacles.forEach(function (ob) { if (!ob.dead && Math.abs(ob.x - p.x) < 60) danger = true; });
    }
    var want = danger && p.onGround;
    inp.up = want || !p.onGround;
    G.just.up = want && !p._autoUp;
    p._autoUp = want;
    if (G.state === 'boss' && G.boss && !G.boss.dead && G.boss.stunT <= 0) {
      if (p.gauge >= 100 && G.boss.action && !G.boss.shield) G.just.ult = true;
      if (p.skillCd <= 0 && G.boss.action && !G.boss.shield) G.just.skill = true;
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { boot(); requestAnimationFrame(frame); });
  else { boot(); requestAnimationFrame(frame); }
})();