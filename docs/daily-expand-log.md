# 每晚扩图日志

规则来源：`docs/每日扩图设计方案.md`（v1.4）。本文件按「一晚一节」记录实际施工内容、验证结果与降级项。

## 2026-12-28 · 风蚀站（w1）扩长 + 地形层 + 三层视差 + 每区 NPC

**开工前置**：`git status` 干净，远端 `e99199f`，上一轮（沸潮站/悬潮站美术）已提交，无并发改动。

### 改动清单

| 项 | 改前 | 改后 |
| --- | --- | --- |
| 风蚀站世界长度 | 2900 | 3700（`bossX:3700`，Boss 房 2600–3700） |
| 区数 | 6 段（0/400/800/1200/1500/1800） | 7 段（新增「沙丘斜坡带」1500–2300） |
| 地形 | 全图平地 `GY=505` | `map.terrain` 三段：1620→1820 上坡到 470（≈10°）、1820→1980 台地 470、1980→2100 下坡回 505（≈16°） |
| 背景 | 一张 1280×720 静态图 | `bgLayers`：远 0.12（封顶位移）、中 0.42、近 0.80；中近景用现有道具剪影 |
| 每区 NPC | 无 | w1 六位：柳青 / 周阿婆 / 阿海 / 沈棠 / 墨青 / 何九（4 女 2 男） |
| 小怪 | 9 只（精英迅捷沙豺在 1580） | 11 只（新增 hyena 1560、drone 2240；精英挪到 2380，golem 2480、drone 2555） |
| 一次性物件 | pocket 1530 / vane3 1640 / lever 1780 / exit 2790 | pocket 2330 / vane3 2440 / lever 2580 / exit 3590（x≥1500 统一 +800，ID 不变 → 存档安全） |

### 引擎改动（`src/adventure.js`，以函数名为准）

- 新增 `storySetGeom(def)`：按站重算 `BOSS_X`（默认 2900）、`P_MAX_X`、`BOSS_AWAKE_X`（默认 1800）、`BOSS_CAM`、`BOSS_ARENA_L`、`WORLD_W`，在 `storyBuildScene()` 里调用一次。
- 新增 `groundYAt(x)`：`map.terrain` 线性段插值；无字段返回 `GY`。玩家落地、脚下贴地、平台脱边、出生 y 全部改用它。
- `drawGround()`：铺完地面带后叠加「仅抬高」的地形层，每 8px 一列取 `lift = GY - groundYAt(wx)`，`T[0]` 九参数 `drawImage` 画 8px 竖切片，顶边压 `pal.rim` 3px，立面加 `rgba(0,0,0,0.16)` 侧影。
- `drawBackground()`：`bgLayers.on` 时远景用整幅图 + 12% 溢出 + 位移封顶；新增 `drawBgPropLayer(ctx, list, par, alpha)` 画中/近景剪影（±240px 剔除）。
- `storyTalkNpc()` 首行分流 `SD.npcs[sid]` → `storyZoneNpc()`；新增 `storyZoneAlive(zi)`、`storyZoneNpc(it, d)`（活怪只说 `talkHide`；已领奖说 `talkIdle`；否则记 `flags['npc:'+sid]` 并发奖励）。
- `storyW1Props`：沙墙/塔影三处裸坐标改 `BOSS_X - 40/26/0`，旧桶 1606→2406。
- `storyDebug()` 增补 `pos(x)` / `dbgNpc(sid)` / `clearMobs()` / `heal()`。

### 数据改动（`src/story-data.js`）

- `w1.zones` 7 段、`w1.terrain` 3 段、`w1.bgLayers`、`w1.bossX/bossAw`、`w1.exitX`。
- `w1.objects` 追加 6 个 `kind:'npc'`（w1_npc1~6）；`npcs` 数据块（zone/名字/职业/立绘配色/三档对白 key/奖励）；`talk` 新增 18 条对白。
- **修掉一个真 bug**：这 18 条 NPC 对白第一版被误写进 `lore` 块（不是 `talk`），导致按 E 跟 NPC 说话「什么都不弹」。已整体搬进 `talk:` 并验证。

### 验证

- `node --check src/adventure.js` / `node --check src/story-data.js` → 0。
- `node tools/smoke_story.js`（无头冒烟，最小 DOM 垫片）：标题→选英雄→归潮村→岑伯对话→进风蚀站→一路向右交互→地形抽查→存档，**errors 为空**。
  - 地形：`x=1700 y=491`、`x=1900 y=470`、`x=2069 y=496`、`x=2300 y=505`，`worldW=3700`，不陷不飞。
  - NPC 两档：有活怪时四位只说拒绝语、余烬币不动（5）；`clearMobs()` 后说 `talkDone`，币 5→12→18（沈棠 7 + 墨青 6），周阿婆/阿海给的是线索与小灯油。
  - 交互：风向标、补给箱、调查点都能开且给奖；存档写 `coast_story_v1` 348 字节。
- `python build_adventure.py story` → `归潮海岸余烬.html` 8.72 MB（素材 566→359，8451 KB base64）。

### 降级项（今晚没做完，如实记录）

1. **新小怪「沙下埋哨」未实现**：需要 4 帧独立素材 + 新 AI 分支 `ambush`，与「只加可选字段不改 AI」冲突，按设计文档降级顺序划到下一轮。
2. **地形抬高段不放怪**：小怪 y 计算整链仍硬用 `GY`（约 10 余处），台地 1820–1980 只放 NPC 墨青（显式 y=470），不放 mob。
3. NPC 仍是程序化立绘 + `npcs[].color`，未接 pixel-search 人形底图。

### 待办（下一轮）

- 沙下埋哨（或先做 mob 的 `groundYAt` 适配，再谈台地刷怪）。
- NPC 立绘换 16×16 像素人形（每站 2–3 套底图复用）。【2026-12-29 更新：已在 `0529cf0` 换成素材库真图默认选角，待恒哥最终确认】
- 悬潮站（map2）按同一套「偏移表 + 地形 + 视差 + 6 NPC」扩一版。

## 2026-12-29 · 风蚀站美术返修：背景去重（未扩图、未加怪）

**优先级**：恒哥 12-28 指示「先把美术修干净」，暂停 map1 机械轮换；施工单见 `docs/每日设计方案/2026-12-29.md`。

| 项 | 改前 | 改后 |
| --- | --- | --- |
| w1 `bgLayers.mid/near` | mid 8 个仙人掌/枯树/栅栏（s32–46），near 空 | `[]` / `[]`，仅保留 far 0.12 + tint/fog |
| 世界长度 / 地形 / 分区 | 3700；terrain 三段；7 区 | 不变 |
| 玩法实体与一次性 ID | 终端/宝箱/风向标/营火/货堆/侧袋/拉杆/出口/6 NPC/怪 | 全部不动 |
| NPC 素材 | 程序色块（12-28） | `0529cf0` 已接 `Angais/pixel-art-atlas-1.4m` 真图（默认 woman_18/woman_26/worker_16/woman_01/girl_25/soldier_00），待选角确认 |

**背景判断**：`w1_highway.webp` 已自带电线杆/护栏/废车/枯树/广告牌/油桶/轮胎，叠加件与原画重复；mid 0.5、far 0.12、地面 1.0 视差速度不一致导致漂移，坡段固定 GY 贴不齐。素材 PNG 与 `STORY_ART` key 保留，可回填回退。

**验证**：`node --check src/adventure.js` / `src/story-data.js` 均 0；`node tools/smoke_story.js` 结尾 `OK`、`errors=[]`；`python build_adventure.py story` 成功，`归潮海岸余烬.html` 8.73 MB。

**未做（挂起等点单）**：远景长卷无缝循环、mob `groundYAt` 适配、沙下埋哨、map2 开放范围、NPC 最终选角。

**提交**：本次 `art(story)` 本地提交，**未 push**，等恒哥实测同意。

## 2026-12-29 · WP-BUG-01 小怪地形适配

| 工作包 | 改动 | 验证 | 回退 |
| --- | --- | --- | --- |
| WP-BUG-01 | 统一小怪出生/移动/命中/投射物/绘制/阴影/血条/掉落的地形基准；投石按目标高度落地 | 语法、原冒烟及新增地形回归均 OK；Chrome 5 张截图、errors=[]；离线包 9154467 字节，增 1107 字节 | git revert 本轮提交 |

已完成此前挂起的小怪 groundYAt 债务。测试临时放置台地 drone 和斜坡 wolf，无配置残留；w1 原有 11 只怪、3700px 世界长度、战斗数值、奖励及一次性 ID 不变。截图目录：docs/shots/2026-12-29-wp-bug-01/。

文档：README、当日方案同步；新增 AGENTS.md 保存用户的提交后自动清理副本要求。本轮本地提交，不 push。其余工作包、NPC 选角、背景长卷继续待后续轮次。

## 2026-12-30 · 八站续玩、背景比例与首章新怪

完成昨天遗留的背景比例修正与八站续玩。新增六站完整玩法数据，0/3/6 印门槛、旧两印存档进入悬潮、出口回村自动选站、八印灯塔终章与重访已接通。w1 保持 3700px；新六站 3800px，沉城/暗潮 3900px。

移除沸潮微型棚屋、候车亭与风蚀重复微型建筑，换图不残留旧提示。首章新增 6 小怪、3 可选守卫及 9 WAV；守卫给 20 币与记录、不加塔印。余下 10 小怪和 5 守卫仅归档，未新增专用埋伏/吊挂 AI。

两个源文件 node --check、原 smoke_story、test_story_terrain、test_story_progression、story 构建均通过。八站回归获得 8 印、全部站灵委托完成、135 个唯一交互 ID、前三守卫标记与终章完成，errors=[]。覆盖旧两印档、支路保存恢复、守卫失败重试、奖励去重、六护符、暂停与旧存档隔离。Node 垫片没有 AudioContext，会打印一次可恢复提示；真实浏览器没有运行异常。

Chrome 检查开发页、file 离线页、三守卫、终章、844×390 触屏布局与旧 adventure.html。380 个图片 key 无加载失败，9 段 WAV 的离线 data URI 实际播放推进。证据在 docs/shots/2026-12-30-eight-stations/browser-result.json，46 张截图。自动测试使用调试传送与伤害，未进行人工全流程难度通关或移动真机性能验收。

离线包 9,154,467 → 9,668,607 字节（9.22 MiB），增加 514,140 字节（502.1 KiB），低于本轮 1 MiB 增量预算。

设计单 docs/每日设计方案/2026-12-30.md；素材清单 docs/新怪素材包/接入状态.md。已 fetch 核对远端，无待合并提交。主仓库直接施工，本地提交不 push，提交后清理临时文件，用户已有未跟踪资料保留。

## 2026-12-30 · 机关素材返修

用户反馈暖炉及同类机关是粗糙占位图，本轮为一个美术替换包：从 pixel-search-zh 选择5张 CC0 源图，生成10张双状态PNG，替换后五站13处机关。菌眼按育潮站封闭菌眼任务选菌类；暖炉和石碑加至112px，其余按80–104px配置。贴地锚点、名称及状态说明统一，玩法数据不变。

src/adventure.js语法、smoke_story、test_story_terrain、test_story_progression通过。Chrome开发版/断网离线版各28项通过，13处真实交互与贴地检查、存档恢复、844×390触屏仿真；errors=[]。素材来源见 docs/机关素材/2026-12-30/README.md，截图与报告见 docs/shots/2026-12-30-mechanism-art/。

成品9674564字节，比9668607字节基线增加5957字节。直接在主仓库修改，不创建施工副本；本地提交后清理本轮临时检索目录、浏览器profile和脚本，不push。回退用git revert对应美术提交。
