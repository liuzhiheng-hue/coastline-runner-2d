# 性能风险剖析 · 海岸疾跑 冒险版（Phase 6 打磨 / Lean 评审）

- 评审人：程基岩（engineering-lead · 技术负责人）
- 评审对象：`src/adventure.js`（3375 行 / 185,978 字符）、`src/style.css`、`adventure.html`、产物 `海岸疾跑冒险版.html`
- 目标平台：Web + 手机横屏浏览器（单文件离线，也可静态托管）
- 目标帧率：60 fps（16.7 ms/帧）
- 冻结范围：跑酷版（`src/game.js` / `index.html` / `build.py` / `海岸疾跑2D.html`）不在本次评审内
- 约束：只读源码与产物；本报告所有测量脚本落在 `production/polish/engineering/tools/`

---

## 0. 结论摘要（先看这 5 条）

| # | 风险 | 证据 | 级别 |
| --- | --- | --- | --- |
| R1 | **每帧像素覆盖 ≈ 6.4 屏**（play 场景），移动端 60fps 的瓶颈是 GPU 填充率，不是 JS | `measure_frame_cost.js`：fillRect 4.17 屏 + drawImage 2.24 屏 | P0 |
| R2 | **54% 的初始解码量（16.5MB / 24.3MB）来自 3 张 1600×900 地图，而一局只用 1 张**；菜单出现前要等 150 张图全解码完 | `loadImages` 87-97、`startLoading` 3350-3355 | P0 |
| R3 | **无任何对象上限 + 无视锥裁剪**：`G.fx / G.parts / G.texts / G.orbs / G.warnRings / G.meteors / G.mobs` 全部 `push` 无 cap；`drawMobs` 2448 / `drawFxLayer` 2676 不做相机裁剪；高压模拟 58s 后 `mobs` 涨到 40 | 实测见 §3.4 | P0 |
| R4 | **每帧新建 ~15 个渐变对象 + 70 次 fillText（其中带阴影的会画 2 遍）+ ~1830 次 Canvas API 调用** | `measure_frame_cost.js` play 场景 | P1 |
| R5 | **`img.decode()` 缺失**：150 张 data URI 图片在首次 `drawImage` 时同步解码，首帧卡顿不可控 | `loadImages` 87-97 | P1 |

JS 逻辑本身非常轻（Boss 战链路纯 `update` 0.015 ms/步，桌面 V8）。**优化重点应放在「少画」和「少解」，不要动逻辑。**

---

## 1. 测量方法与工具（可复现）

全部脚本只读仓库，输出到 stdout，不写仓库任何文件。

| 脚本 | 作用 | 运行命令 |
| --- | --- | --- |
| `tools/measure_bundle.js` | 解析单文件：体积构成（base64 / JS / CSS）、gzip / brotli 后大小、素材清单与解码内存、与 `src/` 是否一致 | `node production/polish/engineering/tools/measure_bundle.js` |
| `tools/verify_build_logic.js` | 复算 `build_adventure.py` 白名单逻辑：`collectKeys()` 结果、缺失 key、未内联素材、FX 名单一致性、CRLF、替换锚点 | `node production/polish/engineering/tools/verify_build_logic.js` |
| `tools/measure_frame_cost.js` | **在 node `vm` 里用 mock Canvas2D 真跑 `src/adventure.js`**，统计每帧 API 调用量、渐变数、填充面积（按 translate 栈裁到画布内）、峰值对象数、堆分配 | `node --expose-gc production/polish/engineering/tools/measure_frame_cost.js` |
| `tools/measure_frame_cost.out.txt` | 上面脚本的原样输出（留作证据） | — |

**方法学声明（重要）**
- mock ctx **不做光栅化**，所以「ms/帧」只代表 **JS 侧（逻辑 + Canvas 调用开销）**，不代表 GPU 成本；`像素覆盖/帧` 是 GPU 填充率的代理指标，不是实测耗时。
- 没有在真机 / Chrome DevTools Performance 中跑过（本次约束无浏览器自动化授权），因此所有帧预算结论标注为「估算，需真机验证」。
- 对象峰值来自确定性的模拟（固定步长 16ms、强制出招节拍），非随机重放。

---

## 2. 基线数据（实测）

### 2.1 产物体积构成（`海岸疾跑冒险版.html`，2,419,198 B = 2.31 MB）

| 部分 | 大小 | 占比 |
| --- | --- | --- |
| `window.__ASSET_DATA__`（150 个 data URI，JSON） | 2,216,966 字符 | **91.6%** |
| 游戏代码 `#game-code` | 185,978 字符 | 7.7% |
| CSS（内联 `<style>`） | 1,557 字符 | 0.06% |

- 其中 base64 正文 2,206,616 字符 → 对应原始素材 **1,654,803 B（1.58 MB）**，base64 膨胀约 33%。
- `gzip -9` → 1,706,461 B（1.63 MB，压缩率 0.705）；`brotli -11` → 1,630,980 B（1.56 MB）。**gzip 只能压掉 30%**，因为 PNG/WebP 已经压缩过，base64 又破坏了字节分布。
- 素材目录分布（已内联的 150 张）：`fx` 21 张 585 KB（36%）· `maps` 3 张 547 KB（34%）· `sprites` 126 张 484 KB（30%）。
- 解码后 RGBA 估算 **24.3 MB**（4 B/px，无 mip）：3 张地图各 1600×900 = 5.5 MB（合计 16.5 MB，占 68%）；单张最大 `maps/map1_ruin_city.webp` 5.5 MB；`fx/*` 普遍 300×288 ≈ 0.3 MB/张。

### 2.2 加载与首屏预算（估算）

| 链路 | 4G 良好（8Mbps，gzip） | 4G 一般（4Mbps，gzip） | 4G 弱（1.5Mbps，gzip） | 静态托管未开 gzip（4Mbps） |
| --- | --- | --- | --- | --- |
| 传输 | ~1.7 s | ~3.4 s | ~9.0 s | ~4.8 s |

- 传完之后还要：解析 2.31MB HTML + 186KB JS（ES5，无 transpile，解析快）→ **150 张 data URI 的 base64 解码 + 位图解码**；然后菜单才出现（`startLoading` → `finishLoad` → `enterMenu`，3350-3355 / 3344-3349）。
- **关键结构问题**：菜单只需要 5 个英雄的 `idle` 帧 + 3 张地图缩略，但代码把「一局会用到的全部 150 张」一次性 `Promise.all` 加载完才进菜单（87-97）。这意味着「首屏可玩」= 全量加载，而不是渐进加载。
- 结论：4G 一般条件下 **首屏可玩 ≈ 4–6 s**（1.0–2.5 s 是传输，其余为解码与解析）。

### 2.3 每帧绘制负载（mock 实测，60fps 下的稳定态）

| 场景 | API 调用/帧 | drawImage | fillRect | fillText | strokeText | 新建渐变 | save/restore | 像素覆盖/帧 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 菜单 | 628 | 9 | 3 | 63 | 2 | 1 | 59 / 59 | 4.15 屏 |
| 关卡战斗 | 1832 | 11.5 | 339 | 70.7 | 15 | **14.7** | 97.6 / 97.6 | **6.42 屏** |
| Boss 战（弹幕+陨石+特效） | 1548 | 10.1 | 229 | 76.4 | 13.9 | 11.2 | 91.5 / 91.5 | **6.90 屏** |
| 通关结算面板 | 1576 | 5 | 202 | 90 | 7 | 11 | 89 / 89 | 6.04 屏 |

- 6.4 屏 ≈ **5.9 M 像素/帧**，60fps ≈ **355 M 像素/秒的混合填充**（含 `lighter` 叠加、渐变、alpha）。中端手机 GPU 在开启混合 + 渐变时有效吞吐大致在 300–600 Mpx/s 量级 → **这正是 R1 的量化依据**（估算，需真机确认）。
- 渐变创建点全部落在每帧渲染路径：`2064 sky` / `2091 fog` / `2098 光柱×3` / `2115 统一压暗` / `2128 平台(每个平台 1 个)` / `2144 地面` / `2168 地面底部暗角` / `2821 Boss 血条` / `2849 HUD 底部渐变` / `2943 菜单渐变`。
- 文字：`txt()` 417-431 每次 `save()` + 拼 font 字符串 + **默认画两遍 fillText（阴影 + 本体）**，可选第三遍 `strokeText`。每帧 ~70–90 次 fillText，中文走系统字体回退链（`FONT` 55 行），首次出现的字号会触发字形图集生成 → **首帧卡顿源**。
- JS 侧耗时（mock，无光栅）：战斗 0.68 ms/帧、Boss 0.40 ms/帧（桌面 V8）；纯逻辑 `update` 0.015 ms/步；Boss 战稳态堆分配 ≈ **0.1–0.3 KB/帧存活 / ~1.9 KB/帧含短命对象**（GC 压力很低，**不是问题**）。

### 2.4 对象峰值（高压模拟，58 s，每 0.62 s 一次 Boss 出招，玩家无敌不击杀）

```
fx=16  parts=67  texts=1  orbs=3  warn=6  meteors=3  rocks=3  timers=1  mobs=40
Boss 死亡瞬间：fx=8  parts=40  texts=1
```
- `mobs=40` 是「召唤不清理」的堆积结果：`executeBossAttack('summon')` 1263-1264 每次 `spawnMob` 两只，`G.mobs` 无上限。
- 所有数组（`fx/parts/texts/orbs/warnRings/meteors/rocks/mobs`）**都没有长度上限**，只靠生命周期自然淘汰。

---

## 3. 风险清单（按优先级）

> 「收益」是估算区间，**必须真机复核**；「成本」按单人开发估。

### P0-1 · 每帧像素覆盖 6.4 屏（背景三层 + 4 次全屏渐变叠加）
- **证据**：`drawBackground` 2052-2118（远景 2560×1440 `2062`、天空渐变 `2064`、中景 2048×1152 `2071`、近景剪影循环 `2077-2088`、雾带 `2091`、3 道 `lighter` 光柱 `2096-2102`、26 颗飘尘 `2106-2112`、统一压暗 `2115`）；`drawGround` 2142-2171（地面渐变 + 底部暗角）；`drawHud` 2849 底部渐变。
- **影响**：这是 60fps 预算的主要消耗方。`.style.css` 22-35 里 canvas 是 1280×720 后备缓冲靠 CSS 放大（**这个决定是对的**，省了 2–4 倍像素），所以填充率的量就是 921,600 px/屏。
- **建议（按性价比排序）**
  1. **把「天空 + 雾带 + 统一压暗」合并成 1 张 per-zone 缓存位图**（进 zone 时渲染一次到离屏 canvas，之后 1 次 `drawImage`）。当前是 3 次全屏渐变填充 → 1 次纯色 blit，估算省 1.5–2 屏覆盖（约 25–30% 填充量）。成本 ≈ 半天。
  2. **近景剪影 + 平台 + 地面静帧缓存**：`drawGround` 里的 4 组循环 `2153/2156/2159/2160-2167` 是纯程序化固定图案，可按「瓦片带」预渲染成长条离屏图（宽度 W+240），随 cam 平移 blit。省掉每帧 339 次 `fillRect` 中的大部分。成本 ≈ 半天。
  3. **飘尘 26 颗**（2106-2112）每颗改 `globalAlpha` + `fillStyle` 字符串：合并成 1 次 `fillStyle` 后按 alpha 分 3 桶，或直接删减到 12 颗。成本 ≈ 1 小时。
- **验收方式**：真机 Chrome + `chrome://inspect` 的 Performance 面板，看 `Raster`/`Composite` 时长；或 `performance.now()` 包住 `render()` 取 P95（注意 JS 计时不含 GPU，仅作辅助）。

### P0-2 · 首屏加载把 3 张 1600×900 地图全解出来（占解码内存 68%）
- **证据**：`collectKeys` 3335 把 `MAP_LIST` 三张图全加进白名单；`startLoading` 3350 → `loadImages` 87-97 一次性 `Promise.all`；菜单 `drawMenu` 2941/3007 只需要地图做背景和 112×72 缩略。
- **影响**：解码 24.3 MB 位图、3 张 5.5 MB 大图，全部在进菜单前完成。移动端内存压力（Safari 对 canvas + image 有总量上限）与首屏时间双输。
- **建议**：分两阶段加载。
  - 阶段 1（进菜单）：英雄 `idle` 帧 ×5、地图缩略图（建议新增 3 张 320×180 小图，合计 <30KB）、`shield_blue` 等菜单用到的 fx → 约 10 张、<2 MB 解码。
  - 阶段 2（点「开始冒险」后）：该地图原图 + 该英雄全部帧 + 该地图 Boss 帧 + 该地图小怪帧 + fx 21 张；顺带在加载期间显示当前加载页（已有 `loading` 态渲染 3143-3155 可复用）。
  - 预期：首屏可玩从「150 张全解」降到「~10 张」，估算省 0.6–1.5 s（移动端）；峰值常驻内存估算降 16 MB 左右。成本 ≈ 1 天（要改 `startLoading/enterMenu` 与加载页文案）。
- **风险**：`G.loadFails` 容错（`LOAD_FAIL_MAX=8`，22 行）与 smoke test P2-12（断言 `imgs === 150`，`adv_smoke_test.js` 749 行）会因分阶段而失效 → 必须同步改测试与 README。
- **备注**：这是「加载预算」问题，不是「文件体积」问题。若还要砍体积，见 P2-3。

### P0-3 · 对象无上限 + 无视锥裁剪
- **证据**：`addFx` 463-470、`addParts` 471-477、`addText` 478 全无 cap；`drawMobs` 2448-2520 循环内**没有任何 `G.cam` 判定**（对比：`drawPlatforms` 2123、`drawDecor` 2183、`drawInteractables` 2350、`drawSigns` 2382 都有）；`drawFxLayer` 2676-2692 无裁剪，且被调用两次（3174 back / 3180 front）→ 全量遍历两遍；`drawParts` 2693、`drawTexts` 2702 无裁剪；`spawnMob` 964 无上限（召唤 1263-1264）。
- **影响**：最坏情况（玩家不清怪 + 频繁召唤）`mobs` 已实测到 40；每个小怪要画阴影 + 精灵 + 2 行文字 + 血条（约 15 次 API 调用），且离屏怪照样付费。`G.fx` 峰值 16–40、`parts` 67 时全部进绘制循环。
- **建议**：
  1. `drawMobs` 加 `if (m.x < G.cam - 120 || m.x > G.cam + W + 120) continue;`（注意：血条/文字在裁剪外可以跳）。
  2. `drawFxLayer` / `drawParts` / `drawTexts` 加同样的 x 范围裁剪。
  3. 给数组加软上限：`parts` 240、`fx` 48、`texts` 24、`mobs` 24（超出丢最旧，`splice(0, n)`）；`spawnMob` 超上限时改为「刷新一只已有怪」。
  4. `drawFxLayer` 一次遍历内分流 back/front（或拆成两个数组），省一次全表扫描。
- **收益**：极端帧从「线性增长」变成「常数」；常态帧省 10–15% 调用数（10–40 只怪时更明显）。成本 ≈ 2 小时。**这是投入产出最高的一条。**

### P1-1 · 每帧新建 ~15 个渐变对象
- **证据**：见 §2.3 行号清单（2064/2091/2098/2128/2144/2168/2821/2849/2943）。
- **影响**：对象分配 + `addColorStop` 调用（39 次/帧）+ 每次 `fillRect` 都要走渐变着色器；`drawPlatforms` 2128 还是**每个平台每帧建一个**（同色同尺寸）。
- **建议**：把与状态无关的渐变（天空、地面、暗角、HUD 底）在模块初始化时建一次复用；平台渐变按 `h=16` 常量缓存一个（`2128` 的行内 y 参数实际上无关紧要，可平移复用或改成 2 个纯色矩形）。成本 ≈ 1 小时。

### P1-2 · 每帧 70–90 次 fillText，带阴影的多画一遍
- **证据**：`txt()` 423-427（默认 `fillText(shadow)` + `fillText`），`stroke` 时再来一遍 `strokeText`；HUD 2757-2890、菜单 2938-3020、结算 3022-3064 全是每帧重绘。
- **影响**：文字光栅化在移动端比几何绘制贵一个量级；HUD 里大量**静态内容**（英雄名、技能名、键帽、说明文字）每帧重算。
- **建议**（按性价比）：
  1. 静态文字层缓存：把 HUD 的键帽（`drawKeyCap` 2725）、顶部面板底框、固定说明文字预先渲染到离屏 canvas（按「分辨率 + 英雄 + 触屏模式」缓存，切状态时失效），每帧只画动态数字（HP/能量/分数/CD）。估算省 40+ 次文字绘制，成本 ≈ 1 天。
  2. 低成本替代：`drawKeyCap` 的 `sub`、HUD 里的 12–14px 小字，检查能否统一 `shadow:false`（很多已经关了，剩下的逐条看）——每砍一条阴影就省一次 fillText。
  3. **字体预热**：进菜单前用 1 帧离屏 canvas 把要用到的字号（13/14/15/16/17/18/20/21/22/24/26/28/30/34/38/42/46/56/128）各画一次「海岸疾跑」并丢弃，避免游戏中途第一次弹大字时生成字形图集造成掉帧。成本 ≈ 30 分钟。

### P1-3 · 图片解码缺 `decode()`，首帧可能同步卡顿
- **证据**：`loadImages` 87-97 只挂 `onload`/`onerror`，直接 `im.src = ...`；`onload` 只保证元数据与解码请求完成，不保证位图已解码。Chrome 在首次 `drawImage` 时才同步解码大图（3 张 5.5 MB 地图 + 21 张 0.3 MB fx）。
- **建议**：`loadImages` 里在 `onload` 后 `im.decode ? im.decode().then(res, res) : res()`；或对地图用 `createImageBitmap` 预解（注意 `createImageBitmap` 返回 bitmap 后 `drawImage` 同样可用，但需要改 `IMG` 存取方式，成本更高，可留到 Phase 7 后再评估）。
- **收益**：把解码开销从「第一帧掉帧」变成「加载页可度量地变长」，玩家感知更好。成本 ≈ 1 小时 + 需回归一次 smoke test。

### P1-4 · `drawSprite` 系列反复切换 `imageSmoothingEnabled`
- **证据**：`drawSprite` 435、`drawSpriteC` 446 每次都写 `imageSmoothingEnabled=false`；背景 2058 又设回 `true`；测量显示每帧 `imageSmoothingEnabled` 状态写入 ~10 次（play 场景 10.5）。
- **影响**：Canvas 2D 状态写入在部分移动实现上会触发 GPU 管线状态切换（尤其与 `globalCompositeOperation` 交替时：实测 composite 切换 12.8 次/帧）。
- **建议**：按层设一次 `imageSmoothingEnabled`（背景层 true → 世界层 false → 文字/特效层按需），并用「先画所有普通 sprite，再画所有 lighter 特效」减少 composite 来回切。成本 ≈ 2 小时，收益中等（估算 3–8%，需真机验证）。

### P1-5 · 每帧的短命分配与小对象
- **证据**：`updateTimers` 483-484 每帧两次 `filter`（2 个新数组 + 2 个闭包）；`G.just = {}` 2046 每帧一个新对象；`pBox()` 521-524 每次调用返回新对象（`circHitPlayer` 525 每弹幕每帧调用一次）；`interactBox()` 1453-1460 每次调用返回新对象（`hitInteractables` 1522 每段判定 × 每个可互动物）；`hitInteractables` 内的闭包 `G.interactables.filter`（1446-1447 只在 buildLevel 调，可忽略）；`fmt()` 62 用正则替换（HUD 每帧 2 次）。
- **影响**：实测稳态分配只有 0.1–0.3 KB/帧（GC 压力很低），所以这条**优先级不高**，纯属「顺手捞」。
- **建议**：`updateTimers` 改成原地 compact（倒序遍历 + splice 掉 done，或双指针）；`pBox/interactBox` 结果写进模块级复用对象。成本 ≈ 1 小时，收益 ≈ 1–2%。

---

## 4. 触屏事件链路评估（Web + 手机横屏）

| 项 | 现状 | 评价 |
| --- | --- | --- |
| 事件模型 | `pointerdown/pointermove/pointerup/pointercancel`，仅接管 `pointerType !== 'mouse'`（1812-1837） | 正确。多点触控用 `pointerId` 分流（摇杆 `joyId`、按键 `btnPtr`） |
| 阻止默认行为 | canvas `touch-action:none`（style.css 34）+ `{passive:false}` 的 `preventDefault`（1823/1829） | 正确，避免滚动/缩放抢手势 |
| 坐标换算 | `toLogical()` 1742-1745 每次事件调 `canvas.getBoundingClientRect()` | **每次事件都强制一次布局读取**。`pointermove` 在 120Hz 触控屏上每秒 120 次。建议在 `resize/orientationchange` 时缓存 rect，事件内用缓存值。成本 20 分钟，收益小但零风险 |
| 摇杆语义 | `joyFromPt` 1783-1792：左右 ±18、上推 `-30` 边沿触发跳、下推 `>34` 翻滚 | 阈值设计合理（死区 18px）；上推是「边沿 + 保持」双语义，需游戏内人手确认手感（交 QA/主理人） |
| 触控目标尺寸 | `TOUCH_BTNS` 1709-1716：跳 r46 / 攻 r52 / 滚 r42 / 技 r40 / 大 r40 / **暂停 r24**；命中判定放宽 `r+12`（1779） | 在 844×390 横屏（canvas 693×390 CSS px，缩放 0.542）下：攻 ≈ 56 CSS px 直径（合格），**暂停 ≈ 39 CSS px 直径（低于 44px 推荐下限）**。建议暂停命中半径提到 r36 或改成右上角 44×44 的矩形热区。成本 15 分钟 |
| 触屏 UI 绘制 | `drawTouchControls` 1843-1872 每帧画 1 摇杆 + 6 按钮，每个按钮 2 个文本（`txt` 带 sub 时 3 次 fillText） | 约 20 次 fillText/帧。可纳入 P1-2 的「静态层缓存」一起处理 |
| 关键缺口 | 没有「抬指丢失」以外的多点场景测试；`blur` 只清键盘状态（1741），**未清理 `joyId/btnPtr`**（后台切换回来可能留下 `btn.down=true` 的幽灵按键） | 建议 `blur`/`visibilitychange` 里同时 `clearJoy()` 与清空 `btnPtr`。成本 15 分钟 |

---

## 5. 60fps 帧预算模型（移动端中端机，**估算，需真机验证**）

| 阶段 | 估算 | 依据 |
| --- | --- | --- |
| JS 逻辑 `update` | 0.05–0.15 ms | 桌面 0.015 ms × 移动端 3–10× |
| JS 渲染调用（~1830 次 API） | 1.5–3 ms | 桌面 mock 0.68 ms × 2–4× |
| Canvas 光栅化（6.4 屏覆盖 + 70 文字 + 15 渐变） | **6–12 ms** | 主要风险项；355 Mpx/s 混合填充 |
| 合成/上屏（1 次 1280×720 放大） | 1–3 ms | CSS `image-rendering:pixelated` 放大 |
| 合计 | **8.5–18 ms** | 临界 16.7 ms → 高负载 Boss 战有掉帧风险 |

**结论**：现状在旗舰机没问题，中端机在「Boss 战 + 陨石 + 弹幕 + 召唤物」叠加时**存在压线/掉帧风险**。做完 P0-1 第 1、2 条 + P0-3，估算可把光栅化压到 4–7 ms（保守估计省 35–45% 填充量），把预算拉回安全区。

---

## 6. 优化项优先级总表

| 优先级 | 优化项 | 位置 | 预期收益（估算） | 成本 | 风险 |
| --- | --- | --- | --- | --- | --- |
| **P0** | 阵列上限 + 视锥裁剪（mobs/fx/parts/texts） | 2448 / 2676 / 2693 / 2702 / 964 | 极端帧线性→常数；常态省 10–15% 调用 | 2 h | 低（注意裁剪边界要让预兆类元素可见：`warnRings` 不要裁） |
| **P0** | 分阶段加载（菜单 ~10 张 / 开局按需） | 3350-3355 / 87-97 | 首屏 −0.6~1.5 s，常驻内存 −16 MB | 1 d | 中（要同步改 smoke test 749 行与 README） |
| **P0** | 背景合成层缓存（天光+雾+压暗 → 1 张离屏） | 2064 / 2091 / 2115 | 填充量 −25~30% | 0.5 d | 低（注意 zone 变化时失效） |
| **P1** | 地面/近景/平台瓦片带缓存 | 2077-2088 / 2120-2141 / 2142-2171 | fillRect 339→<80/帧，填充 −1 屏 | 0.5 d | 低 |
| **P1** | 渐变对象常量化 | 2064/2091/2144/2168/2849 | 15 对象/帧 → ~0 | 1 h | 极低 |
| **P1** | 静态 HUD 文字层缓存 + 字体预热 | 2725 / 2757 / 417 | 文字绘制 −40~50 次/帧；消除首帧字体卡顿 | 1 d | 低 |
| **P1** | `im.decode()` | 87-97 | 首帧卡顿可度量 | 1 h | 低 |
| **P1** | 触屏 pause 热区 24→36、`blur` 清指针、缓存 rect | 1715 / 1741 / 1742 | 可用性 + 微性能 | 40 min | 极低 |
| **P2** | `imageSmoothingEnabled`/composite 分层批处理 | 435/446/2058 | 3–8% | 2 h | 低 |
| **P2** | `updateTimers` 原地 compact、`pBox/interactBox` 复用、`fmt` 记忆化 | 483 / 521 / 1453 / 62 | 1–2% | 1 h | 极低 |
| **P2** | fx 贴图瘦身（300×288 → 192×192，或降 webp 质量） | `assets/fx/*`（需美术同意） | 素材 −250~320 KB → 单文件 −0.3 MB，解码内存 −60% | 0.5 d + 美术评审 | 中（画质需 art-director 定，见下） |
| **P2** | 地图缩略图 + 原图懒加载（P0 分阶段加载的配套） | 3007 / 2941 | 同上（不含则菜单会显示空白） | 含在 P0 | — |

**明确的「不要做」**
- 不要给 canvas 加 DPR 放大（`devicePixelRatio`）：那会把像素量翻 2–4 倍，直接击穿填充率预算。现在的「1280×720 固定后备缓冲 + CSS 放大」是正确取舍。
- 不要做「脏矩形重绘」：全屏滚动 + 三层视差 + 大量动态元素，脏矩形收益低、复杂度高。
- 不要引入任何打包器/框架/引擎：单文件零依赖是产品卖点（README 已承诺），现在 JS 逻辑成本可以忽略，引入只会破坏离线双击可用的形态。

---

## 7. 未验证项 / 后续测量建议

1. **真机帧时间**：本次无浏览器跑测。建议 QA 用真机（至少 1 台中端 Android + 1 台 iPhone）在「Boss 战 + 陨石 + 召唤」时用 Chrome Remote Debug 的 Performance 面板采 3 次 10s，记录 FPS 分布与 `Raster` 时长，**用它替换 §5 的估算**。
2. **内存/解码**：`24.3 MB` 是理论 RGBA 估算，未计浏览器内部开销（GPU 纹理上传、mip、字体内存）。建议 Chrome Memory 面板实测 `Images`/`Canvas` 分类。
3. **首屏时间**：§2.2 是带宽换算，未含 DNS/TLS 与解析；建议以 Lighthouse 移动端模拟 4G 基线实测 `First Contentful Paint` / `Time to Interactive`。
4. **`lighter` 混合的实际代价**：GPU 对 `globalCompositeOperation='lighter'` 的路径可能走不同的 blending，mock 无法测；建议在真机单独对比「开/关 lighter」。
5. **Safari/iOS**：`pointer` 事件、`image-rendering:pixelated`、大量 data URI 的内存行为在 iOS 上都有实现差异；本次未验证，属发布前必须在真机过一遍的项（交 QA）。
6. **字体渲染**：中文字形图集内存占用未测（HUD + 结算面板用了 20+ 种字号，最大 128px）。

---

## 8. 附：代码级观测记录（非性能但影响工程可维护性，供参考）

- `function rand(a, b)` 在 59 行与 74 行**重复声明**（函数提升后 74 行的版本生效，59 行是死代码）。`Math.random` 版本已被覆盖，但容易让读代码的人误判随机来源（种子系统 C3 依赖 74 行这版）。建议删 59 行。
- `drawMobs` 2464 与 `render` 3159 在渲染路径用 `Math.random()`：截图/回放不可复现（`?seed=` 只种子化了 `rng()`）。建议换成 `rng()`。
- `src/adventure.js` 行尾是 **CRLF**（3375 行全 CRLF），仓库没有 `.gitattributes`。见 `build_pipeline_review.md` §2.4。
- 单文件产物与 `src/` 完全一致（CRLF 归一化后 `js`、`css` 字节相等，实测 diff idx = -1）——**当前产物是最新的**，这点可以放心。
