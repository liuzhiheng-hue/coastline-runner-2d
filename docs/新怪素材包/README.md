# 《归潮：海岸余烬》新小怪 & 新 Boss 素材包

> 版本：v1.0 ｜ 日期：2026-12-30
> 内容：8 张站图共 **16 只新小怪**（每站 2 只）+ **8 只第二 Boss**（每站 1 只）的立绘、帧动画雪碧图、帧数据、预览动图、Boss 招式粒子规格、程序合成音效。

---

## 1. 目录结构

```
归潮海岸余烬_新怪素材包/
├─ README.md                     ← 本文件
├─ manifest.json                 ← 总清单：小怪/Boss 列表、帧数据路径、招式姿态序列、粒子规格、音效映射
├─ previews/
│  ├─ mobs_overview.png          ← 16 只小怪总览图
│  └─ bosses_overview.png        ← 8 只 Boss 总览图
├─ sprites/
│  ├─ mobs/<mob_id>/
│  │  ├─ <mob_id>_sheet.png      ← 8 帧雪碧图（横排，128×128/帧）
│  │  ├─ <mob_id>_base.png       ← 待机帧（单张 128×128）
│  │  ├─ <mob_id>_frames.json    ← 帧坐标、动画分组、每帧时长
│  │  └─ <mob_id>_preview.gif    ← 2 倍预览动图（256×256，深色底）
│  └─ bosses/<boss_id>/
│     ├─ <boss_id>_sheet.png     ← 6 姿态雪碧图（横排，256×256/姿态）
│     ├─ <boss_id>_pose{0..5}.png← 单姿态 PNG（透明底）
│     ├─ <boss_id>_frames.json   ← 6 姿态名称/坐标 + 完整动画序列（姿态索引 + 时长 ms）
│     └─ <boss_id>_preview.gif   ← 完整招式循环预览动图
└─ sfx/
   └─ boss_0X_*.wav              ← 24+ 个 Boss 招式音效（22050Hz 单声道 16-bit）
```

## 2. 命名与站别对照

### 小怪（16 只）

| 文件夹 | 名称 | 站 | 类型 |
|---|---|---|---|
| mob_01_shazhongmaishao | 沙下埋哨 | w1 风蚀站 | 地/埋伏 |
| mob_02_yuyaguanchong | 余压管虫 | map1 沸潮站 | 地/远程 |
| mob_03_qingzhuifuti | 轻坠浮体 | map2 悬潮站 | 飞/坠击 |
| mob_04_baoziyunmu | 孢子云母 | w3 育潮站 | 地/近战 |
| mob_05_bingke | 冰壳游走者 | w4 凝潮站 | 地/冲锋 |
| mob_06_guixing | 轨行甲虫 | w6 暗潮站 | 地/轨道冲 |
| mob_07_diaogou | 吊钩铁手 | w2 炉心站 | 悬挂/埋伏 |
| mob_08_chuxu | 沙中触须 | w5 沉城站 | 地/埋伏 |
| mob_09_gunxiuqiu | 滚锈球 | w1 风蚀站 | 地/冲锋 |
| mob_10_rongzha | 熔渣蛞蝓 | map1 沸潮站 | 地/近战 |
| mob_11_lansuo | 缆索工蛛 | map2 悬潮站 | 悬挂/埋伏 |
| mob_12_chuihui | 吹灰鼹鼠 | w2 炉心站 | 地/远程 |
| mob_13_duwu | 毒雾蜻蜓 | w3 育潮站 | 飞/远程 |
| mob_14_shuangling | 霜铃蛾 | w4 凝潮站 | 飞/远程 |
| mob_15_shalou | 沙漏钟螺 | w5 沉城站 | 地/远程 |
| mob_16_dianlan | 电缆鳝 | w6 暗潮站 | 地/远程 |

### Boss（8 只第二 Boss，塔主之后的深层守卫）

| 文件夹 | 名称 | 站 | 位移方式 | 弱点 |
|---|---|---|---|---|
| boss_01_fengyuan | 断桥风鸢·断线 | w1 风蚀站 | 空中巡航 | 俯冲卡桥 1.5s |
| boss_02_qibao | 汽爆兽·闷罐 | map1 沸潮站 | 蒸汽滑行+弹跳换位 | 撞墙瘫 2s |
| boss_03_juyu | 浮空巨鳐·沉锚 | map2 悬潮站 | 空中滑翔 | 沉锚后悬停 1.5s |
| boss_04_lutang | 炉膛巨口·焖炉 | w2 炉心站 | 钻地换位 | 冒头/吐息后 1s |
| boss_05_junwang | 雾伞菌王·伞盖 | w3 育潮站 | 慢走+遁地冒头 | 冒头/雾幕后 2s |
| boss_06_xiaowang | 冰羽枭王·雪盲 | w4 凝潮站 | 空中滑翔 | 落地理羽 1.5s |
| boss_07_chenzhong | 沉钟巨像·余鸣 | w5 沉城站 | 重步逼近+沉沙换位 | 敲钟后露核心 2s |
| boss_08_lieche | 末班列车·无归 | w6 暗潮站 | 沿轨来回 | 停靠泄压 2s |

## 3. 素材来源与制作方式（如实说明）

- **立绘**：全部由 AI 文生图（Seedream）生成，透明底/纯白底高清 1536×1536；同一只 Boss 的 6 个姿态是**一张 3×2 动作设定表生成后再切格**，保证造型、配色、风格一致。
- **抠底**：脚本按白底亮度泛洪 + 纯白像素清理，保留浅色烟雾/羽毛/高光。
- **帧动画**：脚本用 Pillow 生成——小怪在立绘上做位移/缩放/旋转合成 8 帧（待机 2 帧 + 攻击 4 帧 + 待机 2 帧）；Boss 用 6 姿态按 `frames.json` 的序列与时长编排成完整招式循环。
- **音效**：脚本用 numpy 波形合成（噪声、扫频、衰减包络、金属/铜钟泛音等）输出 WAV，**未使用任何外部音频素材**。
- **粒子**：全部为程序粒子规格（写入 `manifest.json` 的 `skills[].particles`），不占用贴图体积。

## 4. 接入说明（给 Codex / 引擎）

1. **小怪**：把 `mobs/<id>/<id>_sheet.png` 作为新素材 key 加入 `collectKeys()` 白名单，内联进单文件；`<id>_frames.json` 提供每帧 `x/y/w/h/anim/dur`。接入 `MOB_DEFS` 时按原字段 `k/hw/hh/cy/fly/ai/hp/spd/name/frames` 填，攻击动画播 `attack` 4 帧后回到 `idle`；`attack_particles` 为攻击时建议叠的程序粒子。
2. **Boss**：`<id>_sheet.png` 6 姿态横向排列，`<id>_frames.json` 里 `poses` 给每格坐标、`anim` 给默认循环序列（`pose` 索引 + `dur` 毫秒）。招式对应 `poses` 列表见 `manifest.json` 的 `skills[].poses`；粒子按 `skills[].particles` 各层的 `layer/type/count/color/life` 生成；音效播 `skills[].sfx` 对应 WAV。
3. **三层特效**：前摇（关键帧蓄力姿态 + 汇聚粒子 + 蓄力音）→ 命中（爆发粒子 + 顿帧 60~90ms + 轻震 0.15~0.25s + 一帧白闪）→ 余波（衰减粒子 + 尾音）。
4. **性能**：粒子同屏上限 200，普通招式 60~100，大招 150~200，对象池复用；低端机「低特效」粒子减半、关屏震。
5. **音频**：浏览器需首次点击解锁音频，标题页点「新旅程」时统一解锁；提供静音开关。
6. **规则不变**：Boss 统一写「净化」；每站仍为 1 枚塔印（原塔主掉），第二 Boss 净化给 20 余烬币 + 护符/记录奖励（具体待拍板），不影响八印与章节解锁。

## 5. 重新生成

生成脚本在云主机 `/home/user/tools/`：`build_mobs.py`（小怪）、`build_bosses.py`（Boss）、`build_sfx.py`（音效）、`build_manifest.py`（清单）。修改姿态或时长后重新跑脚本即可重出整包。