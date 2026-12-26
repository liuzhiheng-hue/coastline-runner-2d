// T-R1 runfix 交付片段（art-director 产出，工程接入由 T-R2 执行）
// 用法：把每个英雄 frames 里的 `run: HF(...)` 那一行替换为下面的 run 行即可（其余 idle/jump/roll/attack/skill/ult/dead 不动）。
// 说明：
//  - 新 run 帧是自包含 PNG：assets/sprites/heroes/<hero>/run/run_0..3.png，96×64，原生朝右，脚底=画布最后一行(63)，水平中心 x≈48。
//  - 顺序：run_0 contact A → run_1 passing A → run_2 contact B → run_3 passing B（循环回 run_0）。
//  - 第 5 英雄「零·影」(dir: hero3_yezhi) 直接复用 hero3_yezhi 的新 run 帧（与现状一致）。
//  - drawPlayer 的跑动分支 `flip = p.face < 0`、`Math.floor(p.runT * 11) % F.run.length` 均无需改动。
//  - 缩放：不改也行（computeHeroScales 自动算出 run k≈1.89~1.91，四帧恒定，角色略小~10%）；
//          想和待机完全等高，可在 computeHeroScales 末尾加一行：h.scales.run = HERO_K;（= 2.05）

frames: {
  // hero1 赤霄·焰刃
  run: [
    'sprites/heroes/hero1_chixiao/run/run_0.png',
    'sprites/heroes/hero1_chixiao/run/run_1.png',
    'sprites/heroes/hero1_chixiao/run/run_2.png',
    'sprites/heroes/hero1_chixiao/run/run_3.png'
  ],
}
frames: {
  // hero2 凛晶·霜盾
  run: [
    'sprites/heroes/hero2_linjing/run/run_0.png',
    'sprites/heroes/hero2_linjing/run/run_1.png',
    'sprites/heroes/hero2_linjing/run/run_2.png',
    'sprites/heroes/hero2_linjing/run/run_3.png'
  ],
}
frames: {
  // hero3 夜织·幽影
  run: [
    'sprites/heroes/hero3_yezhi/run/run_0.png',
    'sprites/heroes/hero3_yezhi/run/run_1.png',
    'sprites/heroes/hero3_yezhi/run/run_2.png',
    'sprites/heroes/hero3_yezhi/run/run_3.png'
  ],
}
frames: {
  // hero4 量子·跃
  run: [
    'sprites/heroes/hero4_liangzi/run/run_0.png',
    'sprites/heroes/hero4_liangzi/run/run_1.png',
    'sprites/heroes/hero4_liangzi/run/run_2.png',
    'sprites/heroes/hero4_liangzi/run/run_3.png'
  ],
}
frames: {
  // hero5 零·影（dir: hero3_yezhi，与现状一样复用 hero3 素材）
  run: [
    'sprites/heroes/hero3_yezhi/run/run_0.png',
    'sprites/heroes/hero3_yezhi/run/run_1.png',
    'sprites/heroes/hero3_yezhi/run/run_2.png',
    'sprites/heroes/hero3_yezhi/run/run_3.png'
  ],
}

// 可选的缩放覆盖（在 computeHeroScales 里，返回 sc 之前）：
//   sc.run = HERO_K;   // = 2.05，跑动角色渲染身高：hero1 113px / hero2 111px / hero3 115px / hero4 111px（待机 117~121px）
// 不覆盖时：run 帧图高统一 64px，自动 k = HERO_K * idleImgH / 64 ≈ 1.890（hero4 1.858），四帧恒定，渲染身高 ~104~110px。
