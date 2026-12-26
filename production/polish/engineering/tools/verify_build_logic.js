// 验证 build_adventure.py 的关键逻辑（不写仓库文件）：
//  - NODE_SNIPPET 能否在沙箱里跑出 collectKeys（耗时 / 结果数）
//  - 是否有 collectKeys 引用但 assets/ 里缺的 key
//  - node 缺失回退时的产物体积
//  - 源码里以字符串字面量引用的素材路径是否都在 collectKeys 白名单内
// 用法: node production/polish/engineering/tools/verify_build_logic.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const JS = path.join(ROOT, 'src', 'adventure.js');
const ASSETS = path.join(ROOT, 'assets');
const MIME = { '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };

function collectAssets() {
  const data = {};
  for (const sd of ['sprites', 'fx', 'maps']) {
    const base = path.join(ASSETS, sd);
    const walk = (dir) => {
      for (const fn of fs.readdirSync(dir).sort()) {
        const full = path.join(dir, fn);
        const st = fs.statSync(full);
        if (st.isDirectory()) { walk(full); continue; }
        const ext = path.extname(fn).toLowerCase();
        if (!MIME[ext]) continue;
        const rel = path.relative(ASSETS, full).split(path.sep).join('/');
        data[rel] = st.size; // 只记原始字节数，不真的 base64
      }
    };
    walk(base);
  }
  return data;
}

const SRC = fs.readFileSync(JS, 'utf8');
const NODE_SNIPPET = `
const fs = require('fs'), vm = require('vm');
const js = fs.readFileSync(process.argv[1], 'utf8');
const sandbox = { window: {}, document: { readyState: 'loading', addEventListener() {} }, navigator: {}, console };
sandbox.window.window = sandbox.window;
vm.createContext(sandbox);
try {
  vm.runInContext(js, sandbox, { timeout: 8000 });
  const keys = sandbox.window.__adv.assetKeys();
  process.stdout.write(JSON.stringify(keys));
} catch (e) { process.stderr.write(String((e && e.stack) || e)); process.exit(1); }
`;

const all = collectAssets();
console.log('collect_assets() 候选素材数:', Object.keys(all).length, '原始字节:', Object.values(all).reduce((a, b) => a + b, 0));
const allBytes = Object.values(all).reduce((a, b) => a + b, 0);
const estAllB64 = Math.ceil(allBytes / 3) * 4;
console.log('回退（内联全部）时 base64 约:', (estAllB64 / 1048576).toFixed(2), 'MB → 单文件约', ((estAllB64 + 185978 + 4000) / 1048576).toFixed(2), 'MB');

const t0 = Date.now();
let keys = null;
try {
  const out = execFileSync(process.execPath, ['-e', NODE_SNIPPET, JS], { encoding: 'utf8', timeout: 20000 });
  keys = JSON.parse(out);
} catch (e) {
  console.log('NODE_SNIPPET 执行失败:', e.message);
}
const ms = Date.now() - t0;
if (keys) {
  console.log('collectKeys() 耗时:', ms, 'ms  返回 key 数:', keys.length);
  const missing = keys.filter(k => !(k in all));
  console.log('collectKeys 有但 assets/ 缺失:', missing.length, missing.slice(0, 8));
  const unused = Object.keys(all).filter(k => !keys.includes(k));
  console.log('assets/ 里未被内联的素材:', unused.length);
  console.log('  fx 目录未内联:', unused.filter(k => k.startsWith('fx/')));
  console.log('  sprites 未内联(前 15):', unused.filter(k => k.startsWith('sprites/')).slice(0, 15));
  console.log('  maps 未内联:', unused.filter(k => k.startsWith('maps/')));
  const usedBytes = keys.filter(k => k in all).reduce((s, k) => s + all[k], 0);
  console.log('内联素材原始字节:', usedBytes, '→ base64 约', (Math.ceil(usedBytes / 3) * 4 / 1048576).toFixed(2), 'MB');
}

// 源码里以字符串字面量出现的素材路径（src/adventure.js 中 'sprites/...'、'fx/...'、'maps/...'）
const lits = new Set();
const re = /['"]((?:sprites|fx|maps)\/[A-Za-z0-9_\-./]+\.(?:png|webp|jpg|jpeg))['"]/g;
let m; while ((m = re.exec(SRC))) lits.add(m[1]);
console.log('\n源码字符串字面量素材路径:', lits.size);
if (keys) {
  const notInKeys = [...lits].filter(k => !keys.includes(k));
  console.log('  字面量引用但不在 collectKeys 白名单:', notInKeys.length, notInKeys.slice(0, 10));
  const notInAssets = [...lits].filter(k => !(k in all));
  console.log('  字面量引用但 assets/ 不存在:', notInAssets.length, notInAssets.slice(0, 10));
}

// FX 名称一致性：FX_NAMES vs 代码里出现的 addFx / FXK / hero fx 字段
const fxNames = (() => {
  const mm = /var FX_NAMES = \[([\s\S]*?)\];/.exec(SRC);
  return mm ? mm[1].match(/'([a-z_]+)'/g).map(s => s.slice(1, -1)) : [];
})();
const usedFx = new Set();
for (const mm of SRC.matchAll(/addFx\('([a-z_]+)'/g)) usedFx.add(mm[1]);
for (const mm of SRC.matchAll(/FXK\('([a-z_]+)'\)/g)) usedFx.add(mm[1]);
for (const mm of SRC.matchAll(/(?:castFx|hitFx|ultFx|projFx):\s*'([a-z_]+)'/g)) usedFx.add(mm[1]);
console.log('\nFX_NAMES:', fxNames.length, '代码实际用到:', usedFx.size);
console.log('  用到但不在 FX_NAMES:', [...usedFx].filter(n => !fxNames.includes(n)));
console.log('  在 FX_NAMES 但代码没用到:', fxNames.filter(n => !usedFx.has(n)));

// 危险字符串：会不会破坏内联 <script>
console.log('\n源码含 "</script>":', /<\/script/i.test(SRC), ' 含 "<!--":', SRC.includes('<!--'));
// CRLF
console.log('src/adventure.js 行尾:', /\r\n/.test(SRC) ? 'CRLF' : 'LF', ' 行数:', SRC.split(/\r?\n/).length);
// html 替换锚点是否各出现 1 次
const html = fs.readFileSync(path.join(ROOT, 'adventure.html'), 'utf8');
for (const anchor of ['<link rel="stylesheet" href="src/style.css">', '<script src="src/adventure.js"></script>']) {
  console.log('锚点出现次数 (adventure.html):', JSON.stringify(anchor), '→', html.split(anchor).length - 1);
}
