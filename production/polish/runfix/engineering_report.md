# T-R2 新跑动帧接入 · 工程报告

> 负责人：程基岩（engineering-lead · 技术/引擎）
> 范围：把 T-R1（art-director）产出的 4 英雄 × 4 帧真跑循环接入冒险版、锁定跑动缩放 k、重打包并自验。
> 只改：`src/adventure.js`、`docs/preview/25_adv_run_right.png`、`26_adv_run_left.png`、`README.md`、`海岸疾跑冒险版.html`，新增 `production/polish/engineering/tools/runfix_verify.mjs` 与 `production/polish/runfix/verify/*`、本报告。
> 未改：`assets/`（美术新素材原样使用）、`tools/`（除新增验证脚本）、跑酷版四文件、`adventure.html`、`src/style.css`；未 commit / push。

---

## 0. 一页结论

| 项 | 结果 |
|---|---|
| 接入 | `HERO_LIST[0..4].frames.run` 全部换为 `run/run_0..3.png`（4 帧循环 0→1→2→3），英雄 5「零·影」复用 `hero3_yezhi`；旧 `actions_0/1 + base_1/2 + moves_0` 混搭已从 run 引用中移除 |
| 缩放 k | **取 `sc.run = HERO_K`（2.05）锁定**：4 帧恒定、跑/待机切换高度差 **2px**（原自动公式 1.890 会让跑步比待机矮 12px，超 3px 预算） |
| 逐帧像素 | 4 帧脚底都在 `feet-1 = 605`（Δ0px）、渲染总高 Δ0px（hero1 117 / hero2 115 / hero3 119 / hero4 115）；待机 119 / 117 / 121 / 117 |
| 朝向 | `flip = p.face < 0` 未改；drawImage 变换实测右跑 `a=+1`、左跑 `a=-1`；左右像素互为关于 `p.x` 的水平镜像（镜像和恒 339 = 2·170−1，像素 IoU = 1.0000 / 全 5 英雄 × 4 帧） |
| 素材数/体积 | 候选 300 → **316**（+16 新跑动帧）；内联 **150 → 150**（丢 16 旧跑动帧、加 16 新帧）；单文件 **2,436,930 → 2,450,285 字节（2.32 → 2.34 MB，+0.55%）**，gzip 1.64 MB / brotli 1.57 MB |
| 构建校验 | `node --check` OK；`verify_build_logic.js`：collectKeys 150、缺失 0、字面量 0 缺、FX 21/21、CRLF、两锚点各 1；`measure_bundle.js`：js/css identical **true**、内联 150 |
| 自验 | `runfix_verify.mjs` **14/14 PASS**（开发页 + 单文件页，零 console.error / 零 pageerror / 零资源失败），报告 `production/polish/runfix/verify/runfix_verify_result.json` |
| 未验证 | `tools/adv_smoke_test.js`（需 playwright，本机未装）、`t5_verify.mjs` 未重跑（它会重写 14b/16 截图）、手机 DPR2 未重拍 —— 均交 QA（T-R3） |

---

## 1. 改动清单（`src/adventure.js`，BOM + CRLF 保持：3502 CRLF / 0 裸 LF / 3503 行）

| 行 | 改前 | 改后 |
|---|---|---|
| 103 | 注释：「英雄像素帧原生朝向是「左」…」 | 明确「`idle/jump/roll/cast/dead` 原生朝左（`flip = face > 0`）；**仅 run 帧原生朝右**（drawPlayer 跑动分支单独 `flip = face < 0`）」 |
| 114 | `run: HF('hero1_chixiao','actions',[0,1]).concat(['…/base/base_1.png','…/base/base_2.png'])` | `run: HF('hero1_chixiao', 'run', [0, 1, 2, 3])` |
| 130 | hero2 同款 actions+base 拼接 | `run: HF('hero2_linjing', 'run', [0, 1, 2, 3])`（反映 run_2 为朝左素材镜像而来） |
| 146 | hero3 actions+base_1+moves_0 拼接 | `run: HF('hero3_yezhi', 'run', [0, 1, 2, 3])` |
| 162 | hero4 actions+base 拼接 | `run: HF('hero4_liangzi', 'run', [0, 1, 2, 3])` |
| 179 | hero5（零·影）复用 hero3 同款旧拼接 | `run: HF('hero3_yezhi', 'run', [0, 1, 2, 3])` |
| 1724 | 缩放归一化注释 | 补：T-R1 新帧 96×64 统一画布，k 锁定 `HERO_K` |
| 1727 | `var sc = { idle: HERO_K };` | `var sc = { idle: HERO_K, run: HERO_K };`（并加注释） |
| 1728 | `['run','jump','roll','attack','skill','ult','dead'].forEach(...)` | 去掉 `'run'`：`['jump','roll','attack','skill','ult','dead'].forEach(...)`，其余状态缩放公式不动 |
| 2510 | 跑动注释（actions_0/1、base_1/2、moves_0） | 改为 T-R1 新 `run/run_0..3.png`（96×64 统一画布） |
| 2512 | `Math.floor(p.runT * 11) % F.run.length;` | **未改**（`F.run.length` 自动=4，11fps ≈ 0.36s/圈；`flip = p.face < 0` 未改） |

`HF(dir, st, arr)` 产出 `sprites/heroes/<dir>/<st>/<st>_<i>.png`，`HF('hero1_chixiao','run',[0,1,2,3])` 与美术交付 key（`run/run_0..3.png`）**逐字一致**，且沿用现有 HERO_LIST 写法（不用手写字符串数组，`verify_build_logic` 的字面量扫描也不会多出未内联项）。

**其余状态全部没动**：`idle = base_0`、`dead = base_5`、`jump/roll = 5 帧`、`attack/skill/ult = cast` 组（Boss / 小怪各自 `actions/state` 目录不受影响）。

### 兼容性核对（旧跑动帧被移除引用后）

- 被 drop 的 16 个旧 key：`hero{1,2,3,4}` 的 `actions_0/1`（8）+ hero1/hero2/hero4 `base_1/2`（6）+ hero3 `base_1` + hero3 `moves_0`（2）。它们在 `src/adventure.js` 里**已无任何引用**（`idle/dead` 用 `base_0/base_5`，`jump/roll/cast` 用各自目录；Boss/小怪用的是 `bosses/*`、`mobs/*` 下同名目录），仍在磁盘上未删。
- `collectKeys()` 输出 **150** 个 key，缺 0；`assets/` 候选 **316** 个 → 内联 150（`verify_build_logic.js` 复核：`collectKeys 有但 assets/ 缺失: 0`）。
- 运行时：开发页与单文件页都是 `IMG 150 / loadFails 0 / menu`（E0、B0），没有关键帧被误删内联。

---

## 2. 缩放 k 的取值与实测

### 2.1 为什么必须锁定

`computeHeroScales` 原逻辑：`sc[st] = HERO_K * idleImgH / median(该状态各帧 img.height)`。
新跑动帧图高统一 64（旧帧 48~69 乱跳），hero1~3 待机图高 59、hero4 58 → 自动值 = `2.05*59/64 = 1.890`（hero4 1.858）。像素高度是 `内容高 × k`，所以自动值下跑的**身体**只有 104~110px，待机 117~121px，**切状态会缩水 12px**（远超 3px 预算）。

按美术建议（`run_manifest.json.integration.scale_tip`）改为 **`sc.run = HERO_K = 2.05`**：4 帧画布同为 96×64、脚底同一行 → k 恒定即「4 帧等高 + 脚底不跳」；且与 `idle` 同 k，切状态只剩素材本身 1~2px 的像素差。

### 2.2 实测（真画布 `getImageData` 差分：有/无该帧素材各渲染一次相减，只留精灵像素）

| 英雄 | 跑 4 帧渲染高 (px) | 待机渲染高 (px) | Δ | 跑 4 帧脚底行 | 待机脚底行 | 单帧像素数（4 帧） |
|---|---|---|---|---|---|---|
| 赤霄 hero1 | 117 / 117 / 117 / 117 | 119 | **2** | 605 / 605 / 605 / 605 | 605 | 5188 / 4026 / 4355 / 4023 |
| 凛晶 hero2 | 115 / 115 / 115 / 115 | 117 | **2** | 605 ×4 | 605 | 5268 / 3621 / 4125 / 4256 |
| 夜织 hero3 | 119 / 119 / 119 / 119 | 121 | **2** | 605 ×4 | 605 | 4096 / 3831 / 4160 / 3851 |
| 量子 hero4 | 115 / 115 / 115 / 115 | 117 | **2** | 605 ×4 | 605 | 3914 / 4043 / 4506 / 3892 |
| 零·影 hero5 | 119 / 119 / 119 / 119 | 121 | **2** | 605 ×4 | 605 | 同 hero3（复用素材） |

- 玩家 `p.y = 606`（地面线），**4 帧精灵最低像素行都是 605 = p.y − 1**，与待机同一行 → 跑动/待机/落地切换**脚底不上下跳**。
- 渲染总高 4 帧 **Δ0px**（对比旧帧：hero1 Δ26 / hero2 Δ24 / hero3 Δ38 / hero4 Δ22）。
- 绘制尺寸 4 帧恒 `196.8 × 131.2 px`（= 96×2.05 / 64×2.05），`k` 在 `drawImage` 实参上逐帧一致（E2 的 `sizes` 唯一键）。
- 摘掉 k 锁定（自动 1.890）时对应高度会是 104~110 vs 待机 117~121（Δ12），所以本项是**必要改动**，不是可选项。

> 画布变大到 131.2px 高（旧 ~121）带来的副作用检查：角色内容顶 ≈ `p.y − 117`，最高平台 `y=226` 处内容顶 ≈ 109px，离屏幕顶还远，没有裁切/顶到 HUD 的问题；`pBox` 判定框与阴影 `shadow(ctx, p.x, 48*…)` 未改，仍是「视觉略大于判定」的现状。

---

## 3. 素材数 / 体积（前 → 后）

| 项 | 改前 | 改后 | 差 |
|---|---|---|---|
| `assets/` 候选（sprites+fx+maps） | 300 | **316** | +16 张新跑动帧（未被 run 引用的旧帧仍在盘上） |
| 内联素材数（`collectKeys()`） | 150 | **150** | −16 旧跑动帧 +16 新跑动帧 |
| 内联素材原始字节 | 1,654,803 | **1,664,629** | +9,826 B（新 16 张 44,470 B − 旧 16 张 34,644 B） |
| base64 字符 | 2,206,616 (2,158 KB) | **2,219,728 (2,171 KB)** | +13,112 |
| `海岸疾跑冒险版.html` | 2,436,930 B (2.32 MB) | **2,450,285 B (2.34 MB)** | +13,355 B（+0.55%） |
| gzip -9 / brotli-11 | ~1.63 MB / ~1.56 MB | **1,723,206 B (1.64 MB) / 1,648,618 B (1.57 MB)** | +~0.01 MB |
| asset-json / game-code / css（字符） | — | 2,229,996 (91.0%) / 199,208 (8.1%) / 1,665 | — |

`t5_verify.mjs`、`adv_smoke_test.js` 里对 `img` 数的断言是 `150`，**没有变化、不需改**。

---

## 4. 构建与打包校验（实跑输出）

```
$ node --check src/adventure.js                       → OK（BOM efbbbf；CRLF 3502 / 裸 LF 0；3503 行）
$ python build_adventure.py
inline assets: 316 -> 150 (dropped 166 unused, base64 2941 KB -> 2171 KB)
built: …\海岸疾跑冒险版.html 2.34 MB

$ node production/polish/engineering/tools/verify_build_logic.js
collect_assets() 候选素材数: 316 原始字节: 2253316
collectKeys() 耗时: 221 ms 返回 key 数: 150
collectKeys 有但 assets/ 缺失: 0 []
assets/ 里未被内联的素材: 166
内联素材原始字节: 1664629 → base64 约 2.12 MB
源码字符串字面量素材路径: 3（字面量引用但不在白名单 0；assets/ 不存在 0）
FX_NAMES: 21 代码实际用到: 21（差集均为空）
源码含 "</script>": false  含 "<!--": false；src/adventure.js 行尾: CRLF 行数: 3503
锚点出现次数: <link …style.css> → 1；<script src="src/adventure.js"> → 1

$ node production/polish/engineering/tools/measure_bundle.js
file bytes 2450285 (2.34 MB)；gzip-9 1723206 (1.64 MB)；brotli-11 1648618 (1.57 MB)
js identical (CRLF-normalized): true；css identical: true；js first diff idx: -1
内联素材 count: 150（raw 1664629 B / base64 2219728 chars）
per-dir 含 sprites/heroes/hero{1..4}/run 各 4 files（10~11 KB raw）
```

---

## 5. 自验（零依赖 CDP，不看 playwright）

脚本：`production/polish/engineering/tools/runfix_verify.mjs`
（本机 Chrome `Chrome/159.0.8154.113` headless + CDP 直连 + 内置 `ThreadingHTTPServer(request_queue_size=1024)`；桌面 1280×720 @DPR1；`requestAnimationFrame` 置空后手动 `step/render`，与 `t5_verify.mjs` 同法）
结果：**14/14 PASS**，`console.error = 0 / pageerror = 0 / 资源加载失败 = 0`
证据：
- `production/polish/runfix/verify/runfix_verify_result.json`（每条断言的原始数值）
- `production/polish/runfix/verify/shots/25_adv_run_right.png`、`26_adv_run_left.png`（与 `docs/preview/` 同图副本）
- `production/polish/runfix/verify/shots/crop_25_hero_x4.png`、`crop_26_hero_x4.png`（角色区域 4× 放大目检图）
- `production/polish/runfix/verify/shots/_old25_head.png`、`_old25_crop_x4.png`（改前 25 对照，取自 git HEAD）

| ID | 断言 | 关键实测 |
|---|---|---|
| E0/E0b | 桌面 1280×720 加载：menu / **150 图 0 失败** / `assetKeys 150`；drawImage 反查钩子就绪 | backing 1280×720，dpr 1 |
| E1 | 5 个英雄 `frames.run` = `sprites/heroes/<dir>/run/run_0..3.png`，IMG 里都是 96×64；英雄5 = `hero3_yezhi`；`scales.run = scales.idle = 2.05` | idle 图 46×59 / 40×59 / 27×59 / 35×58 |
| E2 | 5 英雄各「按住右 36 步 / 按住左 36 步」真跑：`drawImage` 记录到的跑动帧**只有 run_0..3**，按 0→1→2→3 循环；向右 `transform.a=+1`、向左 `-1`；绘制尺寸唯一 `196.8×131.2` | 例（hero1 右）：`000000011111122222233333000000111111`，36 次绘制全 `a=+1`，x 80→248；左：`a=-1` 35 次，x 248→115；英雄 2/3/4/5 同构（x 位移完全一致） |
| E3 | 逐帧像素：4 帧脚底 = `feet-1`（Δ0）、渲染总高 Δ0、每帧画的目标素材（drew=1） | 见 §2.2 表 |
| E4 | 跑动→待机（松键 `vx=0`）：高度变化 ≤3px、脚底同一行 | 5 英雄全部 Δ=2px，脚底均 605 |
| E5 | 跑动帧 `face=-1` 与 `face=+1` 像素互为关于 `p.x` 的水平镜像（bbox 镜像和 = 2·170−1 = 339 ±1，像素 IoU ≥0.93） | 5 英雄 × 4 帧：镜像和恒 **339**，**IoU 全部 1.0000** |
| E6/E7 | 重拍 `docs/preview/25_adv_run_right.png` / `26_adv_run_left.png`：画的是新 run 帧、`a=+1` / `a=-1`、`face=+1` / `-1`、`vx=±310` | 25：hero1 `run_2.png`（x 380→439，banner 坍塌大道）；26：hero1 `run_0.png` 已翻转（x 760→701，banner 残骸高架） |
| E8 | 两张截图 + verify 副本均落盘、1280×720 | 768,420 / 766,899 B |
| B0/B1 | 单文件版：menu / 150 图 0 失败 / 1280×720 / 有 `__ASSET_DATA__`；内联表含 **16 张新 run 帧**，**旧跑动帧 0 残留** | inlineTotal 150，oldHeroRunKeys [] |
| B2 | 单文件版 5 英雄右/左真跑：同上（run_0..3 循环、flip、尺寸恒定） | 与 E2 同构（36 / 35 次绘制） |
| B3 | 开发页 + 单文件页全程零 console.error / pageerror / 资源失败 | 0 / 0 / 0 |

### 截图与目检

- 流程与 `tools/adv_smoke_test.js:682-710` 完全一致（`start(0,0) → god → 清小怪 → p.x=380 / 760, cam=0 → 按方向键 step(14) → render`），**唯一差别**：`step(14)` 后清掉 `G.fx / G.parts / G.texts`（跑动扬尘）再 render。原因：旧 25 图里扬尘几乎把角色整条腿盖住（见 `verify/shots/_old25_crop_x4.png`），清掉后脚底与步态可目检。清扬尘不影响位置 / 帧号 / flip（E6/E7 的 drawn key 与跑动帧判定照常通过）。
- 目检（`crop_25_hero_x4.png` / `crop_26_hero_x4.png`）：25 赤霄**朝右**大跨步（前腿前伸、后腿折叠、双刀在身侧、火焰马尾朝后），脚底压在地面线、脚下阴影齐平；26 同一角色**水平镜像朝左**，步态与 25 对称；两张图角色区域**没有任何旧帧残留**（旧帧里混入的朝左帧/腾空帧/落地位移都已消失），HUD/场景/文字与改前一致。
- 26 图角色身后那个橙色油桶（`objects.barrel` x=700）是场景物件，画在角色之前，不是旧帧残留；旧 26 图同位置也有。

### 5.1 与 QA（T-R3）独立探针互证 + 写同类探针的两个坑

QA 另写了一份**独立实现**的探针 `production/polish/qa/runfix_probe.mjs`（20/20，未引用本脚本/本报告任何代码与数据），关键数字与本报告 §2.2 逐项吻合：逐帧像素数 5188/4026/4355/4023…、渲染高 117/115/119/115/119、脚底 605、待机 119/117/121/117/121、左右镜像 IoU 1.0、循环序列 `000000011111122222233333000000111111`。两份独立实现互证。

后续写同类探针注意两点（本脚本已按此实现，QA 已写入 `gate_decision_runfix.md §7`）：
1. **每帧有 2 次英雄 `drawImage`**：玩家本体 + `drawHUD` 左上角头像（`IMG[h.frames.idle[0]]`，固定 46×62 @26,22，`src/adventure.js:2861`）。断言「本帧只画 run 帧」必须按 key（`/run/run_`）或尺寸过滤，否则待机会多出 1 次（drew=2）、`bad > 0`。
2. **画布像素差分阈值必须 ≤2**（本脚本用 `d > 0`）：这批精灵是黑靴/深描边压暗背景，阈值取 24 会把底行裁掉 → 脚底量成 601、待机高量成 115，看着像与 605/119 对不上。另：用「删 IMG key 再渲染」求差分时，HUD 头像会一起消失，但它在测量窗口（x 40..300 / y 436..618）之外，不影响本脚本的读数。

---

## 6. README 同步改动（`README.md`，BOM + CRLF 保持：288 CRLF / 0 裸 LF）

| 行 | 改动 |
|---|---|
| 13 | 单文件体积：2.32 MB / 2,436,930 字节 / gzip 1.63 / brotli 1.56 → **2.34 MB / 2,450,285 字节 / 1.64 / 1.57** |
| 49 | 原「贴图朝向修复（跑步反向 bug）」段 → 改写为「**跑动帧重做 + 朝向修复**」：T-R1 4 帧真跑循环来源与顺序、96×64 统一画布、脚底 y=63、重心 x≈48、朝右、`sc.run = HERO_K`、跑↔待机 115~119 vs 117~121（Δ2px）、旧混搭不再被引用 |
| 130 | 打包数字：300 → **316** → 内联 150；base64 2883→2158 KB 改 **2941→2171 KB**；体积与 gzip/brotli；内联原始字节 1,654,803→**1,664,629**、base64 2,206,616→**2,219,728** |
| 131 | 补一句 `runfix_verify.mjs`（14/14，测什么） |
| 235 | 素材树 `heroes/` 子目录加 `run`（T-R1 新 4 帧真跑循环，96×64，朝右） |
| 261 | 重打包实测体积 → **2.34 MB / 2,450,285 字节** |
| 267 | 素材管线第 3 步补「跑动 4 帧见 `production/polish/runfix/scripts/build_run_frames.py`」 |

未动 `production/polish/runfix/README.md`（美术交付说明，保留原状）。

---

## 7. 未验证项 / 交接 QA（T-R3）

1. **`tools/adv_smoke_test.js` 未跑**：需要 playwright（本机未装，仓库外临时装属于 QA 环境动作）。它断言的 `imgs === 150` 仍成立；但它的截图步骤会**重写 `docs/preview/12~30_adv_*.png`**，若 QA 跑它，25/26 会被它按老流程（含扬尘、不清 fx）再拍一次 —— 请知悉并决定保留哪一版（本报告已提供 clean 版与 crop 对照）。
2. **`t5_verify.mjs` 未重跑**：它会把 `14b_adv_boss_banner.png`、`16_adv_pause.png` 重拍（超出本轮可改文件范围），且断言 `imgs===150`/DPR/触屏字号与本轮改动无交集；建议 QA 一并跑。
3. **手机端（844×390 @DPR2、触屏摇杆）未重测跑动表现**：本轮只改 `frames.run` 数组与 `scales.run`（DPR2 下 canvas 变换与 k 无关），逻辑上等价，但没实机截图。
4. **长时间跑动 `p.runT` 浮点精度**：`runT` 只增不清（单局上限约 2 分钟 → 1.3k 左右），`Math.floor(runT*11) % 4` 无精度问题；未做超长（小时级）压测。
5. **帧率/体感**：未做实测 FPS（同一 `drawImage` 路径、4 帧 96×64、只多了 +18% 绘制面积；`P_SPEED/P_ACC` 未动）。掉头瞬间 `|vx|≤30` 会让 `runT` 归零（既有逻辑 `:781`），观感是「转身后从 contact A 重新起跑」，属预期，如需「转身不重置帧」需另开需求。
6. **美术已知瑕疵照旧**（见 `production/polish/runfix/README.md §6`）：hero2 两个 passing 盾都在前、hero4 全息环造型不统一等，属美术侧，工程未改素材。

---

## 8. 复现

```bash
# 1) 构建
node --check src/adventure.js
python build_adventure.py
node production/polish/engineering/tools/verify_build_logic.js
node production/polish/engineering/tools/measure_bundle.js

# 2) 自验（本机 Chrome，零依赖；会重拍 docs/preview/25,26 并写 production/polish/runfix/verify/）
node production/polish/engineering/tools/runfix_verify.mjs

# 3) 回归（需 playwright，QA 环境）
node tools/adv_smoke_test.js
node production/polish/engineering/tools/t5_verify.mjs
```
