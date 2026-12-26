# 交接备忘 · Phase 7（发布）最小技术清单

- 交接人：程基岩（engineering-lead）
- 适用版本：冒险版 `海岸疾跑冒险版.html`（当前 2.31 MB / 150 素材 / 源码一致）
- 用法：Phase 7 开工时按 §1 → §5 顺序过一遍；每项都写了"怎么算过"，没过的不要发布。
- 详细论证见同目录 `perf_review.md`、`build_pipeline_review.md`；测量脚本在 `tools/`。

---

## 1. 发布前必须闭环（P0 门禁，缺一不可）

| # | 事项 | 怎么算过 | 谁 |
| --- | --- | --- | --- |
| G1 | **真机帧率基线**（本次没测）| 中端 Android + iPhone 各 1 台，Boss 战（陨石+召唤+弹幕）连续 10 s：平均 ≥ 55 fps、P95 帧时间 ≤ 22 ms；不达标则先做 §2 的 P0 优化再发布 | QA + 我 |
| G2 | **产物 == 源码** | `python build_adventure.py` 后 `git status` 产物无变化（当前已确认一致，改动后要重新确认） | 我 |
| G3 | **存档 schema 定稿** | 若发布后还要改存档结构，必须先给 `localStorage['coast_adv_v1']` 的 value 加 `ver` 字段并写迁移分支；**没做的话发布后禁止改存档结构**（玩家金币是资产） | 我 |
| G4 | **双入口回归** | smoke test 跑两条 URL：`adventure.html`（57 项）+ `海岸疾跑冒险版.html`（56 项），退出码 0、console 0 报错；把输出与耗时留档 | QA |
| G5 | **iOS Safari 真机走一遍** | 菜单→选人→通关→失败→触屏摇杆/按钮→切后台再回来（检查无幽灵按键）；重点看 pointer 事件、`image-rendering: pixelated`、data URI 内存是否触发页面重载 | QA |
| G6 | **发布物命名与 URL 编码** | 中文文件名 `海岸疾跑冒险版.html` 在静态托管上要 URL 编码（`%E6%B5%B7%E5%B2%B8...`）；建议发布时另存一份 ASCII 名（如 `coastline-adventure-v1.0.0.html`）并让 README/分享链接指向它 | 主理人拍板 |
| G7 | **文档与代码收敛** | README 修正：跑酷版构建段标注「已冻结，勿执行」；体积数字（写 2.2/2.23 MB，实测 2.31 MB）改为"以脚本输出为准" | 我（需许可改 README） |

## 2. 建议在 Phase 7 内做完的技术项（按性价比）

| 优先级 | 事项 | 依据 / 位置 | 成本 |
| --- | --- | --- | --- |
| ① | 阵列上限 + 视锥裁剪（mobs/fx/parts/texts） | `perf_review.md` P0-3；`drawMobs` 2448、`drawFxLayer` 2676、`spawnMob` 964 | 2 h |
| ② | 背景合成层缓存（天光+雾+压暗 → 1 张离屏，按 zone 失效） | P0-1；`drawBackground` 2064/2091/2115 | 0.5 d |
| ③ | 渐变对象常量化（每帧 15 个 → 0） | P1-1；2064/2091/2144/2168/2849 | 1 h |
| ④ | `im.decode()` 预解 | P1-3；`loadImages` 87-97 | 1 h |
| ⑤ | 触屏：暂停热区 r24→r36、`blur` 清 `joyId/btnPtr`、缓存 `getBoundingClientRect` | P1-7；1715 / 1741 / 1742 | 40 min |
| ⑥ | 字体预热 + 静态 HUD 文字层缓存 | P1-2；2725 / 2757 | 0.5–1 d |
| ⑦ | 分阶段加载（菜单只解 ~10 张，进局再按需） | P0-2；3350-3355 | 1 d，**改 smoke test 749 行** |
| ⑧ | 构建脚本加固（B1–B3）与 `package.json`/playwright 化（B4/S1–S4） | `build_pipeline_review.md` §0/§3 | 3 h |
| ⑨ | `CHANGELOG.md` + 产物注入 `<!-- build: ... -->` | `build_pipeline_review.md` §2 | 1 h |
| ⑩ | 跑酷版收敛：README 段落 + `git mv build.py 海岸疾跑2D.html archive/parkour/` | §4 | 30 min |

> ⑩ 会动仓库结构、⑧ 会新增依赖（`package.json` / playwright），两者都需要主理人/用户点头。
> ⑦ 影响面最大（加载页文案、容错分支、smoke test），**如果 Phase 7 时间紧，可以只做 ④⑤①②**，把 ⑦ 留到发布后第一次迭代。

## 3. 已知技术债（发布不阻塞，登记备查）

- `src/adventure.js` 59 行的 `function rand()` 与 74 行重复（死代码，靠函数提升由后者生效）。
- 渲染路径里两处 `Math.random()`（2464、3159）→ 截图不可复现；`?seed=` 只种子化了 `rng()`。
- 仓库无 `.gitattributes` / `.editorconfig`；`src/adventure.js` 是 CRLF，跨编辑器容易产生全文件 diff。
- `docs/preview/` 19 MB（28 PNG + 5 JPG），smoke test 每次跑会重写 20 张 PNG；建议改 JPEG q82（约 1/5 体积），**不要为此改写 git 历史**。
- `build_adventure.py` 的白名单提取（`used_keys()` → `collectKeys()`）依赖"node 沙箱跑得起来"；只要 `adventure.js` 顶层新增一个浏览器 API 就会静默退化成全量内联（2.99 MB）。
- 单文件 gzip 后 1.63 MB / brotli 1.56 MB，**托管时必须开压缩**，否则 2.31 MB 白传；`file://` 双击离线玩不受影响。
- 触屏 UI 的暂停按钮命中直径约 39 CSS px（低于 44 px 推荐值）。

## 4. 发布物与回滚

- **发布物**：`海岸疾跑冒险版.html`（单文件，可双击离线，零依赖）+ README 对应说明。可选：ASCII 命名的同内容副本（G6）、托管 URL（开 gzip/brotli）。
- **不要发布**：`海岸疾跑2D.html`（冻结的跑酷版）、`docs/preview/`、`assets/`、`src/`（内部源码，除非决定开源/公开）。
- **回滚方案**：发布时按版本号保留上一版单文件（如 `coastline-adventure-v1.0.0.html`）。因为存档固定在 `localStorage['coast_adv_v1']` 且读取全部 `||` 兜底 + `clamp`，回滚不会崩，但**旧版本会丢掉新版本加的字段**（`meta` 内新增项）→ 回滚要在 CHANGELOG 里写明影响。
- **发布检查命令（最小集）**
  ```
  node production/polish/engineering/tools/verify_build_logic.js     # 素材白名单/锚点/FX 一致性
  node production/polish/engineering/tools/measure_bundle.js         # 产物构成 + 与 src 是否一致
  python build_adventure.py                                          # 需主理人许可才会写产物
  ```

## 5. 未验证项（谁接手谁知道）

1. 真机性能：本报告性能结论全部来自 mock Canvas2D（不含光栅化）与理论带宽换算，**没有浏览器实测数据**；G1 是唯一权威来源。
2. smoke test 从未在本次评审中执行（本机无 `node_modules` / playwright / Chrome 自动化授权），57/56 项是否仍全绿、耗时多久、是否 flaky，需 QA 实测。
3. iOS Safari 的 pointer 事件、`image-rendering: pixelated`、大量 data URI 的内存上限行为未验证。
4. 中文字形图集内存（20+ 种字号，最大 128 px）未测。
5. `build_adventure.py` 的 node 回退分支未实跑（只做了逻辑阅读 + 等价复算：回退产物 ≈ 2.99 MB）。
