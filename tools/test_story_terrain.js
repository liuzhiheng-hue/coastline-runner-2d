// 小怪地形回归：复用冒烟 DOM，测试接口仅在 VM 内注入，不进入游戏或离线包。
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
let harness = fs.readFileSync(path.join(__dirname, 'smoke_story.js'), 'utf8').split('// 1) 加载与标题')[0];
const probe = 'window.__terrainTest = { ground: mobGroundY, spawn: spawnMob, update: updateMobs, hit: mobHit, damage: damageMob, draw: drawMobs, roll: rollDamage, thunder: doThunderBolt, projectiles: updateProjectiles, mode: function(v) { STORY_MODE = v; } }; ';
harness = harness.replace('vm.runInContext(code, sandbox,', "vm.runInContext(f === 'adventure.js' ? code.replace('try { window.__story = storyDebug; }', " + JSON.stringify(probe) + " + 'try { window.__story = storyDebug; }') : code, sandbox,");
async function testTerrain() {
  await new Promise(resolve => setTimeout(resolve, 0));
  const a = windowObj.__adv, t = windowObj.__terrainTest;
  api().enter('w1');
  const g = a.G;
  const original = JSON.stringify(windowObj.__STORY__.w1.mobs);
  assert.strictEqual(g.mobs.length, 13);
  const rows = [];
  function spawn(kind, x) {
    g.mobs = []; g.fx = []; g.parts = []; g.texts = []; g.orbs = []; g.rocks = []; g.warnRings = [];
    g.player.dead = false; g.player.invuln = 100;
    return t.spawn(kind, x);
  }
  for (const x of [1500, 1700, 1900, 2050, 2300]) {
    const expected = x === 1700 ? 491 : x === 1900 ? 470 : x === 2050 ? 470 + 35 * 70 / 120 : 505;
    for (const kind of ['wolf', 'drone', 'golem', 'toadlet']) {
      const m = spawn(kind, x);
      assert(Math.abs(m.gy - expected) < 1e-8, kind + ' spawn');
      m.state = 'guard'; m.stateT = 100;
      t.update(0.016);
      assert.strictEqual(m.gy, expected);
      const ellipses = [], images = [];
      const ctx = gameCanvas.getContext('2d');
      ctx.ellipse = (...args) => ellipses.push(args);
      ctx.drawImage = (...args) => images.push(args);
      m.hp--;
      t.draw(ctx);
      assert(ellipses.some(args => args[0] === m.x && Math.abs(args[1] - expected - 5) < 1e-8), kind + ' shadow');
      assert(images.length > 0, kind + ' sprite');
      if (m.fly) {
        const image = images[0], height = image[4];
        const bob = Math.sin(m.t * 7 + m.bob) * 5;
        assert(Math.abs(image[2] + height / 2 - (expected - m.def.cy + bob)) < 1e-8, 'flying sprite baseline');
      } else {
        const image = images[0];
        assert(Math.abs(image[2] + image[4] - expected) < 1e-8, 'ground sprite baseline');
      }
      m.state = 'idle';
      t.hit(m);
      if (m.fly) assert.strictEqual(g.orbs[0].y, expected - m.def.cy - 4);
      if (kind === 'toadlet') assert.strictEqual(g.orbs[0].y, expected - m.def.hh - 30);
      t.damage(m, 999, 1, { kb: 0 });
      assert(m.dead, kind + ' death');
      assert(g.fx.some(fx => fx.y === expected - 24), kind + ' coin drop');
      rows.push({kind, x, ground: expected, dead: m.dead});
    }
  }
  // 移动和击退跨越坡段后，基准须即时刷新。
  const moving = spawn('wolf', 1700);
  g.player.x = 1950; g.player.y = 470;
  t.update(0.1);
  assert.notStrictEqual(moving.x, 1700);
  assert(Math.abs(t.ground(moving) - (505 - 35 * (moving.x - 1620) / 200)) < 1e-8);
  t.damage(moving, 1, 1, {kb: 100});
  assert.strictEqual(moving.gy, 470);
  const retreat = spawn('drone', 1700);
  retreat.state = 'retreat'; retreat.stateT = 1; retreat.retreatDir = 1;
  t.update(0.1);
  assert(Math.abs(retreat.gy - (505 - 35 * (retreat.x - 1620) / 200)) < 1e-8);
  t.mode(false);
  assert.strictEqual(t.ground(retreat), 505, 'legacy flat behavior');
  t.mode(true);
  // 用窄纵向命中范围区分台地与旧 GY，验证翻滚使用真实高度。
  const flying = spawn('drone', 1900);
  const center = 470 - flying.def.cy;
  g.player.x = flying.x; g.player.y = center - flying.def.hh - 46 + 27;
  g.player.rollHits = [];
  t.roll(g.player);
  assert(g.player.rollHits.includes(flying), 'roll terrain hit');
  // 投石出手地面与目标地面不同：预警、弹道、落地特效必须对齐目标。
  const golem = spawn('golem', 1500);
  g.player.x = 1900; g.player.y = 470;
  t.hit(golem);
  assert.strictEqual(g.rocks[0].gy, 470);
  assert.strictEqual(g.warnRings[0].gy, 470);
  for (let i = 0; i < 70; i++) t.projectiles(0.016);
  assert.strictEqual(g.rocks.length, 0);
  assert(g.fx.some(fx => fx.x === 1900 && fx.y === 472), 'rock impact');
  // 平地站与旧冒险模式保持 GY；关卡配置没有临时刷怪残留。
  api().enter('map1');
  const flat = spawn('drone', 1900);
  assert.strictEqual(flat.gy, 505);
  assert.strictEqual(JSON.stringify(windowObj.__STORY__.w1.mobs), original);
  assert.strictEqual(localStorage.getItem('coast_adv_v1'), null);
  console.log(JSON.stringify({probes: rows, movement: true, roll: true, rock: true, flat: true, errors: []}, null, 2));
  console.log('OK');
}
vm.runInNewContext(harness + '\n(' + testTerrain.toString() + ')().catch(error => { console.error(error); process.exitCode = 1; });', {
  require, __dirname, console, process, setTimeout, clearTimeout, Uint8ClampedArray, Uint8Array, Float32Array, assert
}, { filename: __filename });
