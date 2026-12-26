// 天气 / Boss 战地形 / 像素地形 截图脚本（Playwright + 本机 Chrome，不下载浏览器）
// 用法：项目根目录起本地服务 `python -m http.server 8765`，然后：
//   $env:NODE_PATH='<含 playwright 的 node_modules 目录>'; node tools/adv_weather_shots.js
// 截图输出到 docs/preview/38~43_adv_*.png；退出码 0 = 截图完成且控制台 0 报错
const { chromium } = require('playwright');
const path = require('path');

const CHROME = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const URL = process.env.ADV_URL || 'http://127.0.0.1:8765/adventure.html';
const OUT = path.join(__dirname, '..', 'docs', 'preview') + path.sep;
const errs = [];
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errs.push('console.error: ' + m.text()); });
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  await page.goto(URL);
  await page.waitForFunction(() => window.__adv && window.__adv.G.state === 'menu', null, { timeout: 20000 });
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
  await sleep(150);

  // ---- 三张地图的天气（map0 暴雨 / map1 风雪 / map2 雷暴）----
  const maps = [[0, '38_adv_weather_map1_rain.png'], [1, '39_adv_weather_map2_snow.png'], [2, '40_adv_weather_map3_storm.png']];
  const wInfo = [];
  for (const [mi, file] of maps) {
    await page.evaluate((mi) => { const a = window.__adv, G = a.G; G.just = {}; a.start(0, mi); G.just = {}; a.god(true); a.setX(760); a.step(70); G.just = {}; }, mi);
    if (mi === 2) {
      // 等一记落雷出现（bolt 存在）再截
      await page.evaluate(() => { const a = window.__adv, G = a.G; for (let i = 0; i < 600 && !(G.weather && G.weather.bolt); i++) a.step(1); a.step(1); });
    }
    await page.evaluate(() => { window.__adv.render(); });
    await page.screenshot({ path: OUT + file });
    const s = await page.evaluate(() => { const s = window.__adv.snapshot(); return { map: s.map, weather: s.weather, wind: s.wind, drops: s.drops, flakes: s.flakes, bolt: s.bolt, flash: s.flash }; });
    wInfo.push(s);
  }
  console.log('weather:', JSON.stringify(wInfo));

  // ---- Boss 战地形：map0 熔岩巨灵（lava）/ map1 虚空吞噬者（void）----
  const arenas = [[0, 'lava', '41_adv_arena_lava.png'], [1, 'void', '42_adv_arena_void.png']];
  const aInfo = [];
  for (const [mi, theme, file] of arenas) {
    // 进入 Boss 区 → 醒来 → 升起地形
    await page.evaluate((mi) => { const a = window.__adv, G = a.G; G.just = {}; a.start(0, mi); G.just = {}; a.god(true); a.toBoss(); a.step(1); G.just = {}; a.step(80); }, mi);
    const s0 = await page.evaluate(() => { const a = window.__adv, G = a.G; a.render(); const s = a.snapshot(); return { arena: s.arena, plats: s.platforms }; });
    // 强制狂暴 → 等第一条裂隙进入 pre-warn/burst
    const st = await page.evaluate(() => {
      const a = window.__adv, G = a.G;
      if (G.arena) { G.arena.enraged = true; G.arena.eruptDelay = 0.06; G.arena.fissures[0].cd = 0.05; G.boss.enraged = true; }
      for (let i = 0; i < 120 && !(G.arena && G.arena.fissures.some(f => f.state === 'warn')); i++) a.step(1);
      a.step(12); a.render();
      return a.snapshot().arena;
    });
    await page.screenshot({ path: OUT + file });
    const st2 = await page.evaluate(() => {
      const a = window.__adv, G = a.G;
      for (let i = 0; i < 80 && !(G.arena && G.arena.fissures.some(f => f.state === 'burst')); i++) a.step(1);
      a.step(3); a.render();
      return a.snapshot().arena;
    });
    await page.screenshot({ path: OUT + (theme === 'lava' ? '43_adv_arena_burst.png' : '43b_adv_arena_burst_void.png') });
    aInfo.push({ theme, first: s0.arena, warn: st, burst: st2 });
  }
  console.log('arena:', JSON.stringify(aInfo));
  console.log('errors:', JSON.stringify(errs));
  await browser.close();
  process.exit(errs.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });