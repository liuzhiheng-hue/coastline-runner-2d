# 后五站机关素材替换 · 2026-12-30

本轮根据用户对暖炉及同类粗糙贴图的反馈，用 pixel-search-zh 本地图库替换 5 类、13 处程序色块机关。选图来自 Pixel Art Atlas 1.4M（Angais/pixel-art-atlas-1.4m），按图库附带声明使用 CC0 1.0，可商用、修改，无需署名。图库图像本身由 AI 生成，本轮未调用新生图服务。

| 地图 / 实物 | 代码类型 | 图库编号 / 类别 | 游戏高度 | 交互前 → 后 |
| --- | --- | --- | --- | --- |
| 炉心站冷却闸 ×2 | gauge | 962760 / pressure gauge | 表盘80 + 管座24 px | 原指针 → 归位指针 |
| 育潮站菌眼 ×3 | vent | 533420 / glowcap mushroom | 80 px | 发亮菌伞 → 灰暗封带菌伞 |
| 凝潮站暖炉 ×2 | furnace | 1135115 / smelting furnace | 112 px | 熄火铁炉 → 燃烧铁炉 |
| 沉城站石碑 ×3 | stela | 836023 / obelisk | 112 px | 暗纹石碑 → 青绿亮纹 |
| 暗潮站配电箱 ×3 | breaker | 499203 / fuse box | 96 px | 红色指示 → 青绿通电指示 |

原始16×16透明PNG与 sources.json 保留在本目录。入游戏素材在 assets/sprites/story/，十张均为最近邻显示；暖炉、石碑、配电箱裁掉左右空列至14×16，两种状态用同一裁切、尺寸和脚底锚点。状态由原有 lit/flags 决定，存档 ID、机关数量、交互范围、奖励及任务流程均沿用。

检索先检查 english/unknown/matched，再实际查看候选拼图。检索词包含 furnace、gauge、glowing mushroom、obelisk、fuse box；未采用 stela 搜出的植物或 breaker 搜出的武器。育潮站任务是“封住菌眼”，因此按故事实体选择菌类，而不是把代码 vent 直译成风扇。

本地检索脚本的 catalog-subjects 解码遇到 Node Buffer 底层偏移，初次结果出现重复 id=0 和空类别；在一次性脚本中用 Uint8Array.from(starts).buffer 生成精确数据副本后重新检索，选中编号与类别均复核。安装的技能及其图库未修改。

衍生状态：铁炉暖色像素压暗为熄火状态；表盘擦去旧针并画归位针；菌眼压暗配封带；石碑加强刻纹；配电箱红色指示换青绿。运行时只选取对应PNG，附小范围低透明度光晕与底部阴影。

![五类素材双状态](sprite-states.png)

![实机双状态对照](../../shots/2026-12-30-mechanism-art/mechanisms-ingame.png)

验证：现有冒烟、地形、八站进程回归通过；Chrome 开发版与断网离线版各28项（13处×2状态+2项触屏），检查真实绘图key、脚底锚点、交互触发、加载失败为空与读档恢复。触屏是844×390浏览器仿真，非手机真机。离线包 9674564 字节，比本轮前增加 5957 字节。旧冒险页可到菜单。详见 ../../shots/2026-12-30-mechanism-art/validation.json。

直接在 D:/战斗 施工，本地提交不 push；提交后清理本轮检索导出、浏览器 profile 与一次性脚本。原始用户文件与上轮存档不动。
