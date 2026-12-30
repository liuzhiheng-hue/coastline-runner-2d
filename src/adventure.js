/* 海岸疾跑 · 冒险版（2D 像素横版动作冒险，类似泰拉瑞亚的侧视自由移动）
 * 与跑酷版的区别：
 *  - 角色不会自动跑，也不卷轴推进；镜头跟着玩家走，玩家用 A/D 自己控制左右
 *  - 有普通攻击（J / 鼠标左键），有翻滚（S，带无敌帧，可以穿过水平技能）
 *  - 小怪和 Boss 一律朝着玩家出招（贴图、弹幕、冲击波方向都跟玩家位置一致）
 *  - 素材与跑酷版共用 assets/（像素角色 + 未像素化特效 + 末世废墟地图）
 */
(function () {
  'use strict';
  // GROUND_TOP：地面表层（草皮/雪面/沥青）所在的 y；GY：角色/怪物脚底线 —— 两者必须相等，否则角色会陷进土里
  // GROUND_BAND：路面层厚度（表层 → 地底层之间仍是 101px 的草皮+沙土+砖块截面）
  var W = 1280, H = 720, GROUND_TOP = 505, GROUND_BAND = 101, GY = 505, WORLD_W = 3200;
  var GRAV = 2400, P_SPEED = 310, P_ACC = 3800, JUMP_V = -840, DJUMP_V = -760;
  var ROLL_TIME = 0.40, ROLL_V = 450, ROLL_CD = 0.55;
  var P_MIN_X = 40, BOSS_X = 2900, P_MAX_X = BOSS_X - 132, BOSS_AWAKE_X = 1800;
  // Boss 战镜头：Boss 站屏幕 x≈1020（cam=1880），立绘/大字帧/弹幕与冲击波生成点全部落在画面内
  var BOSS_CAM = BOSS_X - 1020;             // 1880
  var BOSS_ARENA_L = BOSS_CAM + 36;         // 1916：Boss 醒来后玩家左边界，防止跑出画面
  var CINE_DUR = 1.2;                       // Boss 出场镜头右推演出时长(秒)，期间锁玩家输入
  var GUARD_TIME = 2.0;                     // 开局无敌保护(秒)
  // 陨石 y=-60、vy=1000 落到地面(y>=GY-24)所需 ≈0.642s（落石在生成当帧就会走一步，所以按 0.642 对齐帧数：
// 圈缩到最小时 r.t≈0.63 生成落石，41 帧后砸地，预警圈也在同一帧 t<=0 消失）
  var METEOR_FALL = (GY - 24 + 60) / 1000;
  var LOAD_FAIL_MAX = 8;                    // 素材加载失败超过这个数量才拦在加载页
  var HERO_K = 2.05;
  // ---- 阶段 A 手感参数（不改核心手感常量，只加新机制）----
  var COYOTE_T = 0.10;                      // 土狼时间：离开地面/平台后 0.10s 内仍可起跳
  var JUMP_BUF_T = 0.12;                    // 跳跃缓冲：落地前 0.12s 内按跳，落地当帧自动起跳
  var CHAIN_WIN = 0.45;                     // 三段连击的连段窗口（0.45s 内再按 J 接下一段）
  // 三段连击 + 空中下劈 数据（判定框宽度、伤害、击退、浮空、顿帧各不同）
  var ATTACK_SEGS = [
    { dur: 0.28, cd: 0.30, dmg: 10, w: 124, h: 100, kb: 16, launch: 0, fx: 128, fxName: 'proj', hitstop: 0.05, ring: 110 },
    { dur: 0.28, cd: 0.30, dmg: 12, w: 142, h: 104, kb: 22, launch: 0, fx: 152, fxName: 'proj', hitstop: 0.06, ring: 128 },
    { dur: 0.38, cd: 0.42, dmg: 18, w: 166, h: 128, kb: 40, launch: -430, fx: 200, fxName: 'proj', hitstop: 0.085, ring: 170 }
  ];
  var AIR_SLAM = { dur: 0.34, cd: 0.42, dmg: 15, w: 168, h: 112, kb: 26, launch: 0, fx: 176, fxName: 'proj', hitstop: 0.075, ring: 150 };
  var HITSTOP_MAX = 0.12;
  // 区域/词缀/强化 等阶段 B/C 常量
  var AFFIX_KEYS = ['shield', 'swift', 'volatile'];
  var AFFIX_DEFS = {
    shield: { name: '护盾', color: '#7fd4ff', desc: '开局自带一层护盾，挡下一次伤害' },
    swift: { name: '迅捷', color: '#ffd166', desc: '移动速度 ×1.35、出手更快' },
    volatile: { name: '自爆', color: '#ff6b5a', desc: '倒下后 0.65s 引爆，红圈内造成范围伤害' }
  };
  var UPGRADE_DEFS = [
    { id: 'atk', name: '烈刃', color: '#ff8a3d', desc: '普攻 / 技能 / 大招伤害 +25%，普攻判定框 +12%' },
    { id: 'rollDmg', name: '刃滚', color: '#9fe8ff', desc: '翻滚穿过敌人时造成 14 点伤害（每次翻滚对每只怪一次）' },
    { id: 'tripleJump', name: '三段跃', color: '#4ff0d0', desc: '二段跳升级为三段跳' },
    { id: 'reflect', name: '反弹', color: '#b07cff', desc: '翻滚穿过弹幕时把它反弹回去，命中 Boss 造成 12 点伤害' },
    { id: 'lifesteal', name: '吸血', color: '#ff6b8a', desc: '每累计命中 8 次，回复 1 点生命' },
    { id: 'thorns', name: '反伤', color: '#ffd166', desc: '冰盾格挡时反震最近的敌人 8 点伤害' }
  ];
  var TRAIN_ATTACKS = ['meteor', 'wave', 'summon', 'barrage', 'sweep', 'shield'];
  var KILLS_PER_BOOST = 4;                  // 累计击杀 4 / 8 只 → 弹出三选一强化（每局最多 2 次）
  // 局外成长（localStorage 持久化）
  var META_DEFS = { hp: { name: '生命上限 +1', cost: [120, 240], max: 2 }, atk: { name: '攻击 +10%', cost: [150, 300], max: 2 }, gauge: { name: '初始能量 +25', cost: [100, 200], max: 2 }, hero5: { name: '解锁第 5 英雄：零·影', cost: [400], max: 1 } };
  var FONT = '"PingFang SC","Microsoft YaHei","Noto Sans SC","Heiti SC",sans-serif';
  var DPR = 1;   // B5（可访问性 Basic / B-10）：高分屏后备缓冲倍率（boot 时取 clamp(devicePixelRatio, 1, 2)）
  // B5（B-3）：触屏模式 UI 字号放大 ×1.35（仅在 G.touch 时生效；桌面端原样不变）。逻辑 14px→19px ≈ 10.3 CSS px @844×390
  function ts(n) { return G.touch ? Math.max(19, Math.round(n * 1.35)) : n; }   // 下限 19 逻辑 px（844×390 下 ≈10.3 CSS px）

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  // BUG-12：原来这里还有一份走 Math.random 的 rand 副本，被下方（种子版）rand 的函数提升遮蔽成死代码，已删除；rand 统一走 rng()
  function randi(a, b) { return Math.floor(rand(a, b + 1)); }
  function pick(arr) { return arr[Math.floor(rng() * arr.length)]; }   // BUG-04：pick 也走种子 rng()，?seed= 对 map3 的随机 Boss / 巡逻方向生效
  function fmt(n) { return String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function sgn(v) { return v < 0 ? -1 : 1; }
  // 可复现随机数（C3 每日种子）：newRun 时用 G.seed 重置状态；无 ?seed= 时每局随机种子并写进 G.seed
  var rngState = (Math.random() * 0xffffffff) >>> 0;
  function seedRng(s) { rngState = (s >>> 0) || 1; }
  function rng() {
    rngState = (rngState + 0x6D2B79F5) >>> 0;
    var t = rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function rand(a, b) { return a + rng() * (b - a); }

  // ==================== 素材 ====================
  function HF(dir, st, arr) { return arr.map(function (i) { return 'sprites/heroes/' + dir + '/' + st + '/' + st + '_' + i + '.png'; }); }
  function FXK(name) { return 'fx/' + name + '.webp'; }
  // 英雄专属像素特效帧（第 6 英雄：sprites/heroes/<dir>/fx/<name>_<i>.png）
  function HFX(dir, name, n) { var a = []; for (var i = 0; i < n; i++) a.push('sprites/heroes/' + dir + '/fx/' + name + '_' + i + '.png'); return a; }
  // 冒险版 Boss / 小怪动作帧（webp，透明底；Boss f01~f07 / 小怪 f01~f04）
  function WBF(i, n) { return 'sprites/bosses/' + (typeof i === 'number' ? 'wb' + i : i) + '/f0' + n + '.webp'; }
  function WMF(i, n) { return 'sprites/mobs/' + (typeof i === 'number' ? 'wm' + i : i) + '/f0' + n + '.webp'; }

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
  // 注意：英雄像素帧（idle/jump/roll/cast/dead）原生朝向是「左」，绘制时 face>0 需要水平翻转（flip = face > 0）；仅 run 帧原生朝「右」（drawPlayer 的跑动分支单独用 flip = face < 0）
  // reach：技能作用距离（从角色中心到前方多少 px）。技能判定框、技能特效尺寸、菜单英雄卡标注统一用这个值
  // 技能伤害：对 Boss = skillDmg；对小怪 = skillDmg + 8（清杂更痛）
  var HERO_LIST = [
    {
      id: 'chixiao', dir: 'hero1_chixiao', name: '赤霄', title: '焰刃', color: '#ff8a3d', color2: '#ffd166',
      mode: 'dash', dashDist: 150, reach: 240, invuln: 0.8, skillCd: 6.0, skillDmg: 12, ultDmg: 30, stun: 0, stunName: '',
      skillName: '焰刃突进', skillHint: 'J 普攻，K 焰刃突进，L 烈焰环身', skillNote: '突进 150px 斩击 + 清沿途弹幕',
      ultName: '烈焰环身', castFx: 'sparks_gold', hitFx: 'fire_ring', ultFx: 'fire_ring', projFx: 'sparks_gold',
      frames: {
        idle: HF('hero1_chixiao', 'base', [0]),
        run: HF('hero1_chixiao', 'run', [0, 1, 2, 3]),   // T-R1 新跑动帧：96×64 统一画布、原生朝右、脚底=画布最后一行、4 帧循环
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
      skillName: '冰盾格挡', skillHint: 'J 普攻，K 冰盾格挡，L 冰晶暴风雪（冻结）', skillNote: '1.8s 冰盾格挡 + 前方 170px 冰爆',
      ultName: '冰晶暴风雪', castFx: 'impact_ice', hitFx: 'impact_ice', ultFx: 'ring_ice', projFx: 'sparks_ice',
      frames: {
        idle: HF('hero2_linjing', 'base', [0]),
        run: HF('hero2_linjing', 'run', [0, 1, 2, 3]),   // T-R1 新跑动帧：96×64 统一画布、原生朝右（run_2 由朝左素材镜像）、脚底贴底边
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
      skillName: '钩索摆荡', skillHint: 'J 普攻，K 钩索摆荡（高跃 + 清弹幕），L 烟影迷踪', skillNote: '260px 内有紫色钩点→牵引摆荡；否则高跃+清弹幕',
      ultName: '烟影迷踪', castFx: 'purple_slash', hitFx: 'purple_smoke', ultFx: 'purple_smoke', projFx: 'purple_slash',
      frames: {
        idle: HF('hero3_yezhi', 'base', [0]),
        run: HF('hero3_yezhi', 'run', [0, 1, 2, 3]),   // T-R1 新跑动帧：96×64 统一画布、原生朝右、脚底贴底边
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
      skillName: '光子瞬移', skillHint: 'J 普攻，K 光子瞬移，L 时间凝滞（定身）', skillNote: '瞬移 190px + 前方 280px 光子爆裂',
      ultName: '时间凝滞', castFx: 'ring_photon', hitFx: 'vortex_photon', ultFx: 'vortex_photon', projFx: 'sparks_photon',
      frames: {
        idle: HF('hero4_liangzi', 'base', [0]),
        run: HF('hero4_liangzi', 'run', [0, 1, 2, 3]),   // T-R1 新跑动帧：96×64 统一画布、原生朝右、脚底贴底边
        jump: HF('hero4_liangzi', 'jump', [0, 1, 2, 3, 4]),
        roll: HF('hero4_liangzi', 'roll', [0, 1, 2, 3, 4]),
        attack: HF('hero4_liangzi', 'cast', [0, 2, 3]),
        skill: HF('hero4_liangzi', 'cast', [1, 3, 4]),
        ult: HF('hero4_liangzi', 'cast', [4, 5]),
        dead: HF('hero4_liangzi', 'base', [5])
      }
    },
    // 第 5 英雄：工坊 400 金币解锁（C2）；复用 hero3_yezhi 的像素帧（不新增素材），换色换数值
    {
      id: 'ling', dir: 'hero3_yezhi', name: '零·影', title: '星刃', color: '#ff6fd8', color2: '#ffe0f7',
      mode: 'dash', dashDist: 170, reach: 250, invuln: 1.0, skillCd: 5.5, skillDmg: 15, ultDmg: 32, stun: 0.8, stunName: '星震',
      skillName: '星刃突袭', skillHint: 'J 普攻，K 星刃突袭，L 星陨斩', skillNote: '突进 170px 斩击 + 清弹幕（工坊解锁）',
      ultName: '星陨斩', castFx: 'purple_slash', hitFx: 'purple_smoke', ultFx: 'purple_slash', projFx: 'purple_slash',
      frames: {
        idle: HF('hero3_yezhi', 'base', [0]),
        run: HF('hero3_yezhi', 'run', [0, 1, 2, 3]),   // T-R1 新跑动帧：96×64 统一画布、原生朝右、脚底贴底边
        jump: HF('hero3_yezhi', 'jump', [0, 1, 2, 3, 4]),
        roll: HF('hero3_yezhi', 'roll', [0, 1, 2, 3, 4]),
        attack: HF('hero3_yezhi', 'cast', [0, 2, 3]),
        skill: HF('hero3_yezhi', 'cast', [1, 3, 4]),
        ult: HF('hero3_yezhi', 'cast', [4, 5]),
        dead: HF('hero3_yezhi', 'base', [5])
      }
    },
    // 第 6 英雄：雷戈（豆包《雷霆斧战士》素材包，tools/bake_leige.py 烘焙）——默认可用（免费，无需工坊解锁）
    // 专属机制（mode 'axe'）：K 回旋雷斧（掷出往返、命中/清弹幕）→ 进入 5s「雷力状态」：普攻 J 改为远程雷电（bolt 帧 + beam 光束）；
    //   L 雷霆审判：雷暴 + 范围伤害 + 感电眩晕（Boss 眩晕 + 小怪硬直，头顶眩晕特效）；
    //   空中 J 下雷：dive 帧 + 地面冲击波（雷力状态空手用 divebare 帧）；阵亡播 hurt 4 帧。
    {
      id: 'leige', dir: 'hero6_leige', name: '雷戈', title: '雷霆斧', color: '#7fe8ff', color2: '#ffe27a',
      mode: 'axe', dashDist: 0, reach: 300, invuln: 0.8, skillCd: 6.5, skillDmg: 14, ultDmg: 34, stun: 2.2, stunName: '感电',
      thunderDur: 5.0, boltDmg: 12, boltReach: 320,
      skillName: '回旋雷斧', skillHint: 'J 普攻，K 回旋雷斧（雷力状态），L 雷霆审判（感电）', skillNote: '飞斧往返+雷力5s·普攻变雷击',
      ultName: '雷霆审判', castFx: 'sparks_gold', hitFx: 'impact_burst', ultFx: 'ring_white', projFx: 'sparks_gold',
      portrait: 'sprites/heroes/hero6_leige/base/portrait.png',
      fx: {
        axe: HFX('hero6_leige', 'axe', 8), aura: HFX('hero6_leige', 'aura', 6), storm: HFX('hero6_leige', 'storm', 6),
        stun: HFX('hero6_leige', 'stun', 6), shock: HFX('hero6_leige', 'shock', 6), beam: HFX('hero6_leige', 'beam', 6),
        icon: HFX('hero6_leige', 'icon', 4)
      },
      // 全部非 run 帧原生朝左（烘焙时镜像）；run 原生朝右；idle 6 帧呼吸循环、dead 4 帧倒地演出
      frames: {
        idle: HF('hero6_leige', 'base', [0, 1, 2, 3, 4, 5]),
        run: HF('hero6_leige', 'run', [0, 1, 2, 3, 4, 5, 6, 7]),
        jump: HF('hero6_leige', 'jump', [0, 1, 2, 3, 4]),
        roll: HF('hero6_leige', 'dive', [0, 1, 2, 3, 4]),
        attack: HF('hero6_leige', 'attack', [0, 1, 2, 3, 4, 5]),
        skill: HF('hero6_leige', 'skill', [0, 1, 2, 3, 4, 5]),
        ult: HF('hero6_leige', 'ult', [0, 1, 2, 3, 4, 5, 6, 7]),
        dead: HF('hero6_leige', 'hurt', [0, 1, 2, 3]),
        bolt: HF('hero6_leige', 'bolt', [0, 1, 2, 3, 4, 5]),
        dive: HF('hero6_leige', 'dive', [0, 1, 2, 3, 4, 5]),
        divebare: HF('hero6_leige', 'divebare', [0, 1, 2, 3, 4, 5])
      }
    }
  ];
  // 解锁判定：前 4 位 + 第 6 位雷戈默认可用（免费）；只有第 5 位零·影需工坊解锁（hero5）
  function heroUnlocked(i) {
    var h = HERO_LIST[i]; if (!h) return false;
    var m = G.meta || {};
    return h.id === 'ling' ? !!m.hero5 : true;
  }
  function unlockedHeroCount() { var n = 0; for (var i = 0; i < HERO_LIST.length; i++) if (heroUnlocked(i)) n++; return n; }
  function heroById(id) { for (var i = 0; i < HERO_LIST.length; i++) if (HERO_LIST[i].id === id) return HERO_LIST[i]; return null; }

  // ==================== 数据：地图（旧 3 张废墟图 + 新 6 张末世废土图 = 9 张；每张 6 区 + 开关门跨区 + 专属地形）====================
  // 区域结构：入口(安全) → [开关门] → 战斗区1 → [开关门] → 战斗区2 → 休息房 → [开关门] → 战斗区3 → Boss 房
  // 平台（单向，可从下方穿过、S+跳 下穿）只在 Boss 房（x < BOSS_AWAKE_X）之前，不干扰 Boss 战走位。
  // 机关门：lever 的 gate 字段 = 门在 objects 里按出现顺序的下标（0/1/2）。
  // pstyle 平台外观：concrete 水泥楼板 / bridge 桥板 / wood 木桥 / slab 沥青路板 / girder 钢梁 / cap 菌盖 / ice 冰台 / rock 砂岩 / tile 站台砖
  // gstyle 地面外观：grass 草皮土（旧 3 图）/ asphalt 沥青路 / metal 钢板 / moss 苔泥 / ice 冰层 / sand 沙层 / tile 地砖
  // 注：objects 里不放 barrel（炸药桶：跑酷版遗留，已全部删除）；crate 木箱可打碎掉金币。
  function Z(name, x0, x1, mobs) { return { name: name, x0: x0, x1: x1, mobs: mobs || [] }; }
  var MAP_LIST = [
    // ===== 旧 3 张（保留：坍塌都市主干道 / 断裂高架 / 城郊残村断桥）=====
    { id: 'map1', key: 'maps/map1_ruin_city_px.webp', name: '坍塌都市主干道', sub: '废墟 · 主干道', boss: 'magma', bossName: '熔岩巨灵', accent: '#ffb347', theme: 'ruincity', pstyle: 'concrete', gstyle: 'grass',
      weather: { type: 'rain', name: '暴雨', wind: 150, dark: 0.22 },
      tint: ['rgba(30,40,62,0.44)', 'rgba(60,84,110,0.12)', 'rgba(10,14,24,0.52)'], fog: 'rgba(70,95,140,0.22)',
      mobs: ['drone', 'wolf', 'golem', 'drone', 'wolf'],
      zones: [Z('入口街区', 0, 400), Z('坍塌大道', 400, 800, ['drone', 'wolf']), Z('残骸高架', 800, 1200, ['golem', 'wolf']), Z('补给站', 1200, 1500), Z('熔炉前街', 1500, 1800, ['drone']), Z('熔炉深处', 1800, 2900)],
      platforms: [{ x: 80, y: 456, w: 130 }, { x: 200, y: 386, w: 110 }, { x: 490, y: 448, w: 140 }, { x: 600, y: 372, w: 120 }, { x: 640, y: 300, w: 90 }, { x: 900, y: 452, w: 120 }, { x: 1010, y: 384, w: 140 }, { x: 1150, y: 320, w: 100 }, { x: 1210, y: 448, w: 120 }, { x: 1360, y: 372, w: 100 }, { x: 1600, y: 434, w: 130 }, { x: 1700, y: 352, w: 90 }],
      objects: [
        { kind: 'lever', x: 350, gate: 0 }, { kind: 'gate', x: 400, y: 436, h: 170 },
        { kind: 'crate', x: 520 }, { kind: 'crate', x: 620 },
        { kind: 'lever', x: 750, gate: 1 }, { kind: 'gate', x: 800, y: 436, h: 170 },
        { kind: 'crate', x: 930 }, { kind: 'spring', x: 1270 }, { kind: 'chest', x: 1320, y: 448 },
        { kind: 'lever', x: 1450, gate: 2 }, { kind: 'gate', x: 1500, y: 436, h: 170 },
        { kind: 'chest', x: 1620, y: 434 }
      ]
    },
    { id: 'map2', key: 'maps/map2_ruin_overpass_px.webp', name: '断裂高架', sub: '废墟 · 高架桥', boss: 'void', bossName: '虚空吞噬者', accent: '#b98bff', theme: 'overpass', pstyle: 'bridge', gstyle: 'grass',
      weather: { type: 'snow', name: '风雪', wind: 70, dark: 0.10 },
      tint: ['rgba(40,58,78,0.44)', 'rgba(80,110,130,0.12)', 'rgba(14,22,32,0.52)'], fog: 'rgba(120,150,180,0.22)',
      mobs: ['drone', 'drone', 'cultist', 'cultist', 'wolf'],
      zones: [Z('高架入口', 0, 400), Z('断桥残段', 400, 800, ['drone', 'cultist']), Z('悬空桥面', 800, 1200, ['cultist', 'wolf']), Z('桥墩避风处', 1200, 1500), Z('虚空裂口', 1500, 1800, ['drone']), Z('裂隙深处', 1800, 2900)],
      platforms: [{ x: 100, y: 470, w: 160 }, { x: 280, y: 400, w: 110 }, { x: 480, y: 440, w: 160 }, { x: 480, y: 330, w: 120 }, { x: 640, y: 470, w: 90 }, { x: 640, y: 360, w: 90 }, { x: 880, y: 450, w: 150 }, { x: 880, y: 340, w: 140 }, { x: 1050, y: 440, w: 120 }, { x: 1210, y: 470, w: 150 }, { x: 1290, y: 350, w: 130 }, { x: 1600, y: 440, w: 170 }, { x: 1650, y: 330, w: 130 }],
      objects: [
        { kind: 'lever', x: 350, gate: 0 }, { kind: 'gate', x: 400, y: 436, h: 170 },
        { kind: 'crate', x: 500 }, { kind: 'crate', x: 660 },
        { kind: 'lever', x: 750, gate: 1 }, { kind: 'gate', x: 800, y: 436, h: 170 },
        { kind: 'crate', x: 910 }, { kind: 'spring', x: 1290 }, { kind: 'chest', x: 1230, y: 470 },
        { kind: 'lever', x: 1450, gate: 2 }, { kind: 'gate', x: 1500, y: 436, h: 170 },
        { kind: 'chest', x: 1690, y: 330 }
      ]
    },
    { id: 'map3', key: 'maps/map3_ruin_village_px.webp', name: '城郊残村断桥', sub: '废墟 · 残村', boss: 'random', bossName: '随机首领', accent: '#e8c48a', theme: 'village', pstyle: 'wood', gstyle: 'grass',
      weather: { type: 'storm', name: '雷暴', wind: 190, dark: 0.26 },
      tint: ['rgba(38,34,26,0.46)', 'rgba(74,62,42,0.12)', 'rgba(14,12,8,0.54)'], fog: 'rgba(120,100,70,0.22)',
      mobs: ['drone', 'cultist', 'wolf', 'golem'],
      zones: [Z('村口土路', 0, 400), Z('残屋之间', 400, 800, ['drone', 'cultist']), Z('断桥桥头', 800, 1200, ['wolf', 'golem']), Z('村屋歇脚', 1200, 1500), Z('雷云桥下', 1500, 1800, ['cultist']), Z('残村尽头', 1800, 2900)],
      platforms: [{ x: 120, y: 462, w: 110 }, { x: 250, y: 402, w: 100 }, { x: 490, y: 456, w: 110 }, { x: 620, y: 390, w: 110 }, { x: 640, y: 320, w: 80 }, { x: 900, y: 448, w: 100 }, { x: 1010, y: 390, w: 120 }, { x: 1130, y: 320, w: 90 }, { x: 1250, y: 455, w: 110 }, { x: 1330, y: 385, w: 110 }, { x: 1610, y: 440, w: 100 }, { x: 1700, y: 370, w: 90 }],
      objects: [
        { kind: 'lever', x: 350, gate: 0 }, { kind: 'gate', x: 400, y: 436, h: 170 },
        { kind: 'crate', x: 510 }, { kind: 'crate', x: 640 },
        { kind: 'lever', x: 750, gate: 1 }, { kind: 'gate', x: 800, y: 436, h: 170 },
        { kind: 'crate', x: 920 }, { kind: 'spring', x: 1300 }, { kind: 'chest', x: 1270, y: 455 },
        { kind: 'lever', x: 1450, gate: 2 }, { kind: 'gate', x: 1500, y: 436, h: 170 },
        { kind: 'chest', x: 1640, y: 440 }
      ]
    },
    // ===== 新 6 张（末世废土：每张专属 pstyle / gstyle / 平台布局）=====
    { id: 'w1', key: 'maps/w1_highway.webp', name: '废土公路', sub: '锈蚀黄昏 · 废车坟场', boss: 'scorpion', bossName: '沙暴巨蝎·锈钳', accent: '#ff9a3d', theme: 'highway', pstyle: 'slab', gstyle: 'asphalt',
      weather: { type: 'none', name: '', wind: 60, dark: 0 },
      tint: ['rgba(52,36,18,0.5)', 'rgba(92,58,28,0.14)', 'rgba(24,13,7,0.58)'], fog: 'rgba(150,100,60,0.25)',
      mobs: ['hyena'],
      zones: [Z('入口公路', 0, 400), Z('废车坟场', 400, 800, ['hyena']), Z('断桥峡谷', 800, 1200, ['hyena', 'hyena']), Z('补给营地', 1200, 1500), Z('沙暴前线', 1500, 1800, ['hyena', 'hyena']), Z('巨蝎巢穴', 1800, 2900)],
      platforms: [{ x: 80, y: 470, w: 170 }, { x: 270, y: 420, w: 120 }, { x: 480, y: 468, w: 170 }, { x: 560, y: 396, w: 110 }, { x: 640, y: 330, w: 90 }, { x: 880, y: 456, w: 160 }, { x: 960, y: 384, w: 110 }, { x: 1050, y: 316, w: 90 }, { x: 1210, y: 462, w: 150 }, { x: 1360, y: 400, w: 130 }, { x: 1600, y: 446, w: 140 }, { x: 1700, y: 376, w: 90 }],
      objects: [
        { kind: 'lever', x: 350, gate: 0 }, { kind: 'gate', x: 400, y: 436, h: 170 },
        { kind: 'crate', x: 560 }, { kind: 'crate', x: 620 },
        { kind: 'lever', x: 750, gate: 1 }, { kind: 'gate', x: 800, y: 436, h: 170 },
        { kind: 'crate', x: 930 }, { kind: 'spring', x: 1250 }, { kind: 'chest', x: 1280, y: 462 },
        { kind: 'lever', x: 1450, gate: 2 }, { kind: 'gate', x: 1500, y: 436, h: 170 },
        { kind: 'chest', x: 1640, y: 446 }
      ]
    },
    { id: 'w2', key: 'maps/w2_industrial.webp', name: '工业废墟', sub: '炼钢炉 · 烟囱管廊', boss: 'titan', bossName: '熔炉泰坦·炉心', accent: '#ff6a3d', theme: 'industrial', pstyle: 'girder', gstyle: 'metal',
      weather: { type: 'storm', name: '雷暴', wind: 140, dark: 0.16 },
      tint: ['rgba(40,30,24,0.55)', 'rgba(80,50,32,0.16)', 'rgba(16,12,10,0.6)'], fog: 'rgba(120,70,50,0.25)',
      mobs: ['crab'],
      zones: [Z('厂区大门', 0, 400), Z('熔渣车间', 400, 800, ['crab']), Z('烟囱管廊', 800, 1200, ['crab', 'crab']), Z('检修站', 1200, 1500), Z('炉前平台', 1500, 1800, ['crab', 'crab']), Z('熔炉核心', 1800, 2900)],
      platforms: [{ x: 90, y: 440, w: 150 }, { x: 250, y: 360, w: 130 }, { x: 480, y: 452, w: 150 }, { x: 480, y: 350, w: 140 }, { x: 630, y: 430, w: 100 }, { x: 630, y: 330, w: 100 }, { x: 890, y: 420, w: 170 }, { x: 890, y: 310, w: 140 }, { x: 1080, y: 440, w: 120 }, { x: 1210, y: 450, w: 140 }, { x: 1310, y: 340, w: 130 }, { x: 1600, y: 420, w: 160 }, { x: 1650, y: 310, w: 120 }],
      objects: [
        { kind: 'lever', x: 350, gate: 0 }, { kind: 'gate', x: 400, y: 436, h: 170 },
        { kind: 'crate', x: 520 }, { kind: 'crate', x: 700 },
        { kind: 'lever', x: 750, gate: 1 }, { kind: 'gate', x: 800, y: 436, h: 170 },
        { kind: 'crate', x: 920 }, { kind: 'spring', x: 1250 }, { kind: 'chest', x: 1230, y: 450 },
        { kind: 'lever', x: 1450, gate: 2 }, { kind: 'gate', x: 1500, y: 436, h: 170 },
        { kind: 'chest', x: 1630, y: 420 }
      ]
    },
    { id: 'w3', key: 'maps/w3_toxic.webp', name: '生化毒沼', sub: '荧光沼泽 · 蘑菇林', boss: 'toad', bossName: '毒沼蟾王·孢母', accent: '#8fe04a', theme: 'toxic', pstyle: 'cap', gstyle: 'moss',
      weather: { type: 'none', name: '', wind: 40, dark: 0 },
      tint: ['rgba(22,42,28,0.5)', 'rgba(30,60,36,0.14)', 'rgba(7,18,11,0.58)'], fog: 'rgba(60,110,50,0.22)',
      mobs: ['toadlet'],
      zones: [Z('沼泽边缘', 0, 400), Z('毒雾水洼', 400, 800, ['toadlet']), Z('蘑菇林', 800, 1200, ['toadlet', 'toadlet']), Z('安全浮岛', 1200, 1500), Z('毒渠上游', 1500, 1800, ['toadlet', 'toadlet']), Z('孢母巢穴', 1800, 2900)],
      platforms: [{ x: 90, y: 470, w: 90 }, { x: 240, y: 414, w: 90 }, { x: 490, y: 458, w: 90 }, { x: 620, y: 400, w: 90 }, { x: 660, y: 332, w: 70 }, { x: 900, y: 462, w: 90 }, { x: 1010, y: 404, w: 90 }, { x: 1100, y: 336, w: 80 }, { x: 1220, y: 462, w: 100 }, { x: 1350, y: 404, w: 90 }, { x: 1610, y: 448, w: 90 }, { x: 1690, y: 380, w: 80 }],
      objects: [
        { kind: 'lever', x: 350, gate: 0 }, { kind: 'gate', x: 400, y: 436, h: 170 },
        { kind: 'crate', x: 500 }, { kind: 'crate', x: 680 },
        { kind: 'lever', x: 750, gate: 1 }, { kind: 'gate', x: 800, y: 436, h: 170 },
        { kind: 'crate', x: 930 }, { kind: 'spring', x: 1250 }, { kind: 'chest', x: 1250, y: 462 },
        { kind: 'lever', x: 1450, gate: 2 }, { kind: 'gate', x: 1500, y: 436, h: 170 },
        { kind: 'chest', x: 1640, y: 448 }
      ]
    },
    { id: 'w4', key: 'maps/w4_frozen.webp', name: '核冬雪原', sub: '冰封街区 · 雪崩坡', boss: 'colossus', bossName: '霜核巨像·凛冬', accent: '#9fd8ff', theme: 'frozen', pstyle: 'ice', gstyle: 'ice',
      weather: { type: 'snow', name: '风雪', wind: 70, dark: 0.08 },
      tint: ['rgba(46,70,100,0.5)', 'rgba(84,106,138,0.14)', 'rgba(18,28,46,0.56)'], fog: 'rgba(130,160,200,0.2)',
      mobs: ['hedgehog'],
      zones: [Z('雪原边缘', 0, 400), Z('冰封街区', 400, 800, ['hedgehog']), Z('冰裂湖面', 800, 1200, ['hedgehog', 'hedgehog']), Z('避风屋', 1200, 1500), Z('雪崩坡', 1500, 1800, ['hedgehog', 'hedgehog']), Z('霜核核心', 1800, 2900)],
      platforms: [{ x: 80, y: 470, w: 180 }, { x: 250, y: 350, w: 70 }, { x: 480, y: 430, w: 170 }, { x: 530, y: 350, w: 130 }, { x: 880, y: 450, w: 190 }, { x: 1000, y: 360, w: 150 }, { x: 1150, y: 300, w: 80 }, { x: 1190, y: 462, w: 150 }, { x: 1300, y: 380, w: 120 }, { x: 1340, y: 300, w: 80 }, { x: 1590, y: 450, w: 190 }, { x: 1620, y: 360, w: 130 }],
      objects: [
        { kind: 'lever', x: 350, gate: 0 }, { kind: 'gate', x: 400, y: 436, h: 170 },
        { kind: 'crate', x: 540 }, { kind: 'crate', x: 700 },
        { kind: 'lever', x: 750, gate: 1 }, { kind: 'gate', x: 800, y: 436, h: 170 },
        { kind: 'crate', x: 940 }, { kind: 'spring', x: 1240 }, { kind: 'chest', x: 1240, y: 462 },
        { kind: 'lever', x: 1450, gate: 2 }, { kind: 'gate', x: 1500, y: 436, h: 170 },
        { kind: 'chest', x: 1650, y: 450 }
      ]
    },
    { id: 'w5', key: 'maps/w5_dunes.webp', name: '沙海遗迹', sub: '沙吞摩天楼 · 巨兽骨谷', boss: 'worm', bossName: '沙海巨虫·噬沙', accent: '#e8c07a', theme: 'dunes', pstyle: 'rock', gstyle: 'sand',
      weather: { type: 'none', name: '', wind: 110, dark: 0 },
      tint: ['rgba(66,50,28,0.5)', 'rgba(116,88,44,0.14)', 'rgba(28,18,9,0.58)'], fog: 'rgba(170,120,60,0.22)',
      mobs: ['hermit'],
      zones: [Z('沙丘入口', 0, 400), Z('沉船遗迹', 400, 800, ['hermit']), Z('巨骨沙谷', 800, 1200, ['hermit', 'hermit']), Z('绿洲残泉', 1200, 1500), Z('流沙坡', 1500, 1800, ['hermit', 'hermit']), Z('虫巢深渊', 1800, 2900)],
      platforms: [{ x: 80, y: 470, w: 160 }, { x: 260, y: 410, w: 130 }, { x: 480, y: 460, w: 150 }, { x: 640, y: 400, w: 90 }, { x: 640, y: 310, w: 80 }, { x: 880, y: 462, w: 150 }, { x: 970, y: 392, w: 120 }, { x: 1040, y: 320, w: 100 }, { x: 1210, y: 452, w: 140 }, { x: 1340, y: 382, w: 120 }, { x: 1610, y: 440, w: 120 }, { x: 1650, y: 350, w: 110 }],
      objects: [
        { kind: 'lever', x: 350, gate: 0 }, { kind: 'gate', x: 400, y: 436, h: 170 },
        { kind: 'crate', x: 500 }, { kind: 'crate', x: 700 },
        { kind: 'lever', x: 750, gate: 1 }, { kind: 'gate', x: 800, y: 436, h: 170 },
        { kind: 'crate', x: 920 }, { kind: 'spring', x: 1250 }, { kind: 'chest', x: 1240, y: 452 },
        { kind: 'lever', x: 1450, gate: 2 }, { kind: 'gate', x: 1500, y: 436, h: 170 },
        { kind: 'chest', x: 1650, y: 440 }
      ]
    },
    { id: 'w6', key: 'maps/w6_metro.webp', name: '地铁暗窟', sub: '塌方隧道 · 青绿菌光', boss: 'spider', bossName: '地铁蛛后·轨蛛', accent: '#b07cff', theme: 'metro', pstyle: 'tile', gstyle: 'tile',
      weather: { type: 'none', name: '', wind: 30, dark: 0 },
      tint: ['rgba(14,24,28,0.55)', 'rgba(20,36,40,0.16)', 'rgba(4,9,11,0.62)'], fog: 'rgba(20,40,45,0.3)',
      mobs: ['rat'],
      zones: [Z('站台入口', 0, 400), Z('轨道车厢', 400, 800, ['rat']), Z('塌方隧道', 800, 1200, ['rat', 'rat']), Z('维修间', 1200, 1500), Z('灯灭隧道', 1500, 1800, ['rat', 'rat']), Z('蛛后巢穴', 1800, 2900)],
      platforms: [{ x: 100, y: 462, w: 180 }, { x: 290, y: 392, w: 100 }, { x: 480, y: 452, w: 160 }, { x: 600, y: 382, w: 130 }, { x: 660, y: 300, w: 70 }, { x: 890, y: 460, w: 170 }, { x: 1040, y: 390, w: 120 }, { x: 1100, y: 318, w: 90 }, { x: 1210, y: 462, w: 170 }, { x: 1360, y: 392, w: 120 }, { x: 1600, y: 452, w: 160 }, { x: 1690, y: 382, w: 100 }],
      objects: [
        { kind: 'lever', x: 350, gate: 0 }, { kind: 'gate', x: 400, y: 436, h: 170 },
        { kind: 'crate', x: 520 }, { kind: 'crate', x: 640 },
        { kind: 'lever', x: 750, gate: 1 }, { kind: 'gate', x: 800, y: 436, h: 170 },
        { kind: 'crate', x: 920 }, { kind: 'spring', x: 1240 }, { kind: 'chest', x: 1250, y: 462 },
        { kind: 'lever', x: 1450, gate: 2 }, { kind: 'gate', x: 1500, y: 436, h: 170 },
        { kind: 'chest', x: 1640, y: 452 }
      ]
    }
  ];

  // ==================== 数据：Boss（8 只 Boss，帧：f01~f07 = 待机/前摇/普攻A/普攻B/技能A/技能B/大招）====================
  function BF7(i) {
    return {
      idle: [WBF(i, 1)], windup: [WBF(i, 2)],
      slam: WBF(i, 3), slam2: WBF(i, 4), skillA: WBF(i, 5), skillB: WBF(i, 6),
      hurt: WBF(i, 1), rise: WBF(i, 2), enrage: WBF(i, 7), burst: WBF(i, 7)
    };
  }
  // 每种招式对应的出手帧（cast 状态画这个帧）：陨石/冲击波用普攻A，召唤用普攻B，弹幕用技能A，弧斩用技能B
  var BCAST = { meteor: 'slam', wave: 'slam', summon: 'slam2', barrage: 'skillA', sweep: 'skillB', shield: 'windup' };

  // ==================== Boss 专属技能表（8 只 Boss）====================
  // frame：出招时显示的关键帧槽（BF7）：slam=f03 普攻A / slam2=f04 普攻B / skillA=f05 技能A / skillB=f06 技能B / enrage=f07 大招
  // kind（出招形态）：
  //   breath  横向吐息（贴地光焰带，跳过去或跑出射程）
  //   orbs    水平专属弹幕（火球 / 毒液球 / 酸液球）
  //   lob     抛物线弹（落地炸开，落地后留一滩区域）
  //   spikes  地刺（预警后从地里钻出，垂直伤害，翻滚无效）
  //   pool    地面区域（毒雾 / 冻雾 / 蛛网 / 流沙漩涡：持续掉血或减速/吸引）
  //   tornado 贴地滚动的沙卷风
  //   meteor  落石雨（预警圈 + 落点爆炸，带主题配色；poolStyle 可让落点留池）
  //   wave    贴地冲击波（主题配色）
  //   stomp   踏地双向震波
  //   rift    裂隙先牵引地面角色，再向上爆发
  //   summon  召唤本图小怪
  // pick：far = 玩家远时更爱出 / near = 玩家近时更爱出 / any = 不挑距离
  var BOSS_SKILLS = {
    // 坍塌都市：依次升起的熔岩柱迫使玩家换位，投弹封路，近身踏地可跳过。
    mg_fault: { name: '熔脉破地!', frame: 'slam', kind: 'spikes', style: 'lava', n: 4, w: 86, spread: 74, hgt: 126, delay: .7, stagger: .16, pick: 'near', sfx: 'tele_meteor' },
    mg_lob: { name: '熔核投掷!', frame: 'skillB', kind: 'lob', orb: 'fire', n: 2, spread: 140, T: 1.12, pool: { style: 'lava', w: 112, dur: 1.65 }, pick: 'far', sfx: 'tele_meteor' },
    mg_guard: { name: '唤醒岩卫!', frame: 'slam2', kind: 'summon', mob: 'golem', n: 1, pick: 'far', sfx: 'tele_summon' },
    mg_quake: { name: '地核震荡!', frame: 'skillA', kind: 'stomp', style: 'lava', spd: 460, pick: 'near', sfx: 'tele_wave' },
    mg_eruption: { name: '火山崩落!', frame: 'enrage', kind: 'meteor', style: 'lava', offs: [-185, 0, 185], poolStyle: 'lava', poolW: 100, poolDur: 1.6, pick: 'any', sfx: 'tele_meteor' },
    // 断裂高架：眼球开合对应弹道；裂隙延迟坍缩，保留撤离窗口。
    vo_rift: { name: '重力裂隙!', frame: 'slam', kind: 'rift', style: 'void', w: 208, delay: .9, pick: 'near', sfx: 'tele_wave' },
    vo_gaze: { name: '凝视脉冲!', frame: 'skillA', kind: 'orbs', orb: 'void', ys: [-48,-155], n: 2, spd: 390, wob: 21, pick: 'far', sfx: 'tele_barrage' },
    vo_call: { name: '裂界祭仪!', frame: 'slam2', kind: 'summon', mob: 'cultist', n: 1, pick: 'any', sfx: 'tele_summon' },
    vo_edge: { name: '幽影刃!', frame: 'skillB', kind: 'wave', style: 'void', spd: 535, pick: 'near', sfx: 'tele_wave' },
    vo_eclipse: { name: '双星坍缩!', frame: 'enrage', kind: 'rift', style: 'void', w: 176, delay: .95, twin: true, pick: 'any', sfx: 'tele_meteor' },

    // —— 1 沙暴巨蝎·锈钳（废土公路）：沙 + 余烬 ——
    sc_spikes:  { name: '尾刺破地!', frame: 'slam', kind: 'spikes', style: 'sand', n: 4, w: 56, spread: 80, hgt: 96, delay: 0.72, pick: 'near', sfx: 'tele_meteor' },
    sc_breath:  { name: '沙炎吐息!', frame: 'skillA', kind: 'breath', style: 'fire', mouth: [244,196,526], len: 580, h: 108, dur: 0.95, cast: 0.95, pick: 'far', sfx: 'tele_barrage' },
    sc_tornado: { name: '沙暴旋风!', frame: 'skillB', kind: 'tornado', style: 'sand', n: 2, spd: 300, dur: 2.5, h: 170, pick: 'any', sfx: 'tele_wave' },
    sc_storm:   { name: '沙暴崩裂!', frame: 'enrage', kind: 'meteor', style: 'sand', offs: [-210, -105, 0, 105, 210], pick: 'far', sfx: 'tele_meteor' },
    sc_summon:  { name: '唤沙豺!', frame: 'slam2', kind: 'summon', mob: 'hyena', n: 2, pick: 'far', sfx: 'tele_summon' },

    // —— 2 熔炉泰坦·炉心（工业废墟）：火 + 熔核 ——
    ti_slam:    { name: '熔炉震击!', frame: 'slam', kind: 'wave', style: 'fire', spd: 520, pick: 'near', sfx: 'tele_wave' },
    ti_breath:  { name: '熔炉烈焰!', frame: 'skillA', kind: 'breath', style: 'fire', mouth: [202,161,523], len: 620, h: 122, dur: 1.0, cast: 1.0, pick: 'far', sfx: 'tele_barrage' },
    ti_fireball:{ name: '熔火弹幕!', frame: 'skillB', kind: 'orbs', orb: 'fire', ys: [-70, -130, -190], n: 3, spd: 430, pick: 'far', sfx: 'tele_barrage' },
    ti_overload:{ name: '熔炉过载!', frame: 'enrage', kind: 'meteor', style: 'fire', offs: [-230, -140, -50, 40, 130, 220], poolStyle: 'lava', poolDur: 2.4, pick: 'far', sfx: 'tele_meteor' },
    ti_summon:  { name: '召唤爬行者!', frame: 'slam2', kind: 'summon', mob: 'crab', n: 2, pick: 'far', sfx: 'tele_summon' },

    // —— 3 毒沼蟾王·孢母（生化毒沼）：毒 ——
    to_tongue:  { name: '长舌横扫!', frame: 'slam', kind: 'wave', style: 'toxic', spd: 620, pick: 'near', sfx: 'tele_sweep' },
    to_poison:  { name: '毒液弹幕!', frame: 'skillA', kind: 'orbs', orb: 'poison', ys: [-64, -112, -160], n: 3, spd: 410, wob: 30, pick: 'far', sfx: 'tele_barrage' },
    to_miasma:  { name: '瘴气毒雾!', frame: 'skillB', kind: 'pool', style: 'poison', w: 220, dur: 4.0, tickIv: 0.7, pick: 'any', sfx: 'tele_wave' },
    to_spores:  { name: '红孢弹雨!', frame: 'enrage', kind: 'meteor', style: 'poison', offs: [-200, -100, 0, 100, 200], poolStyle: 'poison', poolW: 110, poolDur: 2.2, pick: 'far', sfx: 'tele_meteor' },
    to_stomp:   { name: '毒沼跃压!', frame: 'slam2', kind: 'stomp', style: 'toxic', spd: 500, pick: 'near', sfx: 'tele_wave' },
    to_summon:  { name: '唤毒蛙!', frame: 'slam2', kind: 'summon', mob: 'toadlet', n: 2, pick: 'far', sfx: 'tele_summon' },

    // —— 4 霜核巨像·凛冬（核冬雪原）：冰 ——
    co_punch:   { name: '重拳冰爆!', frame: 'slam', kind: 'stomp', style: 'ice', spd: 560, pick: 'near', sfx: 'tele_wave' },
    co_breath:  { name: '凛冬吐息!', frame: 'skillA', kind: 'breath', style: 'ice', mouth: [219,60,486], len: 600, h: 116, dur: 1.0, cast: 1.0, pick: 'far', sfx: 'tele_barrage' },
    co_mist:    { name: '霜雾冻结!', frame: 'skillB', kind: 'pool', style: 'ice', w: 230, dur: 3.4, tickIv: 0.9, pick: 'any', sfx: 'tele_wave' },
    co_icefall: { name: '冰刺丛生!', frame: 'enrage', kind: 'spikes', style: 'ice', n: 5, w: 58, spread: 100, hgt: 104, delay: 0.7, stagger: 0.08, pick: 'any', sfx: 'tele_meteor' },
    co_summon:  { name: '唤冰刺猬!', frame: 'slam2', kind: 'summon', mob: 'hedgehog', n: 2, pick: 'far', sfx: 'tele_summon' },

    // —— 5 沙海巨虫·噬沙（沙海遗迹）：沙 ——
    wo_charge:  { name: '破沙冲撞!', frame: 'slam', kind: 'wave', style: 'sand', spd: 560, pick: 'near', sfx: 'tele_wave' },
    wo_rock:    { name: '沙岩轰炸!', frame: 'skillA', kind: 'lob', orb: 'sand', n: 3, spread: 90, T: 1.05, pick: 'far', sfx: 'tele_meteor' },
    wo_eruption:{ name: '沙涌!', frame: 'skillB', kind: 'spikes', style: 'sand', n: 4, w: 64, spread: 88, hgt: 104, delay: 0.68, pick: 'near', sfx: 'tele_meteor' },
    wo_vortex:  { name: '流沙漩涡!', frame: 'enrage', kind: 'pool', style: 'vortex', w: 280, dur: 3.6, tickIv: 0.8, pull: 210, pick: 'any', sfx: 'tele_wave' },
    wo_summon:  { name: '唤寄居蟹!', frame: 'slam2', kind: 'summon', mob: 'hermit', n: 2, pick: 'far', sfx: 'tele_summon' },

    // —— 6 地铁蛛后·轨蛛（地铁暗窟）：酸毒 + 蛛丝 ——
    sp_legs:    { name: '蛛腿刺杀!', frame: 'slam', kind: 'spikes', style: 'web', n: 3, w: 52, spread: 74, hgt: 96, delay: 0.58, stagger: 0.05, pick: 'near', sfx: 'tele_meteor' },
    sp_acid:    { name: '腐酸弹幕!', frame: 'skillA', kind: 'orbs', orb: 'acid', ys: [-66, -116, -166], n: 3, spd: 440, wob: 26, pick: 'far', sfx: 'tele_barrage' },
    sp_web:     { name: '吐丝结网!', frame: 'skillB', kind: 'pool', style: 'web', w: 250, dur: 4.4, pick: 'any', sfx: 'tele_wave' },
    sp_net:     { name: '天罗地网!', frame: 'enrage', kind: 'lob', orb: 'web', n: 4, spread: 110, T: 1.15, pool: { style: 'web', w: 150, dur: 2.4 }, pick: 'far', sfx: 'tele_meteor' },
    sp_summon:  { name: '唤菌鼠!', frame: 'slam2', kind: 'summon', mob: 'rat', n: 2, pick: 'far', sfx: 'tele_summon' }
  };
  // 技能配色（CSS 前缀 + 粒子色 + 弹幕贴图名）：所有程序化特效（吐息/地刺/地池/旋风/震波/爆环）都按它上色
  var SKILL_PAL = {
    fire:   { a: 'rgba(255,238,160,', b: 'rgba(255,150,60,',  c: 'rgba(170,45,8,',   parts: '#ffb347', fx: 'fire_orb' },
    lava:   { a: 'rgba(255,230,140,', b: 'rgba(255,120,50,',  c: 'rgba(150,36,6,',   parts: '#ff8a3d', fx: 'fire_orb' },
    poison: { a: 'rgba(216,255,150,', b: 'rgba(126,214,74,',  c: 'rgba(26,82,18,',   parts: '#9ae04a', fx: 'poison_orb' },
    toxic:  { a: 'rgba(216,255,150,', b: 'rgba(126,214,74,',  c: 'rgba(26,82,18,',   parts: '#9ae04a', fx: 'poison_orb' },
    ice:    { a: 'rgba(236,250,255,', b: 'rgba(122,202,255,', c: 'rgba(26,74,132,',  parts: '#a8e4ff', fx: 'ice_orb' },
    sand:   { a: 'rgba(255,236,180,', b: 'rgba(220,170,90,',  c: 'rgba(104,66,20,',  parts: '#e0b060', fx: 'sand_orb' },
    acid:   { a: 'rgba(206,255,220,', b: 'rgba(84,232,150,',  c: 'rgba(16,86,58,',   parts: '#6ef0a0', fx: 'acid_orb' },
    web:    { a: 'rgba(244,236,255,', b: 'rgba(190,160,255,', c: 'rgba(76,46,128,',  parts: '#d9c6ff', fx: 'web_orb' },
    vortex: { a: 'rgba(255,236,180,', b: 'rgba(214,164,84,',  c: 'rgba(96,60,18,',   parts: '#e0b060', fx: 'sand_orb' },
    void:   { a: 'rgba(232,216,255,', b: 'rgba(176,124,255,', c: 'rgba(66,28,118,',  parts: '#c79bff', fx: 'void_orb' }
  };
  // 冲击波高度（判定用）：lava/fire 贴地矮波要跳、sweep 高斩、其余主题中高
  var WAVE_H = { lava: 46, fire: 46, sweep: 104, ice: 88, sand: 70, toxic: 64, void: 104 };
  var BOSS_DEFS = {
    scorpion: { id: 'scorpion', name: '沙暴巨蝎·锈钳', sub: '废土公路的沙暴之王', hp: 200, targetH: 320, bigW: 0, bigDx: 0, bigFlip: false, artRight: true, flatScale: true,
      color: '#ff9a3d', color2: '#ffd166', minion: 'hyena', waveKind: 'lava', orbCol: 'rgba(255,170,90,',
      frames: BF7(1),
      attacks: ['sc_spikes', 'sc_breath', 'sc_tornado', 'sc_summon'], attacksEnraged: ['sc_storm', 'sc_breath', 'sc_tornado', 'sc_spikes', 'sc_summon'],
      arena: { cols: ['#ff9a3d', '#ffd166', '#3a1a08'], platforms: [{ x: 1980, y: 434, w: 150 }, { x: 2340, y: 384, w: 150 }], fissures: [{ x: 2150, w: 170 }, { x: 2500, w: 160 }] }
    },
    titan: { id: 'titan', name: '熔炉泰坦·炉心', sub: '工业废墟的熔核暴君', hp: 230, targetH: 360, bigW: 0, bigDx: 0, bigFlip: false, artRight: true, flatScale: true,
      color: '#ff6a3d', color2: '#ffd166', minion: 'crab', waveKind: 'lava', orbCol: 'rgba(255,138,70,',
      frames: BF7(2),
      attacks: ['ti_slam', 'ti_fireball', 'ti_breath', 'ti_summon'], attacksEnraged: ['ti_overload', 'ti_breath', 'ti_fireball', 'ti_slam', 'ti_summon'],
      arena: { cols: ['#ff6a3d', '#ffd166', '#2e1008'], platforms: [{ x: 1996, y: 430, w: 150 }, { x: 2352, y: 382, w: 150 }], fissures: [{ x: 2160, w: 166 }, { x: 2520, w: 152 }] }
    },
    toad: { id: 'toad', name: '毒沼蟾王·孢母', sub: '生化毒沼的瘴气女王', hp: 180, targetH: 300, bigW: 0, bigDx: 0, bigFlip: false, artRight: true, flatScale: true,
      color: '#8fe04a', color2: '#d2ff9e', minion: 'toadlet', waveKind: 'sweep', orbCol: 'rgba(150,224,90,',
      frames: BF7(3),
      attacks: ['to_tongue', 'to_poison', 'to_miasma', 'to_summon'], attacksEnraged: ['to_spores', 'to_poison', 'to_miasma', 'to_tongue', 'to_stomp', 'to_summon'],
      arena: { cols: ['#8fe04a', '#d2ff9e', '#122c08'], platforms: [{ x: 1988, y: 438, w: 150 }, { x: 2336, y: 388, w: 150 }], fissures: [{ x: 2144, w: 172 }, { x: 2496, w: 158 }] }
    },
    colossus: { id: 'colossus', name: '霜核巨像·凛冬', sub: '核冬雪原的冰封巨像', hp: 240, targetH: 360, bigW: 0, bigDx: 0, bigFlip: false, artRight: true, flatScale: true,
      color: '#9fd8ff', color2: '#e6f6ff', minion: 'hedgehog', waveKind: 'sweep', orbCol: 'rgba(160,220,255,',
      frames: BF7(4),
      attacks: ['co_punch', 'co_breath', 'co_mist', 'co_summon'], attacksEnraged: ['co_icefall', 'co_breath', 'co_mist', 'co_punch', 'co_summon'],
      arena: { cols: ['#9fd8ff', '#e6f6ff', '#0e1e2c'], platforms: [{ x: 1992, y: 434, w: 150 }, { x: 2344, y: 384, w: 150 }], fissures: [{ x: 2152, w: 168 }, { x: 2504, w: 156 }] }
    },
    worm: { id: 'worm', name: '沙海巨虫·噬沙', sub: '沙海遗迹的深渊掘客', hp: 210, targetH: 320, bigW: 0, bigDx: 0, bigFlip: false, artRight: true, flatScale: true,
      color: '#e8c07a', color2: '#ffe8b0', minion: 'hermit', waveKind: 'lava', orbCol: 'rgba(232,192,122,',
      frames: BF7(5),
      attacks: ['wo_charge', 'wo_rock', 'wo_eruption', 'wo_summon'], attacksEnraged: ['wo_vortex', 'wo_rock', 'wo_eruption', 'wo_charge', 'wo_summon'],
      arena: { cols: ['#e8c07a', '#ffe8b0', '#2e220c'], platforms: [{ x: 1986, y: 436, w: 150 }, { x: 2340, y: 386, w: 150 }], fissures: [{ x: 2148, w: 170 }, { x: 2508, w: 154 }] }
    },
    spider: { id: 'spider', name: '地铁蛛后·轨蛛', sub: '地铁暗窟的丝网猎手', hp: 200, targetH: 320, bigW: 0, bigDx: 0, bigFlip: false, artRight: true, flatScale: true,
      color: '#b07cff', color2: '#e2ccff', minion: 'rat', waveKind: 'sweep', orbCol: 'rgba(176,124,255,',
      frames: BF7(6),
      attacks: ['sp_legs', 'sp_acid', 'sp_web', 'sp_summon'], attacksEnraged: ['sp_net', 'sp_acid', 'sp_web', 'sp_legs', 'sp_summon'],
      arena: { cols: ['#b07cff', '#e2ccff', '#1c0e34'], platforms: [{ x: 1990, y: 434, w: 150 }, { x: 2336, y: 380, w: 150 }], fissures: [{ x: 2146, w: 172 }, { x: 2502, w: 158 }] }
    },
    // ===== 都市与高架的七帧角色=====
    magma: { id: 'magma', name: '熔岩巨灵', sub: '地底熔岩的暴君', hp: 170, targetH: 320, artRight: true, flatScale: true, bigDx: 0,
      color: '#ff7a3c', color2: '#ffd166', minion: 'golem', waveKind: 'lava', orbCol: 'rgba(255,150,70,', orbKind: 'fire',
      frames: BF7('magma'),
      attacks: ['mg_fault', 'mg_lob', 'mg_guard', 'mg_quake'], attacksEnraged: ['mg_eruption', 'mg_fault', 'mg_lob', 'mg_quake'],
      arena: { theme: 'lava', cols: ['#ff7a3c', '#ffd166', '#3a1408'], platforms: [{ x: 1980, y: 436, w: 150 }, { x: 2340, y: 384, w: 150 }], fissures: [{ x: 2150, w: 170 }, { x: 2500, w: 160 }] }
    },
    void: { id: 'void', name: '虚空吞噬者', sub: '裂隙彼端的凝视者', hp: 190, targetH: 320, artRight: true, flatScale: true, bigDx: 0,
      color: '#b07cff', color2: '#e2ccff', minion: 'cultist', waveKind: 'sweep', orbCol: 'rgba(176,124,255,',
      frames: BF7('void'),
      attacks: ['vo_rift', 'vo_gaze', 'vo_call', 'vo_edge'], attacksEnraged: ['vo_eclipse', 'vo_rift', 'vo_gaze', 'vo_edge'],
      arena: { theme: 'void', cols: ['#b07cff', '#e2ccff', '#241040'], platforms: [{ x: 2010, y: 420, w: 140 }, { x: 2380, y: 392, w: 150 }], fissures: [{ x: 2200, w: 160 }, { x: 2560, w: 150 }] }
    }

  };
  var ATTACK_TITLE = {
    meteor: '陨石落石!', wave: '冲击波!', summon: '召唤小怪!',
    barrage: '弹幕压制!', sweep: '横扫斩击!', shield: '护盾!'
  };
  // 地面基线从 y=606 抬到地表线 y=505 之后：地图 / 竞技场里按旧基线写的绝对 y 统一上移 101，
  // 这样「平台离地高度、门高、宝箱高度」全部保持原来的相对关系，只是整张关卡跟着地表一起上移
  var GROUND_Y_SHIFT = 606 - GY;
  (function shiftGroundY() {
    function shiftArr(arr) { (arr || []).forEach(function (o) { if (o && o.y != null) o.y -= GROUND_Y_SHIFT; }); }
    MAP_LIST.forEach(function (m) { shiftArr(m.platforms); shiftArr(m.objects); });
    Object.keys(BOSS_DEFS).forEach(function (k) {
      var ar = BOSS_DEFS[k].arena; if (!ar) return;
      shiftArr(ar.platforms); shiftArr(ar.fissures);
    });
  })();

  // ==================== 数据：小怪（10 只小怪，帧：f01~f04 = 待机A/待机B/攻击A/攻击B）====================
  function MF4(i) { return { idle: [WMF(i, 1), WMF(i, 2)], attack: [WMF(i, 3), WMF(i, 4)], dead: [WMF(i, 1)] }; }
  var MOB_DEFS = {
    hyena:     { k: 0.72, hw: 30, hh: 24, cy: 24, fly: false, ai: 'charge', hp: 30, spd: 155, name: '锈爪沙豺', frames: MF4(1) },
    crab:      { k: 0.78, hw: 34, hh: 22, cy: 22, fly: false, ai: 'melee',  hp: 48, spd: 52,  name: '焦渣爬行者', frames: MF4(2) },
    toadlet:   { k: 0.70, hw: 24, hh: 22, cy: 22, fly: false, ai: 'ranged', hp: 24, spd: 55,  name: '毒囊蛙', frames: MF4(3), projCol: 'rgba(150,224,90,', orbKind: 'poison' },
    hedgehog:  { k: 0.70, hw: 28, hh: 18, cy: 18, fly: false, ai: 'charge', hp: 26, spd: 175, name: '冰棘刺猬', frames: MF4(4) },
    hermit:    { artRight: true, k: 0.78, hw: 32, hh: 20, cy: 20, fly: false, ai: 'melee',  hp: 46, spd: 46,  name: '沙壳寄居蟹', frames: MF4(5) },
    rat:       { k: 0.68, hw: 22, hh: 20, cy: 20, fly: false, ai: 'charge', hp: 22, spd: 165, name: '菌背巨鼠', frames: MF4(6) },
    // ===== 四帧小怪（机械蜂 / 冲锋铁狼 / 咒符浮士 / 岩甲投掷兵）=====
    // artRight：素材原生朝右（drawMobs 的默认约定是「素材朝左」）；atkArtRight：攻击帧与待机帧方向相反
    drone:   { k: 0.39, hw: 26, hh: 18, cy: 96, fly: true, ai: 'melee', hp: 18, spd: 85, name: '机械蜂', orbKind: 'fire', artRight: true, frames: MF4('drone') },
    wolf:    { k: 0.42, hw: 30, hh: 24, cy: 24, fly: false, ai: 'charge', hp: 28, spd: 130, name: '冲锋铁狼', artRight: true, frames: MF4('wolf') },
    cultist: { k: 0.58, hw: 20, hh: 30, cy: 84, fly: true, ai: 'ranged', hp: 20, spd: 60, name: '咒符浮士', artRight: true, orbKind: 'void', frames: MF4('cultist'), projCol: 'rgba(176,124,255,' },
    golem:   { k: 0.55, hw: 30, hh: 30, cy: 30, fly: false, ai: 'ranged', hp: 44, spd: 48, name: '岩甲投掷兵', artRight: true, orbKind: 'sand', frames: MF4('golem'), projCol: 'rgba(214,170,110,' }

  };

  var FX_NAMES = ['dust', 'ring_white', 'afterimage', 'hit_red', 'shield_blue', 'sparks_gold', 'impact_burst', 'coin_heap',
    'fire_ring', 'meteor', 'lava_explosion', 'lava_crack', 'void_orb', 'purple_slash', 'purple_smoke',
    'sparks_ice', 'ring_ice', 'impact_ice', 'sparks_photon', 'ring_photon', 'vortex_photon',
    'fire_orb', 'poison_orb', 'ice_orb', 'sand_orb', 'acid_orb', 'web_orb'];   // 末 6 个：Boss 专属弹幕贴图（火/毒/冰/沙/酸/丝）

  // ==================== 状态 ====================
  var G = {
    ctx: null, state: 'loading', paused: false, heroIdx: 0, mapIdx: 0, map: null, hero: null,
    heroList: HERO_LIST, tGlobal: 0, loading: 0, total: 0,
    cam: 0, camTarget: 0, player: null, boss: null, mobs: [], orbs: [], waves: [], rocks: [], warnRings: [], meteors: [], axes: [],
    // 阶段 B/C 新增：单向平台 / 钩点 / 可互动物（含拾取物）/ 当前区域 / 区域大字 / 三选一强化
    platforms: [], grapples: [], interactables: [], zoneIdx: 0, banner: null, choice: null, boostCount: 0,
    hitstop: 0,                       // A1 命中停顿计时器（>0 时 update 用 dt=0，render 照常）
    runT: 0, grade: '', seed: 0, seedFixed: false,
    train: false, trainMsgT: 0,       // C4 招式练习模式
    meta: { coins: 0, hp: 0, atk: 0, gauge: 0, hero5: false }, metaOpen: false, metaMsg: '', metaMsgT: 0,   // C2 局外成长
    fx: [], parts: [], texts: [], timers: [],
    haz: [],                          // Boss 专属技能场地物：吐息 / 地刺 / 地池 / 沙卷风 / 爆环（见 BOSS_SKILLS）
    shakeT: 0, shakeMag: 0, flashT: 0, flashColor: '255,60,60',
    score: 0, coinCount: 0, coinBonus: 0, kills: 0, endT: 0, dyingT: 0,
    inp: { left: false, right: false, up: false, down: false },
    just: {}, muted: false, hoverId: null, hotspots: [],
    cine: null,                       // Boss 出场镜头演出 {t, dur, from, to}
    weather: null,                    // 当前地图天气运行时状态（雨/雪/雷暴粒子、闪电）
    arena: null,                      // Boss 战地形（竞技场平台 + 熔岩/虚空裂隙）
    touch: false,                     // 触屏模式（虚拟摇杆 + 按钮）
    loadFails: [],                    // 素材加载失败的 key 列表
    debug: { invincible: false }, best: 0
  };

  // ==================== 音效 ====================
  // Phase 6 P0 音频补丁：总线+限幅(A-01) / noise 1.6s+attack(A-08) / 移动端谐波层与层级重标(A-02/A-06)
  // / 墙钟节流(A-12) / 新增状态与预警音色(A-03/A-04/A-05)。全部 WebAudio 实时合成，零外部文件。
  var AC = null, NOISE = null, BUS = null, RESUME_P = null;
  var WARNED = {};
  var SFX_LOG = {};                         // A-12：name → 上次播放时刻(ms，墙钟 performance.now，不受 hitstop/暂停影响)
  var SFX_GAP = {                           // A-12：同音最小间隔(ms)；未列出 = 不节流
    coin: 35, bosshit: 30, break: 40, heal: 60, attack: 30, swing: 30, land: 60,
    mob_warn: 90, orb_fire: 60, rock_toss: 80, meteor_warn: 150, wave_fire: 120, sweep_fire: 120,
    tele_meteor: 150, tele_wave: 150, tele_sweep: 150, tele_barrage: 120, tele_summon: 150, tele_shield: 150,
    enrage: 300, vuln: 150
  };
  var TELE_SFX = { meteor: 'tele_meteor', wave: 'tele_wave', summon: 'tele_summon', barrage: 'tele_barrage', sweep: 'tele_sweep', shield: 'tele_shield' };
  function nowMs() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); }
  function aWarn(key, e) { if (WARNED[key]) return; WARNED[key] = 1; try { console.info('[audio] ' + key, e); } catch (x) { } }
  function ensureBus(ac) {
    if (BUS) return BUS;
    try {
      var s = ac.createGain(), m = ac.createGain(), c = ac.createDynamicsCompressor();
      s.gain.value = 1; m.gain.value = G.muted ? 0 : 0.85;
      c.threshold.value = -16; c.knee.value = 12; c.ratio.value = 8; c.attack.value = 0.003; c.release.value = 0.12;
      s.connect(m); m.connect(c); c.connect(ac.destination);
      BUS = { sfx: s, master: m, lim: c };
    } catch (e) { BUS = null; aWarn('bus', e); }
    return BUS;
  }
  function outNode(ac) { var b = ensureBus(ac); return (b && b.sfx) ? b.sfx : ac.destination; }
  function syncMuteBus() { if (STORY_MODE) Object.keys(STORY_AUDIO).forEach(function (k) { STORY_AUDIO[k].muted = G.muted; }); if (BUS && BUS.master) { try { BUS.master.gain.value = G.muted ? 0 : 0.85; } catch (e) { } } }
  function getAC() {
    if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; aWarn('ac', e); } }
    if (AC && AC.state === 'suspended' && !RESUME_P) {
      try {
        var rp = AC.resume();
        if (rp && rp.then) RESUME_P = rp.then(function () { RESUME_P = null; }, function (e) { RESUME_P = null; aWarn('resume', e); });
      } catch (e) { RESUME_P = null; aWarn('resume-throw', e); }
    }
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
      g.gain.exponentialRampToValueAtTime(vol || 0.07, t0 + Math.min(0.012, dur * 0.3));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(outNode(ac));
      o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) { aWarn('tone', e); }
  }
  function noiseSnd(dur, vol, when, cutoff) {
    if (G.muted) return;
    var ac = getAC(); if (!ac) return;
    try {
      if (!NOISE) {
        var len = Math.floor(ac.sampleRate * 1.6);        // A-08：0.6s → 1.6s（覆盖 0.9–1.2s 长音，约 307KB@48k）
        NOISE = ac.createBuffer(1, len, ac.sampleRate);
        var d = NOISE.getChannelData(0);
        for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      var t0 = ac.currentTime + (when || 0);
      var s = ac.createBufferSource(); s.buffer = NOISE;
      var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff || 1200;
      var g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t0);                  // A-08：短 attack，消除噪声起始 click
      g.gain.linearRampToValueAtTime(vol || 0.1, t0 + Math.min(0.005, dur * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      s.connect(f); f.connect(g); g.connect(outNode(ac));
      s.start(t0); s.stop(t0 + dur + 0.02);
    } catch (e) { aWarn('noise', e); }
  }
  function sfx(name) {
    if (G.muted) return;
    var gap = SFX_GAP[name] || 0;
    if (gap) { var tm = nowMs(); if (SFX_LOG[name] != null && tm - SFX_LOG[name] < gap) return; SFX_LOG[name] = tm; }
    switch (name) {
      case 'jump': tone(330, 560, 0.11, 'square', 0.05); break;
      case 'jump2': tone(480, 760, 0.1, 'square', 0.045); break;
      case 'roll': noiseSnd(0.18, 0.07, 0, 900); break;
      case 'attack': tone(520, 240, 0.09, 'square', 0.05); noiseSnd(0.07, 0.05, 0, 2600); break;
      case 'coin': tone(980, 980, 0.06, 'square', 0.045); tone(1480, 1480, 0.09, 'square', 0.045, 0.055); break;
      case 'hurt': tone(200, 60, 0.22, 'sawtooth', 0.09); tone(600, 300, 0.20, 'square', 0.035); noiseSnd(0.20, 0.10, 0, 700); break;
      case 'break': noiseSnd(0.16, 0.085, 0, 1400); tone(180, 90, 0.12, 'square', 0.045); tone(360, 180, 0.10, 'triangle', 0.035); break;
      case 'skill': tone(300, 880, 0.26, 'sawtooth', 0.05); tone(600, 1760, 0.26, 'triangle', 0.03); noiseSnd(0.22, 0.05, 0, 2400); break;
      case 'ult': tone(180, 720, 0.5, 'sawtooth', 0.06); tone(360, 1440, 0.5, 'square', 0.03); noiseSnd(0.45, 0.09, 0, 3000); break;
      case 'block': tone(760, 420, 0.12, 'sine', 0.07); break;
      case 'bosshit': tone(150, 80, 0.1, 'square', 0.065); tone(450, 260, 0.08, 'square', 0.03); noiseSnd(0.08, 0.06, 0, 1800); break;
      case 'explode': noiseSnd(0.4, 0.09, 0, 900); tone(120, 40, 0.35, 'sawtooth', 0.05); tone(240, 120, 0.32, 'triangle', 0.045); break;
      case 'boss': tone(90, 55, 0.9, 'sawtooth', 0.07); tone(180, 110, 0.9, 'triangle', 0.045); noiseSnd(0.55, 0.07, 0.05, 500); break;   // 兼容兜底（出场/分招改用 boss_wake / TELE_SFX）
      case 'win': [523, 659, 784, 1047].forEach(function (f, i) { tone(f, f, 0.18, 'square', 0.065, i * 0.13); }); break;
      case 'lose': tone(400, 90, 0.7, 'sawtooth', 0.07); tone(800, 200, 0.6, 'triangle', 0.045); break;
      case 'shieldup': tone(500, 1100, 0.25, 'sine', 0.07); break;
      // 阶段 A/B/C 新增音效（全部 WebAudio 合成，无外部文件）
      case 'swing': noiseSnd(0.1, 0.07, 0, 3200); tone(240, 420, 0.1, 'triangle', 0.045); break;   // 重击三段斩
      case 'spring': tone(260, 900, 0.16, 'sine', 0.065); noiseSnd(0.08, 0.04, 0, 2000); break;    // 弹簧板
      case 'heal': tone(660, 990, 0.16, 'sine', 0.055); tone(990, 1320, 0.14, 'sine', 0.045, 0.08); break;
      case 'grapple': tone(420, 780, 0.14, 'triangle', 0.06); noiseSnd(0.2, 0.05, 0.04, 2600); break;
      case 'elite': tone(220, 560, 0.22, 'sawtooth', 0.08); tone(440, 1120, 0.20, 'square', 0.03); break;
      case 'upgrade': [523, 784, 1047].forEach(function (f, i) { tone(f, f, 0.14, 'triangle', 0.065, i * 0.07); }); break;
      case 'thunder': noiseSnd(0.16, 0.075, 0, 4200); tone(1400, 180, 0.18, 'sawtooth', 0.045); tone(700, 90, 0.22, 'square', 0.03, 0.02); break;   // 第 6 英雄：雷电 / 远程雷击
      // 高操作 / 天气新增：冲刺、完美闪避、雷暴落雷
      case 'dash': noiseSnd(0.12, 0.06, 0, 3000); tone(300, 620, 0.09, 'triangle', 0.045); break;
      case 'perfect': tone(1047, 1047, 0.08, 'triangle', 0.06); tone(1568, 1568, 0.12, 'triangle', 0.055, 0.05); break;
      case 'thunder_amb': noiseSnd(1.1, 0.085, 0, 320); tone(68, 36, 1.0, 'sawtooth', 0.06); noiseSnd(0.5, 0.05, 0.22, 900); break;
      // ---- P0 新增：状态/分招前摇/预警族（每句第一个 tone 的 f0 即"指纹"，见 §5.3）----
      case 'boss_wake': tone(95, 58, 0.9, 'sawtooth', 0.08); tone(190, 116, 0.9, 'triangle', 0.045); noiseSnd(0.55, 0.07, 0.05, 500); break;   // 指纹 95
      case 'enrage': tone(70, 34, 1.1, 'sawtooth', 0.07); tone(140, 69, 1.1, 'square', 0.035); tone(400, 720, 0.5, 'triangle', 0.05, 0.05); tone(720, 520, 0.45, 'triangle', 0.045, 0.55); noiseSnd(0.42, 0.08, 0, 420); break;   // 70（低频轰 + 上扫警笛）
      case 'vuln': tone(880, 1320, 0.12, 'triangle', 0.075); tone(1320, 1760, 0.14, 'triangle', 0.07, 0.10); break;   // 880（双上行高音「叮铃」）
      case 'vuln_end': tone(840, 520, 0.10, 'triangle', 0.045); break;   // 840
      case 'tele_meteor': tone(560, 1120, 0.42, 'sine', 0.06); tone(280, 560, 0.42, 'triangle', 0.05); noiseSnd(0.35, 0.045, 0, 2400); break;   // 560 上行啸叫
      case 'tele_wave': tone(170, 85, 0.38, 'sawtooth', 0.075); tone(340, 170, 0.38, 'square', 0.04); noiseSnd(0.35, 0.06, 0, 700); break;   // 170 下滑（地面推进）
      case 'tele_sweep': tone(340, 1500, 0.30, 'triangle', 0.075); noiseSnd(0.28, 0.085, 0, 3600); break;   // 340 上扫「唰」
      case 'tele_barrage': tone(1200, 900, 0.05, 'square', 0.045); tone(1200, 900, 0.05, 'square', 0.04, 0.08); tone(1200, 900, 0.05, 'square', 0.04, 0.16); tone(600, 450, 0.05, 'square', 0.04, 0.24); break;   // 1200 机械四连点射
      case 'tele_summon': tone(320, 640, 0.30, 'square', 0.05); tone(640, 320, 0.25, 'triangle', 0.045, 0.30); break;   // 320 往返召唤
      case 'tele_shield': tone(620, 980, 0.30, 'sine', 0.065); tone(310, 490, 0.30, 'triangle', 0.04); noiseSnd(0.22, 0.04, 0, 1800); break;   // 620 蓄盾嗡鸣
      case 'meteor_warn': tone(1400, 700, 0.30, 'sine', 0.05); noiseSnd(0.20, 0.04, 0, 2000); break;   // 1400 下坠哨音（落点生成）
      case 'wave_fire': tone(110, 70, 0.28, 'sawtooth', 0.06); noiseSnd(0.28, 0.07, 0, 800); break;   // 110 冲击波生成
      case 'sweep_fire': tone(430, 1800, 0.22, 'triangle', 0.07); noiseSnd(0.22, 0.07, 0, 3800); break;   // 430 紫弧斩生成
      case 'orb_fire': tone(700, 420, 0.06, 'square', 0.045); break;   // 700 弹幕/小怪出弹
      case 'mob_warn': tone(900, 1150, 0.07, 'square', 0.04); break;   // 900 小怪前摇
      case 'rock_toss': tone(210, 150, 0.12, 'triangle', 0.055); noiseSnd(0.10, 0.045, 0, 1200); break;   // 210 抛石
      case 'boom_tick': tone(1300, 1300, 0.035, 'square', 0.045); tone(1500, 1500, 0.035, 'square', 0.05, 0.18); tone(1750, 1750, 0.04, 'square', 0.055, 0.36); tone(1900, 1900, 0.045, 'square', 0.06, 0.54); break;   // 1300 起：0/0.18/0.36/0.54s 递增滴答，覆盖 0.65s 读条
      case 'bossdie': tone(80, 28, 1.2, 'sawtooth', 0.065); tone(160, 56, 1.2, 'square', 0.035); tone(320, 120, 0.6, 'triangle', 0.04, 0.10); noiseSnd(0.55, 0.09, 0, 380); noiseSnd(0.45, 0.08, 0.5, 900); break;   // 80 长尾 + 二次爆
      case 'land': tone(190, 90, 0.07, 'triangle', 0.045); noiseSnd(0.06, 0.04, 0, 1300); break;   // 190 落地
      case 'ui_on': tone(660, 880, 0.10, 'triangle', 0.055); break;   // 660 取消静音确认（OPT-2 用）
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
    ctx.imageSmoothingEnabled = key.endsWith('.webp');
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
    ctx.imageSmoothingEnabled = key.endsWith('.webp');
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
    if (STORY_MODE) n = Math.min(n, Math.max(0, 200 - G.parts.length));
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
  // A1：命中停顿（hitstop）——只延后游戏逻辑时间，画面照常渲染
  function hitStop(t) { G.hitstop = Math.min(HITSTOP_MAX, Math.max(G.hitstop, t || 0.05)); }
  // C5：震屏按伤害分级（light / mid / heavy / boss）
  var SHAKE_TIERS = { light: [0.12, 4], mid: [0.26, 10], heavy: [0.42, 15], boss: [0.72, 18] };
  function shakeTier(tier) { var v = SHAKE_TIERS[tier] || SHAKE_TIERS.light; shake(v[0], v[1]); }
  function updateFx(dt) {
    var i;
    for (i = G.fx.length - 1; i >= 0; i--) {
      var f = G.fx[i];
      if (f.delay > 0) { f.delay -= dt; if (f.delay > 0) continue; }
      f.t += dt; if (f.t >= f.dur) G.fx.splice(i, 1);
    }
    for (i = G.parts.length - 1; i >= 0; i--) {
      var q = G.parts[i]; q.t += dt; if (q.t >= q.life) { G.parts.splice(i, 1); continue; }
      q.vy += q.grav * dt; q.x += q.vx * dt; q.y += q.vy * dt;
    }
    for (i = G.texts.length - 1; i >= 0; i--) { var t = G.texts[i]; t.t += dt; t.y -= 34 * dt; if (t.t >= t.dur) G.texts.splice(i, 1); }
  }

  // ==================== 玩家 ====================
  function newPlayer(hero) {
    var meta = G.meta || { hp: 0, atk: 0, gauge: 0 };
    var maxHp = 5 + (meta.hp || 0);
    return {
      def: hero, x: 260, y: GY, vy: 0, vx: 0, onGround: true, jumps: 1, jumpT: 1, landT: 0,
      rolling: false, rollT: 0, rollCd: 0, dead: false, deadT: 0, face: 1,
      hp: maxHp, maxHp: maxHp, invuln: GUARD_TIME, guardT: GUARD_TIME, skillCd: 0, skillT: 0, ultT: 0, dashT: 0, dashVx: 0,
      shieldT: 0, gauge: Math.min(100, (meta.gauge || 0) * 25), runT: 0, rollFxT: 0,
      attackT: 0, attackCd: 0, attackHit: false, canCut: false, hitCombo: 0, comboT: 0,
      // A2 土狼时间 / 跳跃缓冲；A4 三段连击；B1 平台；B2 钩索；C1 三选一强化
      coyoteT: 0, jumpBufT: 0, dropT: 0, onPlat: null, groundY: GY,
      attackIdx: 0, attackDur: 0.30, attackSpec: ATTACK_SEGS[0], chainIdx: 0, chainT: 0, airAtk: false,
      grapple: null, rollHits: [], mods: {}, leech: 0, dmgTaken: 0, maxCombo: 0, thunderT: 0,  // thunderT：雷戈「雷力状态」剩余秒数
      spdDashT: 0, spdDashCd: 0, spdDashVx: 0, airDash: false, pdT: 0,   // 高操作：冲刺（Shift）/ 空中冲刺已用 / 完美闪避冷却
      webSlowT: 0,                          // 蛛网/冻雾减速（Boss 技能地池）剩余秒数
      atkMul: 1 + 0.1 * (meta.atk || 0)      // C2 局外成长：每级攻击 +10%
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
    // 翻滚可取消普攻后摇（roll cancel）：attackT 直接清零，普攻未命中的判定也一并取消
    p.rolling = true; p.rollT = 0; p.rollCd = rollCooldown(); p.attackT = 0; p.landT = 0; p.rollHits = []; p.attackHit = false;
    p.invuln = Math.max(p.invuln, 0.12);
    addFx('dust', p.x - p.face * 16, p.groundY + 2, { w: 110, h: 62, dur: 0.3, ground: true, add: false, alpha: 0.8 });
    sfx('roll');
  }
  // 高操作 · 冲刺（Shift）：地面/空中都能用，空中每次离地限 1 次；0.16s 位移带短无敌，可取消普攻后摇
  function startDash() {
    var p = G.player;
    if (!p.onGround) { if (p.airDash) return; p.airDash = true; }
    var dir = ((G.inp.right ? 1 : 0) - (G.inp.left ? 1 : 0)) || p.face;
    p.face = dir;
    p.spdDashT = 0.16; p.spdDashVx = dir * 660; p.spdDashCd = p.onGround ? 0.5 : 0.85;
    if (storyFeatherOn()) p.spdDashCd *= 0.88;
    p.invuln = Math.max(p.invuln, 0.14);
    p.attackT = 0; p.attackHit = false; p.rolling = false; p.rollT = 0; p.vy = 0;
    addFx('afterimage', p.x - dir * 20, p.y - 40, { w: 70, h: 88, dur: 0.2, add: true, alpha: 0.42 });
    addFx('dust', p.x, p.groundY + 2, { w: 96, h: 52, dur: 0.22, ground: true, add: false, alpha: 0.5 });
    sfx('dash');
  }
  // A2 跳跃缓冲：落地当帧若缓冲计时还在，自动起跳（不消耗二段跳次数，视为地面一段跳）
  function tryBufferedJump(p) {
    if (p.jumpBufT > 0 && p.onGround && !(G.inp && G.inp.down)) {
      p.vy = JUMP_V; p.onGround = false; p.onPlat = null; p.jumps = 1; p.jumpT = 0; p.canCut = true;
      p.landT = 0; p.jumpBufT = 0; p.coyoteT = 0; sfx('jump');
      addFx('dust', p.x, p.groundY + 2, { w: 90, h: 52, dur: 0.26, ground: true, add: false, alpha: 0.7 });
    }
  }
  // C1 强化「刃滚」：翻滚穿过的敌人受伤（每次翻滚对每个目标只结算一次）
  function rollDamage(p) {
    var b = G.boss, i;
    for (i = 0; i < G.mobs.length; i++) {
      var m = G.mobs[i]; if (m.dead || p.rollHits.indexOf(m) >= 0) continue;
      var mcy = m.fly ? mobGroundY(m) - m.def.cy : mobGroundY(m) - m.def.hh;
      if (Math.abs(m.x - p.x) < m.def.hw + 34 && Math.abs(mcy - (p.y - 26)) < m.def.hh + 46) {
        p.rollHits.push(m); damageMob(m, 14, p.face);
        addFx('impact_burst', m.x, mcy, { w: 96, h: 96, dur: 0.22, add: true, alpha: 0.8 });
      }
    }
    if (b && b.awake && !b.dead && p.rollHits.indexOf(b) < 0 && Math.abs((b.x - 86) - p.x) < 124 && (GY - p.y) < 130) {
      p.rollHits.push(b); if (damageBoss(14, false)) hitStop(0.05);
    }
  }

  function updatePlayer(dt) {
    var p = G.player;
    if (!p) return;
    var h = p.def, inp = G.inp, j = G.just;
    p.invuln = Math.max(0, p.invuln - dt); p.skillCd = Math.max(0, p.skillCd - dt); p.skillT = Math.max(0, p.skillT - dt);
    p.ultT = Math.max(0, p.ultT - dt); p.shieldT = Math.max(0, p.shieldT - dt); p.rollCd = Math.max(0, p.rollCd - dt);
    p.attackCd = Math.max(0, p.attackCd - dt); p.landT = Math.max(0, p.landT - dt); p.jumpT += dt;
    p.spdDashCd = Math.max(0, p.spdDashCd - dt); if (p.pdT > 0) p.pdT = Math.max(0, p.pdT - dt);
    if (p.thunderT > 0) p.thunderT = Math.max(0, p.thunderT - dt);   // 第 6 英雄：雷力状态倒计时
    if (p.webSlowT > 0) p.webSlowT = Math.max(0, p.webSlowT - dt);   // 蛛网 / 冻雾减速倒计时
    if (p.guardT > 0) p.guardT = Math.max(0, p.guardT - dt);
    if (p.comboT > 0) { p.comboT -= dt; if (p.comboT <= 0) p.hitCombo = 0; }
    // A4 连段窗口：0.45s 内没有按下一段 J 就回到第一段
    if (p.chainT > 0) { p.chainT -= dt; if (p.chainT <= 0) p.chainIdx = 0; }
    if (p.dropT > 0) p.dropT = Math.max(0, p.dropT - dt);

    if (p.dead) { p.deadT += dt; p.vx = 0; return; }

    // ---- 翻滚（可取消普攻后摇）----
    if (j.down && !(j.up && p.onPlat) && !p.rolling && p.onGround && p.rollCd <= 0 && p.skillT <= 0 && p.ultT <= 0) startRoll();
    if (p.rolling) {
      p.rollT += dt;
      p.vx = p.face * ROLL_V;
      p.rollFxT = (p.rollFxT || 0) - dt;
      if (p.rollFxT <= 0) { p.rollFxT = 0.07; addFx('afterimage', p.x - p.face * 22, p.y - 40, { w: 66, h: 84, dur: 0.18, add: true, alpha: 0.32 }); }
      if (p.mods.rollDmg && p.onGround) rollDamage(p);
      if (p.rollT >= ROLL_TIME) { p.rolling = false; p.rollT = 0; }
    }
    // ---- 高操作：冲刺（Shift，地面/空中均可，空中每次离地 1 次）----
    if (j.dash && p.spdDashCd <= 0 && p.spdDashT <= 0 && p.skillT <= 0 && p.ultT <= 0 && !p.grapple) startDash();

    // ---- 技能 / 大招 ----
    if (j.skill && p.skillCd <= 0 && p.skillT <= 0 && p.ultT <= 0) activateSkill();
    if (j.ult && p.gauge >= 100 && p.ultT <= 0) activateUlt();

    // ---- 普攻（A4：0.45s 连段窗口内按 J 依次打出 1→2→3 段；滞空按 J = 空中下劈）----
    if (j.attack && p.attackCd <= 0 && p.attackT <= 0 && !p.rolling && p.skillT <= 0 && p.ultT <= 0) {
      var seg = p.chainT > 0 ? (p.chainIdx % 3) : 0;
      p.attackIdx = seg; p.chainIdx = (seg + 1) % 3; p.chainT = CHAIN_WIN;
      p.airAtk = !p.onGround;
      p.attackSpec = p.airAtk ? AIR_SLAM : ATTACK_SEGS[seg];
      p.attackDur = p.attackSpec.dur; p.attackT = p.attackSpec.dur; p.attackCd = p.attackSpec.cd; p.attackHit = false;
      if (p.airAtk) { p.vy = Math.max(p.vy, 760); p.vx *= 0.35; }     // 空中下劈：快速砸向地面
      sfx(p.airAtk || seg === 2 ? 'swing' : ((p.thunderT > 0 && p.onGround) ? 'thunder' : 'attack'));
      if (seg === 2 && !p.airAtk) addFx('ring_white', p.x + p.face * 40, p.y - 58, { w: 90, h: 90, dur: 0.14, add: true, alpha: 0.45 });
    }
    if (p.attackT > 0) {
      p.attackT -= dt;
      if (!p.attackHit && p.attackT <= p.attackDur - 0.10) { p.attackHit = true; doAttack(); }
      else if (!p.attackHit && p.airAtk && p.onGround) { p.attackHit = true; doAttack(); }   // 下劈落地：提前结算
    }

    // ---- 水平移动 ----
    var dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    if (p.grapple) {
      p.dashT = 0;                                             // B2 钩索牵引中：位移交给钩索
    } else if (p.dashT > 0) {
      p.dashT -= dt; p.vx = p.dashVx;
    } else if (p.spdDashT > 0) {
      p.spdDashT -= dt; p.vx = p.spdDashVx;
    } else if (!p.rolling) {
      if (p.skillT > 0 || p.ultT > 0) dir = 0;
      if (dir !== 0 && p.attackT <= 0) p.face = dir;   // 出招瞬间锁朝向，避免贴图来回翻
      var tv = dir * P_SPEED * ((p.webSlowT > 0) ? 0.55 : 1) * (STORY_MODE && storyCharmOn('sandbell') ? 1.06 : 1);   // 踩到蛛网/冻雾：移速 -45%
      if (p.vx < tv) p.vx = Math.min(tv, p.vx + P_ACC * dt);
      else if (p.vx > tv) p.vx = Math.max(tv, p.vx - P_ACC * dt);
    }

    // ---- 跳跃（A2 土狼时间 + 跳跃缓冲，与短跳 canCut / 二段跳兼容）----
    if (p.onGround) p.coyoteT = COYOTE_T; else p.coyoteT = Math.max(0, p.coyoteT - dt);
    if (j.up) p.jumpBufT = JUMP_BUF_T; else if (p.jumpBufT > 0) p.jumpBufT = Math.max(0, p.jumpBufT - dt);
    var maxJumps = p.mods.tripleJump ? 3 : 2;
    if (j.up && inp.down && p.onGround && p.onPlat) {
      // B1：站在单向平台上按 S + 跳 → 下穿平台
      p.onGround = false; p.onPlat = null; p.dropT = 0.22; p.vy = 80; p.jumpBufT = 0; p.y += 2; p.jumps = 1; p.jumpT = 0; p.canCut = false;
      addFx('dust', p.x, p.y - 4, { w: 80, h: 44, dur: 0.22, ground: false, add: false, alpha: 0.6 });
    } else if (p.jumpBufT > 0 && !p.grapple) {
      if (p.onGround || p.coyoteT > 0) {
        p.vy = JUMP_V; p.onGround = false; p.onPlat = null; p.jumps = 1; p.jumpT = 0; p.canCut = true;
        p.rolling = false; p.rollT = 0; p.landT = 0; p.jumpBufT = 0; p.coyoteT = 0;
        sfx('jump');
        addFx('dust', p.x, p.groundY + 2, { w: 90, h: 52, dur: 0.26, ground: true, add: false, alpha: 0.7 });
      } else if (p.jumps < maxJumps && p.skillT <= 0) {
        p.vy = DJUMP_V; p.jumps++; p.jumpT = 0; p.canCut = true; p.jumpBufT = 0; sfx('jump2');
        addFx('ring_white', p.x, p.y - 30, { w: 110, h: 70, dur: 0.26, add: true, alpha: 0.7 });
      }
    }
    if (!inp.up && p.vy < -320 && p.canCut) { p.vy = -320; p.canCut = false; }
    // 高操作 · 空中速降：滞空按 S 立刻砸向地面（快速落地接翻滚 / 下劈）
    if (j.down && !p.onGround && !p.rolling && !p.grapple && p.spdDashT <= 0 && p.vy < 960) {
      p.vy = 960; p.canCut = false;
      addFx('ring_white', p.x, p.y - 30, { w: 76, h: 60, dur: 0.18, add: true, alpha: 0.5 });
    }
    if (p.vy >= 0) p.canCut = false;

    if (p.grapple) {
      // ---- B2 钩索牵引：先被拉向钩点，再绕钩点摆到另一侧松手（前冲 + 上抛）----
      var gr = p.grapple; gr.t += dt;
      var gk = Math.min(1, gr.t / gr.dur), ge = 1 - Math.pow(1 - gk, 2);
      var hangY = Math.min(GY - 10, gr.y + 128);
      p.x = clamp(lerp(gr.fromX, gr.toX, ge), 40, P_MAX_X);
      p.y = lerp(gr.fromY, hangY, ge) - Math.sin(gk * Math.PI) * 26;
      p.vx = 0; p.vy = 0; p.onGround = false; p.onPlat = null; p.groundY = GY;
      p.face = gr.side;
      if (gk >= 1) {
        p.grapple = null; p.vx = gr.side * 330; p.vy = -560; p.onGround = false; p.jumps = 1; p.jumpT = 0; p.canCut = false;
        addFx('afterimage', p.x, p.y - 42, { w: 76, h: 96, dur: 0.22, add: true, alpha: 0.45 });
      }
    } else {
      // ---- 重力 / B1 单向平台（只在下落且脚底穿过平台顶面时落地，从下方可穿过）----
      var prevY = p.y;
      if (!p.onGround || p.vy < 0) {
        p.vy += GRAV * dt;
        if (p.spdDashT > 0) p.vy = 0;          // 空中冲刺：冲刺期间悬停（不受重力）
        p.y += p.vy * dt;
        var landY = null, landPlat = null;
        if (p.vy >= 0 && p.dropT <= 0) {
          for (var pi = 0; pi < G.platforms.length; pi++) {
            var pl = G.platforms[pi];
            if (p.x < pl.x - 6 || p.x > pl.x + pl.w + 6) continue;
            if (prevY <= pl.y + 0.5 && p.y >= pl.y) {
              if (landY == null || pl.y < landY) { landY = pl.y; landPlat = pl; }
            }
          }
        }
        if (landY != null) {
          var lvP = p.vy; p.y = landY; p.vy = 0; p.onGround = true; p.onPlat = landPlat; p.groundY = landY; p.jumps = 1; p.landT = 0.09; if (lvP > 620) sfx('land');
          addFx('dust', p.x, landY + 2, { w: 100, h: 56, dur: 0.24, ground: true, add: false, alpha: 0.6 });
          tryBufferedJump(p);
        } else {
          var gyLand = groundYAt(p.x);
          if (p.y >= gyLand) {
            var lvG = p.vy; p.y = gyLand; p.vy = 0; p.onGround = true; p.onPlat = null; p.groundY = gyLand; p.jumps = 1; p.landT = 0.09; if (lvG > 620) sfx('land');
            addFx('dust', p.x, gyLand + 2, { w: 100, h: 56, dur: 0.24, ground: true, add: false, alpha: 0.6 });
            tryBufferedJump(p);
          }
        }
      }
    }

    // ---- 水平位移 + 边界（Boss 醒来后左边界锁进竞技场，防止跑出画面）----
    var lmin = arenaLeft(), prevX = p.x;
    if (!p.grapple) p.x = clamp(p.x + p.vx * dt, lmin, P_MAX_X);
    // B3 机关门：关闭时挡住水平通过（跳得够高可从门顶越过）
    for (var gi = 0; gi < G.interactables.length; gi++) {
      var gt = G.interactables[gi];
      if (gt.kind !== 'gate' || gt.open || gt.x < lmin) continue;
      if (p.y > gt.y + 4 && p.y - 78 < gt.y + gt.h) {
        if (prevX <= gt.x - 16 && p.x > gt.x - 16) { p.x = gt.x - 16; p.vx = 0; }
        else if (prevX >= gt.x + 16 && p.x < gt.x + 16) { p.x = gt.x + 16; p.vx = 0; }
        else if (Math.abs(p.x - gt.x) < 16) { p.x = prevX <= gt.x ? gt.x - 16 : gt.x + 16; p.vx = 0; }
      }
    }
    if (p.x <= lmin && p.vx < 0) p.vx = 0;
    if (p.x >= P_MAX_X && p.vx > 0) p.vx = 0;

    // B1：走出平台边缘 → 开始下落（进入土狼时间）
    if (p.onGround && p.onPlat) {
      var pl2 = p.onPlat;
      if (p.x < pl2.x - 8 || p.x > pl2.x + pl2.w + 8) { p.onGround = false; p.onPlat = null; p.coyoteT = COYOTE_T; p.vy = 0; p.groundY = groundYAt(p.x); }
    }
    // 地表贴合：站在地面上（非单向平台）时脚底跟着地形高度走，上坡自然抬、下坡自然降
    if (p.onGround && !p.onPlat) { var gyS = groundYAt(p.x); p.y = gyS; p.groundY = gyS; }
    // B3 弹簧板：踩上去弹飞
    if (p.onGround) {
      for (var si = 0; si < G.interactables.length; si++) {
        var sp = G.interactables[si];
        if (sp.kind === 'spring' && sp.alive !== false && Math.abs(p.x - sp.x) < 36 && Math.abs(p.y - sp.y) < 6) {
          p.vy = -1080; p.onGround = false; p.onPlat = null; p.jumps = 1; p.jumpT = 0; p.canCut = false; p.jumpBufT = 0;
          sp.animT = 0.25; sfx('spring');
          addFx('ring_white', sp.x, sp.y - 20, { w: 130, h: 80, dur: 0.28, add: true, alpha: 0.8 });
          break;
        }
      }
    }

    // ---- 跑动动画时间 ----
    if (p.onGround && Math.abs(p.vx) > 30) p.runT += dt * (Math.abs(p.vx) / P_SPEED); else p.runT = 0;

    // ---- 能量自然回复（很慢）----
    p.gauge = Math.min(100, p.gauge + dt * 1.2 * (STORY_MODE && storyCharmOn('starcore') ? 1.25 : 1));
    if (p.onGround) p.airDash = false;         // 落地重置空中冲刺次数
  }

  // 一次「有效命中」的统一结算（只在真的打到东西时调用：回能 + 连击加分）
  function onPlayerHit() {
    var p = G.player;
    p.hitCombo++; p.comboT = 2.2;                  // 2.2s 内不继续命中就断连
    if (p.hitCombo > p.maxCombo) p.maxCombo = p.hitCombo;   // C5 评级用：本局最高连击
    var cb = Math.min(10, p.hitCombo) * 2;         // 连击 1~10 层，每层 +2 分（单次最高 +20）
    G.score += cb;
    p.gauge = Math.min(100, p.gauge + 5);
    // C1 强化「吸血」：每累计命中 8 次回复 1 点生命
    if (p.mods && p.mods.lifesteal) {
      p.leech = (p.leech || 0) + 1;
      if (p.leech >= 8) { p.leech = 0; if (p.hp < p.maxHp) { p.hp++; addText(p.x, p.y - 172, '吸血 +1 生命', '#ff8fb0', 22); sfx('heal'); } }
    }
    if (p.hitCombo >= 2) addText(p.x, p.y - 152, '连击 ×' + p.hitCombo + '  +' + cb, '#ffd166', 20);
  }

  // 普攻伤害倍率：局外成长（每级 +10%）× 三选一「烈刃」（+25%）
  function attackMult(p) { return (p.atkMul || 1) * (p.mods && p.mods.atk ? 1.25 : 1); }

  // 普通攻击判定（A4）：按 p.attackSpec 分段结算——
  //   地面 1 段：宽 124 / 伤害 10 / 击退 16
  //   地面 2 段：宽 142 / 伤害 12 / 击退 22
  //   地面 3 段：宽 166 / 伤害 18 / 击退 40 + 小浮空(launch -430)
  //   空中下劈：身下宽 168 / 伤害 15 / 击退 26
  function doAttack() {
    var p = G.player, h = p.def;
    // 贴门时拉杆在脚后，允许地面普攻顺手拨动，不扩大对敌人或箱子的攻击范围。
    if (p.onGround && !p.airAtk) {
      G.interactables.forEach(function (it) {
        if (it.kind === 'lever' && !it.pulled && Math.abs(p.x - it.x) <= 40 && Math.abs(p.y - it.y) < 60) pullLever(it);
      });
    }
    // 第 6 英雄「雷戈」雷力状态：地面普攻改为远程雷电（bolt 帧 + 光束，见 doThunderBolt）
    if (h.id === 'leige' && p.thunderT > 0 && !p.airAtk) { doThunderBolt(p, h); return; }
    var spec = p.attackSpec || AIR_SLAM;
    var air = p.airAtk;
    // 空中下劈用 AIR_SLAM 的判定，地面用当前连段
    if (air) spec = AIR_SLAM;
    else if (spec === AIR_SLAM) spec = ATTACK_SEGS[p.attackIdx % 3];
    var dive = air && h.id === 'leige';            // 雷戈空中下雷：落点范围冲击波
    var dmg = Math.round((spec.dmg + (dive ? 3 : 0)) * attackMult(p));
    var wMul = (p.mods && p.mods.atk) ? 1.12 : 1;
    var x0, x1, y0, y1, fxX, fxY;
    if (air) {
      if (dive) {
        // 下雷：以脚下地面为圆心的雷击区（左右 124、地面向上 156）
        x0 = p.x - 124; x1 = p.x + 124; y0 = GY - 156; y1 = GY + 6;
        fxX = p.x; fxY = GY - 44;
      } else {
        x0 = p.x - spec.w * wMul * 0.5; x1 = p.x + spec.w * wMul * 0.5; y0 = p.y - 26; y1 = p.y + spec.h;
        fxX = p.x + p.face * 24; fxY = p.y + 16;
      }
    } else {
      var bw = spec.w * wMul;
      x0 = p.face > 0 ? p.x + 8 : p.x - 8 - bw; x1 = x0 + bw;
      y0 = p.y - spec.h; y1 = p.y - 2;
      fxX = p.x + p.face * (24 + bw * 0.45); fxY = p.y - 58;
    }
    var hitAny = false, i;
    // 挥砍特效：三段尺寸递增，第三段叠金色火花；下劈带地面冲击
    var heavy = (!air && p.attackIdx === 2) || dive;
    addFx(h.projFx, fxX, fxY, { w: spec.fx, h: spec.fx, dur: 0.22, s0: 0.55, s1: heavy || air ? 1.2 : 1.05, add: true, alpha: 0.9 });
    addFx('ring_white', p.x + (fxX - p.x) * 0.6, fxY, { w: spec.ring, h: air ? spec.ring * 0.55 : spec.ring, dur: 0.16, add: true, alpha: heavy ? 0.55 : 0.35 });
    if (heavy) addFx('sparks_gold', fxX, fxY, { w: spec.fx * 1.25, h: spec.fx * 1.25, dur: 0.26, add: true, alpha: 0.85 });
    if (air) addFx('impact_burst', p.x, Math.min(GY, p.y + 20), { w: 150, h: 90, dur: 0.24, add: true, alpha: 0.8 });
    if (dive) {
      // 下雷冲击波（6 帧序列贴地扩散）+ 雷光
      addFxSeq(h.fx.shock, p.x, GY + 10, { w: 300, h: 152, interval: 0.045, dur: 0.11, add: true, ground: true, alpha: 0.95, pix: true });
      addFx('sparks_gold', p.x, GY - 84, { w: 190, h: 190, dur: 0.32, add: true, alpha: 0.85 });
      addText(p.x, GY - 156, '下雷!', h.color, 24);
      shakeTier('mid');
    }
    // 砍弹幕
    for (i = G.orbs.length - 1; i >= 0; i--) {
      var o = G.orbs[i];
      if (o.friendly) continue;
      if (o.x >= x0 - 12 && o.x <= x1 + 12 && o.y >= y0 - 12 && o.y <= y1 + 12) {
        addFx(o.kind === 'void' ? 'purple_smoke' : 'sparks_gold', o.x, o.y, { w: 110, h: 110, dur: 0.26, add: true });
        addParts(o.x, o.y, 8, o.kind === 'void' ? '#c79bff' : '#ffd166', { spd1: 240 });
        G.orbs.splice(i, 1); hitAny = true;
      }
    }
    // 砍小怪（第三段带小浮空）
    for (i = 0; i < G.mobs.length; i++) {
      var m = G.mobs[i]; if (m.dead) continue;
      var mcy = (m.fly ? mobGroundY(m) - m.def.cy : mobGroundY(m) - m.def.hh) - (m.flung > 0 ? Math.sin((1 - m.flung / 0.4) * Math.PI) * 46 : 0);
      if (m.x + m.def.hw > x0 && m.x - m.def.hw < x1 && mcy + m.def.hh > y0 && mcy - m.def.hh < y1) {
        damageMob(m, dmg, p.face, { launch: spec.launch, kb: spec.kb }); hitAny = true;
      }
    }
    // 砍 Boss：护盾挡住时 damageBoss 返回 false，不算命中、不回能（堵住对护盾刷大招的漏洞）
    var b = G.boss;
    if (b && b.awake && !b.dead && x1 > b.x - 108 && x0 < b.x + 108 && y1 > GY - 230 && y0 < GY) {
      if (damageBoss(dmg, false)) hitAny = true;
    }
    // B3 可互动物：油桶 / 木箱 / 宝箱 / 拉杆（不参与连击回能）
    hitInteractables(x0, x1, y0, y1, dmg, p.face, heavy || air);
    if (hitAny) {
      hitStop(spec.hitstop + ((p.mods && p.mods.atk) ? 0.01 : 0));
      if (heavy || air) shakeTier('mid');
      onPlayerHit();
    }
  }

  // ---- 技能 ----
  // B2：找 260px 内最近的钩点（夜织 K 牵引摆荡用；没有则回退为原高跃）
  function nearestGrapple(x, y, r) {
    var best = null, bd = r;
    for (var i = 0; i < G.grapples.length; i++) {
      var g = G.grapples[i], d = Math.sqrt((g.x - x) * (g.x - x) + (g.y - y) * (g.y - y));
      if (d <= bd) { bd = d; best = g; }
    }
    return best;
  }
  function activateSkill() {
    var p = G.player, h = p.def, b = G.boss;
    p.skillCd = h.skillCd * (STORY_MODE && storyCharmOn('oldwatch') ? 0.9 : 1); p.skillT = 0.5; p.rolling = false; p.attackT = 0;
    p.invuln = Math.max(p.invuln, h.invuln);
    // 第 6 英雄「雷戈」K 回旋雷斧（mode 'axe'）：掷出回旋飞斧（往返伤害 / 清弹幕 / 打机关物），同时进入「雷力状态」
    // 伤害与命中由投掷物 updateAxes() 结算，这里只负责出手动作 / 状态 / 能量
    if (h.mode === 'axe') {
      spawnAxe(p, h);
      enterThunder(p, h);
      addFx(h.castFx, p.x + p.face * 34, p.y - 56, { w: 112, h: 112, dur: 0.28, add: true, alpha: 0.72 });
      addFx('dust', p.x, GY + 2, { w: 140, h: 70, dur: 0.3, ground: true, add: false, alpha: 0.8 });
      p.gauge = Math.min(100, p.gauge + 6);
      sfx('skill');
      return;
    }
    var mult = attackMult(p);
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
        if (!o.friendly && (o.x - p.x) * p.face > -20 && (o.x - p.x) * p.face < h.dashDist + 70) {
          addFx('purple_smoke', o.x, o.y, { w: 100, h: 100, dur: 0.24, add: true }); G.orbs.splice(i, 1);
        }
      }
    } else if (h.mode === 'shield') {
      p.shieldT = 1.8;
      addFx('shield_blue', p.x, p.y - 4, { w: 200, h: 230, dur: 1.8, add: true, s0: 0.5, s1: 1.0, alpha: 0.95 });
      sfx('shieldup');
    } else if (h.mode === 'leap') {
      // B2：260px 内有紫色钩点 → 真·钩索牵引摆荡；否则维持原高跃
      var gp = nearestGrapple(p.x, p.y - 40, 260);
      if (gp) {
        var side = p.x <= gp.x ? 1 : -1;
        p.grapple = { x: gp.x, y: gp.y, t: 0, dur: 0.42, fromX: p.x, fromY: p.y, toX: clamp(gp.x + side * 150, 40, P_MAX_X), side: side };
        p.rolling = false; p.attackT = 0; p.jumpBufT = 0; p.dashT = 0;
        sfx('grapple');
        addFx('purple_slash', gp.x, gp.y, { w: 150, h: 150, dur: 0.32, add: true, alpha: 0.9 });
        addFx('purple_smoke', p.x, p.y - 50, { w: 170, h: 150, dur: 0.36, add: true, back: true, s0: 0.5, s1: 1.0, alpha: 0.8 });
        addText(p.x, p.y - 150, '钩索牵引!', h.color, 24);
      } else {
        p.vy = -1040; p.onGround = false; p.onPlat = null; p.jumps = 1; p.jumpT = 0; p.canCut = false;
        addFx('purple_slash', p.x, p.y - 60, { w: 230, h: 230, dur: 0.32, add: true, back: true, s0: 0.45, s1: 1.0, alpha: 0.9 });
        addFx('purple_smoke', p.x, p.y - 50, { w: 190, h: 175, dur: 0.42, add: true, back: true, s0: 0.55, s1: 1.05, alpha: 0.85 });
      }
      // 清掉场上弹幕（两种分支都保留）
      G.orbs.length = 0;
      addText(p.x, p.y - 120, '弹幕清空!', h.color, 24);
      p.gauge = Math.min(100, p.gauge + 6);
    }
    // 技能命中判定：前方 reach 区域（判定框、特效尺寸、菜单「技能范围」统一用 h.reach）
    // 技能伤害：Boss = skillDmg；小怪 = skillDmg + 8（清杂更痛）；C1「烈刃」/ 局外成长再乘倍率
    var reach = h.reach;
    var ax0 = p.face > 0 ? p.x - 24 : p.x - reach, ax1 = p.face > 0 ? p.x + reach : p.x + 24;
    var hitAny = false;
    var sd = Math.round(h.skillDmg * mult), md = Math.round((h.skillDmg + 8) * mult);
    for (var k = 0; k < G.mobs.length; k++) {
      var m = G.mobs[k]; if (m.dead) continue;
      if (m.x >= ax0 && m.x <= ax1) { damageMob(m, md, p.face, { kb: 22 }); hitAny = true; }
    }
    if (b && b.awake && !b.dead && ax1 > b.x - 100 && ax0 < b.x + 100) { if (damageBoss(sd, false)) hitAny = true; }
    // 技能也能打碎油桶 / 木箱、打开宝箱、拉下拉杆
    hitInteractables(ax0, ax1, p.y - 150, p.y + 10, sd, p.face, true);
    if (hitAny) { hitStop(0.07); shakeTier('mid'); onPlayerHit(); }
  }

  // ---- 大招 ----
  function activateUlt() {
    var p = G.player, h = p.def, b = G.boss;
    p.gauge = 0; p.ultT = 0.9; p.invuln = Math.max(p.invuln, 1.7); p.rolling = false; p.attackT = 0;
    sfx('ult'); shake(0.4, 12); G.flashT = 0.13; G.flashColor = '255,255,255';
    hitStop(0.12);                    // A1：大招顿帧 0.12s（大招与 Boss 死亡用较长停顿）
    shakeTier('heavy');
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
    } else if (h.id === 'leige') {
      // 雷霆审判：前方大范围雷暴（6 帧风暴序列）+ 雷环，随后由下方通用段结算范围伤害与「感电」眩晕
      addFxSeq(h.fx.storm, p.x + p.face * 140, GY + 26, { w: 640, h: 640, interval: 0.085, dur: 0.2, add: true, ground: true, alpha: 0.95, pix: true });
      addFx('ring_white', p.x, p.y - 40, { w: 440, h: 290, dur: 0.45, add: true, s0: 0.4, s1: 1.15, alpha: 0.85 });
      addFx('sparks_gold', p.x + p.face * 80, p.y - 70, { w: 280, h: 280, dur: 0.5, add: true, s0: 0.5, s1: 1.2, alpha: 0.85 });
    } else {
      addFx('vortex_photon', p.x, p.y - 74, { w: 370, h: 370, dur: 0.8, add: true, back: true, s0: 0.35, s1: 1.25, alpha: 0.78 });
      addFx('ring_photon', p.x, p.y + 6, { w: 500, h: 240, dur: 0.7, ground: true, add: true, s0: 0.3, s1: 1.25, alpha: 0.85 });
    }
    shake(0.35, 10);
    // 清弹幕 + 清掉延迟出招定时器（狂暴二连波 / 0.22s·0.44s 延迟弹）→ 不会再「大招后 0.6s 又冒出弹」
    clearTimers('b');
    G.orbs.length = 0; G.waves.length = 0; G.warnRings.length = 0; G.meteors.length = 0; G.rocks.length = 0; G.haz.length = 0;
    var ultMult = attackMult(p), ultSd = Math.round(h.ultDmg * ultMult);
    for (var i = 0; i < G.mobs.length; i++) {
      if (G.mobs[i].dead) continue;
      damageMob(G.mobs[i], 60, p.face, { kb: 30, launch: -360 });
      // 第 6 英雄「雷戈」雷霆审判：范围内未被击破的小怪追加「感电」硬直（updateMobs 跳过行动 + 头顶眩晕特效）
      if (h.id === 'leige' && !G.mobs[i].dead && G.mobs[i].state !== 'boom') G.mobs[i].stunT = Math.max(G.mobs[i].stunT || 0, (h.stun || 2.2) * 0.75);
    }
    // 大招范围内的可互动物一并清掉（油桶/木箱/宝箱/拉杆）
    hitInteractables(p.x - 260, p.x + 260, GY - 260, GY + 10, Math.max(30, ultSd), p.face, true);
    if (b && b.awake && !b.dead) {
      damageBoss(ultSd, true);
      if (h.stun > 0 && !b.dead) {
        b.stunT = Math.max(b.stunT, h.stun); b.state = 'idle'; b.t = Math.max(b.t, h.stun);
        addText(b.x - 60, GY - 290, h.stunName + '!', h.color, 30);
        b.shield = false;
      }
    }
  }

  // ---- 玩家受击 ----
  // 高操作 · 完美闪避：翻滚无敌帧内擦过水平攻击（弹幕 / 冲击波 / 紫弧斩）→ 回能 + 短无敌 + 金色反馈
  function perfectDodge(p) {
    if ((p.pdT || 0) > 0) return;
    p.pdT = 0.9;
    var bonus = Math.min(14, 100 - p.gauge);
    p.gauge += bonus;
    p.invuln = Math.max(p.invuln, 0.25);
    addText(p.x, p.y - 128, '完美闪避' + (bonus >= 1 ? '  能量 +' + Math.floor(bonus) : ''), '#ffe066', 26);
    addFx('ring_white', p.x, p.y - 34, { w: 160, h: 120, dur: 0.26, add: true, alpha: 0.9 });
    addParts(p.x, p.y - 40, 10, '#ffe066', { spd1: 240, up: 80 });
    G.flashT = 0.12; G.flashColor = '255,224,102';
    sfx('perfect');
  }
  // kind: 'h' = 水平伤害（弹幕/冲击波/近身碰撞，翻滚可躲）；'v' = 垂直落石/爆炸（翻滚无效，要跳开或走开）
  function hitPlayer(dmg, fromX, kind) {
    var p = G.player;
    if (!p || p.dead || G.debug.invincible) return;
    if (kind === 'h' && inRollDodge(p)) { perfectDodge(p); return; }      // 翻滚无敌：躲水平技能 + 判定「完美闪避」
    if (p.invuln > 0) return;
    if (p.shieldT > 0) {
      addFx('ring_white', p.x, p.y - 54, { w: 180, h: 180, dur: 0.3, add: true });
      addText(p.x, p.y - 120, '格挡!', '#9fd8ff', 24);
      sfx('block'); p.invuln = 0.4; hitStop(0.04);
      // C1 强化「反伤」：冰盾格挡时反震最近的敌人 8 点伤害
      if (p.mods && p.mods.thorns) {
        var tb = G.boss, bestD = 220, bestM = null;
        if (tb && tb.awake && !tb.dead && Math.abs((tb.x - 86) - p.x) < bestD) { bestM = tb; bestD = Math.abs((tb.x - 86) - p.x); }
        for (var ti = 0; ti < G.mobs.length; ti++) {
          var tm = G.mobs[ti]; if (tm.dead) continue;
          var td = Math.abs(tm.x - p.x); if (td < bestD) { bestD = td; bestM = tm; }
        }
        if (bestM === tb) { if (damageBoss(8, false)) addText(p.x, p.y - 150, '反伤 -8', '#ffd166', 22); }
        else if (bestM) { damageMob(bestM, 8, sgn(bestM.x - p.x)); addText(p.x, p.y - 150, '反伤 -8', '#ffd166', 22); }
      }
      return;
    }
    p.hp -= dmg; p.invuln = 1.4 + (STORY_MODE && storyCharmOn('emberward') ? 0.25 : 0); p.shieldT = 0; p.rolling = false; p.hitCombo = 0; p.comboT = 0;
    p.dmgTaken = (p.dmgTaken || 0) + 1;
    shakeTier('mid'); G.flashT = 0.24; G.flashColor = '255,60,60'; hitStop(0.08);
    addFx('hit_red', p.x, p.y - 52, { w: 160, h: 160, dur: 0.36, add: true });
    addParts(p.x, p.y - 50, 10, '#ff6b6b', { spd1: 260 });
    sfx('hurt');
    if (fromX != null) {
      var kd = sgn(p.x - fromX);
      var kdr = storyWindbreakOn() ? 0.4 : 1;
      p.vx = kd * 220 * kdr; p.x = clamp(p.x + kd * 26 * kdr, arenaLeft(), P_MAX_X);
    }
    if (p.hp <= 0) {
      p.hp = 0; p.dead = true; p.deadT = 0; p.thunderT = 0;
      G.state = 'dying'; G.dyingT = 0;
      G.axes.length = 0;                        // 倒下时收回空中的飞斧
      clearTimers('b'); sfx('lose');
    }
  }

  // ==================== 小怪 ====================
  // 小怪统一地形基准：移动、击退后实时刷新；旧冒险版仍使用原平地。
  function mobGroundY(m) {
    m.gy = STORY_MODE ? groundYAt(m.x) : GY;
    return m.gy;
  }
  function spawnMob(kind, x) {
    var D = MOB_DEFS[kind];
    var hx = clamp(x, 80, P_MAX_X - 40);
    var m = {
      kind: kind, def: D, fly: D.fly, x: hx, homeX: hx, hp: D.hp, maxHp: D.hp, face: -1,
      t: rand(0, 2), fireT: rand(1.2, 2.2), state: 'idle', stateT: 0, vx: 0, dead: false, hitFlash: 0, bob: rand(0, 6),
      affix: null, shieldCharge: 0, spdMul: 1, guardCd: rand(2.5, 4.0), flung: 0, boomT: 0, patrolDir: pick([-1, 1]), retreatDir: 0, stunT: 0
    };
    G.mobs.push(m);
    addFx('dust', m.x, mobGroundY(m) + 2, { w: 130, h: 70, dur: 0.35, ground: true, add: false, alpha: 0.75 });
    return m;
  }
  // B6 精英怪词缀：每局给 1~2 只小怪随机加「护盾 / 迅捷 / 自爆」（跳过最前面两只，开局教学段不受影响）
  function assignAffixes() {
    var idxs = [];
    for (var i = 2; i < G.mobs.length; i++) idxs.push(i);
    if (!idxs.length) return;
    var n = Math.min(idxs.length, rng() < 0.45 ? 1 : 2);
    for (var k = 0; k < n; k++) {
      var j = Math.floor(rng() * idxs.length), m = G.mobs[idxs.splice(j, 1)[0]];
      m.affix = AFFIX_KEYS[Math.floor(rng() * AFFIX_KEYS.length)];
      if (m.affix === 'shield') m.shieldCharge = 1;
      if (m.affix === 'swift') m.spdMul = 1.35;
      m.maxHp = Math.round(m.maxHp * 1.2); m.hp = m.maxHp;
    }
  }
  function grantKill(m, silent) {
    G.score += 30; G.kills++; G.coinCount++;
    if (m.affix) { G.coinCount++; addText(m.x, mobGroundY(m) - 170, '精英击破 金币 +2', AFFIX_DEFS[m.affix].color, 18); }
    if (G.player) G.player.gauge = Math.min(100, G.player.gauge + 8);
    if (!silent) { addText(m.x, mobGroundY(m) - 140, '击破!', '#ffd166', 24); sfx('break'); }
    onKillCheck();
  }
  function damageMob(m, d, dir, opt) {
    if (m.dead || m.state === 'boom') return;
    opt = opt || {};
    var kb = opt.kb == null ? 16 : opt.kb;
    // 精英词缀「护盾」：挡下一次伤害（反击破盾）
    if (m.shieldCharge > 0) {
      m.shieldCharge = 0; m.hitFlash = 0.12;
      addFx('ring_white', m.x, m.fly ? mobGroundY(m) - m.def.cy : mobGroundY(m) - m.def.hh, { w: 130, h: 130, dur: 0.26, add: true, alpha: 0.8 });
      addText(m.x, m.fly ? mobGroundY(m) - m.def.cy - 44 : mobGroundY(m) - 110, '护盾破碎!', '#9fd8ff', 22);
      sfx('block'); return;
    }
    // 状态「格挡」：正面来的伤害减免 70%（保底 2 点）
    if (m.state === 'guard' && dir && dir === -m.face) {
      d = Math.max(2, Math.round(d * 0.3));
      addText(m.x, m.fly ? mobGroundY(m) - m.def.cy - 44 : mobGroundY(m) - 110, '格挡 -' + d, '#cfd8e6', 20);
      addFx('shield_blue', m.x, m.fly ? mobGroundY(m) - m.def.cy : mobGroundY(m) - 46, { w: 96, h: 96, dur: 0.2, add: true, alpha: 0.6 });
    }
    m.hp -= d; m.hitFlash = 0.12; m.x = clamp(m.x + (dir || 1) * kb, 60, P_MAX_X);
    if (opt.launch) { m.flung = 0.4; if (m.state === 'windup' || m.state === 'guard') { m.state = 'idle'; m.stateT = 0; } }
    addText(m.x, m.fly ? mobGroundY(m) - m.def.cy - 44 : mobGroundY(m) - 110, '-' + d, '#ffe066', 24);
    addFx('impact_burst', m.x, m.fly ? mobGroundY(m) - m.def.cy : mobGroundY(m) - 40, { w: 100, h: 100, dur: 0.24, add: true, alpha: 0.8 });
    if (m.hp <= 0) {
      // 精英词缀「自爆」：倒下后原地读条 0.65s（红圈预警），超时爆炸；读条期间不会再次结算伤害
      if (m.affix === 'volatile') {
        m.state = 'boom'; m.boomT = 0.65; m.hp = 0;
        G.warnRings.push({ x: m.x, t: 0.65, tMax: 0.65, r: 92, kind: 'blast', gy: mobGroundY(m), dropped: true });
        addText(m.x, mobGroundY(m) - 140, '自爆倒计时!', '#ff6b5a', 24);
        sfx('elite');
        sfx('boom_tick');
        return;
      }
      m.dead = true; m.deadT = 0;
      addFx('impact_burst', m.x, m.fly ? mobGroundY(m) - m.def.cy : mobGroundY(m) - 40, { w: 150, h: 150, dur: 0.34, add: true });
      addFx('coin_heap', m.x, mobGroundY(m) - 24, { w: 90, h: 90, dur: 0.5, add: true, alpha: 0.9 });
      addParts(m.x, m.fly ? mobGroundY(m) - m.def.cy : mobGroundY(m) - 46, 14, '#ffd166', { spd1: 300 });
      hitStop(0.05);
      grantKill(m, false);
    } else sfx('bosshit');
  }
  // 自爆精英引爆：范围伤害（'v' 垂直伤害，翻滚躲不掉，要跑开或跳远）
  function explodeMob(m) {
    m.dead = true; m.deadT = 0;
    var x = m.x;
    addFx('lava_explosion', x, mobGroundY(m) - 40, { w: 260, h: 260, dur: 0.5, add: true, s0: 0.6, s1: 1.15 });
    addFx('hit_red', x, mobGroundY(m) - 46, { w: 220, h: 220, dur: 0.36, add: true, alpha: 0.85 });
    addParts(x, mobGroundY(m) - 30, 18, '#ff8a3d', { spd1: 380, up: 220 });
    shakeTier('mid'); sfx('explode');
    var p = G.player;
    if (p && !p.dead && Math.abs(p.x - x) < 110 && (mobGroundY(m) - p.y) < 120) hitPlayer(1, x, 'v');
    for (var i = 0; i < G.mobs.length; i++) { var o = G.mobs[i]; if (o !== m && !o.dead && o.state !== 'boom' && Math.abs(o.x - x) < 110) damageMob(o, 14, sgn(o.x - x)); }
    grantKill(m, true);
  }
  function updateMobs(dt) {
    var p = G.player, i;
    for (i = G.mobs.length - 1; i >= 0; i--) {
      var m = G.mobs[i];
      mobGroundY(m);
      if (m.dead) { m.deadT += dt; if (m.deadT > 0.5) G.mobs.splice(i, 1); continue; }
      var D = m.def;
      if (D.sheet) { if (m.state === 'windup' && !m.sheetWindup) m.sheetAttackT = 0; if (m.sheetAttackT != null) { m.sheetAttackT += dt; if (m.sheetAttackT >= D.attackDuration) m.sheetAttackT = null; } m.sheetWindup = m.state === 'windup'; }
      m.t += dt; m.hitFlash = Math.max(0, m.hitFlash - dt); m.stateT = Math.max(0, m.stateT - dt);
      if (m.flung > 0) { m.flung = Math.max(0, m.flung - dt); continue; }        // 被第三段打浮空：短暂硬直
      if (m.state === 'boom') { m.boomT -= dt; if (m.boomT <= 0) explodeMob(m); continue; }
      if (m.stunT > 0) { m.stunT = Math.max(0, m.stunT - dt); continue; }   // 第 6 英雄：雷霆审判「感电」硬直（不动、不出招）
      var dx = p.x - m.x, adx = Math.abs(dx);
      m.face = dx >= 0 ? 1 : -1;
      // ---- 状态机：windup（前摇）/ retreat（远程后撤）/ guard（格挡）/ patrol（巡逻）/ idle ----
      if (m.state === 'windup') {
        if (m.stateT <= 0) {
          m.state = (D.fly || D.ai === 'ranged') ? 'retreat' : 'idle'; m.stateT = (D.fly || D.ai === 'ranged') ? 0.5 : 0;
          m.retreatDir = -m.face;
          mobHit(m);
          m.fireT = rand(2.0, 3.0) / m.spdMul;
        }
        continue;
      }
      if (m.state === 'retreat') {
        m.x = clamp(m.x + (m.retreatDir || -m.face) * D.spd * 1.4 * m.spdMul * dt, 80, P_MAX_X);
        mobGroundY(m);
        if (m.stateT <= 0) m.state = 'idle';
        continue;
      }
      if (m.state === 'guard') {
        if (m.stateT <= 0) m.state = 'idle';
        continue;
      }
      if (m.state === 'patrol') {
        // 玩家离得远：在出生点 ±90px 内来回巡逻
        m.x = clamp(m.x + m.patrolDir * D.spd * 0.45 * m.spdMul * dt, Math.max(80, m.homeX - 90), Math.min(P_MAX_X - 40, m.homeX + 90));
        if (Math.abs(m.x - m.homeX) > 84) m.patrolDir = -m.patrolDir;
        m.fireT -= dt * 0.5;
        if (adx < 520) { m.state = 'idle'; m.fireT = Math.max(m.fireT, 0.8); }
        // 接触伤害仍然生效
        if (!p.dead) {
          var mcyP = D.fly ? mobGroundY(m) - D.cy : mobGroundY(m) - D.hh;
          if (Math.abs(m.x - p.x) < D.hw + 20 && Math.abs(mcyP - (p.y - 40)) < D.hh + 46) { if (!inRollDodge(p) && p.invuln <= 0) hitPlayer(1, m.x, 'h'); }
        }
        continue;
      }
      // ---- idle ----
      if (adx > 560) { m.state = 'patrol'; m.patrolDir = pick([-1, 1]); continue; }
      // 护盾精英：玩家靠近时周期进入格挡姿态
      if (m.affix === 'shield' && m.shieldCharge > 0 && adx < 220) {
        m.guardCd -= dt;
        if (m.guardCd <= 0) { m.state = 'guard'; m.stateT = 0.8; m.guardCd = rand(3.0, 4.2); addText(m.x, mobGroundY(m) - 132, '格挡姿态', '#9fd8ff', 18); continue; }
      }
      if (D.fly) {
        // 飞行怪：保持 240~320 距离，朝玩家水平移动
        var want = (adx > 300) ? 1 : (adx < 210 ? -1 : 0);
        m.vx = want * D.spd * m.spdMul * m.face;
        m.x = clamp(m.x + (want === 0 ? 0 : (want * m.face) * D.spd * m.spdMul * dt), 80, P_MAX_X);
        m.fireT -= dt * m.spdMul;
        if (m.fireT <= 0) { m.state = 'windup'; m.stateT = 0.4 / m.spdMul; sfx('mob_warn'); }
      } else if (D.ai === 'ranged') {
        // 地面远程怪：保持 240~340 距离吐弹，太近会后退
        var wantR = (adx > 340) ? 1 : (adx < 240 ? -1 : 0);
        if (wantR !== 0) m.x = clamp(m.x + (wantR * m.face) * D.spd * m.spdMul * dt, 80, P_MAX_X);
        m.fireT -= dt * m.spdMul;
        if (m.fireT <= 0) { m.state = 'windup'; m.stateT = 0.45 / m.spdMul; sfx('mob_warn'); }
      } else if (D.ai === 'charge') {
        var spd = adx < 420 ? D.spd * 1.7 * m.spdMul : D.spd * m.spdMul;
        if (adx > 74) m.x = clamp(m.x + m.face * spd * dt, 80, P_MAX_X);
        if (adx < 110 && Math.abs(mobGroundY(m) - p.y) < 90) { m.state = 'windup'; m.stateT = 0.3 / m.spdMul; sfx('mob_warn'); }
      } else {
        if (adx > 80) m.x = clamp(m.x + m.face * D.spd * m.spdMul * dt, 80, P_MAX_X);
        if (adx < 120 && Math.abs(mobGroundY(m) - p.y) < 90) { m.state = 'windup'; m.stateT = 0.32 / m.spdMul; sfx('mob_warn'); }
      }
      // 接触伤害（翻滚可穿过）
      if (!p.dead) {
        var mcy = D.fly ? mobGroundY(m) - D.cy : mobGroundY(m) - D.hh;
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
    if (D.sheet) storyEnemyParticles([D.sheet.attack_particles], m.x, mobGroundY(m) - D.hh, 'burst');
    if (D.fly) {
      // 水平弹：roll 可躲，跳跃可过（弹种按小怪 orbKind 上色：机械蜂火弹 / 咒符浮士虚空弹）
      spawnOrb(m.x + m.face * 26, mobGroundY(m) - D.cy - 4, m.face * 340, D.orbKind || 'void', D.projCol);
      return;
    }
    if (m.kind === 'golem') {
      var target = clamp(p.x, arenaLeft(), P_MAX_X);
      var flight = .8, y0 = mobGroundY(m) - 80;
      var targetGY = STORY_MODE ? groundYAt(target) : GY;
      G.warnRings.push({kind:'rock', x:target, gy:targetGY, r:62, t:flight, tMax:flight});
      G.rocks.push({x:m.x, y:y0, vx:(target-m.x)/flight, vy:(targetGY-24-y0)/flight-750*flight, t:0, target:target, gy:targetGY});
      sfx('meteor_warn'); return;
    }
    if (D.ai === 'ranged') {
      // 地面远程吐弹（毒囊蛙毒液弹）
      spawnOrb(m.x + m.face * 26, mobGroundY(m) - D.hh - 30, m.face * 340, D.orbKind || 'void', D.projCol || 'rgba(255,170,90,');
      return;
    }
    // 近战爪击 / 冲锋撞击
    addFx('hit_red', m.x + m.face * 40, mobGroundY(m) - 46, { w: 110, h: 110, dur: 0.22, add: true, alpha: 0.8 });
    if (Math.abs(p.x - (m.x + m.face * 46)) < 62 && Math.abs(mobGroundY(m) - p.y) < 80) hitPlayer(1, m.x, 'h');
  }

  // ==================== Boss ====================
  function newBoss(id) {
    var D = BOSS_DEFS[id];
    return {
      def: D, id: id, x: BOSS_X, hp: D.hp, maxHp: D.hp, hpShown: D.hp, awake: false, state: 'idle', t: 0.6, action: null,
      face: -1, shield: false, shieldT: 0, shieldCd: 0, stunT: 0, enraged: false, hitFlash: 0, dead: false, deadT: 0,
      bigT: 0, bigDur: 0.75, cycle: 0, introT: 0,
      lastAction: null, lastTwo: [null, null], recoverT: 0, recoverBonus: 0.35   // B5 读招历史 + 破绽窗口
    };
  }
  function bossWake() {
    var b = G.boss; if (!b || b.awake) return;
    b.awake = true; b.state = 'idle'; b.t = 1.1 + CINE_DUR; b.introT = 2.2;
    buildArena(b);      // Boss 战地形：竞技场升起主题平台 + 地面裂隙
    // 出场演出（P0-1）：1.2s 内镜头从当前位右推到 BOSS_CAM，期间锁输入、冻结世界（见 update），
    // 演出结束时 Boss 立绘 / 弹幕生成点(b.x-84) / 冲击波生成点(b.x-96) 全部落在画布内
    var bz = (G.map.zones && G.map.zones[G.map.zones.length - 1]) || { name: 'BOSS 房' };
    G.cine = { t: 0, dur: CINE_DUR, from: G.cam, to: clamp(BOSS_CAM, 0, WORLD_W - W), zoneName: bz.name, sub: b.def.name + (b.def.sub ? ' · ' + b.def.sub : ''), color: b.def.color || '#ffd166' };   // A5：出场大字（区域名 + Boss 名）
    G.banner = null;   // BUG-03：Boss 出场大字期间压掉跨区横幅，避免两条横幅抢同一位置
    var p = G.player;
    if (p) { p.vx = 0; p.grapple = null; if (p.rolling) { p.rolling = false; p.rollT = 0; } }
    G.inp.left = G.inp.right = false;
    shake(0.5, 12); sfx('boss_wake');
    // BUG-15 / BUG-03：原来这里还有一行无描边暗红飘字「BOSS 出现！xxx」（y=GY-300 正好压在 178px 大字横幅色带里、与横幅重复且几乎读不出），
    // Boss 名已由大号横幅 sub（'BOSS · 名称 副标题'）承载，删掉这行飘字
  }
  function startBossAttack(name) {
    var b = G.boss;
    var sk = BOSS_SKILLS[name];
    var wu = (sk && sk.windup) || 0.75;
    if (b.def.guardian && sk) { b.rushFrom = b.x; b.rushTo = clamp(G.player.x + 86, BOSS_CAM + 220, P_MAX_X - 20); storyEnemyParticles(sk.recipe, b.x - 86, GY - 100, 'charge'); }
    b.recoverT = 0; b.action = name; b.state = 'windup'; b.t = wu; b.bigT = 0.0; b.bigDur = wu;
    addText(b.x - 90, GY - 300, sk ? sk.name : (ATTACK_TITLE[name] || ''), b.def.color, 30);
    sfx((sk && sk.sfx) || TELE_SFX[name] || 'boss');
  }
  function pickBossAttack() {
    // B5：加权读招（按距离 / 是否滞空 / 护盾冷却 / 上一次招式），狂暴阶段换整张招式表
    // 专属技能（BOSS_SKILLS）按 sk.pick 计权：far 玩家远时更爱出 / near 玩家近时更爱出 / any 不挑
    var b = G.boss, p = G.player;
    var table = (b.enraged && b.def.attacksEnraged) ? b.def.attacksEnraged : b.def.attacks;
    var dist = Math.abs(p.x - b.x), air = (GY - p.y) > 90;
    var w = {};
    table.forEach(function (n) {
      var v = 1, sk = BOSS_SKILLS[n];
      if (sk) {
        if (sk.pick === 'far') v = dist > 420 ? 2.0 : 0.5;
        else if (sk.pick === 'near') v = dist < 480 ? 2.1 : 0.45;
        if (air && (sk.kind === 'spikes' || sk.kind === 'breath')) v *= 1.3;
      } else {
        if (n === 'wave') v = dist < 460 ? 2.2 : 0.8;
        else if (n === 'meteor') v = dist > 420 ? 1.8 : 1.0;
        else if (n === 'summon') v = dist > 560 ? 1.6 : 0.35;
        else if (n === 'sweep') v = dist < 480 ? 2.2 : 0.9;
        else if (n === 'barrage') v = dist > 430 ? 2.0 : 0.9;
        else if (n === 'shield') v = (b.shieldCd > 0 || b.shield) ? 0 : 1.0;
        if (air && (n === 'meteor' || n === 'sweep')) v *= 1.4;
      }
      if (n === b.lastAction) v *= 0.12;                          // 刚出过的招大幅降权
      if (n === b.lastTwo[0] && n !== b.lastAction) v *= 0.6;     // 避免 A→B→A 背板循环
      w[n] = v;
    });
    var tot = 0, k;
    for (k in w) tot += w[k];
    var r = rng() * tot, chosen = table[0];
    if (tot > 0) { for (k in w) { r -= w[k]; if (r <= 0) { chosen = k; break; } } }
    if (chosen === 'shield' && (b.shieldCd > 0 || b.shield)) chosen = table[0];
    // 硬规则：同一张表里还有别的可出招时，绝不连续两轮重复同一招（权重只决定「更倾向出什么」，背板循环不成立）
    if (chosen === b.lastAction) {
      var cand = [], ct = 0, n3;
      for (n3 in w) { if (n3 !== chosen && w[n3] > 0 && !(n3 === 'shield' && (b.shieldCd > 0 || b.shield))) { cand.push(n3); ct += w[n3]; } }
      if (cand.length && ct > 0) {
        var r2 = rng() * ct, ch2 = cand[0];
        for (k = 0; k < cand.length; k++) { r2 -= w[cand[k]]; if (r2 <= 0) { ch2 = cand[k]; break; } }
        chosen = ch2;
      }
    }
    b.lastTwo[1] = b.lastTwo[0]; b.lastTwo[0] = b.lastAction; b.lastAction = chosen; b.cycle++;
    return chosen;
  }
  function updateBoss(dt) {
    var b = G.boss; if (!b) return;
    b.hitFlash = Math.max(0, b.hitFlash - dt);
    // C5 分段血条：白条（hpShown）延迟跟随真实血量
    if (b.hpShown > b.hp) b.hpShown = Math.max(b.hp, b.hpShown - b.maxHp * 0.35 * dt);
    if (b.dead) { b.deadT += dt; return; }
    if (b.def.guardian) storyGuardMotion(b, dt);
    if (!b.awake) { if (G.player.x >= BOSS_AWAKE_X) bossWake(); return; }
    if (b.stunT > 0) { b.stunT -= dt; b.t = Math.max(b.t, 0.2); return; }
    if (b.shield) { b.shieldT -= dt; if (b.shieldT <= 0) b.shield = false; }
    b.shieldCd = Math.max(0, (b.shieldCd || 0) - dt);
    b.introT = Math.max(0, b.introT - dt);
    if (b.state !== 'cast') b.face = G.player.x < b.x ? -1 : 1;   // 出招中锁朝向：吐息/弹幕方向与关键帧一致
    if (b.state === 'windup') {
      b.t -= dt; b.bigT += dt;
      if (b.t <= 0) { var csk = BOSS_SKILLS[b.action]; b.state = 'cast'; b.t = (csk && csk.cast) || 0.35; executeBossAttack(b.action); }
    } else if (b.state === 'cast') {
      b.t -= dt;
      if (b.t <= 0) {
        // B5：每次出招后进入 recovery 破绽窗口（普通 0.58s / 狂暴 0.42s），窗口内 Boss 受伤 +35%
        b.state = 'recover'; var guardSkill = BOSS_SKILLS[b.action]; if (b.def.guardian && guardSkill && guardSkill.rush) b.x = b.rushTo; b.t = b.def.guardian && guardSkill && guardSkill.weak ? b.def.guardian.weakTime : (b.enraged ? 0.42 : 0.58); b.recoverT = b.t; b.recoverDur = b.t;
        addText(b.x - 120, GY - 250, '破绽!', '#ffe066', 26);
        sfx('vuln');
      }
    } else if (b.state === 'recover') {
      b.t -= dt; b.recoverT = Math.max(0, b.t);
      if (b.t <= 0) { b.state = 'idle'; b.t = b.enraged ? 0.80 : 1.25; b.action = null; sfx('vuln_end'); }
    } else {
      b.t -= dt;
      if (b.t <= 0) startBossAttack(pickBossAttack());
    }
    // 身体接触：Boss 判定中心 b.x-82；玩家最右 P_MAX_X=2768 距其 50px，阈值必须 >50 才生效（原 44 永远打不到）
    // 阈值取 64：贴身（p.x≥2755）会吃接触伤害，站在普攻安全位（2730±18）不碰
    var p = G.player;
    if (!p.dead && Math.abs(p.x - (b.x - 82)) < 64 && p.y > GY - 190) hitPlayer(1, b.x, 'h');
  }
  function executeBossAttack(name) {
    var b = G.boss, p = G.player;
    var sk = BOSS_SKILLS[name];
    if (sk) { castBossSkill(b, sk); return; }      // 专属技能（见 BOSS_SKILLS / castBossSkill）
    if (name === 'meteor') {
      var offs = b.enraged ? [-170, -60, 60, 170] : [-90, 0, 90];
      for (var i = 0; i < offs.length; i++) {
        var wx = clamp(p.x + offs[i] + rand(-14, 14), 70, P_MAX_X - 10);
        // BUG-08：预警圈半径与伤害判定 |p.x - x| < 70 对齐（原 r=62，站圈外 8px 也会被砸）
        G.warnRings.push({ x: wx, t: 0.95, tMax: 0.95, r: 70, kind: 'meteor' });
      }
      sfx('meteor_warn');   // 落点圈生成（0.95s 反应窗口起点）；每轮只播一次，不逐圈叠
    } else if (name === 'wave') {
      spawnWave(b.x - 96, b.face, 420, b.def.waveKind || 'lava');
      if (b.enraged) after(0.45, function () { if (b && !b.dead) spawnWave(b.x - 96, b.face, 460, b.def.waveKind || 'lava'); }, 'b');
    } else if (name === 'summon') {
      var mk = b.def.minion || 'hyena';
      spawnMob(mk, b.x - 170); spawnMob(mk, b.x - 250);
    } else if (name === 'barrage') {
      var spd = b.enraged ? 470 : 410, oc = b.def.orbCol, ok = b.def.orbKind || 'void';
      spawnOrb(b.x - 84, GY - 70, -spd, ok, oc);
      after(0.22, function () { if (b && !b.dead) spawnOrb(b.x - 84, GY - 70, -spd, ok, oc); }, 'b');
      spawnOrb(b.x - 84, GY - 132, -spd, ok, oc);
      if (b.enraged) after(0.44, function () { if (b && !b.dead) spawnOrb(b.x - 84, GY - 70, -spd, ok, oc); }, 'b');
    } else if (name === 'sweep') {
      spawnWave(b.x - 96, b.face, 560, 'sweep');
      if (b.enraged) after(0.55, function () { if (b && !b.dead) spawnWave(b.x - 96, b.face, 620, 'sweep'); }, 'b');
    } else if (name === 'shield') {
      b.shield = true; b.shieldT = 3.0; b.shieldCd = 6.5;
      addFx('ring_white', b.x - 86, GY - 120, { w: 300, h: 300, dur: 0.4, add: true });
      sfx('shieldup');
    }
    if (name === 'meteor') { addFx('dust', b.x - 86, GY + 2, { w: 240, h: 110, dur: 0.4, ground: true, add: false }); }
  }
  // ==================== Boss 专属技能：出招 + 场地物更新 ====================
  // 场地物统一放 G.haz（吐息 / 地刺 / 地池 / 沙卷风 / 爆环），由 updateHazards / drawHazards 处理
  function castBossSkill(b, sk) {
    var p = G.player, dir = b.face, bx = b.x - 86;
    if (b.def.guardian) { storyEnemyParticles(sk.recipe, bx, GY - 80, 'burst'); storyPlaySound(sk.sound); }
    // 配色：显式 style → 弹种 orb（弹幕/抛物线弹技能只写了 orb）→ 落池配色 → 兜底 fire
    var style = sk.style || sk.orb || (sk.pool && sk.pool.style) || 'fire', pal = SKILL_PAL[style] || SKILL_PAL.fire;
    var i, xmin = arenaLeft() + 30, xmax = P_MAX_X - 10;
    if (sk.kind === 'breath') {
      var jet = breathShape(b, sk);
      G.haz.push(jet);
      addFx('ring_white', jet.x, jet.y, { w: 90, h: 90, dur: .22, add: true, alpha: .65 });
      shake(.16, 4);
    } else if (sk.kind === 'rift') {
      var center = clamp(p.x, xmin + sk.w / 2, xmax - sk.w / 2);
      for (i = 0; i < (sk.twin ? 2 : 1); i++) {
        var offset = i ? (center < (xmin+xmax)/2 ? 280 : -280) : 0;
        G.haz.push({ kind: 'rift', x: center + offset, w: sk.w, t: 0, delay: sk.delay + i*.36 });
      }
    } else if (sk.kind === 'tornado') {
      var n1 = sk.n || 2;
      for (i = 0; i < n1; i++) {
        (function (ii) {
          var tx = clamp(bx + dir * (110 + ii * 150), xmin, xmax);
          after(0.3 * ii, function () {
            if (!b || b.dead || G.boss !== b) return;
            G.haz.push({ kind: 'tornado', x: tx, vx: dir * (sk.spd || 300), t: 0, dur: sk.dur || 2.4, h: sk.h || 170, style: style, seed: rng() * 10 });
          }, 'b');
        })(i);
      }
      addFx('dust', bx, GY + 2, { w: 230, h: 110, dur: 0.4, ground: true, add: false });
    } else if (sk.kind === 'spikes') {
      var n2 = sk.n || 4, sp = sk.spread || 78, half = ((n2 - 1) * sp) / 2;
      var base = sk.center === 'boss' ? bx + dir * 180 : clamp(p.x, xmin + half, xmax - half);
      for (i = 0; i < n2; i++) {
        var sx = clamp(base + (i - (n2 - 1) / 2) * sp, xmin, xmax);
        G.haz.push({ kind: 'spike', x: sx, w: sk.w || 58, t: 0, delay: (sk.delay || 0.72) + i * (sk.stagger || 0), grow: 0.16, hold: sk.hold || 0.5, fade: 0.22, style: style, hgt: sk.hgt || 96, seed: rng() * 10 });
      }
      sfx('meteor_warn');
    } else if (sk.kind === 'pool') {
      var px0 = clamp(p.x, xmin + 70, xmax - 70);
      G.haz.push({ kind: 'pool', x: px0, w: sk.w || 210, t: 0, dur: sk.dur || 3.6, style: style, tick: 0, tickIv: sk.tickIv || 0.7, pull: sk.pull || 0, seed: rng() * 10 });
      G.haz.push({ kind: 'burst', x: px0, y: GY - 18, t: 0, dur: 0.32, style: style, r0: 20, r1: (sk.w || 210) * 0.55 });
      addFx('dust', px0, GY + 2, { w: 220, h: 100, dur: 0.4, ground: true, add: false });
      sfx('meteor_warn');
    } else if (sk.kind === 'meteor') {
      var offs = sk.offs || (b.enraged ? [-170, -60, 60, 170] : [-90, 0, 90]);
      for (i = 0; i < offs.length; i++) {
        var wx = clamp(p.x + offs[i] + rand(-14, 14), xmin + 40, xmax - 40);
        G.warnRings.push({ x: wx, t: 0.95, tMax: 0.95, r: 70, kind: 'meteor', style: style,
          pool: sk.poolStyle ? { style: sk.poolStyle, w: sk.poolW || 130, dur: sk.poolDur || 2.2 } : null });
      }
      sfx('meteor_warn');
      addFx('dust', bx, GY + 2, { w: 240, h: 110, dur: 0.4, ground: true, add: false });
    } else if (sk.kind === 'wave') {
      spawnWave(bx + dir * 14, dir, sk.spd || 520, style);
      if (sk.dbl && b.enraged) after(0.45, function () { if (b && !b.dead) spawnWave(b.x - 86 + b.face * 14, b.face, sk.spd || 520, style); }, 'b');
    } else if (sk.kind === 'stomp') {
      var spd3 = sk.spd || 520;
      spawnWave(bx, -1, spd3, style); spawnWave(bx, 1, spd3 * 0.85, style);
      G.haz.push({ kind: 'burst', x: bx, y: GY - 20, t: 0, dur: 0.32, style: style, r0: 30, r1: 210 });
      addFx('dust', bx, GY + 2, { w: 320, h: 150, dur: 0.45, ground: true, add: false });
      addParts(bx, GY - 16, 18, pal.parts, { spd1: 360, up: 220 });
      shake(0.3, 12); sfx('explode');
    } else if (sk.kind === 'orbs') {
      var n3 = sk.n || 3, ys = sk.ys || [-70, -130, -190], spdO = (b.enraged ? 1.12 : 1) * (sk.spd || 430);
      for (i = 0; i < n3; i++) {
        spawnOrb(bx + dir * 16, GY + ys[i % ys.length], dir * spdO, sk.orb || 'fire', pal.b, { r: 17, wobY: sk.wob || 0, ph: i * 1.9 });
      }
      if (b.enraged) after(0.26, function () {
        if (b && !b.dead) spawnOrb(b.x - 86 + b.face * 16, GY + ys[0], b.face * spdO, sk.orb || 'fire', pal.b, { r: 17, wobY: sk.wob || 0, ph: 1.3 });
      }, 'b');
    } else if (sk.kind === 'lob') {
      var T = sk.T || 1.05, g = 1300, n4 = sk.n || 3, spr = sk.spread || 80;
      var ox = bx + dir * 30, oy2 = GY - (b.def.targetH || 300) * 0.55;
      for (i = 0; i < n4; i++) {
        var tx2 = clamp(p.x + (i - (n4 - 1) / 2) * spr + rand(-12, 12), xmin + 30, xmax - 30);
        var vx2 = (tx2 - ox) / T;
        var vy2 = ((GY - 16) - oy2 - 0.5 * g * T * T) / T;
        spawnOrb(ox, oy2, vx2, sk.orb || 'sand', pal.b, { vy: vy2, grav: g, r: sk.r || 18, pool: sk.pool || null });
      }
    } else if (sk.kind === 'summon') {
      var mk = sk.mob || b.def.minion || 'hyena', n5 = sk.n || 2;
      for (i = 0; i < n5; i++) spawnMob(mk, clamp(bx - 150 - i * 90, xmin + 20, xmax));
      addFx('ring_white', bx - 120, GY - 60, { w: 220, h: 120, dur: 0.3, add: true, alpha: 0.7 });
    }
  }
  // 场地物逐帧更新 + 命中判定
  function updateHazards(dt) {
    var p = G.player; if (!p) return;
    for (var i = G.haz.length - 1; i >= 0; i--) {
      var z = G.haz[i]; z.t += dt;
      if (z.kind === 'breath') {
        if (z.t > z.dur) { G.haz.splice(i, 1); continue; }
        var pal = SKILL_PAL[z.style] || SKILL_PAL.fire;
        if (!p.dead && z.t > .06 && hitsBreath(p, z)) hitPlayer(1, z.x, 'h');
        z.pt -= dt;
        if (z.pt <= 0) {
          z.pt = .05;
          var u = rand(.18, .99), band = breathBand(z, u);
          addParts(z.x + z.dir * u*z.len, band.cy, 2, pal.parts, { spd1: 145, up: 85, life: .3, grav: 170 });
        }
      } else if (z.kind === 'rift') {
        var dx = z.x - p.x;
        if (z.t > z.delay + .19) { G.haz.splice(i, 1); continue; }
        if (z.t < z.delay) {
          if (!p.dead && p.onGround && !p.rolling && Math.abs(dx) < z.w) p.x += clamp(dx, -85, 85)*dt;
        } else if (!p.dead && Math.abs(dx) < z.w / 2 && p.y > GY - 108) hitPlayer(1, z.x, 'v');
      } else if (z.kind === 'spike') {
        var tt = z.t, d = z.delay;
        if (tt > d && tt < d + z.grow + z.hold + 0.05) {
          if (!p.dead && Math.abs(p.x - z.x) < z.w * 0.42 && p.y > GY - z.hgt * 0.82) hitPlayer(1, z.x, 'v');
        }
        if (tt > d + z.grow + z.hold + z.fade) G.haz.splice(i, 1);
      } else if (z.kind === 'pool') {
        if (z.t > z.dur) { G.haz.splice(i, 1); continue; }
        var inz = !p.dead && Math.abs(p.x - z.x) < z.w * 0.46 && p.y > GY - 26;
        if (inz && (z.style === 'web' || z.style === 'ice')) p.webSlowT = Math.max(p.webSlowT || 0, 0.3);
        if (inz && z.style !== 'web') {
          z.tick -= dt;
          if (z.tick <= 0) { z.tick = z.tickIv || 0.7; hitPlayer(1, z.x, 'h'); }
        }
        if (z.pull && !p.dead) {
          var dxz = z.x - p.x;
          if (Math.abs(dxz) > 6 && Math.abs(dxz) < z.w * 1.7) p.x = clamp(p.x + sgn(dxz) * z.pull * dt * clamp(Math.abs(dxz) / 80, 0.25, 1), arenaLeft(), P_MAX_X);
        }
      } else if (z.kind === 'tornado') {
        z.x += z.vx * dt;
        if (z.t > z.dur || z.x < arenaLeft() - 50 || z.x > P_MAX_X + 120) { G.haz.splice(i, 1); continue; }
        if (!p.dead && Math.abs(p.x - z.x) < 42 && p.y > GY - z.h * 0.82) hitPlayer(1, z.x, 'h');
      } else if (z.kind === 'burst') {
        if (z.t > z.dur) G.haz.splice(i, 1);
      } else { G.haz.splice(i, 1); }
    }
  }
  // 返回是否真正造成伤害：护盾挡住 / 已死 / 未唤醒 → false，调用方据此决定是否计命中、回能、加连击
  function damageBoss(d, byUlt) {
    var b = G.boss; if (!b || b.dead || !b.awake) return false;
    if (b.shield) {
      addText(b.x - 110, GY - 270, '护盾抵挡!', '#9fd8ff', 26);
      addFx('ring_white', b.x - 86, GY - 120, { w: 260, h: 260, dur: 0.3, add: true, alpha: 0.7 });
      sfx('block'); return false;
    }
    // B5：recovery 破绽窗口内受伤 +35%（保留原伤害数字显示）；训练房（C4）Boss 锁 1 血不会被打死
    var guardMove = BOSS_SKILLS[b.action];
    var bonus = b.state === 'recover' && (!b.def.guardian || (guardMove && guardMove.weak)) ? 0.35 : 0;
    var real = Math.round(d * (1 + bonus));
    if (G.train && b.hp - real < 1) real = Math.max(0, b.hp - 1);
    b.hp = Math.max(0, b.hp - real); b.hitFlash = 0.14;
    addText(b.x - 110 + rand(-24, 24), GY - 230 + rand(-14, 14), (bonus > 0 ? '破绽 -' : '-') + real, bonus > 0 ? '#ffe066' : '#ffe066', byUlt ? 38 : (bonus > 0 ? 34 : 30));
    addFx('impact_burst', b.x - 86, GY - 110 + rand(-40, 40), { w: byUlt ? 220 : (bonus > 0 ? 170 : 140), h: byUlt ? 220 : (bonus > 0 ? 170 : 140), dur: 0.3, add: true, alpha: 0.85 });
    sfx('bosshit');
    hitStop(byUlt ? 0.10 : (bonus > 0 ? 0.08 : 0.06));
    if (b.hp <= 0) {
      if (G.train) { b.hp = 1; return real > 0; }   // 招式练习：Boss 最低 1 血，方便反复练
      bossDie(); return true;
    }
    if (!b.enraged && b.hp <= b.maxHp * 0.4) {
      b.enraged = true; addText(b.x - 90, GY - 330, '狂暴!', '#ff5a4a', 38); shake(0.4, 10);
      addFx('hit_red', b.x - 86, GY - 130, { w: 360, h: 360, dur: 0.5, add: true, alpha: 0.8 });
      sfx('enrage');
      // Boss 战地形升级：狂暴后裂隙开始周期喷发（先给 1.2s 缓冲，提示玩家换位）
      if (G.arena) { G.arena.enraged = true; G.arena.eruptDelay = 1.2; addText(G.player ? G.player.x : b.x - 300, GY - 200, '地形异变! 离开裂隙!', '#ff9a5a', 26); }
    }
    return true;
  }
  function bossDie() {
    var b = G.boss; if (!b || b.dead) return;
    b.dead = true; b.deadT = 0; b.shield = false; b.stunT = 0;
    clearTimers('b');
    G.orbs.length = 0; G.waves.length = 0; G.warnRings.length = 0; G.meteors.length = 0; G.rocks.length = 0; G.haz.length = 0;
    for (var i = 0; i < G.mobs.length; i++) { if (!G.mobs[i].dead) { G.mobs[i].dead = true; G.mobs[i].deadT = 0; } }
    var hx = b.x - 86, hy = GY - 120;
    addFx('lava_explosion', hx, hy, { w: 520, h: 520, dur: 0.9, add: true, s0: 0.4, s1: 1.3 });
    addFx('hit_red', hx, hy, { w: 480, h: 480, dur: 0.7, add: true, s0: 0.5, s1: 1.4 });
    addFx('impact_burst', hx, hy, { w: 520, h: 520, dur: 0.8, add: true, s0: 0.5, s1: 1.3 });
    addParts(hx, hy, 40, '#ffd166', { spd1: 520, up: 320, life: 1.0, size: 7 });
    hitStop(0.12); shakeTier('boss'); sfx('bossdie');
    G.score += 800;
    G.endT = 1.5;
  }

  // ==================== 弹幕 / 冲击波 / 落石 ====================
  function spawnOrb(x, y, vx, kind, col, opt) {
    // opt：vy 初速 / grav 重力 / r 半径 / wobY 上下摆动幅度 / pool 落地后留下的地池 —— 抛物线弹（沙岩弹/蛛丝弹）用
    opt = opt || {};
    G.orbs.push({ x: x, y: y, y0: y, vx: vx, vy: opt.vy || 0, grav: opt.grav || 0, r: opt.r || 15, kind: kind, col: col, t: 0,
      wobY: opt.wobY || 0, ph: opt.ph || 0, pool: opt.pool || null });
    sfx('orb_fire');
  }
  function spawnWave(x, dir, spd, kind) {
    G.waves.push({ x: x, vx: dir * spd, kind: kind, t: 0 });
    if (kind === 'lava' || kind === 'fire') addFx('dust', x, GY - 10, { w: 170, h: 120, dur: 0.3, add: false, alpha: 0.7 });
    else if (kind === 'sweep' || kind === 'void') addFx('purple_smoke', x, GY - 60, { w: 170, h: 120, dur: 0.3, add: false, alpha: 0.7 });
    else addFx('dust', x, GY + 2, { w: 170, h: 100, dur: 0.3, ground: true, add: false, alpha: 0.7 });
    sfx(kind === 'lava' || kind === 'fire' ? 'wave_fire' : 'sweep_fire');
  }
  // 弹幕命中/落地的小爆环（按弹种配色）
  function orbBurstFx(kind, x, y, big) {
    var pal = SKILL_PAL[kind] || SKILL_PAL.fire;
    G.haz.push({ kind: 'burst', x: x, y: y, t: 0, dur: big ? 0.3 : 0.22, style: kind, r0: 8, r1: big ? 84 : 54 });
    addParts(x, y, big ? 10 : 5, pal.parts, { spd1: 220 });
    if (kind === 'void') addFx('purple_smoke', x, y, { w: 120, h: 120, dur: 0.28, add: true });
  }
  function updateProjectiles(dt) {
    var p = G.player, b = G.boss, i, o;
    // 弹幕
    for (i = G.orbs.length - 1; i >= 0; i--) {
      o = G.orbs[i]; o.t += dt; o.x += o.vx * dt;
      if (o.wobY) o.y = o.y0 + Math.sin(o.t * 6.5 + o.ph) * o.wobY;     // 毒液/酸液弹：波浪飞行
      if (o.grav) {
        o.vy += o.grav * dt; o.y += o.vy * dt;
        if (o.y >= GY - 14 && o.vy > 0) {
          // 抛物线弹落地：炸开 + 可能留下一滩地池
          var lp = SKILL_PAL[o.kind] || SKILL_PAL.fire;
          addFx('dust', o.x, GY + 2, { w: 150, h: 84, dur: 0.32, ground: true, add: false });
          G.haz.push({ kind: 'burst', x: o.x, y: GY - 18, t: 0, dur: 0.26, style: o.kind, r0: 12, r1: 92 });
          addParts(o.x, GY - 14, 10, lp.parts, { spd1: 280, up: 140 });
          if (o.pool) G.haz.push({ kind: 'pool', x: clamp(o.x, arenaLeft() + 50, P_MAX_X - 50), w: o.pool.w || 140, t: 0, dur: o.pool.dur || 2.4, style: o.pool.style || o.kind, tick: 0, tickIv: 0.8, pull: 0, seed: rng() * 10 });
          sfx('break');
          if (!p.dead && Math.abs(p.x - o.x) < 62 && (GY - p.y) < 76) hitPlayer(1, o.x, 'v');
          G.orbs.splice(i, 1); continue;
        }
      }
      if (o.x < G.cam - 120 || o.x > G.cam + W + 200) { G.orbs.splice(i, 1); continue; }
      if (o.friendly) {
        // C1 强化「反弹」：被反弹的弹幕飞向 Boss，命中造成 12 点伤害
        if (b && b.awake && !b.dead && Math.abs(o.x - (b.x - 86)) < 96 && Math.abs(o.y - (GY - 110)) < 140) {
          if (damageBoss(12, false)) { addFx('purple_smoke', o.x, o.y, { w: 120, h: 120, dur: 0.26, add: true }); G.orbs.splice(i, 1); }
        }
        continue;
      }
      if (!p.dead && circHitPlayer(o.x, o.y, o.r)) {
        if (p.mods && p.mods.reflect && inRollDodge(p)) {
          // 翻滚穿过弹幕 → 反弹回去
          o.friendly = true; o.vx = -o.vx * 1.25; o.x = p.x + p.face * 30;
          addFx('ring_white', o.x, o.y, { w: 110, h: 110, dur: 0.2, add: true, alpha: 0.8 });
          addText(p.x, p.y - 132, '反弹!', '#b07cff', 22); sfx('block');
          continue;
        }
        var before = p.hp;
        hitPlayer(1, o.x, 'h');
        if (p.hp < before || p.invuln > 0 || inRollDodge(p)) {
          orbBurstFx(o.kind, o.x, o.y, false);
          G.orbs.splice(i, 1);
        }
      }
    }
    // 冲击波
    for (i = G.waves.length - 1; i >= 0; i--) {
      var w = G.waves[i]; w.t += dt; w.x += w.vx * dt;
      if (w.x < G.cam - 200 || w.x > G.cam + W + 200) { G.waves.splice(i, 1); continue; }
      if (!p.dead) {
        var wh = WAVE_H[w.kind] || 104, ww = w.kind === 'lava' ? 52 : 56;
        if (Math.abs(w.x - p.x) < ww && (GY - p.y) < wh) hitPlayer(1, w.x, 'h');
      }
    }
    // 落石预警圈：收缩到 METEOR_FALL(≈0.642s，正好是落石从 y=-60 落到地面的时间) 时就开始落石，
    // 预警圈继续留到落石砸地那一刻才消失 → 预警与伤害时间对齐（原：圈消失后还要空等 0.64s 才落）
    for (i = G.warnRings.length - 1; i >= 0; i--) {
      var r = G.warnRings[i]; r.t -= dt;
      var rkind = r.kind || 'meteor';
      if (rkind === 'meteor' && !r.dropped && r.t <= METEOR_FALL) {
        r.dropped = true;
        r.hinted = false;
        G.meteors.push({ x: r.x, y: -60, vy: 1000, r: 26, style: r.style || 'fire', pool: r.pool || null });
        // BUG-08：落石启程（约 0.642s 后砸地）这一刻给「该跳了」信号：圈提亮 + 扩散亮环 + 「跳！」。
        // 多圈同落时只给离玩家最近的那一圈提示（见下方统一处理），避免满屏文字糊成一团
      }
      if (r.t <= 0) G.warnRings.splice(i, 1);
    }
    // 只给离玩家最近、刚落下的那一圈一个「跳！」提示（上一圈提示还在就不重复弹）；主题落石（r.style）由 drawWarnings 画小字「跳」
    var hintR = null, hintD = 1e9, hintedAlive = false;
    for (i = 0; i < G.warnRings.length; i++) {
      var hr = G.warnRings[i];
      if ((hr.kind || 'meteor') !== 'meteor') continue;
      if (hr.hinted && hr.dropped) hintedAlive = true;
      if (hr.dropped && !hr.hinted && !hr.style) {
        var hd = Math.abs(hr.x - p.x); if (hd < hintD) { hintD = hd; hintR = hr; }
      }
    }
    if (hintR && !hintedAlive) { hintR.hinted = true; addText(hintR.x, GY - 96, '跳！', '#ffe066', 40); }
    // 陨石下落
    for (i = G.meteors.length - 1; i >= 0; i--) {
      var mt = G.meteors[i]; mt.y += mt.vy * dt;
      if (mt.y >= GY - 24) { G.meteors.splice(i, 1); meteorImpact(mt.x, mt.style, mt.pool); }
    }
    // 抛石（岩甲兵）
    for (i = G.rocks.length - 1; i >= 0; i--) {
      var rk = G.rocks[i]; rk.t += dt; rk.x += rk.vx * dt; rk.y += (rk.vy + 750*dt) * dt; rk.vy += 1500 * dt;
      var rockGY = rk.gy == null ? GY : rk.gy;
      if (rk.y >= rockGY - 24 || rk.t > 3) {
        if (rk.target != null) rk.x = rk.target;
        G.rocks.splice(i, 1);
        addFx('impact_burst', rk.x, rockGY - 20, { w: 150, h: 150, dur: 0.3, add: true });
        addFx('dust', rk.x, rockGY + 2, { w: 150, h: 84, dur: 0.35, ground: true, add: false });
        addParts(rk.x, rockGY - 20, 10, '#b8b2a6', { spd1: 280 });
        shake(0.16, 6); sfx('break');
        if (!p.dead && Math.abs(p.x - rk.x) < 62 && (rockGY - p.y) < 70) hitPlayer(1, rk.x, 'v');
      }
    }
  }
  function meteorImpact(x, style, pool) {
    style = style || 'fire';
    var pal = SKILL_PAL[style] || SKILL_PAL.fire;
    addFx('dust', x, GY + 2, { w: 200, h: 110, dur: 0.45, ground: true, add: false });
    if (style === 'fire' || style === 'lava') {
      addFx('lava_explosion', x, GY - 30, { w: 240, h: 240, dur: 0.5, add: true, s0: 0.6, s1: 1.1 });
      addFx('lava_crack', x, GY + 6, { w: 200, h: 116, dur: 1.2, ground: true, add: true });
    } else if (style === 'ice') {
      addFx('impact_ice', x, GY - 30, { w: 240, h: 240, dur: 0.5, add: true, s0: 0.6, s1: 1.1 });
    } else if (style === 'void') {
      addFx('purple_smoke', x, GY - 30, { w: 240, h: 240, dur: 0.5, add: true });
    }
    G.haz.push({ kind: 'burst', x: x, y: GY - 24, t: 0, dur: 0.34, style: style, r0: 20, r1: 150 });
    addParts(x, GY - 20, 16, pal.parts, { spd1: 380, up: 220 });
    shake(0.3, 10); sfx('explode');
    if (pool) G.haz.push({ kind: 'pool', x: clamp(x, arenaLeft() + 40, P_MAX_X - 40), w: pool.w || 130, t: 0, dur: pool.dur || 2.2, style: pool.style || style, tick: 0, tickIv: 0.8, pull: 0, seed: rng() * 10 });
    var p = G.player;
    // 落石属于「垂直伤害」：翻滚不顶用，要跳起来躲（玩家高度离地 > 112 才安全）
    if (p && !p.dead && Math.abs(p.x - x) < 70 && (GY - p.y) < 112) hitPlayer(1, x, 'v');
  }

  // ==================== 第 6 英雄「雷戈」专属机制 ====================
  // 回旋雷斧（K）：掷出 → 到最远点停留 → 追身回旋（每目标只结算一次，沿途清弹幕）；同时进入「雷力状态」
  // 雷力状态（thunderT）：地面普攻 J 改为远程雷电（bolt 帧 + beam 光束，见 doThunderBolt），身上叠 aura 光环
  // 下雷（空中 J）：dive 帧 + 贴地冲击波 shock + 脚下范围伤害（见 doAttack）
  // 雷霆审判（L）：storm 雷暴 + 范围伤害 + 感电眩晕（Boss stunT + 小怪 stunT，见 activateUlt / drawBoss / drawMobs）
  var THUNDER_DUR = 5.0;
  // 序列帧特效：把一组帧按 interval 依次入场（delay 由 updateFx 递减；drawFxLayer 支持 ground / left / flip / pix）
  function addFxSeq(keys, x, y, opt) {
    opt = opt || {};
    var iv = opt.interval == null ? 0.05 : opt.interval, fd = opt.dur == null ? 0.12 : opt.dur;
    for (var i = 0; i < keys.length; i++) {
      G.fx.push({
        key: keys[i], x: x, y: y, w: opt.w || 160, h: opt.h || 160, t: 0, dur: fd, delay: i * iv,
        s0: 1, s1: 1, add: opt.add !== false, ground: !!opt.ground, back: !!opt.back, left: !!opt.left,
        flip: !!opt.flip, pix: !!opt.pix, alpha: opt.alpha == null ? 1 : opt.alpha
      });
    }
  }
  function enterThunder(p, h) {
    p.thunderT = h.thunderDur || THUNDER_DUR;
    addText(p.x, p.y - 152, '雷力状态!', h.color, 28);
    addFx('ring_white', p.x, p.y - 54, { w: 200, h: 200, dur: 0.3, add: true, alpha: 0.85 });
    addParts(p.x, p.y - 58, 12, '#9fe8ff', { spd1: 260, up: 80 });
    sfx('shieldup');
  }
  function spawnAxe(p, h) {
    G.axes.push({ x: p.x + p.face * 34, y: p.y - 58, dir: p.face, phase: 'out', traveled: 0, hover: 0, maxDist: h.reach || 300, speed: 760, spin: 0, hit: [] });
  }
  function updateAxes(dt) {
    var p = G.player, h = p && p.def, b = G.boss, i, j;
    for (i = G.axes.length - 1; i >= 0; i--) {
      var a = G.axes[i];
      a.spin += dt;
      if (a.phase === 'out') {
        a.x += a.dir * a.speed * dt; a.traveled += a.speed * dt;
        if (a.traveled >= a.maxDist) { a.phase = 'hold'; a.hover = 0.12; }
      } else if (a.phase === 'hold') {
        a.hover -= dt;
        if (a.hover <= 0) a.phase = 'back';
      } else {
        if (!p || p.dead) { G.axes.splice(i, 1); continue; }
        var tx = p.x, ty = p.y - 56, dx = tx - a.x, dy = ty - a.y, dd = Math.sqrt(dx * dx + dy * dy) || 1;
        var sp = a.speed * 1.2;
        if (dd <= sp * dt + 26) {
          // 接斧：回能 + 刷新一段雷力状态
          G.axes.splice(i, 1);
          addFx('ring_white', p.x, p.y - 56, { w: 140, h: 140, dur: 0.24, add: true, alpha: 0.85 });
          addParts(p.x, p.y - 56, 8, '#9fe8ff', { spd1: 220 });
          p.gauge = Math.min(100, p.gauge + 6);
          if (h && h.id === 'leige') p.thunderT = Math.max(p.thunderT, 1.6);
          sfx('coin');
          continue;
        }
        a.x += dx / dd * sp * dt; a.y += dy / dd * sp * dt;
      }
      // 命中判定（每个目标每把斧只结算一次；小怪沿用技能口径 skillDmg+8）
      var dmgM = Math.round(((h && h.skillDmg) || 14) * attackMult(p));
      var hitAny = false;
      for (j = G.orbs.length - 1; j >= 0; j--) {
        var o = G.orbs[j];
        if (o.friendly) continue;
        if (Math.abs(o.x - a.x) < 40 && Math.abs(o.y - a.y) < 44) {
          addFx(o.kind === 'void' ? 'purple_smoke' : 'sparks_gold', o.x, o.y, { w: 110, h: 110, dur: 0.24, add: true });
          addParts(o.x, o.y, 6, o.kind === 'void' ? '#c79bff' : '#ffd166', { spd1: 220 });
          G.orbs.splice(j, 1); hitAny = true;
        }
      }
      for (j = 0; j < G.mobs.length; j++) {
        var m = G.mobs[j]; if (m.dead || m.state === 'boom' || a.hit.indexOf(m) >= 0) continue;
        var mcy = m.fly ? mobGroundY(m) - m.def.cy : mobGroundY(m) - m.def.hh;
        if (Math.abs(m.x - a.x) < m.def.hw + 30 && Math.abs(mcy - a.y) < m.def.hh + 46) {
          a.hit.push(m); damageMob(m, dmgM + 8, a.dir, { kb: 24, launch: -180 }); hitAny = true;
        }
      }
      if (b && b.awake && !b.dead && a.hit.indexOf(b) < 0 && Math.abs((b.x - 86) - a.x) < 112 && a.y > GY - 250 && a.y < GY + 10) {
        a.hit.push(b); if (damageBoss(dmgM, false)) hitAny = true;
      }
      if (hitInteractables(a.x - 30, a.x + 30, a.y - 30, a.y + 30, dmgM, a.dir, false)) hitAny = true;
      if (hitAny) { hitStop(0.05); shakeTier('light'); onPlayerHit(); }
    }
  }
  function drawAxes(ctx) {
    var h6 = heroById('leige'), axeKeys = h6 && h6.fx ? h6.fx.axe : null;
    if (!axeKeys || !G.axes.length) return;
    for (var i = 0; i < G.axes.length; i++) {
      var a = G.axes[i], im = IMG[axeKeys[Math.floor(a.spin * 18) % axeKeys.length]];
      if (!im) continue;
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.imageSmoothingEnabled = false;
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.32;
      ctx.fillStyle = '#7fe8ff'; ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fill();
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      var k = 1.15, w = im.width * k, hh = im.height * k;
      ctx.drawImage(im, -w / 2, -hh / 2, w, hh);
      ctx.restore();
    }
  }
  // 雷力状态远程雷电：前方矩形判定（boltReach×约 130）+ 光束序列；可清弹幕 / 打机关物
  function doThunderBolt(p, h) {
    var seg = (p.attackIdx || 0) % 3;
    var dmg = Math.round(((h.boltDmg || 12) + seg * 2) * attackMult(p));
    var range = h.boltReach || 320;
    var y0 = p.y - 136, y1 = p.y - 4;
    var x0 = p.face > 0 ? p.x : p.x - range, x1 = p.face > 0 ? p.x + range : p.x;
    var hitAny = false, i;
    addFxSeq(h.fx.beam, p.x + p.face * 26, p.y - 58, { w: range * 0.98, h: range * 0.98 * 156 / 192, interval: 0.03, dur: 0.085, add: true, left: true, flip: p.face < 0, pix: true, alpha: 0.95 });
    addFx('sparks_gold', p.x + p.face * 34, p.y - 58, { w: 120, h: 120, dur: 0.22, add: true, alpha: 0.85 });
    for (i = G.orbs.length - 1; i >= 0; i--) {
      var o = G.orbs[i]; if (o.friendly) continue;
      if (o.x >= x0 - 12 && o.x <= x1 + 12 && o.y >= y0 - 12 && o.y <= y1 + 12) {
        addFx(o.kind === 'void' ? 'purple_smoke' : 'sparks_gold', o.x, o.y, { w: 110, h: 110, dur: 0.24, add: true });
        addParts(o.x, o.y, 6, o.kind === 'void' ? '#c79bff' : '#ffd166', { spd1: 220 });
        G.orbs.splice(i, 1); hitAny = true;
      }
    }
    for (i = 0; i < G.mobs.length; i++) {
      var m = G.mobs[i]; if (m.dead) continue;
      var mcy = m.fly ? mobGroundY(m) - m.def.cy : mobGroundY(m) - m.def.hh;
      if (m.x + m.def.hw > x0 && m.x - m.def.hw < x1 && mcy + m.def.hh > y0 && mcy - m.def.hh < y1) {
        damageMob(m, dmg + 4, p.face, { kb: 14 }); hitAny = true;
      }
    }
    var b = G.boss;
    if (b && b.awake && !b.dead && x1 > b.x - 108 && x0 < b.x + 108 && y1 > GY - 230 && y0 < GY) {
      if (damageBoss(dmg, false)) hitAny = true;
    }
    if (hitInteractables(x0, x1, y0, y1, dmg, p.face, false)) hitAny = true;
    if (hitAny) { hitStop(0.05); onPlayerHit(); }
    sfx('thunder');
  }

  // ==================== 流程 + 阶段 B/C 关卡构建与交互 ====================
  function clearWorld() {
    G.mobs.length = 0; G.orbs.length = 0; G.waves.length = 0; G.rocks.length = 0; G.warnRings.length = 0; G.meteors.length = 0; G.axes.length = 0; G.haz.length = 0;
    G.platforms.length = 0; G.grapples.length = 0; G.interactables.length = 0;
    G.fx.length = 0; G.parts.length = 0; G.texts.length = 0; G.timers.length = 0;
    G.score = 0; G.coinCount = 0; G.coinBonus = 0; G.kills = 0; G.endT = 0; G.dyingT = 0;
    G.cine = null; G.banner = null; G.choice = null; G.boostCount = 0; G.hitstop = 0; G.runT = 0; G.grade = ''; G.zoneIdx = 0; G.trainMsgT = 0;
    G.weather = null; G.arena = null;
  }
  // 区域大字（B4 进入区域 / A5 Boss 出场 / C4 训练房提示共用）
  function showBanner(title, sub, color, dur) {
    G.banner = { title: title, sub: sub || '', color: color || '#fff', t: 0, dur: dur || 2.2 };
  }
  function zoneAt(x) {
    var zs = G.map.zones;
    for (var i = 0; i < zs.length; i++) { if (x >= zs[i].x0 && x < zs[i].x1) return i; }
    return zs.length - 1;
  }
  // B1/B2/B3：按地图数据搭出本局平台、钩点、可互动物（门/拉杆/宝箱/弹簧/油桶/木箱）
  function buildLevel(map) {
    var i, pl, gp, o;
    for (i = 0; i < map.platforms.length; i++) { pl = map.platforms[i]; G.platforms.push({ x: pl.x, y: pl.y, w: pl.w, h: 16 }); }
    // 钩点挂在门上方，夜织从第一层平台起跳，可摆到另一侧。
    var hooks = map.grapples || [{ x: 340, y: 210 }, { x: 745, y: 180 }, { x: 1080, y: 195 }, { x: 1470, y: 187 }];
    for (i = 0; i < hooks.length; i++) { gp = hooks[i]; G.grapples.push({ x: gp.x, y: gp.y, t: 0 }); }
    for (i = 0; i < map.objects.length; i++) {
      o = map.objects[i];
      var it = { kind: o.kind, x: o.x, y: o.y == null ? GY : o.y, w: 0, h: 0, dead: false, open: false, pulled: false, animT: 0, gateRef: null, gateId: o.gate || 0, id: i };
      if (o.kind === 'gate') { it.h = o.h || 100; it.w = 14; }
      else if (o.kind === 'barrel') { it.w = 42; it.h = 58; }
      else if (o.kind === 'crate') { it.w = 46; it.h = 44; }
      else if (o.kind === 'chest') { it.w = 52; it.h = 40; }
      else if (o.kind === 'spring') { it.w = 64; it.h = 14; }
      else if (o.kind === 'lever') { it.w = 30; it.h = 52; }
      it.sid = o.sid || null; it.tag = o.tag || null; it.name = o.name || null; it.lit = !!o.lit; it.hi = !!o.hi;
      if (!it.w) {
        if (o.kind === 'terminal') { it.w = 52; it.h = 82; }
        else if (storyIsMech(o.kind)) { it.w = 44; it.h = 96; }
        else if (o.kind === 'guardian') { it.w = 48; it.h = 80; }
        else if (o.kind === 'campfire') { it.w = 52; it.h = 40; }
        else if (o.kind === 'questbox') { it.w = 46; it.h = 44; }
        else if (o.kind === 'pocket' || o.kind === 'exit') { it.w = 56; it.h = 90; }
        else if (o.kind === 'npc') { it.w = 56; it.h = 96; }
        else if (o.kind === 'lamps') { it.w = 220; it.h = 110; }
        else if (o.kind === 'beacon') { it.w = 120; it.h = 160; }
        else if (o.kind === 'lore' || o.kind === 'micro') { it.w = 34; it.h = 40; }
      }
      G.interactables.push(it);
    }
    var gates = G.interactables.filter(function (q) { return q.kind === 'gate' && !q.gateId; });
    var gatesAll = G.interactables.filter(function (q) { return q.kind === 'gate'; });
    for (i = 0; i < G.interactables.length; i++) {
      var lv = G.interactables[i];
      if (lv.kind === 'lever') lv.gateRef = gatesAll[lv.gateId] || gates[0] || null;
    }
  }
  function interactBox(it) {
    if (it.kind === 'guardian' || it.kind === 'terminal' || storyIsMech(it.kind) || it.kind === 'campfire' || it.kind === 'questbox' ||
      it.kind === 'pocket' || it.kind === 'exit' || it.kind === 'npc' || it.kind === 'lamps' ||
      it.kind === 'beacon' || it.kind === 'lore' || it.kind === 'micro') {
      var w2 = it.w || 40, h2 = it.h || 40;
      return { x0: it.x - w2 / 2, x1: it.x + w2 / 2, y0: it.y - h2, y1: it.y + 8 };
    }
    if (it.kind === 'gate') return { x0: it.x - 12, x1: it.x + 12, y0: it.y, y1: it.y + it.h };
    if (it.kind === 'barrel') return { x0: it.x - 24, x1: it.x + 24, y0: it.y - 62, y1: it.y };
    if (it.kind === 'crate') return { x0: it.x - 26, x1: it.x + 26, y0: it.y - 48, y1: it.y };
    if (it.kind === 'chest') return { x0: it.x - 30, x1: it.x + 30, y0: it.y - 44, y1: it.y };
    if (it.kind === 'lever') return { x0: it.x - 20, x1: it.x + 20, y0: it.y - 60, y1: it.y };
    if (it.kind === 'spring') return { x0: it.x - 34, x1: it.x + 34, y0: it.y - 18, y1: it.y };
    return { x0: it.x - 16, x1: it.x + 16, y0: it.y - 16, y1: it.y + 16 };
  }
  function spawnPickup(kind, x, y) {
    G.interactables.push({ kind: kind, x: x, y: y, vx: rand(-70, 70), vy: rand(-300, -180), t: 0, dead: false, animT: 0 });
  }
  function explodeBarrel(it, dir) {
    if (it.dead) return;
    it.dead = true;
    var x = it.x, y = it.y, i;
    addFx('lava_explosion', x, y - 34, { w: 300, h: 300, dur: 0.55, add: true, s0: 0.5, s1: 1.2 });
    addFx('hit_red', x, y - 40, { w: 240, h: 240, dur: 0.36, add: true, alpha: 0.85 });
    addFx('dust', x, y + 2, { w: 220, h: 110, dur: 0.4, ground: true, add: false });
    addParts(x, y - 30, 20, '#ff9a3d', { spd1: 420, up: 240 });
    shakeTier('mid'); sfx('explode'); hitStop(0.06);
    addText(x, y - 112, '轰!', '#ffb347', 26);
    // 范围内小怪 26 伤害 + 击飞；Boss 14 伤害；玩家 1 伤（'v' 垂直伤害，翻滚无效）
    for (i = 0; i < G.mobs.length; i++) {
      var m = G.mobs[i]; if (m.dead || m.state === 'boom') continue;
      if (Math.abs(m.x - x) < 150 && Math.abs((m.fly ? mobGroundY(m) - m.def.cy : mobGroundY(m) - m.def.hh) - (y - 30)) < 150) damageMob(m, 26, dir || sgn(m.x - x), { kb: 30, launch: -260 });
    }
    var b = G.boss;
    if (b && b.awake && !b.dead && Math.abs((b.x - 86) - x) < 180) damageBoss(14, false);
    var p = G.player;
    if (p && !p.dead && Math.abs(p.x - x) < 110 && (y - p.y) < 110) hitPlayer(1, x, 'v');
  }
  function breakCrate(it) {
    if (it.dead) return;
    it.dead = true;
    addFx('dust', it.x, it.y + 2, { w: 130, h: 90, dur: 0.34, ground: true, add: false, alpha: 0.9 });
    addFx('impact_burst', it.x, it.y - 24, { w: 110, h: 110, dur: 0.24, add: true });
    addParts(it.x, it.y - 24, 14, '#a9793f', { spd1: 280, up: 200 });
    sfx('break'); hitStop(0.04);
    if (STORY_MODE && ST) { storyCoins(storyTreasureCoins(2)); storySaveData(); }
    else { spawnPickup('coin', it.x - 14, it.y - 30); spawnPickup('coin', it.x + 16, it.y - 34); }
    G.score += 10;
  }
  function openChest(it) {
    if (it.open) return;
    it.open = true; it.animT = 0.4;
    var p = G.player;
    addFx('coin_heap', it.x, it.y - 30, { w: 140, h: 140, dur: 0.6, add: true, alpha: 0.95 });
    addFx('sparks_gold', it.x, it.y - 40, { w: 180, h: 180, dur: 0.5, add: true, alpha: 0.85 });
    addParts(it.x, it.y - 30, 16, '#ffd166', { spd1: 300, up: 240 });
    sfx('coin'); sfx('heal'); hitStop(0.05);
    G.coinCount += 5; G.score += 20;
    if (p) {
      p.gauge = Math.min(100, p.gauge + 25);
      if (p.hp < p.maxHp) { p.hp++; addText(it.x, it.y - 96, '生命 +1', '#ff8fb0', 24); sfx('heal'); }
    }
    addText(it.x, it.y - 126, '宝箱：金币 +5 · 能量 +25', '#ffd166', 22);
  }
  function pullLever(it) {
    if (it.pulled) return;
    it.pulled = true; it.animT = 0.3;
    var g = it.gateRef;
    if (g) g.open = true;
    addFx('ring_white', g ? g.x : it.x, g ? g.y + g.h * 0.5 : it.y - 40, { w: 180, h: 180, dur: 0.4, add: true, alpha: 0.8 });
    addFx('sparks_gold', it.x, it.y - 40, { w: 130, h: 130, dur: 0.32, add: true, alpha: 0.8 });
    addText(it.x, it.y - 96, '机关门已开启!', '#9fe8ff', 24);
    sfx('shieldup');
  }
  // B3：普攻 / 技能 / 大招判定框统一调用——打油桶、木箱、宝箱、拉杆
  function hitInteractables(x0, x1, y0, y1, dmg, dir, heavy) {
    var hit = false;
    for (var i = 0; i < G.interactables.length; i++) {
      var it = G.interactables[i];
      if (it.kind === 'coin' || it.kind === 'orb' || it.kind === 'gate' || it.kind === 'spring') continue;
      if (it.dead || (it.kind === 'chest' && it.open) || (it.kind === 'lever' && it.pulled)) continue;
      var bx = interactBox(it);
      if (x1 < bx.x0 || x0 > bx.x1 || y1 < bx.y0 || y0 > bx.y1) continue;
      if (it.kind === 'barrel') { explodeBarrel(it, dir); hit = true; }
      else if (it.kind === 'crate') { breakCrate(it); hit = true; }
      else if (it.kind === 'chest') { if (STORY_MODE && it.sid) storyChest(it); else openChest(it); hit = true; }
      else if (it.kind === 'lever') { pullLever(it); if (STORY_MODE && it.sid) { ST.flags[it.sid] = 1; storySaveData(); } hit = true; }
    }
    return hit;
  }
  // 拾取物（金币 / 能量球）运动 + 吸附 + 拾取
  function updateInteractables(dt) {
    var p = G.player, i, k;
    for (i = G.interactables.length - 1; i >= 0; i--) {
      var it = G.interactables[i];
      if (it.animT > 0) it.animT = Math.max(0, it.animT - dt);
      if (it.kind !== 'coin' && it.kind !== 'orb') continue;
      if (it.dead) { G.interactables.splice(i, 1); continue; }
      it.t += dt;
      if (it.t > 14) { G.interactables.splice(i, 1); continue; }
      it.vy += 1500 * dt; it.x += it.vx * dt; it.y += it.vy * dt;
      var floorY = GY;
      for (k = 0; k < G.platforms.length; k++) {
        var pl = G.platforms[k];
        if (it.x > pl.x && it.x < pl.x + pl.w && it.y > pl.y && it.y < pl.y + 60 && it.vy >= 0) floorY = Math.min(floorY, pl.y);
      }
      if (it.y >= floorY) { it.y = floorY; it.vy = 0; it.vx *= 0.6; }
      if (p && !p.dead) {
        var dx = p.x - it.x, dy = (p.y - 42) - it.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        var magR = storyMagnetOn() ? 1.8 : 1, magV = storyMagnetOn() ? 1.4 : 1;
        if (d < 120 * magR) { it.x += dx / d * 230 * magV * dt; it.y += dy / d * 230 * magV * dt; }
        if (d < 44) {
          G.interactables.splice(i, 1);
          if (it.kind === 'coin') {
            if (STORY_MODE && ST) { storyCoins(1); addText(it.x, it.y - 26, '+1 余烬币', '#ffd166', 20); }
            else { G.coinCount++; G.score += 10; addText(it.x, it.y - 26, '+1 金币', '#ffd166', 20); }
            sfx('coin');
          }
          else { p.gauge = Math.min(100, p.gauge + 15); addText(it.x, it.y - 26, '能量 +15', '#b07cff', 20); sfx('coin'); }
        }
      }
    }
  }
  // C1：累计击杀 4 / 8 只 → 三选一强化（每局最多 2 次）
  function onKillCheck() {
    if (STORY_MODE || G.story) return;   // 故事模式没有随机三选一
    if (G.choice || G.train || !G.player || G.player.dead) return;
    if (G.boostCount >= 2) return;
    if (G.kills >= KILLS_PER_BOOST * (G.boostCount + 1)) openChoice();
  }
  function openChoice() {
    if (G.choice || !G.player || G.player.dead) return;
    var pool = UPGRADE_DEFS.filter(function (u) { return !G.player.mods[u.id]; });
    var opts = [];
    while (opts.length < 3 && pool.length) opts.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    if (!opts.length) return;
    G.choice = { opts: opts, t: 0 };
    G.boostCount++;
    sfx('upgrade');
  }
  function pickUpgrade(idx) {
    if (!G.choice) return;
    var opt = G.choice.opts[idx]; if (!opt) return;
    G.player.mods[opt.id] = true;
    G.choice = null;
    addText(G.player.x, G.player.y - 150, '强化：' + opt.name, opt.color, 28);
    addFx('ring_white', G.player.x, G.player.y - 54, { w: 220, h: 220, dur: 0.4, add: true, alpha: 0.8 });
    sfx('upgrade'); hitStop(0.04);
  }
  // C5 结算评级：用时 / 无伤 / 最高连击 / 金币 → S / A / B（失败 C）
  function computeGrade(win) {
    if (!win) return 'C';
    var p = G.player, s = 0;
    if (G.runT <= 75) s += 2; else if (G.runT <= 120) s += 1;
    if (p && (p.dmgTaken || 0) === 0) s += 2;
    var mc = p ? (p.maxCombo || 0) : 0;
    if (mc >= 15) s += 2; else if (mc >= 8) s += 1;
    if (G.coinCount >= 8) s += 1;
    return s >= 5 ? 'S' : (s >= 3 ? 'A' : 'B');
  }
  function newRun(hi, mi) {
    clearWorld();
    G.heroIdx = clamp(hi == null ? G.heroIdx : hi, 0, HERO_LIST.length - 1);
    if (!heroUnlocked(G.heroIdx)) G.heroIdx = 0;   // 未解锁英雄不可开局（工坊解锁后由 doAction / 菜单箭头选入）
    G.mapIdx = clamp(mi == null ? G.mapIdx : mi, 0, MAP_LIST.length - 1);
    G.hero = HERO_LIST[G.heroIdx]; G.map = MAP_LIST[G.mapIdx];
    // C3：URL ?seed= 固定种子（每日种子/复现同一局），否则每局随机一个种子
    if (!G.seedFixed) G.seed = ((Date.now() & 0x7fffffff) ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
    seedRng(G.seed);
    G.player = newPlayer(G.hero);
    var bid = G.map.boss === 'random' ? pick(['magma', 'void']) : G.map.boss;
    G.boss = newBoss(bid);
    buildLevel(G.map);
    // B4：按 zone 生成小怪（第一个 zone 是安全入口，不放怪；怪在各自 zone 内均匀展开）
    for (var zi = 0; zi < G.map.zones.length; zi++) {
      var zn = G.map.zones[zi], mk = zn.mobs || [], mn = mk.length;
      for (var k = 0; k < mn; k++) {
        var sx = mn > 1 ? zn.x0 + 50 + (zn.x1 - zn.x0 - 100) * k / (mn - 1) : (zn.x0 + zn.x1) * 0.5;
        spawnMob(mk[k], sx);
      }
    }
    assignAffixes();                          // B6：随机 1~2 只小怪带精英词缀
    G.hero.scales = computeHeroScales(G.hero);
    G.boss.def.scales = computeBossScales(G.boss.def);
    G.cam = 0; G.camTarget = 0; G.shakeT = 0; G.flashT = 0; G.tGlobal = 0;
    G.state = 'play'; G.paused = false;
    last = performance.now();
    G.zoneIdx = 0;
    initWeather();                            // 按地图初始化天气（map1 暴雨 / map2 风雪 / map3 雷暴）
    if (G.train) {
      // C4 招式练习：直接进 Boss 房，Boss 已醒且不会被打死，键 1~6 强制出招
      G.player.x = BOSS_ARENA_L + 20; G.player.guardT = 0; G.player.invuln = 1.0;
      G.cam = BOSS_CAM; G.camTarget = BOSS_CAM; G.zoneIdx = G.map.zones.length - 1;
      G.boss.awake = true; G.boss.state = 'idle'; G.boss.t = 1.8; G.boss.introT = 0.6;
      buildArena(G.boss);
      showBanner('招式练习', '数字键 1~' + trainSkillList(G.boss).length + ' 强制出招 · G 无敌 · H 回满状态 · T 返回菜单', '#9fe8ff', 3.2);
    } else {
      showBanner(G.map.zones[0].name, G.map.sub, G.map.accent, 2.2);
    }
    saveState();
  }
  // BUG-01：局中退出（返回主菜单 / 重新开始 / 按 R）不再吞掉本局金币。只把金币入账到 G.meta.coins 并存档；
  // 不改 G.state / G.grade / G.best，所以不会把中途退出记成一次失败、也不影响评级与最高分（参考 settleMeta）；
  // G.coinCount 清零 → 随后 clearWorld/goMenu 再走一遍也不会双计。dying 也算局中（正常倒下 0.9s 后会 settleMeta(false)，提前按 R 同口径补上）。
  function bankRunCoins() {
    if ((G.state === 'play' || G.state === 'dying') && !G.train && G.meta && G.coinCount > 0) { settleMeta(false); G.coinCount = 0; }
  }
  function goMenu() {
    // 故事模式没有街机主菜单：Esc 回故事标题页，绝不把 player 置空
    if (STORY_MODE && ST) {
      ST.panel = null; ST.dlg = null;
      ST.ui = 'title'; ST.titleSel = 1;
      storySaveData();
      G.paused = false; G.boss = null; G.state = 'play';
      return;
    }
    bankRunCoins();
    clearWorld(); G.boss = null; G.player = null; G.state = 'menu'; G.paused = false;
    G.cam = 0; G.heroIdx = G.heroIdx; G.hero = HERO_LIST[G.heroIdx]; G.map = MAP_LIST[G.mapIdx];
  }

  // ---- 缩放归一化（与跑酷版一致：让各状态身高一致）；T-R1：跑动用 96×64 统一画布新帧，k 锁定 HERO_K（4 帧恒定、与待机等高） ----
  function computeHeroScales(h) {
    var ref = IMG[h.frames.idle[0]] ? IMG[h.frames.idle[0]].height : 59;
    var sc = { idle: HERO_K, run: HERO_K };   // run 锁定 HERO_K：run 帧同为 96×64 画布（脚底同一行），渲染身高 ≈ 待机（切状态不跳大小）
    ['jump', 'roll', 'attack', 'skill', 'ult', 'dead', 'bolt', 'dive', 'divebare'].forEach(function (st) {
      if (!h.frames[st]) return;
      var hs = h.frames[st].map(function (k) { return IMG[k] ? IMG[k].height : ref; }).sort(function (a, b) { return a - b; });
      var med = hs[Math.floor(hs.length / 2)] || ref;
      sc[st] = clamp(HERO_K * ref / med, HERO_K * 0.7, HERO_K * 1.32);
    });
    return sc;
  }
  function computeBossScales(b) {
    var sc = {};
    // flatScale：8 只 Boss 的 7 帧高度一致 → 用一个统一缩放（以 idle 帧为基准），
    // 避免「每个状态各自缩放到 targetH」导致换招时 Boss 忽大忽小（如蟾王 idle 0.90 / slam 0.98）
    if (b.flatScale) {
      var idv = b.frames.idle, iarr = Array.isArray(idv) ? idv : [idv];
      var ihs = iarr.map(function (k) { return IMG[k] ? IMG[k].height : 100; }).sort(function (a, b2) { return a - b2; });
      var base = clamp(b.targetH / (ihs[Math.floor(ihs.length / 2)] || 100), 0.6, 4.5);
      ['idle', 'windup', 'slam', 'slam2', 'skillA', 'skillB', 'rise', 'shield', 'hurt', 'enrage', 'burst'].forEach(function (st) {
        if (b.frames[st]) sc[st] = base;
      });
      return sc;
    }
    ['idle', 'windup', 'slam', 'slam2', 'skillA', 'skillB', 'rise', 'shield', 'hurt', 'enrage', 'burst'].forEach(function (st) {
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
    if (STORY_MODE) { if (ST) { ST.flags.muted = G.muted; storySaveData(); } return; }
    try {
      localStorage.setItem('coast_adv_v1', JSON.stringify({ hero: G.heroIdx, map: G.mapIdx, best: G.best, muted: G.muted, meta: G.meta }));
    } catch (e) { }
  }
  function loadSave() {
    if (STORY_MODE) return;
    try {
      var s = JSON.parse(localStorage.getItem('coast_adv_v1') || 'null');
      if (s) {
        G.heroIdx = clamp(s.hero || 0, 0, HERO_LIST.length - 1); G.mapIdx = clamp(s.map || 0, 0, MAP_LIST.length - 1);
        G.best = s.best || 0; G.muted = !!s.muted;
        // C2：局外成长（累计金币 / 永久强化 / 第 5 英雄解锁）
        if (s.meta) {
          G.meta.coins = s.meta.coins || 0;
          G.meta.hp = clamp(s.meta.hp || 0, 0, META_DEFS.hp.max);
          G.meta.atk = clamp(s.meta.atk || 0, 0, META_DEFS.atk.max);
          G.meta.gauge = clamp(s.meta.gauge || 0, 0, META_DEFS.gauge.max);
          G.meta.hero5 = !!s.meta.hero5;
        }
        if (!heroUnlocked(G.heroIdx)) G.heroIdx = 0;   // 存档里的英雄未解锁（如清了 meta）→ 回退首位
      }
    } catch (e) { }
  }

  // ==================== 输入 ====================
  var KEYMAP = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up', Space: 'up', ArrowDown: 'down', KeyS: 'down',
    KeyJ: 'attack', KeyZ: 'attack', KeyK: 'skill', KeyX: 'skill', KeyL: 'ult', KeyC: 'ult',
    ShiftLeft: 'dash', ShiftRight: 'dash',
    KeyP: 'pause', Escape: 'esc', Enter: 'confirm', NumpadEnter: 'confirm', KeyM: 'mute', KeyR: 'restart',
    // 阶段 C 新增：1~6（练习出招 / 三选一）、G 无敌、H 回满、T 练习模式、B 强化工坊
    Digit1: 't1', Digit2: 't2', Digit3: 't3', Digit4: 't4', Digit5: 't5', Digit6: 't6',
    KeyG: 'god', KeyH: 'heal', KeyT: 'train', KeyB: 'workshop',
    KeyE: 'interact', KeyQ: 'oilS', KeyF: 'oilB'
  };
  // 触屏虚拟按键（1280×720 逻辑坐标下的圆心/半径；仅触屏设备显示与响应）
  var JOY = { cx: 150, cy: 596, r: 62 };
  var TOUCH_BTNS = [
    { id: 'jump', key: 'up', x: 1052, y: 606, r: 46, label: '跳' },
    { id: 'attack', key: 'attack', x: 1178, y: 648, r: 52, label: '攻' },
    { id: 'roll', key: 'down', x: 930, y: 660, r: 42, label: '滚' },
    { id: 'skill', key: 'skill', x: 1108, y: 530, r: 40, label: '技' },
    { id: 'ult', key: 'ult', x: 982, y: 534, r: 40, label: '大' },
    { id: 'dash', key: 'dash', x: 852, y: 556, r: 38, label: '冲' },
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
      if (a === 'mute') { G.muted = !G.muted; saveState(); syncMuteBus(); if (!G.muted) sfx('ui_on'); return; }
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
      if (G.story) {
        var sdx = pt.x - 760, sdy = pt.y - 620;
        if (sdx * sdx + sdy * sdy <= (44 + 14) * (44 + 14)) return { id: 'act', key: 'interact', x: 760, y: 620, r: 44, label: '查' };
      }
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
      // B4：三选一打开时卡片热点优先（第 3 张卡压在右下「技 / 大」按钮圆上，必须先判卡片，否则点卡片会变成按技能）
      if (G.choice && tapHotspots(pt)) return;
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
      // B5（B-3）：触屏按钮主字/副字放大（触屏模式恒为 true，ts 对桌面不生效）
      txt(ctx, b.label, b.x, b.y + (sub ? -1 : 8), ts(b.r >= 50 ? 26 : 21), '#fff', { align: 'center', shadow: false });
      if (sub) txt(ctx, sub, b.x, b.y + (G.touch ? 20 : 17), ts(12), 'rgba(255,255,255,0.92)', { align: 'center', shadow: false, weight: 'normal' });
      ctx.restore();
    }
    if (G.story) {
      ctx.save(); ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.arc(760, 620, 44, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(8,12,22,0.68)'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,220,150,0.85)'; ctx.stroke();
      txt(ctx, '查', 760, 629, ts(24), '#ffe9a0', { align: 'center', shadow: false });
      ctx.restore();
    }
    ctx.restore();
  }
  function doAction(id) {
    if (id.indexOf('s_') === 0) { storyAction(id.slice(2)); return; }
    if (id.indexOf('pick') === 0) { pickUpgrade(parseInt(id.slice(4), 10)); return; }
    if (id.indexOf('hero') === 0) {
      var hi = parseInt(id.slice(4), 10);
      if (hi >= HERO_LIST.length) return;
      if (!heroUnlocked(hi)) { sfx('block'); G.metaOpen = true; addTextSafe('先在工坊解锁该英雄'); return; }   // 未解锁：点卡片直接打开工坊
      G.heroIdx = hi; G.hero = HERO_LIST[G.heroIdx]; saveState(); sfx('coin'); return;
    }
    if (id.indexOf('map') === 0) { G.mapIdx = parseInt(id.slice(3), 10); G.map = MAP_LIST[G.mapIdx]; saveState(); sfx('coin'); return; }
    if (id === 'start') { newRun(G.heroIdx, G.mapIdx); return; }
    if (id === 'resume') { G.paused = false; return; }
    if (id === 'restart') { bankRunCoins(); newRun(G.heroIdx, G.mapIdx); return; }   // 暂停面板「重新开始」走这里；结算面板点「再来一局」时 state 是 victory/defeat → bankRunCoins 不做事（不双计）
    if (id === 'menu') { goMenu(); return; }
    if (id === 'mute') { G.muted = !G.muted; saveState(); syncMuteBus(); if (!G.muted) sfx('ui_on'); return; }
    if (id === 'retryLoad') { if (G.state === 'loading') startLoading(); return; }
    if (id === 'continueLoad') { if (G.state === 'loading') enterMenu(); return; }
    // C2 强化工坊（菜单内）
    if (id === 'workshop') { G.metaOpen = !G.metaOpen; sfx('coin'); return; }
    if (id === 'meta_close') { G.metaOpen = false; return; }
    if (id === 'trainToggle') { G.train = !G.train; sfx('coin'); return; }
    if (id.indexOf('meta_') === 0) { buyMeta(id.slice(5)); return; }
  }
  // C2：花累计金币买永久强化 / 解锁第 5 英雄
  function buyMeta(key) {
    var D = META_DEFS[key]; if (!D || !G.meta) return;
    var lv = (key === 'hero5') ? (G.meta.hero5 ? 1 : 0) : (G.meta[key] || 0);
    if (lv >= D.max) { sfx('block'); return; }
    var cost = D.cost[lv];
    if (G.meta.coins < cost) { sfx('block'); addTextSafe('金币不足'); return; }
    G.meta.coins -= cost;
    if (key === 'hero5') G.meta.hero5 = true; else G.meta[key] = lv + 1;
    saveState(); sfx('upgrade');
  }
  // 菜单态没有世界坐标，用 G.metaMsg 提示
  function addTextSafe(str) { G.metaMsg = str; G.metaMsgT = 1.4; }
  function handleMenuInput() {
    if (G.just.workshop) { G.metaOpen = !G.metaOpen; sfx('coin'); }
    if (G.just.train) { G.train = !G.train; sfx('coin'); }
    // ← → 只在已解锁英雄间切换（heroUnlocked：前 4 位 + 雷戈默认可用 / 零·影需工坊 hero5）
    if (G.just.left) { var li = G.heroIdx; for (var k1 = 0; k1 < HERO_LIST.length; k1++) { li = (li + HERO_LIST.length - 1) % HERO_LIST.length; if (heroUnlocked(li)) break; } G.heroIdx = li; G.hero = HERO_LIST[G.heroIdx]; saveState(); sfx('coin'); }
    if (G.just.right) { var ri = G.heroIdx; for (var k2 = 0; k2 < HERO_LIST.length; k2++) { ri = (ri + 1) % HERO_LIST.length; if (heroUnlocked(ri)) break; } G.heroIdx = ri; G.hero = HERO_LIST[G.heroIdx]; saveState(); sfx('coin'); }
    if (G.just.up) { G.mapIdx = (G.mapIdx + MAP_LIST.length - 1) % MAP_LIST.length; G.map = MAP_LIST[G.mapIdx]; saveState(); sfx('coin'); }
    if (G.just.down) { G.mapIdx = (G.mapIdx + 1) % MAP_LIST.length; G.map = MAP_LIST[G.mapIdx]; saveState(); sfx('coin'); }
    if (G.just.confirm) { newRun(G.heroIdx, G.mapIdx); }
  }
  function handlePauseInput() {
    // Esc：真正返回主菜单（与按钮文案一致）；P / Enter：继续游戏
    if (G.just.esc || G.just.menu) { goMenu(); return; }
    if (G.just.pause || G.just.confirm) { G.paused = false; return; }
    if (G.just.restart) { bankRunCoins(); newRun(G.heroIdx, G.mapIdx); return; }   // 暂停态按 R：同 BUG-01，先存金币
  }
  function handleEndInput() {
    if (G.just.confirm || G.just.restart) { newRun(G.heroIdx, G.mapIdx); return; }
    if (G.just.pause || G.just.esc) { goMenu(); return; }
  }

  // ==================== 更新 ====================
  // C4：招式练习强制出招（按普通与狂暴技能的并集排列）
  function trainSkillList(b) {
    var d = b && b.def; if (!d) return TRAIN_ATTACKS;
    if (d.attacks && d.attacks.length && BOSS_SKILLS[d.attacks[0]]) {
      var list = d.attacks.slice();
      (d.attacksEnraged || []).forEach(function (n) { if (list.indexOf(n) < 0) list.push(n); });
      return list.slice(0, 6);
    }
    return TRAIN_ATTACKS;
  }
  function skillTitle(name) { var sk = BOSS_SKILLS[name]; return sk ? sk.name : (ATTACK_TITLE[name] || name); }
  function forceTrainAttack(i) {
    var b = G.boss; if (!b || b.dead) return;
    var list = trainSkillList(b);
    var name = list[i] || list[0] || 'meteor';
    var sk = BOSS_SKILLS[name];
    var wu = (sk && sk.windup) || 0.55;
    b.recoverT = 0; b.action = name; b.state = 'windup'; b.t = wu; b.bigT = 0; b.bigDur = wu;
    addText(b.x - 90, GY - 300, skillTitle(name) + '（练习）', b.def.color, 30);
    sfx((sk && sk.sfx) || TELE_SFX[name] || 'boss');
  }
  // C2：结算时把本局金币存入局外账户（失败也记），用于工坊永久强化
  function settleMeta(win) {
    if (G.train || !G.meta) return;
    G.meta.coins += G.coinCount + (win ? 5 : 0);
    saveState();
  }
  function update(dt) {
    // A1 命中停顿：时间冻结（逻辑 dt=0），画面照常渲染；停顿期间不消费输入，G.just 留到停顿结束后处理
    if (G.hitstop > 0) { if (dt > 0) G.hitstop = Math.max(0, G.hitstop - dt); return; }
    G.tGlobal += dt;
    if (G.shakeT > 0) G.shakeT -= dt;
    if (G.flashT > 0) G.flashT -= dt;
    if (G.metaMsgT > 0) G.metaMsgT = Math.max(0, G.metaMsgT - dt);
    if (G.banner) { G.banner.t += dt; if (G.banner.t >= G.banner.dur) G.banner = null; }
    if (G.state === 'loading') return;
    if (G.paused) { handlePauseInput(); G.just = {}; return; }
    if (G.state === 'menu') {
      G.cam = (Math.sin(G.tGlobal * 0.18) * 0.5 + 0.5) * 520;
      updateFx(dt); handleMenuInput(); G.just = {}; return;
    }
    if (G.story) { updateStory(dt); return; }
    if (G.state === 'victory' || G.state === 'defeat') { updateTimers(dt); updateFx(dt); handleEndInput(); G.just = {}; return; }
    // 暂停键：P 暂停；Esc 在游玩中同样暂停，在暂停态则直接回主菜单（见 handlePauseInput）
    if ((G.just.pause || G.just.esc) && G.state === 'play') { G.paused = true; G.just = {}; sfx('coin'); return; }
    if (G.state === 'play') {
      if (G.just.restart) { bankRunCoins(); newRun(G.heroIdx, G.mapIdx); G.just = {}; return; }   // 游玩中按 R：先存金币再重开
      // C1 三选一强化：世界暂停，点卡片或按 1 / 2 / 3 选择
      if (G.choice) {
        G.choice.t += dt;
        if (G.just.t1) pickUpgrade(0);
        else if (G.just.t2) pickUpgrade(1);
        else if (G.just.t3) pickUpgrade(2);
        updateTimers(dt); updateFx(dt);
        G.just = {}; return;
      }
      // C4 招式练习：1~6 强制 Boss 出招、G 开关无敌、H 回满状态、T 返回菜单
      if (G.train) {
        if (G.just.t1) forceTrainAttack(0);
        else if (G.just.t2) forceTrainAttack(1);
        else if (G.just.t3) forceTrainAttack(2);
        else if (G.just.t4) forceTrainAttack(3);
        else if (G.just.t5) forceTrainAttack(4);
        else if (G.just.t6) forceTrainAttack(5);
        if (G.just.god) { G.debug.invincible = !G.debug.invincible; addText(G.player.x, G.player.y - 150, G.debug.invincible ? '无敌：开' : '无敌：关', '#9fe8ff', 22); }
        if (G.just.heal) { G.player.hp = G.player.maxHp; G.player.gauge = 100; G.player.invuln = 1.0; addText(G.player.x, G.player.y - 150, '状态回满', '#9fe8ff', 22); sfx('heal'); }
        if (G.just.train) { goMenu(); G.train = false; G.just = {}; return; }   // 先 goMenu（G.train 仍为 true → 练习局金币不入账），再关训练标记
      }
      // P0-1 / A5 Boss 出场演出：锁玩家输入、冻结世界，只推进镜头右推 + 特效/计时器；区域名 + Boss 名大字见 drawBanner
      if (G.cine) {
        var c = G.cine; c.t += dt;
        var ck = Math.min(1, c.t / c.dur), ce = 1 - Math.pow(1 - ck, 3);
        G.cam = lerp(c.from, c.to, ce); G.camTarget = c.to;
        updateWeather(dt);
        updateTimers(dt); updateFx(dt);
        if (ck >= 1) G.cine = null;
        G.just = {}; return;
      }
      G.runT += dt;                                   // C5 评级：本局用时
      updateWeather(dt);                              // 天气粒子 / 雷暴落雷
      updatePlayer(dt);
      updateAxes(dt);                                 // 第 6 英雄：回旋雷斧投掷物（出/停/回）
      // B4：跨过 zone 边界 → 弹区域名大字（Boss 房等 Boss 醒来后不重复弹）
      if (G.player && G.map && G.map.zones) {
        var zi2 = zoneAt(G.player.x);
        if (zi2 !== G.zoneIdx) {
          G.zoneIdx = zi2;
          var zn2 = G.map.zones[zi2];
          if (!(G.boss && G.boss.awake && !G.boss.dead)) showBanner(zn2.name, zn2.sub, G.map.accent, 2.0);
        }
      }
      updateMobs(dt);
      updateBoss(dt);
      updateArena(dt);                                // Boss 战地形：裂隙喷发 / 平台
      updateHazards(dt);                              // Boss 专属技能场地物：吐息 / 地刺 / 地池 / 沙卷风 / 爆环
      updateProjectiles(dt);
      updateInteractables(dt);
      updateTimers(dt);
      updateFx(dt);
      // A3 相机跟随：按朝向前瞻 96px（80~120 区间）；Boss 醒着时锁进 Boss 房并取玩家/Boss 中点
      if (!G.cine) {
        if (G.player) {
          var look = G.player.face * 96;
          G.camTarget = clamp(G.player.x + look - W * 0.48, 0, WORLD_W - W);
        }
        if (G.boss && G.boss.awake && !G.boss.dead) {
          var midCam = clamp(((G.player ? G.player.x : 0) + (G.boss.x - 86)) * 0.5 - W * 0.5 + 70, BOSS_CAM, WORLD_W - W);
          G.camTarget = clamp(lerp(Math.max(G.camTarget, BOSS_CAM), midCam, 0.35), BOSS_CAM, WORLD_W - W);
        }
        G.cam = lerp(G.cam, G.camTarget, Math.min(1, dt * 7));
      }
      // Boss 死亡 → 通关（P2-16 金币结算：通关时每枚金币 ×50 换分；C5 评级；C2 存入局外金币）
      if (G.boss && G.boss.dead) {
        G.endT -= dt;
        if (G.endT <= 0) {
          G.coinBonus = G.coinCount * 50;
          G.score += 500 + G.coinBonus; G.state = 'victory'; sfx('win');
          G.grade = computeGrade(true);
          if (G.score > G.best) { G.best = G.score; saveState(); }
          settleMeta(true);
        }
      }
    } else if (G.state === 'dying') {
      if (G.just.restart) { bankRunCoins(); newRun(G.heroIdx, G.mapIdx); G.just = {}; return; }   // 倒下瞬间按 R：同口径把本局金币先存入（正常等 0.9s 也是 settleMeta(false)）
      updateWeather(dt); updateFx(dt); updateTimers(dt);
      if (G.player) { G.player.deadT += dt; G.player.vx = 0; }
      G.dyingT += dt;
      if (G.dyingT >= 0.9) {
        G.state = 'defeat'; G.grade = 'C';
        if (G.score > G.best) { G.best = G.score; saveState(); }   // 失败局也记录最高分
        settleMeta(false);
      }
    }
    G.just = {};
  }

  // ==================== 渲染：背景 / 地面 / 场景装饰 ====================
  // 2D 像素风三层视差背景 —— 远景 0.15（放大压暗）/ 中景 0.42 / 近景 0.80（像素废墟剪影）
  // 背景图是 640×360 像素网格图（assets/maps/*_px.webp），全程 imageSmoothingEnabled=false 最近邻放大
  // 叠加：天光渐变（按天气换色）、区域雾带、斜向光柱、上浮飘尘；每 zone 的视差透明度/雾色取自 zone.par
  var SKY_TINT = {
    rain: ['rgba(8,22,34,0.40)', 'rgba(12,26,36,0.14)', 'rgba(4,10,14,0.36)'],
    snow: ['rgba(60,84,110,0.26)', 'rgba(84,104,128,0.10)', 'rgba(28,40,56,0.32)'],
    storm: ['rgba(6,10,24,0.50)', 'rgba(10,16,28,0.20)', 'rgba(3,5,12,0.46)']
  };
  function drawBackground(ctx) {
    var img = IMG[G.map.key]; if (!img) return;
    var tint = G.map.tint || ['rgba(10,14,32,0.58)', 'rgba(14,16,30,0.22)', 'rgba(6,8,16,0.52)'];
    var fog = G.map.fog || 'rgba(70,95,140,0.20)';
    ctx.imageSmoothingEnabled = false;
    var L = G.map.bgLayers;
    if (L && L.on) {
      // ---- 三层视差（map.bgLayers 可选字段；没字段的图仍走下面老的单张静态）----
      // 远景：整幅背景按 0.10~0.15 微移；向右留 12% 溢出，位移取整且封顶 → 永远不会露出边缘或接缝
      var far = L.far != null ? L.far : 0.12, w2 = W * 1.12, maxOff = w2 - W;
      var off = -Math.min(maxOff, Math.max(0, (G.cam || 0) * far));
      ctx.drawImage(img, Math.round(off), 0, w2, H);
      // 中景 0.5 左右：贴地的小尺寸植被/栅栏；不再把 16px 建筑放大压黑当剪影
      drawBgPropLayer(ctx, L.mid, L.midPar != null ? L.midPar : 0.5, null);
      drawBgPropLayer(ctx, L.near, L.nearPar != null ? L.nearPar : 0.72, null);
    } else {
      // ---- 侧视背景整幅铺满（1280×720，固定不动；地面/平台/角色在它之上滚动）----
      ctx.drawImage(img, 0, 0, 1280, 720);
    }
    // 主题天光渐变（按地图 tint）
    var sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, tint[0]); sky.addColorStop(0.55, tint[1]); sky.addColorStop(1, tint[2]);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    // 雾带（贴着地面线，柔化背景与地面交界）
    var fogG = ctx.createLinearGradient(0, GROUND_TOP - 130, 0, GROUND_TOP + 20);
    fogG.addColorStop(0, 'rgba(0,0,0,0)'); fogG.addColorStop(1, fog);
    ctx.fillStyle = fogG; ctx.fillRect(0, GROUND_TOP - 130, W, 150);
    // 统一压暗，保证角色与弹幕可读
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(8,12,16,0.12)'); g.addColorStop(0.5, 'rgba(8,12,16,0.05)'); g.addColorStop(1, 'rgba(6,10,12,0.46)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  // 背景层：按视差系数随相机滚动的中/远景。底边默认贴地面 GY，可用 p.y 指定地平线、
  // p.dy 纵向微调（素材自带透明留白时），p.s 是目标高度（16px 原图别硬放大到上百）。
  function drawBgPropLayer(ctx, list, par, alpha) {
    if (!list || !list.length) return;
    var cam = G.cam || 0, i, p, sx, by;
    for (i = 0; i < list.length; i++) {
      p = list[i];
      sx = Math.round(p.x - cam * par);
      if (sx < -260 || sx > W + 260) continue;
      by = (p.y != null ? p.y : GY + 4) + (p.dy || 0);
      storyDraw(ctx, p.k, sx, by, p.s || 56, { alpha: p.a != null ? p.a : (alpha == null ? 1 : alpha), flip: !!p.f });
    }
  }
// ==================== 2D 像素地形（参考样例：亮草皮顶 + 沙土/砖石体 + 圆灌木/树）====================
  // 全部按 4px 像素格拼块绘制（离屏 canvas 缓存 + 最近邻），色板按地图分 3 套
  var PX = 4;
  var PXC = {};                             // 离屏像素缓存：key → canvas
  // 9 套地形色板（grass=地表主色 4 阶 / rim 地表底边 / base,light,dark 土体或路面体 / brick,brickHi,mortar 砖石层 / pebble 碎石、铆钉、警示线等点缀色）
  var THEME_PAL = {
    // 旧 3 图（草皮 + 土 + 砖）
    ruincity:  { grass: ['#2f7a3a', '#4fae3f', '#8fe04a', '#c8f76a'], rim: '#1c4426', base: '#c98f4e', light: '#e8b877', dark: '#8a5a2c', brick: '#8a4f24', brickHi: '#b0703a', mortar: '#3a2412', pebble: '#f2d49a' },
    overpass:  { grass: ['#3f6f66', '#63a68c', '#9ed6b4', '#d6f2e2'], rim: '#23424a', base: '#9aa7ae', light: '#cfdae0', dark: '#5f6c78', brick: '#4a5a68', brickHi: '#71869a', mortar: '#1f2a34', pebble: '#f2f7fb' },
    village:   { grass: ['#2b6a44', '#3f9a52', '#7bd65e', '#b8f07e'], rim: '#16382a', base: '#a8763f', light: '#d6a262', dark: '#6a4522', brick: '#6e4420', brickHi: '#96622f', mortar: '#2a180c', pebble: '#f0d089' },
    // 新 6 图
    highway:   { grass: ['#2c2c30', '#3e3e44', '#52525a', '#d8b84a'], rim: '#16161a', base: '#6a5a42', light: '#8a7452', dark: '#4a3e2c', brick: '#5a4a36', brickHi: '#6e5c44', mortar: '#241c14', pebble: '#9a8464' },
    industrial:{ grass: ['#3e3a38', '#504a46', '#665e58', '#867a6e'], rim: '#241f1c', base: '#5a5048', light: '#6e6258', dark: '#3e362e', brick: '#544a40', brickHi: '#665a4e', mortar: '#241c16', pebble: '#b0a088' },
    toxic:     { grass: ['#2a4a2c', '#3a5e38', '#4a7044', '#5e8454'], rim: '#162a18', base: '#3e4a2e', light: '#52603a', dark: '#28321a', brick: '#32401f', brickHi: '#42542a', mortar: '#16200e', pebble: '#9fe04a' },
    frozen:    { grass: ['#c8dcee', '#dceaf6', '#eaf4fc', '#f8fcff'], rim: '#8aa8c0', base: '#7e96aa', light: '#96aebf', dark: '#547086', brick: '#5e7a90', brickHi: '#7290a6', mortar: '#2e4252', pebble: '#f8fcff' },
    dunes:     { grass: ['#c8a068', '#d8b078', '#e8c088', '#f4d098'], rim: '#8a6a3e', base: '#c8a06a', light: '#d8b47c', dark: '#96763e', brick: '#8a6a3c', brickHi: '#a07c4a', mortar: '#4a3418', pebble: '#e8d0a0' },
    metro:     { grass: ['#33302c', '#403c36', '#4e4840', '#5c564c'], rim: '#1e1c18', base: '#4a443e', light: '#5a524a', dark: '#302a24', brick: '#3e3830', brickHi: '#504838', mortar: '#1c1812', pebble: '#e8c04a' }
  };
  var GRASS_PAL = {
    ruincity: ['#2f7a3a', '#4fae3f', '#a6e85a'],
    overpass: ['#3f6f66', '#63a68c', '#b8e6cc'],
    village: ['#2b6a44', '#3f9a52', '#8fe072'],
    highway: ['#7a5a3a', '#a8825a', '#d8a86a'],
    industrial: ['#5a3e2a', '#8a5a3a', '#ff9a4a'],
    toxic: ['#2a6a3a', '#4fa84a', '#9fe04a'],
    frozen: ['#8aa8c0', '#c0d8ea', '#f0f8ff'],
    dunes: ['#a8844a', '#c8a86a', '#e8c888'],
    metro: ['#2a4a3e', '#4a8a6e', '#8fe0b4']
  };
  // 主题 → 地面形态（buildGroundTop / drawGround 用）
  var GSTYLE_OF = { ruincity: 'grass', overpass: 'grass', village: 'grass', highway: 'asphalt', industrial: 'metal', toxic: 'moss', frozen: 'ice', dunes: 'sand', metro: 'tile' };
  function hash2(x, y) { var h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  // 地面「路面层」（y 505→606，101px ≈ 25 行）：按地图 gstyle 画不同形态
  // grass 草皮（旧 3 图）· asphalt 沥青路 · metal 钢板格栅 · moss 苔泥 · ice 冰雪 · sand 沙层 · tile 地铁地砖
  function buildGroundTop(id, variant) {
    var p = THEME_PAL[id] || THEME_PAL.highway;
    var gs = GSTYLE_OF[id] || 'grass';
    var cw = 128, ch = GROUND_BAND;
    var c = document.createElement('canvas'); c.width = cw; c.height = ch;
    var g = c.getContext('2d');
    g.fillStyle = p.base; g.fillRect(0, 0, cw, ch);
    var cols = cw / PX, rows = Math.ceil(ch / PX), cx, cy, rnd, col, h;
    for (cy = 0; cy < rows; cy++) {
      for (cx = 0; cx < cols; cx++) {
        rnd = hash2(cx + variant * 31, cy + 7);
        h = hash2(cx + variant * 17, 3);
        col = null;
        if (gs === 'grass') {
          // 旧 3 图：草皮顶（锯齿 + 垂落草根）→ 土 → 错缝砖
          if (cy === 0) col = rnd > 0.78 ? p.grass[2] : p.grass[3];
          else if (cy === 1) col = h > 0.6 ? p.grass[3] : p.grass[2];
          else if (cy === 2) col = rnd > 0.7 ? p.grass[2] : p.grass[1];
          else if (cy === 3) col = rnd > 0.55 ? p.grass[1] : p.grass[0];
          else if (cy === 4) col = p.grass[0];
          else if (cy === 5) col = h > 0.62 ? p.grass[0] : p.rim;
          else if (cy === 6) col = h > 0.62 ? p.rim : (rnd > 0.5 ? p.dark : p.base);
          else if (cy < 15) {
            col = rnd > 0.88 ? p.light : (rnd < 0.14 ? p.dark : p.base);
            if (cy === 7 && rnd > 0.55) col = p.light;
            if (hash2(cx * 3 + 1, cy * 5 + 2) > 0.985) col = p.pebble;
          }
        } else if (gs === 'asphalt') {
          // 废土公路：混凝土路缘 → 掉漆黄线 → 沥青（裂纹）→ 砂石垫层
          if (cy === 0) col = rnd > 0.5 ? p.grass[2] : p.grass[1];
          else if (cy === 1) col = (cx % 12) < 6 ? p.grass[3] : p.grass[0];
          else if (cy < 8) col = rnd > 0.93 ? p.rim : (rnd > 0.82 ? p.grass[2] : p.grass[0]);
          else if (cy < 10) col = p.rim;
          else if (cy < 15) {
            col = rnd > 0.85 ? p.light : (rnd < 0.18 ? p.dark : p.base);
            if (hash2(cx * 3 + 1, cy * 5 + 2) > 0.97) col = p.pebble;
          }
        } else if (gs === 'metal') {
          // 工业废墟：钢板顶（铆钉）→ 钢体横纹 → 格栅
          if (cy === 0) col = rnd > 0.55 ? p.grass[3] : p.grass[2];
          else if (cy === 1) col = (cx % 8 === 2) ? p.pebble : p.grass[1];
          else if (cy === 2) col = p.grass[0];
          else if (cy === 3) col = p.rim;
          else if (cy < 12) col = (cy % 3 === 0) ? p.dark : ((cx % 16 >= 14) ? p.rim : (rnd > 0.86 ? p.light : p.base));
          else if (cy < 15) col = ((cx + cy) % 2 === 0) ? p.base : p.dark;
        } else if (gs === 'moss') {
          // 生化毒沼：苔藓 → 湿泥 → 深泥（荧光点）
          if (cy === 0) col = rnd > 0.5 ? p.grass[3] : p.grass[2];
          else if (cy === 1) col = h > 0.5 ? p.grass[2] : p.grass[1];
          else if (cy === 2) col = rnd > 0.55 ? p.grass[1] : p.grass[0];
          else if (cy === 3) col = h > 0.6 ? p.grass[0] : p.rim;
          else if (cy === 4) col = p.rim;
          else if (cy < 12) col = hash2(cx * 5 + 3, cy * 3 + 1) > 0.965 ? p.pebble : (rnd > 0.75 ? p.light : (rnd < 0.2 ? p.dark : p.base));
          else if (cy < 25) col = rnd > 0.82 ? p.dark : (hash2(cx * 7, cy * 2) > 0.985 ? p.pebble : p.base);
        } else if (gs === 'ice') {
          // 核冬雪原：积雪 → 冰层（裂纹亮）→ 冰岩
          if (cy === 0) col = rnd > 0.45 ? p.grass[3] : p.grass[2];
          else if (cy === 1) col = p.grass[2];
          else if (cy === 2) col = h > 0.5 ? p.grass[2] : p.grass[1];
          else if (cy === 3) col = rnd > 0.75 ? p.grass[1] : p.grass[0];
          else if (cy === 4) col = p.grass[0];
          else if (cy === 5) col = h > 0.6 ? p.grass[0] : p.rim;
          else if (cy < 10) col = rnd > 0.9 ? p.pebble : (h > 0.5 ? p.light : p.base);
          else if (cy < 15) col = rnd > 0.86 ? p.pebble : (rnd < 0.2 ? p.dark : p.base);
        } else if (gs === 'sand') {
          // 沙海遗迹：亮沙脊 → 沙层横纹 → 砂岩砖（通用砖层）
          if (cy === 0) col = rnd > 0.55 ? p.grass[3] : p.grass[2];
          else if (cy === 1) col = h > 0.5 ? p.grass[2] : p.grass[1];
          else if (cy === 2) col = rnd > 0.6 ? p.grass[1] : p.grass[0];
          else if (cy < 13) col = (cy % 3 === 0) ? p.dark : (rnd > 0.8 ? p.light : p.base);
          else if (cy < 15) col = p.dark;
        } else if (gs === 'tile') {
          // 地铁暗窟：黄色警示边 → 瓷砖格 → 暗垫层
          if (cy === 0) col = (cx % 8) < 5 ? p.pebble : p.grass[1];
          else if (cy === 1) col = p.grass[2];
          else if (cy < 10) {
            var ty = (cy - 2) % 4, tx = cx % 8;
            if (ty === 3 || tx === 7) col = p.mortar;
            else if (ty === 0 && tx < 4) col = p.brickHi;
            else col = rnd > 0.85 ? p.light : p.base;
          } else if (cy < 15) col = rnd > 0.8 ? p.dark : p.base;
        }
        // 通用：15 行以下错缝砖（gstyle != grass 未指定时也从此处补）
        if (col == null && cy >= 15) {
          if (cy >= rows - 1) col = p.mortar;
          else {
            var br = Math.floor((cy - 15) / 3), by = (cy - 15) % 3;
            var bx2 = (cx + (br % 2 ? 3 : 0)) % 6;
            if (by === 2 || bx2 === 5) col = p.mortar;
            else if (by === 0 && bx2 < 2) col = p.brickHi;
            else col = rnd > 0.85 ? p.brickHi : p.brick;
          }
        }
        if (col == null) col = p.base;
        if (col) { g.fillStyle = col; g.fillRect(cx * PX, cy * PX, PX, PX); }
      }
    }
    return c;
  }
  // 地底层（606→720）：暗土 + 石块（压暗的砖石）
  function buildGroundUnder(id) {
    var p = THEME_PAL[id] || THEME_PAL.highway;
    var cw = 128, ch = H - GY - GROUND_BAND;
    var c = document.createElement('canvas'); c.width = cw; c.height = ch;
    var g = c.getContext('2d');
    g.fillStyle = p.mortar; g.fillRect(0, 0, cw, ch);
    for (var cy = 0; cy < ch / PX; cy++) {
      for (var cx = 0; cx < cw / PX; cx++) {
        var r = hash2(cx + 11, cy + 5), col = null;
        if (cy < 2) col = p.dark;
        else if (cy % 4 === 3) col = p.mortar;
        else if ((cx + (Math.floor(cy / 4) % 2) * 4) % 8 === 7) col = p.mortar;
        else if (r > 0.86) col = p.dark;
        else if (r < 0.3) col = p.brick;
        if (col) { g.fillStyle = col; g.fillRect(cx * PX, cy * PX, PX, PX); }
      }
    }
    return c;
  }
  function drawSnowCap(ctx, top, gy) {
    var cam = Math.round(G.cam), x0 = Math.floor(cam / 8) * 8;
    ctx.save();
    for (var x = x0; x < cam + W + 8; x += 8) {          // 地表顶缘积雪
      var h1 = hash2(Math.floor(x / 8), 71);
      ctx.fillStyle = 'rgba(236,244,255,0.94)';
      ctx.fillRect(x, top - 4, 8, 6);
      if (h1 > 0.45) ctx.fillRect(x, top + 2, 8, 4);
      if (h1 > 0.86) ctx.fillRect(x + 2, top + 6, 4, 4);
    }
    for (var x2 = x0; x2 < cam + W + 8; x2 += 8) {       // 脚线前沿雪堆
      var h2 = hash2(Math.floor(x2 / 8), 137);
      ctx.fillStyle = 'rgba(244,249,255,0.96)';
      ctx.fillRect(x2, gy - 2, 8, 4);
      if (h2 > 0.55) ctx.fillRect(x2, gy + 2, 8, 4);
      if (h2 > 0.9) ctx.fillRect(x2 + 2, gy - 6, 4, 4);
    }
    ctx.restore();
  }
  // 草飘动：沿脚线生成的像素草丛，随风（G.weather.wind）左右摆动，风越大摆幅越大
  function drawGrass(ctx, top, gy) {
    var cam = G.cam, w = G.weather, wind = w ? w.wind : 100;
    var pal = GRASS_PAL[G.map.theme] || GRASS_PAL.highway;
    var t = G.tGlobal;
    var start = Math.floor((cam - 40) / 26), end = Math.ceil((cam + W + 40) / 26);
    ctx.save();
    for (var idx = start; idx <= end; idx++) {
      var h1 = hash2(idx, 11), h2 = hash2(idx, 29);
      if (h1 < 0.24) continue;
      var bx = idx * 26 + Math.floor(h2 * 12);
      var hgt = 12 + Math.floor(h1 * 16);
      var sway = Math.sin(t * 2.3 + idx * 0.63) * (1.6 + wind * 0.035) + wind * 0.03;
      var base = gy + 2;
      for (var b = -1; b <= 1; b++) {
        var off = b * 4, hh = hgt - Math.abs(b) * 3;
        var lean = sway * (1 + b * 0.3) + b * 1.6;
        ctx.fillStyle = pal[b === 0 ? 2 : (b < 0 ? 0 : 1)];
        ctx.fillRect(Math.round((bx + off) / 2) * 2, base - hh, 2, hh);
        ctx.fillRect(Math.round((bx + off + lean) / 2) * 2, base - hh - 4, 2, 6);
      }
    }
    ctx.restore();
  }
  // 圆滚滚像素团（灌木 / 树冠共用）：4px 阶梯椭圆，上亮下暗
  function pixelBlob(ctx, cx, cy, r, cTop, cMid, cDark) {
    for (var dy = -r; dy <= r; dy += 4) {
      var hw = Math.sqrt(Math.max(0, r * r - dy * dy));
      hw = Math.round(hw / 4) * 4;
      if (hw < 4) continue;
      ctx.fillStyle = dy < -r * 0.35 ? cTop : (dy < r * 0.3 ? cMid : cDark);
      ctx.fillRect(Math.round((cx - hw) / 4) * 4, Math.round((cy + dy) / 4) * 4, hw * 2, 4);
    }
  }
  function drawPixelBush(ctx, x, b, pal, scale) {
    scale = scale || 1;
    var w = 48 * scale, h = 30 * scale;
    pixelBlob(ctx, x - w * 0.26, b - h * 0.45, h * 0.5, pal[2], pal[1], pal[0]);
    pixelBlob(ctx, x + w * 0.26, b - h * 0.45, h * 0.5, pal[2], pal[1], pal[0]);
    pixelBlob(ctx, x, b - h * 0.72, h * 0.62, pal[2], pal[1], pal[0]);
    ctx.fillStyle = pal[2];
    ctx.fillRect(Math.round((x - w * 0.1) / 4) * 4, Math.round((b - h * 1.22) / 4) * 4, 8, 4);
  }
  function drawPixelTree(ctx, x, b, pal) {
    var tw = 16, th = 108;
    ctx.fillStyle = '#3a2412'; ctx.fillRect(x - tw / 2 - 2, b - th, tw + 4, th);
    ctx.fillStyle = '#8a5a2c'; ctx.fillRect(x - tw / 2 + 2, b - th, 6, th);
    ctx.fillStyle = '#b07a3c'; ctx.fillRect(x - tw / 2 + 2, b - th, 2, th - 20);
    ctx.fillStyle = '#3a2412'; ctx.fillRect(x - tw / 2 - 8, b - 12, tw + 16, 12);       // 树根
    ctx.fillStyle = '#8a5a2c'; ctx.fillRect(x - tw / 2 - 4, b - 12, 6, 8);
    pixelBlob(ctx, x - 30, b - th - 16, 30, pal[2], pal[1], pal[0]);
    pixelBlob(ctx, x + 32, b - th - 12, 28, pal[2], pal[1], pal[0]);
    pixelBlob(ctx, x, b - th - 44, 42, pal[2], pal[1], pal[0]);
    pixelBlob(ctx, x - 22, b - th - 20, 24, pal[2], pal[1], pal[0]);
    ctx.fillStyle = pal[2];
    ctx.fillRect(Math.round((x - 18) / 4) * 4, Math.round((b - th - 78) / 4) * 4, 16, 8);  // 顶部亮斑
    ctx.fillRect(Math.round((x + 14) / 4) * 4, Math.round((b - th - 62) / 4) * 4, 12, 8);
  }
  // B1：单向平台（9 种 pstyle 外观：slab 沥青路板 / girder 钢梁 / cap 菌盖 / ice 冰台 / rock 砂岩 / tile 站台砖 / concrete 水泥楼板 / bridge 桥板 / wood 木桥）
  // 所有平台 20px 高，均用 4px 像素格拼块；Boss 战平台（pl.arena）沿用 Boss 主题色
  function drawPlatSlab(ctx, x, y, w, i, pal, kind) {
    var bx, hv;
    if (kind === 'wood') {
      // 旧图 3 木桥：草皮顶 + 横木板 + 暗底
      for (bx = 0; bx < w; bx += 4) {
        hv = hv2(bx, i);
        ctx.fillStyle = hv > 0.7 ? pal.grass[2] : pal.grass[3]; ctx.fillRect(x + bx, y, 4, 4);
        ctx.fillStyle = hv > 0.5 ? pal.grass[1] : pal.grass[0]; ctx.fillRect(x + bx, y + 4, 4, 4);
        ctx.fillStyle = ((bx / 4) % 3 === 0) ? pal.dark : (hv > 0.6 ? pal.light : pal.base); ctx.fillRect(x + bx, y + 8, 4, 8);
        ctx.fillStyle = pal.mortar; ctx.fillRect(x + bx, y + 16, 4, 4);
      }
      ctx.fillStyle = pal.mortar; ctx.fillRect(x + 12, y + 20, 8, 14); ctx.fillRect(x + w - 20, y + 20, 8, 14);
      for (bx = 8; bx < w - 8; bx += 32) { ctx.fillStyle = pal.dark; ctx.fillRect(x + bx, y + 9, 3, 6); }
    } else if (kind === 'bridge') {
      // 旧图 2 高架桥板：冰青草顶 + 混凝土 + 钢梁底
      for (bx = 0; bx < w; bx += 4) {
        hv = hv2(bx, i);
        ctx.fillStyle = hv > 0.7 ? pal.grass[2] : pal.grass[3]; ctx.fillRect(x + bx, y, 4, 4);
        ctx.fillStyle = hv > 0.5 ? pal.grass[0] : pal.grass[1]; ctx.fillRect(x + bx, y + 4, 4, 4);
        ctx.fillStyle = hv > 0.55 ? pal.light : pal.base; ctx.fillRect(x + bx, y + 8, 4, 4);
        ctx.fillStyle = hv > 0.5 ? pal.base : pal.dark; ctx.fillRect(x + bx, y + 12, 4, 4);
        ctx.fillStyle = pal.brick; ctx.fillRect(x + bx, y + 16, 4, 4);
      }
      for (bx = 10; bx < w - 10; bx += 24) { ctx.fillStyle = pal.mortar; ctx.fillRect(x + bx, y + 9, 4, 3); }
      ctx.fillStyle = pal.brick; ctx.fillRect(x + 14, y + 20, 8, 16); ctx.fillRect(x + w - 22, y + 20, 8, 16);
    } else if (kind === 'concrete') {
      // 旧图 1 水泥楼板：草顶 + 混凝土 + 砖底
      for (bx = 0; bx < w; bx += 4) {
        hv = hv2(bx, i);
        ctx.fillStyle = hv > 0.72 ? pal.grass[3] : pal.grass[2]; ctx.fillRect(x + bx, y, 4, 4);
        ctx.fillStyle = hv > 0.45 ? pal.grass[1] : pal.grass[0]; ctx.fillRect(x + bx, y + 4, 4, 4);
        ctx.fillStyle = hv > 0.6 ? pal.light : pal.base; ctx.fillRect(x + bx, y + 8, 4, 4);
        ctx.fillStyle = hv > 0.5 ? pal.base : pal.dark; ctx.fillRect(x + bx, y + 12, 4, 4);
        ctx.fillStyle = pal.brick; ctx.fillRect(x + bx, y + 16, 4, 4);
      }
      for (bx = 6; bx < w - 10; bx += 26) { ctx.fillStyle = pal.brickHi; ctx.fillRect(x + bx, y + 8, 6, 4); }
      ctx.fillStyle = pal.mortar; ctx.fillRect(x + 12, y + 20, 8, 16); ctx.fillRect(x + w - 20, y + 20, 8, 16);
    } else {
      // 废土公路（slab）：沥青面 + 掉漆黄中线 + 砂石垫层 + 支柱
      for (bx = 0; bx < w; bx += 4) {
        hv = hv2(bx, i);
        ctx.fillStyle = (bx % 32 < 16) ? pal.grass[3] : pal.grass[2]; ctx.fillRect(x + bx, y, 4, 4);
        ctx.fillStyle = hv > 0.75 ? pal.light : pal.grass[1]; ctx.fillRect(x + bx, y + 4, 4, 4);
        ctx.fillStyle = hv > 0.7 ? pal.light : pal.base; ctx.fillRect(x + bx, y + 8, 4, 4);
        ctx.fillStyle = hv > 0.5 ? pal.base : pal.dark; ctx.fillRect(x + bx, y + 12, 4, 4);
        ctx.fillStyle = pal.rim; ctx.fillRect(x + bx, y + 16, 4, 4);
      }
      for (bx = 4; bx < w - 6; bx += 40) { ctx.fillStyle = pal.dark; ctx.fillRect(x + bx, y + 8, 4, 8); }
      ctx.fillStyle = pal.mortar; ctx.fillRect(x + 14, y + 20, 8, 16); ctx.fillRect(x + w - 22, y + 20, 8, 16);
    }
  }
  function drawPlatGirder(ctx, x, y, w, i, pal) {
    var bx, hv;
    for (bx = 0; bx < w; bx += 4) {
      hv = hv2(bx, i);
      ctx.fillStyle = hv > 0.6 ? pal.grass[3] : pal.grass[2]; ctx.fillRect(x + bx, y, 4, 4);
      ctx.fillStyle = (bx % 16 === 4) ? pal.pebble : pal.grass[1]; ctx.fillRect(x + bx, y + 4, 4, 4);
      ctx.fillStyle = hv > 0.66 ? pal.dark : pal.base; ctx.fillRect(x + bx, y + 8, 4, 4);
      ctx.fillStyle = hv > 0.5 ? pal.dark : pal.mortar; ctx.fillRect(x + bx, y + 12, 4, 4);
      ctx.fillStyle = hv > 0.55 ? pal.base : pal.dark; ctx.fillRect(x + bx, y + 16, 4, 4);
    }
    ctx.fillStyle = pal.mortar; ctx.fillRect(x + 14, y + 20, 8, 18); ctx.fillRect(x + w - 22, y + 20, 8, 18);
    ctx.fillStyle = pal.dark; ctx.fillRect(x + 14, y + 20, 4, 18); ctx.fillRect(x + w - 22, y + 20, 4, 18);
    for (bx = 30; bx < w - 30; bx += 48) { ctx.fillStyle = pal.grass[0]; ctx.fillRect(x + bx, y + 8, 4, 8); }
  }
  function drawPlatCap(ctx, x, y, w, i, pal) {
    var bx, hv, t, off;
    for (bx = 0; bx < w; bx += 4) {
      hv = hv2(bx, i);
      t = Math.abs(bx + 2 - w / 2) / (w / 2);
      off = Math.round(t * t * 12 / 4) * 4;
      ctx.fillStyle = hv > 0.72 ? pal.grass[3] : pal.grass[2]; ctx.fillRect(x + bx, y + off, 4, 4);
      ctx.fillStyle = hv > 0.5 ? pal.grass[1] : pal.grass[2]; ctx.fillRect(x + bx, y + off + 4, 4, 4);
      ctx.fillStyle = hv > 0.6 ? pal.light : pal.dark; ctx.fillRect(x + bx, y + off + 8, 4, 4);
      ctx.fillStyle = pal.rim; ctx.fillRect(x + bx, y + off + 12, 4, 4);
    }
    for (bx = 8; bx < w - 8; bx += 22) {
      hv = hv2(bx + 3, i + 5);
      if (hv > 0.35) { ctx.fillStyle = pal.pebble; ctx.fillRect(x + bx, y + 2 + Math.round(Math.abs(bx - w / 2) / (w / 2) * 12 / 4) * 4, 4, 4); }
    }
    ctx.fillStyle = pal.dark; ctx.fillRect(x + w / 2 - 4, y + 14, 8, 18);
    ctx.fillStyle = pal.mortar; ctx.fillRect(x + w / 2 - 4, y + 14, 4, 18);
    ctx.fillStyle = pal.dark; ctx.fillRect(x + 16, y + 16, 4, 10); ctx.fillRect(x + w - 20, y + 16, 4, 10);
  }
  function drawPlatIce(ctx, x, y, w, i, pal) {
    var bx, hv, len;
    for (bx = 0; bx < w; bx += 4) {
      hv = hv2(bx, i);
      ctx.fillStyle = hv > 0.55 ? pal.grass[3] : pal.grass[2]; ctx.fillRect(x + bx, y, 4, 4);
      ctx.fillStyle = hv > 0.6 ? pal.grass[2] : pal.grass[1]; ctx.fillRect(x + bx, y + 4, 4, 4);
      ctx.fillStyle = hv > 0.7 ? pal.pebble : (hv > 0.4 ? pal.base : pal.light); ctx.fillRect(x + bx, y + 8, 4, 4);
      ctx.fillStyle = hv > 0.6 ? pal.light : pal.base; ctx.fillRect(x + bx, y + 12, 4, 4);
      ctx.fillStyle = hv > 0.5 ? pal.dark : pal.grass[0]; ctx.fillRect(x + bx, y + 16, 4, 4);
    }
    for (bx = 6; bx < w - 6; bx += 18) {
      hv = hv2(bx + 7, i + 11);
      len = 4 + Math.floor(hv * 10 / 4) * 4;
      ctx.fillStyle = pal.grass[2]; ctx.fillRect(x + bx, y + 20, 4, len);
      ctx.fillStyle = pal.grass[3]; ctx.fillRect(x + bx, y + 20, 4, 4);
    }
  }
  function drawPlatRock(ctx, x, y, w, i, pal) {
    var bx, hv;
    for (bx = 0; bx < w; bx += 4) {
      hv = hv2(bx, i);
      ctx.fillStyle = hv > 0.6 ? pal.grass[3] : pal.grass[2]; ctx.fillRect(x + bx, y, 4, 4);
      ctx.fillStyle = hv > 0.55 ? pal.grass[1] : pal.grass[0]; ctx.fillRect(x + bx, y + 4, 4, 4);
      ctx.fillStyle = hv > 0.6 ? pal.base : pal.dark; ctx.fillRect(x + bx, y + 8, 4, 8);
      ctx.fillStyle = hv > 0.5 ? pal.dark : pal.brick; ctx.fillRect(x + bx, y + 16, 4, 4);
    }
    for (bx = 12; bx < w - 12; bx += 30) {
      hv = hv2(bx + 3, i + 13);
      if (hv > 0.3) { ctx.fillStyle = pal.brick; ctx.fillRect(x + bx, y + 20, 8, 4); ctx.fillStyle = pal.mortar; ctx.fillRect(x + bx + 2, y + 24, 4, 4 + (hv > 0.6 ? 4 : 0)); }
    }
    ctx.fillStyle = pal.mortar; ctx.fillRect(x + 14, y + 20, 8, 16); ctx.fillRect(x + w - 22, y + 20, 8, 16);
  }
  function drawPlatTile(ctx, x, y, w, i, pal) {
    var bx, hv;
    for (bx = 0; bx < w; bx += 4) {
      hv = hv2(bx, i);
      ctx.fillStyle = (bx % 16 < 8) ? pal.pebble : pal.grass[2]; ctx.fillRect(x + bx, y, 4, 4);
      ctx.fillStyle = (bx % 16 === 4 || bx % 16 === 12) ? pal.mortar : (hv > 0.55 ? pal.light : pal.base); ctx.fillRect(x + bx, y + 4, 4, 8);
      ctx.fillStyle = hv > 0.55 ? pal.dark : pal.brick; ctx.fillRect(x + bx, y + 12, 4, 4);
      ctx.fillStyle = pal.mortar; ctx.fillRect(x + bx, y + 16, 4, 4);
    }
    for (bx = 10; bx < w - 10; bx += 36) { ctx.fillStyle = pal.grass[2]; ctx.fillRect(x + bx, y + 17, 8, 3); }
    ctx.fillStyle = pal.mortar; ctx.fillRect(x + 14, y + 20, 8, 16); ctx.fillRect(x + w - 22, y + 20, 8, 16);
    ctx.fillStyle = pal.brick; ctx.fillRect(x + 16, y + 20, 4, 16); ctx.fillRect(x + w - 20, y + 20, 4, 16);
  }
  function drawArenaPlatform(ctx, x, y, w, i) {
    var pal = THEME_PAL[G.map.theme] || THEME_PAL.highway;
    var cols = (G.arena && G.arena.cols) ? G.arena.cols : ['#9d6bff', '#e2ccff', '#221a3c'];
    var cTop = cols[1], cHi = cols[0], cMid = cols[0], cLow = cols[2], cDirt = cols[2], cDirt2 = cols[2], cDk = cols[2];
    var bx, hv, k;
    ctx.fillStyle = pal.mortar; ctx.fillRect(x + 12, y + 20, 8, 16); ctx.fillRect(x + w - 20, y + 20, 8, 16);
    for (bx = 0; bx < w; bx += 4) {
      hv = hash2((x + bx) / 4, 3 + i);
      ctx.fillStyle = hv > 0.7 ? cTop : cHi; ctx.fillRect(x + bx, y, 4, 4);
      ctx.fillStyle = hv > 0.45 ? cMid : cLow; ctx.fillRect(x + bx, y + 4, 4, 4);
      ctx.fillStyle = hv > 0.6 ? cDirt : cDirt2; ctx.fillRect(x + bx, y + 8, 4, 4);
      ctx.fillStyle = hv > 0.5 ? cDirt2 : cDk; ctx.fillRect(x + bx, y + 12, 4, 4);
      ctx.fillStyle = cDk; ctx.fillRect(x + bx, y + 16, 4, 4);
    }
    for (k = 6; k < w - 10; k += 28) { ctx.fillStyle = hv2(k, i) > 0.5 ? cMid : cLow; ctx.fillRect(x + k, y + 4, 8, 8); }
  }
  function drawPlatforms(ctx) {
    var theme = G.map.theme;
    var pal = THEME_PAL[theme] || THEME_PAL.highway;
    var ps = G.map.pstyle || 'slab';
    var snow = !!(G.weather && G.weather.type === 'snow');
    ctx.imageSmoothingEnabled = false;
    for (var i = 0; i < G.platforms.length; i++) {
      var pl = G.platforms[i];
      if (pl.x + pl.w < G.cam - 80 || pl.x > G.cam + W + 80) continue;
      var x = Math.round(pl.x), y = Math.round(pl.y), w = Math.round(pl.w), h = 20;
      if (pl.arena && G.arena) drawArenaPlatform(ctx, x, y, w, i);
      else if (ps === 'girder') drawPlatGirder(ctx, x, y, w, i, pal);
      else if (ps === 'cap') drawPlatCap(ctx, x, y, w, i, pal);
      else if (ps === 'ice') drawPlatIce(ctx, x, y, w, i, pal);
      else if (ps === 'rock') drawPlatRock(ctx, x, y, w, i, pal);
      else if (ps === 'tile') drawPlatTile(ctx, x, y, w, i, pal);
      else drawPlatSlab(ctx, x, y, w, i, pal, ps);
      if (snow && ps !== 'ice') { ctx.fillStyle = 'rgba(240,246,255,0.95)'; ctx.fillRect(x, y - 2, w, 4); for (var sx = 4; sx < w - 4; sx += 12) if (hash2(sx, i + 9) > 0.5) ctx.fillRect(x + sx, y + 2, 8, 4); }
      ctx.fillStyle = 'rgba(159,232,255,0.36)';
      ctx.fillRect(x + w / 2 - 1, y + h + 2, 2, 8); ctx.fillRect(x + w / 2 - 4, y + h + 7, 8, 2);
    }
  }
  function hv2(k, i) { return hash2((k / 4) | 0, 91 + i); }
  function drawGround(ctx) {
    // 地表线 = 脚底线 GY：草皮顶缘正好压在角色脚底，角色站在地表而不是埋在土里
    var top = GY, wx = Math.round(G.cam), id = G.map.theme;
    var tw = 128;
    var T = PXC['gt_' + id] || (PXC['gt_' + id] = [buildGroundTop(id, 0), buildGroundTop(id, 1)]);
    var U = PXC['gu_' + id] || (PXC['gu_' + id] = buildGroundUnder(id));
    ctx.imageSmoothingEnabled = false;
    var off = ((wx % tw) + tw) % tw;
    var baseIdx = Math.floor(wx / tw);
    for (var i = -1; i * tw < W + tw; i++) {
      var idx = baseIdx + i;
      var t = T[((idx % T.length) + T.length) % T.length];
      ctx.drawImage(t, i * tw - off, top);                  // 路面层（top→top+101）：草皮 + 沙土 + 砖石
      ctx.drawImage(U, i * tw - off, top + GROUND_BAND);    // 地底层（606→720）：暗土 + 碎石
    }
    // 可选地形层（map.terrain）：抬高的地台按 8px 阶梯画出来——碰撞用连续 h(x)，视觉是台阶
    var terr = G.map.terrain;
    if (terr && terr.length) {
      var step = 8, pal = THEME_PAL[id] || THEME_PAL.highway;
      for (var tx = -step; tx < W + step; tx += step) {
        var wxt = wx + tx, gv = groundYAt(wxt), lift = GY - gv;
        if (lift < 1) continue;
        var q = Math.round(lift / step) * step, ty = GY - q;
        var srcX = ((wxt % tw) + tw) % tw; if (srcX > tw - step) srcX = tw - step;
        ctx.drawImage(T[0], srcX, 0, step, GROUND_BAND, tx, ty, step, GROUND_BAND);
        ctx.fillStyle = pal.rim; ctx.fillRect(tx, ty, step + 1, 3);   // 台顶压边，读得出是台阶
        if (q > step) { ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(tx, ty + 3, 2, q); }  // 立面侧影
      }
    }
    ctx.fillStyle = 'rgba(8,10,6,0.42)'; ctx.fillRect(0, top - 2, W, 4);   // 脚线压暗
    var gs = GSTYLE_OF[id] || 'grass';
    if (gs === 'ice' || (G.weather && G.weather.type === 'snow')) drawSnowCap(ctx, top, top);
    if (gs === 'grass' || gs === 'moss' || gs === 'ice') drawGrass(ctx, top, top);
    var vg = ctx.createLinearGradient(0, H - 70, 0, H);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg; ctx.fillRect(0, H - 70, W, 70);
  }
  // ==================== 天气系统（按地图：map1 暴雨 / map2 风雪 / map3 雷暴）====================
  function initWeather() {
    var def = (G.map && G.map.weather) || { type: 'none', wind: 80, dark: 0 };
    var w = { type: def.type, name: def.name || '', wind: def.wind || 80, dark: def.dark || 0, t: 0, drops: [], flakes: [], splashes: [], boltT: 1.3, bolt: null, flash: 0 };
    var i, n;
    if (def.type === 'rain' || def.type === 'storm') {
      n = def.type === 'rain' ? 150 : 90;
      for (i = 0; i < n; i++) w.drops.push({ x: Math.random() * (W + 260) - 80, y: Math.random() * H, spd: 780 + Math.random() * 460, len: 12 + Math.random() * 16, a: 0.22 + Math.random() * 0.3, layer: i % 3 });
    } else if (def.type === 'snow') {
      n = 120;
      for (i = 0; i < n; i++) w.flakes.push({ x: Math.random() * W, y: Math.random() * H, r: 2 + (i % 3) * 2, spd: 34 + Math.random() * 66, ph: Math.random() * 6.28, amp: 10 + Math.random() * 26, a: 0.45 + Math.random() * 0.45, layer: i % 3 });
    }
    G.weather = w;
  }
  function updateWeather(dt) {
    var w = G.weather; if (!w || w.type === 'none') return;
    w.t += dt;
    var i, d, f;
    var gust = 1 + Math.sin(w.t * 0.6) * 0.35 + Math.sin(w.t * 1.7) * 0.15;
    var wind = w.wind * gust;
    if (w.type === 'rain' || w.type === 'storm') {
      for (i = 0; i < w.drops.length; i++) {
        d = w.drops[i];
        d.y += d.spd * dt; d.x += wind * dt * (0.6 + d.layer * 0.22);
        if (d.y > GROUND_TOP + 10 + d.layer * 6) {
          if (w.splashes.length < 46) w.splashes.push({ x: d.x, y: GROUND_TOP + 4 + (i % 4) * 2, t: 0, layer: d.layer });
          d.y = -20 - Math.random() * 60; d.x = Math.random() * (W + 260) - 80;
        }
        if (d.x > W + 60) d.x -= W + 200;
      }
      for (i = w.splashes.length - 1; i >= 0; i--) { w.splashes[i].t += dt; if (w.splashes[i].t > 0.24) w.splashes.splice(i, 1); }
    } else if (w.type === 'snow') {
      for (i = 0; i < w.flakes.length; i++) {
        f = w.flakes[i];
        f.y += f.spd * dt; f.x += (wind * 0.35 + Math.sin(w.t * 1.3 + f.ph) * 26) * dt;
        if (f.y > H + 6) { f.y = -8; f.x = Math.random() * W; }
        if (f.x > W + 8) f.x = -8; else if (f.x < -8) f.x = W + 8;
      }
    }
    if (w.type === 'storm') {
      w.boltT -= dt;
      if (w.boltT <= 0) strikeLightning();
      if (w.bolt) { w.bolt.t += dt; if (w.bolt.t >= w.bolt.life) w.bolt = null; }
    }
    if (w.flash > 0) w.flash = Math.max(0, w.flash - dt * 2.8);
  }
  function strikeLightning() {
    var w = G.weather; if (!w) return;
    var bx = 60 + Math.random() * (W - 120), x = bx, y = -8, pts = [{ x: bx, y: -8 }];
    while (y < GROUND_TOP - 20) {
      y += 24 + Math.random() * 42; x += (Math.random() - 0.5) * 74 + w.wind * 0.03;
      pts.push({ x: x, y: Math.min(y, GROUND_TOP + 6) });
    }
    w.bolt = { pts: pts, t: 0, life: 0.34 };
    w.flash = 1;
    w.boltT = 2.4 + Math.random() * 3.4;
    shake(0.16, 4);
    sfx('thunder_amb');
  }
  function drawWeatherBack(ctx) {
    var w = G.weather; if (!w || w.type === 'none') return;
    var i, d;
    if (w.dark > 0) { ctx.fillStyle = 'rgba(8,12,24,' + (w.dark * 0.55) + ')'; ctx.fillRect(0, 0, W, H); }
    if (w.type === 'rain' || w.type === 'storm') {
      ctx.save();
      for (i = 0; i < w.drops.length; i++) {
        d = w.drops[i];
        if (d.layer === 2) continue;              // 最前层放到前景层去画
        ctx.globalAlpha = d.a;
        ctx.fillStyle = w.type === 'storm' ? '#a8c4e8' : '#9fc0e8';
        ctx.fillRect(Math.round(d.x), Math.round(d.y), 2, Math.round(d.len * 0.55));
        ctx.fillRect(Math.round(d.x) + (w.wind > 110 ? 2 : 0), Math.round(d.y) + Math.round(d.len * 0.55), 2, Math.round(d.len * 0.45));
      }
      ctx.restore();
      ctx.save(); ctx.fillStyle = '#cfe2f8';     // 落地水花（像素小点）
      for (i = 0; i < w.splashes.length; i++) {
        var s = w.splashes[i], k = s.t / 0.24;
        ctx.globalAlpha = (1 - k) * 0.55;
        ctx.fillRect(Math.round(s.x - 2 - k * 4), s.y - Math.round(k * 6), 4, 2);
        ctx.fillRect(Math.round(s.x + 2 + k * 4), s.y - Math.round(k * 4), 2, 2);
      }
      ctx.restore();
    } else if (w.type === 'snow') {
      ctx.save();
      for (i = 0; i < w.flakes.length; i++) {
        d = w.flakes[i];
        if (d.layer === 2) continue;
        ctx.globalAlpha = d.a * (0.65 + 0.3 * d.layer);
        ctx.fillStyle = '#eef4ff';
        var fs = d.r * (1 + d.layer * 0.25);
        ctx.fillRect(Math.round(d.x), Math.round(d.y), fs, fs);
      }
      ctx.restore();
    }
    if (w.type === 'storm') {
      if (w.flash > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(190,215,255,' + (w.flash * 0.38) + ')'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
      if (w.bolt) {
        var b = w.bolt, bk = b.t / b.life, ba = (bk < 0.55 ? 1 : 1 - (bk - 0.55) / 0.45);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = ba;
        var p0 = b.pts[0];
        for (i = 1; i < b.pts.length; i++) {
          var p1 = b.pts[i];
          var segs = Math.max(1, Math.round((p1.y - p0.y) / 6));
          for (var s2 = 0; s2 < segs; s2++) {
            var tt = s2 / segs;
            var lx = p0.x + (p1.x - p0.x) * tt, ly = p0.y + (p1.y - p0.y) * tt;
            ctx.fillStyle = '#dff0ff';
            ctx.fillRect(Math.round(lx / 2) * 2 - 3, Math.round(ly / 2) * 2, 6, 4);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(Math.round(lx / 2) * 2 - 1, Math.round(ly / 2) * 2, 2, 4);
          }
          p0 = p1;
        }
        ctx.restore();
      }
    }
  }
  function drawWeatherFront(ctx) {
    var w = G.weather; if (!w || w.type === 'none') return;
    var i, d;
    ctx.save();
    if (w.type === 'rain' || w.type === 'storm') {
      for (i = 0; i < w.drops.length; i++) {
        d = w.drops[i]; if (d.layer !== 2) continue;
        ctx.globalAlpha = d.a * 1.15;
        ctx.fillStyle = w.type === 'storm' ? '#c4d8f4' : '#b8d2f0';
        ctx.fillRect(Math.round(d.x), Math.round(d.y), 2, Math.round(d.len));
        ctx.fillRect(Math.round(d.x) + (w.wind > 110 ? 2 : 0), Math.round(d.y) + Math.round(d.len), 2, 6);
      }
    } else if (w.type === 'snow') {
      for (i = 0; i < w.flakes.length; i++) {
        d = w.flakes[i]; if (d.layer !== 2) continue;
        ctx.globalAlpha = d.a * 0.95;
        ctx.fillStyle = '#ffffff';
        var fs2 = d.r * 1.8;
        ctx.fillRect(Math.round(d.x), Math.round(d.y), fs2, fs2);
      }
      var sg = ctx.createLinearGradient(0, H - 140, 0, H);
      sg.addColorStop(0, 'rgba(200,216,240,0)'); sg.addColorStop(1, 'rgba(200,216,240,0.16)');
      ctx.fillStyle = sg; ctx.fillRect(0, H - 140, W, 140);
    }
    ctx.restore();
  }

  // ==================== Boss 战地形（Boss 醒来后在竞技场升起主题地形）====================
  // 熔岩巨灵：黑曜石单向平台（站上去可躲地面冲击波）+ 熔岩裂隙；虚空吞噬者：虚空浮石台 + 虚空裂隙
  // 裂隙平时发光；Boss 狂暴后周期喷发：0.9s 预兆（感叹号 + 收缩圈）→ 0.5s 喷发（站地面裂隙内 1 伤，跳开/上台可躲）
  function buildArena(b) {
    var a = b && b.def && b.def.arena; if (!a || G.arena) return;
    var A = { theme: a.theme, cols: a.cols, platforms: [], fissures: [], enraged: false, eruptDelay: 0, t: 0 };
    var i, storyOffset = STORY_MODE ? BOSS_X - 2900 : 0;
    for (i = 0; i < a.platforms.length; i++) {
      var pl = { x: a.platforms[i].x + storyOffset, y: a.platforms[i].y, w: a.platforms[i].w, h: 16, arena: true };
      G.platforms.push(pl); A.platforms.push(pl);
    }
    for (i = 0; i < a.fissures.length; i++) {
      var fs = a.fissures[i];
      A.fissures.push({ x: fs.x + storyOffset, w: fs.w, cx: fs.x + storyOffset + fs.w / 2, state: 'idle', t: 0, cd: 0.6 + i * 0.8 });
    }
    G.arena = A;
  }
  function updateArena(dt) {
    var A = G.arena; if (!A) return;
    var b = G.boss; if (!b || b.dead) return;
    A.t += dt;
    if (!A.enraged) return;
    if (A.eruptDelay > 0) { A.eruptDelay -= dt; return; }
    var p = G.player, i;
    for (i = 0; i < A.fissures.length; i++) {
      var f = A.fissures[i];
      if (f.state === 'idle') {
        f.cd -= dt;
        if (f.cd <= 0) { f.state = 'warn'; f.t = 0.9; sfx('tele_meteor'); }
      } else if (f.state === 'warn') {
        f.t -= dt;
        if (f.t <= 0) {
          f.state = 'burst'; f.t = 0.5;
          sfx('wave_fire'); shakeTier('light');
          addParts(f.cx + rand(-f.w * 0.3, f.w * 0.3), GY - 10, 18, (A.cols && A.cols[0]) || '#b07cff', { spd1: 380, up: 460, life: 0.75 });
          if (p && !p.dead && Math.abs(p.x - f.cx) < f.w / 2 + 12 && p.y > GY - 84) hitPlayer(1, f.cx, 'v');
        }
      } else {
        f.t -= dt;
        if (f.t <= 0) { f.state = 'idle'; f.cd = 3.6 + rand(0, 1.8); }
      }
    }
  }
  function drawArenaTerrain(ctx) {
    var A = G.arena; if (!A) return;
    var col = (A.cols && A.cols.length === 3) ? A.cols : ['#a56bff', '#e2ccff', '#241040'];
    for (var i = 0; i < A.fissures.length; i++) {
      var f = A.fissures[i], x = f.x, w = f.w, y = GY;
      if (x + w < G.cam - 60 || x > G.cam + W + 60) continue;
      var pulse = 0.6 + 0.4 * Math.sin(A.t * 4 + i * 1.7);
      var hot = f.state === 'warn' ? 1.25 : (f.state === 'burst' ? 1.5 : (A.enraged ? 0.85 : 0.6));
      ctx.fillStyle = col[2]; ctx.fillRect(x, y - 14, w, 14);          // 像素锯齿裂纹
      for (var k = 0; k < w; k += 8) {
        var d = 2 + Math.floor(hash2((x + k) / 8, i) * 3) * 2;
        ctx.fillStyle = col[1]; ctx.fillRect(x + k, y - 8 - d, 8, 4);
        ctx.fillStyle = col[0]; ctx.fillRect(x + k + 2, y - 6 - d, 4, 4);
      }
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(1, 0.42 + 0.3 * pulse * hot);
      ctx.fillStyle = col[0]; ctx.fillRect(x + 6, y - 6, w - 12, 4);
      ctx.fillStyle = col[1]; ctx.fillRect(x + 12, y - 10, w - 24, 4);
      ctx.restore();
      if (f.state === 'warn') {
        ctx.save(); ctx.globalAlpha = 0.55 + 0.35 * Math.sin(G.tGlobal * 26);
        ctx.strokeStyle = col[1]; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(f.cx, y - 6, w / 2 + 10, 15, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
        txt(ctx, '!', f.cx, y - 48, 32, col[1], { align: 'center', stroke: 'rgba(0,0,0,0.85)', strokeW: 4 });
      }
    }
  }
  function drawArenaBurst(ctx) {
    var A = G.arena; if (!A) return;
    var col = (A.cols && A.cols[0]) || '#b07cff', col2 = (A.cols && A.cols[1]) || '#e2ccff';
    for (var i = 0; i < A.fissures.length; i++) {
      var f = A.fissures[i]; if (f.state !== 'burst') continue;
      var k = clamp(f.t / 0.5, 0, 1);
      var hh = 160 * (0.55 + 0.45 * (1 - k * 0.5));
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = clamp(0.85 * k + 0.15, 0, 1);
      for (var bx = 0; bx < f.w; bx += 12) {
        var h2 = hh * (0.55 + 0.45 * hash2(bx / 12 + i * 7, 5)) * (0.6 + 0.4 * Math.sin(k * 3.1));
        ctx.fillStyle = col; ctx.fillRect(f.x + bx + 2, GY - h2, 8, h2);
        ctx.fillStyle = col2; ctx.fillRect(f.x + bx + 4, GY - h2 * 0.68, 4, h2 * 0.68);
      }
      ctx.restore();
    }
  }

  // ==================== 光线效果（世界层 additive 辉光）====================
  function hexRgb(h) {
    if (!h || h.charAt(0) !== '#') return '255,255,255';
    if (h.length === 4) h = '#' + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2) + h.charAt(3) + h.charAt(3);
    var n = parseInt(h.slice(1), 16);
    return ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255);
  }
  function drawLights(ctx) {
    var p = G.player, b = G.boss, i, t = G.tGlobal;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    function glow(x, y, r, rgb, a) {
      if (r <= 0 || a <= 0) return;
      var g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(' + rgb + ',' + a + ')');
      g.addColorStop(1, 'rgba(' + rgb + ',0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    // 玩家：英雄主色微光（雷力状态切青色强光）
    if (p && !p.dead) {
      if (p.thunderT > 0) glow(p.x, p.y - 50, 190, '127,232,255', 0.30 + 0.08 * Math.sin(t * 12));
      else glow(p.x, p.y - 46, 130, hexRgb(p.def.color), 0.16 + 0.04 * Math.sin(t * 3));
      if (p.spdDashT > 0) glow(p.x, p.y - 40, 110, '159,232,255', 0.35);
    }
    // Boss 气场
    if (b && b.awake && !b.dead) glow(b.x - 86, GY - 120, b.enraged ? 320 : 250, hexRgb(b.def.color), (b.enraged ? 0.30 : 0.20) + 0.05 * Math.sin(t * 4));
    // 弹幕 / 陨石 / 冲击波
    for (i = 0; i < G.orbs.length; i++) { var o = G.orbs[i]; glow(o.x, o.y, 86, o.kind === 'void' ? '176,124,255' : '255,170,90', 0.34); }
    for (i = 0; i < G.meteors.length; i++) { var me = G.meteors[i]; glow(me.x, me.y, 110, '255,150,70', 0.42); }
    for (i = 0; i < G.waves.length; i++) { var wv = G.waves[i]; glow(wv.x, GY - 30, 130, wv.kind === 'lava' ? '255,130,60' : '176,124,255', 0.34); }
    // 预警圈：越接近落地越亮
    for (i = 0; i < G.warnRings.length; i++) { var r = G.warnRings[i]; var kk = 1 - clamp(r.t / (r.tMax || 0.95), 0, 1); glow(r.x, r.gy == null ? GY : r.gy, 70 + r.r * 0.6, '255,110,70', 0.10 + 0.20 * kk); }
    // 场景互动物：宝箱 / 金币 / 能量球
    for (i = 0; i < G.interactables.length; i++) {
      var it = G.interactables[i];
      if (it.x < G.cam - 150 || it.x > G.cam + W + 150) continue;
      if (it.kind === 'chest' && !it.open) glow(it.x, it.y - 30, 90, '255,209,102', 0.25 + 0.08 * Math.sin(t * 5 + it.x));
      else if (it.kind === 'coin') glow(it.x, it.y - 14, 44, '255,210,74', 0.28);
      else if (it.kind === 'orb') glow(it.x, it.y - 14, 64, '176,124,255', 0.3);
    }
    // 钩点紫光
    if (G.hero.mode === 'leap') for (i = 0; i < G.grapples.length; i++) { var gp = G.grapples[i]; if (gp.x > G.cam - 200 && gp.x < G.cam + W + 200) glow(gp.x, gp.y, 70, '176,124,255', 0.26); }
    // Boss 战地形：熔岩 / 虚空裂隙辉光
    if (G.arena) {
      var ac = (G.arena.cols && G.arena.cols[0]) ? hexRgb(G.arena.cols[0]) : '165,107,255';
      for (i = 0; i < G.arena.fissures.length; i++) {
        var f = G.arena.fissures[i];
        if (f.x + f.w < G.cam - 60 || f.x > G.cam + W + 60) continue;
        var hot = f.state === 'warn' ? 0.36 : (f.state === 'burst' ? 0.6 : (G.arena.enraged ? 0.26 : 0.16));
        glow(f.cx, GY - 6, f.w * 0.7 + 40, ac, hot + 0.05 * Math.sin(t * 5 + i));
      }
    }
    // 路灯暖光 + 光锥（DECOR 的 lamp）
    for (i = 0; i < DECOR.length; i++) {
      var d = DECOR[i]; if (d.kind !== 'lamp') continue;
      if (d.x < G.cam - 260 || d.x > G.cam + W + 260) continue;
      var fl = 0.85 + 0.15 * Math.sin(t * 9 + d.x * 0.01) * Math.sin(t * 2.3 + d.x);
      var lh = d.x + 20;
      glow(lh, GY - 98, 150, '255,196,120', 0.26 * fl);
      ctx.save(); ctx.globalAlpha = 0.11 * fl;
      var lg = ctx.createLinearGradient(0, GY - 98, 0, GY + 6);
      lg.addColorStop(0, 'rgba(255,206,140,1)'); lg.addColorStop(1, 'rgba(255,206,140,0)');
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.moveTo(lh - 8, GY - 98); ctx.lineTo(lh + 8, GY - 98); ctx.lineTo(lh + 70, GY + 6); ctx.lineTo(lh - 70, GY + 6); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // 雷暴闪电瞬间补光
    if (G.weather && G.weather.flash > 0) glow(G.cam + W * 0.5, 60, 900, '190,215,255', 0.18 * G.weather.flash);
    ctx.restore();
  }

  // 场景装饰：末世废土已全部融入 6 张侧视背景，不再在脚线叠加废车/路障/油桶/树/灌木/路灯（按用户要求删除）
  var DECOR = [];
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
      } else if (o.kind === 'tree') {
        ctx.globalAlpha = 0.96;
        drawPixelTree(ctx, x, b, GRASS_PAL[G.map.id] || GRASS_PAL.map1);
      } else if (o.kind === 'bush') {
        ctx.globalAlpha = 0.96;
        drawPixelBush(ctx, x, b, GRASS_PAL[G.map.id] || GRASS_PAL.map1, o.s || 1);
      } else if (o.kind === 'lamp') {
        // 像素路灯：灯柱 + 灯臂 + 灯头（暖光光晕与光锥由 drawLights 叠加）
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#0a0b0f'; ctx.fillRect(x - 6, b - 112, 12, 112);
        ctx.fillStyle = '#2c3140'; ctx.fillRect(x - 2, b - 108, 4, 104);
        ctx.fillStyle = '#0a0b0f'; ctx.fillRect(x - 4, b - 118, 26, 10);
        ctx.fillStyle = '#2c3140'; ctx.fillRect(x, b - 114, 20, 4);
        ctx.fillStyle = '#0a0b0f'; ctx.fillRect(x + 10, b - 110, 20, 12);
        ctx.fillStyle = '#ffcf7a'; ctx.fillRect(x + 12, b - 102, 16, 6);
        ctx.fillStyle = '#fff1c4'; ctx.fillRect(x + 14, b - 100, 12, 4);
        ctx.fillStyle = '#15171d'; ctx.fillRect(x - 10, b - 8, 20, 8);
      }
      ctx.globalAlpha = 1;
    }
  }

  // B2：钩点绘制（挂绳 + 发光钩环；夜织在 260px 内时高亮 + 虚线范围圈 +「钩索」提示）
  function drawGrapples(ctx) {
    var p = G.player, px = p ? p.x : -9999, py = p ? p.y - 40 : -9999;
    for (var i = 0; i < G.grapples.length; i++) {
      var g = G.grapples[i];
      if (g.x < G.cam - 300 || g.x > G.cam + W + 300) continue;
      var d = Math.sqrt((g.x - px) * (g.x - px) + (g.y - py) * (g.y - py));
      var hittable = !!(G.player && G.player.def.mode === 'leap' && d <= 260);
      var pulse = 0.5 + 0.5 * Math.sin(G.tGlobal * 4 + i);
      ctx.save();
      ctx.strokeStyle = 'rgba(30,24,44,0.85)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(g.x, 0); ctx.lineTo(g.x, g.y - 14); ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = hittable ? 0.95 : 0.6;
      ctx.strokeStyle = hittable ? '#ffe0ff' : '#b07cff'; ctx.lineWidth = hittable ? 5 : 3;
      ctx.beginPath(); ctx.arc(g.x, g.y, 16 + pulse * 3, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 0.35 + 0.25 * pulse;
      ctx.fillStyle = '#b07cff';
      ctx.beginPath(); ctx.arc(g.x, g.y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      if (hittable) {
        ctx.save();
        ctx.globalAlpha = 0.26; ctx.setLineDash([8, 10]); ctx.lineWidth = 4; ctx.strokeStyle = '#e2ccff';
        ctx.beginPath(); ctx.arc(g.x, g.y, 260, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]); ctx.restore();
        txt(ctx, G.touch ? '技能牵引' : 'K 牵引', g.x, g.y - 28, ts(16), '#e2ccff', { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 4 });   // B5 补齐：世界层提示字触屏 16→22
      }
    }
    // 夜织正在摆荡：画钩索连线
    if (p && p.grapple) {
      ctx.save(); ctx.strokeStyle = '#e2ccff'; ctx.lineWidth = 4; ctx.globalCompositeOperation = 'lighter';
      ctx.beginPath(); ctx.moveTo(p.grapple.x, p.grapple.y); ctx.lineTo(p.x, p.y - 60); ctx.stroke(); ctx.restore();
    }
  }
  // B3：可互动物绘制（油桶 / 木箱 / 宝箱 / 弹簧板 / 机关门 / 拉杆 / 金币 / 能量球）
  function drawBarrel(ctx, x, y, a) {
    var b = y + 2, bw = 42, bh = 58;
    shadow(ctx, x, 54, 0.36, y);
    ctx.fillStyle = '#120d0c'; ctx.fillRect(x - bw / 2 - 2, b - bh - 2, bw + 4, bh + 2);
    ctx.fillStyle = '#3a1512'; ctx.fillRect(x - bw / 2, b - bh, bw, bh);
    ctx.fillStyle = '#c8402a'; ctx.fillRect(x - bw / 2 + 5, b - bh, bw - 10, bh);
    ctx.fillStyle = '#e8644a'; ctx.fillRect(x - bw / 2 + 10, b - bh, 8, bh);
    ctx.fillStyle = '#8a2a1c'; ctx.fillRect(x - bw / 2, b - bh, 5, bh); ctx.fillRect(x + bw / 2 - 5, b - bh, 5, bh);
    ctx.fillStyle = '#2a100e'; ctx.fillRect(x - bw / 2 - 1, b - bh, bw + 2, 6); ctx.fillRect(x - bw / 2 - 1, b - 8, bw + 2, 6);
    ctx.fillStyle = '#ffd166'; ctx.fillRect(x - 9, b - bh / 2 - 8, 18, 17);
    // 爆炸警示图标（小火焰）
    ctx.fillStyle = '#ff7a3c'; ctx.fillRect(x - 3, b - bh / 2 - 4, 6, 9);
    ctx.fillStyle = '#fff2b0'; ctx.fillRect(x - 1, b - bh / 2, 2, 5);
  }
  function drawCrate(ctx, x, y) {
    var b = y + 2, w = 46, h = 44;
    shadow(ctx, x, 56, 0.34, y);
    ctx.fillStyle = '#1c120b'; ctx.fillRect(x - w / 2 - 2, b - h - 2, w + 4, h + 2);
    ctx.fillStyle = '#7a5230'; ctx.fillRect(x - w / 2, b - h, w, h);
    ctx.fillStyle = '#9b6a3c'; ctx.fillRect(x - w / 2 + 4, b - h + 4, w - 8, h - 8);
    ctx.fillStyle = '#6a4526'; ctx.fillRect(x - 3, b - h + 2, 6, h - 4); ctx.fillRect(x - w / 2 + 2, b - h / 2 - 3, w - 4, 6);
    ctx.fillStyle = '#c99a5c'; ctx.fillRect(x - w / 2, b - h, w, 4);
  }
  function drawChest(ctx, x, y, open, animT) {
    var b = y + 2, w = 52, h = 34, lift = open ? 10 : 0;
    shadow(ctx, x, 62, 0.38, y);
    ctx.fillStyle = '#1a120a'; ctx.fillRect(x - w / 2 - 2, b - h - 2, w + 4, h + 2);
    ctx.fillStyle = open ? '#8a6a2e' : '#b8862e'; ctx.fillRect(x - w / 2, b - h, w, h);
    ctx.fillStyle = open ? '#6b5222' : '#d9a441'; ctx.fillRect(x - w / 2 + 4, b - h + 4, w - 8, h - 8);
    // 盖子（打开时抬起）
    ctx.fillStyle = '#1a120a'; ctx.fillRect(x - w / 2 - 2, b - h - 12 - lift, w + 4, 12);
    ctx.fillStyle = open ? '#a47f36' : '#e0b04c'; ctx.fillRect(x - w / 2, b - h - 10 - lift, w, 9);
    ctx.fillStyle = '#ffd166'; ctx.fillRect(x - 5, b - h - 2, 10, 12);
    ctx.fillStyle = '#5a3d12'; ctx.fillRect(x - 2, b - h + 3, 4, 5);
    if (!open) {
      // 未开启：轻微闪光
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35 + 0.25 * Math.sin(G.tGlobal * 5 + x);
      ctx.fillStyle = '#ffe9a0'; ctx.fillRect(x + w / 2 - 10, b - h - 16, 3, 3); ctx.fillRect(x - w / 2 + 8, b - h - 20, 2, 2);
      ctx.restore();
    }
    if (animT > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = animT * 2; ctx.fillStyle = '#ffe9a0'; ctx.fillRect(x - w / 2 - 6, b - h - 16, w + 12, h + 22); ctx.restore(); }
  }
  function drawSpring(ctx, x, y, animT) {
    var b = y + 2, press = animT > 0 ? 8 : 0;
    ctx.fillStyle = '#14151c'; ctx.fillRect(x - 34, b - 10, 68, 10);
    ctx.fillStyle = '#5b6372'; ctx.fillRect(x - 30, b - 12 - (8 - press) * 0.5, 60, 6);
    // 弹簧线圈
    ctx.strokeStyle = '#9fe8ff'; ctx.lineWidth = 3;
    var top = b - 30 + press;
    for (var k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(x - 22, top + 6 + k * 6); ctx.lineTo(x + 22, top + 10 + k * 6); ctx.stroke(); }
    // 弹板
    ctx.fillStyle = '#ff8a3d'; ctx.fillRect(x - 30, top, 60, 8);
    ctx.fillStyle = '#ffe0a0'; ctx.fillRect(x - 30, top, 60, 3);
    txt(ctx, '↑', x, top - 6, ts(18), '#ffe0a0', { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 3 });   // B5 补齐：触屏 18→24
  }
  function drawGate(ctx, it) {
    var x = it.x, y = it.y, h = it.h || 100;
    if (it.open) {
      // 已开启：门板缩到顶部
      ctx.fillStyle = 'rgba(60,66,80,0.85)'; ctx.fillRect(x - 9, y - 4, 18, 12);
      ctx.fillStyle = 'rgba(159,232,255,0.55)'; ctx.fillRect(x - 7, y + 8, 14, 3);
      return;
    }
    ctx.fillStyle = '#10121a'; ctx.fillRect(x - 10, y - 6, 20, h + 6);
    ctx.fillStyle = '#3c4250';
    for (var k = 0; k < h; k += 14) ctx.fillRect(x - 7, y + k, 14, 9);
    ctx.fillStyle = '#ff8a3d'; ctx.fillRect(x - 7, y + h * 0.5 - 3, 14, 6);
    ctx.fillStyle = 'rgba(200,208,220,0.6)'; ctx.fillRect(x - 10, y - 6, 20, 4);
  }
  function drawLever(ctx, it) {
    var x = it.x, y = it.y + 2;
    shadow(ctx, x, 44, 0.3, it.y);
    ctx.fillStyle = '#14151c'; ctx.fillRect(x - 16, y - 12, 32, 12);
    ctx.fillStyle = '#5b6372'; ctx.fillRect(x - 12, y - 16, 24, 6);
    var ang = it.pulled ? 0.9 : -0.7;
    ctx.save(); ctx.translate(x, y - 14); ctx.rotate(ang);
    ctx.fillStyle = '#c8ccd8'; ctx.fillRect(-3, -34, 6, 34);
    ctx.fillStyle = it.pulled ? '#9fe8ff' : '#ff8a3d'; ctx.beginPath(); ctx.arc(0, -36, 7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    txt(ctx, it.pulled ? '已拉下' : '拉杆', x, y - 62, ts(14), it.pulled ? '#9fe8ff' : '#ffe0a0', { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 3 });   // B5 补齐：触屏 14→19
  }
  function drawInteractables(ctx) {
    for (var i = 0; i < G.interactables.length; i++) {
      var it = G.interactables[i], x = it.x, y = it.y;
      if (x < G.cam - 160 || x > G.cam + W + 160) continue;
      if (G.story && drawStoryInteractable(ctx, it)) continue;
      if (it.kind === 'barrel') { if (!it.dead) drawBarrel(ctx, x, y); }
      else if (it.kind === 'crate') { if (!it.dead) drawCrate(ctx, x, y); }
      else if (it.kind === 'chest') {
        drawChest(ctx, x, y, it.open, it.animT);
        if (it.tag) txt(ctx, it.tag, x, y - (it.open ? 44 : 62), ts(13), it.open ? 'rgba(255,255,255,0.45)' : '#ffe9a0', { align: 'center', stroke: 'rgba(0,0,0,0.75)', strokeW: 3 });
      }
      else if (it.kind === 'spring') { drawSpring(ctx, x, y, it.animT); }
      else if (it.kind === 'gate') { drawGate(ctx, it); }
      else if (it.kind === 'lever') { drawLever(ctx, it); }
      else if (it.kind === 'coin') {
        var cy = y - 14 + Math.sin(it.t * 8) * 3;
        ctx.save(); ctx.globalAlpha = it.t > 11 ? 0.4 : 1;
        ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.arc(x, cy, 11, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#b07a10'; ctx.beginPath(); ctx.arc(x, cy, 5.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(x - 2, cy - 8, 3, 7);
        ctx.restore();
      } else if (it.kind === 'orb') {
        var oy = y - 14 + Math.sin(it.t * 6) * 4;
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.85;
        ctx.fillStyle = 'rgba(176,124,255,0.45)'; ctx.beginPath(); ctx.arc(x, oy, 15, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#e2ccff'; ctx.beginPath(); ctx.arc(x, oy, 7, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
  }

  // 区段路标系统（B4）：每个 zone 入口一根路牌（区域名 + 箭头），Boss 房入口是红色警示牌
  function drawSigns(ctx) {
    var b = GY + 2;
    var zs = G.map.zones || [];
    if (G.boss && G.boss.awake && !G.boss.dead) return;   // Boss 房开战后收起路标，避免挡在竞技场左侧
    for (var zi = 1; zi < zs.length; zi++) {
      var z = zs[zi], isBoss = (zi === zs.length - 1);
      var sx = z.x0 - 6;
      if (sx < G.cam - 200 || sx > G.cam + W + 200) continue;
      var text = isBoss ? 'BOSS →' : z.name + ' →';
      var col = isBoss ? '#ff6b5a' : G.map.accent;
      ctx.fillStyle = '#1a1c24'; ctx.fillRect(sx - 4, b - 120, 8, 120);
      var bw2 = Math.max(132, text.length * 22 + 34);
      roundRect(ctx, sx - bw2 / 2, b - 168, bw2, 44, 8);
      ctx.fillStyle = isBoss ? 'rgba(160,40,30,0.88)' : 'rgba(16,20,32,0.88)'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = isBoss ? '#ffb3a8' : col; ctx.stroke();
      txt(ctx, text, sx, b - 138, 20, '#fff', { align: 'center' });
    }
  }

  // ==================== 渲染：实体 ====================
  function drawPlayer(ctx) {
    var p = G.player; if (!p) return;
    var h = p.def, F = h.frames, K = h.scales || h.scales_;
    var gnd = p.groundY || GY;
    var air = gnd - p.y;
    shadow(ctx, p.x, 48 * (1 - Math.min(0.5, air / 460)), 0.42 - Math.min(0.2, air / 1200), gnd);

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
    // 帧序统一按「状态进度 × 帧数」取（现有英雄 2~3 帧/状态行为不变；雷戈 6/8 帧动作能完整播完）
    if (p.dead) { key = F.dead[Math.min(F.dead.length - 1, Math.floor(p.deadT / 0.12))]; k = K.dead; flip = false; }
    else if (p.ultT > 0) { var pu = clamp((0.9 - p.ultT) / 0.9, 0, 0.999); key = F.ult[Math.min(F.ult.length - 1, Math.floor(pu * F.ult.length))]; k = K.ult; }
    else if (p.skillT > 0) { var ps = clamp((0.5 - p.skillT) / 0.5, 0, 0.999); key = F.skill[Math.min(F.skill.length - 1, Math.floor(ps * F.skill.length))]; k = K.skill; }
    else if (p.attackT > 0) {
      var pa = clamp((p.attackDur - p.attackT) / Math.max(0.01, p.attackDur), 0, 0.999);
      if (p.airAtk && F.dive) {
        // 雷戈空中下雷：dive 帧（雷力状态空手用 divebare）；其他英雄沿用 attack 帧
        var df = (p.thunderT > 0 && F.divebare) ? F.divebare : F.dive;
        key = df[Math.min(df.length - 1, Math.floor(pa * df.length))]; k = K.dive || K.attack;
      } else if (p.thunderT > 0 && F.bolt) {
        key = F.bolt[Math.min(F.bolt.length - 1, Math.floor(pa * F.bolt.length))]; k = K.bolt;
      } else {
        key = F.attack[Math.min(F.attack.length - 1, Math.floor(pa * F.attack.length))]; k = K.attack;
      }
    }
    else if (p.rolling && p.onGround) { var ri = Math.min(4, Math.floor(p.rollT / ROLL_TIME * 5)); key = F.roll[Math.min(ri, F.roll.length - 1)]; k = K.roll; }
    else if (!p.onGround) {
      if (p.jumpT < 0.07) key = F.jump[0];
      else if (p.vy < -360) key = F.jump[1];
      else if (p.vy < 0) key = F.jump[2];
      else if (p.vy < 420) key = F.jump[2];
      else key = F.jump[3];
      k = K.jump;
    } else if (p.landT > 0) { key = F.jump[4]; k = K.jump; }
    else if (Math.abs(p.vx) > 30) {
      // 贴图修正：跑步帧（run 帧，96×64 统一画布）素材原生朝「右」，与待机/跳跃/施法帧（原生朝左）相反
      // → 跑动时向右移动不翻、向左移动才翻（flip = face < 0），与移动方向一致
      var i2 = Math.floor(p.runT * 11) % F.run.length; key = F.run[i2]; k = K.run; flip = p.face < 0;
    }
    else { key = F.idle[Math.floor(G.tGlobal * 8) % F.idle.length]; k = K.idle; }   // 雷戈待机 6 帧呼吸循环（其他英雄 idle 只有 1 帧）
    // 第 6 英雄：雷力状态光环（6 帧循环像素特效，叠在角色身后）
    var auraFx = h.fx && h.fx.aura;
    if (auraFx && p.thunderT > 0 && !p.dead) {
      var am = IMG[auraFx[Math.floor(G.tGlobal * 12) % auraFx.length]];
      if (am) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.62 + 0.2 * Math.sin(G.tGlobal * 9);
        ctx.imageSmoothingEnabled = false;
        var aw = am.width * 1.9, ah = am.height * 1.9;
        ctx.drawImage(am, p.x - aw / 2, p.y - 54 - ah / 2, aw, ah);
        ctx.restore();
      }
    }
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
    var h6m = heroById('leige'), L6stun = (h6m && h6m.fx) ? h6m.fx.stun : null;
    for (var i = 0; i < G.mobs.length; i++) {
      var m = G.mobs[i]; if (m.dead) continue;
      var D = m.def, F = D.frames, gy = mobGroundY(m);
      var bob = 0, key;
      // 朝向：默认素材原生朝左；artRight=true 的素材原生朝右；atkArtRight 表示攻击帧与待机帧方向相反
      var isWindup = m.state === 'windup';
      var artRight = (isWindup && D.atkArtRight != null) ? !!D.atkArtRight : !!D.artRight;
      var flip = artRight ? (m.face < 0) : (m.face > 0);
      // 浮空硬直（第三段连击 / 油桶击飞）
      var fy = m.flung > 0 ? -Math.sin((1 - m.flung / 0.4) * Math.PI) * 46 : 0;
      // 自爆词缀读条：闪红 + 倒计时
      if (m.state === 'boom') {
        var bk = Math.max(0, m.boomT / 0.65);
        shadow(ctx, m.x, 48, 0.3, gy);
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 + 0.35 * Math.sin(G.tGlobal * 30);
        ctx.fillStyle = '#ff6b5a';
        ctx.beginPath(); ctx.ellipse(m.x, (m.fly ? gy - D.cy : gy - D.hh), 30 + (1 - bk) * 26, 30 + (1 - bk) * 26, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        txt(ctx, m.boomT.toFixed(1), m.x + (Math.random() - 0.5) * 5 * (1 - bk), (m.fly ? gy - D.cy : gy - 110), 26, '#ff6b5a', { align: 'center', stroke: 'rgba(0,0,0,0.85)', strokeW: 4 });
        continue;
      }
      var guardOn = m.state === 'guard';
      if (D.fly) {
        bob = Math.sin(m.t * 7 + m.bob) * 5;
        key = D.sheet ? storyMobFrame(m) : isWindup ? F.attack[m.stateT > .18 ? 0 : F.attack.length - 1] : F.idle[Math.floor(m.t * 4) % F.idle.length];
        shadow(ctx, m.x, 44, 0.2, gy);
        drawSpriteC(ctx, key, m.x, gy - D.cy + bob + fy, D.k, flip);   // 飞行怪也按 m.face 翻转（原来写死 false，永远朝一个方向）
      } else {
        key = D.sheet ? storyMobFrame(m) : m.state === 'windup' ? F.attack[m.stateT > .16 ? 0 : F.attack.length - 1] : F.idle[Math.floor(m.t * 6) % F.idle.length];
        shadow(ctx, m.x, 66, 0.36, gy);
        drawSprite(ctx, key, m.x, gy + fy, D.k, flip);
        if (m.state === 'windup') {
          ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55;
          ctx.fillStyle = (D.ai === 'ranged') ? '#9fe04a' : '#ffcf8a';
          ctx.beginPath(); ctx.arc(m.x + m.face * 18, gy - 92 + fy, 12, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        }
      }
      var cx = m.x, cy = (D.fly ? gy - D.cy + bob : gy - D.hh) + fy;
      // B6 状态提示：格挡气泡 / 巡逻 / 后撤
      if (guardOn) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 + 0.2 * Math.sin(G.tGlobal * 14);
        ctx.strokeStyle = '#9fd8ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, 40, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      }
      var tag = guardOn ? '格挡' : (m.state === 'patrol' ? '巡逻' : (m.state === 'retreat' ? '后撤' : ''));
      if (D.sheet) tag = D.name + (tag ? ' · ' + tag : '');
      // 标签避开高清帧头顶和飞行怪的旋翼。
      var spriteHeight = IMG[key] ? IMG[key].height * D.k : D.hh * 2;
      var tagY = (D.fly ? cy - spriteHeight / 2 : gy + fy - spriteHeight) - 10;
      // B5（B-3）：敌人状态标签 / 精英名 14→19（触屏放大），行距同步 18→21 防叠字
      if (tag) { txt(ctx, tag, cx, tagY, ts(14), guardOn ? '#9fd8ff' : 'rgba(255,255,255,0.68)', { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 3 }); tagY -= (G.touch ? 21 : 18); }
      // B6 精英词缀：光环 + 词缀名 + 护盾泡
      if (m.affix) {
        var AD = AFFIX_DEFS[m.affix];
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55 + 0.2 * Math.sin(G.tGlobal * 5 + m.bob);
        ctx.strokeStyle = AD.color; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.ellipse(cx, gy + 4, D.hw + 18, 10, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
        txt(ctx, '精英·' + AD.name, cx, tagY, ts(14), AD.color, { align: 'center', stroke: 'rgba(0,0,0,0.85)', strokeW: 3 });
        tagY -= (G.touch ? 21 : 18);
        if (m.affix === 'shield' && m.shieldCharge > 0) {
          ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.42;
          var sim = IMG[FXK('shield_blue')];
          if (sim) ctx.drawImage(sim, cx - 44, cy - 54, 88, 94);
          ctx.restore();
        }
      }
      // 第 6 英雄：被「感电」眩晕的小怪头顶眩晕特效（6 帧循环，共用 hero6_leige/fx/stun）
      if (m.stunT > 0 && L6stun) {
        var stm = IMG[L6stun[Math.floor(G.tGlobal * 11) % L6stun.length]];
        if (stm) { ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(stm, cx - 24, tagY - 44, 48, 48); ctx.restore(); tagY -= 44; }
      }
      // 受击白闪
      if (m.hitFlash > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx, cy, 22, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
      // 小血条
      if (m.hp < m.maxHp) {
        var bw = 46, bh = 5, bx = cx - bw / 2, by = tagY - bh;
        ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
        ctx.fillStyle = m.affix ? AFFIX_DEFS[m.affix].color : '#ff6b5a'; ctx.fillRect(bx, by, bw * clamp(m.hp / m.maxHp, 0, 1), bh);
      }
    }
  }

  // 按当前招式选择动作帧。
  function drawBoss(ctx) {
    var b = G.boss; if (!b) return;
    if (b.def.guardian) { storyDrawGuardian(ctx, b); return; }
    var D = b.def, F = D.frames, K = D.scales || {};
    if (b.dead && b.deadT > 0.6) return;
    // 以原画朝向为准，朝左攻击时镜像朝右的原画。
    var flip = D.artRight ? (b.face < 0) : (b.face > 0);
    // 护盾泡
    if (b.shield) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.4 + 0.12 * Math.sin(G.tGlobal * 8);
      var sIm = IMG[FXK('shield_blue')];
      if (sIm) ctx.drawImage(sIm, b.x - 190, GY - 300, 380, 320);
      ctx.restore();
    }
    var key, k;
    if (b.shield) { key = F.shield || F.idle[0]; k = K.shield || K.idle; }
    else if (b.stunT > 0) { key = F.hurt || F.idle[0]; k = K.hurt || K.idle; }
    else if (b.state === 'recover') { key = F.hurt || F.idle[0]; k = K.hurt || K.idle; }   // B5 破绽窗口：受击姿态
    else if (b.state === 'windup') { key = F.windup[Math.floor(b.bigT * 12) % F.windup.length]; k = K.windup || K.idle; }
    else if (b.state === 'cast') {
      // 出招帧取专属技能的关键帧槽（skillA=f05 / skillB=f06 / slam=f03 / slam2=f04 / enrage=f07）
      var bsk = BOSS_SKILLS[b.action];
      var ck = (bsk && bsk.frame) || BCAST[b.action] || 'slam';
      key = F[ck] || F.slam; k = K[ck] || K.slam || K.idle;
    }
    else if (b.enraged && Math.floor(G.tGlobal * 6) % 2 === 0 && F.enrage) { key = F.enrage; k = K.enrage || K.idle; }
    else if (b.introT > 0 && F.rise) { key = F.rise; k = K.rise || K.idle; }
    else { key = F.idle[Math.floor(G.tGlobal * 2.2) % F.idle.length]; k = K.idle; }
    shadow(ctx, b.x, 210, 0.42);
    drawSprite(ctx, key, b.x, GY + 8, k, flip);
    // 受击白闪
    if (b.hitFlash > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.32; ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.ellipse(b.x, GY - 110, 88, 110, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    // 冰冻 / 凝滞覆盖
    if (b.stunT > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.22; ctx.fillStyle = '#7fd4ff';
      ctx.beginPath(); ctx.ellipse(b.x, GY - 110, 96, 120, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      // 第 6 英雄：眩晕特效（青蓝电弧环 + 四角星，6 帧循环）叠在 Boss 头顶
      var h6s = heroById('leige'), stk = (h6s && h6s.fx) ? h6s.fx.stun : null;
      if (stk) {
        var stim = IMG[stk[Math.floor(G.tGlobal * 11) % stk.length]];
        if (stim) { ctx.save(); ctx.imageSmoothingEnabled = false; ctx.globalAlpha = 0.95; ctx.drawImage(stim, b.x - 46, GY - 306, 92, 92); ctx.restore(); }
      }
    }
    // B5 破绽窗口：头顶金色碎裂标记 + 脉动提示
    if (b.state === 'recover' && !b.dead) {
      var pu = 0.5 + 0.5 * Math.sin(G.tGlobal * 18);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55 + 0.3 * pu;
      ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(b.x, GY - 250, 34 + pu * 8, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      txt(ctx, '破绽!', b.x, GY - 290, 34, '#ffe066', { align: 'center', stroke: 'rgba(0,0,0,0.9)', strokeW: 5 });
      // 破绽倒计时条
      var rk = clamp(b.recoverT / (b.recoverDur || .58), 0, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(b.x - 60, GY - 276, 120, 6);
      ctx.fillStyle = '#ffe066'; ctx.fillRect(b.x - 60, GY - 276, 120 * rk, 6);
    }
  }

  // B6：统一预警语言 —— meteor（Boss 陨石，红）/ rock（石魔像抛石，橙褐）/ blast（精英自爆，紫红）
  // k：0→1 收缩；dropped=true 表示预警圈出现时落石/爆炸已启程（预警与伤害时间对齐）
  function drawWarnings(ctx) {
    // 主题落石多圈同落：只给离玩家最近的那一圈一个「跳」提示，避免满屏文字糊成一团
    var nearR = null, nearD = 1e9;
    for (var q = 0; q < G.warnRings.length; q++) {
      var rq = G.warnRings[q];
      if (rq.dropped && (rq.kind || 'meteor') === 'meteor') { var dq = Math.abs(rq.x - G.player.x); if (dq < nearD) { nearD = dq; nearR = rq; } }
    }
    for (var i = 0; i < G.warnRings.length; i++) {
      var r = G.warnRings[i], kind = r.kind || 'meteor';
      var tMax = r.tMax || 0.95;
      var k = 1 - clamp(r.t / tMax, 0, 1);
      var pulse = 0.6 + 0.4 * Math.sin(G.tGlobal * 22);
      var fillC, ringC, innerC, mark, markSize, markC;
      var spal = (kind === 'meteor' && r.style) ? SKILL_PAL[r.style] : null;   // 主题落石：预警圈按技能配色
      if (kind === 'rock') { fillC = 'rgba(255,150,60,0.26)'; ringC = 'rgba(255,170,90,0.95)'; innerC = 'rgba(255,230,160,0.95)'; mark = '落石'; markSize = 22; markC = 'rgba(255,190,110,' + (0.7 + 0.3 * pulse) + ')'; }
      else if (kind === 'blast') { fillC = 'rgba(255,60,150,0.24)'; ringC = 'rgba(255,90,190,0.95)'; innerC = 'rgba(255,200,235,0.95)'; mark = '自爆'; markSize = 22; markC = 'rgba(255,130,210,' + (0.7 + 0.3 * pulse) + ')'; }
      // BUG-08：r.dropped（落石已启程）→ 陨石预警圈整体提亮 + 圈内标「跳！」提示此刻起跳
      else if (r.dropped) { fillC = (spal ? spal.b : 'rgba(255,150,60,') + '0.40)'; ringC = spal ? '#ffffff' : 'rgba(255,235,130,1)'; innerC = spal ? spal.a + '1)' : 'rgba(255,255,200,1)'; mark = spal ? (r === nearR ? '跳' : '') : (r.hinted ? '跳！' : ''); markSize = spal ? 26 : 42; markC = spal ? spal.a + '1)' : '#ffe066'; }
      else if (spal) { fillC = spal.b + '0.18)'; ringC = spal.b + '0.95)'; innerC = spal.a + '0.95)'; mark = ''; markSize = 26; markC = spal.a + (0.7 + 0.3 * pulse) + ')'; }
      else { fillC = 'rgba(255,70,50,0.16)'; ringC = 'rgba(255,90,70,0.95)'; innerC = 'rgba(255,220,120,0.95)'; mark = '!'; markSize = 40; markC = 'rgba(255,90,70,' + (0.7 + 0.3 * pulse) + ')'; }
      var warningGY = r.gy == null ? GY : r.gy;
      var ry = warningGY + 4;
      ctx.save();
      ctx.globalAlpha = 0.55 + 0.35 * pulse;
      ctx.fillStyle = fillC;
      ctx.beginPath(); ctx.ellipse(r.x, ry, r.r, r.r * 0.34, 0, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = r.dropped ? 4.5 : 3; ctx.strokeStyle = ringC;
      ctx.beginPath(); ctx.ellipse(r.x, ry, r.r, r.r * 0.34, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 2.5; ctx.strokeStyle = innerC;
      ctx.beginPath(); ctx.ellipse(r.x, ry, Math.max(4, r.r * k), Math.max(1.4, r.r * 0.34 * k), 0, 0, Math.PI * 2); ctx.stroke();
      if (kind === 'meteor' && r.dropped) {
        // BUG-08：落石下落期间一圈向外扩散的亮环（随 r.t 单调变化，不用随机数：hitstop 冻结时静止不闪，低端机掉帧也不抖）
        ctx.save();
        var pk = clamp(r.t / METEOR_FALL, 0, 1);
        ctx.globalAlpha = 0.28 + 0.55 * pk;
        ctx.lineWidth = 3; ctx.strokeStyle = '#ffe066';
        ctx.beginPath(); ctx.ellipse(r.x, ry, r.r * (1 + (1 - pk) * 0.7), r.r * 0.34 * (1 + (1 - pk) * 0.7), 0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      if (mark) txt(ctx, mark, r.x, warningGY - (kind === 'meteor' ? (r.dropped ? 84 : 34) : 54), markSize, markC, { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 4 });
      ctx.restore();
    }
  }
  function drawMeteors(ctx) {
    for (var i = 0; i < G.meteors.length; i++) {
      var m = G.meteors[i];
      var pal = SKILL_PAL[m.style] || SKILL_PAL.fire;
      shadow(ctx, m.x, 56, 0.3);
      if (!m.style || m.style === 'fire' || m.style === 'lava') {
        var im = IMG[FXK('meteor')];
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.9;
        if (im) ctx.drawImage(im, m.x - 42, m.y - 42, 84, 84);
        ctx.restore();
        // 拖尾
        ctx.save(); ctx.globalAlpha = 0.5; ctx.fillStyle = '#ff9a3d';
        ctx.fillRect(m.x - 6, m.y - 96, 12, 60); ctx.restore();
      } else {
        // 主题落石（沙/毒/冰/酸/丝）：按 SKILL_PAL 上色的发光球 + 拖尾
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.5; ctx.fillStyle = pal.b + '1)';
        ctx.fillRect(m.x - 5, m.y - 112, 10, 96);
        ctx.globalAlpha = 0.85; ctx.fillStyle = pal.b + '1)';
        ctx.beginPath(); ctx.arc(m.x, m.y, 26 + 3 * Math.sin(G.tGlobal * 26), 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 0.95; ctx.fillStyle = pal.a + '1)';
        ctx.beginPath(); ctx.arc(m.x, m.y, 13, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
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
  // 弹幕：按 kind 选专属贴图（fire_orb / poison_orb / ice_orb / sand_orb / acid_orb / web_orb / void_orb）
  function drawOrbs(ctx) {
    for (var i = 0; i < G.orbs.length; i++) {
      var o = G.orbs[i];
      var pal = SKILL_PAL[o.kind] || SKILL_PAL.void;
      var col = o.col || pal.b;
      var im = IMG[FXK(pal.fx)] || IMG[FXK('void_orb')];
      var sz = Math.max(46, o.r * 3.6);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var k = 3; k >= 1; k--) {
        ctx.globalAlpha = 0.10;
        ctx.fillStyle = col + '1)';
        ctx.beginPath(); ctx.arc(o.x - sgn(o.vx) * k * 10 + (o.wobY ? 0 : 0), o.y - (o.grav ? sgn(o.vy) * k * 5 : 0), o.r * (1 + k * 0.25), 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 0.95;
      if (im) {
        // 贴图本体用正常混合（lighter 会把绿毒球/蓝冰弹洗成黄白）；拖尾光晕才 additive
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.save(); ctx.translate(o.x, o.y);
        if (o.vx > 0) ctx.scale(-1, 1);
        if (o.grav) ctx.rotate(o.t * 5 * sgn(o.vx));
        ctx.drawImage(im, -sz * 0.5, -sz * 0.5, sz, sz);
        ctx.restore();
      } else { ctx.fillStyle = col + '1)'; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
  }
  // 主题冲击波（ice / sand / toxic / web…）：贴地滚动浪头，程序化上色（lava / sweep 仍用原贴图）
  function drawThemeWave(ctx, w) {
    var pal = SKILL_PAL[w.kind] || SKILL_PAL.fire;
    var dir = sgn(w.vx), h = WAVE_H[w.kind] || 70, t = w.t;
    ctx.save();
    // 浪体主体：正常混合，沙黄 / 冰蓝 / 毒绿才不会被洗成白色
    var grad = ctx.createLinearGradient(0, GY, 0, GY - h);
    grad.addColorStop(0, pal.c + '0.96)'); grad.addColorStop(0.5, pal.b + '0.96)'); grad.addColorStop(1, pal.a + '0.98)');
    ctx.fillStyle = grad; ctx.globalAlpha = 0.96;
    ctx.beginPath();
    ctx.moveTo(w.x - dir * 78, GY + 2);
    ctx.quadraticCurveTo(w.x - dir * 46, GY - h * 0.6, w.x - dir * 10, GY - h * 0.86);
    ctx.quadraticCurveTo(w.x + dir * 18, GY - h * 1.02 - 5 * Math.sin(t * 26), w.x + dir * 46, GY - h * 0.52);
    ctx.quadraticCurveTo(w.x + dir * 62, GY - h * 0.22, w.x + dir * 74, GY + 2);
    ctx.closePath(); ctx.fill();
    // 内层高光（additive 提亮浪峰）
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5;
    ctx.fillStyle = pal.a + '1)';
    ctx.beginPath();
    ctx.moveTo(w.x - dir * 40, GY);
    ctx.quadraticCurveTo(w.x - dir * 20, GY - h * 0.5, w.x + dir * 8, GY - h * 0.78);
    ctx.quadraticCurveTo(w.x + dir * 26, GY - h * 0.42, w.x + dir * 36, GY);
    ctx.closePath(); ctx.fill();
    // 浪尖飞沫
    ctx.globalAlpha = 0.9; ctx.fillStyle = pal.a + '1)';
    for (var j = 0; j < 4; j++) {
      var ph = (t * 2.2 + j * 0.27) % 1;
      var bx = w.x + dir * (16 + j * 10) - dir * ph * 26;
      var by = GY - h * (0.95 + 0.12 * Math.sin(t * 18 + j * 1.7)) - ph * 26;
      ctx.beginPath(); ctx.arc(bx, by, Math.max(1.5, 6 - ph * 3), 0, Math.PI * 2); ctx.fill();
    }
    // 白色浪缘
    ctx.globalAlpha = 0.75; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(w.x - dir * 60, GY - 4); ctx.quadraticCurveTo(w.x - dir * 28, GY - h * 0.62, w.x - dir * 4, GY - h * 0.84); ctx.stroke();
    ctx.restore();
  }
  function drawWaves(ctx) {
    for (var i = 0; i < G.waves.length; i++) {
      var w = G.waves[i];
      if (w.kind === 'lava') {
        var im = IMG[FXK('lava_crack')];
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.95;
        if (im) { ctx.imageSmoothingEnabled = true; ctx.drawImage(im, w.x - 70, GY - 78, 140, 84); }
        ctx.restore();
      } else if (w.kind === 'sweep' || w.kind === 'void') {
        var im2 = IMG[FXK('purple_slash')];
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.95;
        if (im2) { ctx.imageSmoothingEnabled = true; ctx.save(); ctx.translate(w.x, GY - 66); ctx.scale(sgn(w.vx), 1); ctx.drawImage(im2, -92, -92, 184, 184); ctx.restore(); }
        ctx.restore();
      } else drawThemeWave(ctx, w);
    }
  }
  // ==================== Boss 专属技能场地物绘制 ====================
  // 喷口在未翻转的 340px 高技能帧中的位置。预警、喷流、粒子和伤害共用同一条轨迹。
  function breathShape(b, sk) {
    var key = b.def.frames[sk.frame], img = IMG[key], k = b.def.scales[sk.frame];
    var dir = b.face, x = b.x + dir * (sk.mouth[0] - (img ? img.width : sk.mouth[2]) / 2) * k;
    return { kind: 'breath', x: x, y: GY + 8 - (340 - sk.mouth[1]) * k, dir: dir,
      len: sk.len, h: sk.h, dur: sk.dur, style: sk.style, t: 0, pt: 0 };
  }
  function breathBand(z, u) {
    // 靠近喷口时地面安全，喷流触地后沿地面扩散。
    var fall = 1 - Math.pow(1 - Math.min(1, u / 0.49), 2);
    var r = lerp(9, z.h / 2, Math.min(1, u * 2));
    // 触地后形成向前翻卷的波峰，最后一段沿地面收尖。预警和碰撞也使用同一轮廓。
    if (u > .5) {
      var tip = Math.max(0, (u - .78) / .22);
      var crest = Math.sin((u - .5) * 34) * .055 + Math.sin((u - .5) * 67) * .025;
      r *= (1 + crest) * Math.sqrt(Math.max(0, 1 - tip * tip));
    }
    var cy = lerp(z.y, GY - r, fall);
    return { top: cy - r, bottom: cy + r, cy: cy, r: r };
  }
  function hitsBreath(p, z) {
    var u = (p.x - z.x) * z.dir / z.len;
    if (u < 0 || u > 1) return false;
    var box = pBox(p), band = breathBand(z, u);
    return band.r > 0 && box.cy + box.hh > band.top && box.cy - box.hh < band.bottom;
  }
  function breathPath(ctx, z) {
    ctx.beginPath();
    for (var side = 0; side < 2; side++) {
      for (var i = 0; i <= 40; i++) {
        var u = side ? 1 - i / 40 : i / 40, band = breathBand(z, u);
        ctx.lineTo(z.x + z.dir * z.len * u, side ? band.bottom : band.top);
      }
    }
    ctx.closePath();
  }
  function drawBreath(ctx, z, warning) {
    var pal = SKILL_PAL[z.style];
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    breathPath(ctx, z);
    if (warning) {
      ctx.fillStyle = pal.c + '0.24)'; ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = pal.c + '0.92)'; ctx.stroke();
      ctx.setLineDash([10, 6]); ctx.lineWidth = 2; ctx.strokeStyle = pal.a + '1)'; ctx.stroke();
      ctx.restore(); return;
    }
    ctx.clip();
    var t = z.t;
    // 有色暗边让末端在雪地上仍可读。所有流线裁在有效区域内。
    var fill = ctx.createLinearGradient(0, GY - z.h, 0, GY);
    fill.addColorStop(0, pal.c + '0.93)'); fill.addColorStop(0.25, pal.b + '0.96)');
    fill.addColorStop(0.62, pal.a + '0.95)'); fill.addColorStop(1, pal.c + '0.94)');
    ctx.fillStyle = fill; ctx.fill();
    for (var j = 0; j < 8; j++) {
      ctx.beginPath();
      for (var i = 0; i <= 40; i++) {
        var u = i / 40, band = breathBand(z, u);
        var wave = Math.sin(u * 22 - t * 23 + j * 1.8) * 0.11 + Math.sin(u * 43 - t * 33 + j) * 0.06;
        ctx.lineTo(z.x + z.dir * z.len * u, band.cy + (j * .22 - .77 + wave) * band.r);
      }
      ctx.strokeStyle = (j % 3 === 0 ? pal.c : pal.a) + (j === 4 ? '0.98)' : '0.47)');
      ctx.lineWidth = j === 4 ? 11 : 4; ctx.stroke();
    }
    for (var n = 0; n < 70; n++) {
      var v = (n * .618 + t * (.78 + n % 5 * .12)) % 1, b = breathBand(z, v);
      var x = z.x + z.dir * z.len * v, y = b.cy + b.r * Math.sin(n * 93 + t * 4) * .86;
      var r = (2 + n % 8) * (.55 + v);
      if (n % 3 === 0) {
        var fog = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
        fog.addColorStop(0, pal.a + '0.88)'); fog.addColorStop(1, pal.b + '0)');
        ctx.fillStyle = fog; ctx.fillRect(x-r*3, y-r*3, r*6, r*6);
      } else {
        ctx.fillStyle = (n % 4 ? pal.a : pal.c) + '0.84)';
        ctx.beginPath(); ctx.moveTo(x + r * z.dir * 2, y); ctx.lineTo(x, y-r*.46);
        ctx.lineTo(x - r*z.dir, y+1); ctx.lineTo(x, y+r*.46); ctx.fill();
      }
    }
    // 末端用几股弯曲的冲刷线收尾，裁剪在喷流轮廓内。
    for (var q = 0; q < 6; q++) {
      var f = (q / 6 + t * 1.2) % 1, u0 = .77 + f * .22;
      var tipX = z.x + z.dir * z.len * u0, edge = breathBand(z, u0);
      ctx.strokeStyle = pal.a + (1 - f * .6) + ')'; ctx.lineWidth = 2 + f * 4;
      ctx.beginPath(); ctx.moveTo(tipX - z.dir * 66, edge.cy);
      ctx.quadraticCurveTo(tipX, edge.top, tipX + z.dir * 14, GY - 2); ctx.stroke();
    }
    ctx.restore();
  }
  function drawRift(ctx, z) {
    var u = Math.min(1, z.t / z.delay), r = z.w / 2, y = GY - 54;
    ctx.save(); ctx.translate(z.x, y);
    ctx.fillStyle = 'rgba(38,12,69,.6)'; ctx.strokeStyle = '#dca2ff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 52, r, 11, 0, 0, 2*Math.PI); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffdaff'; ctx.fillRect(-r, 47, z.w*u, 5);
    for (var i = 0; i < 3; i++) {
      ctx.strokeStyle = ['#452268','#bd6fff','#f9e1ff'][i]; ctx.lineWidth = 6-i*2;
      var angle = z.t*5 + i*2.1;
      ctx.beginPath(); ctx.arc(0, 0, 15 + 26*(1-u) + i*3, angle, angle+1.96); ctx.stroke();
    }
    if (z.t >= z.delay) {
      ctx.fillStyle = 'rgba(120,42,208,.78)'; ctx.fillRect(-r,-54,z.w,108);
      ctx.fillStyle = '#fff0ff'; ctx.fillRect(-r,-3,z.w,6); ctx.fillRect(-3,-54,6,108);
    }
    ctx.restore();
  }
  function drawSpike(ctx, z) {
    var pal = SKILL_PAL[z.style] || SKILL_PAL.sand;
    var t = z.t, d = z.delay;
    if (t < d) {
      // 预警：地面裂纹光（闪动）+ 小尘团
      var kk = t / d, pulse = 0.5 + 0.5 * Math.sin(G.tGlobal * 26);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.3 + 0.5 * kk * pulse;
      ctx.fillStyle = pal.b + '0.9)';
      ctx.beginPath(); ctx.ellipse(z.x, GY + 2, z.w * 0.58 * (0.55 + 0.45 * kk), 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = pal.a + '0.95)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(z.x, GY + 2, z.w * 0.5 * kk, 8 * kk, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      return;
    }
    var k;
    if (t < d + z.grow) k = (t - d) / z.grow;
    else if (t < d + z.grow + z.hold) k = 1;
    else k = Math.max(0, 1 - (t - d - z.grow - z.hold) / z.fade);
    k = 1 - Math.pow(1 - clamp(k, 0, 1), 3);     // easeOut 弹出
    var n = Math.max(2, Math.round(z.w / 28));
    for (var i = 0; i < n; i++) {
      var cx = z.x - z.w / 2 + (i + 0.5) * (z.w / n);
      var f = 0.62 + 0.38 * Math.abs(Math.sin(i * 7.3 + z.seed));
      var h = z.hgt * k * f, hw = (z.w / n) * 0.6;
      if (h < 2) continue;
      var gg = ctx.createLinearGradient(0, GY + 2, 0, GY - h);
      gg.addColorStop(0, pal.c + '1)'); gg.addColorStop(0.5, pal.b + '1)'); gg.addColorStop(1, pal.a + '1)');
      ctx.save();
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.moveTo(cx - hw, GY + 2); ctx.lineTo(cx, GY - h); ctx.lineTo(cx + hw, GY + 2); ctx.closePath(); ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath(); ctx.moveTo(cx - hw * 0.32, GY); ctx.lineTo(cx, GY - h); ctx.lineTo(cx + hw * 0.06, GY); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  function drawPool(ctx, z) {
    var pal = SKILL_PAL[z.style] || SKILL_PAL.poison;
    var fade = Math.min(1, z.t / 0.22) * Math.min(1, (z.dur - z.t) / 0.3);
    if (fade <= 0) return;
    var hw = z.w / 2, j;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (z.style === 'web') {
      // 蛛网：放射丝线 + 三圈蛛丝环（贴地透视椭圆）
      var wx = z.x, wy = GY + 3, wry = hw * 0.30;
      ctx.globalAlpha = 0.75 * fade; ctx.strokeStyle = 'rgba(232,218,255,0.95)'; ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (j = 0; j < 8; j++) { var a = j * Math.PI / 4 + 0.2; ctx.moveTo(wx, wy); ctx.lineTo(wx + Math.cos(a) * hw, wy + Math.sin(a) * wry); }
      ctx.stroke();
      for (j = 1; j <= 3; j++) { ctx.beginPath(); ctx.ellipse(wx, wy, hw * j / 3, wry * j / 3, 0, 0, Math.PI * 2); ctx.stroke(); }
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for (j = 0; j < 6; j++) {
        var pj = j * 1.9 + z.seed;
        ctx.globalAlpha = (0.25 + 0.25 * Math.sin(G.tGlobal * 4 + j)) * fade;
        ctx.beginPath(); ctx.arc(wx + Math.cos(pj) * hw * 0.72, wy + Math.sin(pj) * wry * 0.72, 3, 0, Math.PI * 2); ctx.fill();
      }
    } else if (z.style === 'vortex') {
      // 流沙漩涡：旋转的同心椭圆环 + 中心暗涡
      for (var ring = 0; ring < 4; ring++) {
        var rr = hw * (1 - ring * 0.2);
        ctx.globalAlpha = (0.35 + ring * 0.1) * fade;
        ctx.strokeStyle = ring % 2 ? pal.a + '0.95)' : pal.b + '0.95)';
        ctx.lineWidth = 5 - ring;
        ctx.beginPath(); ctx.ellipse(z.x, GY + 3, rr, rr * 0.3, 0, z.t * (2.2 + ring * 0.8), z.t * (2.2 + ring * 0.8) + Math.PI * 1.5); ctx.stroke();
      }
      ctx.globalAlpha = 0.55 * fade; ctx.fillStyle = pal.c + '0.9)';
      ctx.beginPath(); ctx.ellipse(z.x, GY + 3, hw * 0.28, hw * 0.1, 0, 0, Math.PI * 2); ctx.fill();
    } else {
      // 地池（毒雾 / 冻雾 / 岩浆 / 酸液）：底池用正常混合（additive 会被背景洗成一片白），气团叠光晕
      var gg = ctx.createRadialGradient(z.x, GY - 2, 4, z.x, GY - 2, hw);
      gg.addColorStop(0, pal.a + '0.6)'); gg.addColorStop(0.55, pal.b + '0.55)'); gg.addColorStop(1, pal.c + '0.8)');
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = fade * 0.92; ctx.fillStyle = gg;
      ctx.beginPath(); ctx.ellipse(z.x, GY - 1, hw, hw * 0.3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = fade * 0.9; ctx.strokeStyle = pal.a + '0.92)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(z.x, GY - 1, hw * (0.94 + 0.05 * Math.sin(G.tGlobal * 5)), hw * 0.3, 0, 0, Math.PI * 2); ctx.stroke();
      // 升腾的气团 / 气泡
      for (var i = 0; i < 7; i++) {
        var ph = (z.t * 0.55 + i * 0.37) % 1;
        var px = z.x + Math.sin(z.seed + i * 2.3) * hw * 0.62 + Math.sin(z.t * 1.7 + i) * 10;
        var py = GY - 8 - ph * 96;
        var pr = Math.abs(11 + 9 * Math.sin(i * 1.7 + z.t * 2)) + 6;
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = fade * (1 - ph) * 0.55;
        ctx.fillStyle = i % 2 ? pal.a + '1)' : pal.b + '1)';
        ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = fade * (1 - ph) * 0.4;
        ctx.beginPath(); ctx.arc(px, py, pr * 1.55, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }
  function drawTornado(ctx, z) {
    var pal = SKILL_PAL[z.style] || SKILL_PAL.sand;
    var fade = Math.min(1, z.t / 0.2) * Math.min(1, (z.dur - z.t) / 0.3);
    if (fade <= 0) return;
    var h = z.h, t = z.t;
    ctx.save();
    // 沙柱本体（正常混合，沙色/毒色可读）
    var ox0 = Math.sin(t * 9) * 8;
    var cg = ctx.createLinearGradient(0, GY, 0, GY - h);
    cg.addColorStop(0, pal.c + '0.85)'); cg.addColorStop(0.45, pal.b + '0.6)'); cg.addColorStop(1, pal.a + '0.25)');
    ctx.globalAlpha = fade * 0.9; ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(z.x - 24, GY + 2);
    ctx.quadraticCurveTo(z.x - 30 + ox0 * 0.4, GY - h * 0.5, z.x - 62 + ox0, GY - h);
    ctx.lineTo(z.x + 62 + ox0, GY - h);
    ctx.quadraticCurveTo(z.x + 30 + ox0 * 0.4, GY - h * 0.5, z.x + 24, GY + 2);
    ctx.closePath(); ctx.fill();
    // 底部飞沙
    ctx.globalAlpha = 0.6 * fade; ctx.fillStyle = pal.b + '0.95)';
    ctx.beginPath(); ctx.ellipse(z.x, GY + 2, 58, 13, 0, 0, Math.PI * 2); ctx.fill();
    // 旋转沙环（下窄上宽）：先正常混合画实环，再叠一层 additive 提亮
    for (var pass = 0; pass < 2; pass++) {
      ctx.globalCompositeOperation = pass ? 'lighter' : 'source-over';
      for (var i = 0; i < 9; i++) {
        var u = i / 8, yy = GY - 6 - u * h, w = 18 + 48 * Math.pow(u, 1.45);
        var ox = Math.sin(t * 9 + i * 0.7) * (4 + u * 10);
        ctx.globalAlpha = fade * (pass ? 0.3 : (0.85 - u * 0.3));
        ctx.strokeStyle = i % 2 ? pal.a + '0.95)' : pal.b + '0.95)';
        ctx.lineWidth = pass ? 5 - u * 2 : 6 - u * 3;
        ctx.beginPath(); ctx.ellipse(z.x + ox, yy, w, w * 0.3, 0, 0, Math.PI * 2); ctx.stroke();
      }
    }
    // 卷起的沙粒
    ctx.fillStyle = pal.a + '1)';
    for (var j = 0; j < 10; j++) {
      var ph = (t * 1.3 + j * 0.31) % 1, rr = 14 + ph * 44, ang = t * 7 + j * 1.7;
      ctx.globalAlpha = fade * (1 - ph) * 0.9;
      ctx.fillRect(z.x + Math.cos(ang) * rr, GY - 8 - ph * h, 5, 5);
    }
    ctx.restore();
  }
  function drawBurst(ctx, z) {
    var pal = SKILL_PAL[z.style] || SKILL_PAL.fire;
    var k = clamp(z.t / z.dur, 0, 1);
    var r = lerp(z.r0 || 10, z.r1 || 110, 1 - Math.pow(1 - k, 2.4));
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (1 - k) * 0.85; ctx.strokeStyle = pal.a + '1)'; ctx.lineWidth = 7 * (1 - k) + 2;
    ctx.beginPath(); ctx.ellipse(z.x, z.y, r, r * 0.72, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = (1 - k) * 0.5; ctx.strokeStyle = pal.b + '1)'; ctx.lineWidth = 12 * (1 - k) + 1;
    ctx.beginPath(); ctx.ellipse(z.x, z.y, r * 0.72, r * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  function drawHazards(ctx) {
    var boss = G.boss, skill = boss && BOSS_SKILLS[boss.action];
    if (boss && !boss.dead && boss.state === 'windup' && skill && skill.kind === 'breath') {
      drawBreath(ctx, breathShape(boss, skill), true);
    }
    var i, z;
    for (i = 0; i < G.haz.length; i++) { z = G.haz[i]; if (z.kind === 'pool') drawPool(ctx, z); }
    for (i = 0; i < G.haz.length; i++) {
      z = G.haz[i];
      if (z.kind === 'spike') drawSpike(ctx, z);
      else if (z.kind === 'tornado') drawTornado(ctx, z);
      else if (z.kind === 'burst') drawBurst(ctx, z);
      else if (z.kind === 'rift') drawRift(ctx, z);
      else if (z.kind === 'breath') drawBreath(ctx, z);
    }
  }
  function drawFxLayer(ctx, layer) {
    for (var i = 0; i < G.fx.length; i++) {
      var f = G.fx[i]; if (f.delay > 0) continue;
      var im = IMG[f.key]; if (!im) continue;
      if ((f.back ? 'back' : 'front') !== layer) continue;
      var k = clamp(f.t / f.dur, 0, 1);
      var sc = lerp(f.s0, f.s1, 1 - Math.pow(1 - k, 2.4));
      var w = f.w * sc, h = f.h * sc;
      var a = f.alpha * (k < 0.62 ? 1 : (1 - (k - 0.62) / 0.38));
      ctx.save();
      ctx.imageSmoothingEnabled = !f.pix;     // pix：像素序列帧（第 6 英雄专属特效）保持硬边
      if (f.add) ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = clamp(a, 0, 1);
      if (f.ground) ctx.drawImage(im, f.x - w / 2, f.y - h, w, h);
      else if (f.left) { ctx.translate(f.x, f.y); if (f.flip) ctx.scale(-1, 1); ctx.drawImage(im, 0, -h / 2, w, h); }   // left：左缘锚点（光束，flip 时反向）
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
  function drawKeyCap(ctx, x, y, key, label, sub, color, alpha, iconKey) {
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    roundRect(ctx, x, y, 64, 64, 12);
    ctx.fillStyle = 'rgba(8,10,18,0.90)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = color || 'rgba(255,255,255,0.5)'; ctx.stroke();
    var ic = iconKey ? IMG[iconKey] : null;
    if (ic) {
      // 专属技能图标作键帽底图，按键字母缩到左上角小标
      ctx.imageSmoothingEnabled = false; ctx.drawImage(ic, x, y, 64, 64);
      txt(ctx, key, x + 11, y + 21, 13, '#fff', { align: 'center', stroke: 'rgba(0,0,0,0.9)', strokeW: 3 });
    } else txt(ctx, key, x + 32, y + 40, 24, '#fff', { align: 'center' });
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
    // B5 补齐：触屏静音按钮字号 16→22（≈11.9 CSS px），按钮由调用方同步加宽（HUD 168×38、菜单同），文案基线随 h 下移
    txt(ctx, G.muted ? '音效:关 (M)' : '音效:开 (M)', x + 44, y + h / 2 + (G.touch ? 8 : 6), ts(16), '#fff', { shadow: false });
    hotspot('mute', x, y, w, h);
  }
  var DODGE_HINTS = {
    breath: '拉开距离或跳过喷流', stomp: '起跳越过震波', wave: '翻滚穿过',
    orbs: '翻滚或普攻击碎', spikes: '离开地刺标记', meteor: '离开落点',
    lob: '避开落点与残留区域', pool: '保持移动', tornado: '二段跳或翻滚',
    rift: '远离裂隙或起跳', summon: '优先清理援兵'
  };
  function drawRoute(ctx, p) {
    var zones = G.map.zones, current = zones[G.zoneIdx], accent = G.map.accent;
    var x = 423, w = 434, y = 62, ratio = clamp(p.x / BOSS_AWAKE_X, 0, 1);
    var hint = '首领  ' + G.boss.def.name;
    for (var i = 0; i < G.interactables.length; i++) {
      var it = G.interactables[i];
      if (it.kind === 'lever' && !it.pulled && it.gateRef && !it.gateRef.open &&
          Math.abs(p.x - it.x) < 130 && p.x < it.gateRef.x) {
        hint = G.touch ? '攻击拉杆开门' : 'J 攻击拉杆开门'; break;
      }
    }
    ctx.save();
    roundRect(ctx, x-22, 15, w+44, 65, 11); ctx.fillStyle = 'rgba(7,12,24,.80)'; ctx.fill();
    txt(ctx, current.name, x, 46, ts(19), '#fff');
    txt(ctx, hint, x+w, 45, ts(16), '#ffdd92', {align:'right'});
    ctx.fillStyle = '#536070'; ctx.fillRect(x, y-2, w, 4);
    ctx.fillStyle = accent; ctx.fillRect(x, y-2, w*ratio, 4);
    zones.forEach(function(zone, idx) {
      ctx.save(); ctx.translate(x + zone.x0/BOSS_AWAKE_X*w, y); ctx.rotate(Math.PI/4);
      ctx.fillStyle = idx <= G.zoneIdx ? accent : '#84909b'; ctx.fillRect(-4,-4,8,8); ctx.restore();
    });
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x+w*ratio,y,5,0,2*Math.PI); ctx.fill();
    ctx.restore();
  }

  function drawHUD(ctx) {
    var p = G.player; if (!p) return;
    var h = p.def;
    ctx.save();
    // ---- 左上：英雄面板 ----
    roundRect(ctx, 18, 14, 286, 84, 12);
    ctx.fillStyle = 'rgba(8,10,18,0.70)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = h.color; ctx.globalAlpha = 0.85; ctx.stroke(); ctx.globalAlpha = 1;
    var im = IMG[h.portrait || h.frames.idle[0]];
    if (im) {   // 等比居中放进 46×62 头像框（雷戈用紧裁 portrait.png；其他英雄 46×59 基本不变）
      ctx.imageSmoothingEnabled = false;
      var fits = Math.min(46 / im.width, 62 / im.height), fdw = im.width * fits, fdh = im.height * fits;
      ctx.drawImage(im, 26 + (46 - fdw) / 2, 22 + (62 - fdh) / 2, fdw, fdh);
    }
    txt(ctx, h.name, 86, 46, 24, '#fff');
    txt(ctx, '· ' + h.title + ' ·', 86 + h.name.length * 25 + 6, 45, ts(14), h.color, { shadow: false });   // B5 补齐：触屏 14→19（≥10 CSS px），x 公式按 24px 英雄名不变
    for (var i = 0; i < p.maxHp; i++) drawHeart(ctx, 96 + i * 30, 60, 1.2, i < p.hp);
    // 静音按钮（可见可点）+ 开局保护提示
    // B5 补齐：触屏按钮 128×34 → 168×38（容纳 22px 文案），开局保护文字随按钮右缘右移
    var mw = G.touch ? 168 : 128, mh = G.touch ? 38 : 34;
    drawMuteBtn(ctx, 18, 104, mw, mh);
    if (p.guardT > 0) {
      txt(ctx, '开局保护中 ' + p.guardT.toFixed(1) + 's', 18 + mw + 10, G.touch ? 131 : 127, ts(16), '#9fe8ff', { stroke: 'rgba(0,0,0,0.85)', strokeW: 4 });
    }
    // C1：本局已获得的三选一强化徽章（名字 + 颜色）
    // B5 补齐：触屏徽章名 14→19（≥10 CSS px），盒同步 62×24→70×26、间距 68→76、起点右移到静音按钮右侧（桌面数值不变）
    var mpx = G.touch ? 196 : 156;
    var mbw = G.touch ? 70 : 62, mbh = G.touch ? 26 : 24, mbg = G.touch ? 76 : 68, mby = G.touch ? 167 : 163;
    for (var ui = 0; ui < UPGRADE_DEFS.length; ui++) {
      var ud = UPGRADE_DEFS[ui];
      if (!p.mods[ud.id]) continue;
      roundRect(ctx, mpx, 146, mbw, mbh, 7); ctx.fillStyle = 'rgba(8,10,18,0.80)'; ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = ud.color; ctx.stroke();
      txt(ctx, ud.name, mpx + mbw / 2, mby, ts(14), ud.color, { align: 'center', shadow: false });
      mpx += mbg;
    }

    // ---- 右上：分数 ----
    roundRect(ctx, W - 264, 14, 246, 84, 12);
    ctx.fillStyle = 'rgba(8,10,18,0.78)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.stroke();
    txt(ctx, '分数', W - 248, 44, ts(15), 'rgba(255,255,255,0.82)', { weight: 'normal' });   // B5 补齐：触屏 15→20
    txt(ctx, fmt(G.score), W - 34, 52, 30, '#fff', { align: 'right' });
    // 金币
    ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.arc(W - 232, 74, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b07a10'; ctx.beginPath(); ctx.arc(W - 232, 74, 4.5, 0, Math.PI * 2); ctx.fill();
    txt(ctx, '× ' + G.coinCount, W - 214, 81, ts(18), '#ffe27a');
    txt(ctx, '最高 ' + fmt(G.best), W - 34, 81, ts(15), 'rgba(255,255,255,0.80)', { align: 'right', weight: 'normal' });   // B5 补齐：触屏 15→20
    // 连击加成（2 连起显示：N 连 ×2 分/击，单次最高 +20）
    if (p.hitCombo >= 2) {
      // B5（B-3）：连击 17→23；触屏放大后改为右对齐（仍留在分数面板下方）避免顶到画布右边
      txt(ctx, '连击 ×' + p.hitCombo + '  +' + Math.min(10, p.hitCombo) * 2 + ' 分/击', W - (G.touch ? 24 : 250), G.touch ? 176 : 125, ts(17), '#ffd166', { align: G.touch ? 'right' : 'left', stroke: 'rgba(0,0,0,0.85)', strokeW: 4 });   // B5：触屏放不下同一行，右对齐并下移到暂停按钮下方
    }

    // ---- 顶部中间：Boss 血条（Boss 醒来后显示）----
    var b = G.boss;
    if (b && !b.awake) drawRoute(ctx, p);
    if (b && b.awake) {
      var bw = 640, bx = (W - bw) / 2, by = G.touch ? 40 : 22;   // B5：触屏字号放大后整块下移 18px，Boss 名不再顶出画布上沿
      // B5（B-3）：Boss 名 / 副标题 / 血量数值 / 状态行在触屏放大（22→30、14→19、13→19、18→24）
      txt(ctx, b.def.name, bx, by - 2, ts(22), b.def.color, { stroke: 'rgba(0,0,0,0.8)', strokeW: 4 });
      txt(ctx, b.def.sub, bx + bw, by - 2, ts(14), 'rgba(255,255,255,0.78)', { align: 'right', weight: 'normal' });
      roundRect(ctx, bx, by + 6, bw, 18, 9);
      ctx.fillStyle = 'rgba(0,0,0,0.62)'; ctx.fill();
      var k = clamp(b.hp / b.maxHp, 0, 1);
      var kShown = clamp((b.hpShown == null ? b.hp : b.hpShown) / b.maxHp, 0, 1);
      var innerW = bw - 4;
      // C5：延迟白条（阶段切换/受击后以 35%/s 缓慢跟随，露在红条后面）
      if (kShown > k + 0.001) {
        ctx.save(); roundRect(ctx, bx + 2, by + 8, innerW, 14, 7); ctx.clip();
        ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(bx + 2, by + 8, innerW * kShown, 14);
        ctx.restore();
      }
      // C5：分段式血条 —— 4 段，段间 3px 缝隙
      var segs = 4, sgap = 3, segW = (innerW - sgap * (segs - 1)) / segs;
      var grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      grad.addColorStop(0, b.enraged ? '#ff5a3a' : b.def.color); grad.addColorStop(1, '#ffd166');
      ctx.save(); roundRect(ctx, bx + 2, by + 8, innerW, 14, 7); ctx.clip();
      for (var si = 0; si < segs; si++) {
        var sx0 = bx + 2 + si * (segW + sgap);
        var sk = clamp(k * segs - si, 0, 1);
        if (sk > 0) { ctx.fillStyle = grad; ctx.fillRect(sx0, by + 8, segW * sk, 14); }
        if (si > 0) { ctx.fillStyle = 'rgba(0,0,0,0.9)'; ctx.fillRect(sx0 - sgap, by + 8, sgap, 14); }
      }
      ctx.restore();
      // 40% 狂暴刻度
      var enrX = bx + 2 + innerW * 0.4;
      ctx.fillStyle = '#fff'; ctx.fillRect(enrX - 1, by + 4, 2, 22);
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.32)';
      roundRect(ctx, bx, by + 6, bw, 18, 9); ctx.stroke();
      txt(ctx, Math.ceil(b.hp) + ' / ' + b.maxHp, W / 2, by + 21, ts(13), '#fff', { align: 'center' });
      // 状态字（优先级：训练房 > 破绽 > 护盾 > 被控 > 狂暴）
      var stx = W / 2, sty = by + 52, st = '', stc = '#ffb3a8';
      var move = BOSS_SKILLS[b.action];
      if (b.stunT > 0) { st = '被控制 ' + b.stunT.toFixed(1) + 's'; stc = '#9fd8ff'; }
      else if (b.state === 'recover') { st = '反击  +35%   ' + b.recoverT.toFixed(1) + 's'; stc = '#ffe066'; }
      else if (move && (b.state === 'windup' || b.state === 'cast')) {
        st = move.name.replace('!', '') + '   ·   ' + DODGE_HINTS[move.kind];
        stc = b.state === 'windup' ? '#ffe095' : '#ffc5ba';
        if (b.state === 'windup') {
          ctx.fillStyle = 'rgba(10,10,22,.8)'; ctx.fillRect(stx - 110, sty+7, 220, 6);
          ctx.fillStyle = stc; ctx.fillRect(stx - 109, sty+8, 218*clamp(b.bigT/b.bigDur,0,1), 4);
        }
      } else if (b.shield) { st = '护盾中'; stc = '#9fd8ff'; }
      else if (G.train) { st = '招式练习  ·  首领保留 1 点生命'; stc = '#9fe8ff'; }
      else if (b.enraged) st = '狂暴  ·  当心地面裂隙';
      if (st) txt(ctx, st, stx, sty, ts(18), stc, { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 4 });
    }

    // ---- 底部：先铺一层由下往上的暗色渐变（技能栏不再贴着地面糊成一片）----
    var y0 = H - 92;
    var bgr = ctx.createLinearGradient(0, y0 - 26, 0, H);
    bgr.addColorStop(0, 'rgba(4,6,12,0)'); bgr.addColorStop(0.35, 'rgba(4,6,12,0.62)'); bgr.addColorStop(1, 'rgba(4,6,12,0.94)');
    ctx.fillStyle = bgr; ctx.fillRect(0, y0 - 26, W, H - y0 + 26);

    // ---- A4：连段显示（当前连段 N/3 + 连段窗口倒计时条 + 空中下劈提示）----
    var curChain = (p.chainT > 0 && p.chainIdx > 0) ? p.chainIdx : 0;
    var chainTxt = p.airAtk > 0 ? (p.def.id === 'leige' ? '空中下雷！' : '空中下劈！') : ('连段 ' + curChain + '/3' + (curChain > 0 ? ' · 窗口 ' + p.chainT.toFixed(2) + 's' : ''));
    if (p.thunderT > 0) chainTxt += (G.touch ? ' · 雷力 ' : ' · 雷力状态 ') + p.thunderT.toFixed(1) + 's';
    // B5：触屏字号放大后连段文字更长 → 整行右移到摇杆（x 88..212）右侧；倒计时条触屏不画（文字里已有「窗口 Xs」）
    txt(ctx, chainTxt, G.touch ? 236 : 28, y0 - 8, ts(17), p.airAtk > 0 ? '#9fe8ff' : (curChain > 0 ? '#ffe066' : 'rgba(255,255,255,0.85)'), { stroke: 'rgba(0,0,0,0.85)', strokeW: 4 });
    if (curChain > 0 && !G.touch && !(p.thunderT > 0)) {   // 雷力状态时同一行还要显示「雷力状态 Xs」，不再叠倒计时条
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(196, y0 - 21, 110, 8);
      ctx.fillStyle = '#ffe066'; ctx.fillRect(196, y0 - 21, 110 * clamp(p.chainT / CHAIN_WIN, 0, 1), 8);
    }
    // ---- 训练房提示（C4）----
    if (G.train && !G.touch) {
      var trl = trainSkillList(G.boss), trTxt = [];
      for (var tri = 0; tri < trl.length; tri++) trTxt.push((tri + 1) + ' ' + skillTitle(trl[tri]).replace('!', ''));
      txt(ctx, '招式练习：' + trTxt.join(' · ') + '　｜　G 无敌 · H 回满 · T 退出', W - 28, y0 - 8, 16, '#9fe8ff', { align: 'right', weight: 'normal', stroke: 'rgba(0,0,0,0.85)', strokeW: 4 });
    }

    if (G.touch) {
      // 触屏：虚拟摇杆 + 按钮（替代键盘键帽与右下键位提示）
      drawTouchControls(ctx);
      ctx.restore();
      return;
    }
    // ---- 底部左：技能栏（普攻 / 技能 / 大招 / 翻滚 冷却）----
    // 第 6 英雄：三个技能键位用专属技能图标（icon_0 普攻 / icon_1 飞斧 / icon_3 雷柱劈斧）作键帽底图
    var hIcons = (h.fx && h.fx.icon) ? h.fx.icon : null;
    drawKeyCap(ctx, 28, y0, 'J', '普攻', p.thunderT > 0 ? '雷力：远程雷电' : '近战 · 可砍弹幕', 'rgba(255,255,255,0.55)', null, hIcons ? hIcons[0] : null);
    var skillReady = p.skillCd <= 0;
    drawKeyCap(ctx, 222, y0, 'K', h.skillName, skillReady ? ('就绪 · ' + h.reach + 'px') : ('冷却 ' + p.skillCd.toFixed(1) + 's'), skillReady ? h.color : 'rgba(255,255,255,0.4)', skillReady ? 1 : 0.8, hIcons ? hIcons[1] : null);
    var ultReady = p.gauge >= 100;
    drawKeyCap(ctx, 430, y0, 'L', h.ultName, '', ultReady ? '#ffd166' : 'rgba(255,255,255,0.4)', ultReady ? 1 : 0.8, hIcons ? hIcons[3] : null);
    // 能量条（大招格子里）
    roundRect(ctx, 506, y0 + 43, 132, 9, 4); ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill();
    roundRect(ctx, 507, y0 + 44, 130 * clamp(p.gauge / 100, 0, 1), 7, 3); ctx.fillStyle = ultReady ? '#ffd166' : h.color; ctx.fill();
    txt(ctx, ultReady ? '满' : Math.round(p.gauge) + '%', 646, y0 + 52, 14, ultReady ? '#ffd166' : 'rgba(255,255,255,0.85)', { weight: 'normal', shadow: false });
    // 翻滚提示（冷却时灰掉）
    var rollReady = p.rollCd <= 0;
    drawKeyCap(ctx, 690, y0, 'S', '翻滚', p.rolling ? '闪避中' : rollReady ? '擦弹回能 · 穿弹幕' : ('冷却 ' + p.rollCd.toFixed(1) + 's'), rollReady ? '#9fe8ff' : 'rgba(255,255,255,0.4)', rollReady ? 1 : 0.8);

    // ---- 底部右：操作提示（高对比 + 描边阴影）----
    txt(ctx, 'A/D 移动 · Shift 冲刺 · W 跳 · 空中 S 速降 · S 翻滚', W - 28, y0 + 28, 16, 'rgba(255,255,255,0.95)', { align: 'right', weight: 'normal', stroke: 'rgba(0,0,0,0.75)', strokeW: 3 });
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
    // B5（B-3）：触屏按钮文字放大
    txt(ctx, label, x + w / 2, y + h / 2 + (G.touch ? 9 : 7), ts(20), '#fff', { align: 'center' });
    hotspot(id, x, y, w, h);
  }
  // C2：工坊面板（局外成长：用金币永久升级 / 解锁第 5 位英雄）
  function drawWorkshop(ctx) {
    ctx.fillStyle = 'rgba(4,6,12,0.80)'; ctx.fillRect(0, 0, W, H);
    var pw = 880, ph = 580, px = (W - pw) / 2, py = 84;
    roundRect(ctx, px, py, pw, ph, 22); ctx.fillStyle = 'rgba(12,14,24,0.97)'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#ffd166'; ctx.stroke();
    txt(ctx, '工 坊 · 局 外 成 长', px + 44, py + 60, 38, '#ffd166', { stroke: 'rgba(0,0,0,0.7)', strokeW: 6 });
    // 金币余额
    ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.arc(px + pw - 190, py + 48, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b07a10'; ctx.beginPath(); ctx.arc(px + pw - 190, py + 48, 6, 0, Math.PI * 2); ctx.fill();
    txt(ctx, '持有金币 ' + G.meta.coins, px + pw - 168, py + 56, 22, '#ffe27a');
    txt(ctx, '每局结算时金币自动存入（胜利额外 +5）；永久生效，保存在本机 localStorage', px + 44, py + 94, 15, 'rgba(255,255,255,0.72)', { weight: 'normal', shadow: false });
    var keys = ['hp', 'atk', 'gauge', 'hero5'];
    for (var i = 0; i < keys.length; i++) {
      var kk = keys[i], md = META_DEFS[kk];
      var lv = kk === 'hero5' ? (G.meta.hero5 ? 1 : 0) : (G.meta[kk] || 0);
      var maxed = lv >= md.max;
      var ry = py + 118 + i * 88;
      roundRect(ctx, px + 40, ry, pw - 80, 74, 14); ctx.fillStyle = 'rgba(255,255,255,0.055)'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = maxed ? 'rgba(120,220,150,0.8)' : 'rgba(255,255,255,0.16)'; ctx.stroke();
      txt(ctx, md.name, px + 64, ry + 32, 24, '#fff');
      var lvTxt = ''; for (var li = 0; li < md.max; li++) lvTxt += (li < lv ? '●' : '○') + ' ';
      txt(ctx, '等级 ' + lvTxt + '/ ' + md.max, px + 64, ry + 59, 17, '#9fe8ff', { weight: 'normal', shadow: false });
      // 购买按钮（id: meta_<key>）
      var cost = maxed ? 0 : md.cost[lv];
      var bx2 = px + pw - 260, by2 = ry + 14, bw2 = 190, bh2 = 46;
      var hov = isHover('meta_' + kk);
      roundRect(ctx, bx2, by2, bw2, bh2, 12);
      ctx.fillStyle = maxed ? 'rgba(40,90,55,0.85)' : (hov ? (G.meta.coins >= cost ? '#ffb347' : 'rgba(120,60,60,0.85)') : (G.meta.coins >= cost ? '#a8662a' : 'rgba(70,44,44,0.85)')); ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,240,200,0.5)'; ctx.stroke();
      txt(ctx, maxed ? (md.max === 1 ? '已解锁' : '已满级') : ((kk === 'hero5' ? '解锁 · ' : '升级 · ') + cost + ' 金币'), bx2 + bw2 / 2, by2 + 30, 19, '#fff', { align: 'center' });
      hotspot('meta_' + kk, bx2, by2, bw2, bh2);
    }
    // 提示 / 关闭
    if (G.metaMsgT > 0 && G.metaMsg) txt(ctx, G.metaMsg, W / 2, py + ph - 92, 20, '#ffb3a8', { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 4 });
    drawButton(ctx, 'meta_close', W / 2 - 130, py + ph - 72, 260, 50, '关闭 (B)', true);
  }
  // 英雄卡特性说明自动折行（按实测宽度最多 2 行；优先在「；+→·空格」处断开，不在数字/字母中间断开）
  function wrapNote(ctx, str, maxW, size) {
    if (!str) return [];
    ctx.save(); ctx.font = 'normal ' + size + 'px ' + FONT;
    function w(s) { return ctx.measureText(s).width; }
    var lines = [], rest = str, i, ch, best, cut, fit, soft;
    while (rest.length && lines.length < 2) {
      if (w(rest) <= maxW) { lines.push(rest); rest = ''; break; }
      best = 0; cut = 0; fit = 0;
      for (i = 1; i <= rest.length; i++) {
        if (w(rest.slice(0, i)) > maxW) break;
        fit = i; ch = rest.charAt(i - 1);
        soft = (ch === '；' || ch === '，' || ch === '+' || ch === '→' || ch === '·' || ch === ' ' || ch === '、');
        if (soft) { best = i; if (ch === '；' || ch === '，' || ch === '+' || ch === '→' || ch === '·') cut = i; }
      }
      if (cut >= 2 && cut > rest.length * 0.35) best = cut; else if (best < 2) best = Math.max(1, fit);
      // 不在数字/字母中间断开（超一点也连着）
      while (best < rest.length && /[0-9a-zA-Z]/.test(rest.charAt(best)) && /[0-9a-zA-Z]/.test(rest.charAt(best - 1))) best++;
      lines.push(rest.slice(0, best).replace(/\s+$/, ''));
      rest = rest.slice(best).replace(/^\s+/, '');
      ch = rest.charAt(0);
      if (ch === '；' || ch === '，' || ch === '+' || ch === '→' || ch === '·') rest = rest.slice(1).replace(/^\s+/, '');
    }
    ctx.restore();
    return lines;
  }
  function drawMenu(ctx) {
    // 背景（用当前选中的地图图，慢速平移）
    var img = IMG[G.map.key];
    if (img) { ctx.imageSmoothingEnabled = false; ctx.drawImage(img, 0, 0, W, H); }
    ctx.fillStyle = 'rgba(6,8,16,0.66)'; ctx.fillRect(0, 0, W, H);
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(6,8,16,0.55)'); g.addColorStop(0.5, 'rgba(6,8,16,0.25)'); g.addColorStop(1, 'rgba(6,8,16,0.85)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    txt(ctx, '海 岸 疾 跑', W / 2, 82, 56, '#fff', { align: 'center', stroke: 'rgba(0,0,0,0.55)', strokeW: 8 });
    txt(ctx, '冒险版 · 2D 像素横版动作 · 末世废墟', W / 2, 114, 21, '#ffb347', { align: 'center' });
    txt(ctx, G.touch ? '点英雄卡选人 · 点地图卡选图 · 点「开始冒险」出发' : '← → 选英雄　↑ ↓ 选地图　Enter 开始　（也可以直接点卡片）', W / 2, 140, ts(15), 'rgba(255,255,255,0.88)', { align: 'center', weight: 'normal', shadow: false });
    // B5 补齐：触屏菜单右上角静音按钮同 HUD 加宽（168×38，右缘仍留 22px）
    drawMuteBtn(ctx, G.touch ? W - 190 : W - 150, 24, G.touch ? 168 : 128, G.touch ? 38 : 34);
    // 工坊 / 招式练习 入口按钮
    roundRect(ctx, 22, 24, 140, 34, 10); ctx.fillStyle = isHover('workshop') ? 'rgba(255,179,71,0.35)' : 'rgba(10,14,24,0.88)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#ffd166'; ctx.stroke();
    txt(ctx, G.touch ? '工坊' : '工坊 (B)', 92, 47, ts(16), '#ffe27a', { align: 'center', shadow: false });
    hotspot('workshop', 22, 24, 140, 34);
    roundRect(ctx, 170, 24, 150, 34, 10); ctx.fillStyle = G.train ? 'rgba(255,138,61,0.88)' : (isHover('trainToggle') ? 'rgba(110,232,255,0.25)' : 'rgba(10,14,24,0.88)'); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#6ee8ff'; ctx.stroke();
    txt(ctx, G.touch ? (G.train ? '练习:开' : '招式练习') : (G.train ? '练习:开 (T)' : '招式练习 (T)'), 245, 47, ts(16), '#c8f4ff', { align: 'center', shadow: false });
    hotspot('trainToggle', 170, 24, 150, 34);

    // 英雄卡（6 张：第 1~4 位 + 第 6 位「雷戈」默认可用，第 5 位「零·影」需工坊 400 金币解锁）
    txt(ctx, G.touch ? ('选择英雄（' + unlockedHeroCount() + ' / ' + HERO_LIST.length + ' 已解锁）　点卡片选人') : ('选择英雄（' + unlockedHeroCount() + ' / ' + HERO_LIST.length + ' 已解锁）　每张卡标注：技能名 · 技能范围 · 特性'), 108, 170, ts(16), 'rgba(255,255,255,0.82)', { weight: 'normal' });
    var cw = 200, ch = 238, gap = 8, hx0 = (W - (cw * HERO_LIST.length + gap * (HERO_LIST.length - 1))) / 2, hy = 180;
    for (var i = 0; i < HERO_LIST.length; i++) {
      var h = HERO_LIST[i], x = hx0 + i * (cw + gap), locked = !heroUnlocked(i), sel = i === G.heroIdx, hov = isHover('hero' + i);
      roundRect(ctx, x, hy, cw, ch, 16);
      ctx.fillStyle = sel ? 'rgba(20,24,38,0.92)' : (hov ? 'rgba(18,20,32,0.86)' : 'rgba(10,12,20,0.74)'); ctx.fill();
      ctx.lineWidth = sel ? 3 : 2; ctx.strokeStyle = locked ? 'rgba(255,255,255,0.18)' : (sel ? h.color : 'rgba(255,255,255,0.14)'); ctx.stroke();
      if (sel) { ctx.save(); ctx.globalAlpha = 0.18; ctx.fillStyle = h.color; roundRect(ctx, x, hy, cw, ch, 16); ctx.fill(); ctx.restore(); }
      var im = IMG[h.portrait || h.frames.idle[0]];
      if (im) {
        ctx.save(); ctx.imageSmoothingEnabled = false;
        if (locked) ctx.globalAlpha = 0.22;
        var sc = Math.min(1.5, 138 / im.height), dw2 = im.width * sc, dh2 = im.height * sc;
        ctx.drawImage(im, x + cw / 2 - dw2 / 2, hy + 8 + (140 - dh2) / 2, dw2, dh2);
        ctx.restore();
      }
      if (locked) {
        var lockCost = META_DEFS.hero5.cost[0];
        txt(ctx, '未 解 锁', x + cw / 2, hy + 96, 26, '#ffb3a8', { align: 'center', stroke: 'rgba(0,0,0,0.85)', strokeW: 5 });
        txt(ctx, h.name + ' · ' + h.title, x + cw / 2, hy + 132, 20, 'rgba(255,255,255,0.82)', { align: 'center' });
        txt(ctx, (G.touch ? '工坊 ' : '工坊花费 ') + lockCost + ' 金币解锁', x + cw / 2, hy + (G.touch ? 166 : 164), ts(15), '#ffe27a', { align: 'center', weight: 'normal', shadow: false });
        txt(ctx, '（当前金币 ' + G.meta.coins + '）', x + cw / 2, hy + (G.touch ? 191 : 188), ts(14), 'rgba(255,255,255,0.72)', { align: 'center', weight: 'normal', shadow: false });
        txt(ctx, '点击卡片前往工坊', x + cw / 2, hy + (G.touch ? 218 : 214), ts(13), 'rgba(159,232,255,0.85)', { align: 'center', weight: 'normal', shadow: false });
        hotspot('hero' + i, x, hy, cw, ch);
        continue;
      }
      txt(ctx, h.name, x + cw / 2, hy + 130, 24, '#fff', { align: 'center' });
      // B5（B-3）：触屏下技能卡小字 ×1.35（14/13→19）并下移行距；触屏用「技 / 大」代替 K / L 键名；特性长句（skillNote）触屏不画，避免与范围行叠字
      // 6 张卡（cw=200）后：非触屏特性说明改 11px 自动折 2 行，避免长句跨到邻卡
      txt(ctx, h.title, x + cw / 2, hy + (G.touch ? 152 : 148), ts(14), h.color, { align: 'center', shadow: false });
      txt(ctx, G.touch ? ('技 ' + h.skillName) : ('K ' + h.skillName), x + cw / 2, hy + (G.touch ? 178 : 169), ts(14), 'rgba(255,255,255,0.92)', { align: 'center', weight: 'normal', shadow: false });
      txt(ctx, G.touch ? ('大 ' + h.ultName) : ('L ' + h.ultName), x + cw / 2, hy + (G.touch ? 203 : 186), ts(14), 'rgba(255,255,255,0.86)', { align: 'center', weight: 'normal', shadow: false });
      // 技能作用范围（与 activateSkill 的 h.reach、技能特效尺寸一致）
      txt(ctx, G.touch ? ('范围 ' + h.reach + 'px') : ('范围：前方 ' + h.reach + 'px'), x + cw / 2, hy + (G.touch ? 227 : 203), ts(13), '#ffe08a', { align: 'center', weight: 'normal', shadow: false });
      if (!G.touch) {
        var nlines = wrapNote(ctx, h.skillNote || '', cw - 18, 11);
        for (var ni = 0; ni < nlines.length; ni++) txt(ctx, nlines[ni], x + cw / 2, hy + 218 + ni * 12, 11, 'rgba(255,255,255,0.78)', { align: 'center', weight: 'normal', shadow: false });
      }
      hotspot('hero' + i, x, hy, cw, ch);
    }

    // 地图卡（9 张：旧 3 张废墟 + 新 6 张末世废土，3 列 × 3 行）；标题合并到「选择英雄」同一行右侧，避免与英雄卡底部文字重叠
    txt(ctx, '地图 9 张（3 废墟 + 6 废土）· 种子 ' + G.seed + (G.seedFixed ? '（URL 固定）' : ''), W - 24, 170, ts(15), 'rgba(255,255,255,0.82)', { align: 'right', weight: 'normal' });
    var mw = 342, mh = 60, mgap = 16, mgapY = 5, mx0 = (W - (mw * 3 + mgap * 2)) / 2, my0 = 430;
    for (var k = 0; k < MAP_LIST.length; k++) {
      var m = MAP_LIST[k], row = Math.floor(k / 3), col = k % 3;
      var mx = mx0 + col * (mw + mgap), my = my0 + row * (mh + mgapY), sel2 = k === G.mapIdx, hov2 = isHover('map' + k);
      roundRect(ctx, mx, my, mw, mh, 12);
      ctx.fillStyle = sel2 ? 'rgba(20,24,38,0.92)' : (hov2 ? 'rgba(18,20,32,0.86)' : 'rgba(10,12,20,0.74)'); ctx.fill();
      ctx.lineWidth = sel2 ? 3 : 2; ctx.strokeStyle = sel2 ? m.accent : 'rgba(255,255,255,0.14)'; ctx.stroke();
      var mim = IMG[m.key];
      if (mim) { ctx.save(); roundRect(ctx, mx + 8, my + 7, 82, 46, 6); ctx.clip(); ctx.imageSmoothingEnabled = false; ctx.drawImage(mim, mx + 8, my + 7, 82, 46); ctx.restore(); }
      txt(ctx, m.name, mx + 100, my + 22, ts(G.touch ? 15 : 18), '#fff');
      txt(ctx, G.touch ? ('首领 ' + m.bossName) : ('首领：' + m.bossName), mx + 100, my + 38, ts(G.touch ? 10 : 12), m.accent, { shadow: false });
      var mnames = m.mobs.map(function (id2) { return MOB_DEFS[id2].name; }).filter(function (v, ii, arr) { return arr.indexOf(v) === ii; });
      txt(ctx, '小怪：' + mnames.join(' / '), mx + 100, my + 52, ts(G.touch ? 9 : 11), 'rgba(255,255,255,0.82)', { shadow: false, weight: 'normal' });
      hotspot('map' + k, mx, my, mw, mh);
    }

    // 开始按钮
    drawButton(ctx, 'start', W / 2 - 190, 630, 380, 44, G.touch ? '开 始 冒 险' : '开 始 冒 险 （Enter）', true);
    // B5（B-3）：触屏用一句触屏操作说明替换整行键盘提示
    txt(ctx, G.touch ? '左下摇杆移动（上推跳 / 空中再推二段跳）· 右下按钮：跳 / 攻 / 滚 / 冲 / 技 / 大 · 右上「Ⅱ」暂停' : 'A/D 移动 · Shift 冲刺 · W 跳（二段跳） · S 翻滚（无敌帧 · 擦弹回能） · 空中 S 速降 · J 连击 · K 技能 · L 大招 · S+跳 下穿平台 · 拉杆开门 · 宝箱 · 弹簧板', W / 2, 698, ts(13), 'rgba(255,255,255,0.92)', { align: 'center', weight: 'normal', shadow: false });
    if (G.metaOpen) drawWorkshop(ctx);
  }
  // 结算面板（C5：评级大字 S/A/B/C + 用时 / 最高连击 / 受伤 / 金币）
  function drawPanel(ctx, title, color, sub) {
    var pw = 840, ph = 560, px = (W - pw) / 2, py = (H - ph) / 2;
    roundRect(ctx, px, py, pw, ph, 20); ctx.fillStyle = 'rgba(10,12,20,0.94)'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = color; ctx.stroke();
    txt(ctx, title, px + 46, py + 68, 46, color, { stroke: 'rgba(0,0,0,0.6)', strokeW: 6 });
    txt(ctx, sub, px + 48, py + 100, ts(17), 'rgba(255,255,255,0.85)', { weight: 'normal', shadow: false });
    var p = G.player, win = G.state === 'victory';
    var rows = [
      ['英雄', p.def.name + ' · ' + p.def.title],
      ['地图', G.map.name],
      ['Boss', G.boss.def.name + (G.boss.dead ? '（已击破）' : '（剩余 ' + Math.ceil(G.boss.hp) + ' 血）')],
      ['用时', G.runT.toFixed(1) + ' 秒'],
      ['击杀小怪', G.kills + ' 只'],
      ['最高连击', p.maxCombo + ' 连'],
      ['受伤次数', (p.dmgTaken || 0) + ' 次' + (p.dmgTaken === 0 ? '（无伤！）' : '')],
      ['金币', win ? (G.coinCount + ' 枚 × 50 = +' + fmt(G.coinBonus) + ' 分') : (G.coinCount + ' 枚（通关后 ×50 换分）')],
      ['得分', fmt(G.score) + (win ? '（通关 +500' + (G.coinBonus > 0 ? ' · 金币 +' + fmt(G.coinBonus) : '') + '）' : '')]
    ];
    var rowsX = px + 40, rowsW = pw - 300;
    for (var i = 0; i < rows.length; i++) {
      var y = py + 120 + i * 35;
      roundRect(ctx, rowsX, y, rowsW, 30, 8); ctx.fillStyle = 'rgba(255,255,255,0.055)'; ctx.fill();
      txt(ctx, rows[i][0], rowsX + 16, y + 21, ts(17), 'rgba(255,255,255,0.82)', { weight: 'normal', shadow: false });
      var isScore = i === rows.length - 1, isCoin = i === rows.length - 2;
      txt(ctx, rows[i][1], rowsX + rowsW - 16, y + 21, ts(17), isScore ? '#ffe066' : (isCoin && win ? '#ffe27a' : '#fff'), { align: 'right', weight: 'normal' });
    }
    // 评级大字（右栏）
    var gx = px + pw - 234, gy = py + 118, gw = 196, gh = 252;
    roundRect(ctx, gx, gy, gw, gh, 18); ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.stroke();
    txt(ctx, '评 级', gx + gw / 2, gy + 36, 20, 'rgba(255,255,255,0.82)', { align: 'center', weight: 'normal', shadow: false });
    var gr = G.grade || 'B';
    var gcol = gr === 'S' ? '#ffd166' : (gr === 'A' ? '#9fe8ff' : (gr === 'B' ? '#d8dce6' : '#ff8a8a'));
    var gscale = 1 + 0.06 * Math.sin(G.tGlobal * 5);
    ctx.save(); ctx.translate(gx + gw / 2, gy + 150); ctx.scale(gscale, gscale);
    txt(ctx, gr, 0, 44, 128, gcol, { align: 'center', stroke: 'rgba(0,0,0,0.75)', strokeW: 10 });
    ctx.restore();
    var gtxt = gr === 'S' ? '完美演出' : (gr === 'A' ? '干净利落' : (gr === 'B' ? '合格冒险者' : '再接再厉'));
    txt(ctx, gtxt, gx + gw / 2, gy + 226, ts(17), gcol, { align: 'center', weight: 'normal', shadow: false });
    // 金币存入提示（局外成长）；B5：触屏放大后移到面板底（行区下方、按钮上方）居中，不再压住「金币 / 得分」两行
    txt(ctx, '本局金币 +' + (G.coinCount + (win ? 5 : 0)) + ' 已存入工坊（持有 ' + G.meta.coins + '）', G.touch ? px + pw / 2 : gx + gw / 2, G.touch ? py + ph - 100 : gy + gh + 22, ts(13), 'rgba(255,226,122,0.9)', { align: 'center', weight: 'normal', shadow: false });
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
    // C1：三选一强化面板（累计击杀达标时暂停世界并弹出）
    if (G.choice && st === 'play') {
      ctx.fillStyle = 'rgba(4,6,12,0.78)'; ctx.fillRect(0, 0, W, H);
      txt(ctx, '战 利 强 化 · 三 选 一', W / 2, 150, 46, '#ffe066', { align: 'center', stroke: 'rgba(0,0,0,0.85)', strokeW: 8 });
      txt(ctx, G.touch ? '点卡片选择（本局生效，选完继续）' : '按 1 / 2 / 3 或点击卡片选择（本局生效，选完继续）', W / 2, G.touch ? 200 : 196, ts(18), 'rgba(255,255,255,0.88)', { align: 'center', shadow: false, weight: 'normal' });
      var cw2 = 330, ch2 = 300, gap2 = 26, cx0 = (W - (cw2 * 3 + gap2 * 2)) / 2, cy2 = 240;
      for (var ci = 0; ci < G.choice.opts.length; ci++) {
        var cd = G.choice.opts[ci], cxp = cx0 + ci * (cw2 + gap2), hov = isHover('pick' + ci);
        roundRect(ctx, cxp, cy2, cw2, ch2, 18);
        ctx.fillStyle = hov ? 'rgba(30,34,52,0.96)' : 'rgba(14,16,26,0.94)'; ctx.fill();
        ctx.lineWidth = hov ? 4 : 2; ctx.strokeStyle = cd.color; ctx.stroke();
        roundRect(ctx, cxp + cw2 / 2 - 34, cy2 + 22, 68, 42, 10); ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill();
        txt(ctx, String(ci + 1), cxp + cw2 / 2, cy2 + 53, 28, '#fff', { align: 'center' });
        txt(ctx, cd.name, cxp + cw2 / 2, cy2 + 118, 38, cd.color, { align: 'center', stroke: 'rgba(0,0,0,0.75)', strokeW: 6 });
        // B5（B-3）：触屏字号放大后每行 11 字（避免顶到卡片边）
        var lines = cd.desc.match(new RegExp('.{1,' + (G.touch ? 11 : 13) + '}', 'g')) || [cd.desc];
        for (var wi = 0; wi < lines.length; wi++) txt(ctx, lines[wi], cxp + cw2 / 2, cy2 + 168 + wi * (G.touch ? 32 : 30), ts(18), 'rgba(255,255,255,0.92)', { align: 'center', weight: 'normal', shadow: false });
        // B4/B5：触屏没有 1/2/3 键，统一写「点击选择」
        txt(ctx, (hov || G.touch) ? '点击选择' : '按 ' + (ci + 1) + ' 选择', cxp + cw2 / 2, cy2 + ch2 - 24, ts(16), cd.color, { align: 'center', shadow: false, weight: 'normal' });
        hotspot('pick' + ci, cxp, cy2, cw2, ch2);
      }
      return;
    }
    if (G.paused && st === 'play') {
      ctx.fillStyle = 'rgba(4,6,12,0.72)'; ctx.fillRect(0, 0, W, H);
      txt(ctx, '已 暂 停', W / 2, 270, 56, '#fff', { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 8 });
      txt(ctx, G.touch ? '点下方按钮继续 / 重开 / 返回主菜单' : 'P / Enter 继续 · R 重新开始 · Esc 返回主菜单', W / 2, 316, ts(18), 'rgba(255,255,255,0.85)', { align: 'center', shadow: false, weight: 'normal' });
      drawButton(ctx, 'resume', W / 2 - 170, 360, 340, 54, G.touch ? '继续游戏' : '继续游戏 (P)', true);
      drawButton(ctx, 'restart', W / 2 - 170, 428, 340, 54, G.touch ? '重新开始' : '重新开始 (R)', false);
      drawButton(ctx, 'menu', W / 2 - 170, 496, 340, 54, G.touch ? '返回主菜单' : '返回主菜单 (Esc)', false);
      // BUG-01 / R 修复：中途退出或重新开始（R / 面板「重新开始」）都会先把本局金币存入工坊（不计失败），在按钮下明确告知
      txt(ctx, G.coinCount > 0 && !G.train ? ('退出 / 重开都会把本局 ' + G.coinCount + ' 枚金币存入工坊（不计失败）') : (G.train ? '练习模式：本局金币不计入工坊' : '退出 / 重开不计失败'), W / 2, 580, ts(16), G.coinCount > 0 && !G.train ? '#ffe27a' : 'rgba(255,255,255,0.72)', { align: 'center', shadow: false, weight: 'normal' });
    }
    if (st === 'victory') {
      var P = drawPanel(ctx, '任 务 完 成', '#ffe066', 'BOSS「' + G.boss.def.name + '」已被击破！');
      var by = P.py + P.ph - 80;
      drawButton(ctx, 'restart', P.px + 60, by, 280, 54, '再来一局 (Enter)', true);
      drawButton(ctx, 'menu', P.px + P.pw - 340, by, 280, 54, '返回主菜单 (Esc)', false);
    }
    if (st === 'defeat') {
      var P2 = drawPanel(ctx, '行 动 失 败', '#ff6b6b', '生命耗尽……再来一次！');
      var by2 = P2.py + P2.ph - 80;
      drawButton(ctx, 'restart', P2.px + 60, by2, 280, 54, '重新挑战 (Enter)', true);
      drawButton(ctx, 'menu', P2.px + P2.pw - 340, by2, 280, 54, '返回主菜单 (Esc)', false);
    }
  }
  // A5 / B4：区域名大字横幅（Boss 出场演出时显示 区域名 + BOSS 大字；进入新 zone 时淡入淡出）
  // 全宽横幅仅在冻结战斗的入场镜头中出现。行进时地区名常驻路线条。
  function drawBanner(ctx) {
    var c = G.cine;
    if (!c) return;
    var a = clamp(Math.min(c.t/.25, (c.dur-c.t)/.45),0,1);
    ctx.save(); ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(4,6,12,.64)'; ctx.fillRect(0,148,W,178);
    ctx.fillStyle = c.color; ctx.fillRect(0,148,W,3); ctx.fillRect(0,323,W,3);
    ctx.translate((1-clamp(c.t/.3,0,1))*28,0);
    txt(ctx,c.zoneName,W/2,234,58,c.color,{align:'center',strokeW:8});
    txt(ctx,c.sub,W/2,288,26,'#fff',{align:'center',strokeW:5});
    ctx.restore();
  }

  // ==================== 总渲染 ====================
  function render() {
    var ctx = G.ctx;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);   // B5（B-10）：后备缓冲按 DPR 放大，逻辑坐标仍是 1280×720
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#0a0b10'; ctx.fillRect(0, 0, W, H);
    G.hotspots = [];
    if (G.state === 'loading') {
      txt(ctx, STORY_MODE && SD ? (SD.meta.title + ' · ' + SD.meta.sub) : '海岸疾跑 · 冒险版', W / 2, 300, 56, '#fff', { align: 'center' });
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
    if (G.story) { renderStory(ctx); return; }

    var sx = 0, sy = 0;
    if (G.shakeT > 0) { var m = G.shakeMag * clamp(G.shakeT / 0.3, 0, 1); sx = (Math.random() - 0.5) * 2 * m; sy = (Math.random() - 0.5) * 2 * m; }
    ctx.save();
    ctx.translate(sx, sy);
    drawBackground(ctx);
    drawGround(ctx);
    drawWeatherBack(ctx);
    ctx.save();
    ctx.translate(-Math.round(G.cam), 0);
    drawArenaTerrain(ctx);
    drawPlatforms(ctx);
    if (G.hero.mode === 'leap') drawGrapples(ctx);
    drawInteractables(ctx);
    drawWarnings(ctx);
    drawBoss(ctx);
    drawMobs(ctx);
    drawHazards(ctx);                                 // Boss 专属技能场地物：吐息 / 地刺 / 地池 / 沙卷风 / 爆环
    drawFxLayer(ctx, 'back');
    drawPlayer(ctx);
    var dodger = G.player;
    if (dodger && !dodger.dead && dodger.pdT > .43) {
      var pulse = (dodger.pdT-.43)/.47;
      ctx.save(); ctx.globalAlpha = pulse;
      ctx.strokeStyle = '#ffdf77'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(dodger.x, dodger.y-4, 64-pulse*28, 9, 0, 0, 2*Math.PI); ctx.stroke();
      ctx.restore();
    }
    drawAxes(ctx);
    drawRocks(ctx);
    drawMeteors(ctx);
    drawOrbs(ctx);
    drawWaves(ctx);
    drawArenaBurst(ctx);
    drawFxLayer(ctx, 'front');
    drawParts(ctx);
    drawLights(ctx);
    drawTexts(ctx);
    ctx.restore();
    ctx.restore();
    drawWeatherFront(ctx);

    drawHUD(ctx);
    drawBanner(ctx);
    drawOverlay(ctx);
  }

  // ==================== 主循环 ====================
  var last = 0, runtimeErr = '';
  // P2-14：主循环抛错后只 console.error 一次，之后固定在画布上显示错误信息（不再静默刷屏）
  function drawErrorBanner(ctx, msg) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);   // B5（B-10）：与 render() 同一基准变换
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
      // —— 阶段 A/B/C 新增观测字段 ——
      chainIdx: p ? p.chainIdx : 0, chainT: p ? +p.chainT.toFixed(2) : 0, airAtk: p ? (p.airAtk || 0) : 0,
      onPlat: p ? !!p.onPlat : false, groundY: p ? p.groundY : null, maxHp: p ? p.maxHp : null,
      hitstop: +G.hitstop.toFixed(3), zone: G.zoneIdx, zoneName: (G.map.zones && G.map.zones[G.zoneIdx]) ? G.map.zones[G.zoneIdx].name : '',
      banner: G.banner ? G.banner.title : '', choice: G.choice ? G.choice.opts.map(function (o) { return o.id; }) : null,
      grade: G.grade || null, train: !!G.train, seed: G.seed, timers: G.timers.length,
      meta: JSON.parse(JSON.stringify(G.meta)), mods: p ? Object.keys(p.mods).filter(function (k) { return p.mods[k]; }) : [],
      platforms: G.platforms.length, grapples: G.grapples.length,
      inter: G.interactables ? G.interactables.filter(function (it) { return !it.dead; }).length : 0,
      boss: b ? { id: b.id, hp: b.hp, hpShown: +(b.hpShown == null ? b.hp : b.hpShown).toFixed(1), maxHp: b.maxHp, awake: b.awake, state: b.state, action: b.action, lastAction: b.lastAction || null, recoverT: b.recoverT ? +b.recoverT.toFixed(2) : 0, shield: b.shield, stun: +b.stunT.toFixed(2), enraged: b.enraged, dead: b.dead, face: b.face } : null,
      mobs: G.mobs.filter(function (m) { return !m.dead; }).map(function (m) { return m.kind + '@' + Math.round(m.x) + ':' + m.hp + (m.affix ? '/' + m.affix : '') + (m.state && m.state !== 'idle' && m.state !== 'windup' && m.state !== 'fly' ? '/' + m.state : '') + (m.stunT > 0 ? '/stun' : ''); }),
      orbs: G.orbs.length, waves: G.waves.length, rocks: G.rocks.length, warn: G.warnRings.length, meteors: G.meteors.length, fx: G.fx.length,
      haz: G.haz.map(function (z) { return z.kind + ':' + z.style; }).join(','),
      axes: G.axes.length, thunder: p ? +(p.thunderT || 0).toFixed(2) : 0, heroId: p ? p.def.id : null,
      weather: G.weather ? G.weather.type : null, wind: G.weather ? Math.round(G.weather.wind) : 0, drops: G.weather ? G.weather.drops.length : 0, flakes: G.weather ? G.weather.flakes.length : 0, bolt: !!(G.weather && G.weather.bolt), flash: G.weather ? +G.weather.flash.toFixed(2) : 0,
      arena: G.arena ? { theme: G.arena.theme, platforms: G.arena.platforms.length, fissures: G.arena.fissures.map(function (f) { return f.state; }), enraged: !!G.arena.enraged } : null,
      dashCd: p ? +p.spdDashCd.toFixed(2) : 0, dashT: p ? +p.spdDashT.toFixed(2) : 0, airDash: p ? !!p.airDash : false, pdT: p ? +(p.pdT || 0).toFixed(2) : 0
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
    start: function (hi, mi) { bankRunCoins(); newRun(hi == null ? G.heroIdx : hi, mi == null ? G.mapIdx : mi); },   // 调试接口：局中直接开新局同样先存金币（同 BUG-01 / R 口径）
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
      b.recoverT = 0; b.action = name; b.state = 'windup'; b.t = 0.35; b.bigT = 0; b.bigDur = 0.55;
      return true;
    },
    skip: function (sec, opt) {
      opt = opt || {};
      if (opt.god) G.debug.invincible = true;
      // BUG-02：三选一面板打开时 update() 直接 return（世界冻结，G.state 仍是 'play'），原来 skip 循环永远等不到 victory/defeat。
      // 现在自动（或按 opt.pick 指定索引）选一张卡再继续；默认在 autoplay 下开启，opt.autoPick 可显式开关。
      var autoPick = opt.autoPick != null ? !!opt.autoPick : !!opt.autoplay;
      var n = Math.floor(sec / 0.016), res = { stalled: false, picked: 0 };
      for (var i = 0; i < n; i++) {
        if (G.choice && G.state === 'play') {
          if (!autoPick) { res.stalled = true; break; }   // 不自动选卡：提前退出，调用方可用 res.stalled 断言
          pickUpgrade(opt.pick != null ? clamp(opt.pick | 0, 0, G.choice.opts.length - 1) : Math.floor(rng() * G.choice.opts.length));
          res.picked++;
          continue;
        }
        if (opt.autoplay) autoplayStep();
        update(0.016);
        if (G.state === 'victory' || G.state === 'defeat') break;
      }
      if (opt.god === false) G.debug.invincible = false;
      return res;
    },
    setInput: function (o) { for (var k in o) { if (k in G.inp) G.inp[k] = !!o[k]; } },
    assetKeys: collectKeys,
    enterMenu: function () { bankRunCoins(); computeAllScales(); G.state = 'menu'; last = performance.now(); },   // 调试接口：局中直接回菜单也先存金币
    // —— 阶段 B/C 新增调试方法 ——
    setSeed: function (s) { G.seed = (s >>> 0); G.seedFixed = true; },
    pickUpgrade: function (i) { pickUpgrade(i); },
    openChoice: openChoice,
    startTrain: function (hi, mi) { bankRunCoins(); G.train = true; newRun(hi == null ? G.heroIdx : hi, mi == null ? G.mapIdx : mi); },   // 局中直接进练习房：先把普通局金币存了（练习局本身不入账）
    trainAttack: forceTrainAttack,
    buyMeta: buyMeta,
    computeGrade: computeGrade,
    snapshot: snapshot
  };

  // ==================== 启动 ====================
  function collectKeys() {
    var keys = {};
    function add(k) { keys[k.split('#')[0]] = 1; }
    HERO_LIST.forEach(function (h) {
      Object.keys(h.frames).forEach(function (st) { h.frames[st].forEach(add); });
      if (h.fx) Object.keys(h.fx).forEach(function (n) { h.fx[n].forEach(add); });
      if (h.portrait) add(h.portrait);
    });
    Object.keys(BOSS_DEFS).forEach(function (id) {
      var b = BOSS_DEFS[id];
      Object.keys(b.frames).forEach(function (st) {
        var v = b.frames[st]; if (!v) return;
        if (Array.isArray(v)) v.forEach(add); else add(v);
      });
    });
    Object.keys(MOB_DEFS).forEach(function (id) {
      var m = MOB_DEFS[id];
      Object.keys(m.frames).forEach(function (st) { m.frames[st].forEach(add); });
    });
    if (STORY_MODE && SD.enemyPack) SD.enemyPack.guards.forEach(function (d) { d.skills.forEach(function (s) { add(s.sfx); }); });
    FX_NAMES.forEach(function (n) { add(FXK(n)); });
    MAP_LIST.forEach(function (m) { add(m.key); });
    if (typeof STORY_ART === 'object' && STORY_ART) Object.keys(STORY_ART).forEach(function (k) { add(STORY_ART[k]); });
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
    if (STORY_MODE) { storyPrepareSheets(); storyBoot(); return; }
    enterMenu();
  }
  function startLoading() {
    G.state = 'loading'; G.loading = 0; G.loadFails = []; G.loadingDone = false;
    for (var k in IMG) { if (Object.prototype.hasOwnProperty.call(IMG, k)) delete IMG[k]; }
    var keys = collectKeys().filter(function (k) { return k.slice(-4) !== '.wav'; }); G.total = keys.length;
    loadImages(keys, function (d) { G.loading = d; }).then(function (fails) { finishLoad(fails); });
  }
  function boot() {
    var canvas = document.getElementById('game');
    if (!canvas) return;
    // B5（B-10）：按 devicePixelRatio 提高后备缓冲（上限 2×；桌面 DPR=1 时仍是 1280×720，观感不变）。
    // 逻辑坐标仍是 1280×720（所有绘制/命中都用逻辑坐标），只在 render()/drawErrorBanner() 用 setTransform(DPR,0,0,DPR,0,0) 放大
    DPR = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    // 高分屏下让浏览器对整幅画布做平滑缩放（文字不再呈块状锯齿）；DPR=1 时保留 CSS 的 pixelated（像素画硬边）
    if (DPR > 1) canvas.style.imageRendering = 'auto';
    G.ctx = canvas.getContext('2d');
    loadSave();
    // C3：URL 参数 ?seed=123 固定随机种子（复现同一局：小怪词缀 / 三选一 / Boss 选招顺序）
    try {
      var mSeed = /[?&]seed=(\d+)/.exec(window.location.search || '');
      if (mSeed) { G.seed = (parseInt(mSeed[1], 10) >>> 0); G.seedFixed = true; }
    } catch (eSeed) { }
    G.hero = HERO_LIST[G.heroIdx]; G.map = MAP_LIST[G.mapIdx];
    bindInput(canvas);
    G.state = 'loading';
    last = performance.now();
    requestAnimationFrame(frame);     // 先起主循环：loading 态每帧渲染加载页（含重试 / 继续游玩按钮）
    startLoading();
  }

  // ==================== 故事模式《归潮：海岸余烬》M1 ====================
  // 目标：不重写引擎、不换视角、不新增美术，用现有地图/角色/小怪/Boss 承载剧情层。
  // 数据在 src/story-data.js（window.__STORY__），本模块只做：场景装配、E 互动、对话、商店、图鉴、终端、存档。
  var SD = window.__STORY__ || null;
  var STORY_MODE = !!(window.__STORY_MODE__ && SD);
  var STORY_KEY = 'coast_story_v1';
  var ST = null;
  var STORY_SCENE_NAME = { village: '归潮村', w1: '风蚀站', map1: '沸潮站', map2: '悬潮站', w2: '炉心站', w3: '育潮站', w4: '凝潮站', w5: '沉城站', w6: '暗潮站' };
  var STORY_NPC_COL = {
    npc_cenbo: { robe: '#3b4a56', trim: '#8fb6c4', skin: '#d8c3a5', hair: '#cfd6dd' },
    npc_aman: { robe: '#6b4a2a', trim: '#e8c48a', skin: '#e0c1a0', hair: '#2b2118' },
    npc_xiaotu: { robe: '#2f3d52', trim: '#9fe8ff', skin: '#e6cdaa', hair: '#1c2430' },
    npc_atie: { robe: '#4a3a2c', trim: '#ff8a3d', skin: '#c99a72', hair: '#241a12' }
  };

  function storyIsMech(kind) { return ['vane','valve','anchor','gauge','vent','furnace','stela','breaker'].indexOf(kind) >= 0; }
  function storyStationLock(id) {
  var meta=null,def=SD[id];
  for(var i=0;i<SD.stations.length;i++)if(SD.stations[i].id===id)meta=SD.stations[i];
  if(!meta||!meta.open||!def||!def.mapKey||!def.platforms||!def.boss)return '这条路线尚未接通';
  if(storySealDone(id))return '';
  var need=meta.chapter===3?6:(meta.chapter===2?3:0);
  return storySealCount()<need?'需 '+need+' 枚塔印（现有 '+storySealCount()+'）':'';
}
  function storyRouteHint() {
  if(storySealCount()>=8)return ST.flags.finale?'海已归来，可重访八站':'八印齐备，去村尾灯塔点灯';
  for(var i=0;i<SD.stations.length;i++){var s=SD.stations[i];if(!storySealDone(s.id)&&!storyStationLock(s.id))return '下一站：'+s.name+' · 在归潮图选站';}
  return '在归潮图查看后续路线';
}
  function storyTreasureCoins(n) {
  if(!storyCharmOn('catseye'))return n;
  var value=n*1.25+(ST.flags.treasureFraction||0),whole=Math.floor(value);
  ST.flags.treasureFraction=value-whole;return whole;
}
  function storyBeacon() {
  if(storySealCount()<8){ST.dlg={lines:[{who:'',text:'灯罩仍锁着。已收集 '+storySealCount()+' / 8 枚塔印。'},{who:'',text:storyRouteHint()}],i:0,ch:0,onDone:null};return;}
  if(ST.flags.finale){openDialogue('finale_revisit',null);return;}
  ST.finaleActive=true;G.cam=1560;G.camTarget=G.cam;
  openDialogue('finale',function(){ST.flags.finale=1;ST.finaleActive=false;storyEnterVillage();storyToast('八站篇已完成 · 可继续探索');});
}
  function storyFinaleVisual(ctx) {
  if(!ST.finaleActive||!ST.dlg)return;
  var part=ST.dlg.i,g=ctx.createLinearGradient(0,340,0,H);
  g.addColorStop(0,part===2?'rgba(222,248,255,0.18)':'rgba(36,120,170,0)');
  g.addColorStop(1,part===2?'rgba(222,248,255,0.76)':'rgba(22,94,140,0.82)');
  if(part>=1){ctx.fillStyle=g;ctx.fillRect(0,340,W,H-340);}
  ctx.save();ctx.globalCompositeOperation='lighter';ctx.strokeStyle=part===2?'#e5fbff':'#ffd166';ctx.lineWidth=4;
  ctx.beginPath();ctx.arc(640,220,44+part*13,0,Math.PI*2);ctx.stroke();ctx.restore();
}
  function storyPocketInterior(ctx,b,stid) {
  var def=SD[stid],col=def.accent;
  ctx.fillStyle='#080c12';ctx.fillRect(-60,-10,1460,740);
  storyTileFill(ctx,'tileStone',-60,0,1460,b-30,24,0.24);
  ctx.fillStyle='rgba(6,10,18,0.72)';ctx.fillRect(-60,0,1460,b-30);
  ctx.fillStyle='#26303c';ctx.fillRect(-60,b-2,1460,12);
  ctx.fillStyle='#101820';ctx.fillRect(-60,b+10,1460,240);
  ctx.strokeStyle=col;ctx.lineWidth=3;
  for(var i=0;i<5;i++){
    var wx=150+i*240;
    ctx.fillStyle='rgba(80,110,140,0.10)';ctx.fillRect(wx,154,150,92);ctx.strokeRect(wx,154,150,92);
    if(stid==='w3'||stid==='w4'||stid==='w6'){ctx.fillStyle='#26303c';ctx.fillRect(wx-10,366,168,24);ctx.fillRect(wx,390,10,80);}
  }
  ctx.fillStyle='#303c48';ctx.fillRect(750,b-106,64,106);
  storyDraw(ctx,'crate',360,b-2,38);
  txt(ctx,def.pocket.name,620,112,ts(20),col,{align:'center',shadow:false});
  txt(ctx,'遗物留在这里，门外的路仍通向海。',620,294,ts(14),'#aab8c8',{align:'center',shadow:false});
}
  // Pixel Search CC0 sprites share one bottom-center anchor in both states.
  var STORY_MECH_VISUALS = {
    gauge: { key: 'gauge', size: 80, stem: 24, color: '#8cdbc7', off: '待开闸', on: '已开闸' },
    vent: { key: 'fungus', size: 80, stem: 0, color: '#a9d97b', off: '待封闭', on: '已封闭' },
    furnace: { key: 'furnace', size: 112, stem: 0, color: '#ffb35e', off: '待点燃', on: '已点燃' },
    stela: { key: 'stela', size: 112, stem: 0, color: '#a4e0d1', off: '待唤醒', on: '已唤醒' },
    breaker: { key: 'breaker', size: 96, stem: 0, color: '#8cdbc7', off: '待通电', on: '已通电' }
  };
  function drawStoryMechanism(ctx,it,x,b) {
    var v = STORY_MECH_VISUALS[it.kind]; if (!v) return;
    var lit = !!it.lit, height = v.size + v.stem, top = b - height;
    var key = v.key + (lit ? 'On' : ''), mc = lit ? v.color : '#ded8c8';
    ctx.save();
    ctx.fillStyle = 'rgba(5,10,16,0.38)';
    ctx.beginPath(); ctx.ellipse(x,b-1,v.size*0.30,5,0,0,Math.PI*2); ctx.fill();
    if (it.kind === 'gauge') {
      // A narrow pipe carries the pressure dial; the sprite remains the focal point.
      ctx.fillStyle = '#242d38'; ctx.fillRect(x-7,b-32,14,30);
      ctx.fillStyle = '#74818b'; ctx.fillRect(x-5,b-32,4,27);
      ctx.fillStyle = '#424c58'; ctx.fillRect(x-13,b-6,26,6);
    }
    var glow = (it.kind === 'vent') ? !lit : lit;
    if (glow) {
      var gy = it.kind === 'furnace' ? b-43 : top+v.size*0.5;
      var radius = it.kind === 'furnace' ? 62 : 42;
      var halo = ctx.createRadialGradient(x,gy,3,x,gy,radius);
      halo.addColorStop(0,v.color); halo.addColorStop(1,'rgba(0,0,0,0)');
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.12 + 0.025*Math.sin(G.tGlobal*3.6+it.x);
      ctx.fillStyle = halo; ctx.fillRect(x-radius,gy-radius,radius*2,radius*2); ctx.restore();
    }
    if (!storyDraw(ctx,key,x,b-v.stem,v.size)) {
      // A missing download stays identifiable without another block-shaped placeholder.
      storyDraw(ctx,it.kind === 'furnace' ? 'campfire' : 'lever',x,b,64);
    }
    txt(ctx,(it.name||'机关')+' · '+(lit?v.on:v.off),x,top-17,ts(13),mc,{align:'center',stroke:'#080c12',strokeW:3});
    ctx.restore();
  }

  function storyInstallEnemies(){
  if(!STORY_MODE||!SD.enemyPack)return;
  SD.enemyPack.mobs.forEach(function(d){
    var cfg=d.cfg,b=d.bounds,k=Math.min(cfg.height/(b[3]-b[1]),112/(b[2]-b[0]));
    var frames={idle:[],attack:[],dead:[d.sheet+'#0']};
    d.meta.frames.forEach(function(f){frames[f.anim].push(d.sheet+'#'+f.i);});
    MOB_DEFS[d.id]={name:d.name,k:k,hw:(b[2]-b[0])*k*0.35,hh:(b[3]-b[1])*k*0.42,cy:cfg.fly?95:(b[3]-b[1])*k*0.42,fly:!!cfg.fly,ai:cfg.ai,hp:cfg.hp,spd:cfg.spd,artRight:true,orbKind:cfg.orb,frames:frames,sheet:d,attackDuration:d.meta.frames.filter(function (f) { return f.anim === 'attack'; }).reduce(function (sum, f) { return sum + f.dur / 1000; }, 0)};
  });
  SD.enemyPack.guards.forEach(function(d){
    var f=function(i){return d.sheet+'#'+i;},attacks=[];
    d.skills.forEach(function(skill,i){
      var key=d.id+'_'+i,shape={},k;
      for(k in skill.shape)if(Object.prototype.hasOwnProperty.call(skill.shape,k))shape[k]=skill.shape[k];
      shape.name=skill.name;shape.windup=0.7;shape.cast=shape.rush?0.65:0.4;shape.pick='any';shape.frame='skillA';shape.recipe=skill.particles;shape.sound=skill.sfx;shape.poses=skill.poses;
      BOSS_SKILLS[key]=shape;attacks.push(key);
    });
    BOSS_DEFS[d.id]={id:d.id,name:d.name,sub:'深层守卫 · '+d.weakness,hp:d.hp,targetH:220,artRight:true,flatScale:true,color:d.color,color2:'#e8f6ff',guardian:d,attacks:attacks,attacksEnraged:attacks,frames:{idle:[f(0),f(1),f(2)],windup:[f(1)],slam:f(3),skillA:f(4),hurt:f(5)}};
  });
}
  function storyPrepareSheets(){
  if(!STORY_MODE||!SD.enemyPack)return;
  SD.enemyPack.mobs.concat(SD.enemyPack.guards).forEach(function(d){
    var image=IMG[d.sheet],b=d.bounds;if(!image)return;
    var frames=d.meta.frames||d.meta.poses;
    frames.forEach(function(f){
      var cv=document.createElement('canvas');cv.width=b[2]-b[0];cv.height=b[3]-b[1];
      cv.getContext('2d').drawImage(image,f.x+b[0],f.y+b[1],cv.width,cv.height,0,0,cv.width,cv.height);
      IMG[d.sheet+'#'+f.i]=cv;
    });
  });
}
  function storyFrameAt(list,t){
  var total=0,i;for(i=0;i<list.length;i++)total+=list[i].dur;
  var ms=((t*1000)%total+total)%total;
  for(i=0;i<list.length;i++){ms-=list[i].dur;if(ms<0)return list[i];}
  return list[0];
}
  function storyMobFrame(m){
  var d=m.def.sheet,attack=m.sheetAttackT!=null;
  var group=d.meta.frames.filter(function(f){return f.anim===(attack?'attack':'idle');});
  var f=storyFrameAt(group,attack?m.sheetAttackT:m.t);return d.sheet+'#'+f.i;
}
  function storyEnemyParticles(recipe,x,y,phase){
  for(var i=0;i<(recipe||[]).length;i++){
    var r=recipe[i],early=r.layer==='charge';if(early!==(phase==='charge'))continue;
    if(r.type==='ring'){addFx('ring_white',x,y,{w:160,h:160,dur:r.life||0.5,alpha:0.65});continue;}
    var n=Math.min(r.count||12,Math.max(0,200-G.parts.length));
    addParts(x,y,n,r.color||'#cfe9ff',{spd1:r.type==='orbit'?100:240,up:r.type==='rise'||r.type==='debris_up'?260:80,life:r.life||0.6,grav:r.type==='steam'||r.type==='rise'?-35:320,size:r.type==='steam'?9:4});
  }
}
  function storyPlaySound(key){
  if(G.muted||typeof window.Audio!=='function')return;
  var a=STORY_AUDIO[key];if(!a){a=new window.Audio(assetUrl(key));a.volume=0.45;STORY_AUDIO[key]=a;}
  try{a.currentTime=0;var promise=a.play();if(promise&&promise.catch)promise.catch(function(){});}catch(e){}
}
  function storyChallengeGuardian(it){
  var stid=storyStationId();
  if(!storySealDone(stid)){storyToast('先净化本站塔主，再挑战深层守卫');return;}
  if(ST.flags['guardian_'+stid]){storyToast('深层守卫已经净化，记忆已收录');return;}
  if(ST.guardian){storyToast('深层守卫正在等待净化');return;}
  var d=null;for(var i=0;i<SD.enemyPack.guards.length;i++)if(SD.enemyPack.guards[i].stationId===stid)d=SD.enemyPack.guards[i];
  if(!d)return;
  ST.dlg={lines:[{who:'',text:d.name+'在塔基深处现身。这是一场可选的深层守卫挑战。'},{who:'',text:'弱点：'+d.weakness+'。净化奖励：20 余烬币与一页守卫余响。塔印已保留，倒下可从营地重来。'}],i:0,ch:0,onDone:function(){
    ST.guardian=stid;ST.purified=false;ST.purifyT=0;ST.toast=null;ST.toastT=0;ST.prompt=null;
    G.boss=newBoss(d.id);G.boss.x=P_MAX_X-70;G.boss.motionT=0;G.arena=null;G.platforms=G.platforms.filter(function (p) { return !p.arena; });
    G.orbs.length=0;G.waves.length=0;G.haz.length=0;clearTimers('b');
    G.player.x=Math.min(G.player.x,G.boss.x-300);G.player.hp=G.player.maxHp;G.player.invuln=2;G.player.gauge=Math.max(25,G.player.gauge);
    bossWake();
  }};
}
  function storyGrantGuardian(){
  var stid=ST.guardian;if(!stid)return;
  if(!ST.flags['guardian_'+stid]){ST.flags['guardian_'+stid]=1;storyCoins(20);var rid='guard_'+stid;if(ST.records.indexOf(rid)<0)ST.records.push(rid);}
  ST.guardian=null;storySaveData();storyToast('深层守卫已净化 · 20 余烬币 · 守卫余响已收录');
}
  function storyGuardMotion(b,dt){
  if(!b.awake||b.dead||!b.def.guardian)return;
  b.motionT=(b.motionT||0)+dt;var sk=BOSS_SKILLS[b.action];
  if(b.state==='cast'&&sk&&sk.rush&&b.rushFrom!=null){
    var t=clamp(1-b.t/sk.cast,0,1);b.x=lerp(b.rushFrom,b.rushTo,t);
  }else if(b.state==='idle'){
    var center=BOSS_X-430;b.x=clamp(center+Math.sin(b.motionT*0.6)*170,BOSS_CAM+250,P_MAX_X-60);
  }
}
  function storyDrawGuardian(ctx,b){
  var d=b.def.guardian,sk=BOSS_SKILLS[b.action],pose=0;
  if(b.dead&&b.deadT>0.6)return;
  if(b.state==='recover'&&sk&&sk.weak)pose=d.id==='boss_03_juyu'?0:5;
  else if((b.state==='windup'||b.state==='cast')&&sk){
    var p=b.state==='windup'?0:Math.min(sk.poses.length-1,1+Math.floor((1-b.t/sk.cast)*Math.max(1,sk.poses.length-2)));
    pose=sk.poses[p];
  }else{
    var idle=d.meta.anim.filter(function(f){return f.pose<=(d.fly?2:0);});pose=storyFrameAt(idle,b.motionT||0).pose;
  }
  var bob=d.fly&&b.state!=='recover'?18+Math.sin((b.motionT||0)*2)*12:0;
  shadow(ctx,b.x-86,160,0.3);
  drawSprite(ctx,d.sheet+'#'+pose,b.x-86,GY-bob,b.def.scales.idle,b.face<0);
  if(b.hitFlash>0){ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=0.25;ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(b.x-86,GY-110,42,0,Math.PI*2);ctx.fill();ctx.restore();}
  if(b.state==='recover'&&sk&&sk.weak)txt(ctx,'弱点暴露 '+b.recoverT.toFixed(1)+'秒',b.x-86,GY-245,ts(17),'#ffd166',{align:'center',stroke:'#080c12',strokeW:3});
}
  var STORY_AUDIO = {};
  storyInstallEnemies();

  function storyStationId() { return (ST && ST.stationId) || 'w1'; }
  // 每张站的 Boss 位置/世界长度可以不同（w1 扩到 3700 后，旧常量要按站重算）
  function storySetGeom(def) {
    BOSS_X = (def && def.bossX) || 2900;
    P_MAX_X = BOSS_X - 132;
    BOSS_AWAKE_X = (def && def.bossAw) || 1800;
    BOSS_CAM = BOSS_X - 1020;
    BOSS_ARENA_L = BOSS_CAM + 36;
    WORLD_W = BOSS_X;
  }
  // 可选地形层：map.terrain = [{x0,y0,x1,y1}...]，没这段字段的图返回平地 GY
  function groundYAt(x) {
    var t = G.map && G.map.terrain;
    if (!t || !t.length) return GY;
    for (var i = 0; i < t.length; i++) {
      var s = t[i];
      if (x >= s.x0 && x <= s.x1) {
        if (s.x1 === s.x0) return s.y1;
        return s.y0 + (s.y1 - s.y0) * ((x - s.x0) / (s.x1 - s.x0));
      }
    }
    return GY;
  }
  function storyStation() { return SD[storyStationId()] || SD.w1; }
  function storyPocketCfg() { return storyStation().pocket || SD.w1.pocket; }
  function storySceneLabel(scene) {
    if (scene === 'village') return SD.village.name;
    if (scene === 'pocket') return storyPocketCfg().name;
    var d = SD[scene];
    return (d && d.name) || SD.village.name;
  }
  function storySealDone(stid) { return !!(ST && (ST.flags['seal_' + stid] || ST.seals.indexOf(stid) >= 0)); }
  function storyMechCfg(stid) { var d = SD[stid] || SD.w1; return d.mech || SD.w1.mech || { name: '机关', nodes: [] }; }
  function storyMechCount(stid) {
    var m = storyMechCfg(stid), n = 0;
    if (!m.nodes) return 0;
    for (var i = 0; i < m.nodes.length; i++) if (ST.flags[m.nodes[i]]) n++;
    return n;
  }
  function storyMechTotal(stid) { var m = storyMechCfg(stid); return (m.nodes && m.nodes.length) || 3; }
  function storyPocketOpen(stid) { return !!(ST.flags['pocketOpen_' + stid] || (stid === 'w1' && ST.flags.pocketOpen)); }
  function storyTileIsStone() { return ST.scene === 'village' || ST.scene === 'map1'; }
  function rollCooldown() {
    var mul = 1;
    try { if (STORY_MODE && ST && ST.equipped && ST.equipped.indexOf('gearguard') >= 0 && ST.equipped.length) mul = 0.85; } catch (e) { }
    return ROLL_CD * mul;
  }

  function storyNewState() {
    return {
      ready: false, ui: 'title', heroIdx: 0, scene: 'village', stationId: 'w1',
      coins: 0, seals: [], quests: {}, chests: {}, relics: [], records: [], charms: [], equipped: [],
      upgrades: {}, flags: {}, playT: 0, oilS: 0, oilB: 0,
      dlg: null, panel: null, prompt: null, toast: null, toastT: 0,
      dead: false, deadT: 0, cp: 0, purifyT: 0, purified: false, hasSave: false, windOn: 0
    };
  }
  // —— 存档：单独一个键 coast_story_v1，绝不动旧的 coast_adv_v1 ——
  function storySaveData() {
    if (!ST) return;
    var o = {
      v: 1, hero: HERO_LIST[ST.heroIdx] ? HERO_LIST[ST.heroIdx].id : 'chixiao', scene: ST.scene,
      seals: ST.seals, coins: ST.coins, quests: ST.quests, chests: ST.chests, relics: ST.relics,
      records: ST.records, charms: ST.charms, equipped: ST.equipped, upgrades: ST.upgrades,
      flags: ST.flags, oilS: ST.oilS, oilB: ST.oilB, playT: Math.round(ST.playT)
    };
    try { localStorage.setItem(STORY_KEY, JSON.stringify(o)); } catch (e) { }
    ST.hasSave = true;
  }
  function storyLoadData() {
    try {
      var raw = localStorage.getItem(STORY_KEY);
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || !o.hero) return null;
      return o;
    } catch (e) { return null; }
  }
  function storyHeroIdxById(id) {
    for (var i = 0; i < HERO_LIST.length; i++) if (HERO_LIST[i].id === id) return i;
    return 0;
  }
  function storyToast(s) { ST.toast = s; ST.toastT = 2.2; }
  function storyCoins(n) { ST.coins = Math.max(0, ST.coins + n); }
  function storySealCount() { return ST.seals.length; }
  function storyHasCharm(id) { return ST.charms.indexOf(id) >= 0; }
  function storyCharmOn(id) { return ST && ST.equipped.indexOf(id) >= 0; }
  function storyFlag(k) { return !!(ST && ST.flags[k]); }
  // 护符效果挂在引擎既有逻辑上（磁石灯芯 / 防风灯罩 / 轻羽靴）
  function storyMagnetOn() { return STORY_MODE && storyCharmOn('magnet'); }
  function storyWindbreakOn() { return STORY_MODE && storyCharmOn('windbreak'); }
  function storyFeatherOn() { return STORY_MODE && !!(ST && ST.upgrades.feather); }

  // —— 启动 / 标题 ——
  function storyBoot() {
    ST = storyNewState();
    var savedBoot = storyLoadData(); ST.hasSave = !!savedBoot;
    G.muted = !!(savedBoot && savedBoot.flags && savedBoot.flags.muted); syncMuteBus();
    G.story = ST;
    computeAllScales();          // 英雄/Boss 的绘制缩放依赖素材真实高度，必须在素材加载完之后算
    ST.ready = true;
    ST.ui = 'title';
    G.state = 'play';   // 故事模式用自己的分支，state 不能停在 loading（否则 render 会一直画加载页）
    G.paused = false;
    G.banner = null;
    G.cine = null;
    sfx('ui_on');
  }
  function storyTitleInput() {
    var has = ST.hasSave;
    if (G.just.up || G.just.left) { ST.titleSel = 0; sfx('coin'); }
    if ((G.just.down || G.just.right) && has) { ST.titleSel = 1; sfx('coin'); }
    if (G.just.confirm) { if (ST.titleSel === 1 && has) storyContinue(); else storyNewGame(); }
    G.just = {};
  }
  function storyNewGame() {
    ST = storyNewState();
    ST.hasSave = !!storyLoadData();
    ST.ui = 'hero';
    ST.heroIdx = 0;
    ST.titleSel = 0;
    G.story = ST;
    sfx('ui_on');
  }
  function storyContinue() {
    var o = storyLoadData();
    if (!o) { storyNewGame(); return; }
    ST = storyNewState();
    ST.hasSave = true;
    ST.heroIdx = storyHeroIdxById(o.hero);
    ST.coins = o.coins || 0;
    ST.seals = o.seals || [];
    ST.quests = o.quests || {};
    ST.chests = o.chests || {};
    ST.relics = o.relics || [];
    ST.records = o.records || [];
    ST.charms = o.charms || [];
    ST.equipped = o.equipped || [];
    ST.upgrades = o.upgrades || {};
    ST.flags = o.flags || {};
    G.muted = !!ST.flags.muted; syncMuteBus();
    ST.stationId = (ST.flags.scene && SD[ST.flags.scene]) ? ST.flags.scene : 'w1';
    for (var si = 0; si < SD.stations.length; si++) {
      var savedId = SD.stations[si].id;
      if (storySealDone(savedId)) { ST.flags['seal_' + savedId] = 1; if (ST.seals.indexOf(savedId) < 0) ST.seals.push(savedId); }
    }
    ST.oilS = o.oilS || 0;
    ST.oilB = o.oilB || 0;
    ST.playT = o.playT || 0;
    ST.ui = 'world';
    G.story = ST;
    var scene = o.scene === 'pocket' ? 'pocket' : ((o.scene !== 'village' && o.scene && SD[o.scene]) ? o.scene : 'village');
    if (o.flags && o.flags.scene && SD[o.flags.scene]) ST.stationId = o.flags.scene;
    var px = ST.flags.px;
    storyBuildScene(scene, px);
    storyToast('已载入：' + (scene === 'pocket' ? storyPocketCfg().name : (STORY_SCENE_NAME[scene] || '归潮村')));
    sfx('coin');
  }
  function storyPickHero(i) {
    var ids = SD.startHeroes;
    if (i < 0 || i >= ids.length) return;
    ST.heroIdx = storyHeroIdxById(ids[i]);
    G.hero = HERO_LIST[ST.heroIdx];
    sfx('coin');
  }
  function storyConfirmHero() {
    G.hero = HERO_LIST[ST.heroIdx];
    ST.ui = 'world';
    ST.flags.px = SD.village.spawnX;
    storyBuildScene('village', SD.village.spawnX);
    storySaveData();
    showBanner('归潮村', '断桥下的最后一盏灯', SD.village.accent, 2.4);
  }

  // —— 场景装配 ——
  function storyMapOf(def, scene) {
    var tint = def.tint;
    if (scene === 'pocket') tint = ['rgba(6,5,4,0.88)', 'rgba(24,16,10,0.62)', 'rgba(0,0,0,0.9)'];
    return {
      id: def.id || scene, key: def.mapKey, name: def.name, sub: def.sub, boss: def.boss || null, bossName: def.bossName || '',
      accent: def.accent || '#e8c48a', theme: def.theme || 'village', pstyle: def.pstyle || 'wood', gstyle: def.gstyle || 'grass',
      weather: def.weather || { type: 'none', name: '', wind: 0, dark: 0 }, tint: tint, fog: def.fog || 'rgba(0,0,0,0)',
      mobs: [], zones: def.zones, platforms: def.platforms, objects: def.objects || [], scene: scene,
      bgLayers: def.bgLayers || null, terrain: def.terrain || null,
      bossX: def.bossX || 2900, bossAwX: def.bossAw || 1800
    };
  }
  function storyPocketDef(stid) {
    var st = SD[stid] || SD.w1, pk = st.pocket || SD.w1.pocket;
    return {
      id: st.id + '_pocket', mapKey: st.mapKey, name: pk.name, sub: pk.sub, accent: st.accent || '#ff9a3d',
      theme: st.theme || 'highway', pstyle: st.pstyle || 'slab', gstyle: st.gstyle || 'asphalt',
      boss: null, bossName: '', weather: { type: 'none', name: '', wind: 0, dark: 0 },
      tint: ['rgba(6,5,4,0.88)', 'rgba(24,16,10,0.62)', 'rgba(0,0,0,0.9)'], fog: 'rgba(0,0,0,0.4)',
      zones: [{ name: pk.name, sub: pk.sub, x0: 0, x1: 900 }], platforms: pk.platforms, objects: pk.objects
    };
  }
  function storyBuildScene(scene, px) {
    var isStation = scene !== 'village' && scene !== 'pocket';
    var stid = isStation ? scene : storyStationId();
    var sdef = SD[stid] || SD.w1;
    if (isStation) ST.stationId = scene;
    var def = scene === 'village' ? SD.village : (scene === 'pocket' ? storyPocketDef(stid) : sdef);
    ST.guardian = null;
    ST.toast = null; ST.toastT = 0; ST.prompt = null;
    storySetGeom(def);
    clearWorld();
    G.map = storyMapOf(def, scene);
    G.mapIdx = 0;
    G.hero = HERO_LIST[ST.heroIdx];
    G.boss = null;
    if (isStation && sdef.boss && !storySealDone(scene)) { G.boss = newBoss(sdef.boss); G.boss.x = Math.max(BOSS_AWAKE_X + 240, BOSS_X - 300); }
    buildLevel(G.map);
    ST.scene = scene;
    G.player = newPlayer(HERO_LIST[ST.heroIdx]);
    G.player.x = px == null ? def.spawnX : px;
    var gy0 = groundYAt(G.player.x);
    G.player.y = gy0; G.player.groundY = gy0;
    if (isStation && storyCharmOn('dualcore')) G.player.gauge = Math.min(100, G.player.gauge + 25);
    G.player.invuln = 1.2; G.player.guardT = 1.2;
    G.cam = clamp(G.player.x - W * 0.42, 0, WORLD_W - W); G.camTarget = G.cam;
    G.zoneIdx = zoneAt(G.player.x);
    G.state = 'play'; G.paused = false; G.cine = null;
    G.weather = null; initWeather();
    ST.purified = false; ST.purifyT = 0;
    storyApplyFlags();
    if (isStation && sdef.mobs && sdef.mobs.length) storySpawnMobs(sdef.mobs);
    G.interactables.forEach(function (it) { if (it.kind === 'gate' || it.kind === 'lever') it.animT = 0; });
  }
  function storyApplyFlags() {
    for (var i = 0; i < G.interactables.length; i++) {
      var it = G.interactables[i];
      if (!it.sid) continue;
      if (it.kind === 'chest' && ST.chests[it.sid]) it.open = true;
      if (storyIsMech(it.kind) && ST.flags[it.sid]) it.lit = true;
      if (it.kind === 'lever' && ST.flags[it.sid]) { it.pulled = true; if (it.gateRef) it.gateRef.open = true; }
    }
  }
  function storySpawnMobs(list) {
    list = list || SD.w1.mobs || [];
    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      var m = spawnMob(d.kind, d.x);
      if (!m) continue;
      m.gy = groundYAt(m.x);
      if (d.elite) {
        // 站内精英：现有小怪放大 1.6 倍 + 已有词缀 + 头顶名字
        var base = m.def, clone = {};
        for (var k in base) if (Object.prototype.hasOwnProperty.call(base, k)) clone[k] = base[k];
        clone.k = base.k * 1.6; clone.hw = base.hw * 1.6; clone.hh = base.hh * 1.6;
        if (base.cy != null) clone.cy = base.cy;
        m.def = clone; m.kScale = 1.6;
        var aff = d.affix || 'swift';
        m.affix = aff;
        m.maxHp = Math.round(base.hp * 1.6); m.hp = m.maxHp;
        if (aff === 'swift') m.spdMul = 1.35;
        if (aff === 'shield') { m.shield = true; m.shieldT = 999; m.shieldCharge = 1; }
        m.eliteName = d.name || '站内精英';
        m.elite = true;
      }
    }
  }
  function storyRespawn() {
    ST.dead = false;
    var scene = ST.scene, stid = storyStationId(), sdef = SD[stid] || SD.w1;
    G.state = 'play';
    if (scene === 'pocket') storyBuildScene(stid, sdef.pocketReturnX != null ? sdef.pocketReturnX : 1500);
    else if (scene === 'village') storyBuildScene('village', SD.village.spawnX);
    else storyBuildScene(stid, ST.flags['cpX_' + stid] != null ? ST.flags['cpX_' + stid] : sdef.spawnX);
    G.player.hp = G.player.maxHp; G.player.invuln = 2.0;
    showBanner('归 来', '塔印还在，灯油还在，路也还在', '#e8c48a', 1.6);
    sfx('heal');
  }
  function storyEnterVillage() {
    ST.panel = null; ST.dlg = null;
    storyBuildScene('village', SD.village.spawnX);
    ST.flags.px = SD.village.spawnX;
    storySaveData();
    showBanner('归潮村', storyRouteHint(), SD.village.accent, 2.2);
  }
  function storyEnterStation(stid) {
    stid = stid || storyStationId();
    if (stid === 'village') { storyEnterVillage(); return; }
    var reason = storyStationLock(stid);
    if (reason) { storyToast(reason); sfx('block'); return; }
    var sdef = SD[stid];
    ST.stationId = stid;
    ST.panel = null; ST.dlg = null;
    storyBuildScene(stid, sdef.spawnX);
    ST.flags.px = sdef.spawnX;
    ST.flags.scene = stid;
    storySaveData();
    showBanner(sdef.name, sdef.sub, sdef.accent, 2.2);
  }
  function storyEnterPocket() {
    ST.panel = null; ST.dlg = null;
    var pk = storyPocketCfg(), st = storyStation();
    storyBuildScene('pocket', pk.spawnX);
    ST.flags.px = pk.spawnX; ST.flags.scene = storyStationId(); storySaveData();
    showBanner(pk.name, pk.sub, st.accent || '#ff9a3d', 1.8);
  }

  // —— 对话 ——
  function openDialogue(key, onDone) {
    var lines = SD.talk[key];
    if (!lines && SD.lore[key]) lines = SD.lore[key].map(function (text) { return { who: '', text: text }; });
    if (!lines || !lines.length) { if (onDone) onDone(); return; }
    ST.dlg = { lines: lines, i: 0, ch: 0, onDone: onDone || null };
    sfx('ui_on');
  }
  function storyAdvance() {
    var d = ST.dlg; if (!d) return;
    var full = d.lines[d.i].text.length;
    if (d.ch < full - 0.5) { d.ch = full; return; }
    d.i++; d.ch = 0;
    if (d.i >= d.lines.length) {
      var cb = d.onDone; ST.dlg = null;
      if (cb) cb();
      return;
    }
    sfx('ui_on');
  }
  function updateDialogue(dt) {
    var d = ST.dlg; if (!d) return;
    var full = d.lines[d.i].text.length;
    d.ch = Math.min(full, d.ch + dt * 42);
    if (G.just.interact || G.just.confirm || G.just.attack || G.just.up) storyAdvance();
    G.just = {};
  }

  // —— E 互动 ——
  function storyTarget() {
    var p = G.player; if (!p) return null;
    var best = null, bd = 1e9;
    for (var i = 0; i < G.interactables.length; i++) {
      var it = G.interactables[i];
      if (it.dead) continue;
      if (it.kind === 'coin' || it.kind === 'orb' || it.kind === 'gate' || it.kind === 'spring' || it.kind === 'barrel') continue;
      if (it.kind === 'chest' && it.open && !it.sid) continue;
      var b = interactBox(it);
      var pad = it.kind === 'npc' || it.kind === 'lamps' || it.kind === 'beacon' ? 66 : 30;
      if (p.x < b.x0 - pad || p.x > b.x1 + pad) continue;
      if (it.kind === 'chest' && it.open) { if (!best) best = it; continue; }
      if (it.kind === 'chest' && it.hi && Math.abs(p.y - it.y) > 100) continue;   // 高台上的箱子要跳上去才够得着
      var d = Math.abs(p.x - it.x);
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }
  function storyPromptText(it) {
    if (!it) return '';
    var nm = it.name || '';
    if (it.kind === 'guardian') return ST.flags['guardian_' + storyStationId()] ? 'E 深层守卫已净化' : (storySealDone(storyStationId()) ? 'E 挑战深层守卫（可选）' : 'E 查看深层封印');
    if (it.kind === 'terminal') return 'E 使用旧终端';
    if (storyIsMech(it.kind)) return 'E ' + (it.lit ? '检查' : '调整') + (nm || storyMechCfg(storyStationId()).name);
    if (it.kind === 'chest') return it.open ? 'E 已开箱' : 'E 打开' + (it.tag || '宝箱');
    if (it.kind === 'campfire') return 'E 在营火边歇脚（存档）';
    if (it.kind === 'questbox') return 'E 翻找货堆';
    if (it.kind === 'pocket') return storyPocketOpen(storyStationId()) ? 'E 进入' + storyPocketCfg().name : 'E 查看封闭支路';
    if (it.kind === 'exit') return 'E ' + (nm || '离开');
    if (it.kind === 'lever') return it.pulled ? 'E 拉杆（已开）' : 'E 拉下拉杆';
    if (it.kind === 'npc') return 'E 和' + (nm || '他') + '说话';
    if (it.kind === 'lamps') return 'E 查看归潮图';
    if (it.kind === 'beacon') return 'E 查看灯塔';
    if (it.kind === 'lore' || it.kind === 'micro') return 'E 调查' + (nm ? '「' + nm + '」' : '');
    return 'E 互动';
  }
  function doInteract() {
    var it = storyTarget();
    if (!it) return false;
    if (it.kind === 'guardian') { storyChallengeGuardian(it); return true; }
    if (it.kind === 'terminal') { openPanel('terminal'); return true; }
    if (it.kind === 'chest') { storyChest(it); return true; }
    if (storyIsMech(it.kind)) { storyMech(it); return true; }
    if (it.kind === 'campfire') { storyCampfire(it); return true; }
    if (it.kind === 'questbox') { storyQuestBox(it); return true; }
    if (it.kind === 'pocket') { storyPocketDoor(it); return true; }
    if (it.kind === 'exit') { storyExit(it); return true; }
    if (it.kind === 'lever') {
      if (it.pulled) { storyToast('拉杆已经拉下了'); return true; }
      pullLever(it);
      if (it.sid) ST.flags[it.sid] = true;
      ST.flags.shortcut = true;
      ST.flags['shortcut_' + storyStationId()] = true;
      storySaveData();
      openDialogue(storyStation().shortcutTalk || 'w1_vane', null);
      return true;
    }
    if (it.kind === 'npc') { storyTalkNpc(it); return true; }
    if (it.kind === 'lamps') { openPanel('lamps'); return true; }
    if (it.kind === 'beacon') {
      storyBeacon();
      return true;
    }
    if (it.kind === 'lore' || it.kind === 'micro') {
      var key = it.sid;
      var lines = SD.lore[key] || ['只有沙。'];
      ST.dlg = { lines: lines.map(function (text) { return { who: '', text: text }; }), i: 0, ch: 0, onDone: null };
      // 调查点按唯一 ID 只给一次 5 币
      if (it.kind === 'lore' && !ST.flags['lore_' + key]) { ST.flags['lore_' + key] = 1; storyCoins(5); storySaveData(); storyToast('调查点 +5 余烬币'); }
      return true;
    }
    if (it.kind === 'micro') { return true; }
    return false;
  }
  function storyChest(it) {
    var sid = it.sid, d = SD.chests[sid];
    if (ST.chests[sid]) { storyToast('这只箱子已经开过了'); return; }
    if (!d) { storyToast('箱子是空的'); return; }
    it.open = true; it.animT = 0.5;
    addFx('coin_heap', it.x, it.y - 30, { w: 160, h: 160, dur: 0.6, add: true, alpha: 0.95 });
    addFx('sparks_gold', it.x, it.y - 40, { w: 190, h: 190, dur: 0.5, add: true, alpha: 0.85 });
    addParts(it.x, it.y - 30, 18, '#ffd166', { spd1: 300, up: 240 });
    sfx('coin'); sfx('heal'); hitStop(0.05);
    ST.chests[sid] = 1;
    var chestCoins = d.coins ? storyTreasureCoins(d.coins) : 0;
    if (chestCoins) storyCoins(chestCoins);
    if (d.oilSmall) ST.oilS = Math.min(2, ST.oilS + d.oilSmall);
    if (d.oilBig) ST.oilB = Math.min(2, ST.oilB + d.oilBig);
    if (d.record && ST.records.indexOf(d.record) < 0) ST.records.push(d.record);
    if (d.charm && ST.charms.indexOf(d.charm) < 0) { ST.charms.push(d.charm); if (ST.equipped.length < 2) ST.equipped.push(d.charm); }
    if (d.relic && ST.relics.indexOf(d.relic) < 0) ST.relics.push(d.relic);
    storySaveData();
    var lines = [{ who: '', text: (it.tag || '宝箱') + '打开了。' }];
    for (var i = 0; i < (d.open || []).length; i++) lines.push({ who: '', text: '· ' + (/^余烬币/.test(d.open[i]) ? '余烬币 +' + chestCoins : d.open[i]) });
    ST.dlg = { lines: lines, i: 0, ch: 0, onDone: null };
    addText(it.x, it.y - 120, '余烬币 +' + chestCoins, '#ffd166', 22);
  }
  function storyMech(it) {
    var stid = storyStationId(), M = storyMechCfg(stid), total = storyMechTotal(stid);
    if (it.lit) { storyToast((M.name || '机关') + '已经打开了'); return; }
    it.lit = true;
    ST.flags[it.sid] = 1;
    sfx('shieldup');
    addFx('ring_white', it.x, it.y - 60, { w: 170, h: 170, dur: 0.4, add: true, alpha: 0.8 });
    addFx('sparks_gold', it.x, it.y - 70, { w: 140, h: 140, dur: 0.34, add: true, alpha: 0.85 });
    var n = storyMechCount(stid);
    ST.windOn = n;
    storySaveData();
    var talkKey = M.talk || 'w1_vane';
    if (n >= total) {
      ST.flags['pocketOpen_' + stid] = 1;
      ST.flags['mechDone_' + stid] = 1;
      if (stid === 'w1') ST.flags.pocketOpen = 1;
      storySaveData();
      var lines = (SD.talk[talkKey] || []).slice(0);
      var extra = M.unlockText || [];
      for (var i = 0; i < extra.length; i++) lines.push({ who: '', text: extra[i] });
      var bn = M.banner || ['机 关 全 开', ''];
      ST.dlg = { lines: lines, i: 0, ch: 0, onDone: function () { showBanner(bn[0], bn[1], '#ffd166', 2.2); sfx('win'); } };
    } else {
      openDialogue(talkKey, null);
      storyToast((M.name || '机关') + ' ' + n + ' / ' + total);
    }
  }
  function storyCampfire(it) {
    var p = G.player;
    p.hp = p.maxHp; p.gauge = 100;
    ST.cp = 1; ST.flags.cp = 1; ST.flags.px = it.x; ST.flags['cpX_' + storyStationId()] = it.x;
    storySaveData();
    sfx('heal');
    addText(it.x, it.y - 100, '状态回满', '#ff8fb0', 22);
    openDialogue(storyStation().campTalk || 'w1_camp', null);
  }
  function storyQuestBox(it) {
    if (!ST.flags.goods) {
      ST.flags.goods = 1;
      storySaveData();
      ST.dlg = {
        lines: [
          { who: '', text: '货堆底下压着一张浸了油的字条——阿满的货单。' },
          { who: '', text: '「轻羽靴 ×1，防风灯罩 ×1。收货人：归潮村 阿满。」' },
          { who: '', text: '（回村交给阿满）' }
        ], i: 0, ch: 0, onDone: null
      };
      sfx('coin');
    } else {
      storyToast('货堆已经翻过了');
    }
  }
  function storyPocketDoor() {
    if (!storyPocketOpen(storyStationId())) { openDialogue(storyStation().pocketLocked || 'w1_pocket_blocked', null); return; }
    storyEnterPocket();
  }
  function storyExit(it) {
    if (ST.scene === 'pocket') {
      var stid = storyStationId(), sdef = SD[stid] || SD.w1;
      storyBuildScene(stid, sdef.pocketReturnX != null ? sdef.pocketReturnX : 1500);
      ST.flags.px = G.player.x; storySaveData();
      showBanner('回到主路', '', sdef.accent || '#ff9a3d', 1.4);
      return;
    }
    if (ST.scene !== 'village') {
      var sdef2 = SD[ST.scene] || SD.w1;
      if (!storySealDone(ST.scene)) { openDialogue(sdef2.exitLocked || 'w1_exit_locked', null); return; }
      storyEnterVillage();
      openPanel('lamps');
      return;
    }
  }
  function storyTalkNpc(it) {
    var sid = it.sid;
    if (SD.npcs && SD.npcs[sid]) { storyZoneNpc(it, SD.npcs[sid]); return; }
    if (sid === 'npc_cenbo') {
      if (storySealCount() > 0) {
        ST.dlg = { lines: [{ who: '岑伯', text: '归潮图已经亮起 ' + storySealCount() + ' 盏灯。' }, { who: '岑伯', text: storyRouteHint() }], i: 0, ch: 0, onDone: storySaveData };
        return;
      }
      var key = storyFlag('intro') ? 'cenbo_idle' : 'cenbo_intro';
      ST.flags.intro = 1;
      openDialogue(key, function () { storySaveData(); storyToast('岑伯替你把进度记在了潮汐图上（已存档）'); });
      return;
    }
    if (sid === 'npc_aman') {
      if (ST.flags.goods && !ST.flags.goodsDone) {
        ST.flags.goodsDone = 1;
        storyCoins(40);
        if (ST.charms.indexOf('windbreak') < 0) { ST.charms.push('windbreak'); if (ST.equipped.length < 2) ST.equipped.push('windbreak'); }
        storySaveData();
        openDialogue('aman_goods_done', function () { storyToast('护符「防风灯罩」已装备'); });
        return;
      }
      openDialogue(storySealCount() > 0 ? 'aman_after1' : (storyFlag('aman') ? 'aman_idle' : 'aman_first'), null);
      ST.flags.aman = 1;
      openPanel('shop');
      return;
    }
    if (sid === 'npc_xiaotu') {
      openDialogue(storyFlag('xiaotu') ? 'xiaotu_idle' : 'xiaotu_first', null);
      ST.flags.xiaotu = 1;
      openPanel('codex');
      return;
    }
    if (sid === 'npc_atie') { openDialogue('atie_soon', null); return; }
  }
  // —— 每区 NPC：该区小怪全灭才起身；奖励按 'npc:'+sid 去重，只发一次 ——
  function storyZoneAlive(zi) {
    var n = 0, i, m;
    for (i = 0; i < G.mobs.length; i++) {
      m = G.mobs[i];
      if (m.dead) continue;
      if (zoneAt(m.x) === zi) n++;
    }
    return n;
  }
  function storyZoneNpc(it, d) {
    var zi = d.zone != null ? d.zone : zoneAt(it.x);
    if (storyZoneAlive(zi) > 0) { openDialogue(d.talkHide, null); return; }
    if (ST.flags['npc:' + it.sid]) { openDialogue(d.talkIdle, null); return; }
    ST.flags['npc:' + it.sid] = 1;
    var r = d.reward || {}, msg = '';
    if (r.coins) { storyCoins(r.coins); msg = '余烬币 +' + r.coins; }
    if (r.oilS) { ST.oilS = Math.min(2, (ST.oilS || 0) + r.oilS); msg = '小灯油 +1'; }
    if (r.hint) { ST.flags['hint_' + it.sid] = 1; msg = '线索：广告牌顶上挂着东西'; }
    storySaveData();
    sfx('coin');
    openDialogue(d.talkDone, function () { if (msg) storyToast((d.name || '') + ' · ' + msg); });
  }

  // —— 塔主净化 ——
  function storyGrantSeal(stid) {
    stid = stid || ST.scene;
    if (stid === 'village' || stid === 'pocket') stid = storyStationId();
    if (storySealDone(stid)) return;
    var sdef = SD[stid] || SD.w1;
    ST.flags['seal_' + stid] = 1;
    if (ST.seals.indexOf(stid) < 0) ST.seals.push(stid);
    storyCoins(30);
    ST.flags.px = sdef.exitX || 2600;
    storySaveData();
    storyToast('获得「' + (sdef.seal || '塔印') + '」· 余烬币 +30');
    showBanner((sdef.seal || '塔 印'), '归潮图上又有 1 盏灯可以点了（' + storySealCount() + ' / 8）', '#ffd166', 2.6);
    sfx('win');
  }

  // —— 面板：终端 / 商店 / 图鉴 / 归潮图 / 暂停 ——
  function openPanel(type) {
    ST.panel = { type: type, sel: 0, view: -1, rows: [] };
    ST.panel.rows = storyPanelRows(type);
    if (type === 'shop' || type === 'codex' || type === 'lamps' || type === 'terminal') sfx('ui_on');
  }
  function storyPanelRows(type) {
    var rows = [], i;
    if (type === 'terminal') {
      var stid = storyStationId(), sdef0 = SD[stid] || SD.w1;
      var M0 = storyMechCfg(stid), T0 = sdef0.terminal || {};
      var n0 = storyMechCount(stid), tot0 = storyMechTotal(stid), qid = T0.questId || 'q_wind';
      rows.push({ label: '存档（记录进度）', note: '把名字写进潮汐图', run: function () { storySaveData(); storyToast('已存档'); } });
      rows.push({ label: '回满状态', note: '生命与能量补满', run: function () { var p = G.player; p.hp = p.maxHp; p.gauge = 100; sfx('heal'); storyToast('状态回满'); } });
      rows.push({
        label: '站况', note: (M0.name || '机关') + ' ' + n0 + ' / ' + tot0 + ' · 塔印 ' + storySealCount() + ' / 8', run: function () {
          ST.dlg = {
            lines: [
              { who: '旧终端', text: '「站况：' + (M0.name || '机关') + ' ' + n0 + ' / ' + tot0 + '。' + (T0.status || '') + (storySealDone(stid) ? '（已净化）' : '') + '」' },
              { who: '旧终端', text: '「已回收塔印：' + storySealCount() + ' / 8。」' }
            ], i: 0, ch: 0, onDone: null
          };
        }
      });
      if (!ST.quests[qid]) {
        rows.push({ label: '接站灵委托「' + (T0.questName || '站灵委托') + '」', note: T0.questHint || '', run: function () { ST.quests[qid] = 'active'; storySaveData(); openDialogue(T0.accept || 'w1_quest_accept', null); } });
      } else if (ST.quests[qid] === 'active' && ST.flags['mechDone_' + stid]) {
        rows.push({ label: '交站灵委托（+40 余烬币）', note: T0.doneNote || '已经办完了', run: function () { ST.quests[qid] = 'done'; storyCoins(40); storySaveData(); openDialogue(T0.done || 'w1_quest_done', null); } });
      } else {
        rows.push({ label: ST.quests[qid] === 'done' ? '站灵委托已完成' : '站灵委托进行中', note: ST.quests[qid] === 'done' ? '报酬已领取' : (T0.progressNote || ('先把' + (M0.name || '机关') + '弄好')), disabled: true });
      }
      rows.push({ label: '回村选站', note: '从终端召回村口', run: function () { storyEnterVillage(); openPanel('lamps'); } });
      return rows;
    }
    if (type === 'shop') {
      var items = SD.shop.aman;
      for (i = 0; i < items.length; i++) {
        (function (it) {
          var need = it.needSeal || 0, locked = need > 0 && storySealCount() < need;
          var has = it.kind === 'oilS' ? ST.oilS : (it.kind === 'oilB' ? ST.oilB : (it.kind === 'gear' && ST.upgrades.feather ? 2 : 0));
          var maxN = it.max || 1;
          rows.push({
            label: it.name + '　' + it.price + ' 币', note: locked ? ('拿到 ' + need + ' 枚塔印后上架') :
              (it.kind === 'gear' ? (ST.upgrades.feather ? '已购买' : it.desc) : ('携带 ' + has + ' / ' + maxN + '　' + it.desc)),
            disabled: locked || has >= maxN, color: it.color,
            run: function () { storyBuy(it); }
          });
        })(items[i]);
      }
      rows.push({ label: '离开', note: '', run: function () { ST.panel = null; } });
      return rows;
    }
    if (type === 'codex') {
      for (i = 0; i < SD.records.length; i++) {
        var r = SD.records[i], got = ST.records.indexOf(r.id) >= 0;
        rows.push({
          label: (i + 1) + '. ' + (got ? r.title : '？？？？？'), note: got ? '已收录' : '尚未寻得',
          disabled: !got, color: got ? '#ffd166' : 'rgba(255,255,255,0.4)',
          run: (function (idx) { return function () { ST.panel.view = idx; }; })(i)
        });
      }
      rows.push({ label: '合上图鉴', note: '', run: function () { ST.panel = null; } });
      return rows;
    }
    if (type === 'lamps') {
      for (i = 0; i < SD.stations.length; i++) {
        var s = SD.stations[i], lit = storySealDone(s.id), locked = storyStationLock(s.id);
        rows.push({
          label: s.name + (lit ? '　✔ 已点灯' : '　○ 未点灯'), note: locked || ('第 ' + s.chapter + ' 章 · ' + s.boss),
          disabled: !!locked, color: lit ? '#ffd166' : (!locked ? '#9fe8ff' : 'rgba(255,255,255,0.4)'),
          run: (function (st) { return function () { if (SD[st.id] && SD[st.id].mapKey) storyEnterStation(st.id); else { storyToast('这条路还没通'); sfx('block'); } }; })(s)
        });
      }
      rows.push({ label: '离开潮汐图', note: '', run: function () { ST.panel = null; } });
      return rows;
    }
    if (type === 'pause') {
      rows.push({ label: '继续', note: '回到路上', run: function () { ST.panel = null; } });
      rows.push({
        label: '喝小灯油（' + ST.oilS + '）', note: '回复 1 心 · 战斗中不能喝', disabled: ST.oilS <= 0 || storyInCombat(),
        run: function () { storyDrink('S'); openPanel('pause'); }
      });
      rows.push({
        label: '喝大灯油（' + ST.oilB + '）', note: '回满生命 · 战斗中不能喝', disabled: ST.oilB <= 0 || storyInCombat(),
        run: function () { storyDrink('B'); openPanel('pause'); }
      });
      rows.push({ label: '护符（' + ST.equipped.length + ' / 2）', note: '可同时装备 2 件', run: function () { openPanel('charms'); } });
      rows.push({ label: '存档并回标题', note: '进度已记在潮汐图上', run: function () { storySaveData(); ST.ui = 'title'; ST.titleSel = 1; ST.panel = null; } });
      return rows;
    }
    if (type === 'charms') {
      if (!ST.charms.length) rows.push({ label: '还没有护符', note: '去潮汐站里找找', disabled: true });
      for (i = 0; i < ST.charms.length; i++) {
        (function (cid) {
          var C = SD.charms[cid] || { name: cid, desc: '' }, on = ST.equipped.indexOf(cid) >= 0;
          rows.push({
            label: (on ? '【已装备】' : '【未装备】') + C.name, note: C.desc, color: C.color,
            run: function () {
              if (on) { ST.equipped.splice(ST.equipped.indexOf(cid), 1); }
              else {
                if (ST.equipped.length >= 2) { storyToast('最多同时装备 2 件护符'); sfx('block'); return; }
                ST.equipped.push(cid);
              }
              storySaveData(); sfx('coin'); openPanel('charms');
            }
          });
        })(ST.charms[i]);
      }
      rows.push({ label: '返回', note: '', run: function () { openPanel('pause'); } });
      return rows;
    }
    return rows;
  }
  function storyInCombat() {
    if (G.boss && G.boss.awake && !G.boss.dead) return true;
    for (var i = 0; i < G.mobs.length; i++) {
      var m = G.mobs[i];
      if (!m.dead && Math.abs(m.x - (G.player ? G.player.x : 0)) < 560) return true;
    }
    return false;
  }
  function storyDrink(kind) {
    if (storyInCombat()) { storyToast('战斗里没空拧灯油'); sfx('block'); return; }
    var p = G.player;
    if (kind === 'S') {
      if (ST.oilS <= 0) { storyToast('没有小灯油了'); sfx('block'); return; }
      if (p.hp >= p.maxHp) { storyToast('生命是满的'); sfx('block'); return; }
      ST.oilS--; p.hp = Math.min(p.maxHp, p.hp + 1);
    } else {
      if (ST.oilB <= 0) { storyToast('没有大灯油了'); sfx('block'); return; }
      if (p.hp >= p.maxHp) { storyToast('生命是满的'); sfx('block'); return; }
      ST.oilB--; p.hp = p.maxHp;
    }
    addFx('ring_white', p.x, p.y - 50, { w: 150, h: 150, dur: 0.3, add: true });
    addText(p.x, p.y - 120, kind === 'S' ? '生命 +1' : '生命回满', '#ff8fb0', 22);
    sfx('heal'); storySaveData();
  }
  function storyBuy(it) {
    if (it.price > ST.coins) { storyToast('余烬币不够（还差 ' + (it.price - ST.coins) + '）'); sfx('block'); return; }
    if (it.needSeal && storySealCount() < it.needSeal) { storyToast('还没拿到塔印'); sfx('block'); return; }
    if (it.kind === 'oilS' && ST.oilS >= 2) { storyToast('小灯油最多带 2 个'); sfx('block'); return; }
    if (it.kind === 'oilB' && ST.oilB >= 2) { storyToast('大灯油最多带 2 个'); sfx('block'); return; }
    if (it.kind === 'gear' && ST.upgrades.feather) { storyToast('已经买过了'); sfx('block'); return; }
    ST.coins -= it.price;
    if (it.kind === 'oilS') ST.oilS++;
    else if (it.kind === 'oilB') ST.oilB++;
    else if (it.kind === 'gear') ST.upgrades.feather = 1;
    storySaveData(); sfx('coin'); storyToast('买下了「' + it.name + '」');
    openPanel('shop');
  }
  function storyPanelChoose(i) {
    var p = ST.panel; if (!p) return;
    var row = p.rows[i];
    if (!row) return;
    if (row.disabled) { sfx('block'); return; }
    sfx('coin');
    row.run();
    if (ST.panel) ST.panel.rows = storyPanelRows(ST.panel.type);
  }
  function storyClosePanel() { ST.panel = null; sfx('ui_on'); }
  function updatePanel(dt) {
    var p = ST.panel; if (!p) return;
    var n = p.rows.length;
    if (p.view >= 0) {
      if (G.just.interact || G.just.confirm || G.just.esc) { p.view = -1; sfx('ui_on'); }
      G.just = {};
      return;
    }
    if (G.just.up) { p.sel = (p.sel + n - 1) % n; sfx('coin'); }
    if (G.just.down) { p.sel = (p.sel + 1) % n; sfx('coin'); }
    if (G.just.confirm || G.just.interact) storyPanelChoose(p.sel);
    else if (G.just.esc || G.just.pause) storyClosePanel();
    G.just = {};
  }

  // —— 世界更新（复刻 update() 的 play 分支，但去掉评分/三选一/结算）——
  function updateStory(dt) {
    if (!ST) return;
    if (G.hitstop > 0) { if (dt > 0) G.hitstop = Math.max(0, G.hitstop - dt); return; }
    if (ST.ui === 'title') { storyTitleInput(); return; }
    if (ST.ui === 'hero') { storyHeroInput(); return; }
    ST.playT += dt;
    if (ST.dlg) { updateDialogue(dt); return; }
    if (ST.panel) { updatePanel(dt); return; }
    if (ST.toastT > 0) ST.toastT = Math.max(0, ST.toastT - dt);
    if (ST.dead) {
      ST.deadT += dt; updateFx(dt);
      if (ST.deadT >= 1.1) storyRespawn();
      G.just = {};
      return;
    }
    if (G.just.pause || G.just.esc) { openPanel('pause'); G.just = {}; return; }
    if (G.just.oilS) storyDrink('S');
    if (G.just.oilB) storyDrink('B');
    if (G.just.interact) { doInteract(); G.just = {}; return; }
    // Boss 出场镜头
    if (G.cine) {
      var c = G.cine; c.t += dt;
      var ck = Math.min(1, c.t / c.dur), ce = 1 - Math.pow(1 - ck, 3);
      G.cam = lerp(c.from, c.to, ce); G.camTarget = c.to;
      updateWeather(dt); updateTimers(dt); updateFx(dt);
      if (ck >= 1) G.cine = null;
      G.just = {};
      return;
    }
    G.runT += dt;
    updateWeather(dt);
    updatePlayer(dt);
    updateAxes(dt);
    if (G.player && G.map && G.map.zones) {
      var zi2 = zoneAt(G.player.x);
      if (zi2 !== G.zoneIdx) {
        G.zoneIdx = zi2;
        if (!(G.boss && G.boss.awake && !G.boss.dead)) showBanner(G.map.zones[zi2].name, G.map.zones[zi2].sub, G.map.accent, 2.0);
      }
    }
    updateMobs(dt);
    updateBoss(dt);
    updateArena(dt);
    updateHazards(dt);
    updateProjectiles(dt);
    updateInteractables(dt);
    updateTimers(dt);
    updateFx(dt);
    // 相机跟随
    if (G.player) {
      G.camTarget = clamp(G.player.x + G.player.face * 96 - W * 0.48, 0, WORLD_W - W);
      if (G.boss && G.boss.awake && !G.boss.dead) {
        var midCam = clamp((G.player.x + (G.boss.x - 86)) * 0.5 - W * 0.5 + 70, BOSS_CAM, WORLD_W - W);
        G.camTarget = clamp(lerp(Math.max(G.camTarget, BOSS_CAM), midCam, 0.35), BOSS_CAM, WORLD_W - W);
      }
      G.cam = lerp(G.cam, G.camTarget, Math.min(1, dt * 7));
    }
    // 侧袋：限制 x 范围
    if (ST.scene === 'pocket' && G.player) { var pkA = storyPocketCfg(); G.player.x = clamp(G.player.x, pkA.minX, pkA.maxX); }
    // 死亡：从最近营地/入口满血重生，塔印/金币/宝箱不丢
    if (G.state === 'dying') {
      G.state = 'play'; ST.dead = true; ST.deadT = 0;
      G.axes.length = 0; clearTimers('b');
      sfx('lose');
      G.just = {};
      return;
    }
    ST.prompt = storyPromptText(storyTarget());
    // 塔主净化
    if (G.boss && G.boss.dead && ST.scene !== 'village' && ST.scene !== 'pocket' && (ST.guardian || !storySealDone(ST.scene)) && !ST.purified) {
      ST.purifyT += dt;
      if (ST.purifyT > 1.5) {
        ST.purified = true;
        var sdP = SD[ST.scene] || SD.w1;
        if (ST.guardian) { ST.dlg = { lines: [{ who: G.boss.def.name, text: '白潮退去了。把这段余响，也带回有灯的地方吧。' }], i: 0, ch: 0, onDone: storyGrantGuardian }; }
        else openDialogue(sdP.purify || 'w1_purify', function () { storyGrantSeal(ST.scene); });
      }
    }
    G.just = {};
  }
  function storyHeroInput() {
    var ids = SD.startHeroes, n = ids.length, cur = 0;
    for (var i = 0; i < n; i++) if (storyHeroIdxById(ids[i]) === ST.heroIdx) cur = i;
    if (G.just.left || G.just.up) { storyPickHero((cur + n - 1) % n); G.just = {}; return; }
    if (G.just.right || G.just.down) { storyPickHero((cur + 1) % n); G.just = {}; return; }
    if (G.just.confirm) { storyConfirmHero(); G.just = {}; return; }
    G.just = {};
  }

  // —— 绘制：标题 / 选人 ——
  function drawStoryTitle(ctx) {
    var img = IMG[SD.village.mapKey];
    if (img) { ctx.imageSmoothingEnabled = false; ctx.drawImage(img, 0, 0, W, H); }
    ctx.fillStyle = 'rgba(5,7,12,0.72)'; ctx.fillRect(0, 0, W, H);
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(10,14,22,0.55)'); g.addColorStop(0.45, 'rgba(6,10,18,0.25)'); g.addColorStop(1, 'rgba(3,5,10,0.92)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // 潮线装饰
    ctx.save(); ctx.globalAlpha = 0.2; ctx.strokeStyle = '#9fe8ff'; ctx.lineWidth = 1;
    for (var i = 0; i < 5; i++) {
      ctx.beginPath();
      for (var x = 0; x <= W; x += 16) {
        var y = 150 + i * 34 + Math.sin(x * 0.014 + G.tGlobal * 0.7 + i) * 6;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
    txt(ctx, SD.meta.title, W / 2, 208, 84, '#f2e6cf', { align: 'center', stroke: 'rgba(0,0,0,0.7)', strokeW: 10 });
    txt(ctx, SD.meta.sub, W / 2, 254, 26, '#9fe8ff', { align: 'center' });
    txt(ctx, SD.meta.tag, W / 2, 296, 17, 'rgba(255,255,255,0.7)', { align: 'center', shadow: false, weight: 'normal' });
    drawButton(ctx, 's_new', W / 2 - 170, 384, 340, 50, '新 旅 程', true);
    if (ST.hasSave) drawButton(ctx, 's_cont', W / 2 - 170, 448, 340, 50, '继 续 游 戏', false);
    else {
      roundRect(ctx, W / 2 - 170, 448, 340, 50, 10); ctx.fillStyle = 'rgba(12,16,24,0.55)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 2; ctx.stroke();
      txt(ctx, '继 续 游 戏（暂无存档）', W / 2, 480, 18, 'rgba(255,255,255,0.35)', { align: 'center', shadow: false });
    }
    txt(ctx, G.touch ? '点按钮开始' : '↑ ↓ 选择　Enter 确认　（也可以直接点按钮）', W / 2, 540, ts(14), 'rgba(255,255,255,0.6)', { align: 'center', weight: 'normal', shadow: false });
    txt(ctx, '归潮村 · 八座潮汐站 · 村尾灯塔终章', W / 2, 660, 14, 'rgba(255,220,170,0.6)', { align: 'center', shadow: false, weight: 'normal' });
  }
  function drawStoryHeroPick(ctx) {
    var img = IMG[SD.village.mapKey];
    if (img) { ctx.imageSmoothingEnabled = false; ctx.drawImage(img, 0, 0, W, H); }
    ctx.fillStyle = 'rgba(6,8,14,0.8)'; ctx.fillRect(0, 0, W, H);
    txt(ctx, '选 一 位 提 灯 人', W / 2, 96, 44, '#f2e6cf', { align: 'center', stroke: 'rgba(0,0,0,0.6)', strokeW: 6 });
    txt(ctx, '村里的灯只剩这一盏，能提灯走出去的也只有一个人。', W / 2, 134, 17, 'rgba(255,255,255,0.72)', { align: 'center', shadow: false });
    var ids = SD.startHeroes, n = ids.length, cw = 210, gap = 14;
    var x0 = (W - (cw * n + gap * (n - 1))) / 2, y = 180, ch = 330;
    for (var i = 0; i < n; i++) {
      var h = HERO_LIST[storyHeroIdxById(ids[i])], x = x0 + i * (cw + gap);
      var sel = h === HERO_LIST[ST.heroIdx];
      roundRect(ctx, x, y, cw, ch, 16);
      ctx.fillStyle = sel ? 'rgba(22,26,40,0.95)' : 'rgba(10,12,20,0.8)'; ctx.fill();
      ctx.lineWidth = sel ? 3 : 2; ctx.strokeStyle = sel ? h.color : 'rgba(255,255,255,0.16)'; ctx.stroke();
      var im = IMG[h.portrait || h.frames.idle[0]];
      if (im) {
        ctx.save(); ctx.imageSmoothingEnabled = false;
        var sc = Math.min(1.7, 160 / im.height), dw = im.width * sc, dh = im.height * sc;
        ctx.drawImage(im, x + cw / 2 - dw / 2, y + 16 + (170 - dh) / 2, dw, dh);
        ctx.restore();
      }
      txt(ctx, h.name, x + cw / 2, y + 216, 26, '#fff', { align: 'center' });
      txt(ctx, h.title, x + cw / 2, y + 244, 15, h.color, { align: 'center', shadow: false });
      txt(ctx, '技 ' + h.skillName, x + cw / 2, y + 272, ts(13), 'rgba(255,255,255,0.9)', { align: 'center', weight: 'normal', shadow: false });
      txt(ctx, '大 ' + h.ultName, x + cw / 2, y + 296, ts(13), 'rgba(255,255,255,0.82)', { align: 'center', weight: 'normal', shadow: false });
      txt(ctx, '（八站各藏有一页潮汐记录）', x + cw / 2, y + 318, 11, 'rgba(159,232,255,0.55)', { align: 'center', weight: 'normal', shadow: false });
      hotspot('s_' + 'h' + i, x, y, cw, ch);
    }
    drawButton(ctx, 's_go', W / 2 - 160, 546, 320, 48, G.touch ? '带 灯 出 发' : '带 灯 出 发（Enter）', true);
    txt(ctx, '三章八站 · 收集八枚塔印，返回村尾灯塔', W / 2, 630, 15, 'rgba(255,255,255,0.6)', { align: 'center', shadow: false, weight: 'normal' });
  }

  // —— 绘制：世界 ——
  function renderStory(ctx) {
    if (ST.ui === 'title') { drawStoryTitle(ctx); return; }
    if (ST.ui === 'hero') { drawStoryHeroPick(ctx); return; }
    if (!G.player || !G.map) { ctx.fillStyle = '#0a0c12'; ctx.fillRect(0, 0, W, H); return; }
    var sx = 0, sy = 0;
    if (G.shakeT > 0) { var m = G.shakeMag * clamp(G.shakeT / 0.3, 0, 1); sx = (Math.random() - 0.5) * 2 * m; sy = (Math.random() - 0.5) * 2 * m; }
    ctx.save(); ctx.translate(sx, sy);
    drawBackground(ctx);
    drawGround(ctx);
    if (ST.scene !== 'pocket') storyGroundArt(ctx);
    drawWeatherBack(ctx);
    ctx.save(); ctx.translate(-Math.round(G.cam), 0);
    drawArenaTerrain(ctx);
    drawStoryProps(ctx);
    drawPlatforms(ctx);
    if (ST.scene === 'pocket') storyPocketProps(ctx, storyStationId()); else storyPlatformArt(ctx);
    drawInteractables(ctx);
    drawWarnings(ctx);
    drawBoss(ctx);
    drawMobs(ctx);
    storyEliteTags(ctx);
    drawHazards(ctx);
    drawFxLayer(ctx, 'back');
    drawPlayer(ctx);
    drawAxes(ctx);
    drawRocks(ctx);
    drawMeteors(ctx);
    drawOrbs(ctx);
    drawWaves(ctx);
    drawArenaBurst(ctx);
    drawFxLayer(ctx, 'front');
    drawParts(ctx);
    drawLights(ctx);
    drawTexts(ctx);
    ctx.restore();
    ctx.restore();
    drawWeatherFront(ctx);
    if (ST.scene === 'pocket') { ctx.fillStyle = 'rgba(0,0,0,0.42)'; ctx.fillRect(0, 0, W, H); }
    if (ST.dead) {
      ctx.fillStyle = 'rgba(20,4,6,' + Math.min(0.75, ST.deadT) + ')'; ctx.fillRect(0, 0, W, H);
      txt(ctx, '灯熄了', W / 2, H / 2 - 20, 44, '#ffb3a8', { align: 'center', stroke: 'rgba(0,0,0,0.6)', strokeW: 6 });
      txt(ctx, '塔印不会丢。你会从最近的营地重新点亮它。', W / 2, H / 2 + 28, 18, 'rgba(255,255,255,0.8)', { align: 'center', shadow: false });
    }
    storyFinaleVisual(ctx);
    drawStoryHUD(ctx);
    drawBanner(ctx);
    if (ST.dlg) drawDialogue(ctx);
    if (ST.panel) drawStoryPanel(ctx);
  }
  function storyEliteTags(ctx) {
    for (var i = 0; i < G.mobs.length; i++) {
      var m = G.mobs[i];
      if (!m.eliteName || m.dead) continue;
      var ty = m.fly ? mobGroundY(m) - m.def.cy - 78 : mobGroundY(m) - 150;
      txt(ctx, '◆ ' + m.eliteName, m.x, ty, ts(15), '#ffd166', { align: 'center', stroke: 'rgba(0,0,0,0.85)', strokeW: 4 });
    }
  }
  // 场景地标（纯绘制，不新增任何图片素材）
  function drawStoryProps(ctx) {
    if (ST.scene === 'village') storyVillageProps(ctx);
    else if (ST.scene === 'w1') storyW1Props(ctx);
    else if (ST.scene === 'map1') storyMap1Props(ctx);
    // 侧袋在平台之后统一绘制。
  }
  function storyVillageProps(ctx) {
    var b = GY + 2;
    // 阿铁的工坊木架
    ctx.fillStyle = '#2a2018'; ctx.fillRect(940, b - 96, 8, 96); ctx.fillRect(1060, b - 96, 8, 96);
    ctx.fillStyle = '#3a2c20'; ctx.fillRect(930, b - 108, 148, 16);
    ctx.fillStyle = '#5a4630'; ctx.fillRect(962, b - 60, 62, 8);
    txt(ctx, '工坊（未开工）', 1000, b - 132, ts(13), 'rgba(255,255,255,0.55)', { align: 'center', shadow: false, weight: 'normal' });
    // 村口的门灯
    ctx.fillStyle = '#2a2018'; ctx.fillRect(150, b - 130, 7, 130);
    ctx.fillStyle = '#3a2c20'; ctx.fillRect(120, b - 138, 66, 10);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255,190,110,' + (0.5 + 0.2 * Math.sin(G.tGlobal * 3)) + ')';
    ctx.beginPath(); ctx.arc(153, b - 118, 10, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    // 灯塔（村尾）：AI 像素道具（lighthouse.png）
    var lx = 2200, lh = 344, lTop = b + 6 - lh;
    var lit8 = (ST.seals.length >= 8);
    if (!storyDraw(ctx, 'lighthouse', lx, b + 6, lh)) {
      ctx.fillStyle = '#1d232c'; ctx.fillRect(lx - 42, b - 260, 84, 260);
      ctx.fillStyle = '#2a3441'; ctx.fillRect(lx - 30, b - 300, 60, 44);
      ctx.fillStyle = '#1a1f27'; ctx.fillRect(lx - 54, b - 316, 108, 10);
    }
    // 灯室光（8 印开灯 / 平时只余暗红余光）
    var lampY = lTop + lh * 0.115;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    var la = lit8 ? (0.42 + 0.16 * Math.sin(G.tGlobal * 2.4)) : 0.16;
    ctx.fillStyle = (lit8 ? 'rgba(255,214,120,' : 'rgba(255,120,90,') + la.toFixed(2) + ')';
    ctx.beginPath(); ctx.arc(lx, lampY, lit8 ? 34 : 20, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    txt(ctx, '归潮灯塔', lx, lTop - 40, ts(14), 'rgba(255,255,255,0.62)', { align: 'center', stroke: 'rgba(0,0,0,0.75)', strokeW: 3, weight: 'normal' });
    // 村里零散木桶（像素素材，纯装饰，不影响碰撞）
    storyDraw(ctx, 'barrel', 186, b + 2, 40);
    storyDraw(ctx, 'barrel', 210, b + 2, 34);
    storyDraw(ctx, 'barrelRust', 1150, b + 2, 38);
    storyDraw(ctx, 'crate', 1176, b + 2, 36);
    // 断桥头的归潮图木柱（牌子本体在 drawStoryInteractable 里用素材画）
  }
  // 混凝土桥墩：砖面平铺 + 明暗 + 地脚阴影（替代原来的平灰方块）
  function storyPier(ctx, cx, b, w, h) {
    var x0 = cx - w / 2, ok = false;
    ctx.save();
    if (storyTileFill(ctx, 'tileStone', x0, b - h, w, h, 16, 0.34)) ok = true;
    if (ok) {
      var gr = ctx.createLinearGradient(x0, 0, x0 + w, 0);
      gr.addColorStop(0, 'rgba(8,11,16,0.72)');
      gr.addColorStop(0.35, 'rgba(26,32,40,0.5)');
      gr.addColorStop(1, 'rgba(4,6,10,0.8)');
      ctx.fillStyle = gr; ctx.fillRect(x0, b - h, w, h);
    } else {
      ctx.fillStyle = '#2a3038'; ctx.fillRect(x0, b - h, w, h);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x0 - 6, b - 6, w + 12, 6);
    ctx.fillStyle = 'rgba(160,170,180,0.12)'; ctx.fillRect(x0 + 2, b - h, 3, h);
    ctx.restore();
  }
  function storyW1Props(ctx) {
    var b = GY + 2;
    // 原背景已有加油站与广告牌，不再叠加缩小建筑。
    // 营地补给堆（木桶，装饰）
    storyDraw(ctx, 'barrelRust', 1246, b + 2, 40);
    storyDraw(ctx, 'barrel', 1272, b + 2, 34);
    storyDraw(ctx, 'barrelRust', 2406, b + 2, 38);
    // 营地的火堆（视觉）
    ctx.fillStyle = '#3a2a1c'; ctx.fillRect(1288, b - 8, 24, 8);
    // 前沿的沙墙（塔主未净化时）
    if (!ST.flags.seal_w1) {
      ctx.save(); ctx.globalAlpha = 0.5 + 0.1 * Math.sin(G.tGlobal * 2);
      ctx.fillStyle = 'rgba(196,150,96,0.35)';
      ctx.beginPath(); ctx.moveTo(BOSS_X - 40, b); ctx.lineTo(BOSS_X - 26, b - 300); ctx.lineTo(BOSS_X, b); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  function storyMap1Props(ctx) {
    var b = GY + 2;
    // 建筑保留在整幅背景里，避免与角色尺度冲突。
    // 高架桥墩与断口：混凝土砖贴图 + 投影，不再是一块平灰
    storyPier(ctx, 843, b, 46, 262); storyPier(ctx, 1080, b, 40, 212);
    ctx.fillStyle = '#333b44'; ctx.fillRect(800, b - 268, 150, 14);
    // 管道从桥墩里穿出来（泄压阀的位置就在管口）
    ctx.fillStyle = '#39434c'; ctx.fillRect(700, b - 96, 380, 16);
    ctx.fillStyle = '#4a545c'; ctx.fillRect(700, b - 100, 380, 6);
    // 木桶与木箱
    storyDraw(ctx, 'barrel', 1200, b + 2, 38);
    storyDraw(ctx, 'crate', 1444, b + 2, 36);
    storyDraw(ctx, 'barrelRust', 1610, b + 2, 40);
    // 锅炉外壁（塔主未净化时的热气）
    if (!ST.flags.seal_map1) {
      ctx.save(); ctx.globalAlpha = 0.35 + 0.1 * Math.sin(G.tGlobal * 2.4);
      ctx.fillStyle = 'rgba(255,120,60,0.4)';
      ctx.beginPath(); ctx.moveTo(2840, b); ctx.lineTo(2870, b - 300); ctx.lineTo(2900, b); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  function storyPocketProps(ctx, stid) {
    var b = 472;
    if (stid === 'map1') { storyPocketPropsMap1(ctx, b); return; }
    if (stid !== 'w1') { storyPocketInterior(ctx, b, stid); return; }
    // 车厢内景：整屏铺满（世界坐标 0~1400，屏幕 1280 一定能盖住），先把室外压黑
    ctx.fillStyle = 'rgba(5,3,2,0.99)'; ctx.fillRect(-60, -10, 1460, 740);
    // 内壁 + 地板
    storyTileFill(ctx, 'tileRust', -60, -10, 1460, b - 36, 20, 0.5);
    ctx.fillStyle = 'rgba(6,8,12,0.52)'; ctx.fillRect(-60, -10, 1460, b - 36);
    storyTileFill(ctx, 'tilePale', -60, b - 46, 1460, 96, 20, 0.85);
    ctx.fillStyle = 'rgba(8,6,4,0.3)'; ctx.fillRect(-60, b - 46, 1460, 96);
    ctx.fillStyle = 'rgba(4,3,2,0.96)'; ctx.fillRect(-60, b + 50, 1460, 220);
    // 顶沿与地板压边
    ctx.fillStyle = '#241a12'; ctx.fillRect(-60, -10, 1460, 14);
    ctx.fillStyle = '#2a1f14'; ctx.fillRect(-60, b - 50, 1460, 8);
    // 车窗：外面透进来的冷光
    for (var i = 0; i < 8; i++) {
      var wx = 20 + i * 168;
      ctx.fillStyle = 'rgba(168,205,232,0.26)'; ctx.fillRect(wx, b - 214, 96, 70);
      ctx.strokeStyle = 'rgba(230,240,255,0.22)'; ctx.lineWidth = 4; ctx.strokeRect(wx, b - 214, 96, 70);
      ctx.fillStyle = 'rgba(230,240,255,0.16)'; ctx.fillRect(wx + 44, b - 214, 8, 70);
    }
    // 靠背长椅（木箱叠出来）+ 座位上的旧报纸
    for (var si = 0; si < 8; si++) storyDraw(ctx, 'crate', 20 + si * 168, b - 8, 44);
    storyDraw(ctx, 'crate', 132, b - 52, 36);
    // 车厢壁上刻的竖线（原提示）
    txt(ctx, '车厢壁上刻着十一道竖线', 420, b - 262, ts(14), 'rgba(255,255,255,0.5)', { align: 'center', shadow: false });
  }
  // 沸潮站侧袋：地下管井侧室（湿管壁 + 粗管线 + 铁皮柜）
  function storyPocketPropsMap1(ctx, b) {
    ctx.fillStyle = 'rgba(4,6,10,0.99)'; ctx.fillRect(-60, -10, 1460, 740);
    storyTileFill(ctx, 'tileStone', -60, -10, 1460, b - 36, 20, 0.34);
    ctx.fillStyle = 'rgba(10,16,22,0.64)'; ctx.fillRect(-60, -10, 1460, b - 36);
    storyTileFill(ctx, 'tilePale', -60, b - 46, 1460, 96, 20, 0.8);
    ctx.fillStyle = 'rgba(6,10,14,0.32)'; ctx.fillRect(-60, b - 46, 1460, 96);
    ctx.fillStyle = 'rgba(3,5,8,0.96)'; ctx.fillRect(-60, b + 50, 1460, 220);
    ctx.fillStyle = '#1c242c'; ctx.fillRect(-60, -10, 1460, 14);
    ctx.fillStyle = '#212a32'; ctx.fillRect(-60, b - 52, 1460, 8);
    // 顶上两根粗管线 + 吊箍
    ctx.fillStyle = '#39434c'; ctx.fillRect(-60, b - 206, 1460, 14);
    ctx.fillStyle = '#4a545c'; ctx.fillRect(-60, b - 184, 1460, 9);
    for (var i = 0; i < 9; i++) { ctx.fillStyle = '#2a323a'; ctx.fillRect(20 + i * 156, b - 212, 10, 40); }
    // 管壁渗水
    ctx.save(); ctx.globalAlpha = 0.5;
    for (var w = 0; w < 8; w++) {
      var wx2 = 70 + w * 162;
      ctx.fillStyle = 'rgba(120,180,210,0.22)'; ctx.fillRect(wx2, b - 190, 5, 60 + (w % 3) * 24);
    }
    ctx.restore();
    // 铁皮柜（C 箱旁）
    ctx.fillStyle = '#28323a'; ctx.fillRect(700, b - 96, 54, 96);
    ctx.fillStyle = '#333f48'; ctx.fillRect(706, b - 88, 42, 34);
    ctx.fillStyle = 'rgba(200,225,240,0.18)'; ctx.fillRect(706, b - 88, 42, 6);
    // 脚下积水反光
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(120,180,220,0.1)'; ctx.fillRect(-60, b - 44, 1460, 6);
    ctx.restore();
    // 地上散落的木箱当作垫脚
    storyDraw(ctx, 'crate', 96, b - 6, 38);
    storyDraw(ctx, 'crate', 300, b - 6, 34);
    storyDraw(ctx, 'barrelRust', 860, b - 6, 34);
    txt(ctx, '管壁上还在滴水', 420, b - 262, ts(14), 'rgba(255,255,255,0.5)', { align: 'center', shadow: false });
  }

  // 新 kind 的绘制（返回 true 表示这个互动物已由故事层画完）
  // ==================== pixel-search 素材（assets/sprites/story，16×16 最近邻放大）====================
  // 来源：HuggingFace pixel-search / Angais-pixel-art-atlas-1.4m（chest / lever / weather vane / computer / campfire / crate / coin / metal floor / grass / wooden sign）
  var STORY_ART = {
    chest: 'sprites/story/chest.png', chestOpen: 'sprites/story/chest_open.png',
    lever: 'sprites/story/lever.png', leverOn: 'sprites/story/lever_on.png',
    vane: 'sprites/story/vane.png', vaneLit: 'sprites/story/vane_lit.png',
    terminal: 'sprites/story/terminal.png', campfire: 'sprites/story/campfire.png',
    crate: 'sprites/story/crate.png', coin: 'sprites/story/coin.png', sign: 'sprites/story/sign.png',
    tileStone: 'sprites/story/tile_stone.png', tileRust: 'sprites/story/tile_rust.png',
    tilePale: 'sprites/story/tile_pale.png', rubble: 'sprites/story/rubble.png',
    grassA: 'sprites/story/grass_a.png', grassB: 'sprites/story/grass_b.png', grassFlower: 'sprites/story/grass_flower.png',
    npcCenbo: 'sprites/story/npc_cenbo.png', npcAman: 'sprites/story/npc_aman.png',
    npcXiaotu: 'sprites/story/npc_xiaotu.png', npcAtie: 'sprites/story/npc_atie.png',
    npcShadow: 'sprites/story/npc_shadow.png',
    barrel: 'sprites/story/barrel.png', barrelRust: 'sprites/story/barrel_rust.png',
    valve: 'sprites/story/valve.png', valveOn: 'sprites/story/valve_on.png',
    anchor: 'sprites/story/anchor.png', anchorOn: 'sprites/story/anchor_on.png',
    gauge: 'sprites/story/gauge.png', gaugeOn: 'sprites/story/gauge_on.png',
    fungus: 'sprites/story/fungus.png', fungusOn: 'sprites/story/fungus_on.png',
    furnace: 'sprites/story/furnace.png', furnaceOn: 'sprites/story/furnace_on.png',
    stela: 'sprites/story/stela.png', stelaOn: 'sprites/story/stela_on.png',
    breaker: 'sprites/story/breaker.png', breakerOn: 'sprites/story/breaker_on.png',
    gasCanopy: 'sprites/story/gas_canopy.png', lighthouse: 'sprites/story/lighthouse.png',
    lampsBoard: 'sprites/story/lamps_board.png', busShelter: 'sprites/story/bus_shelter.png',
    billboard: 'sprites/story/billboard.png', supplyShed: 'sprites/story/supply_shed.png',
    // 风蚀站每区 NPC（pixel-search / Angais pixel-art-atlas，16×16 全身小人）
    npcW11: 'sprites/story/npc_w1_1_liuqing.png', npcW12: 'sprites/story/npc_w1_2_apo.png',
    npcW13: 'sprites/story/npc_w1_3_ahai.png', npcW14: 'sprites/story/npc_w1_4_shentang.png',
    npcW15: 'sprites/story/npc_w1_5_moqing.png', npcW16: 'sprites/story/npc_w1_6_hejiu.png',
    // 风蚀站中景自然点缀（小尺寸贴地，不再放大建筑/瓦砾当剪影）
    bgCactusA: 'sprites/story/bg_cactus_a.png', bgCactusB: 'sprites/story/bg_cactus_b.png',
    bgTreeA: 'sprites/story/bg_tree_a.png', bgTreeB: 'sprites/story/bg_tree_b.png',
    bgFenceA: 'sprites/story/bg_fence_a.png', bgFenceB: 'sprites/story/bg_fence_b.png'
  };
  var STORY_NPC_ART = {
    npc_cenbo: 'npcCenbo', npc_aman: 'npcAman', npc_xiaotu: 'npcXiaotu', npc_atie: 'npcAtie',
    npc_zero: 'npcShadow', npc_shadow: 'npcShadow',
    w1_npc1: 'npcW11', w1_npc2: 'npcW12', w1_npc3: 'npcW13',
    w1_npc4: 'npcW14', w1_npc5: 'npcW15', w1_npc6: 'npcW16'
  };
  function storyArt(key) { var im = IMG[STORY_ART[key] || key]; return (im && im.width) ? im : null; }
  // 以底边中点对齐画像素素材；返回是否画成功（素材缺失时调用方回退到程序化画法）
  function storyDraw(ctx, key, cx, byY, size, opt) {
    var im = storyArt(key); if (!im) return false;
    var o = opt || {};
    var h = size, w = size * (im.width / im.height);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (o.alpha != null) ctx.globalAlpha = o.alpha;
    if (o.rot) { ctx.translate(cx, byY); ctx.rotate(o.rot); ctx.drawImage(im, -w / 2, -h, w, h); }
    else if (o.flip) { ctx.translate(cx, byY); ctx.scale(-1, 1); ctx.drawImage(im, -w / 2, -h, w, h); }
    else ctx.drawImage(im, cx - w / 2, byY - h, w, h);
    ctx.restore();
    return true;
  }
  // 用素材平铺一块矩形区域（地面 / 墙面通用）
  function storyTileFill(ctx, key, x0, y0, w, h, cell, alpha) {
    var im = storyArt(key); if (!im) return false;
    ctx.save(); ctx.imageSmoothingEnabled = false;
    if (alpha != null) ctx.globalAlpha = alpha;
    for (var y = y0; y < y0 + h; y += cell) for (var x = x0; x < x0 + w; x += cell) ctx.drawImage(im, x, y, cell, cell);
    ctx.restore();
    return true;
  }
  function storyArtHash(n) { var v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); }
  // 地面表层：floor tile 铺两排（上排实、下排虚）+ 草丛/碎石点缀，底层保留原程序化土面
  function storyGroundArt(ctx) {
    var top = GY, wx = Math.round(G.cam);
    var village = ST.scene === 'village';
    var tile = storyArt(storyTileIsStone() ? 'tileStone' : 'tileRust');
    var tint = village ? 'rgba(96,104,84,0.34)' : 'rgba(150,96,52,0.34)';
    ctx.save(); ctx.imageSmoothingEnabled = false;
    if (tile) {
      var cell = 22, off = ((wx % cell) + cell) % cell;
      for (var row = 0; row < 2; row++) {
        var y = top + row * cell - 2;
        ctx.globalAlpha = row === 0 ? 0.74 : 0.46;
        for (var x = -off; x < W + cell; x += cell) ctx.drawImage(tile, x, y, cell, cell);
      }
      ctx.globalAlpha = 1;
      var tg = ctx.createLinearGradient(0, top - 2, 0, top + cell * 2);
      tg.addColorStop(0, tint); tg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = tg; ctx.fillRect(0, top - 2, W, cell * 2);
      ctx.fillStyle = 'rgba(10,12,10,0.30)'; ctx.fillRect(0, top - 2, W, 5);
      var g = ctx.createLinearGradient(0, top + cell * 2 - 12, 0, top + GROUND_BAND);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.5)');
      ctx.fillStyle = g; ctx.fillRect(0, top + cell * 2 - 12, W, GROUND_BAND - cell * 2 + 12);
      ctx.fillStyle = 'rgba(255,238,200,0.13)'; ctx.fillRect(0, top + cell - 2, W, 2);
    }
    var step = village ? 92 : 150;
    var startX = Math.floor((wx - step) / step) * step;
    for (var sx = startX; sx < wx + W + step; sx += step) {
      var r = storyArtHash(sx * 0.013 + 7);
      if (village) {
        var key = r > 0.72 ? 'grassFlower' : (r > 0.4 ? 'grassA' : 'grassB');
        var im = storyArt(key);
        if (im) ctx.drawImage(im, Math.round(sx - wx), top - 20, 26, 26);
      } else if (r > 0.5) {
        var rb = storyArt('rubble');
        if (rb) { ctx.globalAlpha = 0.72; ctx.drawImage(rb, Math.round(sx - wx), top - 10, 26, 26); ctx.globalAlpha = 1; }
      }
    }
    ctx.restore();
  }
  // 平台台面：floor tile 铺硬边台面（世界坐标，已在 translate(-cam) 内）
  function storyPlatformArt(ctx) {
    var tile = storyArt(storyTileIsStone() ? 'tileStone' : 'tileRust');
    if (!tile) return;
    ctx.save(); ctx.imageSmoothingEnabled = false;
    var cell = 20;
    for (var i = 0; i < G.platforms.length; i++) {
      var pl = G.platforms[i];
      if (pl.x + pl.w < G.cam - 100 || pl.x > G.cam + W + 100) continue;
      if (pl.arena && G.arena) continue;
      var x0 = Math.round(pl.x), y = Math.round(pl.y), w2 = Math.round(pl.w);
      var off = ((x0 % cell) + cell) % cell;
      ctx.globalAlpha = 0.9;
      for (var x = x0 - off; x < x0 + w2; x += cell) ctx.drawImage(tile, x, y - 2, cell, Math.min(cell, 22));
      ctx.globalAlpha = 1;
      ctx.fillStyle = ST.scene === 'village' ? 'rgba(96,104,84,0.14)' : 'rgba(150,96,52,0.14)';
      ctx.fillRect(x0, y - 2, w2, Math.min(cell, 22));
      ctx.fillStyle = 'rgba(255,238,196,0.18)'; ctx.fillRect(x0, y - 2, w2, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x0, y + 18, w2, 3);
    }
    ctx.restore();
  }
  function drawStoryChest(ctx, it) {
    var key = it.open ? 'chestOpen' : 'chest';
    if (it.open) { storyDraw(ctx, key, it.x, it.y + 4, 52); return true; }
    var bob = Math.sin(G.tGlobal * 2.4 + it.x) * 1.2;
    storyDraw(ctx, key, it.x, it.y + 4 + bob, 52);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255,206,110,' + (0.22 + 0.1 * Math.sin(G.tGlobal * 3 + it.x)) + ')';
    ctx.beginPath(); ctx.ellipse(it.x, it.y + 2, 30, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    return true;
  }
  function drawStoryLever(ctx, it) {
    storyDraw(ctx, it.pulled ? 'leverOn' : 'lever', it.x, it.y + 2, 52);
    if (!it.pulled) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.25 + 0.15 * Math.sin(G.tGlobal * 4);
      ctx.fillStyle = '#9fe8ff'; ctx.beginPath(); ctx.arc(it.x, it.y - 34, 12, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    return true;
  }

  function drawStoryInteractable(ctx, it) {
    var x = it.x, y = it.y || GY, b = y + 2;
    if (it.kind === 'chest' && storyArt('chest')) {
      drawStoryChest(ctx, it);
      if (it.tag) txt(ctx, it.tag, x, y - (it.open ? 40 : 62), ts(13), it.open ? 'rgba(255,255,255,0.5)' : '#ffe9a0', { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 3 });
      return true;
    }
    if (it.kind === 'lever' && storyArt('lever')) { drawStoryLever(ctx, it); return true; }
    if ((it.kind === 'lore' || it.kind === 'micro') && storyArt('sign')) {
      var doneL = !!(ST && it.sid && ST.flags && ST.flags['lore_' + it.sid]);
      storyDraw(ctx, 'sign', x, b, 46, doneL ? { alpha: 0.5 } : null);
      if (!doneL) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.18 + 0.08 * Math.sin(G.tGlobal * 3.4 + x);
        ctx.fillStyle = '#ffe6b0';
        ctx.beginPath(); ctx.ellipse(x, b - 18, 26, 14, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      txt(ctx, doneL ? '已调查' : '调查', x, b - 54, ts(12), doneL ? 'rgba(255,255,255,0.45)' : '#ffe0a0', { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 3 });
      return true;
    }
    if (it.kind === 'guardian') {
      var doneG = ST.flags['guardian_' + storyStationId()], readyG = storySealDone(storyStationId());
      ctx.strokeStyle = doneG ? '#8ce0c0' : '#b98bff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, b - 36, 25, 0, Math.PI * 2); ctx.stroke();
      storyDraw(ctx, 'sign', x, b, 50);
      txt(ctx, doneG ? '守卫已净化' : (readyG ? '深层守卫 · 可选' : '深层封印'), x, b - 84, ts(13), '#cbb6ef', { align: 'center', stroke: '#080c12', strokeW: 3 }); return true;
    }
    if (it.kind === 'terminal') {
      if (!storyDraw(ctx, 'terminal', x, b, 66)) {
        ctx.fillStyle = '#20262e'; ctx.fillRect(x - 26, b - 82, 52, 82);
        ctx.fillStyle = '#2c343f'; ctx.fillRect(x - 20, b - 74, 40, 44);
      }
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.28 + 0.12 * Math.sin(G.tGlobal * 3.2);
      ctx.fillStyle = (ST && ST.scene && ST.scene !== 'village' && ST.scene !== 'pocket' && storySealDone(ST.scene)) ? 'rgba(150,240,210,0.55)' : 'rgba(130,205,255,0.5)';
      ctx.beginPath(); ctx.ellipse(x, b - 46, 32, 26, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      txt(ctx, '旧终端', x, b - 92, ts(13), '#9fe8ff', { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 3 });
      if (ST && ST.scene && ST.scene !== 'village' && ST.scene !== 'pocket' && ST.quests[((SD[ST.scene] || {}).terminal || {}).questId || 'q_wind'] === 'done') {
        txt(ctx, '委托已完成', x, b - 74, ts(11), 'rgba(180,240,210,0.8)', { align: 'center', shadow: false, stroke: 'rgba(0,0,0,0.7)', strokeW: 3 });
      }
      return true;
    }
    if (storyIsMech(it.kind) && it.kind !== 'vane' && it.kind !== 'valve' && it.kind !== 'anchor') { drawStoryMechanism(ctx, it, x, b); return true; }
    if (it.kind === 'valve' || it.kind === 'anchor') {
      var litM = !!it.lit;
      var artM = it.kind === 'valve' ? (litM ? 'valveOn' : 'valve') : (litM ? 'anchorOn' : 'anchor');
      // 底座（两种机关都装在管/桩上）
      ctx.fillStyle = '#2c343c'; ctx.fillRect(x - 16, b - 10, 32, 10);
      if (!storyDraw(ctx, artM, x, b - 8, 64)) {
        ctx.fillStyle = litM ? '#ffd166' : '#5a6470';
        ctx.beginPath(); ctx.arc(x, b - 42, 20, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#2c343c'; ctx.beginPath(); ctx.arc(x, b - 42, 8, 0, Math.PI * 2); ctx.fill();
      }
      if (litM) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.26 + 0.12 * Math.sin(G.tGlobal * 4);
        ctx.strokeStyle = '#9fe8ff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, b - 40, 34, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      }
      txt(ctx, (it.name || '机关') + (litM ? '（已调整）' : '（待调整）'), x, b - 84, ts(13), litM ? '#ffd166' : '#ffe0a0', { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 3 });
      return true;
    }
    if (it.kind === 'vane') {
      var litv = !!it.lit;
      ctx.fillStyle = '#3a342b'; ctx.fillRect(x - 2, b - 92, 4, 92);
      ctx.fillStyle = '#4a4234'; ctx.fillRect(x - 14, b - 4, 28, 6);
      if (!storyDraw(ctx, litv ? 'vaneLit' : 'vane', x, b - 86, 62)) {
        ctx.save(); ctx.translate(x, b - 96); ctx.rotate(litv ? G.tGlobal * 5.2 : Math.sin(G.tGlobal * 1.6) * 0.06);
        for (var k = 0; k < 3; k++) {
          ctx.rotate(Math.PI * 2 / 3);
          ctx.fillStyle = litv ? '#ffd166' : '#8a7a5a';
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(26, -7); ctx.lineTo(30, 5); ctx.closePath(); ctx.fill();
        }
        ctx.restore();
      }
      ctx.fillStyle = '#c8c0a8'; ctx.beginPath(); ctx.arc(x, b - 118, 3, 0, Math.PI * 2); ctx.fill();
      if (litv) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.28 + 0.12 * Math.sin(G.tGlobal * 4);
        ctx.strokeStyle = '#9fe8ff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, b - 118, 34, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      }
      txt(ctx, litv ? '风向标（转着）' : '风向标（卡死）', x, b - 132, ts(13), litv ? '#ffd166' : '#ffe0a0', { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 3 });
      return true;
    }
    if (it.kind === 'campfire') {
      storyDraw(ctx, 'campfire', x, b, 60);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var fl = 0.7 + 0.3 * Math.sin(G.tGlobal * 9);
      ctx.fillStyle = 'rgba(255,150,60,' + (0.5 * fl) + ')';
      ctx.beginPath(); ctx.ellipse(x, b - 26, 22 * fl, 28 * fl, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,230,150,0.45)';
      ctx.beginPath(); ctx.ellipse(x, b - 18, 9, 14, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      txt(ctx, '营火', x, b - 74, ts(13), '#ffb347', { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 3 });
      return true;
    }
    if (it.kind === 'questbox') {
      if (!storyDraw(ctx, 'crate', x, b, 52)) drawCrate(ctx, x, b);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.3 + 0.2 * Math.sin(G.tGlobal * 4);
      ctx.fillStyle = '#9fe8ff'; ctx.fillRect(x - 3, b - 58, 6, 6); ctx.restore();
      txt(ctx, '货堆', x, b - 68, ts(13), 'rgba(200,240,255,0.85)', { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 3 });
      return true;
    }
    if (it.kind === 'pocket') {
      var open = ST && storyPocketOpen(storyStationId());
      if (!open) {
        // 未开：用像素碎石堆出沙堆（三块叠放），不再用平涂方块
        if (!(storyArt('rubble') && storyDraw(ctx, 'rubble', x - 20, b + 2, 30) && storyDraw(ctx, 'rubble', x + 20, b + 2, 30) && storyDraw(ctx, 'rubble', x, b - 6, 38))) {
          ctx.fillStyle = 'rgba(120,96,60,0.55)'; ctx.fillRect(x - 26, b - 52, 52, 52);
        }
        txt(ctx, '支路未开', x, b - 56, ts(12), 'rgba(230,212,175,0.8)', { align: 'center', shadow: false, stroke: 'rgba(0,0,0,0.6)', strokeW: 3 });
        return true;
      }
      ctx.fillStyle = '#0e1216'; ctx.fillRect(x - 24, b - 60, 48, 60);
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.strokeRect(x - 24, b - 60, 48, 60);
      txt(ctx, '▶ ' + storyPocketCfg().name, x, b - 74, ts(13), '#ffd166', { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 3 });
      return true;
    }
    if (it.kind === 'exit') {
      if (ST && ST.scene !== 'village' && ST.scene !== 'pocket' && !storySealDone(ST.scene)) {
        var hot = ST.scene === 'map1';
        var ew = 112, eh = hot ? 112 : 96;
        // 塌在路口的整块铁皮：斜切轮廓 + 锈砖贴图 + 热裂光
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x - ew / 2, b + 2);
        ctx.lineTo(x - ew / 2 - 6, b - eh * 0.52);
        ctx.lineTo(x - ew / 2 + 8, b - eh * 0.78);
        ctx.lineTo(x - ew / 2 + 26, b - eh * 0.58);
        ctx.lineTo(x - ew / 2 + 42, b - eh * 0.92);
        ctx.lineTo(x + ew / 2 - 28, b - eh);
        ctx.lineTo(x + ew / 2, b - eh * 0.66);
        ctx.lineTo(x + ew / 2 - 8, b + 2);
        ctx.closePath();
        ctx.clip();
        var tim = storyArt('tileRust');
        if (tim) {
          ctx.imageSmoothingEnabled = false; ctx.globalAlpha = hot ? 0.58 : 0.5;
          for (var ty = b - eh; ty < b + 4; ty += 18) for (var tx = x - ew / 2 - 8; tx < x + ew / 2 + 8; tx += 18) ctx.drawImage(tim, tx, ty, 18, 18);
        }
        var gg = ctx.createLinearGradient(0, b - eh, 0, b + 4);
        gg.addColorStop(0, hot ? 'rgba(70,24,10,0.35)' : 'rgba(150,120,80,0.3)');
        gg.addColorStop(0.55, hot ? 'rgba(30,12,8,0.5)' : 'rgba(60,44,26,0.45)');
        gg.addColorStop(1, 'rgba(10,6,4,0.7)');
        ctx.globalAlpha = 1; ctx.fillStyle = gg; ctx.fillRect(x - ew, b - eh - 4, ew * 2, eh + 10);
        // 烧熔裂口
        if (hot) {
          ctx.strokeStyle = 'rgba(255,140,60,' + (0.35 + 0.18 * Math.sin(G.tGlobal * 4)).toFixed(2) + ')';
          ctx.lineWidth = 2; ctx.beginPath();
          ctx.moveTo(x - 26, b - 8); ctx.lineTo(x - 12, b - 38); ctx.lineTo(x - 18, b - 60); ctx.lineTo(x + 2, b - 82);
          ctx.stroke();
        }
        ctx.restore();
        // 斜靠在上面的两块钢板
        for (var pi = 0; pi < 2; pi++) {
          ctx.save();
          ctx.translate(x + (pi ? 22 : -30), b - 2);
          ctx.rotate(pi ? 0.22 : -0.2);
          ctx.fillStyle = hot ? 'rgba(58,34,26,0.95)' : 'rgba(96,74,50,0.92)';
          ctx.fillRect(-16, -52, 32, 52);
          ctx.fillStyle = hot ? 'rgba(255,120,60,0.22)' : 'rgba(210,180,130,0.18)';
          ctx.fillRect(-16, -52, 32, 4);
          ctx.restore();
        }
        if (storyArt('rubble')) {
          for (var rj = 0; rj < 5; rj++) storyDraw(ctx, 'rubble', x - 52 + rj * 22, b - 4 + (rj % 2) * 6, 26, { alpha: 0.9 });
        }
        if (hot) {
          ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.16 + 0.1 * Math.sin(G.tGlobal * 3);
          ctx.fillStyle = 'rgba(255,110,40,0.35)';
          ctx.beginPath(); ctx.ellipse(x, b - 46, 60, 62, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        }
        txt(ctx, hot ? '烧熔的铁皮' : '沙墙', x, b - eh - 16, ts(13), hot ? 'rgba(255,196,156,0.9)' : 'rgba(236,208,168,0.85)', { align: 'center', stroke: 'rgba(0,0,0,0.85)', strokeW: 3 });
        return true;
      }
      ctx.fillStyle = '#3a3020'; ctx.fillRect(x - 4, b - 110, 8, 110);
      ctx.fillStyle = '#4a3f2c'; ctx.fillRect(x - 4, b - 110, 54, 26);
      txt(ctx, ST && ST.scene === 'pocket' ? (storyStationId() === 'w1' || storyStationId() === 'map1' ? '← 下车' : '← 返回站区') : '回村 →', x + 20, b - 96, ts(13), '#ffe0a0', { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 3 });
      return true;
    }
    if (it.kind === 'npc') {
      var nd = (SD.npcs && SD.npcs[it.sid]) || null;
      var hideN = nd ? (storyZoneAlive(nd.zone) > 0) : false;   // 该区还有怪 → 蹲着躲
      var bob = hideN ? 0 : Math.sin(G.tGlobal * 1.8 + x) * 1.5;
      shadow(ctx, x, 46, 0.34, b);
      var artK = STORY_NPC_ART[it.sid];
      // w1 新素材是 16×16 方形 Q 版小人，按 74px 高画（老 NPC 是竖幅立绘，仍用 94）
      var npcH = it.sid.indexOf('w1_npc') === 0 ? 74 : 94;
      var drawH = hideN ? Math.round(npcH * 0.72) : npcH;
      if (artK && storyDraw(ctx, artK, x, b + bob, drawH, hideN ? { alpha: 0.78 } : null)) {
        // 脚下暖光圈，避免人物糊在背景里
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.16 + 0.05 * Math.sin(G.tGlobal * 2.4 + x);
        ctx.fillStyle = '#ffd6a0';
        ctx.beginPath(); ctx.ellipse(x, b - 2, npcH * 0.34, 10, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        if (hideN) txt(ctx, '…', x, b - drawH - 6, ts(14), 'rgba(220,220,220,0.6)', { align: 'center', shadow: false });
        else txt(ctx, it.name || '', x, b - npcH - 16, ts(14), '#f2e6cf', { align: 'center', stroke: 'rgba(0,0,0,0.85)', strokeW: 4 });
        return true;
      }
      var C = (nd && nd.color) || STORY_NPC_COL[it.sid] || { robe: '#445', trim: '#ccd', skin: '#dcbf9f', hair: '#222' };
      // 长袍
      ctx.fillStyle = C.robe; ctx.beginPath();
      ctx.moveTo(x - 20, b); ctx.lineTo(x - 13, b - 62 + bob); ctx.lineTo(x + 13, b - 62 + bob); ctx.lineTo(x + 20, b); ctx.closePath(); ctx.fill();
      ctx.fillStyle = C.trim; ctx.fillRect(x - 4, b - 62 + bob, 8, 40);
      // 头 + 发
      ctx.fillStyle = C.skin; ctx.beginPath(); ctx.arc(x, b - 74 + bob, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C.hair; ctx.beginPath(); ctx.arc(x, b - 78 + bob, 11, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      // 手杖 / 提灯
      ctx.fillStyle = '#6b5a3a'; ctx.fillRect(x + 22, b - 86 + bob, 3, 86);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255,200,120,' + (0.45 + 0.15 * Math.sin(G.tGlobal * 3 + x)) + ')';
      ctx.beginPath(); ctx.arc(x + 23, b - 90 + bob, 7, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      if (hideN) txt(ctx, '…', x, b - 82, ts(14), 'rgba(220,220,220,0.6)', { align: 'center', shadow: false });
      else txt(ctx, it.name || '', x, b - 108, ts(14), '#f2e6cf', { align: 'center', stroke: 'rgba(0,0,0,0.85)', strokeW: 4 });
      return true;
    }
    if (it.kind === 'lamps') {
      // 归潮图：AI 像素木柱铁牌（lamps_board.png），8 个灯位按面板内区比例排布
      var lx = x, lh = 178, lTop = b + 4 - lh;
      var im = storyArt('lampsBoard');
      if (im) {
        var lw = lh * im.width / im.height, lx0 = lx - lw / 2;
        storyDraw(ctx, 'lampsBoard', lx, b + 4, lh);
        // 牌内暗面：图上比例 x 0.21~0.80、y 0.26~0.70
        var px0 = lx0 + lw * 0.21, px1 = lx0 + lw * 0.80;
        var py0 = lTop + lh * 0.26, py1 = lTop + lh * 0.70;
        for (var i2 = 0; i2 < 8; i2++) {
          var col = i2 % 4, row = Math.floor(i2 / 4);
          var cx = px0 + (px1 - px0) * (col + 0.5) / 4;
          var cy = py0 + (py1 - py0) * (row + 0.5) / 2;
          var lit = ST && storySealDone(SD.stations[i2].id);
          ctx.fillStyle = lit ? '#ffd166' : 'rgba(12,20,26,0.85)';
          ctx.beginPath(); ctx.arc(cx, cy, 7, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = lit ? 'rgba(255,240,190,0.9)' : 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.6; ctx.stroke();
          if (lit) {
            ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.32 + 0.14 * Math.sin(G.tGlobal * 3 + i2);
            ctx.fillStyle = '#ffe9a0'; ctx.beginPath(); ctx.arc(cx, cy, 15, 0, Math.PI * 2); ctx.fill(); ctx.restore();
          }
        }
      } else {
        var ly = b - 150;
        ctx.fillStyle = '#2b2419'; ctx.fillRect(lx - 108, ly, 216, 96);
        ctx.strokeStyle = '#4a3f2c'; ctx.lineWidth = 3; ctx.strokeRect(lx - 108, ly, 216, 96);
      }
      txt(ctx, '归潮图　' + (ST ? ST.seals.length : 0) + ' / 8', lx, lTop - 22, ts(14), '#e8c48a', { align: 'center', stroke: 'rgba(0,0,0,0.85)', strokeW: 4 });
      return true;
    }
    if (it.kind === 'beacon') {
      // 塔身与灯室都在 props 里用素材画，这里只补状态文字
      var lx2 = x, bb = b;
      var locked = !ST || ST.seals.length < 8;
      txt(ctx, locked ? '灯罩锁着（' + (ST ? ST.seals.length : 0) + ' / 8）' : '灯罩已开', lx2, bb - 356, ts(13), locked ? 'rgba(200,210,225,0.75)' : '#ffd166', { align: 'center', stroke: 'rgba(0,0,0,0.75)', strokeW: 3 });
      return true;
    }
    return false;
  }

  // —— HUD / 对话 / 面板 ——
  // 底部左下：技能 / 大招 / 翻滚冷却 + 能量（故事模式原来没有，补回来）
  function storySkillBar(ctx) {
    var p = G.player; if (!p) return;
    var h = p.def, y = 566, size = 46, gap = 12, x0 = 22;
    var items = [
      { k: 'J', name: '普攻', cd: 0, max: 1, col: 'rgba(255,255,255,0.6)' },
      { k: 'K', name: h.skillName || '技能', cd: p.skillCd, max: Math.max(0.1, h.skillCd || 1), col: h.color },
      { k: 'L', name: h.ultName || '大招', cd: 0, max: 1, col: '#ffd166' },
      { k: 'S', name: '翻滚', cd: p.rollCd, max: Math.max(0.1, ROLL_CD || 1), col: '#9fe8ff' }
    ];
    for (var i = 0; i < items.length; i++) {
      var it = items[i], x = x0 + i * (size + gap);
      var ready = it.cd <= 0;
      roundRect(ctx, x, y, size, size, 10);
      ctx.fillStyle = 'rgba(8,10,18,0.86)'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = ready ? it.col : 'rgba(255,255,255,0.28)'; ctx.stroke();
      if (!ready) {
        // 冷却遮罩（从下往上退）
        var k = clamp(1 - it.cd / it.max, 0, 1);
        ctx.save(); roundRect(ctx, x, y, size, size, 10); ctx.clip();
        ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(x, y, size, size * (1 - k));
        ctx.restore();
        txt(ctx, it.cd.toFixed(1), x + size / 2, y + size / 2 + 6, ts(17), '#fff', { align: 'center', stroke: 'rgba(0,0,0,0.85)', strokeW: 3 });
      } else {
        txt(ctx, it.k, x + size / 2, y + size / 2 + 7, ts(19), '#fff', { align: 'center' });
      }
      txt(ctx, it.name, x + size / 2, y + size + 15, ts(11), ready ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.4)', { align: 'center', shadow: false });
    }
    // 大招能量
    var gx = x0 + 4 * (size + gap) + 4, gw = 108;
    txt(ctx, '能量', gx, y + 12, ts(12), 'rgba(255,255,255,0.72)', { shadow: false });
    roundRect(ctx, gx, y + 20, gw, 9, 4); ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fill();
    roundRect(ctx, gx + 1, y + 21, (gw - 2) * clamp(p.gauge / 100, 0, 1), 7, 3);
    ctx.fillStyle = p.gauge >= 100 ? '#ffd166' : h.color; ctx.fill();
    txt(ctx, p.gauge >= 100 ? '满' : Math.round(p.gauge) + '%', gx + gw + 8, y + 28, ts(12), p.gauge >= 100 ? '#ffd166' : 'rgba(255,255,255,0.85)', { shadow: false });
  }
  // 顶部中间：塔主血条（故事模式原来没有，补回来）
  function storyBossBar(ctx) {
    var b = G.boss; if (!b || !b.awake || b.dead) return;
    var bw = 600, bx = (W - bw) / 2, by = 30;
    txt(ctx, b.def.name, bx, by, ts(20), b.def.color, { stroke: 'rgba(0,0,0,0.85)', strokeW: 4 });
    txt(ctx, Math.ceil(b.hp) + ' / ' + b.maxHp, bx + bw, by, ts(13), 'rgba(255,255,255,0.92)', { align: 'right', weight: 'normal', stroke: 'rgba(0,0,0,0.85)', strokeW: 3 });
    roundRect(ctx, bx, by + 8, bw, 16, 8); ctx.fillStyle = 'rgba(0,0,0,0.66)'; ctx.fill();
    var k = clamp(b.hp / b.maxHp, 0, 1), segs = 4, sgap = 3;
    var innerW = bw - 4, segW = (innerW - sgap * (segs - 1)) / segs;
    var grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    grad.addColorStop(0, b.enraged ? '#ff5a3a' : b.def.color); grad.addColorStop(1, '#ffd166');
    ctx.save(); roundRect(ctx, bx + 2, by + 10, innerW, 12, 6); ctx.clip();
    for (var si = 0; si < segs; si++) {
      var sx0 = bx + 2 + si * (segW + sgap), sk = clamp(k * segs - si, 0, 1);
      if (sk > 0) { ctx.fillStyle = grad; ctx.fillRect(sx0, by + 10, segW * sk, 12); }
      if (si > 0) { ctx.fillStyle = 'rgba(0,0,0,0.92)'; ctx.fillRect(sx0 - sgap, by + 10, sgap, 12); }
    }
    ctx.restore();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.3)'; roundRect(ctx, bx, by + 8, bw, 16, 8); ctx.stroke();
    // 狂暴刻度（40%）
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillRect(bx + 2 + innerW * 0.4 - 1, by + 6, 2, 20);
    var mv = (typeof BOSS_SKILLS === 'object' && BOSS_SKILLS) ? BOSS_SKILLS[b.action] : null;
    var st = '', stc = '#ffb3a8';
    if (b.stunT > 0) { st = '被控制 ' + b.stunT.toFixed(1) + 's'; stc = '#9fd8ff'; }
    else if (b.state === 'recover') { st = '反击窗口 ' + b.recoverT.toFixed(1) + 's'; stc = '#ffe066'; }
    else if (mv && (b.state === 'windup' || b.state === 'cast')) { st = (mv.name || '').replace('!', '') + (b.state === 'windup' ? ' · 即将出手' : ' · 出招中'); stc = b.state === 'windup' ? '#ffe095' : '#ffc5ba'; }
    else if (b.enraged) { st = '狂暴 · 当心地面裂隙'; stc = '#ff9a7a'; }
    if (st) txt(ctx, st, W / 2, by + 46, ts(15), stc, { align: 'center', stroke: 'rgba(0,0,0,0.8)', strokeW: 3 });
  }
  function drawStoryHUD(ctx) {
    var p = G.player; if (!p) return;
    // 顶部压暗：让心/灯油/余烬币在明亮背景上也看得清
    var gTop = ctx.createLinearGradient(0, 0, 0, 132);
    gTop.addColorStop(0, 'rgba(6,8,12,0.55)');
    gTop.addColorStop(0.62, 'rgba(6,8,12,0.22)');
    gTop.addColorStop(1, 'rgba(6,8,12,0)');
    ctx.fillStyle = gTop; ctx.fillRect(0, 0, W, 132);
    // 心（生命）
    for (var i = 0; i < p.maxHp; i++) {
      var filled = i < p.hp, hx = 28 + i * 26, hy = 40;
      ctx.fillStyle = filled ? '#ff6b8a' : 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.moveTo(hx, hy + 6); ctx.lineTo(hx - 9, hy - 3); ctx.lineTo(hx - 3, hy - 11);
      ctx.lineTo(hx, hy - 6); ctx.lineTo(hx + 3, hy - 11); ctx.lineTo(hx + 9, hy - 3); ctx.closePath(); ctx.fill();
    }
    // 灯油
    txt(ctx, '小灯油 ' + ST.oilS + ' / 2（Q）', 24, 78, ts(14), '#ffd166', { shadow: false, weight: 'bold', stroke: 'rgba(0,0,0,0.85)', strokeW: 3.5 });
    txt(ctx, '大灯油 ' + ST.oilB + ' / 2（F）', 24, 102, ts(14), '#ff9fbe', { shadow: false, weight: 'bold', stroke: 'rgba(0,0,0,0.85)', strokeW: 3.5 });
    // 余烬币
    if (!storyDraw(ctx, 'coin', W - 132, 58, 26)) {
      ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.arc(W - 132, 44, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#b07a10'; ctx.beginPath(); ctx.arc(W - 132, 44, 5.5, 0, Math.PI * 2); ctx.fill();
    }
    txt(ctx, '× ' + ST.coins, W - 112, 51, ts(17), '#ffe9a0', { shadow: false });
    // 场景 + 塔印
    txt(ctx, storySceneLabel(ST.scene) + '　塔印 ' + ST.seals.length + ' / 8', W - 28, 82, ts(14), 'rgba(255,255,255,0.92)', { align: 'right', shadow: false, weight: 'bold', stroke: 'rgba(0,0,0,0.8)', strokeW: 3 });
    // 委托提示
    if (ST.scene !== 'village') {
      var sdH = ST.scene === 'pocket' ? storyStation() : (SD[ST.scene] || SD.w1), MH = sdH.mech || {}, TH = sdH.terminal || {};
      if (ST.quests[TH.questId || 'q_wind'] === 'active') txt(ctx, '委托：' + (TH.questName || '站灵委托') + '（' + (MH.name || '机关') + ' ' + storyMechCount(storyStationId()) + ' / ' + storyMechTotal(storyStationId()) + '）', W - 28, 106, ts(13), 'rgba(255,226,160,0.95)', { align: 'right', shadow: false, weight: 'bold', stroke: 'rgba(0,0,0,0.8)', strokeW: 3 });
    }
    // 互动提示（对话 / 面板打开时不画）
    if (ST.prompt && !ST.dlg && !ST.panel) {
      var label = ST.prompt;
      ctx.font = '600 ' + ts(16) + 'px ' + FONT;
      var wid = ctx.measureText(label).width + 44;
      roundRect(ctx, W / 2 - wid / 2, 606, wid, 34, 10);
      ctx.fillStyle = 'rgba(8,10,16,0.82)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,220,150,0.7)'; ctx.lineWidth = 2; ctx.stroke();
      txt(ctx, label, W / 2, 630, ts(16), '#ffe9a0', { align: 'center', shadow: false });
    }
    if (ST.toast && ST.toastT > 0) {
      ctx.save(); ctx.globalAlpha = Math.min(1, ST.toastT * 1.6);
      txt(ctx, ST.toast, W / 2, 508, ts(15), '#9fe8ff', { align: 'center', stroke: 'rgba(0,0,0,0.7)', strokeW: 4 });
      ctx.restore();
    }
    if (G.touch) {
      drawTouchControls(ctx);
      // 暂停按钮
      ctx.beginPath(); ctx.arc(1228, 124, 24, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(8,12,22,0.7)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2; ctx.stroke();
      txt(ctx, 'Ⅱ', 1228, 131, 18, '#fff', { align: 'center', shadow: false });
      hotspot('s_pause', 1204, 100, 48, 48);
      return;
    }
    var uiOpen = !!(ST.dlg || ST.panel);
    if (!uiOpen) storySkillBar(ctx);
    storyBossBar(ctx);
    if (!uiOpen) {
      var gBot = ctx.createLinearGradient(0, 676, 0, 720);
      gBot.addColorStop(0, 'rgba(6,8,12,0)');
      gBot.addColorStop(1, 'rgba(6,8,12,0.62)');
      ctx.fillStyle = gBot; ctx.fillRect(0, 676, W, 44);
      txt(ctx, 'A/D 移动 · Shift 冲刺 · W 跳 · S 翻滚 · J 攻 · K 技 · L 大 · E 互动 · Q/F 灯油 · P 暂停', W / 2, 700, ts(13), 'rgba(255,255,255,0.82)', { align: 'center', shadow: false, weight: 'normal' });
    }
  }
  function drawDialogue(ctx) {
    var d = ST.dlg; if (!d) return;
    var line = d.lines[d.i] || { who: '', text: '' };
    var shown = line.text.slice(0, Math.floor(d.ch));
    var lnW = W - 140;
    ctx.font = '400 ' + ts(17) + 'px ' + FONT;
    var lines = wrapNote(ctx, shown, lnW, ts(17));
    var px = 40, pw = W - 80;
    var ph = Math.max(112, 96 + lines.length * (ts(17) + 10));
    var py = 700 - ph;
    roundRect(ctx, px, py, pw, ph, 14);
    ctx.fillStyle = 'rgba(8,10,16,0.92)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,220,150,0.55)'; ctx.lineWidth = 2; ctx.stroke();
    if (line.who) {
      ctx.font = '700 ' + ts(16) + 'px ' + FONT;
      var nw = ctx.measureText(line.who).width + 28;
      roundRect(ctx, px + 22, py - 16, nw, 30, 8);
      ctx.fillStyle = 'rgba(255,220,150,0.18)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,220,150,0.7)'; ctx.lineWidth = 1.5; ctx.stroke();
      txt(ctx, line.who, px + 36, py + 5, ts(16), '#ffe9a0', { shadow: false });
    }
    ctx.font = '400 ' + ts(17) + 'px ' + FONT;
    ctx.fillStyle = 'rgba(255,255,255,0.94)'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    var dy = py + 42;
    for (var i = 0; i < lines.length; i++) { ctx.fillText(lines[i], px + 30, dy + i * (ts(17) + 10)); }
    txt(ctx, G.touch ? '点屏幕继续 ▸' : 'E / 回车 / 点击　继续 ▸', px + pw - 26, py + ph - 20, ts(13), 'rgba(255,255,255,0.5)', { align: 'right', shadow: false, weight: 'normal' });
    hotspot('s_talk', px, py - 20, pw, ph + 30);
  }
  function drawStoryPanel(ctx) {
    var p = ST.panel; if (!p) return;
    ctx.fillStyle = 'rgba(4,6,10,0.74)'; ctx.fillRect(0, 0, W, H);
    var pw = 900, ph = 600, px = (W - pw) / 2, py = (H - ph) / 2;
    roundRect(ctx, px, py, pw, ph, 18);
    ctx.fillStyle = 'rgba(10,13,20,0.96)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,220,150,0.55)'; ctx.lineWidth = 2; ctx.stroke();
    var title = p.type === 'terminal' ? '旧 终 端' : (p.type === 'shop' ? '阿 满 的 货 摊' : (p.type === 'codex' ? '小 图 的 图 鉴' : (p.type === 'lamps' ? '归 潮 图' : (p.type === 'charms' ? '护 符' : '暂 停'))));
    txt(ctx, title, px + 34, py + 46, ts(24), '#ffe9a0', { shadow: false });
    txt(ctx, '余烬币 ' + ST.coins, px + pw - 34, py + 46, ts(15), '#ffd166', { align: 'right', shadow: false, weight: 'normal' });
    if (p.type === 'codex' && p.view >= 0) {
      var r = SD.records[p.view];
      txt(ctx, r.title || '', px + 34, py + 96, ts(19), '#ffd166', { shadow: false });
      var body = (r.text || '').split('\n');
      var yy = py + 140;
      for (var i = 0; i < body.length; i++) {
        var wl = wrapNote(ctx, body[i], pw - 90, ts(16));
        for (var j = 0; j < wl.length; j++) { txt(ctx, wl[j], px + 34, yy, ts(16), 'rgba(255,255,255,0.9)', { shadow: false, weight: 'normal' }); yy += 26; }
        yy += 12;
      }
      txt(ctx, G.touch ? '点屏幕返回' : 'E / 回车 返回列表', px + pw - 34, py + ph - 26, ts(13), 'rgba(255,255,255,0.5)', { align: 'right', shadow: false, weight: 'normal' });
      hotspot('s_talk', px, py, pw, ph);
      return;
    }
    var rowH = 46, y0 = py + 84, firstRow = Math.max(0, p.sel - 8), maxRows = Math.min(p.rows.length - firstRow, 9);
    for (var k = 0; k < maxRows; k++) {
      var rowIndex = firstRow + k, row = p.rows[rowIndex], sel = rowIndex === p.sel;
      var ry = y0 + k * rowH;
      roundRect(ctx, px + 24, ry, pw - 48, rowH - 8, 8);
      ctx.fillStyle = sel ? 'rgba(255,220,150,0.16)' : (row.disabled ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.05)');
      ctx.fill();
      ctx.strokeStyle = sel ? 'rgba(255,220,150,0.7)' : 'rgba(255,255,255,0.08)'; ctx.lineWidth = sel ? 2 : 1; ctx.stroke();
      txt(ctx, row.label, px + 40, ry + 22, ts(15), row.color || (row.disabled ? 'rgba(255,255,255,0.35)' : '#fff'), { shadow: false });
      if (row.note) txt(ctx, row.note, px + pw - 40, ry + 22, ts(12), 'rgba(255,255,255,0.5)', { align: 'right', shadow: false, weight: 'normal' });
      hotspot('s_p' + rowIndex, px + 24, ry, pw - 48, rowH - 8);
    }
    txt(ctx, G.touch ? '点条目选择 · 点空白关闭' : '↑ ↓ 选择　E / 回车 确认　Esc 关闭', px + pw / 2, py + ph - 22, ts(13), 'rgba(255,255,255,0.5)', { align: 'center', shadow: false, weight: 'normal' });
    hotspot('s_close', px + 170, py + ph - 44, pw - 340, 44);
    if (p.rows.length > 9) {
      txt(ctx, '上一页', px + 68, py + ph - 22, ts(14), '#ffd166', { align: 'center', shadow: false });
      txt(ctx, '下一页', px + pw - 68, py + ph - 22, ts(14), '#ffd166', { align: 'center', shadow: false });
      hotspot('s_prevPage', px + 12, py + ph - 46, 130, 42); hotspot('s_nextPage', px + pw - 142, py + ph - 46, 130, 42);
    }
  }

  // 故事层动作入口（由 doAction 转发：所有热点 id 以 s_ 开头）
  function storyAction(id) {
    var a = id;
    if (!ST) return;
    if ((a === 'prevPage' || a === 'nextPage') && ST.panel) { var offset = a === 'nextPage' ? 9 : -9; ST.panel.sel = clamp(ST.panel.sel + offset, 0, ST.panel.rows.length - 1); sfx('coin'); return; }
    if (a.indexOf('p') === 0 && a.length > 1) { storyPanelChoose(parseInt(a.slice(1), 10)); return; }
    if (a.indexOf('h') === 0 && a.length > 1) {
      var idx = parseInt(a.slice(1), 10);
      if (ST.ui === 'hero') { storyPickHero(idx); return; }
    }
    if (a === 'new') { storyNewGame(); return; }
    if (a === 'cont') { if (ST.hasSave) storyContinue(); return; }
    if (a === 'go') { if (ST.ui === 'hero') storyConfirmHero(); return; }
    if (a === 'talk') { if (ST.dlg) storyAdvance(); return; }
    if (a === 'close') { storyClosePanel(); return; }
    if (a === 'pause') { openPanel('pause'); return; }
  }

  // 故事层需要的小接口（给 window.__story 调试用）
  function storyDebug() {
    return {
      state: ST,
      panel: ST ? (ST.panel ? ST.panel.type : null) : null,
      dlg: ST && ST.dlg ? ST.dlg.lines[ST.dlg.i].text : null,
      enter: function (id) { storyEnterStation(id || 'w1'); }, village: storyEnterVillage, interact: doInteract,
      scene: function () { return ST ? ST.scene : null; },
      coins: function (v) { if (ST && v != null) { ST.coins = v; storySaveData(); } return ST ? ST.coins : null; },
      hurt: function (n) { if (G.player) hitPlayer(n == null ? 1 : n, G.player.x + 40, 'v'); },
      kill: function () { if (G.player) { G.player.hp = 0; G.player.dead = true; G.state = 'dying'; } },
      target: function () { var it = storyTarget(); return it ? (it.kind + ':' + it.sid) : null; },
      pos: function (nx) {
        if (!G.player) return null;
        if (nx != null) { G.player.x = nx; G.player.y = groundYAt(nx); G.player.groundY = G.player.y; G.player.vy = 0; }
        return { x: Math.round(G.player.x), y: Math.round(G.player.y), gy: Math.round(groundYAt(G.player.x)), zone: zoneAt(G.player.x), worldW: WORLD_W };
      },
      dbgNpc: function (sid) {
        var d = SD.npcs && SD.npcs[sid];
        if (!d) return 'no-def';
        return { hide: !!(d.talkHide && SD.talk[d.talkHide]), done: !!(d.talkDone && SD.talk[d.talkDone]), idle: !!(d.talkIdle && SD.talk[d.talkIdle]), zone: d.zone };
      },
      clearMobs: function () { for (var i = 0; i < G.mobs.length; i++) G.mobs[i].dead = true; G.mobs.length = G.mobs.length || 0; return G.mobs.length; },
      heal: function () { if (G.player) { G.player.hp = G.player.maxHp; G.player.dead = false; } return G.player ? G.player.hp : 0; },
      seal: function (id) { if (ST) storyGrantSeal(id || ST.scene); },
      mech: function (id) { if (ST) { var m = storyMechCfg(id || storyStationId()); for (var i = 0; i < (m.nodes || []).length; i++) ST.flags[m.nodes[i]] = 1; ST.flags['pocketOpen_' + (id || storyStationId())] = 1; ST.flags['mechDone_' + (id || storyStationId())] = 1; storySaveData(); } }
    };
  }
  try { window.__story = storyDebug; } catch (eSD) { }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

