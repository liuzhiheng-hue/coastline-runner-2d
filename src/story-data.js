/* 《归潮：海岸余烬》剧情数据层（纯数据，无逻辑）
 * 断潮纪元 27 年，大退潮后海床露出，九座潮汐站组成「潮汐环」，锁着海底的「白潮」。
 * 本文件只放：场景、NPC、对话、任务、商店、宝箱、机制、护符、遗物、记录。
 * 逻辑全部在 src/adventure.js 的故事模块里（doInteract / updateStory / renderStory）。
 */
window.__STORY__ = {
  meta: {
    title: '归 潮',
    sub: '海 岸 余 烬',
    tag: '断潮纪元 27 年 · 第一章「让风再转起来」',
    ver: 'M1'
  },
  // 开局五选一（沿用现有英雄解锁状态：赤霄 / 凛晶 / 夜织 / 量子·跃 / 雷戈）
  startHeroes: ['chixiao', 'linjing', 'yezhi', 'liangzi', 'leige'],
  // 八站顺序与章节（M1 只开放第一站）
  stations: [
    { id: 'w1', name: '风蚀站', boss: '沙暴巨蝎·锈钳', chapter: 1, seal: '风蚀之印', open: true },
    { id: 'map1', name: '沸潮站', boss: '熔岩巨灵', chapter: 1, seal: '沸潮之印', open: false },
    { id: 'map2', name: '悬潮站', boss: '虚空吞噬者', chapter: 1, seal: '悬潮之印', open: false },
    { id: 'w2', name: '炉心站', boss: '熔炉泰坦·炉心', chapter: 2, seal: '炉心之印', open: false },
    { id: 'w3', name: '育潮站', boss: '毒沼蟾王·孢母', chapter: 2, seal: '育潮之印', open: false },
    { id: 'w4', name: '凝潮站', boss: '霜核巨像·凛冬', chapter: 2, seal: '凝潮之印', open: false },
    { id: 'w5', name: '沉城站', boss: '沙海巨虫·噬沙', chapter: 3, seal: '沉城之印', open: false },
    { id: 'w6', name: '暗潮站', boss: '地铁蛛后·轨蛛', chapter: 3, seal: '暗潮之印', open: false }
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
    id: 'w1',
    mapKey: 'maps/w1_highway.webp',
    name: '风蚀站',
    sub: '废土公路 · 锈蚀黄昏',
    accent: '#ff9a3d',
    theme: 'highway',
    pstyle: 'slab',
    gstyle: 'asphalt',
    boss: 'scorpion',
    bossName: '沙暴巨蝎·锈钳',
    weather: { type: 'none', name: '', wind: 60, dark: 0 },
    tint: ['rgba(52,36,18,0.5)', 'rgba(92,58,28,0.14)', 'rgba(24,13,7,0.58)'],
    fog: 'rgba(150,100,60,0.25)',
    spawnX: 190,
    zones: [
      { name: '入口公路', sub: '风把路牌吹成了斜的', x0: 0, x1: 400 },
      { name: '废车坟场', sub: '铁皮上落满了沙', x0: 400, x1: 800 },
      { name: '断桥峡谷', sub: '桥面断了一半', x0: 800, x1: 1200 },
      { name: '前哨营地', sub: '还有人在这里留了火', x0: 1200, x1: 1500 },
      { name: '沙暴前线', sub: '站主的呼吸越来越近', x0: 1500, x1: 1800 },
      { name: '巨蝎巢穴', sub: '锈钳盘在塔基上', x0: 1800, x1: 2900 }
    ],
    platforms: [
      { x: 80, y: 470, w: 170 }, { x: 270, y: 420, w: 120 }, { x: 480, y: 468, w: 170 },
      { x: 560, y: 396, w: 110 }, { x: 640, y: 330, w: 90 }, { x: 880, y: 456, w: 160 },
      { x: 960, y: 384, w: 110 }, { x: 1050, y: 316, w: 90 }, { x: 1210, y: 462, w: 150 },
      { x: 1360, y: 400, w: 130 }, { x: 1600, y: 446, w: 140 }, { x: 1700, y: 376, w: 90 }
    ],
    objects: [
      { kind: 'terminal', sid: 'w1_terminal', x: 150, y: null, name: '旧终端' },
      { kind: 'chest', sid: 'w1_A', x: 520, y: 468, tag: 'A 箱' },
      { kind: 'vane', sid: 'w1_vane1', x: 618, y: 468, name: '风向标 1' },
      { kind: 'lore', sid: 'w1_lore1', x: 470, y: null, name: '加油站价牌' },
      { kind: 'lore', sid: 'w1_lore2', x: 760, y: null, name: '翻倒轿车的后备箱' },
      { kind: 'gate', x: 900, y: 384, h: 92 },
      { kind: 'vane', sid: 'w1_vane2', x: 990, y: 384, name: '风向标 2' },
      { kind: 'chest', sid: 'w1_B', x: 1080, y: 316, tag: 'B 箱', hi: 1 },
      { kind: 'campfire', sid: 'w1_camp', x: 1300, y: 462, name: '营火' },
      { kind: 'chest', sid: 'w1_supply', x: 1380, y: 462, tag: '补给箱' },
      { kind: 'questbox', sid: 'w1_questbox', x: 1420, y: null, name: '货堆' },
      { kind: 'pocket', sid: 'w1_pocket', x: 1530, y: null, name: '废车大巴车厢' },
      { kind: 'vane', sid: 'w1_vane3', x: 1640, y: 446, name: '风向标 3' },
      { kind: 'lever', sid: 'w1_shortcut', x: 1780, y: null, gate: 0 },
      { kind: 'exit', sid: 'w1_exit', x: 2790, y: null, name: '回村的路' }
    ],
    // 场上有名有姓的怪（精英放大 1.6 倍 + 词缀 + 头顶名字）
    mobs: [
      { kind: 'hyena', x: 470 }, { kind: 'hyena', x: 545 }, { kind: 'drone', x: 640 },
      { kind: 'hyena', x: 870 }, { kind: 'hyena', x: 950 }, { kind: 'golem', x: 1040 },
      { kind: 'hyena', x: 1580, elite: true, name: '迅捷沙豺', affix: 'swift' },
      { kind: 'golem', x: 1680 }, { kind: 'drone', x: 1755 }
    ],
    // 侧袋微场景（1 屏内景角，限制 x 范围 + 深色遮罩）
    pocket: {
      name: '废车大巴 · 车厢',
      sub: '沙从窗缝里漏进来',
      spawnX: 240, minX: 40, maxX: 780,
      platforms: [{ x: 60, y: 470, w: 720 }],
      objects: [
        { kind: 'chest', sid: 'w1_C', x: 560, y: 470, tag: 'C 箱' },
        { kind: 'lore', sid: 'w1_c1', x: 680, y: 470, name: '车厢里的字' },
        { kind: 'exit', sid: 'w1_pocket_exit', x: 110, y: 470, name: '下车' }
      ]
    }
  },

  // ==================== 宝箱 / 调查点 / 记录 ====================
  chests: {
    w1_A: { tag: 'A 箱', coins: 20, record: 'r1', open: ['潮汐记录《别让风停》', '余烬币 +20'] },
    w1_B: { tag: 'B 箱', coins: 15, charm: 'magnet', open: ['护符「磁石灯芯」', '余烬币 +15'] },
    w1_C: { tag: 'C 箱', coins: 30, relic: 'rl_w1', oilBig: 1, open: ['幸存者遗物「锈蚀的站牌」', '余烬币 +30', '大灯油 +1'] },
    w1_supply: { tag: '补给箱', coins: 20, oilSmall: 1, open: ['余烬币 +20', '小灯油 +1'] }
  },
  lore: {
    w1_lore1: ['加油站的价牌还挂在柱子上：92 号 6.8 元。', '数字被人用粉笔改成「今日免费，风大」。'],
    w1_lore2: ['掀翻的轿车后备箱里塞着两只塑料水桶，还有半包没拆的盐。', '有人打算在这里活很久——只是没能活到退潮结束。'],
    w1_c1: ['车厢壁上刻着十一道竖线，前十道划得很深，最后一道只有浅浅一层。', '刻线的末尾有个小小的「等」字。'],
    w1_vane: ['风向标卡死了。你用力把它掰向风口，铁叶「咔」地一声转起来。', '风从标口漏过去，沙面被吹开了一线。']
  },
  relics: {
    rl_w1: { name: '锈蚀的站牌', desc: '「风蚀站 · 三号潮汐站」——字被风磨掉了一半，只剩风向箭头还看得清。' }
  },
  charms: {
    magnet: { name: '磁石灯芯', desc: '余烬币吸附范围 +80%，拾取速度 +40%', color: '#9fe8ff' },
    windbreak: { name: '防风灯罩', desc: '受击击退距离 -60%', color: '#ffd166' }
  },
  // 潮汐记录（八页，阅读顺序 风蚀 → … → 暗潮；M1 只能拿到第一页）
  records: [
    { id: 'r1', title: '《别让风停》', text: '第一页：风蚀站原本靠三组风向标给整座塔供能。风一停，塔就停；塔一停，海就退。\n护站人写道：别让风停。字迹到这里断了，后面是新的笔迹：「风没停，是有人把叶子掰弯了。」' },
    { id: 'r2', title: '《锅炉不是自己炸的》', locked: true },
    { id: 'r3', title: '《总闸是手动拉下的》', locked: true },
    { id: 'r4', title: '《塔不是用来控制海的》', locked: true },
    { id: 'r5', title: '《被锁住的不只是海》', locked: true },
    { id: 'r6', title: '《别让八座塔同时重启》', locked: true },
    { id: 'r7', title: '《先熄八灯，再点一灯》', locked: true },
    { id: 'r8', title: '《落笔人：岑伯》', locked: true }
  ],

  // ==================== 对话 ====================
  talk: {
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
    q_wind: {
      id: 'q_wind', name: '让风再转起来', giver: '风蚀站 · 旧终端',
      desc: '把风蚀站的三座风向标掰回风口，让风重新转起来。',
      reward: 40, rewardText: '40 余烬币'
    },
    q_aman_goods: {
      id: 'q_aman_goods', name: '埋在公路下的货箱', giver: '阿满',
      desc: '在风蚀站前哨营地的货堆里找到货单，带回村里交给阿满。',
      reward: 40, rewardText: '40 余烬币 + 护符「防风灯罩」'
    }
  }
};
