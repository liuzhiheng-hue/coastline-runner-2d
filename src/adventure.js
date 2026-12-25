/* 海岸疾跑 · 冒险版（2D 像素横版动作冒险，类似泰拉瑞亚的侧视自由移动）
 * 与跑酷版的区别：
 *  - 角色不会自动跑，也不卷轴推进；镜头跟着玩家走，玩家用 A/D 自己控制左右
 *  - 有普通攻击（J / 鼠标左键），有翻滚（S，带无敌帧，可以穿过水平技能）
 *  - 小怪和 Boss 一律朝着玩家出招（贴图、弹幕、冲击波方向都跟玩家位置一致）
 *  - 素材与跑酷版共用 assets/（像素角色 + 未像素化特效 + 末世废墟地图）
 */
(function () {
  'use strict';
  var W = 1280, H = 720, GROUND_TOP = 505, GY = 606, WORLD_W = 2400;
  var GRAV = 2400, P_SPEED = 310, P_ACC = 3800, JUMP_V = -840, DJUMP_V = -760;
  var ROLL_TIME = 0.40, ROLL_V = 450, ROLL_CD = 0.55;
  var P_MIN_X = 40, BOSS_X = 2120, P_MAX_X = BOSS_X - 132, BOSS_AWAKE_X = 1140;
  // Boss 战镜头：Boss 站屏幕 x≈1020（cam=1100），立绘/大字帧/弹幕与冲击波生成点全部落在画面内
  var BOSS_CAM = BOSS_X - 1020;             // 1100
  var BOSS_ARENA_L = BOSS_CAM + 36;         // 1136：Boss 醒来后玩家左边界，防止跑出画面
  var CINE_DUR = 1.2;                       // Boss 出场镜头右推演出时长(秒)，期间锁玩家输入
  var GUARD_TIME = 2.0;                     // 开局无敌保护(秒)
  // 陨石 y=-60、vy=1000 落到地面(y>=GY-24)所需 ≈0.642s（落石在生成当帧就会走一步，所以按 0.642 对齐帧数：
// 圈缩到最小时 r.t≈0.63 生成落石，41 帧后砸地，预警圈也在同一帧 t<=0 消失）
  var METEOR_FALL = (GY - 24 + 60) / 1000;
  var LOAD_FAIL_MAX = 8;                    // 素材加载失败超过这个数量才拦在加载页
  var HERO_K = 2.05;
  var FONT = '"PingFang SC","Microsoft YaHei","Noto Sans SC","Heiti SC",sans-serif';

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(rand(a, b + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function fmt(n) { return String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function sgn(v) { return v < 0 ? -1 : 1; }

  // ==================== 素材 ====================
  function HF(dir, st, arr) { return arr.map(function (i) { return 'sprites/heroes/' + dir + '/' + st + '/' + st + '_' + i + '.png'; }); }
  function BK(dir, st, i) { return 'sprites/bosses/' + dir + '/' + st + '/' + st + '_' + i + '.png'; }
  function MK(dir, st, i) { return 'sprites/mobs/' + dir + '/' + st + '/' + st + '_' + i + '.png'; }
  function FXK(name) { return 'fx/' + name + '.webp'; }

  var IMG = {};
  function assetUrl(key) {
    var d = window.__ASSET_DATA__;
    return (d && d[key]) ? d[key] : ('assets/' + key);
  }
  function loadImages(keys, onProgress) {
    var done = 0, fails = [];
    return Promise.all(keys.map(function (k) {
      return new Promise(function (res) {
        var im = new Image();
        im.onload = function () { IMG[k] = im; done++; if (onProgress) onProgress(done, keys.length); res(); };
        im.onerror = function () { console.warn('[素材加载失败] ' + k); fails.push(k); done++; if (onProgress) onProgress(done, keys.length); res(); };
        im.src = assetUrl(k);
      });
    })).then(function () { return fails; });
  }

  // ==================== 数据：英雄 ====================
  // 注意：英雄像素帧原生朝向是「左」，绘制时 face>0 需要水平翻转（flip = face > 0）
  // reach：技能作用距离（从角色中心到前方多少 px）。技能判定框、技能特效尺寸、菜单英雄卡标注统一用这个值
  // 技能伤害：对 Boss = skillDmg；对小怪 = skillDmg + 8（清杂更痛）
  var HERO_LIST = [
    {
      id: 'chixiao', dir: 'hero1_chixiao', name: '赤霄', title: '焰刃', color: '#ff8a3d', color2: '#ffd166',
      mode: 'dash', dashDist: 150, reach: 240, invuln: 0.8, skillCd: 6.0, skillDmg: 12, ultDmg: 30, stun: 0, stunName: '',
      skillName: '焰刃突进', skillHint: 'J 普攻，K 焰刃突进，L 烈焰环身',
      ultName: '烈焰环身', castFx: 'sparks_gold', hitFx: 'fire_ring', ultFx: 'fire_ring', projFx: 'sparks_gold',
      frames: {
        idle: HF('hero1_chixiao', 'base', [0]),
        run: HF('hero1_chixiao', 'actions', [0, 1]).concat(['sprites/heroes/hero1_chixiao/base/base_1.png', 'sprites/heroes/hero1_chixiao/base/base_2.png']),
        jump: HF('hero1_chixiao', 'jump', [0, 1, 2, 3, 4]),
        roll: HF('hero1_chixiao', 'roll', [0, 1, 2, 3, 4]),
        attack: HF('hero1_chixiao', 'cast', [0, 2, 3]),
        skill: HF('hero1_chixiao', 'cast', [1, 3, 4]),
        ult: HF('hero1_chixiao', 'cast', [4, 5]),
        dead: HF('hero1_chixiao', 'base', [5])
      }
    },
    {
      id: 'linjing', dir: 'hero2_linjing', name: '凛晶', title: '霜盾', color: '#7fd4ff', color2: '#d8f4ff',
      mode: 'shield', dashDist: 0, reach: 170, invuln: 1.6, skillCd: 7.0, skillDmg: 11, ultDmg: 28, stun: 1.6, stunName: '冻结',
      skillName: '冰盾格挡', skillHint: 'J 普攻，K 冰盾格挡，L 冰晶暴风雪（冻结）',
      ultName: '冰晶暴风雪', castFx: 'impact_ice', hitFx: 'impact_ice', ultFx: 'ring_ice', projFx: 'sparks_ice',
      frames: {
        idle: HF('hero2_linjing', 'base', [0]),
        run: HF('hero2_linjing', 'actions', [0, 1]).concat(['sprites/heroes/hero2_linjing/base/base_1.png', 'sprites/heroes/hero2_linjing/base/base_2.png']),
        jump: HF('hero2_linjing', 'jump', [0, 1, 2, 3, 4]),
        roll: HF('hero2_linjing', 'roll', [0, 1, 2, 3, 4]),
        attack: HF('hero2_linjing', 'cast', [0, 2, 3]),
        skill: HF('hero2_linjing', 'cast', [1, 3, 4]),
        ult: HF('hero2_linjing', 'cast', [4, 5]),
        dead: HF('hero2_linjing', 'base', [5])
      }
    },
    {
      id: 'yezhi', dir: 'hero3_yezhi', name: '夜织', title: '幽影', color: '#b07cff', color2: '#e2ccff',
      mode: 'leap', dashDist: 0, reach: 170, invuln: 1.1, skillCd: 6.0, skillDmg: 13, ultDmg: 28, stun: 0, stunName: '',
      skillName: '钩索摆荡', skillHint: 'J 普攻，K 钩索摆荡（高跃 + 清弹幕），L 烟影迷踪',
      ultName: '烟影迷踪', castFx: 'purple_slash', hitFx: 'purple_smoke', ultFx: 'purple_smoke', projFx: 'purple_slash',
      frames: {
        idle: HF('hero3_yezhi', 'base', [0]),
        run: HF('hero3_yezhi', 'actions', [0, 1]).concat(['sprites/heroes/hero3_yezhi/base/base_1.png', 'sprites/heroes/hero3_yezhi/moves/moves_0.png']),
        jump: HF('hero3_yezhi', 'jump', [0, 1, 2, 3, 4]),
        roll: HF('hero3_yezhi', 'roll', [0, 1, 2, 3, 4]),
        attack: HF('hero3_yezhi', 'cast', [0, 2, 3]),
        skill: HF('hero3_yezhi', 'cast', [1, 3, 4]),
        ult: HF('hero3_yezhi', 'cast', [4, 5]),
        dead: HF('hero3_yezhi', 'base', [5])
      }
    },
    {
      id: 'liangzi', dir: 'hero4_liangzi', name: '量子·跃', title: '光子', color: '#4ff0d0', color2: '#d2fff7',
      mode: 'dash', dashDist: 190, reach: 280, invuln: 0.9, skillCd: 7.0, skillDmg: 14, ultDmg: 28, stun: 1.8, stunName: '凝滞',
      skillName: '光子瞬移', skillHint: 'J 普攻，K 光子瞬移，L 时间凝滞（定身）',
      ultName: '时间凝滞', castFx: 'ring_photon', hitFx: 'vortex_photon', ultFx: 'vortex_photon', projFx: 'sparks_photon',
      frames: {
        idle: HF('hero4_liangzi', 'base', [0]),
        run: HF('hero4_liangzi', 'actions', [0, 1]).concat(['sprites/heroes/hero4_liangzi/base/base_1.png', 'sprites/heroes/hero4_liangzi/base/base_2.png']),
        jump: HF('hero4_liangzi', 'jump', [0, 1, 2, 3, 4]),
        roll: HF('hero4_liangzi', 'roll', [0, 1, 2, 3, 4]),
        attack: HF('hero4_liangzi', 'cast', [0, 2, 3]),
        skill: HF('hero4_liangzi', 'cast', [1, 3, 4]),
        ult: HF('hero4_liangzi', 'cast', [4, 5]),
        dead: HF('hero4_liangzi', 'base', [5])
      }
    }
  ];

  // ==================== 数据：地图 ====================
  var MAP_LIST = [
    // 小怪顺序=出场顺序：第一只固定放飞行怪（不近战），保证开局 2 秒内不会被贴脸偷袭
    { id: 'map1', key: 'maps/map1_ruin_city.webp', name: '坍塌都市主干道', sub: '废墟 · 主干道', boss: 'magma', bossName: '熔岩巨灵', accent: '#ffb347',
      mobs: ['drone', 'drone', 'wolf', 'golem', 'wolf'] },
    { id: 'map2', key: 'maps/map2_ruin_overpass.webp', name: '断裂高架', sub: '废墟 · 高架桥', boss: 'void', bossName: '虚空吞噬者', accent: '#b98bff',
      mobs: ['drone', 'drone', 'cultist', 'cultist', 'wolf'] },
    { id: 'map3', key: 'maps/map3_ruin_village.webp', name: '城郊残村断桥', sub: '废墟 · 残村', boss: 'random', bossName: '随机 Boss', accent: '#e8c48a',
      mobs: ['drone', 'cultist', 'wolf', 'golem'] }
  ];

  // ==================== 数据：Boss ====================
  var BOSS_DEFS = {
    magma: {
      id: 'magma', name: '熔岩巨灵', sub: '地底熔岩的暴君', hp: 170, targetH: 230, bigW: 560, bigDx: -70, bigFlip: false,
      color: '#ff7a3c', color2: '#ffd166',
      frames: {
        idle: [BK('boss1_rongyan', 'actions', 0), BK('boss1_rongyan', 'actions', 5)],
        windup: [BK('boss1_rongyan', 'actions', 2), BK('boss1_rongyan', 'actions', 3)],
        slam: BK('boss1_rongyan', 'actions', 1),
        big: BK('boss1_rongyan', 'cast', 0),
        hurt: BK('boss1_rongyan', 'state', 0),
        enrage: BK('boss1_rongyan', 'state', 1),
        burst: BK('boss1_rongyan', 'state', 2),
        rise: BK('boss1_rongyan', 'state', 3)
      },
      attacks: ['meteor', 'wave', 'summon', 'wave', 'meteor']
    },
    void: {
      id: 'void', name: '虚空吞噬者', sub: '裂隙彼端的凝视者', hp: 190, targetH: 236, bigW: 540, bigDx: -50, bigFlip: true,
      color: '#b07cff', color2: '#e2ccff',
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
      attacks: ['barrage', 'sweep', 'shield', 'barrage', 'summon']
    }
  };
  var ATTACK_TITLE = {
    meteor: '陨石落石!', wave: '熔岩冲击波!', summon: '召唤援兵!',
    barrage: '虚空弹幕!', sweep: '紫弧斩!', shield: '虚空护盾!'
  };

  // ==================== 数据：小怪 ====================
  var MOB_DEFS = {
    drone: {
      dir: 'mob1_drone', k: 1.48, hw: 26, hh: 18, cy: 96, fly: true, hp: 18, spd: 85, name: '机械蜂',
      frames: { idle: [MK('mob1_drone', 'actions', 0), MK('mob1_drone', 'actions', 1)], attack: [MK('mob1_drone', 'actions', 2), MK('mob1_drone', 'actions', 3)], dead: [MK('mob1_drone', 'state', 3)] }
    },
    wolf: {
      dir: 'mob2_ironwolf', k: 1.75, hw: 30, hh: 24, cy: 24, fly: false, hp: 28, spd: 130, name: '冲锋铁狼',
      frames: { idle: [0, 1, 2, 3, 4, 5].map(function (i) { return MK('mob2_ironwolf', 'actions', i); }), attack: [MK('mob2_ironwolf', 'actions', 2), MK('mob2_ironwolf', 'actions', 3)], dead: [MK('mob2_ironwolf', 'state', 3)] }
    },
    cultist: {
      dir: 'mob3_cultist', k: 1.85, hw: 20, hh: 30, cy: 84, fly: true, hp: 20, spd: 60, name: '咒符浮士',
      frames: { idle: [MK('mob3_cultist', 'actions', 0)], attack: [MK('mob3_cultist', 'actions', 1), MK('mob3_cultist', 'actions', 2)], dead: [MK('mob3_cultist', 'state', 3)] }
    },
    golem: {
      dir: 'mob4_stonegolem', k: 2.25, hw: 30, hh: 30, cy: 30, fly: false, hp: 44, spd: 48, name: '岩甲投掷兵',
      frames: { idle: [MK('mob4_stonegolem', 'actions', 5), MK('mob4_stonegolem', 'actions', 0)], attack: [MK('mob4_stonegolem', 'actions', 1), MK('mob4_stonegolem', 'actions', 2)], dead: [MK('mob4_stonegolem', 'state', 3)] }
    }
  };

  var FX_NAMES = ['dust', 'ring_white', 'afterimage', 'hit_red', 'shield_blue', 'sparks_gold', 'impact_burst', 'coin_heap',
    'fire_ring', 'meteor', 'lava_explosion', 'lava_crack', 'void_orb', 'purple_slash', 'purple_smoke',
    'sparks_ice', 'ring_ice', 'impact_ice', 'sparks_photon', 'ring_photon', 'vortex_photon'];

  // ==================== 状态 ====================
  var G = {
    ctx: null, state: 'loading', paused: false, heroIdx: 0, mapIdx: 0, map: null, hero: null,
    heroList: HERO_LIST, tGlobal: 0, loading: 0, total: 0,
    cam: 0, camTarget: 0, player: null, boss: null, mobs: [], orbs: [], waves: [], rocks: [], warnRings: [], meteors: [],
    fx: [], parts: [], texts: [], timers: [],
    shakeT: 0, shakeMag: 0, flashT: 0, flashColor: '255,60,60',
    score: 0, coinCount: 0, coinBonus: 0, kills: 0, endT: 0, dyingT: 0,
    inp: { left: false, right: false, up: false, down: false },
    just: {}, muted: false, hoverId: null, hotspots: [],
    cine: null,                       // Boss 出场镜头演出 {t, dur, from, to}
    touch: false,                     // 触屏模式（虚拟摇杆 + 按钮）
    loadFails: [],                    // 素材加载失败的 key 列表
    debug: { invincible: false }, best: 0
  };

  // ==================== 音效 ====================
  var AC = null, NOISE = null;
  function getAC() {
    if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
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
      case 'attack': tone(520, 240, 0.09, 'square', 0.05); noiseSnd(0.07, 0.05, 0, 2600); break;
      case 'coin': tone(980, 980, 0.06, 'square', 0.04); tone(1480, 1480, 0.09, 'square', 0.04, 0.055); break;
      case 'hurt': tone(200, 60, 0.22, 'sawtooth', 0.1); noiseSnd(0.2, 0.12, 0, 700); break;
      case 'break': noiseSnd(0.16, 0.1, 0, 1400); tone(180, 90, 0.12, 'square', 0.05); break;
      case 'skill': tone(300, 880, 0.26, 'sawtooth', 0.06); noiseSnd(0.22, 0.06, 0, 2400); break;
      case 'ult': tone(180, 720, 0.5, 'sawtooth', 0.07); tone(360, 1440, 0.5, 'square', 0.035); noiseSnd(0.45, 0.1, 0, 3000); break;
      case 'block': tone(760, 420, 0.12, 'sine', 0.06); break;
      case 'bosshit': tone(150, 80, 0.1, 'square', 0.07); noiseSnd(0.08, 0.07, 0, 1800); break;
      case 'explode': noiseSnd(0.4, 0.16, 0, 900); tone(120, 40, 0.35, 'sawtooth', 0.08); break;
      case 'boss': tone(90, 55, 0.9, 'sawtooth', 0.1); noiseSnd(0.9, 0.1, 0.1, 500); break;
      case 'win': [523, 659, 784, 1047].forEach(function (f, i) { tone(f, f, 0.18, 'square', 0.055, i * 0.13); }); break;
      case 'lose': tone(400, 90, 0.7, 'sawtooth', 0.08); break;
      case 'shieldup': tone(500, 1100, 0.25, 'sine', 0.06); break;
    }
  }

  // ==================== 绘制小工具 ====================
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
  function drawSprite(ctx, key, cx, feetY, k, flip, alpha) {
    var img = IMG[key]; if (!img) return;
    var w = img.width * k, h = img.height * k;
    ctx.imageSmoothingEnabled = false;
    if (alpha != null) ctx.globalAlpha = alpha;
    if (flip) {
      ctx.save(); ctx.translate(cx, 0); ctx.scale(-1, 1);
      ctx.drawImage(img, -w / 2, feetY - h, w, h); ctx.restore();
    } else ctx.drawImage(img, cx - w / 2, feetY - h, w, h);
    if (alpha != null) ctx.globalAlpha = 1;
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
  function shadow(ctx, x, w, a, y) {
    ctx.save();
    ctx.globalAlpha = a == null ? 0.4 : a;
    ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.ellipse(x, (y == null ? GY : y) + 5, w / 2, w * 0.13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // ==================== 特效 / 粒子 / 飘字 / 定时器 ====================
  function addFx(name, x, y, opt) {
    opt = opt || {};
    G.fx.push({
      key: FXK(name), x: x, y: y, w: opt.w || 160, h: opt.h || 160, t: 0, dur: opt.dur || 0.4,
      s0: opt.s0 == null ? 1 : opt.s0, s1: opt.s1 == null ? 1 : opt.s1, add: opt.add !== false,
      ground: !!opt.ground, back: !!opt.back, alpha: opt.alpha == null ? 1 : opt.alpha
    });
  }
  function addParts(x, y, n, color, opt) {
    opt = opt || {};
    for (var i = 0; i < n; i++) {
      var a = rand(0, Math.PI * 2), s = rand(opt.spd0 || 60, opt.spd1 || 260);
      G.parts.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (opt.up || 60), life: rand(0.25, opt.life || 0.6), t: 0, size: rand(2, opt.size || 5), color: color, grav: opt.grav == null ? 700 : opt.grav });
    }
  }
  function addText(x, y, str, color, size) { G.texts.push({ x: x, y: y, str: str, color: color || '#fff', size: size || 26, t: 0, dur: 1.1 }); }
  function after(t, fn, tag) { G.timers.push({ t: t, fn: fn, tag: tag || 'b' }); }
  function clearTimers(tag) { G.timers = G.timers.filter(function (tm) { return tm.tag !== tag; }); }
  function updateTimers(dt) {
    for (var i = 0; i < G.timers.length; i++) { G.timers[i].t -= dt; if (G.timers[i].t <= 0) G.timers[i].done = true; }
    var due = G.timers.filter(function (tm) { return tm.done; });
    G.timers = G.timers.filter(function (tm) { return !tm.done; });
    due.forEach(function (tm) { try { tm.fn(); } catch (e) { console.error(e); } });
  }
  function shake(t, m) { G.shakeT = Math.max(G.shakeT, t); G.shakeMag = Math.max(G.shakeMag, m); }
  function updateFx(dt) {
    var i;
    for (i = G.fx.length - 1; i >= 0; i--) { G.fx[i].t += dt; if (G.fx[i].t >= G.fx[i].dur) G.fx.splice(i, 1); }
    for (i = G.parts.length - 1; i >= 0; i--) {
      var q = G.parts[i]; q.t += dt; if (q.t >= q.life) { G.parts.splice(i, 1); continue; }
      q.vy += q.grav * dt; q.x += q.vx * dt; q.y += q.vy * dt;
    }
    for (i = G.texts.length - 1; i >= 0; i--) { var t = G.texts[i]; t.t += dt; t.y -= 34 * dt; if (t.t >= t.dur) G.texts.splice(i, 1); }
  }

  // ==================== 玩家 ====================
  function newPlayer(hero) {
    return {
      def: hero, x: 260, y: GY, vy: 0, vx: 0, onGround: true, jumps: 1, jumpT: 1, landT: 0,
      rolling: false, rollT: 0, rollCd: 0, dead: false, deadT: 0, face: 1,
      hp: 5, maxHp: 5, invuln: GUARD_TIME, guardT: GUARD_TIME, skillCd: 0, skillT: 0, ultT: 0, dashT: 0, dashVx: 0,
      shieldT: 0, gauge: 0, runT: 0, rollFxT: 0,
      attackT: 0, attackCd: 0, attackHit: false, canCut: false, hitCombo: 0, comboT: 0
    };
  }
  function inRollDodge(p) { return p.rolling && p.onGround; }
  function pBox(p) {
    if (p.rolling && p.onGround) return { hw: 24, hh: 21, cy: p.y - 21 };
    return { hw: 18, hh: 42, cy: p.y - 42 };
  }
  function circHitPlayer(x, y, r) {
    var p = G.player, b = pBox(p);
    var cx = clamp(x, p.x - b.hw, p.x + b.hw), cy = clamp(y, b.cy - b.hh, b.cy + b.hh);
    var dx = x - cx, dy = y - cy;
    return dx * dx + dy * dy < r * r;
  }
  function arenaLeft() { return (G.boss && G.boss.awake && !G.boss.dead) ? Math.max(P_MIN_X, BOSS_ARENA_L) : P_MIN_X; }

  function startRoll() {
    var p = G.player;
    p.rolling = true; p.rollT = 0; p.rollCd = ROLL_CD; p.attackT = 0; p.landT = 0;
    p.invuln = Math.max(p.invuln, 0.12);
    addFx('dust', p.x - p.face * 16, GY + 2, { w: 110, h: 62, dur: 0.3, ground: true, add: false, alpha: 0.8 });
    sfx('roll');
  }

  function updatePlayer(dt) {
    var p = G.player, h = p.def, inp = G.inp, j = G.just;
    p.invuln = Math.max(0, p.invuln - dt); p.skillCd = Math.max(0, p.skillCd - dt); p.skillT = Math.max(0, p.skillT - dt);
    p.ultT = Math.max(0, p.ultT - dt); p.shieldT = Math.max(0, p.shieldT - dt); p.rollCd = Math.max(0, p.rollCd - dt);
    p.attackCd = Math.max(0, p.attackCd - dt); p.landT = Math.max(0, p.landT - dt); p.jumpT += dt;
    if (p.guardT > 0) p.guardT = Math.max(0, p.guardT - dt);
    if (p.comboT > 0) { p.comboT -= dt; if (p.comboT <= 0) p.hitCombo = 0; }

    if (p.dead) { p.deadT += dt; p.vx = 0; return; }

    // ---- 翻滚 ----
    if (j.down && !p.rolling && p.onGround && p.rollCd <= 0 && p.skillT <= 0 && p.ultT <= 0) startRoll();
    if (p.rolling) {
      p.rollT += dt;
      p.vx = p.face * ROLL_V;
      p.rollFxT = (p.rollFxT || 0) - dt;
      if (p.rollFxT <= 0) { p.rollFxT = 0.07; addFx('afterimage', p.x - p.face * 22, p.y - 40, { w: 66, h: 84, dur: 0.18, add: true, alpha: 0.32 }); }
      if (p.rollT >= ROLL_TIME) { p.rolling = false; p.rollT = 0; }
    }

    // ---- 技能 / 大招 ----
    if (j.skill && p.skillCd <= 0 && p.skillT <= 0 && p.ultT <= 0) activateSkill();
    if (j.ult && p.gauge >= 100 && p.ultT <= 0) activateUlt();

    // ---- 普攻 ----
    if (j.attack && p.attackCd <= 0 && p.attackT <= 0 && !p.rolling && p.skillT <= 0 && p.ultT <= 0) {
      p.attackT = 0.30; p.attackCd = 0.34; p.attackHit = false;
      sfx('attack');
    }
    if (p.attackT > 0) {
      p.attackT -= dt;
      if (!p.attackHit && p.attackT <= 0.20) { p.attackHit = true; doAttack(); }
    }

    // ---- 水平移动 ----
    if (p.dashT > 0) {
      p.dashT -= dt; p.vx = p.dashVx;
    } else if (!p.rolling) {
      var dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      if (p.skillT > 0 || p.ultT > 0) dir = 0;
      if (dir !== 0 && p.attackT <= 0) p.face = dir;   // 出招瞬间锁朝向，避免贴图来回翻
      var tv = dir * P_SPEED;
      if (p.vx < tv) p.vx = Math.min(tv, p.vx + P_ACC * dt);
      else if (p.vx > tv) p.vx = Math.max(tv, p.vx - P_ACC * dt);
    }

    // ---- 跳跃 ----
    if (j.up) {
      if (p.onGround) {
        p.vy = JUMP_V; p.onGround = false; p.jumps = 1; p.jumpT = 0; p.canCut = true;
        p.rolling = false; p.rollT = 0; p.landT = 0;
        sfx('jump');
        addFx('dust', p.x, GY + 2, { w: 90, h: 52, dur: 0.26, ground: true, add: false, alpha: 0.7 });
      } else if (p.jumps < 2 && p.skillT <= 0) {
        p.vy = DJUMP_V; p.jumps = 2; p.jumpT = 0; p.canCut = true; sfx('jump2');
        addFx('ring_white', p.x, p.y - 30, { w: 110, h: 70, dur: 0.26, add: true, alpha: 0.7 });
      }
    }
    if (!inp.up && p.vy < -320 && p.canCut) { p.vy = -320; p.canCut = false; }
    if (p.vy >= 0) p.canCut = false;

    // ---- 重力 ----
    if (!p.onGround || p.vy < 0) {
      p.vy += GRAV * dt;
      p.y += p.vy * dt;
      if (p.y >= GY) {
        p.y = GY; p.vy = 0; p.onGround = true; p.jumps = 1; p.landT = 0.09;
        addFx('dust', p.x, GY + 2, { w: 100, h: 56, dur: 0.24, ground: true, add: false, alpha: 0.6 });
      }
    }

    // ---- 水平位移 + 边界（Boss 醒来后左边界锁进竞技场，防止跑出画面）----
    var lmin = arenaLeft();
    p.x = clamp(p.x + p.vx * dt, lmin, P_MAX_X);
    if (p.x <= lmin && p.vx < 0) p.vx = 0;
    if (p.x >= P_MAX_X && p.vx > 0) p.vx = 0;

    // ---- 跑动动画时间 ----
    if (p.onGround && Math.abs(p.vx) > 30) p.runT += dt * (Math.abs(p.vx) / P_SPEED); else p.runT = 0;

    // ---- 能量自然回复（很慢）----
    p.gauge = Math.min(100, p.gauge + dt * 1.2);
  }

  // 一次「有效命中」的统一结算（只在真的打到东西时调用：回能 + 连击加分）
  function onPlayerHit() {
    var p = G.player;
    p.hitCombo++; p.comboT = 2.2;                  // 2.2s 内不继续命中就断连
    var cb = Math.min(10, p.hitCombo) * 2;         // 连击 1~10 层，每层 +2 分（单次最高 +20）
    G.score += cb;
    p.gauge = Math.min(100, p.gauge + 5);
    if (p.hitCombo >= 2) addText(p.x, p.y - 152, '连击 ×' + p.hitCombo + '  +' + cb, '#ffd166', 20);
  }

  // 普通攻击判定：身前矩形斧头范围
  function doAttack() {
    var p = G.player, h = p.def;
    var x0 = p.x + (p.face > 0 ? 8 : -132), x1 = x0 + 124;
    var y0 = p.y - 102, y1 = p.y - 2;
    var hitAny = false, i;
    addFx(h.projFx, p.x + p.face * 78, p.y - 58, { w: 128, h: 128, dur: 0.22, s0: 0.6, s1: 1.05, add: true, alpha: 0.85 });
    addFx('ring_white', p.x + p.face * 70, p.y - 54, { w: 110, h: 120, dur: 0.16, add: true, alpha: 0.35 });
    // 砍弹幕
    for (i = G.orbs.length - 1; i >= 0; i--) {
      var o = G.orbs[i];
      if (o.x >= x0 - 12 && o.x <= x1 + 12 && o.y >= y0 - 12 && o.y <= y1 + 12) {
        addFx(o.kind === 'void' ? 'purple_smoke' : 'sparks_gold', o.x, o.y, { w: 110, h: 110, dur: 0.26, add: true });
        addParts(o.x, o.y, 8, o.kind === 'void' ? '#c79bff' : '#ffd166', { spd1: 240 });
        G.orbs.splice(i, 1); hitAny = true;
      }
    }
    // 砍小怪
    for (i = 0; i < G.mobs.length; i++) {
      var m = G.mobs[i]; if (m.dead) continue;
      var mcy = m.fly ? GY - m.def.cy : GY - m.def.hh;
      if (m.x + m.def.hw > x0 && m.x - m.def.hw < x1 && mcy + m.def.hh > y0 && mcy - m.def.hh < y1) {
        damageMob(m, 10, p.face); hitAny = true;
      }
    }
    // 砍 Boss：护盾挡住时 damageBoss 返回 false，不算命中、不回能（堵住对护盾刷大招的漏洞）
    var b = G.boss;
    if (b && b.awake && !b.dead && x1 > b.x - 108 && x0 < b.x + 108 && (GY - p.y) < 140) {
      if (damageBoss(10, false)) hitAny = true;
    }
    if (hitAny) onPlayerHit();
  }

  // ---- 技能 ----
  function activateSkill() {
    var p = G.player, h = p.def, b = G.boss;
    p.skillCd = h.skillCd; p.skillT = 0.5; p.rolling = false;
    p.invuln = Math.max(p.invuln, h.invuln);
    // 技能特效尺寸跟着 reach 走：宽 = reach*1.25，中心在身前 reach*0.5 → 左右覆盖约 [p.x-0.13*reach, p.x+1.13*reach]
    addFx(h.castFx, p.x + p.face * (h.reach * 0.5), p.y - 54, { w: h.reach * 1.25, h: h.reach * 1.25, dur: 0.42, s0: 0.5, s1: 1.05, add: true, alpha: 0.8 });
    sfx('skill');
    if (h.mode === 'dash') {
      p.dashT = 0.2; p.dashVx = (h.dashDist / 0.2) * p.face;
      addFx('dust', p.x, GY + 2, { w: 140, h: 70, dur: 0.3, ground: true, add: false, alpha: 0.8 });
      addFx(h.projFx, p.x + p.face * (h.reach * 0.4), p.y - 54, { w: h.reach * 0.75, h: h.reach * 0.75, dur: 0.3, add: true, alpha: 0.85 });
      // 冲刺清沿途弹幕
      for (var i = G.orbs.length - 1; i >= 0; i--) {
        var o = G.orbs[i];
        if ((o.x - p.x) * p.face > -20 && (o.x - p.x) * p.face < h.dashDist + 70) {
          addFx('purple_smoke', o.x, o.y, { w: 100, h: 100, dur: 0.24, add: true }); G.orbs.splice(i, 1);
        }
      }
    } else if (h.mode === 'shield') {
      p.shieldT = 1.8;
      addFx('shield_blue', p.x, p.y - 4, { w: 200, h: 230, dur: 1.8, add: true, s0: 0.5, s1: 1.0, alpha: 0.95 });
      sfx('shieldup');
    } else if (h.mode === 'leap') {
      p.vy = -1040; p.onGround = false; p.jumps = 1; p.jumpT = 0; p.canCut = false;
      addFx('purple_slash', p.x, p.y - 60, { w: 230, h: 230, dur: 0.32, add: true, back: true, s0: 0.45, s1: 1.0, alpha: 0.9 });
      addFx('purple_smoke', p.x, p.y - 50, { w: 190, h: 175, dur: 0.42, add: true, back: true, s0: 0.55, s1: 1.05, alpha: 0.85 });
      // 清掉场上弹幕
      G.orbs.length = 0;
      addText(p.x, p.y - 120, '弹幕清空!', h.color, 24);
      p.gauge = Math.min(100, p.gauge + 6);
    }
    // 技能命中判定：前方 reach 区域（判定框、特效尺寸、菜单「技能范围」统一用 h.reach）
    // 技能伤害：Boss = skillDmg；小怪 = skillDmg + 8（清杂更痛）
    var reach = h.reach;
    var ax0 = p.face > 0 ? p.x - 24 : p.x - reach, ax1 = p.face > 0 ? p.x + reach : p.x + 24;
    var hitAny = false;
    for (var k = 0; k < G.mobs.length; k++) {
      var m = G.mobs[k]; if (m.dead) continue;
      if (m.x >= ax0 && m.x <= ax1) { damageMob(m, h.skillDmg + 8, p.face); hitAny = true; }
    }
    if (b && b.awake && !b.dead && ax1 > b.x - 100 && ax0 < b.x + 100) { if (damageBoss(h.skillDmg, false)) hitAny = true; }
    if (hitAny) onPlayerHit();
  }

  // ---- 大招 ----
  function activateUlt() {
    var p = G.player, h = p.def, b = G.boss;
    p.gauge = 0; p.ultT = 0.9; p.invuln = Math.max(p.invuln, 1.7); p.rolling = false;
    sfx('ult'); shake(0.4, 12); G.flashT = 0.13; G.flashColor = '255,255,255';
    addText(p.x, p.y - 140, h.ultName, h.color, 30);
    if (h.id === 'chixiao') {
      addFx('fire_ring', p.x, p.y + 6, { w: 520, h: 300, dur: 0.75, ground: true, add: true, s0: 0.3, s1: 1.25 });
      addFx('hit_red', p.x, p.y - 60, { w: 290, h: 290, dur: 0.45, add: true, s0: 0.5, s1: 1.15, alpha: 0.85 });
      addFx('sparks_gold', p.x, p.y - 70, { w: 260, h: 260, dur: 0.6, add: true, s0: 0.5, s1: 1.25, alpha: 0.85 });
    } else if (h.id === 'linjing') {
      addFx('ring_ice', p.x, p.y + 6, { w: 520, h: 250, dur: 0.8, ground: true, add: true, s0: 0.3, s1: 1.3, alpha: 0.85 });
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
    shake(0.35, 10);
    // 清弹幕 + 清掉延迟出招定时器（狂暴二连波 / 0.22s·0.44s 延迟弹）→ 不会再「大招后 0.6s 又冒出弹」
    clearTimers('b');
    G.orbs.length = 0; G.waves.length = 0; G.warnRings.length = 0; G.meteors.length = 0; G.rocks.length = 0;
    for (var i = 0; i < G.mobs.length; i++) { if (!G.mobs[i].dead) damageMob(G.mobs[i], 60, p.face); }
    if (b && b.awake && !b.dead) {
      damageBoss(h.ultDmg, true);
      if (h.stun > 0 && !b.dead) {
        b.stunT = Math.max(b.stunT, h.stun); b.state = 'idle'; b.t = Math.max(b.t, h.stun);
        addText(b.x - 60, GY - 290, h.stunName + '!', h.color, 30);
        b.shield = false;
      }
    }
  }

  // ---- 玩家受击 ----
  // kind: 'h' = 水平伤害（弹幕/冲击波/近身碰撞，翻滚可躲）；'v' = 垂直落石/爆炸（翻滚无效，要跳开或走开）
  function hitPlayer(dmg, fromX, kind) {
    var p = G.player;
    if (!p || p.dead || G.debug.invincible) return;
    if (kind === 'h' && inRollDodge(p)) return;      // 翻滚无敌：躲水平技能
    if (p.invuln > 0) return;
    if (p.shieldT > 0) {
      addFx('ring_white', p.x, p.y - 54, { w: 180, h: 180, dur: 0.3, add: true });
      addText(p.x, p.y - 120, '格挡!', '#9fd8ff', 24);
      sfx('block'); p.invuln = 0.4; return;
    }
    p.hp -= dmg; p.invuln = 1.4; p.shieldT = 0; p.rolling = false; p.hitCombo = 0; p.comboT = 0;
    shake(0.26, 10); G.flashT = 0.24; G.flashColor = '255,60,60';
    addFx('hit_red', p.x, p.y - 52, { w: 160, h: 160, dur: 0.36, add: true });
    addParts(p.x, p.y - 50, 10, '#ff6b6b', { spd1: 260 });
    sfx('hurt');
    if (fromX != null) {
      var kd = sgn(p.x - fromX);
      p.vx = kd * 220; p.x = clamp(p.x + kd * 26, arenaLeft(), P_MAX_X);
    }
    if (p.hp <= 0) {
      p.hp = 0; p.dead = true; p.deadT = 0;
      G.state = 'dying'; G.dyingT = 0;
      clearTimers('b'); sfx('lose');
    }
  }

  // ==================== 小怪 ====================
  function spawnMob(kind, x) {
    var D = MOB_DEFS[kind];
    var m = { kind: kind, def: D, x: clamp(x, 80, P_MAX_X - 40), hp: D.hp, maxHp: D.hp, face: -1, t: rand(0, 2), fireT: rand(1.2, 2.2), state: 'idle', stateT: 0, vx: 0, dead: false, hitFlash: 0, bob: rand(0, 6) };
    G.mobs.push(m);
    addFx('dust', m.x, GY + 2, { w: 130, h: 70, dur: 0.35, ground: true, add: false, alpha: 0.75 });
    return m;
  }
  function damageMob(m, d, dir) {
    if (m.dead) return;
    m.hp -= d; m.hitFlash = 0.12; m.x = clamp(m.x + (dir || 1) * 16, 60, P_MAX_X);
    addText(m.x, m.fly ? GY - m.def.cy - 44 : GY - 110, '-' + d, '#ffe066', 24);
    addFx('impact_burst', m.x, m.fly ? GY - m.def.cy : GY - 40, { w: 100, h: 100, dur: 0.24, add: true, alpha: 0.8 });
    if (m.hp <= 0) {
      m.dead = true; m.deadT = 0;
      addFx('impact_burst', m.x, m.fly ? GY - m.def.cy : GY - 40, { w: 150, h: 150, dur: 0.34, add: true });
      addFx('coin_heap', m.x, GY - 24, { w: 90, h: 90, dur: 0.5, add: true, alpha: 0.9 });
      addParts(m.x, m.fly ? GY - m.def.cy : GY - 46, 14, '#ffd166', { spd1: 300 });
      G.score += 30; G.kills++; G.coinCount++;
      G.player.gauge = Math.min(100, G.player.gauge + 8);
      addText(m.x, GY - 140, '击破!', '#ffd166', 24);
      sfx('break');
    } else sfx('bosshit');
  }
  function updateMobs(dt) {
    var p = G.player, i;
    for (i = G.mobs.length - 1; i >= 0; i--) {
      var m = G.mobs[i];
      if (m.dead) { m.deadT += dt; if (m.deadT > 0.5) G.mobs.splice(i, 1); continue; }
      var D = m.def;
      m.t += dt; m.hitFlash = Math.max(0, m.hitFlash - dt); m.stateT = Math.max(0, m.stateT - dt);
      var dx = p.x - m.x;
      m.face = dx >= 0 ? 1 : -1;
      if (m.state === 'windup') {
        if (m.stateT <= 0) { m.state = 'idle'; mobHit(m); m.fireT = rand(2.0, 3.0); }
        continue;
      }
      if (m.state === 'idle') {
        var adx = Math.abs(dx);
        if (D.fly) {
          // 飞行怪：保持 240~320 距离，朝玩家水平移动
          var want = (adx > 300) ? 1 : (adx < 210 ? -1 : 0);
          m.vx = want * D.spd * m.face; // 朝玩家靠近或后退
          m.x = clamp(m.x + (want === 0 ? 0 : (want * m.face) * D.spd * dt), 80, P_MAX_X);
          m.fireT -= dt;
          if (m.fireT <= 0) { m.state = 'windup'; m.stateT = 0.4; }
        } else if (m.kind === 'wolf') {
          var spd = adx < 420 ? D.spd * 1.7 : D.spd;
          if (adx > 74) m.x = clamp(m.x + m.face * spd * dt, 80, P_MAX_X);
          if (adx < 110 && Math.abs(GY - p.y) < 90) { m.state = 'windup'; m.stateT = 0.3; }
        } else {
          if (adx > 80) m.x = clamp(m.x + m.face * D.spd * dt, 80, P_MAX_X);
          if (adx < 120 && Math.abs(GY - p.y) < 90) { m.state = 'windup'; m.stateT = 0.32; }
        }
      }
      // 接触伤害（翻滚可穿过）
      if (!p.dead) {
        var mcy = D.fly ? GY - D.cy : GY - D.hh;
        if (Math.abs(m.x - p.x) < D.hw + 20 && Math.abs(mcy - (p.y - 40)) < D.hh + 46) {
          if (inRollDodge(p)) { /* 翻滚穿过 */ }
          else if (p.invuln <= 0) hitPlayer(1, m.x, 'h');
        }
      }
    }
  }
  // 小怪出手
  function mobHit(m) {
    var D = m.def, p = G.player;
    if (D.fly) {
      // 水平弹：roll 可躲，跳跃可过
      spawnOrb(m.x + m.face * 26, GY - D.cy - 4, m.face * 340, m.kind === 'cultist' ? 'void' : 'dark');
      return;
    }
    // 近战 / 抛石
    if (m.kind === 'golem') {
      var t = 0.85, vx = (p.x - m.x) / t;
      G.rocks.push({ x: m.x + m.face * 26, y: GY - 86, vx: clamp(vx, -420, 420), vy: -520, r: 22, t: 0 });
      addFx('dust', m.x + m.face * 30, GY - 40, { w: 90, h: 80, dur: 0.25, add: false, alpha: 0.7 });
      return;
    }
    // 铁狼/近战爪击
    addFx('hit_red', m.x + m.face * 40, GY - 46, { w: 110, h: 110, dur: 0.22, add: true, alpha: 0.8 });
    if (Math.abs(p.x - (m.x + m.face * 46)) < 62 && Math.abs(GY - p.y) < 80) hitPlayer(1, m.x, 'h');
  }

  // ==================== Boss ====================
  function newBoss(id) {
    var D = BOSS_DEFS[id];
    return {
      def: D, id: id, x: BOSS_X, hp: D.hp, maxHp: D.hp, awake: false, state: 'idle', t: 0.6, action: null,
      face: -1, shield: false, shieldT: 0, shieldCd: 0, stunT: 0, enraged: false, hitFlash: 0, dead: false, deadT: 0,
      bigT: 0, bigDur: 0.75, cycle: 0, introT: 0
    };
  }
  function bossWake() {
    var b = G.boss; if (!b || b.awake) return;
    b.awake = true; b.state = 'idle'; b.t = 1.1 + CINE_DUR; b.introT = 2.2;
    // 出场演出（P0-1）：1.2s 内镜头从当前位右推到 BOSS_CAM，期间锁输入、冻结世界（见 update），
    // 演出结束时 Boss 立绘 / 弹幕生成点(b.x-84) / 冲击波生成点(b.x-96) 全部落在画布内
    G.cine = { t: 0, dur: CINE_DUR, from: G.cam, to: clamp(BOSS_CAM, 0, WORLD_W - W) };
    var p = G.player;
    if (p) { p.vx = 0; if (p.rolling) { p.rolling = false; p.rollT = 0; } }
    G.inp.left = G.inp.right = false;
    shake(0.5, 12); sfx('boss');
    addText(b.x - 60, GY - 300, 'BOSS 出现！' + b.def.name, b.def.color, 34);
  }
  function startBossAttack(name) {
    var b = G.boss;
    b.action = name; b.state = 'windup'; b.t = 0.75; b.bigT = 0.0; b.bigDur = 0.75;
    addText(b.x - 90, GY - 300, ATTACK_TITLE[name] || '', b.def.color, 30);
    sfx('boss');
  }
  function pickBossAttack() {
    var b = G.boss, list = b.def.attacks;
    var name = list[b.cycle % list.length]; b.cycle++;
    // 虚空：血少、或护盾冷却中，不连续放盾
    if (name === 'shield' && b.shieldCd > 0) name = 'barrage';
    // 距离太近时熔岩优先冲击波
    if (b.id === 'magma' && Math.abs(G.player.x - b.x) < 380 && name === 'summon') name = 'wave';
    return name;
  }
  function updateBoss(dt) {
    var b = G.boss; if (!b) return;
    b.hitFlash = Math.max(0, b.hitFlash - dt);
    if (b.dead) { b.deadT += dt; return; }
    if (!b.awake) { if (G.player.x >= BOSS_AWAKE_X) bossWake(); return; }
    if (b.stunT > 0) { b.stunT -= dt; b.t = Math.max(b.t, 0.2); return; }
    if (b.shield) { b.shieldT -= dt; if (b.shieldT <= 0) b.shield = false; }
    b.shieldCd = Math.max(0, (b.shieldCd || 0) - dt);
    b.introT = Math.max(0, b.introT - dt);
    b.face = G.player.x < b.x ? -1 : 1;
    if (b.state === 'windup') {
      b.t -= dt; b.bigT += dt;
      if (b.t <= 0) { b.state = 'cast'; b.t = 0.35; executeBossAttack(b.action); }
    } else if (b.state === 'cast') {
      b.t -= dt; if (b.t <= 0) { b.state = 'idle'; b.t = b.enraged ? 0.85 : 1.35; b.action = null; }
    } else {
      b.t -= dt;
      if (b.t <= 0) startBossAttack(pickBossAttack());
    }
    // 身体接触：Boss 判定中心 b.x-82；玩家最右 P_MAX_X=1988 距其 50px，阈值必须 >50 才生效（原 44 永远打不到）
    // 阈值取 64：贴身（p.x≥1974）会吃接触伤害，站在普攻安全位（1970±18）不碰
    var p = G.player;
    if (!p.dead && Math.abs(p.x - (b.x - 82)) < 64 && p.y > GY - 190) hitPlayer(1, b.x, 'h');
  }
  function executeBossAttack(name) {
    var b = G.boss, p = G.player;
    if (name === 'meteor') {
      var offs = b.enraged ? [-170, -60, 60, 170] : [-90, 0, 90];
      for (var i = 0; i < offs.length; i++) {
        var wx = clamp(p.x + offs[i] + rand(-14, 14), 70, P_MAX_X - 10);
        G.warnRings.push({ x: wx, t: 0.95, r: 62 });
      }
    } else if (name === 'wave') {
      spawnWave(b.x - 96, b.face, 420, 'lava');
      if (b.enraged) after(0.45, function () { if (b && !b.dead) spawnWave(b.x - 96, b.face, 460, 'lava'); }, 'b');
    } else if (name === 'summon') {
      if (b.id === 'magma') { spawnMob('golem', b.x - 170); spawnMob('wolf', b.x - 250); }
      else { spawnMob('cultist', b.x - 180); spawnMob('drone', b.x - 240); }
    } else if (name === 'barrage') {
      var spd = b.enraged ? 470 : 410;
      spawnOrb(b.x - 84, GY - 70, -spd, 'void');
      after(0.22, function () { if (b && !b.dead) spawnOrb(b.x - 84, GY - 70, -spd, 'void'); }, 'b');
      spawnOrb(b.x - 84, GY - 132, -spd, 'void');
      if (b.enraged) after(0.44, function () { if (b && !b.dead) spawnOrb(b.x - 84, GY - 70, -spd, 'void'); }, 'b');
    } else if (name === 'sweep') {
      spawnWave(b.x - 96, b.face, 560, 'sweep');
      if (b.enraged) after(0.55, function () { if (b && !b.dead) spawnWave(b.x - 96, b.face, 620, 'sweep'); }, 'b');
    } else if (name === 'shield') {
      b.shield = true; b.shieldT = 3.0; b.shieldCd = 6.5;
      addFx('ring_white', b.x - 86, GY - 120, { w: 300, h: 300, dur: 0.4, add: true });
      sfx('shieldup');
    }
    if (b.id === 'magma' && name === 'meteor') { addFx('dust', b.x - 86, GY + 2, { w: 240, h: 110, dur: 0.4, ground: true, add: false }); }
  }
  // 返回是否真正造成伤害：护盾挡住 / 已死 / 未唤醒 → false，调用方据此决定是否计命中、回能、加连击
  function damageBoss(d, byUlt) {
    var b = G.boss; if (!b || b.dead || !b.awake) return false;
    if (b.shield) {
      addText(b.x - 110, GY - 270, '护盾抵挡!', '#9fd8ff', 26);
      addFx('ring_white', b.x - 86, GY - 120, { w: 260, h: 260, dur: 0.3, add: true, alpha: 0.7 });
      sfx('block'); return false;
    }
    b.hp = Math.max(0, b.hp - d); b.hitFlash = 0.14;
    addText(b.x - 110 + rand(-24, 24), GY - 230 + rand(-14, 14), '-' + d, '#ffe066', byUlt ? 38 : 30);
    addFx('impact_burst', b.x - 86, GY - 110 + rand(-40, 40), { w: byUlt ? 220 : 140, h: byUlt ? 220 : 140, dur: 0.3, add: true, alpha: 0.85 });
    sfx('bosshit');
    if (b.hp <= 0) { bossDie(); return true; }
    if (!b.enraged && b.hp <= b.maxHp * 0.4) {
      b.enraged = true; addText(b.x - 90, GY - 330, '狂暴!', '#ff5a4a', 38); shake(0.4, 10);
      addFx('hit_red', b.x - 86, GY - 130, { w: 360, h: 360, dur: 0.5, add: true, alpha: 0.8 });
    }
    return true;
  }
  function bossDie() {
    var b = G.boss; if (!b || b.dead) return;
    b.dead = true; b.deadT = 0; b.shield = false; b.stunT = 0;
    clearTimers('b');
    G.orbs.length = 0; G.waves.length = 0; G.warnRings.length = 0; G.meteors.length = 0; G.rocks.length = 0;
    for (var i = 0; i < G.mobs.length; i++) { if (!G.mobs[i].dead) { G.mobs[i].dead = true; G.mobs[i].deadT = 0; } }
    var hx = b.x - 86, hy = GY - 120;
    addFx('lava_explosion', hx, hy, { w: 520, h: 520, dur: 0.9, add: true, s0: 0.4, s1: 1.3 });
    addFx('hit_red', hx, hy, { w: 480, h: 480, dur: 0.7, add: true, s0: 0.5, s1: 1.4 });
    addFx('impact_burst', hx, hy, { w: 520, h: 520, dur: 0.8, add: true, s0: 0.5, s1: 1.3 });
    addParts(hx, hy, 40, '#ffd166', { spd1: 520, up: 320, life: 1.0, size: 7 });
    shake(0.7, 16); sfx('explode');
    G.score += 800;
    G.endT = 1.5;
  }

  // ==================== 弹幕 / 冲击波 / 落石 ====================
  function spawnOrb(x, y, vx, kind) {
    G.orbs.push({ x: x, y: y, vx: vx, r: 15, kind: kind, t: 0 });
  }
  function spawnWave(x, dir, spd, kind) {
    G.waves.push({ x: x, vx: dir * spd, kind: kind, t: 0 });
    addFx(kind === 'lava' ? 'dust' : 'purple_smoke', x, GY - (kind === 'lava' ? 10 : 60), { w: 170, h: 120, dur: 0.3, add: false, alpha: 0.7 });
  }
  function updateProjectiles(dt) {
    var p = G.player, i, o;
    // 弹幕
    for (i = G.orbs.length - 1; i >= 0; i--) {
      o = G.orbs[i]; o.t += dt; o.x += o.vx * dt;
      if (o.x < G.cam - 120 || o.x > G.cam + W + 200) { G.orbs.splice(i, 1); continue; }
      if (!p.dead && circHitPlayer(o.x, o.y, o.r)) {
        var before = p.hp;
        hitPlayer(1, o.x, 'h');
        if (p.hp < before || p.invuln > 0 || inRollDodge(p)) {
          addFx(o.kind === 'void' ? 'purple_smoke' : 'sparks_gold', o.x, o.y, { w: 120, h: 120, dur: 0.28, add: true });
          G.orbs.splice(i, 1);
        }
      }
    }
    // 冲击波
    for (i = G.waves.length - 1; i >= 0; i--) {
      var w = G.waves[i]; w.t += dt; w.x += w.vx * dt;
      if (w.x < G.cam - 200 || w.x > G.cam + W + 200) { G.waves.splice(i, 1); continue; }
      if (!p.dead) {
        if (w.kind === 'lava') {
          if (Math.abs(w.x - p.x) < 52 && (GY - p.y) < 46) hitPlayer(1, w.x, 'h');
        } else {
          if (Math.abs(w.x - p.x) < 56 && (GY - p.y) < 104) hitPlayer(1, w.x, 'h');
        }
      }
    }
    // 落石预警圈：收缩到 METEOR_FALL(≈0.642s，正好是落石从 y=-60 落到地面的时间) 时就开始落石，
    // 预警圈继续留到落石砸地那一刻才消失 → 预警与伤害时间对齐（原：圈消失后还要空等 0.64s 才落）
    for (i = G.warnRings.length - 1; i >= 0; i--) {
      var r = G.warnRings[i]; r.t -= dt;
      if (!r.dropped && r.t <= METEOR_FALL) {
        r.dropped = true;
        G.meteors.push({ x: r.x, y: -60, vy: 1000, r: 26 });
      }
      if (r.t <= 0) G.warnRings.splice(i, 1);
    }
    // 陨石下落
    for (i = G.meteors.length - 1; i >= 0; i--) {
      var mt = G.meteors[i]; mt.y += mt.vy * dt;
      if (mt.y >= GY - 24) { G.meteors.splice(i, 1); meteorImpact(mt.x); }
    }
    // 抛石（岩甲兵）
    for (i = G.rocks.length - 1; i >= 0; i--) {
      var rk = G.rocks[i]; rk.t += dt; rk.x += rk.vx * dt; rk.y += rk.vy * dt; rk.vy += 1500 * dt;
      if (rk.y >= GY - 24 || rk.t > 3) {
        G.rocks.splice(i, 1);
        addFx('impact_burst', rk.x, GY - 20, { w: 150, h: 150, dur: 0.3, add: true });
        addFx('dust', rk.x, GY + 2, { w: 150, h: 84, dur: 0.35, ground: true, add: false });
        addParts(rk.x, GY - 20, 10, '#b8b2a6', { spd1: 280 });
        shake(0.16, 6); sfx('break');
        if (!p.dead && Math.abs(p.x - rk.x) < 62 && (GY - p.y) < 70) hitPlayer(1, rk.x, 'v');
      }
    }
  }
  function meteorImpact(x) {
    addFx('lava_explosion', x, GY - 30, { w: 240, h: 240, dur: 0.5, add: true, s0: 0.6, s1: 1.1 });
    addFx('lava_crack', x, GY + 6, { w: 200, h: 116, dur: 1.2, ground: true, add: true });
    addFx('dust', x, GY + 2, { w: 200, h: 110, dur: 0.45, ground: true, add: false });
    addParts(x, GY - 20, 16, '#ff8a3d', { spd1: 380, up: 220 });
    shake(0.3, 10); sfx('explode');
    var p = G.player;
    // 落石属于「垂直伤害」：翻滚不顶用，要跳起来躲（玩家高度离地 > 112 才安全）
    if (p && !p.dead && Math.abs(p.x - x) < 70 && (GY - p.y) < 112) hitPlayer(1, x, 'v');
  }

  // ==================== 流程 ====================
  function clearWorld() {
    G.mobs.length = 0; G.orbs.length = 0; G.waves.length = 0; G.rocks.length = 0; G.warnRings.length = 0; G.meteors.length = 0;
    G.fx.length = 0; G.parts.length = 0; G.texts.length = 0; G.timers.length = 0;
    G.score = 0; G.coinCount = 0; G.coinBonus = 0; G.kills = 0; G.endT = 0; G.dyingT = 0;
    G.cine = null;
  }
  function newRun(hi, mi) {
    clearWorld();
    G.heroIdx = clamp(hi == null ? G.heroIdx : hi, 0, HERO_LIST.length - 1);
    G.mapIdx = clamp(mi == null ? G.mapIdx : mi, 0, MAP_LIST.length - 1);
    G.hero = HERO_LIST[G.heroIdx]; G.map = MAP_LIST[G.mapIdx];
    G.player = newPlayer(G.hero);
    var bid = G.map.boss === 'random' ? pick(['magma', 'void']) : G.map.boss;
    G.boss = newBoss(bid);
    // 小怪分布（P0-2）：出生 x=260，第一只固定在 580（离出生 320px 且必为飞行怪），其余均匀铺到 Boss 线前 100px
    var kinds = G.map.mobs, n = kinds.length, mx0 = 580, mx1 = BOSS_AWAKE_X - 100;
    for (var i = 0; i < n; i++) {
      var sx = n > 1 ? mx0 + (mx1 - mx0) * i / (n - 1) : mx0;
      if (i > 0) sx += rand(-14, 14);
      spawnMob(kinds[i], sx);
    }
    G.hero.scales = computeHeroScales(G.hero);
    G.boss.def.scales = computeBossScales(G.boss.def);
    G.cam = 0; G.camTarget = 0; G.shakeT = 0; G.flashT = 0;
    G.state = 'play'; G.paused = false;
    last = performance.now();
    saveState();
  }
  function goMenu() {
    clearWorld(); G.boss = null; G.player = null; G.state = 'menu'; G.paused = false;
    G.cam = 0; G.heroIdx = G.heroIdx; G.hero = HERO_LIST[G.heroIdx]; G.map = MAP_LIST[G.mapIdx];
  }

  // ---- 缩放归一化（与跑酷版一致：让各状态身高一致） ----
  function computeHeroScales(h) {
    var ref = IMG[h.frames.idle[0]] ? IMG[h.frames.idle[0]].height : 59;
    var sc = { idle: HERO_K };
    ['run', 'jump', 'roll', 'attack', 'skill', 'ult', 'dead'].forEach(function (st) {
      var hs = h.frames[st].map(function (k) { return IMG[k] ? IMG[k].height : ref; }).sort(function (a, b) { return a - b; });
      var med = hs[Math.floor(hs.length / 2)] || ref;
      sc[st] = clamp(HERO_K * ref / med, HERO_K * 0.7, HERO_K * 1.32);
    });
    return sc;
  }
  function computeBossScales(b) {
    var sc = {};
    ['idle', 'windup', 'slam', 'rise', 'shield', 'hurt', 'enrage', 'burst'].forEach(function (st) {
      var v = b.frames[st]; if (!v) return;
      var arr = Array.isArray(v) ? v : [v];
      var hs = arr.map(function (k) { return IMG[k] ? IMG[k].height : 100; }).sort(function (a, b2) { return a - b2; });
      var med = hs[Math.floor(hs.length / 2)] || 100;
      sc[st] = clamp(b.targetH / med, 0.6, 4.5);
    });
    return sc;
  }
  function computeAllScales() {
    HERO_LIST.forEach(function (h) { h.scales = computeHeroScales(h); });
    Object.keys(BOSS_DEFS).forEach(function (id) { BOSS_DEFS[id].scales = computeBossScales(BOSS_DEFS[id]); });
  }

  // ==================== 存档 ====================
  function saveState() {
    try {
      localStorage.setItem('coast_adv_v1', JSON.stringify({ hero: G.heroIdx, map: G.mapIdx, best: G.best, muted: G.muted }));
    } catch (e) { }
  }
  function loadSave() {
    try {
      var s = JSON.parse(localStorage.getItem('coast_adv_v1') || 'null');
      if (s) { G.heroIdx = clamp(s.hero || 0, 0, 3); G.mapIdx = clamp(s.map || 0, 0, 2); G.best = s.best || 0; G.muted = !!s.muted; }
    } catch (e) { }
  }

  // ==================== 输入 ====================
  var KEYMAP = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up', Space: 'up', ArrowDown: 'down', KeyS: 'down',
    KeyJ: 'attack', KeyZ: 'attack', KeyK: 'skill', KeyX: 'skill', KeyL: 'ult', KeyC: 'ult',
    KeyP: 'pause', Escape: 'esc', Enter: 'confirm', NumpadEnter: 'confirm', KeyM: 'mute', KeyR: 'restart'
  };
  // 触屏虚拟按键（1280×720 逻辑坐标下的圆心/半径；仅触屏设备显示与响应）
  var JOY = { cx: 150, cy: 596, r: 62 };
  var TOUCH_BTNS = [
    { id: 'jump', key: 'up', x: 1052, y: 606, r: 46, label: '跳' },
    { id: 'attack', key: 'attack', x: 1178, y: 648, r: 52, label: '攻' },
    { id: 'roll', key: 'down', x: 930, y: 660, r: 42, label: '滚' },
    { id: 'skill', key: 'skill', x: 1108, y: 530, r: 40, label: '技' },
    { id: 'ult', key: 'ult', x: 982, y: 534, r: 40, label: '大' },
    { id: 'pause', key: 'pause', x: 1228, y: 124, r: 24, label: 'Ⅱ' }
  ];
  var joyDx = 0, joyDy = 0;
  function touchDetect() {
    try { return ('ontouchstart' in window) || (navigator.maxTouchPoints > 0 && window.matchMedia && window.matchMedia('(pointer: coarse)').matches); }
    catch (e) { return false; }
  }
  function updateOrient() {
    var portrait = (window.innerHeight > window.innerWidth);
    if (document.body) document.body.classList.toggle('portrait-touch', !!(G.touch && portrait));
  }
  function bindInput(canvas) {
    G.touch = touchDetect();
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
    window.addEventListener('blur', function () { G.inp.left = G.inp.right = G.inp.up = G.inp.down = false; joyId = null; joyDx = 0; joyDy = 0; });
    function toLogical(ev) {
      var r = canvas.getBoundingClientRect();
      return { x: (ev.clientX - r.left) / r.width * W, y: (ev.clientY - r.top) / r.height * H };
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
      var pt = toLogical(ev);
      if (G.state === 'play' && !G.paused) {
        var hit = false;
        for (var i = 0; i < G.hotspots.length; i++) {
          var s = G.hotspots[i];
          if (pt.x >= s.x && pt.x <= s.x + s.w && pt.y >= s.y && pt.y <= s.y + s.h) { doAction(s.id); hit = true; break; }
        }
        if (!hit) G.just.attack = true;
        return;
      }
      for (var k = G.hotspots.length - 1; k >= 0; k--) {
        var t = G.hotspots[k];
        if (pt.x >= t.x && pt.x <= t.x + t.w && pt.y >= t.y && pt.y <= t.y + t.h) { doAction(t.id); break; }
      }
    });
    canvas.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });

    // ==================== P0-3 触屏（pointer 事件，仅 pointerType !== 'mouse' 接管）====================
    var joyId = null, btnPtr = {};
    function hitTouchBtn(pt) {
      for (var i = 0; i < TOUCH_BTNS.length; i++) {
        var b = TOUCH_BTNS[i], dx = pt.x - b.x, dy = pt.y - b.y;
        if (dx * dx + dy * dy <= (b.r + 12) * (b.r + 12)) return b;
      }
      return null;
    }
    function joyFromPt(pt) {
      var dx = pt.x - JOY.cx, dy = pt.y - JOY.cy, d = Math.sqrt(dx * dx + dy * dy);
      var lim = JOY.r + 10;
      if (d > lim) { dx = dx / d * lim; dy = dy / d * lim; }
      joyDx = dx; joyDy = dy;
      G.inp.left = dx < -18; G.inp.right = dx > 18;
      if (dy < -30 && !G.inp.up) G.just.up = true;     // 上推：边沿触发一次跳（回中再推可二段跳）
      G.inp.up = dy < -30;
      G.inp.down = dy > 34;
    }
    function clearJoy() { joyId = null; joyDx = 0; joyDy = 0; G.inp.left = false; G.inp.right = false; G.inp.up = false; G.inp.down = false; }
    function pressBtn(btn) {
      btn.down = true;
      if (btn.key === 'up') { G.just.up = true; G.inp.up = true; }
      else if (btn.key === 'down') { G.just.down = true; G.inp.down = true; }
      else G.just[btn.key] = true;                     // attack / skill / ult / pause
    }
    function releaseBtn(btn) {
      btn.down = false;
      if (btn.key === 'up') G.inp.up = false;
      else if (btn.key === 'down') G.inp.down = false;
    }
    function tapHotspots(pt) {
      for (var k = G.hotspots.length - 1; k >= 0; k--) {
        var t = G.hotspots[k];
        if (pt.x >= t.x && pt.x <= t.x + t.w && pt.y >= t.y && pt.y <= t.y + t.h) { doAction(t.id); return true; }
      }
      return false;
    }
    canvas.addEventListener('pointerdown', function (ev) {
      if (ev.pointerType === 'mouse') return;
      ev.preventDefault();
      if (!G.touch) { G.touch = true; updateOrient(); }   // 首次触摸即切到触屏 UI
      getAC();
      var pt = toLogical(ev);
      // 菜单 / 暂停 / 胜负 / 加载：直接点界面热点
      if (G.state !== 'play' || G.paused) { tapHotspots(pt); return; }
      var btn = hitTouchBtn(pt);
      if (btn) { btnPtr[ev.pointerId] = btn; pressBtn(btn); return; }
      if (pt.x < 470 && pt.y > 400) { joyId = ev.pointerId; joyFromPt(pt); return; }   // 左下摇杆区
    }, { passive: false });
    window.addEventListener('pointermove', function (ev) {
      if (ev.pointerType === 'mouse') return;
      if (ev.pointerId !== joyId) return;
      ev.preventDefault();
      joyFromPt(toLogical(ev));
    }, { passive: false });
    function onPtrEnd(ev) {
      if (ev.pointerType === 'mouse') return;
      if (ev.pointerId === joyId) clearJoy();
      var btn = btnPtr[ev.pointerId];
      if (btn) { delete btnPtr[ev.pointerId]; releaseBtn(btn); }
    }
    window.addEventListener('pointerup', onPtrEnd);
    window.addEventListener('pointercancel', onPtrEnd);
    window.addEventListener('resize', updateOrient);
    window.addEventListener('orientationchange', function () { setTimeout(updateOrient, 60); });
    updateOrient();
  }
  // 触屏控制层的绘制（仅 G.touch 时由 drawHUD 调用）
  function drawTouchControls(ctx) {
    var p = G.player; if (!p) return;
    var h = p.def;
    ctx.save();
    // 摇杆
    ctx.globalAlpha = 0.78;
    ctx.beginPath(); ctx.arc(JOY.cx, JOY.cy, JOY.r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(8,12,22,0.55)'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.stroke();
    ctx.beginPath(); ctx.arc(JOY.cx + joyDx, JOY.cy + joyDy, 27, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.78)'; ctx.fill();
    ctx.globalAlpha = 1;
    // 按键
    for (var i = 0; i < TOUCH_BTNS.length; i++) {
      var b = TOUCH_BTNS[i], col, sub = '';
      if (b.id === 'ult') { col = p.gauge >= 100 ? '#ffd166' : 'rgba(255,255,255,0.45)'; sub = p.gauge >= 100 ? '就绪' : Math.round(p.gauge) + '%'; }
      else if (b.id === 'skill') { col = p.skillCd <= 0 ? h.color : 'rgba(255,255,255,0.4)'; sub = p.skillCd > 0 ? p.skillCd.toFixed(1) + 's' : '技能'; }
      else if (b.id === 'roll') { col = p.rollCd <= 0 ? '#9fe8ff' : 'rgba(255,255,255,0.4)'; sub = p.rollCd > 0 ? p.rollCd.toFixed(1) + 's' : '翻滚'; }
      else col = 'rgba(255,255,255,0.65)';
      ctx.save();
      ctx.globalAlpha = b.down ? 1 : 0.88;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fillStyle = b.down ? 'rgba(255,170,70,0.62)' : 'rgba(8,12,22,0.68)'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = col; ctx.stroke();
      txt(ctx, b.label, b.x, b.y + (sub ? -1 : 8), b.r >= 50 ? 26 : 21, '#fff', { align: 'center', shadow: false });
      if (sub) txt(ctx, sub, b.x, b.y + 17, 12, 'rgba(255,255,255,0.92)', { align: 'center', shadow: false, weight: 'normal' });
      ctx.restore();
    }
    ctx.restore();
  }
  function doAction(id) {
    if (id.indexOf('hero') === 0) { G.heroIdx = parseInt(id.slice(4), 10); G.hero = HERO_LIST[G.heroIdx]; saveState(); sfx('coin'); return; }
    if (id.indexOf('map') === 0) { G.mapIdx = parseInt(id.slice(3), 10); G.map = MAP_LIST[G.mapIdx]; saveState(); sfx('coin'); return; }
    if (id === 'start') { newRun(G.heroIdx, G.mapIdx); return; }
    if (id === 'resume') { G.paused = false; return; }
    if (id === 'restart') { newRun(G.heroIdx, G.mapIdx); return; }
    if (id === 'menu') { goMenu(); return; }
    if (id === 'mute') { G.muted = !G.muted; saveState(); return; }
    if (id === 'retryLoad') { if (G.state === 'loading') startLoading(); return; }
    if (id === 'continueLoad') { if (G.state === 'loading') enterMenu(); return; }
  }
  function handleMenuInput() {
    if (G.just.left) { G.heroIdx = (G.heroIdx + HERO_LIST.length - 1) % HERO_LIST.length; G.hero = HERO_LIST[G.heroIdx]; saveState(); sfx('coin'); }
    if (G.just.right) { G.heroIdx = (G.heroIdx + 1) % HERO_LIST.length; G.hero = HERO_LIST[G.heroIdx]; saveState(); sfx('coin'); }
    if (G.just.up) { G.mapIdx = (G.mapIdx + MAP_LIST.length - 1) % MAP_LIST.length; G.map = MAP_LIST[G.mapIdx]; saveState(); sfx('coin'); }
    if (G.just.down) { G.mapIdx = (G.mapIdx + 1) % MAP_LIST.length; G.map = MAP_LIST[G.mapIdx]; saveState(); sfx('coin'); }
    if (G.just.confirm) { newRun(G.heroIdx, G.mapIdx); }
  }
  function handlePauseInput() {
    // Esc：真正返回主菜单（与按钮文案一致）；P / Enter：继续游戏
    if (G.just.esc || G.just.menu) { goMenu(); return; }
    if (G.just.pause || G.just.confirm) { G.paused = false; return; }
    if (G.just.restart) { newRun(G.heroIdx, G.mapIdx); return; }
  }
  function handleEndInput() {
    if (G.just.confirm || G.just.restart) { newRun(G.heroIdx, G.mapIdx); return; }
    if (G.just.pause || G.just.esc) { goMenu(); return; }
  }

  // ==================== 更新 ====================
  function update(dt) {
    G.tGlobal += dt;
    if (G.shakeT > 0) G.shakeT -= dt;
    if (G.flashT > 0) G.flashT -= dt;
    if (G.state === 'loading') return;
    if (G.paused) { handlePauseInput(); G.just = {}; return; }
    if (G.state === 'menu') {
      G.cam = (Math.sin(G.tGlobal * 0.18) * 0.5 + 0.5) * 520;
      updateFx(dt); handleMenuInput(); G.just = {}; return;
    }
    if (G.state === 'victory' || G.state === 'defeat') { updateTimers(dt); updateFx(dt); handleEndInput(); G.just = {}; return; }
    // 暂停键：P 暂停；Esc 在游玩中同样暂停，在暂停态则直接回主菜单（见 handlePauseInput）
    if ((G.just.pause || G.just.esc) && G.state === 'play') { G.paused = true; G.just = {}; sfx('coin'); return; }
    if (G.state === 'play') {
      if (G.just.restart) { newRun(G.heroIdx, G.mapIdx); G.just = {}; return; }
      // P0-1 Boss 出场演出：锁玩家输入、冻结世界，只推进镜头右推 + 特效/计时器
      if (G.cine) {
        var c = G.cine; c.t += dt;
        var ck = Math.min(1, c.t / c.dur), ce = 1 - Math.pow(1 - ck, 3);
        G.cam = lerp(c.from, c.to, ce); G.camTarget = c.to;
        updateTimers(dt); updateFx(dt);
        if (ck >= 1) G.cine = null;
        G.just = {}; return;
      }
      updatePlayer(dt);
      updateMobs(dt);
      updateBoss(dt);
      updateProjectiles(dt);
      updateTimers(dt);
      updateFx(dt);
      // 相机跟随（Boss 醒着时加 BOSS_CAM 下限：镜头不会退回左侧，Boss 与弹幕点始终在画布内）
      // Boss 刚在本帧唤醒时 cine 刚创建（t=0），本帧不跟手，交给下一帧的出场演出接管
      if (!G.cine) {
        if (G.player) G.camTarget = clamp(G.player.x - W * 0.42, 0, WORLD_W - W);
        if (G.boss && G.boss.awake && !G.boss.dead) G.camTarget = Math.max(G.camTarget, Math.min(BOSS_CAM, WORLD_W - W));
        G.cam = lerp(G.cam, G.camTarget, Math.min(1, dt * 7));
      }
      // Boss 死亡 → 通关（P2-16 金币结算：通关时每枚金币 ×50 换分）
      if (G.boss && G.boss.dead) {
        G.endT -= dt;
        if (G.endT <= 0) {
          G.coinBonus = G.coinCount * 50;
          G.score += 500 + G.coinBonus; G.state = 'victory'; sfx('win');
          if (G.score > G.best) { G.best = G.score; saveState(); }
        }
      }
    } else if (G.state === 'dying') {
      if (G.just.restart) { newRun(G.heroIdx, G.mapIdx); G.just = {}; return; }
      updateFx(dt); updateTimers(dt);
      if (G.player) { G.player.deadT += dt; G.player.vx = 0; }
      G.dyingT += dt;
      if (G.dyingT >= 0.9) {
        G.state = 'defeat';
        if (G.score > G.best) { G.best = G.score; saveState(); }   // 失败局也记录最高分
      }
    }
    G.just = {};
  }

  // ==================== 渲染：背景 / 地面 / 场景装饰 ====================
  function drawBackground(ctx) {
    var img = IMG[G.map.key]; if (!img) return;
    var dw = 2048, dh = 1152;
    var bx = -G.cam * 0.42, by = (H - dh) / 2;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(img, bx, by, dw, dh);
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(8,8,16,0.42)');
    g.addColorStop(0.5, 'rgba(8,8,16,0.20)');
    g.addColorStop(1, 'rgba(6,6,12,0.70)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  function drawGround(ctx) {
    var top = GROUND_TOP, wx = G.cam;
    var g = ctx.createLinearGradient(0, top, 0, H);
    g.addColorStop(0, 'rgba(34,35,43,0.90)');
    g.addColorStop(0.4, 'rgba(21,21,28,0.95)');
    g.addColorStop(1, 'rgba(9,9,13,0.985)');
    ctx.fillStyle = g; ctx.fillRect(0, top, W, H - top);
    ctx.fillStyle = 'rgba(140,144,160,0.55)'; ctx.fillRect(0, top, W, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.38)'; ctx.fillRect(0, top + 3, W, 8);
    var kOff = wx % 96;
    ctx.fillStyle = 'rgba(120,124,140,0.28)';
    for (var kx = -kOff; kx < W + 96; kx += 96) ctx.fillRect(kx, top + 11, 60, 4);
    var off = wx % 240;
    ctx.fillStyle = 'rgba(232,204,124,0.30)';
    for (var x = -off; x < W + 240; x += 240) ctx.fillRect(x, 644, 112, 6);
    var off2 = (wx * 0.96) % 170;
    ctx.fillStyle = 'rgba(200,210,225,0.16)';
    for (var x2 = -off2; x2 < W + 170; x2 += 170) ctx.fillRect(x2, 534, 74, 3);
    for (var i = 0; i < 16; i++) {
      var span = W + 320;
      var pxx = (((i * 197 + wx * 1.0) % span) + span) % span - 160;
      var pyy = 552 + ((i * 37) % 92);
      ctx.fillStyle = 'rgba(255,255,255,0.055)';
      ctx.fillRect(pxx, pyy, 22 + (i % 3) * 12, 3);
      if (i % 4 === 0) ctx.fillRect(pxx + 14, pyy + 3, 3, 8);
    }
    var vg = ctx.createLinearGradient(0, H - 70, 0, H);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg; ctx.fillRect(0, H - 70, W, 70);
  }
  // 场景装饰（纯背景，不挡路）：废车 / 路障 / 油桶（按世界坐标固定）
  var DECOR = [
    { kind: 'wreck', x: 470 }, { kind: 'barrier', x: 820 }, { kind: 'barrel', x: 690 },
    { kind: 'wreck', x: 1420 }, { kind: 'barrel', x: 1650 }, { kind: 'barrier', x: 1050 },
    { kind: 'rubble', x: 1780 }, { kind: 'barrier', x: 1990 }, { kind: 'barrel', x: 1240 },
    { kind: 'wreck', x: 2280 }, { kind: 'rubble', x: 300 }, { kind: 'barrel', x: 2340 }
  ];
  function drawDecor(ctx) {
    var b = GY + 2;
    for (var di = 0; di < DECOR.length; di++) {
      var o = DECOR[di], x = o.x;
      if (x < G.cam - 200 || x > G.cam + W + 200) continue;
      ctx.globalAlpha = 0.7;
      if (o.kind === 'barrier') {
        var w = 56, hh = 34;
        shadow(ctx, x, 62, 0.34);
        ctx.fillStyle = '#2b2d36'; ctx.fillRect(x - w / 2 + 6, b - 16, 6, 16); ctx.fillRect(x + w / 2 - 12, b - 16, 6, 16);
        ctx.fillStyle = '#1a1410'; ctx.fillRect(x - w / 2 - 2, b - hh - 2, w + 4, 22);
        ctx.fillStyle = '#ff8a3c'; ctx.fillRect(x - w / 2, b - hh, w, 18);
        ctx.fillStyle = '#f4efe2';
        for (var sx = 0; sx < w; sx += 16) { ctx.beginPath(); ctx.moveTo(x - w / 2 + sx + 6, b - hh); ctx.lineTo(x - w / 2 + sx + 12, b - hh); ctx.lineTo(x - w / 2 + sx + 4, b - hh + 18); ctx.lineTo(x - w / 2 + sx - 2, b - hh + 18); ctx.closePath(); ctx.fill(); }
      } else if (o.kind === 'barrel') {
        var bw = 42, bh = 58;
        shadow(ctx, x, 54, 0.36);
        ctx.fillStyle = '#120d0c'; ctx.fillRect(x - bw / 2 - 2, b - bh - 2, bw + 4, bh + 2);
        ctx.fillStyle = '#3a1512'; ctx.fillRect(x - bw / 2, b - bh, bw, bh);
        ctx.fillStyle = '#c8402a'; ctx.fillRect(x - bw / 2 + 5, b - bh, bw - 10, bh);
        ctx.fillStyle = '#e8644a'; ctx.fillRect(x - bw / 2 + 10, b - bh, 8, bh);
        ctx.fillStyle = '#8a2a1c'; ctx.fillRect(x - bw / 2, b - bh, 5, bh); ctx.fillRect(x + bw / 2 - 5, b - bh, 5, bh);
        ctx.fillStyle = '#2a100e'; ctx.fillRect(x - bw / 2 - 1, b - bh, bw + 2, 6); ctx.fillRect(x - bw / 2 - 1, b - 8, bw + 2, 6);
        ctx.fillStyle = '#ffd166'; ctx.fillRect(x - 9, b - bh / 2 - 8, 18, 17);
      } else if (o.kind === 'rubble') {
        shadow(ctx, x, 92, 0.32);
        var cols = ['#6d6a66', '#8b8780', '#57534f', '#9b968d', '#4a4744'];
        var blocks = [[-30, 26, 34, 18], [-2, 14, 30, 30], [22, 24, 34, 20], [-14, 6, 22, 14], [8, 2, 20, 16]];
        for (var q = 0; q < blocks.length; q++) {
          var bl = blocks[q];
          ctx.fillStyle = '#1c1a1a'; ctx.fillRect(x + bl[0] - 2, b - bl[1] - bl[3] - 2, bl[2] + 4, bl[3] + 4);
          ctx.fillStyle = cols[q % cols.length]; ctx.fillRect(x + bl[0], b - bl[1] - bl[3], bl[2], bl[3]);
        }
      } else if (o.kind === 'wreck') {
        var cw = 150, ch = 64;
        shadow(ctx, x, 160, 0.36);
        ctx.fillStyle = '#10131a'; ctx.fillRect(x - cw / 2 - 2, b - 42, cw + 4, 42);
        ctx.fillStyle = '#3d3f44'; ctx.fillRect(x - cw / 2, b - 40, cw, 38);
        ctx.fillStyle = '#26272b'; ctx.fillRect(x - cw / 2 + 2, b - 18, cw - 4, 14);
        ctx.fillStyle = '#10131a'; ctx.fillRect(x - cw / 2 + 26, b - ch - 2, 84, 26);
        ctx.fillStyle = '#4a4d53'; ctx.fillRect(x - cw / 2 + 28, b - ch, 80, 22);
        ctx.fillStyle = '#232527'; ctx.fillRect(x - cw / 2 + 34, b - ch + 4, 22, 14);
        ctx.fillStyle = '#2b2d30'; ctx.fillRect(x - cw / 2 + 60, b - ch + 4, 18, 14);
        ctx.fillStyle = '#26282b'; ctx.fillRect(x - cw / 2 + 82, b - ch + 4, 20, 14);
        ctx.fillStyle = 'rgba(190,110,60,0.55)'; ctx.fillRect(x - 60, b - 34, 18, 10); ctx.fillRect(x + 20, b - 26, 26, 8);
        ctx.fillStyle = '#0d0e12'; ctx.beginPath(); ctx.arc(x - 42, b - 2, 15, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(x + 44, b - 2, 15, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#5b6372'; ctx.beginPath(); ctx.arc(x - 42, b - 2, 6, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(x + 44, b - 2, 6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  // 区段指示：世界里的路牌（世界 x=560 起每 500 一个提示牌；Boss 区画个警示牌）
  function drawSigns(ctx) {
    var b = GY + 2;
    var signs = [{ x: BOSS_AWAKE_X - 60, text: 'BOSS →', color: '#ff6b5a' }];
    for (var i = 0; i < signs.length; i++) {
      var s = signs[i];
      if (s.x < G.cam - 200 || s.x > G.cam + W + 200) continue;
      ctx.fillStyle = '#1a1c24'; ctx.fillRect(s.x - 4, b - 120, 8, 120);
      roundRect(ctx, s.x - 76, b - 168, 152, 46, 8); ctx.fillStyle = 'rgba(160,40,30,0.88)'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#ffb3a8'; ctx.stroke();
      txt(ctx, s.text, s.x, b - 137, 22, '#fff', { align: 'center' });
    }
  }

  // ==================== 渲染：实体 ====================
  function drawPlayer(ctx) {
    var p = G.player; if (!p) return;
    var h = p.def, F = h.frames, K = h.scales || h.scales_;
    var air = GY - p.y;
    shadow(ctx, p.x, 48 * (1 - Math.min(0.5, air / 460)), 0.42 - Math.min(0.2, air / 1200));

    // 冰盾
    if (p.shieldT > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55 + 0.25 * Math.sin(G.tGlobal * 10);
      var sIm = IMG[FXK('shield_blue')];
      if (sIm) ctx.drawImage(sIm, p.x - 92, p.y - 222, 184, 232);
      ctx.restore();
    }
    // 翻滚残影放在 update 里生成（见 updatePlayer），这里只负责画
    // 受击无敌闪烁（翻滚时保持清晰可见，不闪）
    var flick = (p.invuln > 0 && !p.dead && !p.rolling && Math.floor(p.invuln * 20) % 2 === 0);

    var key, k, flip = p.face > 0;   // 素材原生朝左：面向右时翻转
    if (p.dead) { key = F.dead[0]; k = K.dead; flip = false; }
    else if (p.ultT > 0) { var tu = 0.9 - p.ultT; key = F.ult[Math.min(F.ult.length - 1, Math.floor(tu / 0.45))]; k = K.ult; }
    else if (p.skillT > 0) { var ts = 0.5 - p.skillT; key = F.skill[Math.min(F.skill.length - 1, Math.floor(ts / 0.17))]; k = K.skill; }
    else if (p.attackT > 0) { var ta = 0.30 - p.attackT; key = F.attack[Math.min(F.attack.length - 1, Math.floor(ta / 0.10))]; k = K.attack; }
    else if (p.rolling && p.onGround) { var ri = Math.min(4, Math.floor(p.rollT / ROLL_TIME * 5)); key = F.roll[ri]; k = K.roll; }
    else if (!p.onGround) {
      if (p.jumpT < 0.07) key = F.jump[0];
      else if (p.vy < -360) key = F.jump[1];
      else if (p.vy < 0) key = F.jump[2];
      else if (p.vy < 420) key = F.jump[2];
      else key = F.jump[3];
      k = K.jump;
    } else if (p.landT > 0) { key = F.jump[4]; k = K.jump; }
    else if (Math.abs(p.vx) > 30) { var i2 = Math.floor(p.runT * 11) % F.run.length; key = F.run[i2]; k = K.run; }
    else { key = F.idle[0]; k = K.idle; }
    drawSprite(ctx, key, p.x, p.y, k, flip, flick ? 0.4 : 1);

    // 翻滚无敌提示光环
    if (p.rolling && p.onGround) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35;
      ctx.strokeStyle = '#bfe9ff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(p.x, p.y - 24, 46, 30, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    // 护盾读条（技能 CD）
    if (p.skillT <= 0 && p.ultT <= 0 && p.attackT <= 0 && p.skillCd > 0 && p.hp > 0) {
      // 显示在 HUD，不画在角色身上
    }
  }

  function drawMobs(ctx) {
    var p = G.player;
    for (var i = 0; i < G.mobs.length; i++) {
      var m = G.mobs[i]; if (m.dead) continue;
      var D = m.def, F = D.frames;
      var flip = m.face > 0;      // 素材原生朝左
      var bob = 0, key;
      if (m.kind === 'drone') {
        bob = Math.sin(m.t * 7 + m.bob) * 5;
        key = m.state === 'windup' ? F.attack[Math.floor(m.t * 12) % 2] : F.idle[Math.floor(m.t * 12) % 2];
        shadow(ctx, m.x, 44, 0.2);
        drawSpriteC(ctx, key, m.x, GY - D.cy + bob, D.k, false);
      } else if (m.kind === 'wolf') {
        key = m.state === 'windup' ? F.attack[1] : F.idle[Math.floor(m.t * 14) % 6];
        shadow(ctx, m.x, 66, 0.36);
        drawSprite(ctx, key, m.x, GY, D.k, flip);
      } else if (m.kind === 'cultist') {
        bob = Math.sin(m.t * 3.2 + m.bob) * 5;
        key = m.state === 'windup' ? F.attack[Math.floor(m.t * 14) % 2] : F.idle[0];
        shadow(ctx, m.x, 44, 0.22);
        drawSpriteC(ctx, key, m.x, GY - D.cy + bob, D.k, false);
        if (m.state === 'windup') { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.fillStyle = '#b07cff'; ctx.beginPath(); ctx.arc(m.x + m.face * 22, GY - D.cy, 14, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
      } else {
        key = m.state === 'windup' ? F.attack[1] : F.idle[Math.floor(m.t * 3) % 2];
        shadow(ctx, m.x, 66, 0.4);
        drawSprite(ctx, key, m.x, GY, D.k, flip);
        if (m.state === 'windup') { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55; ctx.fillStyle = '#ffcf8a'; ctx.beginPath(); ctx.arc(m.x + m.face * 18, GY - 92, 12, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
      }
      // 受击白闪
      if (m.hitFlash > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(m.x, m.fly ? GY - D.cy : GY - D.hh, 22, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
      // 小血条
      if (m.hp < m.maxHp) {
        var bw = 46, bh = 5, bx = m.x - bw / 2, by = (m.fly ? GY - D.cy - D.hh * 2 - 26 : GY - 104);
        ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
        ctx.fillStyle = '#ff6b5a'; ctx.fillRect(bx, by, bw * clamp(m.hp / m.maxHp, 0, 1), bh);
      }
    }
  }

  // 画「大帧」（Boss 出手瞬间的整幅特效帧），flip 用于修正素材原生朝向
  function drawBigFrame(ctx, key, cx, bottomY, w, flip) {
    var img = IMG[key]; if (!img) return;
    var h = w * img.height / img.width;
    ctx.imageSmoothingEnabled = true;
    if (flip) {
      ctx.save(); ctx.translate(cx, 0); ctx.scale(-1, 1);
      ctx.drawImage(img, -w / 2, bottomY - h, w, h); ctx.restore();
    } else ctx.drawImage(img, cx - w / 2, bottomY - h, w, h);
  }

  function drawBoss(ctx) {
    var b = G.boss; if (!b) return;
    var D = b.def, F = D.frames, K = D.scales || {};
    if (b.dead && b.deadT > 0.6) return;
    // 身体朝向：Boss 在右、玩家在左 → 原生朝左，不用翻；玩家跑到右边才翻
    var flip = b.face > 0;
    // 出手大字帧（在前摇后半段到出招瞬间显示）
    if (b.state === 'windup' && b.bigT > b.bigDur * 0.35) {
      var kk = clamp((b.bigT - b.bigDur * 0.35) / (b.bigDur * 0.65), 0, 1);
      ctx.save(); ctx.globalAlpha = 0.35 + 0.65 * Math.min(1, kk * 2.4);
      var bw = D.bigW * (0.82 + 0.18 * kk);
      // 素材朝向：熔岩巨灵 cast_0 左右对称；虚空吞噬者 cast_0 原生朝右，Boss 面向左时要翻转
      var needFlip = D.bigFlip ? (b.face < 0) : false;
      drawBigFrame(ctx, F.big, b.x + D.bigDx, GY + 12, bw, needFlip);
      ctx.restore();
    }
    // 护盾泡
    if (b.shield) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.4 + 0.12 * Math.sin(G.tGlobal * 8);
      var sIm = IMG[FXK('shield_blue')];
      if (sIm) ctx.drawImage(sIm, b.x - 190, GY - 300, 380, 320);
      ctx.restore();
    }
    var key, k, flipThis = flip;
    if (b.shield) { key = F.shield || F.idle[0]; k = K.shield || K.idle; }
    else if (b.stunT > 0) { key = F.hurt || F.idle[0]; k = K.hurt || K.idle; }
    else if (b.state === 'windup' && b.bigT <= b.bigDur * 0.35) { key = F.windup[Math.floor(b.bigT * 12) % F.windup.length]; k = K.windup || K.idle; }
    else if (b.state === 'cast' && F.slam) { key = F.slam; k = K.slam || K.idle; }
    else if (b.enraged && Math.floor(G.tGlobal * 6) % 2 === 0 && F.enrage) { key = F.enrage; k = K.enrage || K.idle; }
    else if (b.introT > 0 && F.rise) { key = F.rise; k = K.rise || K.idle; }
    else { key = F.idle[Math.floor(G.tGlobal * 2.2) % F.idle.length]; k = K.idle; }
    // 虚空吞噬者：state/actions 原生朝左；玩家绕到右侧时才翻
    shadow(ctx, b.x, 210, 0.42);
    drawSprite(ctx, key, b.x, GY + 8, k, flipThis);
    // 受击白闪
    if (b.hitFlash > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.32; ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.ellipse(b.x, GY - 110, 88, 110, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    // 冰冻 / 凝滞覆盖
    if (b.stunT > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.22; ctx.fillStyle = '#7fd4ff';
      ctx.beginPath(); ctx.ellipse(b.x, GY - 110, 96, 120, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
  }

  function drawWarnings(ctx) {
    for (var i = 0; i < G.warnRings.length; i++) {
      var r = G.warnRings[i], k = 1 - clamp(r.t / 0.95, 0, 1);
      var pulse = 0.6 + 0.4 * Math.sin(G.tGlobal * 22);
      ctx.save();
      ctx.globalAlpha = 0.55 + 0.35 * pulse;
      // 已经开始落石（dropped）：外圈再亮一档，提示「石头正在天上」
      ctx.fillStyle = r.dropped ? 'rgba(255,80,50,0.30)' : 'rgba(255,70,50,0.16)';
      ctx.beginPath(); ctx.ellipse(r.x, GY + 4, r.r, r.r * 0.34, 0, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = r.dropped ? 4.5 : 3; ctx.strokeStyle = r.dropped ? 'rgba(255,150,90,1)' : 'rgba(255,90,70,0.95)';
      ctx.beginPath(); ctx.ellipse(r.x, GY + 4, r.r, r.r * 0.34, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,220,120,0.95)'; ctx.beginPath(); ctx.ellipse(r.x, GY + 4, Math.max(4, r.r * k), Math.max(1.4, r.r * 0.34 * k), 0, 0, Math.PI * 2); ctx.stroke();
      txt(ctx, '!', r.x, GY - 34, 40, 'rgba(255,90,70,' + (0.7 + 0.3 * pulse) + ')', { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 4 });
      ctx.restore();
    }
  }
  function drawMeteors(ctx) {
    for (var i = 0; i < G.meteors.length; i++) {
      var m = G.meteors[i];
      var im = IMG[FXK('meteor')];
      shadow(ctx, m.x, 56, 0.3);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.9;
      if (im) ctx.drawImage(im, m.x - 42, m.y - 42, 84, 84);
      ctx.restore();
      // 拖尾
      ctx.save(); ctx.globalAlpha = 0.5; ctx.fillStyle = '#ff9a3d';
      ctx.fillRect(m.x - 6, m.y - 96, 12, 60); ctx.restore();
    }
  }
  function drawRocks(ctx) {
    for (var i = 0; i < G.rocks.length; i++) {
      var r = G.rocks[i];
      shadow(ctx, r.x, 40, 0.25);
      ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.t * 8);
      ctx.fillStyle = '#2a2622'; ctx.fillRect(-20, -20, 40, 40);
      ctx.fillStyle = '#9b968d'; ctx.fillRect(-15, -15, 30, 30);
      ctx.fillStyle = '#6d6a66'; ctx.fillRect(-9, -9, 16, 12); ctx.fillRect(2, 2, 10, 9);
      ctx.restore();
    }
  }
  function drawOrbs(ctx) {
    var im = IMG[FXK('void_orb')];
    for (var i = 0; i < G.orbs.length; i++) {
      var o = G.orbs[i];
      var col = o.kind === 'void' ? 'rgba(176,124,255,' : 'rgba(255,170,90,';
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (var k = 3; k >= 1; k--) {
        ctx.globalAlpha = 0.14;
        ctx.fillStyle = col + '1)';
        ctx.beginPath(); ctx.arc(o.x - sgn(o.vx) * k * 10, o.y, o.r * (1 + k * 0.25), 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 0.95;
      if (im) ctx.drawImage(im, o.x - 30, o.y - 30, 60, 60);
      else { ctx.fillStyle = col + '1)'; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
  }
  function drawWaves(ctx) {
    for (var i = 0; i < G.waves.length; i++) {
      var w = G.waves[i];
      if (w.kind === 'lava') {
        var im = IMG[FXK('lava_crack')];
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.95;
        if (im) { ctx.imageSmoothingEnabled = true; ctx.drawImage(im, w.x - 70, GY - 78, 140, 84); }
        ctx.restore();
      } else {
        var im2 = IMG[FXK('purple_slash')];
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.95;
        if (im2) { ctx.imageSmoothingEnabled = true; ctx.save(); ctx.translate(w.x, GY - 66); ctx.scale(sgn(w.vx), 1); ctx.drawImage(im2, -92, -92, 184, 184); ctx.restore(); }
        ctx.restore();
      }
    }
  }
  function drawFxLayer(ctx, layer) {
    for (var i = 0; i < G.fx.length; i++) {
      var f = G.fx[i]; var im = IMG[f.key]; if (!im) continue;
      if ((f.back ? 'back' : 'front') !== layer) continue;
      var k = clamp(f.t / f.dur, 0, 1);
      var sc = lerp(f.s0, f.s1, 1 - Math.pow(1 - k, 2.4));
      var w = f.w * sc, h = f.h * sc;
      var a = f.alpha * (k < 0.62 ? 1 : (1 - (k - 0.62) / 0.38));
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      if (f.add) ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = clamp(a, 0, 1);
      if (f.ground) ctx.drawImage(im, f.x - w / 2, f.y - h, w, h);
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
  function drawKeyCap(ctx, x, y, key, label, sub, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    roundRect(ctx, x, y, 64, 64, 12);
    ctx.fillStyle = 'rgba(8,10,18,0.90)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = color || 'rgba(255,255,255,0.5)'; ctx.stroke();
    txt(ctx, key, x + 32, y + 40, 24, '#fff', { align: 'center' });
    txt(ctx, label, x + 76, y + 28, 18, '#fff');
    txt(ctx, sub, x + 76, y + 52, 14, 'rgba(255,255,255,0.9)', { shadow: false, weight: 'normal' });
    ctx.restore();
  }
  // 静音按钮（HUD 与主菜单共用，图标随状态变化）
  function drawMuteBtn(ctx, x, y, w, h) {
    roundRect(ctx, x, y, w, h, 10);
    ctx.fillStyle = G.muted ? 'rgba(110,28,28,0.88)' : 'rgba(10,14,24,0.88)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = G.muted ? 'rgba(255,150,150,0.9)' : 'rgba(255,255,255,0.45)'; ctx.stroke();
    var ix = x + 18, iy = y + h / 2;
    ctx.save();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(ix - 5, iy - 4); ctx.lineTo(ix, iy - 4); ctx.lineTo(ix + 6, iy - 10); ctx.lineTo(ix + 6, iy + 10); ctx.lineTo(ix, iy + 4); ctx.lineTo(ix - 5, iy + 4); ctx.closePath(); ctx.fill();
    if (G.muted) {
      ctx.strokeStyle = '#ff6b6b'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(ix + 11, iy - 7); ctx.lineTo(ix + 24, iy + 7); ctx.moveTo(ix + 24, iy - 7); ctx.lineTo(ix + 11, iy + 7); ctx.stroke();
    } else {
      ctx.strokeStyle = '#9fe8ff'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(ix + 7, iy, 8, -0.75, 0.75); ctx.stroke();
      ctx.beginPath(); ctx.arc(ix + 7, iy, 13, -0.75, 0.75); ctx.stroke();
    }
    ctx.restore();
    txt(ctx, G.muted ? '音效:关 (M)' : '音效:开 (M)', x + 44, y + h / 2 + 6, 16, '#fff', { shadow: false });
    hotspot('mute', x, y, w, h);
  }
  function drawHUD(ctx) {
    var p = G.player; if (!p) return;
    var h = p.def;
    ctx.save();
    // ---- 左上：英雄面板 ----
    roundRect(ctx, 18, 14, 286, 84, 12);
    ctx.fillStyle = 'rgba(8,10,18,0.70)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = h.color; ctx.globalAlpha = 0.85; ctx.stroke(); ctx.globalAlpha = 1;
    var im = IMG[h.frames.idle[0]];
    if (im) { ctx.imageSmoothingEnabled = false; ctx.drawImage(im, 26, 22, 46, 62); }
    txt(ctx, h.name, 86, 46, 24, '#fff');
    txt(ctx, '· ' + h.title + ' ·', 86 + h.name.length * 25 + 6, 45, 14, h.color, { shadow: false });
    for (var i = 0; i < p.maxHp; i++) drawHeart(ctx, 96 + i * 30, 60, 1.2, i < p.hp);
    // 静音按钮（可见可点）+ 开局保护提示
    drawMuteBtn(ctx, 18, 104, 128, 34);
    if (p.guardT > 0) {
      txt(ctx, '开局保护中 ' + p.guardT.toFixed(1) + 's', 156, 127, 16, '#9fe8ff', { stroke: 'rgba(0,0,0,0.85)', strokeW: 4 });
    }

    // ---- 右上：分数 ----
    roundRect(ctx, W - 264, 14, 246, 84, 12);
    ctx.fillStyle = 'rgba(8,10,18,0.78)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.stroke();
    txt(ctx, '分数', W - 248, 44, 15, 'rgba(255,255,255,0.82)', { weight: 'normal' });
    txt(ctx, fmt(G.score), W - 34, 52, 30, '#fff', { align: 'right' });
    // 金币
    ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.arc(W - 232, 74, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b07a10'; ctx.beginPath(); ctx.arc(W - 232, 74, 4.5, 0, Math.PI * 2); ctx.fill();
    txt(ctx, '× ' + G.coinCount, W - 214, 81, 18, '#ffe27a');
    txt(ctx, '最高 ' + fmt(G.best), W - 34, 81, 15, 'rgba(255,255,255,0.80)', { align: 'right', weight: 'normal' });
    // 连击加成（2 连起显示：N 连 ×2 分/击，单次最高 +20）
    if (p.hitCombo >= 2) {
      txt(ctx, '连击 ×' + p.hitCombo + '  +' + Math.min(10, p.hitCombo) * 2 + ' 分/击', W - 250, 125, 17, '#ffd166', { stroke: 'rgba(0,0,0,0.85)', strokeW: 4 });
    }

    // ---- 顶部中间：Boss 血条（Boss 醒来后显示）----
    var b = G.boss;
    if (b && b.awake) {
      var bw = 640, bx = (W - bw) / 2, by = 22;
      txt(ctx, b.def.name, bx, by - 2, 22, b.def.color, { stroke: 'rgba(0,0,0,0.8)', strokeW: 4 });
      txt(ctx, b.def.sub, bx + bw, by - 2, 14, 'rgba(255,255,255,0.65)', { align: 'right', weight: 'normal' });
      roundRect(ctx, bx, by + 6, bw, 18, 9);
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fill();
      var k = clamp(b.hp / b.maxHp, 0, 1);
      roundRect(ctx, bx + 2, by + 8, Math.max(6, (bw - 4) * k), 14, 7);
      var grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      grad.addColorStop(0, b.enraged ? '#ff5a3a' : b.def.color); grad.addColorStop(1, '#ffd166');
      ctx.fillStyle = grad; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      roundRect(ctx, bx, by + 6, bw, 18, 9); ctx.stroke();
      txt(ctx, Math.ceil(b.hp) + ' / ' + b.maxHp, W / 2, by + 21, 13, '#fff', { align: 'center' });
      // 状态字
      var stx = W / 2, sty = by + 48, st = '';
      if (b.shield) st = '护盾中（打不动）';
      else if (b.stunT > 0) st = '被控制 ' + b.stunT.toFixed(1) + 's';
      else if (b.enraged) st = '狂暴！出招更快';
      if (st) txt(ctx, st, stx, sty, 18, b.shield ? '#9fd8ff' : '#ffb3a8', { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 4 });
    }

    // ---- 底部：先铺一层由下往上的暗色渐变（技能栏不再贴着地面糊成一片）----
    var y0 = H - 92;
    var bgr = ctx.createLinearGradient(0, y0 - 26, 0, H);
    bgr.addColorStop(0, 'rgba(4,6,12,0)'); bgr.addColorStop(0.35, 'rgba(4,6,12,0.62)'); bgr.addColorStop(1, 'rgba(4,6,12,0.94)');
    ctx.fillStyle = bgr; ctx.fillRect(0, y0 - 26, W, H - y0 + 26);

    if (G.touch) {
      // 触屏：虚拟摇杆 + 按钮（替代键盘键帽与右下键位提示）
      drawTouchControls(ctx);
      ctx.restore();
      return;
    }
    // ---- 底部左：技能栏（普攻 / 技能 / 大招 / 翻滚 冷却）----
    drawKeyCap(ctx, 28, y0, 'J', '普攻', '近战 · 可砍弹幕', 'rgba(255,255,255,0.55)');
    var skillReady = p.skillCd <= 0;
    drawKeyCap(ctx, 222, y0, 'K', h.skillName, skillReady ? ('就绪 · ' + h.reach + 'px') : ('冷却 ' + p.skillCd.toFixed(1) + 's'), skillReady ? h.color : 'rgba(255,255,255,0.4)', skillReady ? 1 : 0.8);
    var ultReady = p.gauge >= 100;
    drawKeyCap(ctx, 430, y0, 'L', h.ultName, '', ultReady ? '#ffd166' : 'rgba(255,255,255,0.4)', ultReady ? 1 : 0.8);
    // 能量条（大招格子里）
    roundRect(ctx, 506, y0 + 43, 132, 9, 4); ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill();
    roundRect(ctx, 507, y0 + 44, 130 * clamp(p.gauge / 100, 0, 1), 7, 3); ctx.fillStyle = ultReady ? '#ffd166' : h.color; ctx.fill();
    txt(ctx, ultReady ? '满' : Math.round(p.gauge) + '%', 646, y0 + 52, 14, ultReady ? '#ffd166' : 'rgba(255,255,255,0.85)', { weight: 'normal', shadow: false });
    // 翻滚提示（冷却时灰掉）
    var rollReady = p.rollCd <= 0;
    drawKeyCap(ctx, 690, y0, 'S', '翻滚', rollReady ? '无敌帧 · 穿水平弹幕' : ('冷却 ' + p.rollCd.toFixed(1) + 's'), rollReady ? '#9fe8ff' : 'rgba(255,255,255,0.4)', rollReady ? 1 : 0.8);

    // ---- 底部右：操作提示（高对比 + 描边阴影）----
    txt(ctx, 'A/D 移动 · W 跳（空中二段跳） · S 翻滚', W - 28, y0 + 28, 16, 'rgba(255,255,255,0.95)', { align: 'right', weight: 'normal', stroke: 'rgba(0,0,0,0.75)', strokeW: 3 });
    txt(ctx, 'J 普攻 · K 技能 · L 大招 · P 暂停 · R 重开', W - 28, y0 + 52, 16, 'rgba(255,255,255,0.88)', { align: 'right', weight: 'normal', stroke: 'rgba(0,0,0,0.75)', strokeW: 3 });
    ctx.restore();
  }

  // ==================== 菜单 / 覆盖层 ====================
  function hotspot(id, x, y, w, h) { G.hotspots.push({ id: id, x: x, y: y, w: w, h: h }); }
  function isHover(id) { return G.hoverId === id; }
  function drawButton(ctx, id, x, y, w, h, label, primary) {
    var hov = isHover(id);
    roundRect(ctx, x, y, w, h, 14);
    ctx.fillStyle = primary ? (hov ? '#ffb347' : '#ff8a3d') : (hov ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.08)'); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = primary ? 'rgba(255,240,200,0.9)' : 'rgba(255,255,255,0.3)'; ctx.stroke();
    txt(ctx, label, x + w / 2, y + h / 2 + 7, 20, '#fff', { align: 'center' });
    hotspot(id, x, y, w, h);
  }
  function drawMenu(ctx) {
    // 背景（用当前选中的地图图，慢速平移）
    var img = IMG[G.map.key];
    if (img) { ctx.imageSmoothingEnabled = true; ctx.drawImage(img, -G.cam, 0, 2048, 1152); }
    ctx.fillStyle = 'rgba(6,8,16,0.66)'; ctx.fillRect(0, 0, W, H);
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(6,8,16,0.55)'); g.addColorStop(0.5, 'rgba(6,8,16,0.25)'); g.addColorStop(1, 'rgba(6,8,16,0.85)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    txt(ctx, '海 岸 疾 跑', W / 2, 86, 60, '#fff', { align: 'center', stroke: 'rgba(0,0,0,0.55)', strokeW: 8 });
    txt(ctx, '冒险版 · 2D 像素横版动作 · 末世废墟', W / 2, 120, 22, '#ffb347', { align: 'center' });
    txt(ctx, '← → 选英雄　↑ ↓ 选地图　Enter 开始　（也可以直接点卡片）', W / 2, 148, 16, 'rgba(255,255,255,0.88)', { align: 'center', weight: 'normal', shadow: false });
    drawMuteBtn(ctx, W - 150, 24, 128, 34);

    // 英雄卡
    txt(ctx, '选择英雄', 108, 180, 18, 'rgba(255,255,255,0.82)', { weight: 'normal' });
    var cw = 258, ch = 226, gap = 14, hx0 = (W - (cw * 4 + gap * 3)) / 2, hy = 190;
    for (var i = 0; i < HERO_LIST.length; i++) {
      var h = HERO_LIST[i], x = hx0 + i * (cw + gap), sel = i === G.heroIdx, hov = isHover('hero' + i);
      roundRect(ctx, x, hy, cw, ch, 16);
      ctx.fillStyle = sel ? 'rgba(20,24,38,0.92)' : (hov ? 'rgba(18,20,32,0.86)' : 'rgba(10,12,20,0.74)'); ctx.fill();
      ctx.lineWidth = sel ? 3 : 2; ctx.strokeStyle = sel ? h.color : 'rgba(255,255,255,0.14)'; ctx.stroke();
      if (sel) { ctx.save(); ctx.globalAlpha = 0.18; ctx.fillStyle = h.color; roundRect(ctx, x, hy, cw, ch, 16); ctx.fill(); ctx.restore(); }
      var im = IMG[h.frames.idle[0]];
      if (im) { ctx.imageSmoothingEnabled = false; var sc = 1.76; ctx.drawImage(im, x + cw / 2 - im.width * sc / 2, hy + 10, im.width * sc, im.height * sc); }
      txt(ctx, h.name, x + cw / 2, hy + 142, 24, '#fff', { align: 'center' });
      txt(ctx, h.title, x + cw / 2, hy + 162, 15, h.color, { align: 'center', shadow: false });
      txt(ctx, 'K ' + h.skillName, x + cw / 2, hy + 184, 14, 'rgba(255,255,255,0.92)', { align: 'center', weight: 'normal', shadow: false });
      txt(ctx, 'L ' + h.ultName, x + cw / 2, hy + 201, 14, 'rgba(255,255,255,0.82)', { align: 'center', weight: 'normal', shadow: false });
      // 技能作用范围（与 activateSkill 的判定 h.reach、技能特效尺寸一致）
      txt(ctx, '技能范围：前方 ' + h.reach + 'px', x + cw / 2, hy + 219, 13, '#ffe08a', { align: 'center', weight: 'normal', shadow: false });
      hotspot('hero' + i, x, hy, cw, ch);
    }

    // 地图卡
    txt(ctx, '选择地图（决定本局 Boss 和小怪）', 108, 446, 18, 'rgba(255,255,255,0.82)', { weight: 'normal' });
    var mw = 342, mh = 92, mgap = 16, mx0 = (W - (mw * 3 + mgap * 2)) / 2, my = 456;
    for (var k = 0; k < MAP_LIST.length; k++) {
      var m = MAP_LIST[k], mx = mx0 + k * (mw + mgap), sel2 = k === G.mapIdx, hov2 = isHover('map' + k);
      roundRect(ctx, mx, my, mw, mh, 14);
      ctx.fillStyle = sel2 ? 'rgba(20,24,38,0.92)' : (hov2 ? 'rgba(18,20,32,0.86)' : 'rgba(10,12,20,0.74)'); ctx.fill();
      ctx.lineWidth = sel2 ? 3 : 2; ctx.strokeStyle = sel2 ? m.accent : 'rgba(255,255,255,0.14)'; ctx.stroke();
      var mim = IMG[m.key];
      if (mim) { ctx.save(); roundRect(ctx, mx + 10, my + 10, 112, 72, 8); ctx.clip(); ctx.imageSmoothingEnabled = true; ctx.drawImage(mim, mx + 10, my + 10, 112, 72); ctx.restore(); }
      txt(ctx, m.name, mx + 134, my + 36, 21, '#fff');
      txt(ctx, 'BOSS：' + m.bossName, mx + 134, my + 59, 15, m.accent, { shadow: false });
      var mnames = m.mobs.map(function (id2) { return MOB_DEFS[id2].name; }).filter(function (v, ii, arr) { return arr.indexOf(v) === ii; });
      txt(ctx, '小怪：' + mnames.slice(0, 2).join(' / ') + (mnames.length > 2 ? ' 等' : ''), mx + 134, my + 80, 13, 'rgba(255,255,255,0.82)', { shadow: false, weight: 'normal' });
      hotspot('map' + k, mx, my, mw, mh);
    }

    // 开始按钮
    drawButton(ctx, 'start', W / 2 - 190, 568, 380, 56, '开 始 冒 险 （Enter）', true);
    txt(ctx, 'A/D 左右移动 · W 跳（空中再按二段跳） · S 翻滚（带无敌帧，可穿水平弹幕） · J 普攻 · K 技能 · L 大招', W / 2, 650, 16, 'rgba(255,255,255,0.92)', { align: 'center', weight: 'normal', shadow: false });
    txt(ctx, 'Boss 血量 40% 以下会狂暴；翻滚躲不掉头顶落石，要跑开或跳起来；通关时每枚金币 ×50 换分', W / 2, 674, 15, 'rgba(255,255,255,0.84)', { align: 'center', weight: 'normal', shadow: false });
  }
  function drawPanel(ctx, title, color, sub) {
    var pw = 760, ph = 510, px = (W - pw) / 2, py = (H - ph) / 2;
    roundRect(ctx, px, py, pw, ph, 20); ctx.fillStyle = 'rgba(10,12,20,0.94)'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = color; ctx.stroke();
    txt(ctx, title, W / 2, py + 74, 50, color, { align: 'center', stroke: 'rgba(0,0,0,0.6)', strokeW: 6 });
    txt(ctx, sub, W / 2, py + 108, 18, 'rgba(255,255,255,0.82)', { align: 'center', weight: 'normal', shadow: false });
    var p = G.player, win = G.state === 'victory';
    var rows = [
      ['英雄', p.def.name + ' · ' + p.def.title],
      ['地图', G.map.name],
      ['Boss', G.boss.def.name + (G.boss.dead ? '（已击破）' : '（剩余 ' + Math.ceil(G.boss.hp) + ' 血）')],
      ['击杀小怪', G.kills + ' 只'],
      ['金币', win ? (G.coinCount + ' 枚 × 50 = +' + fmt(G.coinBonus) + ' 分') : (G.coinCount + ' 枚（通关后 ×50 换分）')],
      ['得分', fmt(G.score) + (win ? '（通关 +500' + (G.coinBonus > 0 ? ' · 金币 +' + fmt(G.coinBonus) : '') + '）' : '')]
    ];
    for (var i = 0; i < rows.length; i++) {
      var y = py + 134 + i * 38;
      roundRect(ctx, px + 60, y, pw - 120, 32, 8); ctx.fillStyle = 'rgba(255,255,255,0.055)'; ctx.fill();
      txt(ctx, rows[i][0], px + 78, y + 23, 18, 'rgba(255,255,255,0.82)', { weight: 'normal', shadow: false });
      txt(ctx, rows[i][1], px + pw - 78, y + 23, 19, i === rows.length - 1 ? '#ffe066' : (i === rows.length - 2 && win ? '#ffe27a' : '#fff'), { align: 'right' });
    }
    return { px: px, py: py, pw: pw, ph: ph };
  }
  function drawOverlay(ctx) {
    var st = G.state;
    if (G.flashT > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(' + G.flashColor + ',' + clamp(G.flashT * 1.5, 0, 1) + ')';
      ctx.fillRect(0, 0, W, H); ctx.restore();
    }
    if (st === 'dying') txt(ctx, '倒 下 了…', W / 2, 320, 46, 'rgba(255,90,90,' + clamp(G.dyingT / 0.4, 0, 1) + ')', { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 8 });
    if (G.paused && st === 'play') {
      ctx.fillStyle = 'rgba(4,6,12,0.72)'; ctx.fillRect(0, 0, W, H);
      txt(ctx, '已 暂 停', W / 2, 270, 56, '#fff', { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 8 });
      txt(ctx, 'P / Enter 继续 · R 重新开始 · Esc 返回主菜单', W / 2, 316, 18, 'rgba(255,255,255,0.85)', { align: 'center', shadow: false, weight: 'normal' });
      drawButton(ctx, 'resume', W / 2 - 170, 360, 340, 54, '继续游戏 (P)', true);
      drawButton(ctx, 'restart', W / 2 - 170, 428, 340, 54, '重新开始 (R)', false);
      drawButton(ctx, 'menu', W / 2 - 170, 496, 340, 54, '返回主菜单 (Esc)', false);
    }
    if (st === 'victory') {
      var P = drawPanel(ctx, '任 务 完 成', '#ffe066', 'BOSS「' + G.boss.def.name + '」已被击破！');
      var by = P.py + P.ph - 86;
      drawButton(ctx, 'restart', P.px + 70, by, 260, 56, '再来一局 (Enter)', true);
      drawButton(ctx, 'menu', P.px + P.pw - 330, by, 260, 56, '返回主菜单 (Esc)', false);
    }
    if (st === 'defeat') {
      var P2 = drawPanel(ctx, '行 动 失 败', '#ff6b6b', '生命耗尽……再来一次！');
      var by2 = P2.py + P2.ph - 86;
      drawButton(ctx, 'restart', P2.px + 70, by2, 260, 56, '重新挑战 (Enter)', true);
      drawButton(ctx, 'menu', P2.px + P2.pw - 330, by2, 260, 56, '返回主菜单 (Esc)', false);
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
      txt(ctx, '海岸疾跑 · 冒险版', W / 2, 300, 56, '#fff', { align: 'center' });
      if (G.loadingDone && G.loadFails.length > LOAD_FAIL_MAX) {
        // P2-12：失败素材太多时停在加载页，告知数量并给出「重试 / 继续游玩」
        txt(ctx, '素材加载失败 ' + G.loadFails.length + ' 项', W / 2, 356, 28, '#ffb3a8', { align: 'center' });
        txt(ctx, '缺图会导致部分角色/特效显示空白：可以重试加载，或先继续游玩', W / 2, 392, 17, 'rgba(255,255,255,0.88)', { align: 'center', shadow: false, weight: 'normal' });
        drawButton(ctx, 'retryLoad', W / 2 - 250, 440, 230, 54, '重试加载', true);
        drawButton(ctx, 'continueLoad', W / 2 + 20, 440, 230, 54, '继续游玩', false);
      } else {
        txt(ctx, '加载素材中… ' + G.loading + ' / ' + G.total, W / 2, 372, 20, 'rgba(255,255,255,0.8)', { align: 'center', shadow: false, weight: 'normal' });
      }
      return;
    }
    if (G.state === 'menu') { drawMenu(ctx); return; }

    var sx = 0, sy = 0;
    if (G.shakeT > 0) { var m = G.shakeMag * clamp(G.shakeT / 0.3, 0, 1); sx = (Math.random() - 0.5) * 2 * m; sy = (Math.random() - 0.5) * 2 * m; }
    ctx.save();
    ctx.translate(sx, sy);
    drawBackground(ctx);
    drawGround(ctx);
    ctx.save();
    ctx.translate(-Math.round(G.cam), 0);
    drawDecor(ctx);
    drawSigns(ctx);
    drawWarnings(ctx);
    drawBoss(ctx);
    drawMobs(ctx);
    drawFxLayer(ctx, 'back');
    drawPlayer(ctx);
    drawRocks(ctx);
    drawMeteors(ctx);
    drawOrbs(ctx);
    drawWaves(ctx);
    drawFxLayer(ctx, 'front');
    drawParts(ctx);
    drawTexts(ctx);
    ctx.restore();
    ctx.restore();

    drawHUD(ctx);
    drawOverlay(ctx);
  }

  // ==================== 主循环 ====================
  var last = 0, runtimeErr = '';
  // P2-14：主循环抛错后只 console.error 一次，之后固定在画布上显示错误信息（不再静默刷屏）
  function drawErrorBanner(ctx, msg) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(12,7,9,0.96)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,80,80,0.14)'; ctx.fillRect(80, 230, W - 160, 260);
    ctx.lineWidth = 3; ctx.strokeStyle = '#ff6b6b'; ctx.strokeRect(80, 230, W - 160, 260);
    txt(ctx, '运行出错，画面已停止', W / 2, 300, 40, '#ff8a8a', { align: 'center' });
    txt(ctx, String(msg || '未知错误').slice(0, 110), W / 2, 362, 20, '#fff', { align: 'center', shadow: false, weight: 'normal' });
    txt(ctx, '请刷新页面（F5）重试', W / 2, 430, 20, 'rgba(255,255,255,0.88)', { align: 'center', shadow: false, weight: 'normal' });
  }
  function frame(now) {
    var dt = (now - last) / 1000; last = now;
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.05) dt = 0.05;
    if (!runtimeErr) {
      try { update(dt); render(); } catch (e) {
        console.error(e);
        runtimeErr = (e && e.message) ? String(e.message) : String(e);
        try { drawErrorBanner(G.ctx, runtimeErr); } catch (e2) { }
      }
    } else {
      try { drawErrorBanner(G.ctx, runtimeErr); } catch (e2) { }
    }
    requestAnimationFrame(frame);
  }

  // ==================== 调试接口 ====================
  function snapshot() {
    var p = G.player, b = G.boss;
    return {
      state: G.state, paused: G.paused, hero: G.heroIdx, map: G.mapIdx, cam: Math.round(G.cam),
      hp: p ? p.hp : null, x: p ? Math.round(p.x) : null, y: p ? Math.round(p.y) : null, face: p ? p.face : null,
      onGround: p ? p.onGround : null, rolling: p ? p.rolling : null, attackT: p ? +p.attackT.toFixed(2) : null,
      gauge: p ? Math.round(p.gauge) : null, skillCd: p ? +p.skillCd.toFixed(2) : null, skillT: p ? +p.skillT.toFixed(2) : null, ultT: p ? +p.ultT.toFixed(2) : null,
      score: G.score, coins: G.coinCount, coinBonus: G.coinBonus, kills: G.kills,
      combo: p ? p.hitCombo : 0, guard: p ? +p.guardT.toFixed(2) : null, touch: G.touch, cine: G.cine ? +G.cine.t.toFixed(2) : null,
      boss: b ? { id: b.id, hp: b.hp, maxHp: b.maxHp, awake: b.awake, state: b.state, action: b.action, shield: b.shield, stun: +b.stunT.toFixed(2), enraged: b.enraged, dead: b.dead, face: b.face } : null,
      mobs: G.mobs.filter(function (m) { return !m.dead; }).map(function (m) { return m.kind + '@' + Math.round(m.x) + ':' + m.hp; }),
      orbs: G.orbs.length, waves: G.waves.length, rocks: G.rocks.length, warn: G.warnRings.length, meteors: G.meteors.length, fx: G.fx.length
    };
  }
  function autoplayStep() {
    var p = G.player; if (!p || p.dead) return;
    var inp = G.inp, j = G.just, i;
    inp.left = false; inp.right = false;
    var b = G.boss, tgt = null;
    if (b && b.awake && !b.dead) tgt = b.x - 150;
    else {
      var best = 1e9;
      for (i = 0; i < G.mobs.length; i++) {
        var m = G.mobs[i]; if (m.dead) continue;
        var d0 = Math.abs(m.x - p.x);
        if (d0 < best) { best = d0; tgt = m.x - (m.x > p.x ? 84 : -84) * (m.fly ? 0 : 1); if (m.fly) tgt = m.x - 10; }
      }
      if (tgt == null && p.x < BOSS_AWAKE_X + 40) tgt = BOSS_AWAKE_X + 30;
    }
    if (tgt != null) { if (p.x < tgt - 18) inp.right = true; else if (p.x > tgt + 18) inp.left = true; }
    // 躲技能
    var dangerH = false, dangerV = false;
    for (i = 0; i < G.orbs.length; i++) { var o = G.orbs[i]; if ((o.x - p.x) * o.vx < 0 && Math.abs(o.x - p.x) < 210) dangerH = true; }
    for (i = 0; i < G.waves.length; i++) { var w = G.waves[i]; if ((w.x - p.x) * w.vx < 0 && Math.abs(w.x - p.x) < 230) dangerH = true; }
    for (i = 0; i < G.warnRings.length; i++) { if (Math.abs(G.warnRings[i].x - p.x) < 84) dangerV = true; }
    for (i = 0; i < G.meteors.length; i++) { if (Math.abs(G.meteors[i].x - p.x) < 90 && G.meteors[i].y < GY - 110) dangerV = true; }
    for (i = 0; i < G.rocks.length; i++) { if (Math.abs(G.rocks[i].x - p.x) < 90 && G.rocks[i].vy > 0) dangerV = true; }
    if (dangerH && p.onGround && !p.rolling && p.rollCd <= 0) j.down = true;
    if (dangerV && p.onGround && !dangerH) j.up = true;
    if (p.onGround && !dangerH && tgt != null && Math.abs(tgt - p.x) < 120 && p.attackCd <= 0) j.attack = true;
    if (p.gauge >= 100) j.ult = true;
    else if (p.skillCd <= 0 && tgt != null && Math.abs(tgt - p.x) < 170) j.skill = true;
  }
  window.__adv = {
    G: G, IMG: IMG, HERO_LIST: HERO_LIST, MAP_LIST: MAP_LIST, BOSS_DEFS: BOSS_DEFS, MOB_DEFS: MOB_DEFS,
    render: render,
    step: function (n) { for (var i = 0; i < (n || 1); i++) update(0.016); },
    start: function (hi, mi) { newRun(hi == null ? G.heroIdx : hi, mi == null ? G.mapIdx : mi); },
    menu: goMenu,
    toBoss: function () { if (G.player) { G.player.x = BOSS_AWAKE_X + 20; G.cam = clamp(G.player.x - W * 0.42, 0, WORLD_W - W); G.camTarget = G.cam; } },
    god: function (v) { G.debug.invincible = v !== false; },
    gauge: function (v) { if (G.player) G.player.gauge = v == null ? 100 : v; },
    hp: function (v) { if (G.player) G.player.hp = v; },
    setX: function (x) { if (G.player) { G.player.x = x; G.cam = clamp(x - W * 0.42, 0, WORLD_W - W); G.camTarget = G.cam; } },
    hitBoss: function (d) { damageBoss(d == null ? 10 : d, false); },
    forceAttack: function (name) {
      var b = G.boss; if (!b || b.dead) return false;
      if (!b.awake) bossWake();
      b.action = name; b.state = 'windup'; b.t = 0.35; b.bigT = 0; b.bigDur = 0.55;
      return true;
    },
    skip: function (sec, opt) {
      opt = opt || {};
      if (opt.god) G.debug.invincible = true;
      var n = Math.floor(sec / 0.016);
      for (var i = 0; i < n; i++) {
        if (opt.autoplay) autoplayStep();
        update(0.016);
        if (G.state === 'victory' || G.state === 'defeat') break;
      }
      if (opt.god === false) G.debug.invincible = false;
    },
    setInput: function (o) { for (var k in o) { if (k in G.inp) G.inp[k] = !!o[k]; } },
    assetKeys: collectKeys,
    enterMenu: function () { computeAllScales(); G.state = 'menu'; last = performance.now(); },
    snapshot: snapshot
  };

  // ==================== 启动 ====================
  function collectKeys() {
    var keys = {};
    function add(k) { keys[k] = 1; }
    HERO_LIST.forEach(function (h) {
      ['idle', 'run', 'jump', 'roll', 'attack', 'skill', 'ult', 'dead'].forEach(function (st) { h.frames[st].forEach(add); });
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
  function enterMenu() {
    computeAllScales();
    G.loadFails = []; G.loadingDone = false;
    G.state = 'menu'; G.paused = false; G.cine = null;
    last = performance.now();
  }
  function finishLoad(fails) {
    G.loadFails = fails || [];
    G.loadingDone = true;
    if (G.loadFails.length > LOAD_FAIL_MAX) return;   // 失败太多：停在加载页等玩家选「重试 / 继续游玩」
    enterMenu();
  }
  function startLoading() {
    G.state = 'loading'; G.loading = 0; G.loadFails = []; G.loadingDone = false;
    for (var k in IMG) { if (Object.prototype.hasOwnProperty.call(IMG, k)) delete IMG[k]; }
    var keys = collectKeys(); G.total = keys.length;
    loadImages(keys, function (d) { G.loading = d; }).then(function (fails) { finishLoad(fails); });
  }
  function boot() {
    var canvas = document.getElementById('game');
    if (!canvas) return;
    G.ctx = canvas.getContext('2d');
    loadSave();
    G.hero = HERO_LIST[G.heroIdx]; G.map = MAP_LIST[G.mapIdx];
    bindInput(canvas);
    G.state = 'loading';
    last = performance.now();
    requestAnimationFrame(frame);     // 先起主循环：loading 态每帧渲染加载页（含重试 / 继续游玩按钮）
    startLoading();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();