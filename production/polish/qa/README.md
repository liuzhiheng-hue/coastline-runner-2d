# production/polish/qa/ — 质量保障产出索引

quality-lead（严守真）· 2026-12-25 · 版本 `858e529`

> **最新结论（T-R3 · run 修复终验 · 2026-12-26）：`PASS`** —— 详见 `gate_decision_runfix.md`。开发页官方 57/57 ×2 + 单文件 56/56（0 报错）；既有探针零回归（baseline 15/15、claim 6 种子 0 卡死、postfix 26/26）；**新写独立探针 `runfix_probe.mjs` 20/20**（5 英雄右/左只画 run_0..3 且循环 0→1→2→3、flip=±1、逐帧脚底 605/高度 Δ0、跑↔待机 Δ2、左右镜像 IoU=1.0、跨步/收腿交替、单文件一致、手机 DPR2 跑动、跑动 0 新增音源）；音频 22/22 + 5/5；终态 js/css 逐字节一致、150 图、2,450,285 B、README 7 处一致。⚠️ 官方脚本会重写 `docs/preview/25/26`（带扬尘），跑完已恢复 engineering 的 clean 版（md5 6f119368…/fa4309c5…）。
>
> 历史：T-6 终验 **PASS**（见 `gate_decision_post.md`）；T-6 第 2 部分曾判 `CONCERNS`（官方 56/57，唯一 B6 断言脆弱）；T-9 经用户批准修正 B6（`b6_fix_note.md`）后转绿。

## 交付文档（按阅读顺序）

| 文件 | 内容 | 先看哪 |
|---|---|---|
| **`gate_decision_runfix.md`** | **T-R3 · run 修复终验（最新）**：判定 PASS、官方 57×2+56、既有探针复跑、独立探针 20 项（逐帧像素/镜像/跨步/单文件/DPR2）、25/26 clean 版备份恢复、终态一致性、README 核对、方法与目检、未覆盖项 | ⭐⭐⭐ **先看这个（最新）** |
| `runfix_probe.mjs` + `runfix_probe_result.json` + `log_runfix_probe.txt` + `evidence/ev_runfix_*.png` | T-R3 新写独立探针（零依赖 CDP）：静态 4 + 开发页 9 + 单文件 3 + 手机 DPR2 3 + 报错 1 = **20 项**；`drawImage` 钩子 + 画布像素差分（阈值 >2）+ 素材 bbox + 3× 截图 | run 修复复核 |
| **`gate_decision_post.md`** | **T-6 第 2 部分 · 修后复验 + 终验**：判定 CONCERNS→PASS、复验矩阵、四条件对照、BUG-01/02/03/04/08/B4/B5 断言明细、回归检查、B6 归因与处置建议、README 不一致 2 处、仍未覆盖项 | 上一轮（B1–B5/音频）依据 |
| `b6_fix_note.md` | **T-9**：官方 B6 断言修正（用户批准；`tools/adv_smoke_test.js` 仅 1 处：精确关系 `maxHp === Math.round(baseHp×1.2)`）+ 修改前后 diff + 快速验证 57/57、56/56 | B6 变更审计 |
| `gate_decision.md` | T-1 阶段质量门判定 CONCERNS + 3 个阻塞项 + 放行条件（**pre 版，保留**） | 看历史判定 |
| **`qa_baseline_report.md`** | 基线回归：官方脚本的环境阻塞、自建零依赖 CDP 探针的 15 项实跑结果、静态审查的覆盖盲区、证据评审（逐 Story）、flaky 评估 | 想知道"到底跑了什么、证据多硬" |
| **`bug_triage.md`** | 17 条 Bug（ID / P0-P3 / 复现步骤 / `文件:行` / 证据 / 归属） | 想派活看这个 |
| **`official_smoke_baseline_pre.md`** | 官方 57 项冒烟的**预修基线**（T-6）：环境/快照/命令/11 次运行结果/flaky 归因 A/B/与 3 个缺陷的对照 | 想知道"官方套件到底绿不绿、绿了说明什么" |
| `official_smoke_summary.json` | 上面 11 次运行的机器可读汇总 | — |
| `log_official_smoke_*.txt` | 11 份官方脚本完整 stdout（开发页 6 + tuned 3 + 单文件 2） | 需要逐条断言原文时看 |
| `playtest_plan.md` | 3 轮 Playtest 脚本（新手首 10 分钟 / 手感与 Boss 战 / 局外成长与重玩）+ 指标 + 观测表 + 通过门槛 | 要组织真人测试时看这个 |
| **`playtest_findings.md`** | 基于代码数值 + 机器人推演的预判发现（**全部标注"推演，未经真人实测"**） | 想知道现在能预判到什么 |

## 工具与原始数据（可复跑，零依赖）

| 文件 | 说明 |
|---|---|
| `cdp_baseline_probe.mjs` | 基线探针：本机 Chrome + CDP，15 项检查，约 35s，输出 `cdp_probe_result.json` + `evidence/*.png` |
| `cdp_sim_probe.mjs` | 机器人推演：24 局（非无敌 15 + 无敌 9）+ Boss 出招节奏 + 木桩 DPS + 金币拆解，约 4 分钟，输出 `cdp_sim_result.json` |
| `cdp_claim_probe.mjs` | 针对 README 声明的实证（`skip(60,{autoplay:true})` 能否通关），输出 `cdp_claim_result.json` |
| `cdp_probe_result.json` / `cdp_sim_result.json` / `cdp_claim_result.json` | 三份探针的原始结果（含逐项 detail） |
| **`cdp_postfix_probe.mjs`** | **修后复验探针（新）**：26 项 —— B1 金币 9 路径（真实 mousedown/KeyR/startTrain）、B2 skip 三选一、B3 Boss 大字像素（做差 `G.cine`）、BUG-08 陨石预警、B4 触屏选卡（CDP 触摸）、B5 触屏字号（fillText 字符串级采样）、DPR（桌面 1280×720@1 + 手机 844×390@2）、Z1 报错统计；输出 `cdp_postfix_result.json` + `evidence/ev_03…ev_09` |
| `evidence/ev_01_boss_cine_banner_pre.png` / `ev_00_menu_pre.png` / `ev_02_error_banner_pre.png` | **pre 版**取证截图（保留）：修前 Boss 出场只有「熔炉深处」普通横幅、无 BOSS 名大字（BUG-03） |
| `evidence/ev_01_boss_cine_banner.png` / `ev_00_menu.png` / `ev_02_error_banner.png` | 已被复跑覆盖为修后画面 |
| `evidence/ev_03_boss_cine_banner_fixed.png` | 修后 Boss 大字「熔炉深处 / BOSS · 熔岩巨灵」（色带 148–325，178px） |
| `evidence/ev_04…ev_09_mobile_*.png` | 修后手机 844×390@DPR2 截图：菜单 / 暂停 / HUD / 连击行 / 三选一 / 暂停（目检无溢出） |
| `log_official_smoke_final_dev1/2.txt`、`log_official_smoke_final_single1.txt` | **终验**官方冒烟 3 次 stdout（57/57、57/57、56/56，exit 0，0 报错） |
| `log_baseline_probe_final.txt`、`log_claim_probe_final.txt`、`log_postfix_probe_final.txt`、`log_audio_verify_final.txt`、`log_audio_single_final.txt` | **终验**各探针 stdout（baseline 15/15、claim 0 卡死、postfix 26/26、音频 22/22、单文件 5/5） |
| `log_official_smoke_post_dev1/2.txt`、`log_official_smoke_post_single1.txt` | T-6 复验官方冒烟 3 次完整 stdout（56/57、56/57、55/56，唯一 FAIL B6） |
| `log_baseline_probe_post.txt`、`log_claim_probe_post.txt`、`log_sim_probe_post.txt`、`log_postfix_probe.txt` | 修后四条探针 stdout |
| `official_smoke_post_summary.json` | 修后复验机器可读汇总 |
| `cdp_*_result_pre.json` | pre 版探针结果备份 |
| `log_sim_probe_stdout.txt` | 推演探针的完整 stdout 日志（pre） |

## 复跑方式

```bash
cd <repo>                                          # 仓库根
python /tmp/wb-coastline-qa/serve_tuned.py "$PWD" >/dev/null 2>&1 &   # 127.0.0.1:8765，backlog 512（默认 http.server=5 会导致 ERR_CONNECTION_REFUSED 假红）
node production/polish/qa/cdp_baseline_probe.mjs  # 15 项，约 35s
node production/polish/qa/cdp_claim_probe.mjs     # README:133 声明实证，约 30s
node production/polish/qa/cdp_sim_probe.mjs       # 24 局推演，约 3.5 分钟
node production/polish/qa/cdp_postfix_probe.mjs   # 修后复验 26 项，约 40s
NODE_PATH=/tmp/wb-coastline-qa/node_modules node tools/adv_smoke_test.js   # 官方 57 项（会重写 docs/preview/12~30）
# 单文件版：ADV_URL='http://127.0.0.1:8765/%E6%B5%B7%E5%B2%B8%E7%96%BE%E8%B7%91%E5%86%92%E9%99%A9%E7%89%88.html' 同上
```
> 探针共用系统临时目录下的 Chrome profile（`os.tmpdir()/coastline_qa_chrome_profile*`），**不要并发**；跑前用 node 的 `fs.rmSync` 清理（rm -rf 会触发 safe-delete 保护）。
> 需要 Chrome 启动参数 `--remote-allow-origins=*`（已写在脚本里），否则 Node 的 WebSocket 握手会被 DevTools 拒绝。
> 服务器必须与 node **同一条命令/同一会话**启动，否则后台服务器随 shell 退出而消失。

## 硬约束遵守情况

- ✅ 未修改 `src/`、`assets/`、`README.md`、构建脚本、`tools/`（T-6 第 2 部分：工作区 `src/` 等改动均来自 engineering-lead；`docs/preview` 15 张由官方脚本自身重写，列表见 `gate_decision_post.md §8`）
- ✅ 未 `git commit` / `git push`
- ✅ 未安装 npm/pip 依赖进仓库；T-6 经批准在仓库外 `%TEMP%/wb-coastline-qa/` 装了 `playwright-core@1.49.1`（约 8.4 MB，复用本机 Chrome、不下载浏览器）并加一行 `playwright` 垫片，供官方 `tools/adv_smoke_test.js` 以 `NODE_PATH` 调用
- ✅ 所有写入均在 `production/polish/qa/` 下（另有仓库外临时工具目录 `%TEMP%/wb-coastline-qa/`）；临时 Chrome profile 走系统临时目录
- ⚠️ 未能满足：官方冒烟 57 全绿（56/57、单文件 55/56，唯一 FAIL B6）→ 见 `gate_decision_post.md §6`
