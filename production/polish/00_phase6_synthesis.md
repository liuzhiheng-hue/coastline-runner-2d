# Phase 6 打磨 · 主理人汇编（Stage-8 Synthesis）

- 项目：`liuzhiheng-hue/coastline-runner-2d`（私有）· 主线：冒险版（跑酷版冻结）
- 基线：`858e529` · 平台：Web + 手机横屏浏览器 · 评审强度：Lean
- 日期：2026-12-25
- 输入：quality-lead / engineering-lead / art-director / audio-director 四线独立报告（均在本目录下，源码零改动，未 commit）

---

## 1. 阶段质量门判定：**CONCERNS（有条件通过）**

- **不是 FAIL**：真浏览器加载成功，150/150 素材零失败、启动到菜单零 console/page error；核心链路（开局保护、Boss 出场镜头、三段连击 10/12/18、翻滚无敌、三选一、工坊扣费、第 5 英雄解锁、结算评级、错误页）实跑 13/15 PASS，三次一致非 flaky；24 局模拟无崩溃无卡死（存档结构完整）。
- **不是 PASS**：存在阻断项，必须清零后由 quality-lead 复验，才能把判定改为 PASS。

### 必须关掉的阻断项（MUST-FIX，发布 / 转 PASS 前提）

| # | 项 | 证据强度 | 归属 | 改动量级 |
|---|---|---|---|---|
| B1 | **中途退出丢金币**（暂停→回菜单 `goMenu()` 直接 `clearWorld`，不 `settleMeta`；实测 18 枚蒸发）BUG-01 | 实跑 CONFIRMED | engineering-lead | <10 行 |
| B2 | **`skip()+autoplay` 在三选一面板静默卡死**（6/6 种子卡死、0 通关），`README:133` 自动演示声明不成立 BUG-02 | 实跑 CONFIRMED | engineering-lead + README 文案 | 1 行 + 文案 |
| B3 | **Boss 出场大字是死代码**（`drawBanner:3118` 判 `state==='cine'`，该状态不存在；实测色带 130px 应为 178px），README 用作交付证据的 `14b` 截图里没有 Boss 名 BUG-03 | 像素实测 CONFIRMED | engineering-lead + 重拍截图 + README | 1 行 + `G.banner=null` |
| B4 | **触屏三选一点不了 → 手机端软锁**（`pointerdown` play 分支只走 `hitTouchBtn`/摇杆，从不 `tapHotspots`；`openChoice` 不设 paused）art Top-1 | 代码确认（主理人复核 :1812-1823） | engineering-lead，QA 补断言 | ~3 行 |
| B5 | **手机横屏可读性**：HUD 7.0–9.8 CSS px、无 DPR backing store（canvas 写死 1280×720，全仓无 devicePixelRatio）、`user-scalable=no` 无补救 art Top-2 | 静态 + 截图像素换算 | engineering-lead + art-director | 0.5–1 d |

> B4/B5 属于"用户在手机上会遇到的功能/可用性缺陷"，平台已定为 Web+手机浏览器，故按阻塞项对待；其余成员未提出与 B1–B5 冲突的结论。
> 一致性核对：`150` 个引用 key 在 rich/asset 两侧独立复算一致；`production/` 为唯一未跟踪目录，`src/`、`assets/`、构建脚本、README 零改动。

### 本批建议顺手带上（低风险 1 行类）

- BUG-04 `pick()` 改走 `rng()`（固定种子对 map3 Boss 生效）+ 清理重复 `rand()`
- BUG-10 补 3 条断言（A5 渲染像素、map3 种子、退出结算）；BUG-11 探针开头清 `localStorage`

---

## 2. Lean 强度下的"本轮不做但必须记账"

### 设计/平衡（需 design-strategist 拍板，归属 BUG-05/06/08/09）
- 陨石"早跳惩罚"：安全跳跃窗口 0.34s vs 预警 0.95s，预警圈 r62 < 判定 70；机器人 map1 0/5 通关的主因（推演+数学解算）
- 三选一第二次（8 杀）27 局 0 次触发；工坊 hero5 400 金币 ≈ 28 局；评级 S 塌缩为"无伤"
- 零·影与夜织局内贴图完全一致（付费解锁无视觉差异，art BUG-07）

### 技术/性能（engineering-lead，非阻塞）
- 每帧像素覆盖 ≈6.4–6.9 屏（真机需测）；数组无上限/无视锥裁剪；每帧新建 ~15 渐变
- 启动解 3 张地图共 16.5 MB RGBA（一局只用 1 张），4G 估算首屏 4–6 s；无 `im.decode()`
- 构建：node 缺失或脚本抛错都静默回退 300 素材（2.99 MB，exit 0）；`html.replace` 无锚点断言；字节级不可复现
- 回归脚本：依赖 playwright 却无 package.json、Chrome 路径硬编码、截图写进 `docs/preview/`、只测开发页；缺版本号/CHANGELOG/存档 schema 版本
- README 仍教人跑 `build.py` 重新生成跑酷版（与冻结冲突）；体积/断言数文案与实测不符（2.31 MB / 56 项）

### 音频（audio-director，非阻塞）
- 无总线/无限幅，4 条路径可硬削波（大招清场、3 油桶连锁、练习房连按 1~6、狂暴四陨石）
- 移动端扬声器倒挂：危险/状态音全低频主导，奖励音高频最响
- Boss 狂暴、破绽窗口完全无音；6 招共用同一前摇音；预警族（陨石/冲击波/紫弧斩/弹幕/小怪前摇/自爆倒计时）全无音
- 无 BGM/环境声（默认建议维持零音乐，预算放在关键音上）；无音量档、取消静音无反馈

### 美术/合规（art-director）
- 帧锚点抖动（hero3 run 内容高 Δ46px、hero4 roll 整帧左跳 ~7px、机械蜂上跳 13px 等）
- AI 素材授权：仓库无 LICENSE/CREDITS/生成记录，7 类素材需发行主体确认；建议补 CREDITS + AI 生成披露
- 未引用素材 169 个（1.35 MB 孤立 + 跑酷版专用 66）
- Basic 可访问性最小改动清单 B-1…B-12（约 9–11 h）：无 `prefers-reduced-motion`、无触屏静音、命中区重叠（技/大永远判跳）、安全区未适配、部分文字重叠

---

## 3. 未验证项（透明登记）

| 项 | 状态 | 解锁条件 |
|---|---|---|
| 官方 `adv_smoke_test.js` 57 项 | 未实跑（缺 playwright） | 允许仓库外临时装 `playwright-core`（~10 MB，复用本机 Chrome） |
| 单文件版 `海岸疾跑冒险版.html` | 未验证 | 重跑 `build_adventure.py` 后与开发页对照 |
| 触屏 9 项 / 触屏软锁复现 | 静态确认，未设备仿真 | 开 CDP 设备仿真或真机 |
| 真机帧率 / 内存 / iOS Safari | 未测 | QA 真机 Performance 采样 10 s |
| 3 轮真人 Playtest | 未执行（脚本已就绪） | 真人受试者跑 R1 新手轮 |

---

## 4. 放行门槛（转 PASS 条件）

1. B1–B5 全部修复；B5 允许按"最小改动"落地（触屏字号 ×1.35 + DPR 2× backing store + 放开缩放 + 测试回归）。
2. `cdp_baseline_probe.mjs` 15/15 PASS、`cdp_claim_probe.mjs` 声明 A 组 6/6 不再卡死、B4 像素断言 `bandH=178`。
3. README 两处不实文案更正 + `14b` 截图重拍。
4. （建议）官方 57 项跑通并进 CI 基线。

---

## 5. 终验结果（2026-12-26）—— **PASS**

用户批准后完成并经 quality-lead 终验签收：

| 项 | 结果 |
|---|---|
| B1 中途退出/重开丢金币 | 修复（`bankRunCoins()`，覆盖 goMenu/暂停重开/各态 R/调试接口；练习局不入账、结算不双计） |
| B2 `skip()+autoplay` 三选一卡死 | 修复（`autoPick`；6 种子 0 卡死 6/6 到结算；`autoPick:false` 返回 `{stalled:true}`）；README:133 按实测改写 |
| B3 Boss 出场大字死代码 | 修复（`drawBanner` 判 `G.cine`；像素带 148/325/178；14b 重拍可见 Boss 名；删除重复暗红飘字） |
| B4 触屏三选一软锁 | 修复（play 态 pointerdown 先走 `G.choice && tapHotspots(pt)`；真实触摸实测选卡不误触技能） |
| B5 手机可读性 | 触屏 `ts()` ×1.35（HUD 全部文本 175 条 ≥10.29 CSS px）+ DPR 2× backing store + 放开缩放；桌面恒等 |
| BUG-04 / BUG-08（最小版） | `pick()` 走 `rng()`（map3 种子生效）；预警圈 r=70 + 落石帧"跳！"可读信号 |
| 设计/平衡其余（05/06/07/09） | 本轮未做，留待下一轮（见 §2） |
| 音频 P0（用户批准） | 已落盘：总线 0.85 + Compressor(−16dB/8:1/3ms/120ms)、NOISE 1.6s+attack、20 个新音色（狂暴/破绽/六招前摇分声/预警族/落地/自爆/静音总线）、低频谐波层与层级重标；无 BGM |
| HUD 标签补齐（用户批准） | 分数/最高/英雄称号/强化徽章/静音按钮/世界层提示入 `ts()`；README:75 按实测改写 |
| 官方断言 B6（用户批准） | 改为 `maxHp === Math.round(baseHp*1.2)`；开发页 57/57 ×2、单文件 56/56 |

终验证据（`production/polish/qa/gate_decision_post.md` 终验章节 + `log_*_final.txt`）：
官方 57/57 ×2、单文件 56/56；`cdp_baseline_probe` 15/15；`cdp_claim_probe` 6/6 不卡；`cdp_postfix_probe` 26/26；音频独立复跑 22/22 + 单文件 5/5；`src/adventure.js`(217,154 B) 与单文件 `#game-code` 逐字节一致；单文件 2,436,930 B（gzip 1.63 MB / brotli 1.56 MB）；跑酷版四文件未动。
改动面（未 commit）：21 个已跟踪文件 M（README、adventure.html、15 张 docs/preview、src/adventure.js、src/style.css、tools/adv_smoke_test.js、海岸疾跑冒险版.html）+ `production/` 报告目录。

**仍未覆盖（不因 PASS 消失，建议发布后/真机补测）**：真机帧率/发热与内存（DPR2 后备缓冲 + 音频真实负载）、iOS Safari / 刘海 SafeArea / 静音拨片 / 蓝牙延迟、音频实听主观项（仅合成路径+f0 指纹+峰值，非人耳）、真人 Playtest 三轮（R1–R3 仍为推演）、多指/旋屏手感、工坊与练习房提示触屏字号目检、DPR2 降级预案（低端机可 cap 1.5）。

**下一步（Phase 7 发布，待用户启动）**：版本号/CHANGELOG、静态托管 ASCII 文件名、AI 素材授权/CREDITS、页面部署与上线清单、回归进 CI（含 tuned 静态服务与 playwright-core 依赖声明）。
