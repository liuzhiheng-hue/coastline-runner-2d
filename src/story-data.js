/* 《归潮：海岸余烬》剧情数据层（纯数据，无逻辑）
 * 断潮纪元 27 年，大退潮后海床露出，九座潮汐站组成「潮汐环」，锁着海底的「白潮」。
 * 本文件只放：场景、NPC、对话、任务、商店、宝箱、机制、护符、遗物、记录。
 * 逻辑全部在 src/adventure.js 的故事模块里（doInteract / updateStory / renderStory）。
 */
window.__STORY__ = {
  meta: {
    title: '归 潮',
    sub: '海 岸 余 烬',
    tag: '断潮纪元 27 年 · 八站归潮之旅',
    ver: '八站篇'
  },
  // 开局五选一（沿用现有英雄解锁状态：赤霄 / 凛晶 / 夜织 / 量子·跃 / 雷戈）
  startHeroes: ['chixiao', 'linjing', 'yezhi', 'liangzi', 'leige'],
  // 八站顺序与章节（按 0 / 3 / 6 枚塔印解锁）
  stations: [
    { id: 'w1', name: '风蚀站', boss: '沙暴巨蝎·锈钳', chapter: 1, seal: '风蚀之印', open: true },
    { id: 'map1', name: '沸潮站', boss: '熔岩巨灵', chapter: 1, seal: '沸潮之印', open: true },
    { id: 'map2', name: '悬潮站', boss: '虚空吞噬者', chapter: 1, seal: '悬潮之印', open: true },
    { id: 'w2', name: '炉心站', boss: '熔炉泰坦·炉心', chapter: 2, seal: '炉心之印', open: true },
    { id: 'w3', name: '育潮站', boss: '毒沼蟾王·孢母', chapter: 2, seal: '育潮之印', open: true },
    { id: 'w4', name: '凝潮站', boss: '霜核巨像·凛冬', chapter: 2, seal: '凝潮之印', open: true },
    { id: 'w5', name: '沉城站', boss: '沙海巨虫·噬沙', chapter: 3, seal: '沉城之印', open: true },
    { id: 'w6', name: '暗潮站', boss: '地铁蛛后·轨蛛', chapter: 3, seal: '暗潮之印', open: true }
  ],

  // ==================== 归潮村（map3 城郊残村断桥改造）====================
  village: {
    id: 'village',
    mapKey: 'maps/map3_ruin_village_px.webp',
    name: '归潮村',
    sub: '断桥下的最后一盏灯',
    accent: '#e8c48a',
    theme: 'village',
    pstyle: 'wood',
    gstyle: 'grass',
    weather: { type: 'none', name: '', wind: 24, dark: 0 },
    tint: ['rgba(44,34,22,0.44)', 'rgba(74,54,32,0.12)', 'rgba(16,12,8,0.5)'],
    fog: 'rgba(126,102,68,0.16)',
    spawnX: 170,
    zones: [
      { name: '村口土路', sub: '盐风里的第一盏门灯', x0: 0, x1: 400 },
      { name: '晒网场', sub: '阿满的货摊', x0: 400, x1: 800 },
      { name: '断桥桥头', sub: '归潮图挂在桥墩上', x0: 800, x1: 1200 },
      { name: '村屋歇脚', sub: '阿铁的锤子还没响', x0: 1200, x1: 1500 },
      { name: '雷云桥下', sub: '桥板下压着旧年的浪线', x0: 1500, x1: 1800 },
      { name: '村尾灯塔', sub: '八盏灯都亮的那晚', x0: 1800, x1: 2900 }
    ],
    platforms: [
      { x: 120, y: 462, w: 110 }, { x: 250, y: 402, w: 100 }, { x: 490, y: 456, w: 110 },
      { x: 620, y: 390, w: 110 }, { x: 640, y: 320, w: 80 }, { x: 900, y: 448, w: 100 },
      { x: 1010, y: 390, w: 120 }, { x: 1130, y: 320, w: 90 }, { x: 1250, y: 455, w: 110 },
      { x: 1330, y: 385, w: 110 }, { x: 1610, y: 440, w: 100 }, { x: 1700, y: 370, w: 90 }
    ],
    objects: [
      { kind: 'npc', sid: 'npc_cenbo', x: 300, y: null, name: '岑伯' },
      { kind: 'npc', sid: 'npc_aman', x: 560, y: null, name: '阿满' },
      { kind: 'npc', sid: 'npc_xiaotu', x: 760, y: null, name: '小图' },
      { kind: 'npc', sid: 'npc_atie', x: 1000, y: null, name: '阿铁' },
      { kind: 'lamps', sid: 'lampmap', x: 1340, y: null, name: '归潮图' },
      { kind: 'beacon', sid: 'beacon', x: 2200, y: null, name: '村尾灯塔' },
      { kind: 'crate', x: 420, y: null }, { kind: 'barrel', x: 620, y: null }
    ],
    props: ['village']
  },

  // ==================== 第一章 · 风蚀站（w1 改造）====================
  w1: {
  "id": "w1",
  "mapKey": "maps/w1_highway.webp",
  "name": "风蚀站",
  "sub": "废土公路 · 锈蚀黄昏",
  "accent": "#ff9a3d",
  "theme": "highway",
  "pstyle": "slab",
  "gstyle": "asphalt",
  "boss": "scorpion",
  "bossName": "沙暴巨蝎·锈钳",
  "seal": "风蚀之印",
  "mech": {
    "name": "风向标",
    "nodes": [
      "w1_vane1",
      "w1_vane2",
      "w1_vane3"
    ],
    "talk": "w1_vane",
    "unlockText": [
      "三座风向标同时转起来，风从公路那头灌进来。",
      "沙面被吹开一线，废车大巴的车厢门露了出来。"
    ],
    "banner": [
      "风 起 沙 退",
      "废车大巴的车厢门露出来了"
    ]
  },
  "terminal": {
    "name": "风蚀站 · 旧终端",
    "status": "塔主：锈钳（侵蚀度 87%）",
    "questId": "q_wind",
    "questName": "让风再转起来",
    "questHint": "把三座风向标掰回风口",
    "accept": "w1_quest_accept",
    "done": "w1_quest_done",
    "doneNote": "风已经转起来了",
    "progressNote": "先把三座风向标掰正"
  },
  "campTalk": "w1_camp",
  "exitLocked": "w1_exit_locked",
  "purify": "w1_purify",
  "pocketLocked": "w1_pocket_blocked",
  "shortcutTalk": "w1_vane",
  "campX": 1290,
  "pocketReturnX": 1500,
  "exitX": 3590,
  "bossX": 3700,
  "bossAw": 2600,
  "weather": {
    "type": "none",
    "name": "",
    "wind": 60,
    "dark": 0
  },
  "tint": [
    "rgba(52,36,18,0.5)",
    "rgba(92,58,28,0.14)",
    "rgba(24,13,7,0.58)"
  ],
  "fog": "rgba(150,100,60,0.25)",
  "bgLayers": {
    "on": 1,
    "far": 0.12,
    "midPar": 0.5,
    "nearPar": 0.72,
    "mid": [],
    "near": []
  },
  "spawnX": 190,
  "zones": [
    {
      "name": "入口公路",
      "sub": "风把路牌吹成了斜的",
      "x0": 0,
      "x1": 400
    },
    {
      "name": "废车坟场",
      "sub": "铁皮上落满了沙",
      "x0": 400,
      "x1": 800
    },
    {
      "name": "断桥峡谷",
      "sub": "桥面断了一半",
      "x0": 800,
      "x1": 1200
    },
    {
      "name": "前哨营地",
      "sub": "还有人在这里留了火",
      "x0": 1200,
      "x1": 1500
    },
    {
      "name": "沙丘斜坡带",
      "sub": "沙丘是新长的，老图上没有它",
      "x0": 1500,
      "x1": 2300
    },
    {
      "name": "沙暴前线",
      "sub": "站主的呼吸越来越近",
      "x0": 2300,
      "x1": 2600
    },
    {
      "name": "巨蝎巢穴",
      "sub": "锈钳盘在塔基上",
      "x0": 2600,
      "x1": 3700
    }
  ],
  "terrain": [
    {
      "x0": 1620,
      "y0": 505,
      "x1": 1820,
      "y1": 470
    },
    {
      "x0": 1820,
      "y0": 470,
      "x1": 1980,
      "y1": 470
    },
    {
      "x0": 1980,
      "y0": 470,
      "x1": 2100,
      "y1": 505
    }
  ],
  "platforms": [
    {
      "x": 80,
      "y": 470,
      "w": 170
    },
    {
      "x": 270,
      "y": 420,
      "w": 120
    },
    {
      "x": 480,
      "y": 468,
      "w": 170
    },
    {
      "x": 560,
      "y": 396,
      "w": 110
    },
    {
      "x": 640,
      "y": 330,
      "w": 90
    },
    {
      "x": 880,
      "y": 456,
      "w": 160
    },
    {
      "x": 960,
      "y": 384,
      "w": 110
    },
    {
      "x": 1050,
      "y": 316,
      "w": 90
    },
    {
      "x": 1210,
      "y": 462,
      "w": 150
    },
    {
      "x": 1360,
      "y": 400,
      "w": 130
    },
    {
      "x": 1560,
      "y": 452,
      "w": 120
    },
    {
      "x": 1860,
      "y": 402,
      "w": 100
    },
    {
      "x": 2060,
      "y": 430,
      "w": 110
    },
    {
      "x": 2400,
      "y": 446,
      "w": 140
    },
    {
      "x": 2500,
      "y": 376,
      "w": 90
    }
  ],
  "objects": [
    {
      "kind": "terminal",
      "sid": "w1_terminal",
      "x": 150,
      "y": null,
      "name": "旧终端"
    },
    {
      "kind": "chest",
      "sid": "w1_A",
      "x": 520,
      "y": 468,
      "tag": "A 箱"
    },
    {
      "kind": "vane",
      "sid": "w1_vane1",
      "x": 618,
      "y": 468,
      "name": "风向标 1"
    },
    {
      "kind": "lore",
      "sid": "w1_lore1",
      "x": 470,
      "y": null,
      "name": "加油站价牌"
    },
    {
      "kind": "lore",
      "sid": "w1_lore2",
      "x": 760,
      "y": null,
      "name": "翻倒轿车的后备箱"
    },
    {
      "kind": "gate",
      "x": 900,
      "y": 384,
      "h": 92
    },
    {
      "kind": "vane",
      "sid": "w1_vane2",
      "x": 990,
      "y": 384,
      "name": "风向标 2"
    },
    {
      "kind": "chest",
      "sid": "w1_B",
      "x": 1080,
      "y": 316,
      "tag": "B 箱",
      "hi": 1
    },
    {
      "kind": "campfire",
      "sid": "w1_camp",
      "x": 1300,
      "y": 462,
      "name": "营火"
    },
    {
      "kind": "chest",
      "sid": "w1_supply",
      "x": 1380,
      "y": 462,
      "tag": "补给箱"
    },
    {
      "kind": "questbox",
      "sid": "w1_questbox",
      "x": 1420,
      "y": null,
      "name": "货堆"
    },
    {
      "kind": "pocket",
      "sid": "w1_pocket",
      "x": 2330,
      "y": null,
      "name": "废车大巴车厢"
    },
    {
      "kind": "vane",
      "sid": "w1_vane3",
      "x": 2440,
      "y": 446,
      "name": "风向标 3"
    },
    {
      "kind": "lever",
      "sid": "w1_shortcut",
      "x": 2580,
      "y": null,
      "gate": 0
    },
    {
      "kind": "exit",
      "sid": "w1_exit",
      "x": 3590,
      "y": null,
      "name": "回村的路"
    },
    {
      "kind": "npc",
      "sid": "w1_npc1",
      "x": 250,
      "y": null,
      "name": "柳青"
    },
    {
      "kind": "npc",
      "sid": "w1_npc2",
      "x": 690,
      "y": null,
      "name": "周阿婆"
    },
    {
      "kind": "npc",
      "sid": "w1_npc3",
      "x": 1120,
      "y": null,
      "name": "阿海"
    },
    {
      "kind": "npc",
      "sid": "w1_npc4",
      "x": 1245,
      "y": null,
      "name": "沈棠"
    },
    {
      "kind": "npc",
      "sid": "w1_npc5",
      "x": 1900,
      "y": 470,
      "name": "墨青"
    },
    {
      "kind": "npc",
      "sid": "w1_npc6",
      "x": 2480,
      "y": null,
      "name": "何九"
    },
    {
      "kind": "guardian",
      "sid": "w1_guardian",
      "x": 3350,
      "y": null,
      "name": "断桥风鸢·断线"
    }
  ],
  "mobs": [
    {
      "kind": "hyena",
      "x": 470
    },
    {
      "kind": "hyena",
      "x": 545
    },
    {
      "kind": "drone",
      "x": 640
    },
    {
      "kind": "hyena",
      "x": 870
    },
    {
      "kind": "hyena",
      "x": 950
    },
    {
      "kind": "golem",
      "x": 1040
    },
    {
      "kind": "hyena",
      "x": 1560
    },
    {
      "kind": "drone",
      "x": 2240
    },
    {
      "kind": "hyena",
      "x": 2380,
      "elite": true,
      "name": "迅捷沙豺",
      "affix": "swift"
    },
    {
      "kind": "golem",
      "x": 2480
    },
    {
      "kind": "drone",
      "x": 2555
    },
    {
      "kind": "mob_01_shazhongmaishao",
      "x": 1790
    },
    {
      "kind": "mob_09_gunxiuqiu",
      "x": 2160
    }
  ],
  "pocket": {
    "name": "废车大巴 · 车厢",
    "sub": "沙从窗缝里漏进来",
    "spawnX": 240,
    "minX": 40,
    "maxX": 780,
    "platforms": [
      {
        "x": 60,
        "y": 470,
        "w": 720
      }
    ],
    "objects": [
      {
        "kind": "chest",
        "sid": "w1_C",
        "x": 560,
        "y": 470,
        "tag": "C 箱"
      },
      {
        "kind": "lore",
        "sid": "w1_c1",
        "x": 680,
        "y": 470,
        "name": "车厢里的字"
      },
      {
        "kind": "exit",
        "sid": "w1_pocket_exit",
        "x": 110,
        "y": 470,
        "name": "下车"
      }
    ]
  }
},
  // ==================== 第一章 · 沸潮站（map1 坍塌都市主干道改造）====================
  map1: {
  "id": "map1",
  "mapKey": "maps/map1_ruin_city_px.webp",
  "name": "沸潮站",
  "sub": "坍塌大道 · 锅炉还在烧",
  "accent": "#ffb347",
  "theme": "ruincity",
  "pstyle": "concrete",
  "gstyle": "grass",
  "boss": "magma",
  "bossName": "熔岩巨灵",
  "seal": "沸潮之印",
  "mech": {
    "name": "泄压阀",
    "nodes": [
      "map1_v1",
      "map1_v2",
      "map1_v3"
    ],
    "talk": "map1_valve",
    "unlockText": [
      "三只泄压阀一起松开，管道里憋了三年的白汽轰地喷出来。",
      "地面被冲开一道缺口，管井侧室的铁门露了出来。"
    ],
    "banner": [
      "汽 退 井 开",
      "管井侧室的铁门露出来了"
    ]
  },
  "terminal": {
    "name": "沸潮站 · 旧终端",
    "status": "塔主：熔岩巨灵（侵蚀度 94%）",
    "questId": "q_boiler",
    "questName": "把汽放干净",
    "questHint": "松开三只泄压阀，别让锅炉再憋着",
    "accept": "map1_quest_accept",
    "done": "map1_quest_done",
    "doneNote": "汽已经放干净了",
    "progressNote": "先把三只泄压阀松开"
  },
  "campTalk": "map1_camp",
  "exitLocked": "map1_exit_locked",
  "purify": "map1_purify",
  "pocketLocked": "map1_pocket_blocked",
  "shortcutTalk": "map1_valve",
  "campX": 1250,
  "pocketReturnX": 1560,
  "exitX": 2600,
  "weather": {
    "type": "rain",
    "name": "细雨",
    "wind": 90,
    "dark": 0.14
  },
  "tint": [
    "rgba(30,40,62,0.46)",
    "rgba(60,84,110,0.12)",
    "rgba(10,14,24,0.54)"
  ],
  "fog": "rgba(70,95,140,0.22)",
  "spawnX": 190,
  "zones": [
    {
      "name": "入口街区",
      "sub": "积水里漂着半张站牌",
      "x0": 0,
      "x1": 400
    },
    {
      "name": "坍塌大道",
      "sub": "路灯杆被烧弯了",
      "x0": 400,
      "x1": 800
    },
    {
      "name": "残骸高架",
      "sub": "桥面塌了一半",
      "x0": 800,
      "x1": 1200
    },
    {
      "name": "补给站",
      "sub": "有人在这儿煮过面",
      "x0": 1200,
      "x1": 1500
    },
    {
      "name": "熔炉前街",
      "sub": "脚下的地面在发烫",
      "x0": 1500,
      "x1": 1800
    },
    {
      "name": "锅炉深处",
      "sub": "巨灵盘在炉心",
      "x0": 1800,
      "x1": 2900
    }
  ],
  "platforms": [
    {
      "x": 80,
      "y": 456,
      "w": 130
    },
    {
      "x": 200,
      "y": 386,
      "w": 110
    },
    {
      "x": 490,
      "y": 448,
      "w": 140
    },
    {
      "x": 600,
      "y": 372,
      "w": 120
    },
    {
      "x": 640,
      "y": 300,
      "w": 90
    },
    {
      "x": 900,
      "y": 452,
      "w": 120
    },
    {
      "x": 1010,
      "y": 384,
      "w": 140
    },
    {
      "x": 1150,
      "y": 320,
      "w": 100
    },
    {
      "x": 1210,
      "y": 448,
      "w": 120
    },
    {
      "x": 1360,
      "y": 372,
      "w": 100
    },
    {
      "x": 1600,
      "y": 434,
      "w": 130
    },
    {
      "x": 1700,
      "y": 352,
      "w": 90
    }
  ],
  "objects": [
    {
      "kind": "terminal",
      "sid": "map1_terminal",
      "x": 104,
      "y": null,
      "name": "旧终端"
    },
    {
      "kind": "chest",
      "sid": "map1_A",
      "x": 188,
      "y": 456,
      "tag": "A 箱"
    },
    {
      "kind": "valve",
      "sid": "map1_v1",
      "x": 250,
      "y": 386,
      "name": "泄压阀 1"
    },
    {
      "kind": "lore",
      "sid": "map1_lore1",
      "x": 460,
      "y": null,
      "name": "末班公交站牌"
    },
    {
      "kind": "lore",
      "sid": "map1_lore2",
      "x": 760,
      "y": null,
      "name": "熔化的消防栓"
    },
    {
      "kind": "gate",
      "x": 900,
      "y": 384,
      "h": 92
    },
    {
      "kind": "valve",
      "sid": "map1_v2",
      "x": 1060,
      "y": 384,
      "name": "泄压阀 2"
    },
    {
      "kind": "chest",
      "sid": "map1_B",
      "x": 1180,
      "y": 320,
      "tag": "B 箱",
      "hi": 1
    },
    {
      "kind": "campfire",
      "sid": "map1_camp",
      "x": 1250,
      "y": 448,
      "name": "营火"
    },
    {
      "kind": "chest",
      "sid": "map1_supply",
      "x": 1320,
      "y": 448,
      "tag": "补给箱"
    },
    {
      "kind": "pocket",
      "sid": "map1_pocket",
      "x": 1530,
      "y": null,
      "name": "地下管井侧室"
    },
    {
      "kind": "valve",
      "sid": "map1_v3",
      "x": 1710,
      "y": 352,
      "name": "泄压阀 3"
    },
    {
      "kind": "lever",
      "sid": "map1_shortcut",
      "x": 1628,
      "y": null,
      "gate": 0
    },
    {
      "kind": "exit",
      "sid": "map1_exit",
      "x": 2790,
      "y": null,
      "name": "回村的路"
    },
    {
      "kind": "guardian",
      "sid": "map1_guardian",
      "x": 2550,
      "y": null,
      "name": "汽爆兽·闷罐"
    }
  ],
  "mobs": [
    {
      "kind": "wolf",
      "x": 470
    },
    {
      "kind": "wolf",
      "x": 545
    },
    {
      "kind": "drone",
      "x": 640
    },
    {
      "kind": "wolf",
      "x": 870
    },
    {
      "kind": "wolf",
      "x": 950
    },
    {
      "kind": "golem",
      "x": 1040
    },
    {
      "kind": "wolf",
      "x": 1580,
      "elite": true,
      "name": "护盾铁狼",
      "affix": "shield"
    },
    {
      "kind": "golem",
      "x": 1680
    },
    {
      "kind": "drone",
      "x": 1755
    },
    {
      "kind": "mob_02_yuyaguanchong",
      "x": 680
    },
    {
      "kind": "mob_10_rongzha",
      "x": 1480
    }
  ],
  "pocket": {
    "name": "地下管井 · 侧室",
    "sub": "管壁上还在滴水",
    "spawnX": 240,
    "minX": 40,
    "maxX": 780,
    "platforms": [
      {
        "x": 60,
        "y": 470,
        "w": 720
      }
    ],
    "objects": [
      {
        "kind": "chest",
        "sid": "map1_C",
        "x": 560,
        "y": 470,
        "tag": "C 箱"
      },
      {
        "kind": "lore",
        "sid": "map1_c1",
        "x": 680,
        "y": 470,
        "name": "铁皮柜里的东西"
      },
      {
        "kind": "exit",
        "sid": "map1_pocket_exit",
        "x": 110,
        "y": 470,
        "name": "爬出管井"
      }
    ]
  }
},
  map2: {
  "id": "map2",
  "mapKey": "maps/map2_ruin_overpass_px.webp",
  "name": "悬潮站",
  "sub": "桥口栈道 · 校准两座重力锚",
  "accent": "#b98bff",
  "theme": "overpass",
  "pstyle": "bridge",
  "gstyle": "grass",
  "boss": "void",
  "bossName": "虚空吞噬者",
  "seal": "悬潮之印",
  "bossX": 3800,
  "bossAw": 2700,
  "spawnX": 190,
  "exitX": 3690,
  "campX": 1340,
  "pocketReturnX": 2210,
  "campTalk": "map2_camp",
  "exitLocked": "map2_exit_locked",
  "purify": "map2_purify",
  "pocketLocked": "map2_pocket_locked",
  "shortcutTalk": "map2_shortcut_talk",
  "mech": {
    "name": "重力锚",
    "nodes": [
      "map2_anchor1",
      "map2_anchor2"
    ],
    "talk": "map2_mech",
    "unlockText": [
      "桥墩值班室的门锁松开了，里面还留着一只旧箱子。"
    ],
    "banner": [
      "支 路 已 开",
      "桥墩值班室可以进入"
    ]
  },
  "terminal": {
    "name": "悬潮站 · 旧终端",
    "status": "塔主：虚空吞噬者",
    "questId": "q_map2",
    "questName": "校准两座重力锚",
    "questHint": "校准两座重力锚，报酬 40 余烬币",
    "accept": "map2_accept",
    "done": "map2_done",
    "doneNote": "站内机关已恢复",
    "progressNote": "校准两座重力锚"
  },
  "weather": {
    "type": "none",
    "name": "",
    "wind": 30,
    "dark": 0.08
  },
  "tint": [
    "rgba(12,18,30,0.24)",
    "rgba(20,30,40,0.08)",
    "rgba(4,8,12,0.36)"
  ],
  "fog": "rgba(70,90,110,0.12)",
  "bgLayers": {
    "on": 1,
    "far": 0.12,
    "mid": [],
    "near": []
  },
  "zones": [
    {
      "name": "桥口栈道",
      "sub": "校准两座重力锚",
      "x0": 0,
      "x1": 400
    },
    {
      "name": "倾斜桥面",
      "sub": "校准两座重力锚",
      "x0": 400,
      "x1": 850
    },
    {
      "name": "断索高台",
      "sub": "校准两座重力锚",
      "x0": 850,
      "x1": 1200
    },
    {
      "name": "桥墩营地",
      "sub": "在营火补充状态，终端可交付委托",
      "x0": 1200,
      "x1": 1550
    },
    {
      "name": "悬空匝道",
      "sub": "桥墩值班室",
      "x0": 1550,
      "x1": 2350
    },
    {
      "name": "失重前沿",
      "sub": "校准两座重力锚",
      "x0": 2350,
      "x1": 2700
    },
    {
      "name": "虚空塔台",
      "sub": "虚空吞噬者",
      "x0": 2700,
      "x1": 3800
    }
  ],
  "platforms": [
    {
      "x": 440,
      "y": 452,
      "w": 140
    },
    {
      "x": 860,
      "y": 450,
      "w": 140
    },
    {
      "x": 950,
      "y": 384,
      "w": 130
    },
    {
      "x": 1040,
      "y": 320,
      "w": 130
    },
    {
      "x": 1260,
      "y": 452,
      "w": 260
    },
    {
      "x": 1680,
      "y": 440,
      "w": 150
    },
    {
      "x": 1900,
      "y": 380,
      "w": 140
    },
    {
      "x": 2480,
      "y": 440,
      "w": 130
    }
  ],
  "objects": [
    {
      "kind": "terminal",
      "sid": "map2_terminal",
      "x": 150,
      "y": null,
      "name": "旧终端"
    },
    {
      "kind": "lore",
      "sid": "map2_lore1",
      "x": 390,
      "y": null,
      "name": "值班遗物"
    },
    {
      "kind": "chest",
      "sid": "map2_A",
      "x": 510,
      "y": 452,
      "tag": "A 箱"
    },
    {
      "kind": "lore",
      "sid": "map2_lore2",
      "x": 820,
      "y": null,
      "name": "站务记录"
    },
    {
      "kind": "chest",
      "sid": "map2_B",
      "x": 1100,
      "y": 320,
      "tag": "B 箱",
      "hi": 1
    },
    {
      "kind": "campfire",
      "sid": "map2_camp",
      "x": 1340,
      "y": 452,
      "name": "营火"
    },
    {
      "kind": "chest",
      "sid": "map2_supply",
      "x": 1450,
      "y": 452,
      "tag": "补给箱"
    },
    {
      "kind": "pocket",
      "sid": "map2_pocket",
      "x": 2140,
      "y": null,
      "name": "桥墩值班室"
    },
    {
      "kind": "lever",
      "sid": "map2_shortcut",
      "x": 2380,
      "y": null,
      "gate": 0
    },
    {
      "kind": "gate",
      "x": 2440,
      "y": 433,
      "h": 72
    },
    {
      "kind": "exit",
      "sid": "map2_exit",
      "x": 3690,
      "y": null,
      "name": "回村选下一站"
    },
    {
      "kind": "anchor",
      "sid": "map2_anchor1",
      "x": 690,
      "y": null,
      "name": "重力锚 1"
    },
    {
      "kind": "anchor",
      "sid": "map2_anchor2",
      "x": 2240,
      "y": null,
      "name": "重力锚 2"
    },
    {
      "kind": "guardian",
      "sid": "map2_guardian",
      "x": 3450,
      "y": null,
      "name": "浮空巨鳐·沉锚"
    }
  ],
  "mobs": [
    {
      "kind": "drone",
      "x": 470
    },
    {
      "kind": "wolf",
      "x": 560
    },
    {
      "kind": "cultist",
      "x": 750
    },
    {
      "kind": "drone",
      "x": 920
    },
    {
      "kind": "wolf",
      "x": 1060
    },
    {
      "kind": "cultist",
      "x": 1640
    },
    {
      "kind": "drone",
      "x": 1860
    },
    {
      "kind": "cultist",
      "x": 2480,
      "elite": true,
      "name": "迅捷浮士",
      "affix": "swift"
    },
    {
      "kind": "cultist",
      "x": 2570
    },
    {
      "kind": "drone",
      "x": 2645
    },
    {
      "kind": "mob_03_qingzhuifuti",
      "x": 1400
    },
    {
      "kind": "mob_11_lansuo",
      "x": 2020
    }
  ],
  "pocket": {
    "name": "桥墩值班室",
    "sub": "风速计的指针停在同一个刻度。值班人把每一次安全过桥的风都记在背面。",
    "spawnX": 240,
    "minX": 40,
    "maxX": 780,
    "platforms": [
      {
        "x": 60,
        "y": 470,
        "w": 720
      }
    ],
    "objects": [
      {
        "kind": "chest",
        "sid": "map2_C",
        "x": 560,
        "y": 470,
        "tag": "C 箱"
      },
      {
        "kind": "micro",
        "sid": "map2_c1",
        "x": 680,
        "y": 470,
        "name": "遗物旁的字迹"
      },
      {
        "kind": "exit",
        "sid": "map2_pocket_exit",
        "x": 110,
        "y": 470,
        "name": "回到主路"
      }
    ]
  }
},
  w2: {
  "id": "w2",
  "mapKey": "maps/w2_industrial.webp",
  "name": "炉心站",
  "sub": "厂区入口 · 打开两座冷却闸",
  "accent": "#ff6a3d",
  "theme": "industrial",
  "pstyle": "girder",
  "gstyle": "metal",
  "boss": "titan",
  "bossName": "熔炉泰坦·炉心",
  "seal": "炉心之印",
  "bossX": 3800,
  "bossAw": 2700,
  "spawnX": 190,
  "exitX": 3690,
  "campX": 1340,
  "pocketReturnX": 2210,
  "campTalk": "w2_camp",
  "exitLocked": "w2_exit_locked",
  "purify": "w2_purify",
  "pocketLocked": "w2_pocket_locked",
  "shortcutTalk": "w2_shortcut_talk",
  "mech": {
    "name": "冷却闸",
    "nodes": [
      "w2_gauge1",
      "w2_gauge2"
    ],
    "talk": "w2_mech",
    "unlockText": [
      "检修站值班室的门锁松开了，里面还留着一只旧箱子。"
    ],
    "banner": [
      "支 路 已 开",
      "检修站值班室可以进入"
    ]
  },
  "terminal": {
    "name": "炉心站 · 旧终端",
    "status": "塔主：熔炉泰坦·炉心",
    "questId": "q_w2",
    "questName": "打开两座冷却闸",
    "questHint": "打开两座冷却闸，报酬 40 余烬币",
    "accept": "w2_accept",
    "done": "w2_done",
    "doneNote": "站内机关已恢复",
    "progressNote": "打开两座冷却闸"
  },
  "weather": {
    "type": "none",
    "name": "",
    "wind": 30,
    "dark": 0.08
  },
  "tint": [
    "rgba(12,18,30,0.24)",
    "rgba(20,30,40,0.08)",
    "rgba(4,8,12,0.36)"
  ],
  "fog": "rgba(70,90,110,0.12)",
  "bgLayers": {
    "on": 1,
    "far": 0.12,
    "mid": [],
    "near": []
  },
  "zones": [
    {
      "name": "厂区入口",
      "sub": "打开两座冷却闸",
      "x0": 0,
      "x1": 400
    },
    {
      "name": "输送带遗址",
      "sub": "打开两座冷却闸",
      "x0": 400,
      "x1": 850
    },
    {
      "name": "高炉连廊",
      "sub": "打开两座冷却闸",
      "x0": 850,
      "x1": 1200
    },
    {
      "name": "检修营地",
      "sub": "在营火补充状态，终端可交付委托",
      "x0": 1200,
      "x1": 1550
    },
    {
      "name": "冷却水渠",
      "sub": "检修站值班室",
      "x0": 1550,
      "x1": 2350
    },
    {
      "name": "炉渣前沿",
      "sub": "打开两座冷却闸",
      "x0": 2350,
      "x1": 2700
    },
    {
      "name": "熔炉核心",
      "sub": "熔炉泰坦·炉心",
      "x0": 2700,
      "x1": 3800
    }
  ],
  "platforms": [
    {
      "x": 440,
      "y": 452,
      "w": 140
    },
    {
      "x": 860,
      "y": 450,
      "w": 140
    },
    {
      "x": 950,
      "y": 384,
      "w": 130
    },
    {
      "x": 1040,
      "y": 320,
      "w": 130
    },
    {
      "x": 1260,
      "y": 452,
      "w": 260
    },
    {
      "x": 1680,
      "y": 440,
      "w": 150
    },
    {
      "x": 1900,
      "y": 380,
      "w": 140
    },
    {
      "x": 2480,
      "y": 440,
      "w": 130
    }
  ],
  "objects": [
    {
      "kind": "terminal",
      "sid": "w2_terminal",
      "x": 150,
      "y": null,
      "name": "旧终端"
    },
    {
      "kind": "lore",
      "sid": "w2_lore1",
      "x": 390,
      "y": null,
      "name": "值班遗物"
    },
    {
      "kind": "chest",
      "sid": "w2_A",
      "x": 510,
      "y": 452,
      "tag": "A 箱"
    },
    {
      "kind": "lore",
      "sid": "w2_lore2",
      "x": 820,
      "y": null,
      "name": "站务记录"
    },
    {
      "kind": "chest",
      "sid": "w2_B",
      "x": 1100,
      "y": 320,
      "tag": "B 箱",
      "hi": 1
    },
    {
      "kind": "campfire",
      "sid": "w2_camp",
      "x": 1340,
      "y": 452,
      "name": "营火"
    },
    {
      "kind": "chest",
      "sid": "w2_supply",
      "x": 1450,
      "y": 452,
      "tag": "补给箱"
    },
    {
      "kind": "pocket",
      "sid": "w2_pocket",
      "x": 2140,
      "y": null,
      "name": "检修站值班室"
    },
    {
      "kind": "lever",
      "sid": "w2_shortcut",
      "x": 2380,
      "y": null,
      "gate": 0
    },
    {
      "kind": "gate",
      "x": 2440,
      "y": 433,
      "h": 72
    },
    {
      "kind": "exit",
      "sid": "w2_exit",
      "x": 3690,
      "y": null,
      "name": "回村选下一站"
    },
    {
      "kind": "gauge",
      "sid": "w2_gauge1",
      "x": 690,
      "y": null,
      "name": "冷却闸 1"
    },
    {
      "kind": "gauge",
      "sid": "w2_gauge2",
      "x": 2240,
      "y": null,
      "name": "冷却闸 2"
    }
  ],
  "mobs": [
    {
      "kind": "crab",
      "x": 470
    },
    {
      "kind": "drone",
      "x": 560
    },
    {
      "kind": "golem",
      "x": 750
    },
    {
      "kind": "crab",
      "x": 920
    },
    {
      "kind": "drone",
      "x": 1060
    },
    {
      "kind": "golem",
      "x": 1640
    },
    {
      "kind": "crab",
      "x": 1860
    },
    {
      "kind": "crab",
      "x": 2480,
      "elite": true,
      "name": "护盾爬行者",
      "affix": "shield"
    },
    {
      "kind": "golem",
      "x": 2570
    },
    {
      "kind": "crab",
      "x": 2645
    }
  ],
  "pocket": {
    "name": "检修站值班室",
    "sub": "饭盒盖里刻着夜班的名字，里面的米粒已经结成黑色的石头。",
    "spawnX": 240,
    "minX": 40,
    "maxX": 780,
    "platforms": [
      {
        "x": 60,
        "y": 470,
        "w": 720
      }
    ],
    "objects": [
      {
        "kind": "chest",
        "sid": "w2_C",
        "x": 560,
        "y": 470,
        "tag": "C 箱"
      },
      {
        "kind": "micro",
        "sid": "w2_c1",
        "x": 680,
        "y": 470,
        "name": "遗物旁的字迹"
      },
      {
        "kind": "exit",
        "sid": "w2_pocket_exit",
        "x": 110,
        "y": 470,
        "name": "回到主路"
      }
    ]
  }
},
  w3: {
  "id": "w3",
  "mapKey": "maps/w3_toxic.webp",
  "name": "育潮站",
  "sub": "湿地入口 · 封住三处菌眼",
  "accent": "#8fe04a",
  "theme": "toxic",
  "pstyle": "cap",
  "gstyle": "moss",
  "boss": "toad",
  "bossName": "毒沼蟾王·孢母",
  "seal": "育潮之印",
  "bossX": 3800,
  "bossAw": 2700,
  "spawnX": 190,
  "exitX": 3690,
  "campX": 1340,
  "pocketReturnX": 2210,
  "campTalk": "w3_camp",
  "exitLocked": "w3_exit_locked",
  "purify": "w3_purify",
  "pocketLocked": "w3_pocket_locked",
  "shortcutTalk": "w3_shortcut_talk",
  "mech": {
    "name": "菌眼",
    "nodes": [
      "w3_vent1",
      "w3_vent2",
      "w3_vent3"
    ],
    "talk": "w3_mech",
    "unlockText": [
      "半沉校车车厢的门锁松开了，里面还留着一只旧箱子。"
    ],
    "banner": [
      "支 路 已 开",
      "半沉校车车厢可以进入"
    ]
  },
  "terminal": {
    "name": "育潮站 · 旧终端",
    "status": "塔主：毒沼蟾王·孢母",
    "questId": "q_w3",
    "questName": "封住三处菌眼",
    "questHint": "封住三处菌眼，报酬 40 余烬币",
    "accept": "w3_accept",
    "done": "w3_done",
    "doneNote": "站内机关已恢复",
    "progressNote": "封住三处菌眼"
  },
  "weather": {
    "type": "rain",
    "name": "细雨",
    "wind": 30,
    "dark": 0.08
  },
  "tint": [
    "rgba(12,18,30,0.24)",
    "rgba(20,30,40,0.08)",
    "rgba(4,8,12,0.36)"
  ],
  "fog": "rgba(70,90,110,0.12)",
  "bgLayers": {
    "on": 1,
    "far": 0.12,
    "mid": [],
    "near": []
  },
  "zones": [
    {
      "name": "湿地入口",
      "sub": "封住三处菌眼",
      "x0": 0,
      "x1": 400
    },
    {
      "name": "菌毯街口",
      "sub": "封住三处菌眼",
      "x0": 400,
      "x1": 850
    },
    {
      "name": "校车坡道",
      "sub": "封住三处菌眼",
      "x0": 850,
      "x1": 1200
    },
    {
      "name": "净水营地",
      "sub": "在营火补充状态，终端可交付委托",
      "x0": 1200,
      "x1": 1550
    },
    {
      "name": "孢子花园",
      "sub": "半沉校车车厢",
      "x0": 1550,
      "x1": 2350
    },
    {
      "name": "菌潮前沿",
      "sub": "封住三处菌眼",
      "x0": 2350,
      "x1": 2700
    },
    {
      "name": "育潮母巢",
      "sub": "毒沼蟾王·孢母",
      "x0": 2700,
      "x1": 3800
    }
  ],
  "platforms": [
    {
      "x": 440,
      "y": 452,
      "w": 140
    },
    {
      "x": 860,
      "y": 450,
      "w": 140
    },
    {
      "x": 950,
      "y": 384,
      "w": 130
    },
    {
      "x": 1040,
      "y": 320,
      "w": 130
    },
    {
      "x": 1260,
      "y": 452,
      "w": 260
    },
    {
      "x": 1680,
      "y": 440,
      "w": 150
    },
    {
      "x": 1900,
      "y": 380,
      "w": 140
    },
    {
      "x": 2480,
      "y": 440,
      "w": 130
    }
  ],
  "objects": [
    {
      "kind": "terminal",
      "sid": "w3_terminal",
      "x": 150,
      "y": null,
      "name": "旧终端"
    },
    {
      "kind": "lore",
      "sid": "w3_lore1",
      "x": 390,
      "y": null,
      "name": "值班遗物"
    },
    {
      "kind": "chest",
      "sid": "w3_A",
      "x": 510,
      "y": 452,
      "tag": "A 箱"
    },
    {
      "kind": "lore",
      "sid": "w3_lore2",
      "x": 820,
      "y": null,
      "name": "站务记录"
    },
    {
      "kind": "chest",
      "sid": "w3_B",
      "x": 1100,
      "y": 320,
      "tag": "B 箱",
      "hi": 1
    },
    {
      "kind": "campfire",
      "sid": "w3_camp",
      "x": 1340,
      "y": 452,
      "name": "营火"
    },
    {
      "kind": "chest",
      "sid": "w3_supply",
      "x": 1450,
      "y": 452,
      "tag": "补给箱"
    },
    {
      "kind": "pocket",
      "sid": "w3_pocket",
      "x": 2140,
      "y": null,
      "name": "半沉校车车厢"
    },
    {
      "kind": "lever",
      "sid": "w3_shortcut",
      "x": 2380,
      "y": null,
      "gate": 0
    },
    {
      "kind": "gate",
      "x": 2440,
      "y": 433,
      "h": 72
    },
    {
      "kind": "exit",
      "sid": "w3_exit",
      "x": 3690,
      "y": null,
      "name": "回村选下一站"
    },
    {
      "kind": "vent",
      "sid": "w3_vent1",
      "x": 690,
      "y": null,
      "name": "菌眼 1"
    },
    {
      "kind": "vent",
      "sid": "w3_vent2",
      "x": 1740,
      "y": null,
      "name": "菌眼 2"
    },
    {
      "kind": "vent",
      "sid": "w3_vent3",
      "x": 2240,
      "y": null,
      "name": "菌眼 3"
    }
  ],
  "mobs": [
    {
      "kind": "toadlet",
      "x": 470
    },
    {
      "kind": "rat",
      "x": 560
    },
    {
      "kind": "crab",
      "x": 750
    },
    {
      "kind": "toadlet",
      "x": 920
    },
    {
      "kind": "rat",
      "x": 1060
    },
    {
      "kind": "crab",
      "x": 1640
    },
    {
      "kind": "toadlet",
      "x": 1860
    },
    {
      "kind": "toadlet",
      "x": 2480,
      "elite": true,
      "name": "护盾毒囊蛙",
      "affix": "shield"
    },
    {
      "kind": "crab",
      "x": 2570
    },
    {
      "kind": "toadlet",
      "x": 2645
    }
  ],
  "pocket": {
    "name": "半沉校车车厢",
    "sub": "书包里只有一本画册。第一页画着海，最后一页画着一扇关紧的门。",
    "spawnX": 240,
    "minX": 40,
    "maxX": 780,
    "platforms": [
      {
        "x": 60,
        "y": 470,
        "w": 720
      }
    ],
    "objects": [
      {
        "kind": "chest",
        "sid": "w3_C",
        "x": 560,
        "y": 470,
        "tag": "C 箱"
      },
      {
        "kind": "micro",
        "sid": "w3_c1",
        "x": 680,
        "y": 470,
        "name": "遗物旁的字迹"
      },
      {
        "kind": "exit",
        "sid": "w3_pocket_exit",
        "x": 110,
        "y": 470,
        "name": "回到主路"
      }
    ]
  }
},
  w4: {
  "id": "w4",
  "mapKey": "maps/w4_frozen.webp",
  "name": "凝潮站",
  "sub": "雪线入口 · 点燃两座暖炉",
  "accent": "#9fd8ff",
  "theme": "frozen",
  "pstyle": "ice",
  "gstyle": "ice",
  "boss": "colossus",
  "bossName": "霜核巨像·凛冬",
  "seal": "凝潮之印",
  "bossX": 3800,
  "bossAw": 2700,
  "spawnX": 190,
  "exitX": 3690,
  "campX": 1340,
  "pocketReturnX": 2210,
  "campTalk": "w4_camp",
  "exitLocked": "w4_exit_locked",
  "purify": "w4_purify",
  "pocketLocked": "w4_pocket_locked",
  "shortcutTalk": "w4_shortcut_talk",
  "mech": {
    "name": "暖炉",
    "nodes": [
      "w4_furnace1",
      "w4_furnace2"
    ],
    "talk": "w4_mech",
    "unlockText": [
      "解冻列车车厢的门锁松开了，里面还留着一只旧箱子。"
    ],
    "banner": [
      "支 路 已 开",
      "解冻列车车厢可以进入"
    ]
  },
  "terminal": {
    "name": "凝潮站 · 旧终端",
    "status": "塔主：霜核巨像·凛冬",
    "questId": "q_w4",
    "questName": "点燃两座暖炉",
    "questHint": "点燃两座暖炉，报酬 40 余烬币",
    "accept": "w4_accept",
    "done": "w4_done",
    "doneNote": "站内机关已恢复",
    "progressNote": "点燃两座暖炉"
  },
  "weather": {
    "type": "snow",
    "name": "雪",
    "wind": 30,
    "dark": 0.08
  },
  "tint": [
    "rgba(12,18,30,0.24)",
    "rgba(20,30,40,0.08)",
    "rgba(4,8,12,0.36)"
  ],
  "fog": "rgba(70,90,110,0.12)",
  "bgLayers": {
    "on": 1,
    "far": 0.12,
    "mid": [],
    "near": []
  },
  "zones": [
    {
      "name": "雪线入口",
      "sub": "点燃两座暖炉",
      "x0": 0,
      "x1": 400
    },
    {
      "name": "冻河桥头",
      "sub": "点燃两座暖炉",
      "x0": 400,
      "x1": 850
    },
    {
      "name": "冰封站台",
      "sub": "点燃两座暖炉",
      "x0": 850,
      "x1": 1200
    },
    {
      "name": "避风营地",
      "sub": "在营火补充状态，终端可交付委托",
      "x0": 1200,
      "x1": 1550
    },
    {
      "name": "解冻列车",
      "sub": "解冻列车车厢",
      "x0": 1550,
      "x1": 2350
    },
    {
      "name": "寒潮前沿",
      "sub": "点燃两座暖炉",
      "x0": 2350,
      "x1": 2700
    },
    {
      "name": "霜核塔基",
      "sub": "霜核巨像·凛冬",
      "x0": 2700,
      "x1": 3800
    }
  ],
  "platforms": [
    {
      "x": 440,
      "y": 452,
      "w": 140
    },
    {
      "x": 860,
      "y": 450,
      "w": 140
    },
    {
      "x": 950,
      "y": 384,
      "w": 130
    },
    {
      "x": 1040,
      "y": 320,
      "w": 130
    },
    {
      "x": 1260,
      "y": 452,
      "w": 260
    },
    {
      "x": 1680,
      "y": 440,
      "w": 150
    },
    {
      "x": 1900,
      "y": 380,
      "w": 140
    },
    {
      "x": 2480,
      "y": 440,
      "w": 130
    }
  ],
  "objects": [
    {
      "kind": "terminal",
      "sid": "w4_terminal",
      "x": 150,
      "y": null,
      "name": "旧终端"
    },
    {
      "kind": "lore",
      "sid": "w4_lore1",
      "x": 390,
      "y": null,
      "name": "值班遗物"
    },
    {
      "kind": "chest",
      "sid": "w4_A",
      "x": 510,
      "y": 452,
      "tag": "A 箱"
    },
    {
      "kind": "lore",
      "sid": "w4_lore2",
      "x": 820,
      "y": null,
      "name": "站务记录"
    },
    {
      "kind": "chest",
      "sid": "w4_B",
      "x": 1100,
      "y": 320,
      "tag": "B 箱",
      "hi": 1
    },
    {
      "kind": "campfire",
      "sid": "w4_camp",
      "x": 1340,
      "y": 452,
      "name": "营火"
    },
    {
      "kind": "chest",
      "sid": "w4_supply",
      "x": 1450,
      "y": 452,
      "tag": "补给箱"
    },
    {
      "kind": "pocket",
      "sid": "w4_pocket",
      "x": 2140,
      "y": null,
      "name": "解冻列车车厢"
    },
    {
      "kind": "lever",
      "sid": "w4_shortcut",
      "x": 2380,
      "y": null,
      "gate": 0
    },
    {
      "kind": "gate",
      "x": 2440,
      "y": 433,
      "h": 72
    },
    {
      "kind": "exit",
      "sid": "w4_exit",
      "x": 3690,
      "y": null,
      "name": "回村选下一站"
    },
    {
      "kind": "furnace",
      "sid": "w4_furnace1",
      "x": 690,
      "y": null,
      "name": "暖炉 1"
    },
    {
      "kind": "furnace",
      "sid": "w4_furnace2",
      "x": 2240,
      "y": null,
      "name": "暖炉 2"
    }
  ],
  "mobs": [
    {
      "kind": "hedgehog",
      "x": 470
    },
    {
      "kind": "wolf",
      "x": 560
    },
    {
      "kind": "drone",
      "x": 750
    },
    {
      "kind": "hedgehog",
      "x": 920
    },
    {
      "kind": "wolf",
      "x": 1060
    },
    {
      "kind": "drone",
      "x": 1640
    },
    {
      "kind": "hedgehog",
      "x": 1860
    },
    {
      "kind": "hedgehog",
      "x": 2480,
      "elite": true,
      "name": "迅捷冰棘",
      "affix": "swift"
    },
    {
      "kind": "drone",
      "x": 2570
    },
    {
      "kind": "hedgehog",
      "x": 2645
    }
  ],
  "pocket": {
    "name": "解冻列车车厢",
    "sub": "明信片上写着：下雪了，你回来时我去车站接你。邮票还没有贴。",
    "spawnX": 240,
    "minX": 40,
    "maxX": 780,
    "platforms": [
      {
        "x": 60,
        "y": 470,
        "w": 720
      }
    ],
    "objects": [
      {
        "kind": "chest",
        "sid": "w4_C",
        "x": 560,
        "y": 470,
        "tag": "C 箱"
      },
      {
        "kind": "micro",
        "sid": "w4_c1",
        "x": 680,
        "y": 470,
        "name": "遗物旁的字迹"
      },
      {
        "kind": "exit",
        "sid": "w4_pocket_exit",
        "x": 110,
        "y": 470,
        "name": "回到主路"
      }
    ]
  }
},
  w5: {
  "id": "w5",
  "mapKey": "maps/w5_dunes.webp",
  "name": "沉城站",
  "sub": "沙海入口 · 读出三块石碑",
  "accent": "#e8c07a",
  "theme": "dunes",
  "pstyle": "rock",
  "gstyle": "sand",
  "boss": "worm",
  "bossName": "沙海巨虫·噬沙",
  "seal": "沉城之印",
  "bossX": 3900,
  "bossAw": 2800,
  "spawnX": 190,
  "exitX": 3790,
  "campX": 1340,
  "pocketReturnX": 2210,
  "campTalk": "w5_camp",
  "exitLocked": "w5_exit_locked",
  "purify": "w5_purify",
  "pocketLocked": "w5_pocket_locked",
  "shortcutTalk": "w5_shortcut_talk",
  "mech": {
    "name": "石碑",
    "nodes": [
      "w5_stela1",
      "w5_stela2",
      "w5_stela3"
    ],
    "talk": "w5_mech",
    "unlockText": [
      "沙下旧城站厅的门锁松开了，里面还留着一只旧箱子。"
    ],
    "banner": [
      "支 路 已 开",
      "沙下旧城站厅可以进入"
    ]
  },
  "terminal": {
    "name": "沉城站 · 旧终端",
    "status": "塔主：沙海巨虫·噬沙",
    "questId": "q_w5",
    "questName": "读出三块石碑",
    "questHint": "读出三块石碑，报酬 40 余烬币",
    "accept": "w5_accept",
    "done": "w5_done",
    "doneNote": "站内机关已恢复",
    "progressNote": "读出三块石碑"
  },
  "weather": {
    "type": "none",
    "name": "",
    "wind": 30,
    "dark": 0.08
  },
  "tint": [
    "rgba(12,18,30,0.24)",
    "rgba(20,30,40,0.08)",
    "rgba(4,8,12,0.36)"
  ],
  "fog": "rgba(70,90,110,0.12)",
  "bgLayers": {
    "on": 1,
    "far": 0.12,
    "mid": [],
    "near": []
  },
  "zones": [
    {
      "name": "沙海入口",
      "sub": "读出三块石碑",
      "x0": 0,
      "x1": 400
    },
    {
      "name": "埋城街道",
      "sub": "读出三块石碑",
      "x0": 400,
      "x1": 850
    },
    {
      "name": "断柱高台",
      "sub": "读出三块石碑",
      "x0": 850,
      "x1": 1200
    },
    {
      "name": "背风营地",
      "sub": "在营火补充状态，终端可交付委托",
      "x0": 1200,
      "x1": 1550
    },
    {
      "name": "旧城站厅",
      "sub": "沙下旧城站厅",
      "x0": 1550,
      "x1": 2350
    },
    {
      "name": "流沙前沿",
      "sub": "读出三块石碑",
      "x0": 2350,
      "x1": 2800
    },
    {
      "name": "沉城环井",
      "sub": "沙海巨虫·噬沙",
      "x0": 2800,
      "x1": 3900
    }
  ],
  "platforms": [
    {
      "x": 440,
      "y": 452,
      "w": 140
    },
    {
      "x": 860,
      "y": 450,
      "w": 140
    },
    {
      "x": 950,
      "y": 384,
      "w": 130
    },
    {
      "x": 1040,
      "y": 320,
      "w": 130
    },
    {
      "x": 1260,
      "y": 452,
      "w": 260
    },
    {
      "x": 1680,
      "y": 440,
      "w": 150
    },
    {
      "x": 1900,
      "y": 380,
      "w": 140
    },
    {
      "x": 2480,
      "y": 440,
      "w": 130
    }
  ],
  "objects": [
    {
      "kind": "terminal",
      "sid": "w5_terminal",
      "x": 150,
      "y": null,
      "name": "旧终端"
    },
    {
      "kind": "lore",
      "sid": "w5_lore1",
      "x": 390,
      "y": null,
      "name": "值班遗物"
    },
    {
      "kind": "chest",
      "sid": "w5_A",
      "x": 510,
      "y": 452,
      "tag": "A 箱"
    },
    {
      "kind": "lore",
      "sid": "w5_lore2",
      "x": 820,
      "y": null,
      "name": "站务记录"
    },
    {
      "kind": "chest",
      "sid": "w5_B",
      "x": 1100,
      "y": 320,
      "tag": "B 箱",
      "hi": 1
    },
    {
      "kind": "campfire",
      "sid": "w5_camp",
      "x": 1340,
      "y": 452,
      "name": "营火"
    },
    {
      "kind": "chest",
      "sid": "w5_supply",
      "x": 1450,
      "y": 452,
      "tag": "补给箱"
    },
    {
      "kind": "pocket",
      "sid": "w5_pocket",
      "x": 2140,
      "y": null,
      "name": "沙下旧城站厅"
    },
    {
      "kind": "lever",
      "sid": "w5_shortcut",
      "x": 2380,
      "y": null,
      "gate": 0
    },
    {
      "kind": "gate",
      "x": 2440,
      "y": 433,
      "h": 72
    },
    {
      "kind": "exit",
      "sid": "w5_exit",
      "x": 3790,
      "y": null,
      "name": "回村选下一站"
    },
    {
      "kind": "stela",
      "sid": "w5_stela1",
      "x": 690,
      "y": null,
      "name": "石碑 1"
    },
    {
      "kind": "stela",
      "sid": "w5_stela2",
      "x": 1740,
      "y": null,
      "name": "石碑 2"
    },
    {
      "kind": "stela",
      "sid": "w5_stela3",
      "x": 2240,
      "y": null,
      "name": "石碑 3"
    }
  ],
  "mobs": [
    {
      "kind": "hermit",
      "x": 470
    },
    {
      "kind": "golem",
      "x": 560
    },
    {
      "kind": "drone",
      "x": 750
    },
    {
      "kind": "hermit",
      "x": 920
    },
    {
      "kind": "golem",
      "x": 1060
    },
    {
      "kind": "drone",
      "x": 1640
    },
    {
      "kind": "hermit",
      "x": 1860
    },
    {
      "kind": "hermit",
      "x": 2580,
      "elite": true,
      "name": "护盾寄居蟹",
      "affix": "shield"
    },
    {
      "kind": "drone",
      "x": 2670
    },
    {
      "kind": "hermit",
      "x": 2745
    }
  ],
  "pocket": {
    "name": "沙下旧城站厅",
    "sub": "门牌的釉面下露出旧街名。有人把回家的路线一笔笔刻在背面。",
    "spawnX": 240,
    "minX": 40,
    "maxX": 780,
    "platforms": [
      {
        "x": 60,
        "y": 470,
        "w": 720
      }
    ],
    "objects": [
      {
        "kind": "chest",
        "sid": "w5_C",
        "x": 560,
        "y": 470,
        "tag": "C 箱"
      },
      {
        "kind": "micro",
        "sid": "w5_c1",
        "x": 680,
        "y": 470,
        "name": "遗物旁的字迹"
      },
      {
        "kind": "exit",
        "sid": "w5_pocket_exit",
        "x": 110,
        "y": 470,
        "name": "回到主路"
      }
    ]
  }
},
  w6: {
  "id": "w6",
  "mapKey": "maps/w6_metro.webp",
  "name": "暗潮站",
  "sub": "地铁入口 · 接通三只配电箱",
  "accent": "#b07cff",
  "theme": "metro",
  "pstyle": "tile",
  "gstyle": "tile",
  "boss": "spider",
  "bossName": "地铁蛛后·轨蛛",
  "seal": "暗潮之印",
  "bossX": 3900,
  "bossAw": 2800,
  "spawnX": 190,
  "exitX": 3790,
  "campX": 1340,
  "pocketReturnX": 2210,
  "campTalk": "w6_camp",
  "exitLocked": "w6_exit_locked",
  "purify": "w6_purify",
  "pocketLocked": "w6_pocket_locked",
  "shortcutTalk": "w6_shortcut_talk",
  "mech": {
    "name": "配电箱",
    "nodes": [
      "w6_breaker1",
      "w6_breaker2",
      "w6_breaker3"
    ],
    "talk": "w6_mech",
    "unlockText": [
      "维修间与停运车厢的门锁松开了，里面还留着一只旧箱子。"
    ],
    "banner": [
      "支 路 已 开",
      "维修间与停运车厢可以进入"
    ]
  },
  "terminal": {
    "name": "暗潮站 · 旧终端",
    "status": "塔主：地铁蛛后·轨蛛",
    "questId": "q_w6",
    "questName": "接通三只配电箱",
    "questHint": "接通三只配电箱，报酬 40 余烬币",
    "accept": "w6_accept",
    "done": "w6_done",
    "doneNote": "站内机关已恢复",
    "progressNote": "接通三只配电箱"
  },
  "weather": {
    "type": "none",
    "name": "",
    "wind": 30,
    "dark": 0.08
  },
  "tint": [
    "rgba(12,18,30,0.24)",
    "rgba(20,30,40,0.08)",
    "rgba(4,8,12,0.36)"
  ],
  "fog": "rgba(70,90,110,0.12)",
  "bgLayers": {
    "on": 1,
    "far": 0.12,
    "mid": [],
    "near": []
  },
  "zones": [
    {
      "name": "地铁入口",
      "sub": "接通三只配电箱",
      "x0": 0,
      "x1": 400
    },
    {
      "name": "废弃闸机",
      "sub": "接通三只配电箱",
      "x0": 400,
      "x1": 850
    },
    {
      "name": "断电站台",
      "sub": "接通三只配电箱",
      "x0": 850,
      "x1": 1200
    },
    {
      "name": "维修营地",
      "sub": "在营火补充状态，终端可交付委托",
      "x0": 1200,
      "x1": 1550
    },
    {
      "name": "停运车厢",
      "sub": "维修间与停运车厢",
      "x0": 1550,
      "x1": 2350
    },
    {
      "name": "蛛网前沿",
      "sub": "接通三只配电箱",
      "x0": 2350,
      "x1": 2800
    },
    {
      "name": "暗潮枢纽",
      "sub": "地铁蛛后·轨蛛",
      "x0": 2800,
      "x1": 3900
    }
  ],
  "platforms": [
    {
      "x": 440,
      "y": 452,
      "w": 140
    },
    {
      "x": 860,
      "y": 450,
      "w": 140
    },
    {
      "x": 950,
      "y": 384,
      "w": 130
    },
    {
      "x": 1040,
      "y": 320,
      "w": 130
    },
    {
      "x": 1260,
      "y": 452,
      "w": 260
    },
    {
      "x": 1680,
      "y": 440,
      "w": 150
    },
    {
      "x": 1900,
      "y": 380,
      "w": 140
    },
    {
      "x": 2480,
      "y": 440,
      "w": 130
    }
  ],
  "objects": [
    {
      "kind": "terminal",
      "sid": "w6_terminal",
      "x": 150,
      "y": null,
      "name": "旧终端"
    },
    {
      "kind": "lore",
      "sid": "w6_lore1",
      "x": 390,
      "y": null,
      "name": "值班遗物"
    },
    {
      "kind": "chest",
      "sid": "w6_A",
      "x": 510,
      "y": 452,
      "tag": "A 箱"
    },
    {
      "kind": "lore",
      "sid": "w6_lore2",
      "x": 820,
      "y": null,
      "name": "站务记录"
    },
    {
      "kind": "chest",
      "sid": "w6_B",
      "x": 1100,
      "y": 320,
      "tag": "B 箱",
      "hi": 1
    },
    {
      "kind": "campfire",
      "sid": "w6_camp",
      "x": 1340,
      "y": 452,
      "name": "营火"
    },
    {
      "kind": "chest",
      "sid": "w6_supply",
      "x": 1450,
      "y": 452,
      "tag": "补给箱"
    },
    {
      "kind": "pocket",
      "sid": "w6_pocket",
      "x": 2140,
      "y": null,
      "name": "维修间与停运车厢"
    },
    {
      "kind": "lever",
      "sid": "w6_shortcut",
      "x": 2380,
      "y": null,
      "gate": 0
    },
    {
      "kind": "gate",
      "x": 2440,
      "y": 433,
      "h": 72
    },
    {
      "kind": "exit",
      "sid": "w6_exit",
      "x": 3790,
      "y": null,
      "name": "回村选下一站"
    },
    {
      "kind": "breaker",
      "sid": "w6_breaker1",
      "x": 690,
      "y": null,
      "name": "配电箱 1"
    },
    {
      "kind": "breaker",
      "sid": "w6_breaker2",
      "x": 1740,
      "y": null,
      "name": "配电箱 2"
    },
    {
      "kind": "breaker",
      "sid": "w6_breaker3",
      "x": 2240,
      "y": null,
      "name": "配电箱 3"
    }
  ],
  "mobs": [
    {
      "kind": "rat",
      "x": 470
    },
    {
      "kind": "cultist",
      "x": 560
    },
    {
      "kind": "drone",
      "x": 750
    },
    {
      "kind": "rat",
      "x": 920
    },
    {
      "kind": "cultist",
      "x": 1060
    },
    {
      "kind": "drone",
      "x": 1640
    },
    {
      "kind": "rat",
      "x": 1860
    },
    {
      "kind": "rat",
      "x": 2580,
      "elite": true,
      "name": "迅捷巨鼠",
      "affix": "swift"
    },
    {
      "kind": "drone",
      "x": 2670
    },
    {
      "kind": "rat",
      "x": 2745
    }
  ],
  "pocket": {
    "name": "维修间与停运车厢",
    "sub": "断灯芯旁留着一张纸：我会把最后一段路照亮。若有人找到它，替我带回村里。",
    "spawnX": 240,
    "minX": 40,
    "maxX": 780,
    "platforms": [
      {
        "x": 60,
        "y": 470,
        "w": 720
      }
    ],
    "objects": [
      {
        "kind": "chest",
        "sid": "w6_C",
        "x": 560,
        "y": 470,
        "tag": "C 箱"
      },
      {
        "kind": "micro",
        "sid": "w6_c1",
        "x": 680,
        "y": 470,
        "name": "遗物旁的字迹"
      },
      {
        "kind": "exit",
        "sid": "w6_pocket_exit",
        "x": 110,
        "y": 470,
        "name": "回到主路"
      }
    ]
  }
},
  // ==================== 宝箱 / 调查点 / 记录 ====================
  enemyPack: {
  "mobs": [
    {
      "id": "mob_01_shazhongmaishao",
      "name": "沙下埋哨",
      "station": "w1 风蚀站",
      "style": "ground",
      "sheet": "sprites/mobs/mob_01_shazhongmaishao/mob_01_shazhongmaishao_sheet.png",
      "base": "sprites/mobs/mob_01_shazhongmaishao/mob_01_shazhongmaishao_base.png",
      "preview": "sprites/mobs/mob_01_shazhongmaishao/mob_01_shazhongmaishao_preview.gif",
      "frames": "sprites/mobs/mob_01_shazhongmaishao/mob_01_shazhongmaishao_frames.json",
      "canvas": [
        128,
        128
      ],
      "frame_count": 8,
      "anims": {
        "idle": [
          0,
          1,
          6,
          7
        ],
        "attack": [
          2,
          3,
          4,
          5
        ]
      },
      "attack_particles": {
        "type": "sand_burst",
        "count": 24,
        "color": "#d8b070",
        "note": "弹出时扬沙"
      },
      "meta": {
        "id": "mob_01_shazhongmaishao",
        "name": "沙下埋哨",
        "station": "w1 风蚀站",
        "size": [
          128,
          128
        ],
        "frames": [
          {
            "i": 0,
            "x": 0,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "idle",
            "dur": 260
          },
          {
            "i": 1,
            "x": 128,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "idle",
            "dur": 240
          },
          {
            "i": 2,
            "x": 256,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "attack",
            "dur": 120
          },
          {
            "i": 3,
            "x": 384,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "attack",
            "dur": 90
          },
          {
            "i": 4,
            "x": 512,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "attack",
            "dur": 110
          },
          {
            "i": 5,
            "x": 640,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "attack",
            "dur": 170
          },
          {
            "i": 6,
            "x": 768,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "idle",
            "dur": 240
          },
          {
            "i": 7,
            "x": 896,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "idle",
            "dur": 240
          }
        ]
      },
      "bounds": [
        19,
        34,
        120,
        127
      ],
      "cfg": {
        "ai": "melee",
        "hp": 32,
        "spd": 66,
        "height": 76,
        "orb": "sand"
      }
    },
    {
      "id": "mob_02_yuyaguanchong",
      "name": "余压管虫",
      "station": "map1 沸潮站",
      "style": "ground",
      "sheet": "sprites/mobs/mob_02_yuyaguanchong/mob_02_yuyaguanchong_sheet.png",
      "base": "sprites/mobs/mob_02_yuyaguanchong/mob_02_yuyaguanchong_base.png",
      "preview": "sprites/mobs/mob_02_yuyaguanchong/mob_02_yuyaguanchong_preview.gif",
      "frames": "sprites/mobs/mob_02_yuyaguanchong/mob_02_yuyaguanchong_frames.json",
      "canvas": [
        128,
        128
      ],
      "frame_count": 8,
      "anims": {
        "idle": [
          0,
          1,
          6,
          7
        ],
        "attack": [
          2,
          3,
          4,
          5
        ]
      },
      "attack_particles": {
        "type": "steam_puff",
        "count": 26,
        "color": "#eef2f3",
        "note": "喷汽弹时白汽"
      },
      "meta": {
        "id": "mob_02_yuyaguanchong",
        "name": "余压管虫",
        "station": "map1 沸潮站",
        "size": [
          128,
          128
        ],
        "frames": [
          {
            "i": 0,
            "x": 0,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "idle",
            "dur": 260
          },
          {
            "i": 1,
            "x": 128,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "idle",
            "dur": 240
          },
          {
            "i": 2,
            "x": 256,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "attack",
            "dur": 120
          },
          {
            "i": 3,
            "x": 384,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "attack",
            "dur": 90
          },
          {
            "i": 4,
            "x": 512,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "attack",
            "dur": 110
          },
          {
            "i": 5,
            "x": 640,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "attack",
            "dur": 170
          },
          {
            "i": 6,
            "x": 768,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "idle",
            "dur": 240
          },
          {
            "i": 7,
            "x": 896,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "idle",
            "dur": 240
          }
        ]
      },
      "bounds": [
        18,
        44,
        125,
        119
      ],
      "cfg": {
        "ai": "ranged",
        "hp": 28,
        "spd": 50,
        "height": 66,
        "orb": "fire"
      }
    },
    {
      "id": "mob_03_qingzhuifuti",
      "name": "轻坠浮体",
      "station": "map2 悬潮站",
      "style": "fly",
      "sheet": "sprites/mobs/mob_03_qingzhuifuti/mob_03_qingzhuifuti_sheet.png",
      "base": "sprites/mobs/mob_03_qingzhuifuti/mob_03_qingzhuifuti_base.png",
      "preview": "sprites/mobs/mob_03_qingzhuifuti/mob_03_qingzhuifuti_preview.gif",
      "frames": "sprites/mobs/mob_03_qingzhuifuti/mob_03_qingzhuifuti_frames.json",
      "canvas": [
        128,
        128
      ],
      "frame_count": 8,
      "anims": {
        "idle": [
          0,
          1,
          6,
          7
        ],
        "attack": [
          2,
          3,
          4,
          5
        ]
      },
      "attack_particles": {
        "type": "blue_spark",
        "count": 18,
        "color": "#8fd0ff",
        "note": "坠地时蓝色光屑"
      },
      "meta": {
        "id": "mob_03_qingzhuifuti",
        "name": "轻坠浮体",
        "station": "map2 悬潮站",
        "size": [
          128,
          128
        ],
        "frames": [
          {
            "i": 0,
            "x": 0,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "idle",
            "dur": 280
          },
          {
            "i": 1,
            "x": 128,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "idle",
            "dur": 280
          },
          {
            "i": 2,
            "x": 256,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "attack",
            "dur": 130
          },
          {
            "i": 3,
            "x": 384,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "attack",
            "dur": 80
          },
          {
            "i": 4,
            "x": 512,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "attack",
            "dur": 120
          },
          {
            "i": 5,
            "x": 640,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "attack",
            "dur": 200
          },
          {
            "i": 6,
            "x": 768,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "idle",
            "dur": 280
          },
          {
            "i": 7,
            "x": 896,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "idle",
            "dur": 280
          }
        ]
      },
      "bounds": [
        18,
        4,
        108,
        122
      ],
      "cfg": {
        "ai": "ranged",
        "hp": 24,
        "spd": 70,
        "height": 86,
        "orb": "void",
        "fly": true
      }
    },
    {
      "id": "mob_09_gunxiuqiu",
      "name": "滚锈球",
      "station": "w1 风蚀站",
      "style": "ground",
      "sheet": "sprites/mobs/mob_09_gunxiuqiu/mob_09_gunxiuqiu_sheet.png",
      "base": "sprites/mobs/mob_09_gunxiuqiu/mob_09_gunxiuqiu_base.png",
      "preview": "sprites/mobs/mob_09_gunxiuqiu/mob_09_gunxiuqiu_preview.gif",
      "frames": "sprites/mobs/mob_09_gunxiuqiu/mob_09_gunxiuqiu_frames.json",
      "canvas": [
        128,
        128
      ],
      "frame_count": 8,
      "anims": {
        "idle": [
          0,
          1,
          6,
          7
        ],
        "attack": [
          2,
          3,
          4,
          5
        ]
      },
      "attack_particles": {
        "type": "dust_trail",
        "count": 20,
        "color": "#c9a46b",
        "note": "滚动沙尘"
      },
      "meta": {
        "id": "mob_09_gunxiuqiu",
        "name": "滚锈球",
        "station": "w1 风蚀站",
        "size": [
          128,
          128
        ],
        "frames": [
          {
            "i": 0,
            "x": 0,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "idle",
            "dur": 240
          },
          {
            "i": 1,
            "x": 128,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "idle",
            "dur": 220
          },
          {
            "i": 2,
            "x": 256,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "attack",
            "dur": 70
          },
          {
            "i": 3,
            "x": 384,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "attack",
            "dur": 60
          },
          {
            "i": 4,
            "x": 512,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "attack",
            "dur": 60
          },
          {
            "i": 5,
            "x": 640,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "attack",
            "dur": 60
          },
          {
            "i": 6,
            "x": 768,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "idle",
            "dur": 240
          },
          {
            "i": 7,
            "x": 896,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "idle",
            "dur": 240
          }
        ]
      },
      "bounds": [
        24,
        24,
        104,
        104
      ],
      "cfg": {
        "ai": "charge",
        "hp": 30,
        "spd": 126,
        "height": 68,
        "orb": "sand"
      }
    },
    {
      "id": "mob_10_rongzha",
      "name": "熔渣蛞蝓",
      "station": "map1 沸潮站",
      "style": "ground",
      "sheet": "sprites/mobs/mob_10_rongzha/mob_10_rongzha_sheet.png",
      "base": "sprites/mobs/mob_10_rongzha/mob_10_rongzha_base.png",
      "preview": "sprites/mobs/mob_10_rongzha/mob_10_rongzha_preview.gif",
      "frames": "sprites/mobs/mob_10_rongzha/mob_10_rongzha_frames.json",
      "canvas": [
        128,
        128
      ],
      "frame_count": 8,
      "anims": {
        "idle": [
          0,
          1,
          6,
          7
        ],
        "attack": [
          2,
          3,
          4,
          5
        ]
      },
      "attack_particles": {
        "type": "ember_drip",
        "count": 16,
        "color": "#ff7a2c",
        "note": "移动滴落余烬"
      },
      "meta": {
        "id": "mob_10_rongzha",
        "name": "熔渣蛞蝓",
        "station": "map1 沸潮站",
        "size": [
          128,
          128
        ],
        "frames": [
          {
            "i": 0,
            "x": 0,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "idle",
            "dur": 260
          },
          {
            "i": 1,
            "x": 128,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "idle",
            "dur": 240
          },
          {
            "i": 2,
            "x": 256,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "attack",
            "dur": 120
          },
          {
            "i": 3,
            "x": 384,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "attack",
            "dur": 90
          },
          {
            "i": 4,
            "x": 512,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "attack",
            "dur": 110
          },
          {
            "i": 5,
            "x": 640,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "attack",
            "dur": 170
          },
          {
            "i": 6,
            "x": 768,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "idle",
            "dur": 240
          },
          {
            "i": 7,
            "x": 896,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "idle",
            "dur": 240
          }
        ]
      },
      "bounds": [
        18,
        86,
        124,
        119
      ],
      "cfg": {
        "ai": "melee",
        "hp": 38,
        "spd": 44,
        "height": 44,
        "orb": "fire"
      }
    },
    {
      "id": "mob_11_lansuo",
      "name": "缆索工蛛",
      "station": "map2 悬潮站",
      "style": "hang",
      "sheet": "sprites/mobs/mob_11_lansuo/mob_11_lansuo_sheet.png",
      "base": "sprites/mobs/mob_11_lansuo/mob_11_lansuo_base.png",
      "preview": "sprites/mobs/mob_11_lansuo/mob_11_lansuo_preview.gif",
      "frames": "sprites/mobs/mob_11_lansuo/mob_11_lansuo_frames.json",
      "canvas": [
        128,
        128
      ],
      "frame_count": 8,
      "anims": {
        "idle": [
          0,
          1,
          6,
          7
        ],
        "attack": [
          2,
          3,
          4,
          5
        ]
      },
      "attack_particles": {
        "type": "dust_burst",
        "count": 12,
        "color": "#c9a46b",
        "note": "扑空落地扬尘"
      },
      "meta": {
        "id": "mob_11_lansuo",
        "name": "缆索工蛛",
        "station": "map2 悬潮站",
        "size": [
          128,
          128
        ],
        "frames": [
          {
            "i": 0,
            "x": 0,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "idle",
            "dur": 260
          },
          {
            "i": 1,
            "x": 128,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "idle",
            "dur": 240
          },
          {
            "i": 2,
            "x": 256,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "attack",
            "dur": 120
          },
          {
            "i": 3,
            "x": 384,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "attack",
            "dur": 90
          },
          {
            "i": 4,
            "x": 512,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "attack",
            "dur": 110
          },
          {
            "i": 5,
            "x": 640,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "attack",
            "dur": 170
          },
          {
            "i": 6,
            "x": 768,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "idle",
            "dur": 240
          },
          {
            "i": 7,
            "x": 896,
            "y": 0,
            "w": 128,
            "h": 128,
            "anim": "idle",
            "dur": 240
          }
        ]
      },
      "bounds": [
        18,
        40,
        108,
        101
      ],
      "cfg": {
        "ai": "charge",
        "hp": 30,
        "spd": 90,
        "height": 62,
        "orb": "void"
      }
    }
  ],
  "guards": [
    {
      "id": "boss_01_fengyuan",
      "name": "断桥风鸢·断线",
      "station": "w1 风蚀站",
      "move": "空中巡航（椭圆航线盘旋，俯冲后弧线拉升）",
      "poses": [
        "平展滑翔",
        "振翅上扬",
        "振翅下压",
        "扇出风刃",
        "收翅俯冲",
        "卡桥挣扎"
      ],
      "sheet": "sprites/bosses/boss_01_fengyuan/boss_01_fengyuan_sheet.png",
      "preview": "sprites/bosses/boss_01_fengyuan/boss_01_fengyuan_preview.gif",
      "frames": "sprites/bosses/boss_01_fengyuan/boss_01_fengyuan_frames.json",
      "weakness": "俯冲落空卡桥 1.5s",
      "skills": [
        {
          "name": "俯冲抓取",
          "poses": [
            1,
            4,
            4,
            5
          ],
          "particles": [
            {
              "layer": "trail",
              "type": "sand",
              "count": 50,
              "color": "#c9a46b",
              "life": 0.6
            },
            {
              "layer": "burst",
              "type": "spark",
              "count": 80,
              "color": "#e0b36a",
              "life": 0.8
            },
            {
              "layer": "wave",
              "type": "ring",
              "count": 1,
              "color": "#f3d9a4",
              "life": 0.5
            }
          ],
          "sfx": "sfx/boss_01_dive.wav",
          "note": "",
          "shape": {
            "kind": "stomp",
            "style": "sand",
            "rush": true,
            "weak": true
          }
        },
        {
          "name": "振翅风刃",
          "poses": [
            2,
            3,
            3
          ],
          "particles": [
            {
              "layer": "trail",
              "type": "arc",
              "count": 30,
              "repeat": 2,
              "color": "#dcd5c4",
              "life": 0.45
            }
          ],
          "sfx": "sfx/boss_01_windblade.wav",
          "note": "",
          "shape": {
            "kind": "orbs",
            "orb": "sand",
            "n": 3,
            "ys": [
              -60,
              -120,
              -180
            ],
            "spd": 340
          }
        },
        {
          "name": "沙暴龙卷",
          "poses": [
            1,
            1,
            0
          ],
          "particles": [
            {
              "layer": "ambient",
              "type": "orbit",
              "count": 40,
              "color": "#d2ab72",
              "life": 1.6,
              "radius": 46
            }
          ],
          "sfx": "sfx/boss_01_tornado.wav",
          "note": "",
          "shape": {
            "kind": "tornado",
            "style": "sand",
            "n": 2,
            "dur": 2.1,
            "spd": 180
          }
        }
      ],
      "meta": {
        "id": "boss_01_fengyuan",
        "name": "断桥风鸢·断线",
        "station": "w1 风蚀站",
        "size": [
          256,
          256
        ],
        "poses": [
          {
            "i": 0,
            "name": "平展滑翔",
            "x": 0,
            "y": 0,
            "w": 256,
            "h": 256
          },
          {
            "i": 1,
            "name": "振翅上扬",
            "x": 256,
            "y": 0,
            "w": 256,
            "h": 256
          },
          {
            "i": 2,
            "name": "振翅下压",
            "x": 512,
            "y": 0,
            "w": 256,
            "h": 256
          },
          {
            "i": 3,
            "name": "扇出风刃",
            "x": 768,
            "y": 0,
            "w": 256,
            "h": 256
          },
          {
            "i": 4,
            "name": "收翅俯冲",
            "x": 1024,
            "y": 0,
            "w": 256,
            "h": 256
          },
          {
            "i": 5,
            "name": "卡桥挣扎",
            "x": 1280,
            "y": 0,
            "w": 256,
            "h": 256
          }
        ],
        "anim": [
          {
            "pose": 0,
            "dur": 170
          },
          {
            "pose": 1,
            "dur": 110
          },
          {
            "pose": 0,
            "dur": 170
          },
          {
            "pose": 2,
            "dur": 110
          },
          {
            "pose": 0,
            "dur": 170
          },
          {
            "pose": 1,
            "dur": 110
          },
          {
            "pose": 0,
            "dur": 140
          },
          {
            "pose": 3,
            "dur": 170
          },
          {
            "pose": 3,
            "dur": 150
          },
          {
            "pose": 4,
            "dur": 110
          },
          {
            "pose": 4,
            "dur": 110
          },
          {
            "pose": 5,
            "dur": 240
          },
          {
            "pose": 0,
            "dur": 220
          }
        ]
      },
      "bounds": [
        10,
        23,
        246,
        232
      ],
      "stationId": "w1",
      "fly": true,
      "weakTime": 1.5,
      "hp": 145,
      "color": "#e8c07a"
    },
    {
      "id": "boss_02_qibao",
      "name": "汽爆兽·闷罐",
      "station": "map1 沸潮站",
      "move": "蒸汽滑行 + 三阀间喷汽弹跳换位",
      "poses": [
        "滑行",
        "蓄压",
        "过载发红",
        "喷蒸汽",
        "泄压冲撞",
        "撞墙瘫倒"
      ],
      "sheet": "sprites/bosses/boss_02_qibao/boss_02_qibao_sheet.png",
      "preview": "sprites/bosses/boss_02_qibao/boss_02_qibao_preview.gif",
      "frames": "sprites/bosses/boss_02_qibao/boss_02_qibao_frames.json",
      "weakness": "撞墙泄气瘫倒 2s",
      "skills": [
        {
          "name": "蒸汽喷柱",
          "poses": [
            1,
            3,
            3
          ],
          "particles": [
            {
              "layer": "burst",
              "type": "steam",
              "count": 70,
              "color": "#eef2f3",
              "life": 0.7
            },
            {
              "layer": "wave",
              "type": "ring",
              "count": 1,
              "color": "#ffffff",
              "life": 0.4
            }
          ],
          "sfx": "sfx/boss_02_steam.wav",
          "note": "",
          "shape": {
            "kind": "spikes",
            "style": "fire",
            "n": 3,
            "spread": 130,
            "delay": 0.8,
            "hgt": 132
          }
        },
        {
          "name": "压力过载",
          "poses": [
            1,
            2,
            2,
            0
          ],
          "particles": [
            {
              "layer": "charge",
              "type": "ember",
              "count": 40,
              "color": "#ff8a3c",
              "life": 0.5
            },
            {
              "layer": "burst",
              "type": "ember",
              "count": 120,
              "color": "#ffb04a",
              "life": 0.7
            }
          ],
          "sfx": "sfx/boss_02_overload.wav",
          "note": "",
          "shape": {
            "kind": "stomp",
            "style": "fire",
            "spd": 360
          }
        },
        {
          "name": "泄压冲撞",
          "poses": [
            0,
            4,
            5,
            5
          ],
          "particles": [
            {
              "layer": "trail",
              "type": "steam",
              "count": 50,
              "color": "#eef2f3",
              "life": 0.5
            },
            {
              "layer": "burst",
              "type": "spark",
              "count": 30,
              "color": "#ffb04a",
              "life": 0.4
            }
          ],
          "sfx": "sfx/boss_02_ram.wav",
          "note": "",
          "shape": {
            "kind": "wave",
            "style": "fire",
            "spd": 390,
            "rush": true,
            "weak": true
          }
        }
      ],
      "meta": {
        "id": "boss_02_qibao",
        "name": "汽爆兽·闷罐",
        "station": "map1 沸潮站",
        "size": [
          256,
          256
        ],
        "poses": [
          {
            "i": 0,
            "name": "滑行",
            "x": 0,
            "y": 0,
            "w": 256,
            "h": 256
          },
          {
            "i": 1,
            "name": "蓄压",
            "x": 256,
            "y": 0,
            "w": 256,
            "h": 256
          },
          {
            "i": 2,
            "name": "过载发红",
            "x": 512,
            "y": 0,
            "w": 256,
            "h": 256
          },
          {
            "i": 3,
            "name": "喷蒸汽",
            "x": 768,
            "y": 0,
            "w": 256,
            "h": 256
          },
          {
            "i": 4,
            "name": "泄压冲撞",
            "x": 1024,
            "y": 0,
            "w": 256,
            "h": 256
          },
          {
            "i": 5,
            "name": "撞墙瘫倒",
            "x": 1280,
            "y": 0,
            "w": 256,
            "h": 256
          }
        ],
        "anim": [
          {
            "pose": 0,
            "dur": 180
          },
          {
            "pose": 1,
            "dur": 190
          },
          {
            "pose": 1,
            "dur": 120
          },
          {
            "pose": 2,
            "dur": 190
          },
          {
            "pose": 2,
            "dur": 110
          },
          {
            "pose": 3,
            "dur": 190
          },
          {
            "pose": 3,
            "dur": 160
          },
          {
            "pose": 4,
            "dur": 120
          },
          {
            "pose": 4,
            "dur": 110
          },
          {
            "pose": 5,
            "dur": 280
          },
          {
            "pose": 0,
            "dur": 220
          }
        ]
      },
      "bounds": [
        10,
        20,
        246,
        252
      ],
      "stationId": "map1",
      "fly": false,
      "weakTime": 2,
      "hp": 165,
      "color": "#ff9a56"
    },
    {
      "id": "boss_03_juyu",
      "name": "浮空巨鳐·沉锚",
      "station": "map2 悬潮站",
      "move": "空中滑翔（可悬停、转向、滑升滑降）",
      "poses": [
        "平展滑翔",
        "振翅上扬",
        "振翅下压",
        "翻腹沉锚",
        "贴地掠飞",
        "收翼俯冲"
      ],
      "sheet": "sprites/bosses/boss_03_juyu/boss_03_juyu_sheet.png",
      "preview": "sprites/bosses/boss_03_juyu/boss_03_juyu_preview.gif",
      "frames": "sprites/bosses/boss_03_juyu/boss_03_juyu_frames.json",
      "weakness": "沉锚后悬停喘 1.5s",
      "skills": [
        {
          "name": "沉锚",
          "poses": [
            3,
            3,
            0
          ],
          "particles": [
            {
              "layer": "charge",
              "type": "converge",
              "count": 60,
              "color": "#8fd0ff",
              "life": 0.5
            },
            {
              "layer": "burst",
              "type": "debris_up",
              "count": 50,
              "color": "#bfe4ff",
              "life": 0.9
            },
            {
              "layer": "wave",
              "type": "ring",
              "count": 1,
              "color": "#8fd0ff",
              "life": 0.5
            }
          ],
          "sfx": "sfx/boss_03_anchors.wav",
          "note": "",
          "shape": {
            "kind": "spikes",
            "style": "void",
            "n": 3,
            "spread": 150,
            "delay": 0.9,
            "hgt": 112,
            "weak": true
          }
        },
        {
          "name": "贴地掠飞",
          "poses": [
            2,
            4,
            4,
            0
          ],
          "particles": [
            {
              "layer": "trail",
              "type": "dust",
              "count": 60,
              "color": "#c9b28a",
              "life": 0.6
            }
          ],
          "sfx": "sfx/boss_03_skim.wav",
          "note": "",
          "shape": {
            "kind": "wave",
            "style": "void",
            "spd": 410,
            "rush": true
          }
        },
        {
          "name": "上升气流",
          "poses": [
            1,
            1,
            0
          ],
          "particles": [
            {
              "layer": "ambient",
              "type": "rise",
              "count": 40,
              "color": "#cfe9ff",
              "life": 0.9
            }
          ],
          "sfx": "sfx/boss_03_updraft.wav",
          "note": "",
          "shape": {
            "kind": "tornado",
            "style": "void",
            "n": 2,
            "dur": 1.8,
            "spd": 150
          }
        }
      ],
      "meta": {
        "id": "boss_03_juyu",
        "name": "浮空巨鳐·沉锚",
        "station": "map2 悬潮站",
        "size": [
          256,
          256
        ],
        "poses": [
          {
            "i": 0,
            "name": "平展滑翔",
            "x": 0,
            "y": 0,
            "w": 256,
            "h": 256
          },
          {
            "i": 1,
            "name": "振翅上扬",
            "x": 256,
            "y": 0,
            "w": 256,
            "h": 256
          },
          {
            "i": 2,
            "name": "振翅下压",
            "x": 512,
            "y": 0,
            "w": 256,
            "h": 256
          },
          {
            "i": 3,
            "name": "翻腹沉锚",
            "x": 768,
            "y": 0,
            "w": 256,
            "h": 256
          },
          {
            "i": 4,
            "name": "贴地掠飞",
            "x": 1024,
            "y": 0,
            "w": 256,
            "h": 256
          },
          {
            "i": 5,
            "name": "收翼俯冲",
            "x": 1280,
            "y": 0,
            "w": 256,
            "h": 256
          }
        ],
        "anim": [
          {
            "pose": 0,
            "dur": 170
          },
          {
            "pose": 1,
            "dur": 120
          },
          {
            "pose": 0,
            "dur": 170
          },
          {
            "pose": 2,
            "dur": 120
          },
          {
            "pose": 0,
            "dur": 170
          },
          {
            "pose": 1,
            "dur": 120
          },
          {
            "pose": 0,
            "dur": 140
          },
          {
            "pose": 3,
            "dur": 220
          },
          {
            "pose": 3,
            "dur": 160
          },
          {
            "pose": 4,
            "dur": 150
          },
          {
            "pose": 4,
            "dur": 140
          },
          {
            "pose": 5,
            "dur": 120
          },
          {
            "pose": 5,
            "dur": 120
          },
          {
            "pose": 0,
            "dur": 220
          }
        ]
      },
      "bounds": [
        10,
        22,
        246,
        234
      ],
      "stationId": "map2",
      "fly": true,
      "weakTime": 1.5,
      "hp": 180,
      "color": "#a5dfff"
    }
  ]
},
  chests: {
    "map2_A": {"tag":"A 箱","coins":20,"record":"r3","open":["潮汐记录第 3 页","余烬币 +20"]},
    "map2_B": {"tag":"B 箱","coins":15,"charm":"dualcore","open":["护符「双芯灯」","余烬币 +15"]},
    "map2_C": {"tag":"C 箱","coins":30,"relic":"rl_map2","oilBig":1,"open":["幸存者遗物「桥上的风速计」","余烬币 +30","大灯油 +1"]},
    "map2_supply": {"tag":"补给箱","coins":20,"oilSmall":1,"open":["余烬币 +20","小灯油 +1"]},
    "w2_A": {"tag":"A 箱","coins":20,"record":"r4","open":["潮汐记录第 4 页","余烬币 +20"]},
    "w2_B": {"tag":"B 箱","coins":15,"charm":"emberward","open":["护符「余烬护符」","余烬币 +15"]},
    "w2_C": {"tag":"C 箱","coins":30,"relic":"rl_w2","oilBig":1,"open":["幸存者遗物「炉前工的饭盒」","余烬币 +30","大灯油 +1"]},
    "w2_supply": {"tag":"补给箱","coins":20,"oilSmall":1,"open":["余烬币 +20","小灯油 +1"]},
    "w3_A": {"tag":"A 箱","coins":20,"record":"r5","open":["潮汐记录第 5 页","余烬币 +20"]},
    "w3_B": {"tag":"B 箱","coins":15,"charm":"catseye","open":["护符「猫眼石」","余烬币 +15"]},
    "w3_C": {"tag":"C 箱","coins":30,"relic":"rl_w3","oilBig":1,"open":["幸存者遗物「一只小书包」","余烬币 +30","大灯油 +1"]},
    "w3_supply": {"tag":"补给箱","coins":20,"oilSmall":1,"open":["余烬币 +20","小灯油 +1"]},
    "w4_A": {"tag":"A 箱","coins":20,"record":"r6","open":["潮汐记录第 6 页","余烬币 +20"]},
    "w4_B": {"tag":"B 箱","coins":15,"charm":"oldwatch","open":["护符「旧世怀表」","余烬币 +15"]},
    "w4_C": {"tag":"C 箱","coins":30,"relic":"rl_w4","oilBig":1,"open":["幸存者遗物「没寄出的明信片」","余烬币 +30","大灯油 +1"]},
    "w4_supply": {"tag":"补给箱","coins":20,"oilSmall":1,"open":["余烬币 +20","小灯油 +1"]},
    "w5_A": {"tag":"A 箱","coins":20,"record":"r7","open":["潮汐记录第 7 页","余烬币 +20"]},
    "w5_B": {"tag":"B 箱","coins":15,"charm":"sandbell","open":["护符「沙隐铃」","余烬币 +15"]},
    "w5_C": {"tag":"C 箱","coins":30,"relic":"rl_w5","oilBig":1,"open":["幸存者遗物「沉城站的门牌」","余烬币 +30","大灯油 +1"]},
    "w5_supply": {"tag":"补给箱","coins":20,"oilSmall":1,"open":["余烬币 +20","小灯油 +1"]},
    "w6_A": {"tag":"A 箱","coins":20,"record":"r8","open":["潮汐记录第 8 页","余烬币 +20"]},
    "w6_B": {"tag":"B 箱","coins":15,"charm":"starcore","open":["护符「星芯吊坠」","余烬币 +15"]},
    "w6_C": {"tag":"C 箱","coins":30,"relic":"rl_w6","oilBig":1,"open":["幸存者遗物「零·影的断灯芯」","余烬币 +30","大灯油 +1"]},
    "w6_supply": {"tag":"补给箱","coins":20,"oilSmall":1,"open":["余烬币 +20","小灯油 +1"]},
    w1_A: { tag: 'A 箱', coins: 20, record: 'r1', open: ['潮汐记录《别让风停》', '余烬币 +20'] },
    w1_B: { tag: 'B 箱', coins: 15, charm: 'magnet', open: ['护符「磁石灯芯」', '余烬币 +15'] },
    w1_C: { tag: 'C 箱', coins: 30, relic: 'rl_w1', oilBig: 1, open: ['幸存者遗物「锈蚀的站牌」', '余烬币 +30', '大灯油 +1'] },
    w1_supply: { tag: '补给箱', coins: 20, oilSmall: 1, open: ['余烬币 +20', '小灯油 +1'] },
    map1_A: { tag: 'A 箱', coins: 20, record: 'r2', open: ['潮汐记录《锅炉不是自己炸的》', '余烬币 +20'] },
    map1_B: { tag: 'B 箱', coins: 15, charm: 'gearguard', open: ['护符「回流齿轮」', '余烬币 +15'] },
    map1_C: { tag: 'C 箱', coins: 30, relic: 'rl_map1', oilBig: 1, open: ['幸存者遗物「半张全家福」', '余烬币 +30', '大灯油 +1'] },
    map1_supply: { tag: '补给箱', coins: 20, oilSmall: 1, open: ['余烬币 +20', '小灯油 +1'] }
  },
  lore: {
    "map2_lore1": ["风速计的指针停在同一个刻度。值班人把每一次安全过桥的风都记在背面。"],
    "map2_lore2": ["末班车没有开过桥。交接簿上写着：总闸由值班长手动拉下，桥下仍有人。"],
    "map2_c1": ["风速计的指针停在同一个刻度。值班人把每一次安全过桥的风都记在背面。","你把这段字迹记在灯囊里的纸页上。"],
    "w2_lore1": ["饭盒盖里刻着夜班的名字，里面的米粒已经结成黑色的石头。"],
    "w2_lore2": ["检修单把控制海面的字样划掉了，下面写着：我们只是在维持封印。"],
    "w2_c1": ["饭盒盖里刻着夜班的名字，里面的米粒已经结成黑色的石头。","你把这段字迹记在灯囊里的纸页上。"],
    "w3_lore1": ["书包里只有一本画册。第一页画着海，最后一页画着一扇关紧的门。"],
    "w3_lore2": ["校车窗上有一圈小手印。名单末尾写着：被锁在海底的，也曾经是我们。"],
    "w3_c1": ["书包里只有一本画册。第一页画着海，最后一页画着一扇关紧的门。","你把这段字迹记在灯囊里的纸页上。"],
    "w4_lore1": ["明信片上写着：下雪了，你回来时我去车站接你。邮票还没有贴。"],
    "w4_lore2": ["冻住的广播不断重播：请勿同时重启八座潮汐站，环路过载将唤醒白潮。"],
    "w4_c1": ["明信片上写着：下雪了，你回来时我去车站接你。邮票还没有贴。","你把这段字迹记在灯囊里的纸页上。"],
    "w5_lore1": ["门牌的釉面下露出旧街名。有人把回家的路线一笔笔刻在背面。"],
    "w5_lore2": ["石碑上有两行不同的字：先熄八灯，再点一灯。别把钥匙当成新的锁。"],
    "w5_c1": ["门牌的釉面下露出旧街名。有人把回家的路线一笔笔刻在背面。","你把这段字迹记在灯囊里的纸页上。"],
    "w6_lore1": ["断灯芯旁留着一张纸：我会把最后一段路照亮。若有人找到它，替我带回村里。"],
    "w6_lore2": ["值班簿的落款终于清楚了：岑伯。封环是我下的命令，解环也该由我承担。"],
    "w6_c1": ["断灯芯旁留着一张纸：我会把最后一段路照亮。若有人找到它，替我带回村里。","你把这段字迹记在灯囊里的纸页上。"],
    w1_lore1: ['加油站的价牌还挂在柱子上：92 号 6.8 元。', '数字被人用粉笔改成「今日免费，风大」。'],
    w1_lore2: ['掀翻的轿车后备箱里塞着两只塑料水桶，还有半包没拆的盐。', '有人打算在这里活很久——只是没能活到退潮结束。'],
    w1_c1: ['车厢壁上刻着十一道竖线，前十道划得很深，最后一道只有浅浅一层。', '刻线的末尾有个小小的「等」字。'],
    w1_vane: ['风向标卡死了。你用力把它掰向风口，铁叶「咔」地一声转起来。', '风从标口漏过去，沙面被吹开了一线。'],
    map1_lore1: ['站牌上的线路被雨泡烂了，只剩最后一班：「末班 23:40 · 潮汐站方向」。', '有人用指甲在铁皮上补了一句：「没等到车，但等到了海。」'],
    map1_lore2: ['消防栓被烧成了一根歪钉子，螺口处还挂着半圈融化的红漆。', '地面从这里开始发烫——锅炉已经烧了很多年，没人关过。'],
    map1_c1: ['铁皮柜里塞着一件小人外套，兜里那半张全家福被人小心地压在铁盒盖下。', '照片上只留下两个人，另半边被撕掉了。'],
    map1_valve: ['你握住那只锈死的轮盘，用整个身子的重量才把它转过半圈。', '管道里「咚」地一声，憋住的白汽找到了出口。'],

  },
  relics: {
    "rl_map2": {"name":"桥上的风速计","desc":"风速计的指针停在同一个刻度。值班人把每一次安全过桥的风都记在背面。"},
    "rl_w2": {"name":"炉前工的饭盒","desc":"饭盒盖里刻着夜班的名字，里面的米粒已经结成黑色的石头。"},
    "rl_w3": {"name":"一只小书包","desc":"书包里只有一本画册。第一页画着海，最后一页画着一扇关紧的门。"},
    "rl_w4": {"name":"没寄出的明信片","desc":"明信片上写着：下雪了，你回来时我去车站接你。邮票还没有贴。"},
    "rl_w5": {"name":"沉城站的门牌","desc":"门牌的釉面下露出旧街名。有人把回家的路线一笔笔刻在背面。"},
    "rl_w6": {"name":"零·影的断灯芯","desc":"断灯芯旁留着一张纸：我会把最后一段路照亮。若有人找到它，替我带回村里。"},
    rl_w1: { name: '锈蚀的站牌', desc: '「风蚀站 · 三号潮汐站」——字被风磨掉了一半，只剩风向箭头还看得清。' },
    rl_map1: { name: '半张全家福', desc: '「沸潮站 · 四号潮汐站」的值班柜里找到的。照片缺了一半，剩下的两个人站在锅炉前笑。' }
  },
  charms: {
    "dualcore": {"name":"双芯灯","desc":"进入潮汐站时初始能量 +25","color":"#b98bff"},
    "emberward": {"name":"余烬护符","desc":"受击后的无敌时间 +0.25 秒","color":"#ff6a3d"},
    "catseye": {"name":"猫眼石","desc":"宝箱与木箱余烬币 +25%（余数累积）","color":"#8fe04a"},
    "oldwatch": {"name":"旧世怀表","desc":"技能冷却 -10%","color":"#9fd8ff"},
    "sandbell": {"name":"沙隐铃","desc":"步行移动速度 +6%","color":"#e8c07a"},
    "starcore": {"name":"星芯吊坠","desc":"被动能量恢复 +25%","color":"#b07cff"},
    magnet: { name: '磁石灯芯', desc: '余烬币吸附范围 +80%，拾取速度 +40%', color: '#9fe8ff' },
    windbreak: { name: '防风灯罩', desc: '受击击退距离 -60%', color: '#ffd166' },
    gearguard: { name: '回流齿轮', desc: '翻滚冷却 -15%', color: '#ff9a3d' }
  },
  // 潮汐记录（八页，阅读顺序 风蚀 → … → 暗潮；八站各留下一页）
  records: [
  {
    "id": "r1",
    "title": "《别让风停》",
    "text": "第一页：风蚀站原本靠三组风向标给整座塔供能。风一停，塔就停；塔一停，海就退。\n护站人写道：别让风停。字迹到这里断了，后面是新的笔迹：「风没停，是有人把叶子掰弯了。」"
  },
  {
    "id": "r2",
    "title": "《锅炉不是自己炸的》",
    "text": "第二页：沸潮站的锅炉本来是给全城供热的，靠三只泄压阀轮流放汽。\n护站人写道：汽要是一直憋着，就没人知道塔还在烧。字迹到这里被水泡开了，后面有人补了一句：「不是炸，是有人把阀焊死了。」"
  },
  {
    "id": "r3",
    "title": "《总闸是手动拉下的》",
    "text": "第3页：桥下还有人，值班长却亲手拉下总闸。不是桥坏了，是有人不敢让桥继续向海那边延伸。"
  },
  {
    "id": "r4",
    "title": "《塔不是用来控制海的》",
    "text": "第4页：炉心不是控制海的装置。每一次供能都在收紧封印，把白潮压回海底。"
  },
  {
    "id": "r5",
    "title": "《被锁住的不只是海》",
    "text": "第5页：被锁住的不只是海。那些没能撤离的人，也留在潮汐环里，守着早已没有乘客的站台。"
  },
  {
    "id": "r6",
    "title": "《别让八座塔同时重启》",
    "text": "第6页：八座塔一起重启，力量会重新流向环心。白潮会循着旧路醒来，不能再照原来的顺序点灯。"
  },
  {
    "id": "r7",
    "title": "《先熄八灯，再点一灯》",
    "text": "第7页：先熄八灯，再点一灯。把八枚塔印带回村尾，用一盏人的灯代替整座环的命令。"
  },
  {
    "id": "r8",
    "title": "《落笔人：岑伯》",
    "text": "第8页：落笔人：岑伯。封环的命令由我签下。我以为可以用二十七年的沉默换一座村庄平安。若你读到这里，请到灯塔来，让海回来，也让我说完对不起。"
  },
  {
    "id": "guard_w1",
    "title": "《守卫余响·断线》",
    "text": "断桥风鸢·断线净化后留下了最后一段记忆：潮汐站已经归还给活着的人。余下的路，交给提灯人。"
  },
  {
    "id": "guard_map1",
    "title": "《守卫余响·闷罐》",
    "text": "汽爆兽·闷罐净化后留下了最后一段记忆：潮汐站已经归还给活着的人。余下的路，交给提灯人。"
  },
  {
    "id": "guard_map2",
    "title": "《守卫余响·沉锚》",
    "text": "浮空巨鳐·沉锚净化后留下了最后一段记忆：潮汐站已经归还给活着的人。余下的路，交给提灯人。"
  }
],

  // ==================== 每区 NPC（判据：该区小怪全灭才起身，奖励按 ID 只发一次）====================
  // color 给程序化立绘用（没有专属像素立绘时回退），女性为主的平民视角
  npcs: {
    w1_npc1: {
      zone: 0, name: '柳青', job: '货运调度 · 28',
      color: { robe: '#3f4a5a', trim: '#c8a96a', skin: '#e8c8a2', hair: '#241c16' },
      talkHide: 'w1_npc1_hide', talkDone: 'w1_npc1_done', talkIdle: 'w1_npc1_idle',
      reward: { coins: 8 }
    },
    w1_npc2: {
      zone: 1, name: '周阿婆', job: '拾荒 · 57',
      color: { robe: '#4a4038', trim: '#9a8264', skin: '#d9b795', hair: '#cfc6bb' },
      talkHide: 'w1_npc2_hide', talkDone: 'w1_npc2_done', talkIdle: 'w1_npc2_idle',
      reward: { hint: 'w1_B' }
    },
    w1_npc3: {
      zone: 2, name: '阿海', job: '护栏工 · 19',
      color: { robe: '#2f4a3f', trim: '#c0b06a', skin: '#e0bd94', hair: '#1c1612' },
      talkHide: 'w1_npc3_hide', talkDone: 'w1_npc3_done', talkIdle: 'w1_npc3_idle',
      reward: { oilS: 1 }
    },
    w1_npc4: {
      zone: 3, name: '沈棠', job: '观测员 · 32',
      color: { robe: '#5a4a3a', trim: '#e0c48a', skin: '#eccaa6', hair: '#2a2018' },
      talkHide: 'w1_npc4_hide', talkDone: 'w1_npc4_done', talkIdle: 'w1_npc4_idle',
      reward: { coins: 7 }
    },
    w1_npc5: {
      zone: 4, name: '墨青', job: '测绘员 · 24',
      color: { robe: '#34424f', trim: '#8fb0c0', skin: '#e6c7a1', hair: '#20180f' },
      talkHide: 'w1_npc5_hide', talkDone: 'w1_npc5_done', talkIdle: 'w1_npc5_idle',
      reward: { coins: 6 }
    },
    w1_npc6: {
      zone: 5, name: '何九', job: '前哨老兵 · 46',
      color: { robe: '#403028', trim: '#a07850', skin: '#d8b48e', hair: '#6a6058' },
      talkHide: 'w1_npc6_hide', talkDone: 'w1_npc6_done', talkIdle: 'w1_npc6_idle',
      reward: { coins: 8 }
    }
  },

  // ==================== 对话 ====================
  talk: {
    finale: [{"who":"","text":"【点灯】八枚塔印在灯座上依次熄灭。你把一路带回的余烬，放进村尾唯一的灯。"},{"who":"","text":"【海回来】风穿过断桥。盐味先到了，接着是远处一道细细的浪声。二十七年后，海重新拍上堤岸。"},{"who":"岑伯","text":"【白潮醒来】浪下亮起白色的眼睛。是我把他们留在那里。别再让八座塔替我们守一辈子。"},{"who":"","text":"【提灯人】你把灯压向翻涌的白潮，八枚塔印沿着灯芯合拢。白光沉下去，第一道普通的海浪越过旧潮线。"},{"who":"岑伯","text":"海回来了。留下的人，我们一起记住。谢谢你，提灯人。"},{"who":"","text":"《归潮：海岸余烬》· 八站篇完\n提灯人 / 护站人 / 归潮村的每一个人\n进度已保留。返回村庄后，可以重访八站，寻找遗漏的记录与遗物。"}],
    finale_revisit: [{"who":"","text":"海已经回来了，灯还亮着。你可以重访八座潮汐站，把遗漏的名字带回来。"}],
    "map2_mech": [{"who":"","text":"你重新调整重力锚，沉寂的设备亮起一线光。"}],
    "map2_accept": [{"who":"旧终端","text":"委托已接取：校准两座重力锚。完成后回来领取 40 余烬币。"}],
    "map2_done": [{"who":"旧终端","text":"悬潮站的机关已恢复。40 余烬币已经存入灯囊。"}],
    "map2_camp": [{"who":"","text":"桥墩营地里还有一堆没有熄灭的火。"},{"who":"","text":"生命、能量已回满，进度已保存。"}],
    "map2_pocket_locked": [{"who":"","text":"桥墩值班室的门还锁着。先校准两座重力锚。"}],
    "map2_exit_locked": [{"who":"","text":"塔主还被白潮侵蚀着。净化虚空吞噬者后，这条回村的路才会打开。"}],
    "map2_purify": [{"who":"虚空吞噬者","text":"我守着这座桥，怕最后一个人找不到回家的路。原来路还在。"},{"who":"","text":"白潮从塔主体内退去。你拾起悬潮之印，归潮图上的一处灯位亮了。"}],
    "map2_shortcut_talk": [{"who":"","text":"失重前沿的隔离门打开了，回营地的路更顺畅了。"}],
    "w2_mech": [{"who":"","text":"你重新调整冷却闸，沉寂的设备亮起一线光。"}],
    "w2_accept": [{"who":"旧终端","text":"委托已接取：打开两座冷却闸。完成后回来领取 40 余烬币。"}],
    "w2_done": [{"who":"旧终端","text":"炉心站的机关已恢复。40 余烬币已经存入灯囊。"}],
    "w2_camp": [{"who":"","text":"检修营地里还有一堆没有熄灭的火。"},{"who":"","text":"生命、能量已回满，进度已保存。"}],
    "w2_pocket_locked": [{"who":"","text":"检修站值班室的门还锁着。先打开两座冷却闸。"}],
    "w2_exit_locked": [{"who":"","text":"塔主还被白潮侵蚀着。净化熔炉泰坦·炉心后，这条回村的路才会打开。"}],
    "w2_purify": [{"who":"熔炉泰坦·炉心","text":"炉火不是命令海的声音。它是锁扣咬住时的回声。替我把闸打开。"},{"who":"","text":"白潮从塔主体内退去。你拾起炉心之印，归潮图上的一处灯位亮了。"}],
    "w2_shortcut_talk": [{"who":"","text":"炉渣前沿的隔离门打开了，回营地的路更顺畅了。"}],
    "w3_mech": [{"who":"","text":"你封住菌眼，浑浊的孢雾慢慢散开。"}],
    "w3_accept": [{"who":"旧终端","text":"委托已接取：封住三处菌眼。完成后回来领取 40 余烬币。"}],
    "w3_done": [{"who":"旧终端","text":"育潮站的机关已恢复。40 余烬币已经存入灯囊。"}],
    "w3_camp": [{"who":"","text":"净水营地里还有一堆没有熄灭的火。"},{"who":"","text":"生命、能量已回满，进度已保存。"}],
    "w3_pocket_locked": [{"who":"","text":"半沉校车车厢的门还锁着。先封住三处菌眼。"}],
    "w3_exit_locked": [{"who":"","text":"塔主还被白潮侵蚀着。净化毒沼蟾王·孢母后，这条回村的路才会打开。"}],
    "w3_purify": [{"who":"毒沼蟾王·孢母","text":"我想让他们活下去，就把每一颗孢子都当成种子。请让孩子们能看见海。"},{"who":"","text":"白潮从塔主体内退去。你拾起育潮之印，归潮图上的一处灯位亮了。"}],
    "w3_shortcut_talk": [{"who":"","text":"菌潮前沿的隔离门打开了，回营地的路更顺畅了。"}],
    "w4_mech": [{"who":"","text":"你重新调整暖炉，沉寂的设备亮起一线光。"}],
    "w4_accept": [{"who":"旧终端","text":"委托已接取：点燃两座暖炉。完成后回来领取 40 余烬币。"}],
    "w4_done": [{"who":"旧终端","text":"凝潮站的机关已恢复。40 余烬币已经存入灯囊。"}],
    "w4_camp": [{"who":"","text":"避风营地里还有一堆没有熄灭的火。"},{"who":"","text":"生命、能量已回满，进度已保存。"}],
    "w4_pocket_locked": [{"who":"","text":"解冻列车车厢的门还锁着。先点燃两座暖炉。"}],
    "w4_exit_locked": [{"who":"","text":"塔主还被白潮侵蚀着。净化霜核巨像·凛冬后，这条回村的路才会打开。"}],
    "w4_purify": [{"who":"霜核巨像·凛冬","text":"我把最后一班车冻在这里，以为时间停住，告别就不会来。现在让它走吧。"},{"who":"","text":"白潮从塔主体内退去。你拾起凝潮之印，归潮图上的一处灯位亮了。"}],
    "w4_shortcut_talk": [{"who":"","text":"寒潮前沿的隔离门打开了，回营地的路更顺畅了。"}],
    "w5_mech": [{"who":"","text":"你拂掉石碑上的沙，刻痕亮起微光。"}],
    "w5_accept": [{"who":"旧终端","text":"委托已接取：读出三块石碑。完成后回来领取 40 余烬币。"}],
    "w5_done": [{"who":"旧终端","text":"沉城站的机关已恢复。40 余烬币已经存入灯囊。"}],
    "w5_camp": [{"who":"","text":"背风营地里还有一堆没有熄灭的火。"},{"who":"","text":"生命、能量已回满，进度已保存。"}],
    "w5_pocket_locked": [{"who":"","text":"沙下旧城站厅的门还锁着。先读出三块石碑。"}],
    "w5_exit_locked": [{"who":"","text":"塔主还被白潮侵蚀着。净化沙海巨虫·噬沙后，这条回村的路才会打开。"}],
    "w5_purify": [{"who":"沙海巨虫·噬沙","text":"我吞下城里的沙，只想再挖出一扇门。你替他们记住门牌，就够了。"},{"who":"","text":"白潮从塔主体内退去。你拾起沉城之印，归潮图上的一处灯位亮了。"}],
    "w5_shortcut_talk": [{"who":"","text":"流沙前沿的隔离门打开了，回营地的路更顺畅了。"}],
    "w6_mech": [{"who":"","text":"你重新调整配电箱，沉寂的设备亮起一线光。"}],
    "w6_accept": [{"who":"旧终端","text":"委托已接取：接通三只配电箱。完成后回来领取 40 余烬币。"}],
    "w6_done": [{"who":"旧终端","text":"暗潮站的机关已恢复。40 余烬币已经存入灯囊。"}],
    "w6_camp": [{"who":"","text":"维修营地里还有一堆没有熄灭的火。"},{"who":"","text":"生命、能量已回满，进度已保存。"}],
    "w6_pocket_locked": [{"who":"","text":"维修间与停运车厢的门还锁着。先接通三只配电箱。"}],
    "w6_exit_locked": [{"who":"","text":"塔主还被白潮侵蚀着。净化地铁蛛后·轨蛛后，这条回村的路才会打开。"}],
    "w6_purify": [{"who":"地铁蛛后·轨蛛","text":"轨道没有尽头，是我一直不肯放手。把灯芯带回去，让那个人把话说完。"},{"who":"","text":"白潮从塔主体内退去。你拾起暗潮之印，归潮图上的一处灯位亮了。"}],
    "w6_shortcut_talk": [{"who":"","text":"蛛网前沿的隔离门打开了，回营地的路更顺畅了。"}],

    // —— 风蚀站 · 每区 NPC（柳青 / 周阿婆 / 阿海 / 沈棠 / 墨青 / 何九）——
    w1_npc1_hide: [{ who: '柳青', text: '别过来——沙里还有东西在动，等它们走完再说。' }],
    w1_npc1_done: [
      { who: '柳青', text: '你从村里来？我叫柳青，跑这条线的调度。' },
      { who: '柳青', text: '车翻在这儿三天了，运单还在我手里。公司一个电话都没接。' },
      { who: '柳青', text: '前面废车堆底下压着人，别一脚踩上去——踩着铁皮会塌。' },
      { who: '柳青', text: '我兜里就这些，拿着。走这条线的人，路上不该没钱。' }
    ],
    w1_npc1_idle: [{ who: '柳青', text: '沙小一点我就往东走。你要先到前哨，替我看看那盏火还亮不亮。' }],

    w1_npc2_hide: [{ who: '周阿婆', text: '别出声……那边铁皮底下还钻着两只。' }],
    w1_npc2_done: [
      { who: '周阿婆', text: '这堆车都是我拆的。全村的车，最后都开到这儿来。' },
      { who: '周阿婆', text: '拆到第三排那辆白车时，我抬头看见广告牌上挂着东西——爬上去，值钱。' },
      { who: '周阿婆', text: '我不缺钱。我缺个人听我说这些。' }
    ],
    w1_npc2_idle: [{ who: '周阿婆', text: '广告牌顶上那东西，别摔着。爬的时候踩铁架，别踩招牌。' }],

    w1_npc3_hide: [{ who: '阿海', text: '桥面还在掉渣，等它们散了再过来。' }],
    w1_npc3_done: [
      { who: '阿海', text: '这段护栏是我焊的。焊完第二年，桥就断了。' },
      { who: '阿海', text: '绳子那头是我兄弟。风一大，我就听不见他喊。' },
      { who: '阿海', text: '你身上有火吗？借我一点，我把灯点上——这瓶油给你。' }
    ],
    w1_npc3_idle: [{ who: '阿海', text: '桥那边风是横着刮的。跳之前先看沙往哪边走。' }],

    w1_npc4_hide: [{ who: '沈棠', text: '先别过来。风里还有东西在转。' }],
    w1_npc4_done: [
      { who: '沈棠', text: '沈棠，风蚀站最后一班观测员。编制撤了，仪器还转，我就不走。' },
      { who: '沈棠', text: '三座风向标是我看着立起来的。全亮，风才退。别只看指针，要看沙往哪边跑。' },
      { who: '沈棠', text: '前哨那堆营火我添过柴。你路过就歇一会儿，别硬撑。' }
    ],
    w1_npc4_idle: [{ who: '沈棠', text: '沙丘那边的坡是新长出来的。老图上没有它。' }],

    w1_npc5_hide: [{ who: '墨青', text: '别踩坡顶那道沟！先退回来。' }],
    w1_npc5_done: [
      { who: '墨青', text: '墨青，测绘的。沙丘天天在长，我图上还是三年前的等高线。' },
      { who: '墨青', text: '坡顶那道沟是假的——风把沙掏空了，底下是空腔，踩上去会滑。' },
      { who: '墨青', text: '替我记一条：这一带又高了四十公分。钱不多，算我的测绘费。' }
    ],
    w1_npc5_idle: [{ who: '墨青', text: '往东走坡会降。别在坡尾停，风全从那儿灌进来。' }],

    w1_npc6_hide: [{ who: '何九', text: '退后。它还没走远。' }],
    w1_npc6_done: [
      { who: '何九', text: '何九，前哨的老兵。枪三年前就坏了，我还在守这个口子。' },
      { who: '何九', text: '那只大的冲起来不拐弯。让它先撞空一次，你再打它侧肋。' },
      { who: '何九', text: '省着点灯油。塔主在里头，比外头这些难缠得多。' }
    ],
    w1_npc6_idle: [{ who: '何九', text: '进去吧。我在这儿看着，别让它绕到你背后。' }],

    cenbo_intro: [
      { who: '岑伯', text: '回来了？风把你吹回来的，还是你自己走回来的？' },
      { who: '岑伯', text: '……算了。灯还亮着，就说明你回来了。' },
      { who: '岑伯', text: '断桥头上挂着归潮图。八盏灯，八座潮汐站。你带一枚塔印回来，我就替你点一盏。' },
      { who: '岑伯', text: '第一站是风蚀站。那里的风停了三年，塔主锈钳盘在塔基上，谁靠近就被沙埋。' },
      { who: '岑伯', text: '记住：塔主不是敌人，是被白潮泡烂了的人。把它按回去，别把它打碎。' },
      { who: '岑伯', text: '去吧。回来的时候，别忘了先跟我说一声。' }
    ],
    cenbo_after1: [
      { who: '岑伯', text: '第一盏灯亮了。' },
      { who: '岑伯', text: '风蚀站的风又转起来了，你听见没有？三年了，我第一次听见桥板响。' },
      { who: '岑伯', text: '锈钳……它最后有没有说什么？' },
      { who: '岑伯', text: '……嗯。它说「谢谢」就好。' },
      { who: '岑伯', text: '接下来是沸潮站。锅炉还在烧，站主的名字叫熔岩巨灵。走之前，把灯油备满。' }
    ],
    cenbo_idle: [
      { who: '岑伯', text: '潮汐图上还有七盏黑着的。慢慢来，灯不会跑。' },
      { who: '岑伯', text: '累了就回村。村里的火不熄。' }
    ],
    cenbo_save: [
      { who: '岑伯', text: '（岑伯在潮汐图上记下你的名字）——记好了。' }
    ],
    aman_first: [
      { who: '阿满', text: '哟，提灯人。灯油我这儿有，小灯油回一心，大灯油回满。' },
      { who: '阿满', text: '别嫌贵，退潮之后油比水值钱。' }
    ],
    aman_after1: [
      { who: '阿满', text: '灯亮了，货也敢进了。轻羽靴刚到一双，120 币。' },
      { who: '阿满', text: '穿上它冲刺更利索，跑沙地不打滑。' }
    ],
    aman_idle: [
      { who: '阿满', text: '公路底下埋着我一批货。你要是在风蚀站看见货堆，帮我看看货单还在不在。' }
    ],
    aman_goods_done: [
      { who: '阿满', text: '货单！你还真给我捡回来了。' },
      { who: '阿满', text: '这批货压在沙里三年，能拿回一张纸也算回本。' },
      { who: '阿满', text: '拿着—— 40 币，还有这盏防风灯罩。风大的地方，挨打也不会被吹飞。' }
    ],
    xiaotu_first: [
      { who: '小图', text: '归潮图上的每一盏灯，都对应一页潮汐记录。' },
      { who: '小图', text: '记录是护站人写的，一页一页留在站里。你捡到一页，我就替你抄进图鉴。' },
      { who: '小图', text: '八页凑齐，就能看出这座潮汐环到底是谁先动的手。' }
    ],
    xiaotu_idle: [
      { who: '小图', text: '现在只有一页。剩下的七页，在另外七座站里。' }
    ],
    atie_soon: [
      { who: '阿铁', text: '（阿铁正在把一台旧熔炉拆成零件）' },
      { who: '阿铁', text: '工坊还得等等。等我凑齐齿轮，就能给你的护符开第二个槽。' }
    ],
    lamp_intro: [
      { who: '', text: '断桥头上挂着一张铁皮潮汐图，八个灯位，一圈刻痕。' },
      { who: '', text: '目前只有最左边那盏，还等着被点亮。' }
    ],
    lamp_after1: [
      { who: '', text: '第一盏灯亮着，暖黄的光落在桥板上。' },
      { who: '', text: '剩下七盏还黑着，灯座上蒙着沙。' }
    ],
    beacon_locked: [
      { who: '', text: '灯塔的灯罩被八道铁箍锁着，一道箍对应一枚塔印。' },
      { who: '', text: '八枚塔印凑齐之前，这盏灯点不亮。' }
    ],
    beacon_lit: [
      { who: '', text: '八道铁箍全开了。' }
    ],
    w1_terminal_first: [
      { who: '旧终端', text: '「风蚀站 · 三号潮汐站」——信号断续。' },
      { who: '旧终端', text: '「站况：风向标 0 / 3。塔主：锈钳（侵蚀度 87%）。」' },
      { who: '旧终端', text: '「提示：站灵委托仍在队列中，未有人接取。」' }
    ],
    w1_quest_accept: [
      { who: '旧终端', text: '「委托已接取：让风再转起来。」' },
      { who: '旧终端', text: '「要求：把三座风向标掰回风口。报酬：40 余烬币。」' }
    ],
    w1_quest_done: [
      { who: '旧终端', text: '「委托完成：让风再转起来。」' },
      { who: '旧终端', text: '「风蚀站恢复供能。谢谢你，提灯人。」 40 枚余烬币已存入你的灯囊。' }
    ],
    w1_vane: [
      { who: '', text: '风向标卡死了。你用力把它掰向风口，铁叶「咔」地一声转起来。' },
      { who: '', text: '风从标口漏过去，沙面被吹开了一线。' }
    ],
    w1_purify: [
      { who: '锈钳', text: '……风。风停了多久了？' },
      { who: '', text: '巨蝎的甲壳一寸寸裂开，沙从缝里漏下来。它没有挣扎，只是把钳子慢慢放下。' },
      { who: '锈钳', text: '我把风掰弯了。我以为……把海留住，就不用再听见退潮的声音。' },
      { who: '锈钳', text: '提灯人，把叶子掰回去。让风转。让海……回来。' },
      { who: '', text: '沙暴散了。塔基上留下一枚温热的塔印——风蚀之印。' }
    ],
    w1_pocket_blocked: [
      { who: '', text: '废车大巴的车厢门被沙堵死了。' },
      { who: '', text: '风还没起来，沙就不会退。（先把三座风向标掰回风口）' }
    ],
    w1_pocket_open: [
      { who: '', text: '风起沙退，车厢门露了出来。里面很暗，有股铁锈味。' }
    ],
    w1_chest_locked: [
      { who: '', text: '箱子上了锁，锁眼里全是沙。' }
    ],
    w1_camp: [
      { who: '', text: '营火还温着。有人在不久前还坐在这里。' },
      { who: '', text: '（在这里存档，并把状态回满）' }
    ],
    w1_exit_locked: [
      { who: '', text: '回村的路被沙墙挡着。塔主还盘在塔基上。' }
    ],
    map1_quest_accept: [
      { who: '旧终端', text: '「委托已接取：把汽放干净。」' },
      { who: '旧终端', text: '「要求：松开三只泄压阀。报酬：40 余烬币。附注：别用手掌贴管壁。」' }
    ],
    map1_quest_done: [
      { who: '旧终端', text: '「委托完成：把汽放干净。」' },
      { who: '旧终端', text: '「锅炉压力回到安全线。谢谢你，提灯人。」 40 枚余烬币已存入你的灯囊。' }
    ],
    map1_purify: [
      { who: '熔岩巨灵', text: '……谁把汽放掉了？我听见它走了。' },
      { who: '', text: '巨灵的肩塌下来，炉火从裂缝里一缕缕退去，像退潮。' },
      { who: '熔岩巨灵', text: '我烧了二十七年，怕它冷下去，就一刻也不敢停。' },
      { who: '熔岩巨灵', text: '原来可以停。原来停了，也不会有人冻死。' },
      { who: '', text: '炉心暗了。灰里留下一枚烫手的塔印——沸潮之印。' }
    ],
    map1_pocket_blocked: [
      { who: '', text: '管井的铁门被汽压顶死了。' },
      { who: '', text: '（先把三只泄压阀松开，压力才会降下来）' }
    ],
    map1_camp: [
      { who: '', text: '营火是用烧焦的枕木生的，旁边还摆着两个空罐头。' },
      { who: '', text: '（在这里存档，并把状态回满）' }
    ],
    map1_exit_locked: [
      { who: '', text: '前面的街口被一堵烧熔的铁皮封死了。塔主还在炉心里。' }
    ]
  },

  // ==================== 商店 / 任务 ====================
  shop: {
    aman: [
      { id: 'oilS', name: '小灯油', price: 15, desc: '非战斗时按 Q 喝：回复 1 心（最多带 2 个）', max: 2, kind: 'oilS', color: '#ffd166' },
      { id: 'oilB', name: '大灯油', price: 35, desc: '非战斗时按 F 喝：回复全部生命（最多带 2 个）', max: 2, kind: 'oilB', color: '#ff8fb0' },
      { id: 'feather', name: '轻羽靴', price: 120, desc: '冲刺冷却 -12%（拿到第 1 枚塔印后上架）', needSeal: 1, kind: 'gear', color: '#9fe8ff' }
    ]
  },
  quests: {
    "q_map2": {"id":"q_map2","name":"校准两座重力锚","giver":"悬潮站 · 旧终端","desc":"校准两座重力锚，让支路重新开放。","reward":40,"rewardText":"40 余烬币"},
    "q_w2": {"id":"q_w2","name":"打开两座冷却闸","giver":"炉心站 · 旧终端","desc":"打开两座冷却闸，让支路重新开放。","reward":40,"rewardText":"40 余烬币"},
    "q_w3": {"id":"q_w3","name":"封住三处菌眼","giver":"育潮站 · 旧终端","desc":"封住三处菌眼，让支路重新开放。","reward":40,"rewardText":"40 余烬币"},
    "q_w4": {"id":"q_w4","name":"点燃两座暖炉","giver":"凝潮站 · 旧终端","desc":"点燃两座暖炉，让支路重新开放。","reward":40,"rewardText":"40 余烬币"},
    "q_w5": {"id":"q_w5","name":"读出三块石碑","giver":"沉城站 · 旧终端","desc":"读出三块石碑，让支路重新开放。","reward":40,"rewardText":"40 余烬币"},
    "q_w6": {"id":"q_w6","name":"接通三只配电箱","giver":"暗潮站 · 旧终端","desc":"接通三只配电箱，让支路重新开放。","reward":40,"rewardText":"40 余烬币"},
    q_wind: {
      id: 'q_wind', name: '让风再转起来', giver: '风蚀站 · 旧终端',
      desc: '把风蚀站的三座风向标掰回风口，让风重新转起来。',
      reward: 40, rewardText: '40 余烬币'
    },
    q_boiler: {
      id: 'q_boiler', name: '把汽放干净', giver: '沸潮站 · 旧终端',
      desc: '松开沸潮站的三只泄压阀，让憋了二十七年的锅炉把汽放掉。',
      reward: 40, rewardText: '40 余烬币'
    },
    q_aman_goods: {      id: 'q_aman_goods', name: '埋在公路下的货箱', giver: '阿满',
      desc: '在风蚀站前哨营地的货堆里找到货单，带回村里交给阿满。',
      reward: 40, rewardText: '40 余烬币 + 护符「防风灯罩」'
    }
  }
};

