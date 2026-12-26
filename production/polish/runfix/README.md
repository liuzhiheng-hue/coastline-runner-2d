# T-R1 跑动帧修复（runfix）· 交付说明

> 负责人：art-director（林绘澄 · 美术/技术美术）
> 范围：为 4 个英雄补「真跑姿」关键帧，做成 4 帧跑循环，并统一画布 / 脚底基线 / 像素密度，解决玩家反馈「角色走路/跑步看着很奇怪」。
> 只新增：`assets/sprites/heroes/<hero>/run/`、`production/polish/runfix/`。未改 `src/`、`tools/`、`README.md`、构建脚本、旧素材、`D:/战斗`、`D:/running`。

---

## 0. 一页结论

| 项 | 结果 |
|---|---|
| 新素材 | 4 英雄 × 4 帧 = **16 张 PNG**（`assets/sprites/heroes/<hero>/run/run_0..3.png`），全部 **96×64 / 20 色 + 描边 / 二值 alpha / 原生朝右** |
| 帧内容 | 每个英雄都是「contact A → passing A → contact B → passing B」的真跑 4 帧循环（无站姿/待机帧混入） |
| 对齐实测 | 同一英雄 4 帧：**bbox 高度完全一致**（hero1 57 / hero2 56 / hero3 58 / hero4 56，Δ=0px）、**主体高度一致**（55/54/56/54，Δ=0px）、**脚底行全为 y=63**（Δ=0px）、**水平重心 47.5~48.5**（画布中心 48） |
| 旧帧问题（复现） | 旧 run 4 帧渲染图高跳变：hero1 Δ26px、hero2 Δ24px、hero3 Δ38px（内容高 Δ46px，98→144）、hero4 Δ22px → 新帧 **Δ0px** |
| 需工程接入 | T-R2：把 `HERO_LIST[*].frames.run` 换成新 `run/run_0..3.png`（片段见 `run_snippet_HERO_LIST.js` / `run_manifest.json.integration`） |
| 生成调用 | ImageGen 共 **9 次**（hero1×1、hero2×5、hero3×2、hero4×1，含返工；按工具说明约 5–10 credits/次，合计约 45–90 credits，请主理人同步用户知悉） |
| 总体评价 | 4 英雄全部达标，无阻断瑕疵；每英雄各有 1~2 处「如实记录」的观感小瑕疵（见 §6），不影响跑动可读性 |

---

## 1. 素材盘点：现有帧里哪些是「真跑姿」

方法：逐张 ViewImage 目检 `D:/战斗/assets/_work/cut/` 的 cut 原图 + `D:/running/.../sheets/` 概念图，并核对 `src/adventure.js` 旧映射与朝向。**旧映射的问题不止「混入站姿」，还有「朝向混用」**：

| 英雄 | 旧 run 映射（adventure.js:114/130/146/162） | 目检实况 | 结论 |
|---|---|---|---|
| hero1 赤霄 | actions_0, actions_1, base_1, base_2 | actions_0 = 朝右奔跑（前膝前顶）；actions_1 = 腾空跃（跳）；base_1 = 朝右大跨步；base_2 = 腾空跃；另外 moves_0 = 朝右蒙面冲刺（大剑） | 真跑 3 张：base_1、actions_0、moves_0；actions_1/base_2 是跳跃 → 旧循环 2/4 帧是跳 |
| hero2 凛晶 | actions_0, actions_1, base_1, base_2 | base_1 = 朝右跨步（盾在前）；**actions_0 / actions_1 / moves_0 原生朝左**（跑/跃）；base_2 = 朝右腾空跃 | 真跑且朝右仅 base_1；actions_0（朝左跑）若镜像可当 contact B；旧循环出现「朝左帧直接混进朝右循环」→ 跑起来会闪向 |
| hero3 夜织 | actions_0, actions_1, base_1, moves_0 | 全是朝右：actions_0 = 跨步；moves_0 = 跨步（略直立）；base_1 = 前膝前顶（但 cut 里带一道脱离的紫色刀光，且该图人物比同角色其他帧画得更大）；actions_1 = 腾空蹬跃 | 真跑 4 张都在，但 base_1 比例偏大、actions_1 读作跳 → 需替换 |
| hero4 量子 | actions_0, actions_1, base_1, base_2 | 全朝右：base_1 = 跨步落地；actions_0 = 前膝前顶（全息环在头顶）；moves_0 = 跨步；actions_1 = 腾空张臂（读作跳）；base_2 = 腾空跃 | 真跑 3 张：base_1、actions_0、moves_0；actions_1/base_2 是跳 |

补充：旧素材是 `tools/pixelize_all.py` 用「单张概念图站立高 = 56px」的**同一缩放系数**逐张切的，而概念图各 sheet / 各姿态本身人体大小并不一致（例如 hero1 actions_0 主体 448px vs base_1 345px，差 30%），再叠加 `computeHeroScales` 的按状态中位数缩放与逐帧裁切，就出现了现状的「忽大忽小 + 落脚一行乱跳」。

---

## 2. 每英雄的 4 帧构成（来源 + 角色定位）

顺序即循环顺序：**run_0 → run_1 → run_2 → run_3 → run_0**（contact A 前腿落地 → passing A 收腿前顶 → contact B 换腿落地 → passing B 收腿前顶）。

| 英雄 | run_0 | run_1 | run_2 | run_3 |
|---|---|---|---|---|
| hero1 赤霄 | 现有 `base c1`（大跨步落地） | **新生成**（sheet 左：passed 膝前顶） | **新生成**（sheet 右：换腿落地跨步） | 现有 `actions c0`（后腿蹬地/前膝前顶） |
| hero2 凛晶 | 现有 `base c1`（跨步，盾在前） | **新生成**（passing，剑后摆） | 现有 `moves c0` **水平镜像**（原生朝左→朝右） | **新生成**（passing，盾前收） |
| hero3 夜织 | 现有 `actions c0`（跨步） | **新生成**（sheet 左：passing） | **新生成**（sheet 右：换腿落地跨步） | **新生成**（passing，另一膝） |
| hero4 量子 | 现有 `base c1`（跨步落地） | **新生成**（sheet 左：passing） | **新生成**（sheet 右：换腿落地跨步） | 现有 `actions c0`（前膝前顶） |

- 新生成合计 **8 张**（hero3 共 3 张，符合「确有需要 3 张也可」），既有真跑帧复用 **8 张**（其中 hero2 1 张为镜像）。
- hero3 的 `base c1` 与 `actions c1` 经试算后弃用：`base c1` 归一后头部/躯干明显比其他帧大一号，`actions c1` 读作跳跃（对比图：`raw/_inspect/hero3_run3_candidates.png`）。

---

## 3. 生成记录（prompt / 参考图 / 迭代）

工具：WorkBuddy `ImageGen`（文生图 + 图生图，`image1/image2` 传参考、白底、1536×1024 双姿或 1024×1024 单姿）。原始文件全部保留在 `raw/gen/`。

| 英雄 | 调用 | 文件 | 结果 |
|---|---|---|---|
| hero1 | ① 双姿大图（参考 actions c0 + base c1） | `hero1_run_ai_v1.png` **采用** | 左=passing 膝前顶 / 右=换腿落地跨步，两姿都清晰、朝右，一次通过 |
| hero2 | ① 双姿（参考 base c1 + base c0） | `hero2_run_sheet_dup_v1.png` 弃 | 两个姿态几乎一模一样（模型复制同一姿） |
| hero2 | ② 单姿 passing A（文生图） | `hero2_passingA_single_v2_stride.png` 弃 | 画成了长跨步（非 passing） |
| hero2 | ③ 单姿 passing B（文生图） | `hero2_run_passingB_single_v1.png` 弃 | 姿态对，但像素化后头发/盾/手臂糊在一起 |
| hero2 | ④ 图生图（base c1，high fidelity）passing B | `hero2_run_passingB_v2.png` **采用** | 支撑腿垂直 + 另一膝前顶，剑后摆、盾胸前，头部清楚 |
| hero2 | ⑤ 图生图（base c1，high fidelity）passing A | `hero2_run_passingA_v2.png` **采用** | 同款干净 passing，与 run_0/run_2 比例一致 |
| hero3 | ① 双姿（参考 actions c0 + base c1） | `hero3_run_ai_v1.png` **采用** | 左=passing 拳收胸前 / 右=换腿落地大跨步，两姿可用 |
| hero3 | ② 单姿 passing B（参考生成图 + actions c0） | `hero3_run_passingB_v1.png` **采用** | 后补的第三张，替换比例偏大的 base c1 |
| hero4 | ① 双姿（参考 base c1 + actions c0） | `hero4_run_ai_v1.png` **采用** | 左=passing / 右=换腿落地跨步；图底带一条灰色地平线，进管线前按连通域剔除 |

**hero1 prompt（左右两姿，作为模板）**
> A 2D game character animation keyframe sheet: exactly TWO full-body poses of the same character placed side by side, both at the same scale, pure side view facing RIGHT, both standing on the same invisible ground line, wide white gap between the two figures, NO ground shadow, no text, no border, no extra objects. Character (match the reference images exactly in design, colors, proportions and painted semi-realistic anime style): young male fire swordsman, black hair in a high ponytail whose tips blaze like orange flame, red headband, red scarf-cowl, orange-red sleeveless tunic with dark sash and waist cloth, black baggy trousers, dark armored bracers and gloves, holding a pair of short swords wreathed in orange fire in his hands. LEFT FIGURE — running passing pose: torso leaning forward, one leg straight and vertical under the hips with the foot flat on the ground, the other leg bent with the knee lifted forward at waist height and the shin hanging down, both arms bent at the elbows and swinging close to the torso, the two flame short swords held low at his sides, small flame tongues trailing. RIGHT FIGURE — running contact pose: torso leaning forward, the other leg stretched far forward with the foot about to strike the ground in front, the trailing leg bent and extended behind with the foot lifted off the ground, arms swinging in opposition (one forward, one back), the flame short swords low in his hands. Pure flat white background #FFFFFF, crisp clean edges, generous white margin on all sides, nothing cropped.

**hero2（图生图版，采用的两张）**
> Redraw the exact same character from the reference image with the same design, colors, armor, hair, ice sword and round ice shield and painted style, as ONE full-body figure, pure side view facing RIGHT, on pure flat white background #FFFFFF, no shadow, no text, no border, full body visible head to toe. Change ONLY the legs and arms into a compact mid-run passing pose: her legs are close together under her body — one leg is straight and vertical directly under her hips with the foot flat on the ground, the other leg is bent with the knee raised forward at waist height and the shin hanging down, so the stride is short and compact, legs overlap. Her sword arm is swung FORWARD and low in front of her thigh, the ice sword pointing down-forward. Her shield arm is pulled BACK beside her hip, the round ice shield low and behind her, NOT in front of her chest. Torso upright with a slight forward lean, head up and clearly visible, long hair flowing back in a clean stream.
>
> （另一张仅把手臂/盾方向改为：sword arm swung back low behind hip；shield held low beside hip，其余相同。）

**hero3 双姿 prompt**
> A 2D game character animation keyframe sheet: exactly TWO full-body poses … Character: slim agile ninja in a dark purple hooded bodysuit, hood up, face covered by a dark mask with two glowing violet eyes, glowing violet accent lines on the chest and limbs, tactical belt with pouches, a coil of rope hanging at the hip, purple-wrapped forearm guards, dark boots, empty hands (no weapon). LEFT FIGURE — compact mid-run passing pose: torso leaning forward, one leg straight and vertical directly under the hips with the foot flat on the ground, the other leg bent with the knee lifted forward at waist height and the shin hanging down, both arms bent at the elbows and held close to the torso, fists near the chest. RIGHT FIGURE — long running stride pose: torso leaning forward, the leg that is behind in the reference images is now stretched far forward with the foot striking the ground in front, the trailing leg bent and extended behind with the foot lifted off the ground, the opposite arm swung forward and the other arm swung back. Pure flat white background #FFFFFF, crisp clean edges, generous white margin on all sides, both full figures completely visible from head to toe, nothing cropped.

**hero4 双姿 prompt**
> A 2D game character animation keyframe sheet: exactly TWO full-body poses … Character: athletic male photon hero in a white and graphite-grey futuristic armored bodysuit with glowing cyan-green neon lines and a circular cyan energy core on the chest, sleek white helmet with a visor and a round earpiece disc, a glowing translucent teal holographic energy ring floating behind his shoulders, cyan-trimmed sneakers, empty hands. LEFT FIGURE — compact mid-run passing pose … RIGHT FIGURE — long running stride pose … Keep the glowing teal holographic ring small and behind his upper back only. Pure flat white background #FFFFFF …

（hero3 第三张 / hero4 单姿同理，完整 prompt 保存在对应生成文件名语义中，核心差异是「单姿 + 指定膝盖/手臂」。）

---

## 4. 管线（脚本都在 `production/polish/runfix/scripts/`）

1. `inspect_candidates.py`：把各英雄候选 cut 原图等高拼条，供目检（输出 `raw/_inspect/`）。
2. `build_run_frames.py`（主构建）：
   - 读源：existing = `D:/战斗/assets/_work/cut/<name>.png`；generated = `raw/gen/<name>.png`。
   - 去背：复用 `tools/process_ai_frames.py` 的 `white_bg_to_alpha / green_bg_to_alpha / split_frames / crop_alpha / premul_resize / despeckle`。
   - 去杂：按连通域只保留面积 ≥ 最大连通域 2% 的成分（掉脱离的刀光、火星、hero4 的地面灰线）。
   - 多帧图按列投影 `split_frames(n=2)` 取左右帧；hero2 run_2 用 `ImageOps.mirror` 把原生朝左素材镜像为朝右。
   - 像素化：镜像自 `tools/pixelize_all.py::pixelize_scaled`（20 色 MEDIANCUT 无抖动 + 1px 描边 (24,18,28) + alpha 阈值 0.5 + despeckle）；沿用各英雄调色 `AI_TUNE`（hero3 sat1.45/bri1.25、hero4 sat2.4/bri1.05，其余原样）。
   - **像素密度归一**：逐帧按「腐蚀后的主体连通域高度」把缩放迭代收敛到目标主体高度（hero1 55 / hero2 54 / hero3 56 / hero4 54，≈ 各自待机主体高 −1px），保证各帧「人体像素大小」一致（旧管线用同一缩放系数去乘比例不同的概念图，反而会忽大忽小）。
   - **统一画布与基线**：贴到 96×64 画布，内容最低像素强制落在 **y=63**（画布最后一行，= 脚底基线），主体（去描边后最大连通域）bbox 水平中心对到 **x=48**。越界会裁顶（本次 16 帧均未触发）。
   - 写出 `assets/sprites/heroes/<hero>/run/run_i.png`、`raw/sel/<hero>_run_i_raw.png`（像素化前的已清洁原图，便于追溯）、`run_manifest.json`。
3. `finalize_manifest.py`：补新/旧渲染高度对比、参考像素高 56、建议 k、自动 k、工程 JS 片段、校验项。
4. `make_previews.py`：对比条 PNG（旧 run vs 新 run + 待机）、每英雄循环 GIF（idle 0.7s → run×2，0.28s/帧）、四英雄并排合集 GIF。

复现：`python production/polish/runfix/scripts/build_run_frames.py && python production/polish/runfix/scripts/finalize_manifest.py && python production/polish/runfix/scripts/make_previews.py`（需 Pillow + numpy + scipy；本机用 `C:/Users/22792/anaconda3/python.exe`）。

---

## 5. 对齐实测数据（`run_manifest.json` 同源）

### 5.1 每帧实测（bbox_h=含描边总高，body_h=去 1px 描边后主体高，feet_y=内容最低行，body_cx=主体水平中心）

| 英雄 | 帧 | 角色定位 | 来源 | 处理 | bbox_h | body_h | feet_y | body_cx | 缩放系数 |
|---|---|---|---|---|---|---|---|---|---|
| hero1 | run_0 | contact A | existing base c1 | 原样 | 57 | 55 | 63 | 48.5 | 0.1580 |
| hero1 | run_1 | passing A | gen hero1_run_ai_v1 #0 | 原样 | 57 | 55 | 63 | 47.5 | 0.0614 |
| hero1 | run_2 | contact B | gen hero1_run_ai_v1 #1 | 原样 | 57 | 55 | 63 | 47.5 | 0.0618 |
| hero1 | run_3 | passing B | existing actions c0 | 原样 | 57 | 55 | 63 | 47.5 | 0.1195 |
| hero2 | run_0 | contact A | existing base c1 | 原样 | 56 | 54 | 63 | 48.0 | 0.1552 |
| hero2 | run_1 | passing A | gen hero2_run_passingA_v2 | 原样 | 56 | 54 | 63 | 47.5 | 0.0633 |
| hero2 | run_2 | contact B | existing moves c0 | **镜像** | 56 | 54 | 63 | 48.5 | 0.0884 |
| hero2 | run_3 | passing B | gen hero2_run_passingB_v2 | 原样 | 56 | 54 | 63 | 48.5 | 0.0624 |
| hero3 | run_0 | contact A | existing actions c0 | 原样 | 58 | 56 | 63 | 47.5 | 0.1369 |
| hero3 | run_1 | passing A | gen hero3_run_ai_v1 #0 | 原样 | 58 | 56 | 63 | 47.5 | 0.0661 |
| hero3 | run_2 | contact B | gen hero3_run_ai_v1 #1 | 原样 | 58 | 56 | 63 | 48.0 | 0.0647 |
| hero3 | run_3 | passing B | gen hero3_run_passingB_v1 | 原样 | 58 | 56 | 63 | 47.5 | 0.0610 |
| hero4 | run_0 | contact A | existing base c1 | 原样 | 56 | 54 | 63 | 48.0 | 0.1332 |
| hero4 | run_1 | passing A | gen hero4_run_ai_v1 #0 | 原样 | 56 | 54 | 63 | 48.0 | 0.0744 |
| hero4 | run_2 | contact B | gen hero4_run_ai_v1 #1 | 原样 | 56 | 54 | 63 | 48.0 | 0.0735 |
| hero4 | run_3 | passing B | existing actions c0 | 原样 | 56 | 54 | 63 | 48.0 | 0.1125 |

校验：16 张全部 96×64 RGBA；alpha 取值仅 {0,255}；每张调色板 = 20 量化色 + 描边色 (24,18,28)（唯一色 21）；**同英雄 bbox_h Δ=0px、body_h Δ=0px、feet_y 全 63、body_cx 47.5~48.5（±0.5px 舍入）**。

### 5.2 旧 → 新 渲染稳定性（按引擎现有公式模拟，HERO_K=2.05）

| 英雄 | 待机图高/内容高 | 旧 run 图高 | 旧 k | 旧渲染图高 | 旧 Δ | 新帧图高 | 新 k（不改引擎=自动） | 新渲染内容高 |
|---|---|---|---|---|---|---|---|---|
| hero1 | 59 / 58 | 61,61,48,57 | 1.983 | 121,121,95,113 | **26** | 全 64 | 1.890 | 全 108（改 k=2.05 则全 117，待机 119） |
| hero2 | 59 / 57 | 54,62,51,57 | 2.122 | 115,132,108,121 | **24** | 全 64 | 1.890 | 全 106（改 k=2.05 则全 115，待机 117） |
| hero3 | 59 / 59 | 51,51,58,69 | 2.085 | 106,106,121,144 | **38**（内容高 Δ46） | 全 64 | 1.890 | 全 110（改 k=2.05 则全 119，待机 121） |
| hero4 | 58 / 57 | 60,62,51,56 | 1.982 | 119,123,101,111 | **22** | 全 64 | 1.858 | 全 104（改 k=2.05 则全 115，待机 117） |

> 结论：新帧只要运行时 **k 恒定**（自动公式或 `sc.run = HERO_K` 都是常量），「身高忽大忽小 / 脚底上下跳」彻底消失。

---

## 6. 已知瑕疵（如实，不影响跑动可读性）

- **hero1**：run_1/run_2 生成帧的双刀火焰比旧帧小一点、发梢火焰略高 1–2px；头巾飘带更简化。run_1 躯干比旧帧略直。
- **hero2**：生成模型始终把盾画在胸前（没画出「盾后摆」的 passing A），所以 run_1 与 run3 的盾都在前、剑都在后，两个 passing 的手臂差异很小；run_2（镜像 moves c0）裙摆比其它帧宽一点、头略低。整体仍是清晰的白发冰盾女武神跑姿。
- **hero3**：run_3 的兜帽比 run_0 略大 ~1px；绳圈/腰包位置各帧略有漂移；生成帧比旧帧略亮（旧帧调色 sat1.45/bri1.25 后更暗，新生成图本身偏亮，本次未额外加饱和，观感略鲜艳）。
- **hero4**：全息光环是 AI 每帧自由发挥，形状不统一（run_3 是空心大环、其余为实心光斑，run_1 光斑最大）；run_1 支撑腿略粗。若用户介意，可后续单独把「光环」抽成独立特效层或统一重画。
- 生成图与原设定的甲片细节（如 hero4 护臂颜色偏黑、hero2 裙甲纹路）在 54~56px 像素化后差异不大，但放大看不完全一致。
- 本次**未改任何现有素材**，旧 run 帧仍在原处（跳/滚/技能等其它状态仍在用同一批 cut 帧）；`assets/sprites/heroes/<hero>/run/` 是全新目录。

---

## 7. 工程接入建议（T-R2）

1. **替换 frames.run**（其余状态不动）：见 `run_snippet_HERO_LIST.js`，或 `run_manifest.json` 的 `integration.js_snippet_HERO_LIST`。英雄 5「零·影」复用 hero3 新帧（与现状一致）。
2. **朝向**：新帧原生朝右，与现有 run 约定一致；`drawPlayer` 里 run 分支 `flip = p.face < 0` 保持不变，其它状态（待机/跳/滚/技能，原生朝左）不动。
3. **k（缩放）**：
   - 不改引擎：`computeHeroScales` 用 `median(img.height)` = 64，自动得 `sc.run = HERO_K * idleImgH / 64 ≈ 1.890`（hero4 1.858），**四帧恒定**，角色渲染 ~104–110px（比待机 117–121px 小约 10%）；
   - 想和待机完全等高：在 `computeHeroScales` 返回前加一行 `sc.run = HERO_K;`（2.05）→ 渲染 111–115px ≈ 待机 117–121px。已写进 `scale_tip`。
   - 注意：`drawPlayer` 画布尺寸 = `img.width/height * k`，新画布 96×64 → 渲染 181×131px（其中透明留白多），水平中心对齐 `p.x`、底边对齐 `p.y`，与被替换的旧帧定位方式完全一致；阴影 `shadow(ctx, p.x, 48*...)` 无需动。
4. **帧率**：`F.run.length` 由 4 帧循环，代码里 `Math.floor(p.runT * 11) % F.run.length` 可直接用（11fps ≈ 0.36s/圈）；建议 10–12fps 区间。
5. **打包**：`build_adventure.py` 的 `collect_assets()` 自动遍历 `assets/sprites`，`collectKeys` 从 `HERO_LIST` 取 key → 改完 frames.run 重打包即可；旧 run 帧若不再被引用会自动不内联（jump/roll/cast 仍在用，不会丢）。新增 16 张 PNG 约 45KB（原始），base64 后 ~60KB，包体增量可忽略。
6. **验收建议**：接入后跑 `node tools/adv_smoke_test.js`，并补一张跑动截图（原 `docs/preview/25/26_adv_run_right/left.png` 的现状已目检：旧帧混方向+大小跳变，新帧应不再出现）。

---

## 8. 交付物清单

```
assets/sprites/heroes/
  hero1_chixiao/run/run_0..3.png      # 新（4）
  hero2_linjing/run/run_0..3.png      # 新（4）
  hero3_yezhi/run/run_0..3.png        # 新（4）
  hero4_liangzi/run/run_0..3.png      # 新（4）

production/polish/runfix/
  README.md                           # 本文件
  run_manifest.json                   # 机器可读清单（帧清单/来源/实测/渲染对比/建议 k/JS 片段/校验/瑕疵）
  run_snippet_HERO_LIST.js            # 可直接抄进 src/adventure.js 的 run 映射片段
  preview/
    hero1_chixiao_compare.png         # 旧 run vs 新 run + 待机 对比条（5x，含脚底基线）
    hero2_linjing_compare.png
    hero3_yezhi_compare.png
    hero4_liangzi_compare.png
    runfix_overview.png               # 四英雄合集对比条
    hero1_chixiao_run_loop.gif        # 单英雄循环（idle 0.7s → run×2，0.28s/帧，5x）
    hero2_linjing_run_loop.gif
    hero3_yezhi_run_loop.gif
    hero4_liangzi_run_loop.gif
    runfix_all_heroes_loop.gif        # 四英雄并排同跑（0.32s/帧）
  scripts/
    inspect_candidates.py             # 候选帧盘点条（目检用）
    build_run_frames.py               # 主构建（去背→去杂→分帧→镜像→归一→像素化→摆画布→manifest）
    finalize_manifest.py              # 补渲染对比/建议 k/JS 片段
    make_previews.py                  # 对比条 + GIF
  raw/
    gen/                              # 9 张 ImageGen 原始输出（含 5 次弃用，全部留档）
    sel/                              # 16 张选用帧的「已去背去杂、未像素化」原图（可追溯每张成品来源）
    _inspect/                         # 目检过程图（候选对比、hero2 镜像对比、hero3 候选、GIF 抽帧校验等）
```

---

## 9. 待用户/主理人拍板项

1. **hero2 passing 的盾位**：接受「两个 passing 都盾在前、剑在后」（现方案，0 额外成本），还是要再生成 1–2 次搏一下「盾后摆」？（风险：模型 5 次尝试里从未画出盾后摆）
2. **hero4 全息光环造型不统一**：接受（现方案），还是后续单独把光环做成随帧不同的特效层 / 统一重画？
3. **k 取值**：`sc.run = HERO_K`（与待机等高，推荐）还是沿用自动 1.89（角色小 10%，不动引擎）？
4. **生成额度**：本次 ImageGen 9 次（约 45–90 credits）；如需继续返工 hero2/hero4 会再增加，请确认。
