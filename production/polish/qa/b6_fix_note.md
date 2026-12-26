# T-9 · 官方冒烟 B6 断言修正说明（用户批准）

**结果**：修正后 `tools/adv_smoke_test.js` 开发页 **57/57 exit 0**、单文件 **56/56 exit 0**（console/page errors 0）。B6 由红转绿，其余 56/56 项不变。

- 授权：team-lead 转达「用户已批准改官方断言 B6（精确关系，非容差）」。
- 改动范围：**仅 `tools/adv_smoke_test.js` 一处 B6 块（原第 535–542 行 + 第 547 行）**；未动 `src/adventure.js`、`src/style.css`、`README.md`、构建脚本、单文件包。文件保持 BOM + CRLF（862 行 CRLF / 0 行 LF-only），`node --check` 通过。
- `git diff --stat -- tools/adv_smoke_test.js`：`1 file changed, 8 insertions(+), 5 deletions(-)`（工作区 `git status` 新增 `M tools/adv_smoke_test.js`）。

## 为什么这样改

- 旧断言：`ratio = +(am.maxHp / am.def.hp).toFixed(2)` 后硬等 `ratio === 1.2`。
- 代码规则（`src/adventure.js:990`，未改）：`m.maxHp = Math.round(m.maxHp * 1.2); m.hp = m.maxHp;`。
- `Math.round(base × 1.2)` 取整后，只有基础血 20（24/20=1.2）与 44（53/44=1.2045→显示 "1.20"）能让 `ratio===1.2` 成立；基础血 28 → 34/28=**1.214**、18 → 22/18=**1.222** 必然红。
- T-6 复验时 BUG-04 把 `pick()` 改为种子 rng 后，seed `20261225` 的词缀怪从 20/44 血怪变为 28 血铁狼，旧断言由「偶然绿」变稳定红（旧快照同环境 57/57、B6 ratio 1.2；工作区 56/57、B6 ratio 1.21）。
- `snapshot()` 的 `mobs` 字段是字符串数组（`kind@x:hp/affix/state`），**没有** baseHp/maxHp 字段；但测试里拿到的活体小怪对象自带 `m.def.hp`（即 src 同一份 `MOB_DEFS[...].hp`：drone 18 / wolf 28 / cultist 20 / golem 44），所以无需改 src、也无需在测试里另抄一份基础血表。

## 改法（before → after）

```diff
@@ -532,19 +532,22 @@
     G.just = {}; a.setSeed(20261225); a.start(0, 0); G.just = {}; a.god(true);
     const s0 = a.snapshot();
     const z0 = { zone: s0.zone, name: s0.zoneName, banner: s0.banner, plats: s0.platforms, grapples: s0.grapples, inter: s0.inter };
-    const affs = G.mobs.map(m => m.affix).filter(Boolean);
-    const am = G.mobs.filter(m => m.affix)[0];
-    const ratio = am ? +(am.maxHp / am.def.hp).toFixed(2) : 0;
+    // T-9（用户批准）：不再拿 maxHp/base 的比值硬等 1.2（Math.round(base*1.2) 取整后 28->34 比值为 1.214、18->22 为 1.222）；
+    // 改为精确关系断言：带词缀小怪出生满血 maxHp === Math.round(基础血 * 1.2) 且 hp === maxHp。基础血取 src 同一份定义 m.def.hp。
+    const affMobs = G.mobs.filter(m => m.affix).map(m => ({ kind: m.kind, affix: m.affix, baseHp: m.def.hp, maxHp: m.maxHp, hp: m.hp }));
+    const affs = affMobs.map(o => o.affix);
+    const ratio = affMobs.length ? +(affMobs[0].maxHp / affMobs[0].baseHp).toFixed(3) : 0;   // 仅作信息展示，不再参与断言
+    const affHpOk = affMobs.length > 0 && affMobs.every(o => o.maxHp === Math.round(o.baseHp * 1.2) && o.hp === o.maxHp);
     G.player.x = 400; G.just = {}; a.step(1);
     const z1 = { zone: G.zoneIdx, name: G.map.zones[G.zoneIdx].name, banner: G.banner ? G.banner.title : null };
     const totalZones = G.map.zones.length;
     G.seedFixed = false;
-    return { z0, affs, ratio, z1, totalZones, mobCnt: G.mobs.length };
+    return { z0, affs, affMobs, affHpOk, ratio, z1, totalZones, mobCnt: G.mobs.length };
   });
...
-  check('B6 精英词缀：每局 1~2 只小怪带 shield/swift/volatile，满血 ×1.2', zoneT.affs.length >= 1 && zoneT.affs.length <= 2 && zoneT.affs.every(k => ['shield', 'swift', 'volatile'].indexOf(k) >= 0) && zoneT.ratio === 1.2, zoneT);
+  check('B6 精英词缀：每局 1~2 只小怪带 shield/swift/volatile，带词缀出生满血 = Math.round(基础血 × 1.2)', zoneT.affs.length >= 1 && zoneT.affs.length <= 2 && zoneT.affs.every(k => ['shield', 'swift', 'volatile'].indexOf(k) >= 0) && zoneT.affHpOk === true && zoneT.affMobs.every(o => o.maxHp === Math.round(o.baseHp * 1.2) && o.hp === o.maxHp), zoneT);
```

断言仍保持原语义且更严：① 每局 1~2 只带词缀；② 词缀只能是 shield/swift/volatile；③ **每只**带词缀的小怪出生满血 `maxHp === Math.round(def.hp × 1.2)` 且 `hp === maxHp`（旧断言只看第 1 只的比值）。`ratio` 保留在 detail 里仅供阅读，不参与断言。

## 快速验证（T-9 内实跑，未改 src；此时 T-8/音频补丁尚未落盘）

| 运行 | 结果 | 耗时 | 备注 |
|---|---|---|---|
| 开发页 ×1（`log_official_smoke_t9_dev1.txt`） | **57/57**，fail 0，exit 0 | 17.1 s | errors 0；B6 detail：`affMobs:[{kind:"wolf",affix:"swift",baseHp:28,maxHp:34,hp:34}], affHpOk:true, ratio:1.214`（信息值） |
| 单文件 ×1（`log_official_smoke_t9_single1.txt`） | **56/56**，fail 0，exit 0 | 15.4 s | errors 0；同一 B6 detail |

复跑方式不变：`python /tmp/wb-coastline-qa/serve_tuned.py "$PWD" &` 后 `NODE_PATH=/tmp/wb-coastline-qa/node_modules node tools/adv_smoke_test.js`（单文件加 `ADV_URL='http://127.0.0.1:8765/%E6%B5%B7%E5%B2%B8%E7%96%BE%E8%B7%91%E5%86%92%E9%99%A9%E7%89%88.html'`）。官方脚本仍会重写 `docs/preview/12~30`。

## 待办提醒（终验时一并确认）

- 若 T-8 的 HUD `ts()` 或音频补丁改到 `assignAffixes` / `MOB_DEFS` / 小怪 `maxHp` 初始化，请复跑本 B6（它现在直接读 `m.def.hp` 与 `m.maxHp`，对这些改动敏感是正确的）。
- 终验仍按 team-lead 清单：官方 57 开发页 ×2 + 单文件 ×1、`cdp_baseline_probe`、`cdp_claim_probe`、`cdp_postfix_probe` + 音频验收断言（audio-director §5 V1–V15）→ 更新 `gate_decision_post.md` 给最终 PASS/CONCERNS。此时 B6 已不再是阻塞项；`gate_decision_post.md` 的 §6 在终验时按“已由 T-9 关闭（用户批准）”改写。
- `gate_decision_post.md` §7-1（README:133「不开无敌 6/6」文案）与 §7-2（HUD 标签 ts）按 team-lead 计划由 engineering-lead 的 T-8 处理；终验时核对 README 实际文案。
