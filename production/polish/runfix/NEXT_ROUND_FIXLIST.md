# T-R1 下一轮修复清单（Round 2 候选）· art-director

> 状态：**待 team-lead / 用户拍板**（本轮 T-R1/R3 已 PASS 签收，以下均为非阻断美化项）
> 依据：`production/polish/qa/gate_decision_runfix.md §8` 的 4 项已知美术瑕疵 + quality-lead 给的下一轮验收口径。
> 基线数据（本机以成品 96×64 alpha 掩膜复算，与 QA 实测一致：夜织 run_1 vs run_3 我方 0.9934 / QA 0.9927；contact 0 vs 2 我方 0.9241 / QA 0.9236）。

## 0. 当前轮廓 IoU 基线（96×64 alpha，native）

| 英雄 | 0-1 | 0-2 | 0-3 | 1-2 | 1-3 | 2-3 | 说明 |
|---|---|---|---|---|---|---|---|
| 赤霄 hero1 | 0.550 | 0.697 | 0.625 | 0.585 | 0.585 | 0.755 | 正常交替（跨步/收腿分明） |
| 凛晶 hero2 | 0.472 | 0.531 | 0.524 | 0.423 | **0.477** | 0.404 | 两个 passing 已可区分（≤0.9），仅盾位审美问题 |
| 夜织 hero3 | 0.458 | **0.924** | 0.457 | 0.446 | **0.993** ⚠ | 0.444 | **主问题：两个 passing 近同姿**；两个 contact 也偏像 |
| 量子 hero4 | 0.505 | 0.605 | 0.643 | 0.485 | 0.495 | 0.591 | 交替 OK；问题是光环造型不统一（非轮廓指标） |

下肢带列跨度（native px，乘 ~2.05 即 QA 的渲染 px）：夜织 run_0/1/2/3 = 44/29/45/29（QA 渲染 90/37/92/37 ✓，收腿=37 ≤40、空隙 0 ≤2 达标）。

---

## Fix-1【推荐 · 高确定性】夜织/零·影：让两个 passing 真正可区分

- **目标**：run_1 vs run_3 轮廓 IoU 从 0.993 → **≤0.93（留余量；QA 门槛 ≤0.97）**；顺带把 run_2（contact B）与 run_0 的差异拉到更稳（现 0.924，非硬门槛）。
- **做法**：只替换 **run_3**（passing B）。新生成 1 张「高抬膝 + 前后大幅摆臂」的收腿帧，与 run_1 的「紧凑、双拳收胸前」形成手臂/膝高差异：
  - 手臂：一臂前摆（肘弯、拳在肩前），另一臂**后摆出臀后**（轮廓明显突出到身后）；
  - 腿：支撑腿垂直踩实；另一膝抬高到**胸口高度**、小腿垂直下垂；**双腿贴拢（收腿，不是跨步）**——确保仍满足 QA「收腿跨度 ≤40px / 空隙 ≤2px」；
  - 躯干略直立、前倾小。
- **ImageGen 次数**：正常 **1 次**；允许最多 **3 次**（2 次返工）。若 3 次都不达标：保留现状 + 文档记录（不硬塞差图）。
- **Ready-to-use prompt**（参考图：`raw/gen/hero3_run_ai_v1.png` + `hero3_yezhi_actions__actions__c0.png`，1024×1024）：
  > Using the same purple hooded ninja character and the same painted style as the reference images, draw exactly ONE full-body figure: pure side view facing RIGHT, full body from head to toe completely visible, pure flat white background #FFFFFF, no shadow, no text, no border, generous white margin. POSE — high-knee sprint passing pose with arms in FULL OPPOSITE SWING (not tucked at chest): torso upright with a slight forward lean; the support leg is straight and vertical directly under the hips with the foot flat on the ground; the other leg is folded tightly with the knee lifted HIGH to chest height and the shin hanging straight down, and the two legs stay close together and overlap (compact silhouette, NOT a wide stride); the arm opposite the raised knee is swung FORWARD with elbow bent and fist at shoulder height in front of the chest, while the other arm is swung BACK behind the hip with the fist sticking out behind her back. Character: dark purple hooded bodysuit, hood up, dark mask with two glowing violet eyes, glowing violet accent lines on chest and limbs, tactical belt with pouches, coil of rope at the hip, purple forearm wraps, dark boots, empty hands. Crisp clean edges, readable silhouette, nothing cropped.
- **验收（QA 口径对齐）**：run_1 vs run_3 IoU ≤0.97；跨步帧（0/2）仍 ≥80 渲染px 且空隙 ≥6，收腿帧（1/3）仍 ≤40 渲染px 且空隙 ≤2；脚底行 63、4 帧高 Δ≤1、96×64、朝右、二值 alpha、20 色+描边；hero5 零·影同目录自动生效；重建后我复测 IoU/跨度/高度矩阵并更新 manifest+README，再交 QA 补探针。

## Fix-2【可选 · 二选一】量子 hero4：全息光环逐帧不统一

| 方案 | 内容 | ImageGen | 工程改动 | 风险 |
|---|---|---|---|---|
| **2a 统一重绘** | 重生成 2 张「双姿图」覆盖现有 4 帧源（或至少重画 run_0/run_3 两帧的环，使 4 帧同为「身后实心光斑环」）；prompt 固定环尺寸位置（"a single small solid teal hologram disc floating behind the upper back, same size in every pose"） | 2–4 次 | 无 | 新角色帧需重新归一/对齐/复测；可能丢失现有 run_0 的好比例 → 需目检 |
| **2b 拆独立特效层** | 4 帧角色全部改为「无光环」跑帧（2 张双姿图，2–4 次），环由 `drawPlayer` 追加的 FX 层逐帧画（可复用现成 fx 或新画 1 张 16×16 环） | 2–4 次 | **有**：adventure.js + 打包 + QA 新探针（环位置跟随 p.x/p.y 且不影响脚底/高度） | 改动面大，须工程评估排期；角色轮廓会变，需重测 IoU/高度 |
| **2c 接受现状** | 0 成本；QA 已按「非阻断」记录 | 0 | 无 | 用户可能仍觉得光环闪 |

- **建议**：若用户在意 → 走 **2a**（不改工程、2–4 次调用）；2b 留到后续版本；否则 2c。

## Fix-3【最低优先】凛晶 hero2：两个 passing 的盾位

- 现状两个 passing（run_1/run_3）盾都在胸前、剑都在后，轮廓 IoU 0.477（已经 ≤ QA 的 0.9 可区分口径）；仅「没画出盾后摆」的审美问题。
- 历史：已用文生图×2 + 图生图×2 共 4 次尝试，模型**从未**画出「盾后摆」。
- **做法（想改则试）**：图生图 1 张 passing A：参考 `hero2_linjing_base__base__c1.png`，prompt 强调 "her left arm with the round ice shield is swung BACK behind her hip so the shield is seen edge-on behind her back, the ice sword in her right hand points FORWARD"。
- **ImageGen 次数**：1–2 次，成功率估计低；失败即保留现状。
- **验收**：若改，两个 passing 彼此 IoU ≤0.9（保持单边差异即可）且与 contact 帧仍可分辨与现有 IoU 量级相当；其它对齐口径不变。

## Fix-4【最低优先】赤霄 hero1：生成帧双火刀略小 / 发梢火焰高 1~2px

- 纯观感微调，无功能影响。若做：重生成 1 张双姿图（prompt 加 "the two flame short swords slightly larger and brighter, hair flame tips kept low at head height"），覆盖 run_1/run_2 源。
- **ImageGen 次数**：1–2 次。**验收**：对齐口径不变 + 不影响已过 QA 的 20 项探针。

---

## 调用预算汇总（供用户拍板）

| 组合 | ImageGen 次数 | 大致 credits（5–10/次） | 谁要动 |
|---|---|---|---|
| 仅 Fix-1（推荐） | 1–3 | 5–30 | 仅 art-director（重建+复测），QA 补 IoU/跨度回归 |
| Fix-1 + Fix-2a | 3–7 | 15–70 | 仅 art-director，QA 补回归 |
| Fix-1 + Fix-2b | 3–7 | 15–70 | art-director + engineering（drawPlayer/FX 层）+ QA 新探针 |
| 全部（1+2a+3+4） | 5–11 | 25–110 | art-director + QA 回归 |

## 拍板问题（请 team-lead 转用户）
1. 只做 Fix-1？还是加 Fix-2（2a/2b）？
2. Fix-3 / Fix-4 是否尝试（低优先，可跳过）？
3. Fix-2b 若考虑，请 engineering 先估改动面（`drawPlayer` 后挂 FX 层 + 打包 + 兼容 hero5 复用）。
