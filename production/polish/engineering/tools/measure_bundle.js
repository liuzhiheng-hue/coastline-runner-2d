// 轻量测量脚本：解析单文件 海岸疾跑冒险版.html 的体积构成 / 素材清单 / 解码内存 / 与 src 是否同步
// 用法: node production/polish/engineering/tools/measure_bundle.js
// 只读仓库，不写任何文件（结果打印到 stdout）
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const SINGLE = path.join(ROOT, '海岸疾跑冒险版.html');
const SRC_JS = path.join(ROOT, 'src', 'adventure.js');
const SRC_CSS = path.join(ROOT, 'src', 'style.css');
const HTML = path.join(ROOT, 'adventure.html');

const buf = fs.readFileSync(SINGLE);
const text = buf.toString('utf8');

function section(re) { const m = re.exec(text); return m ? m[1] : null; }
const assetJson = section(/<script id="asset-data">window\.__ASSET_DATA__=([\s\S]*?);<\/script>/);
// 注意：build_adventure.py 以文本模式写文件，Windows 下 \n 被转成 \r\n（整份单文件都是 CRLF）
const gameJs = section(/<script id="game-code">\r?\n([\s\S]*?)\r?\n<\/script>/);
const style = section(/<style>\r?\n([\s\S]*?)\r?\n<\/style>/);

console.log('== 单文件总体 ==');
console.log('file bytes      :', buf.length, '(' + (buf.length / 1048576).toFixed(2) + ' MB)');
const gz = zlib.gzipSync(buf, { level: 9 });
console.log('gzip -9 bytes   :', gz.length, '(' + (gz.length / 1048576).toFixed(2) + ' MB)', 'ratio', (gz.length / buf.length).toFixed(3));
const br = zlib.brotliCompressSync ? zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }) : null;
if (br) console.log('brotli-11 bytes :', br.length, '(' + (br.length / 1048576).toFixed(2) + ' MB)');
console.log('asset-json chars:', assetJson ? assetJson.length : 'N/A', assetJson ? '(' + (assetJson.length / buf.length * 100).toFixed(1) + '% of file)' : '');
console.log('game-code chars :', gameJs ? gameJs.length : 'N/A', gameJs ? '(' + (gameJs.length / buf.length * 100).toFixed(1) + '% of file)' : '');
console.log('css chars       :', style ? style.length : 'N/A');

// 与 src 同步性
const srcJs = fs.readFileSync(SRC_JS, 'utf8');
const srcCss = fs.readFileSync(SRC_CSS, 'utf8');
const norm = (s) => (s == null ? null : s.replace(/\r\n/g, '\n').replace(/\n$/, ''));
console.log('\n== 与 src 一致性 ==');
console.log('js  identical (CRLF-normalized) :', norm(gameJs) === norm(srcJs));
console.log('css identical (CRLF-normalized) :', norm(style) === norm(srcCss));
console.log('bundle contains CRLF count      :', (text.match(/\r\n/g) || []).length, '(src/adventure.js CRLF:', (srcJs.match(/\r\n/g) || []).length + ')');
console.log('js len src/bundle               :', srcJs.length, gameJs && gameJs.length);
// 给出首个差异位置，方便确认是否只是换行差
function firstDiff(a, b) { const n = Math.min(a.length, b.length); for (let i = 0; i < n; i++) if (a[i] !== b[i]) return i; return a.length === b.length ? -1 : n; }
if (gameJs) console.log('js first diff idx (normalized)  :', firstDiff(norm(srcJs), norm(gameJs)));

// 素材分析
const assets = JSON.parse(assetJson);
const names = Object.keys(assets);
console.log('\n== 内联素材 ==');
console.log('count:', names.length);
let b64Total = 0;
const byDir = {};
const rows = [];
for (const k of names) {
  const v = assets[k];
  const comma = v.indexOf(',');
  const b64 = v.slice(comma + 1);
  const raw = Buffer.from(b64, 'base64');
  b64Total += b64.length;
  const dir = k.split('/').slice(0, -1).join('/');
  byDir[dir] = byDir[dir] || { n: 0, raw: 0 };
  byDir[dir].n++; byDir[dir].raw += raw.length;
  rows.push({ k, raw: raw.length, w: dim(raw, k).w, h: dim(raw, k).h, mime: v.slice(5, comma) });
}
console.log('base64 chars total:', b64Total, '(', (b64Total / 1048576).toFixed(2), 'MB )  raw bytes:', rows.reduce((s, r) => s + r.raw, 0), '(' + (rows.reduce((s, r) => s + r.raw, 0) / 1024).toFixed(0) + ' KB)');
console.log('\nper-dir:');
Object.keys(byDir).sort().forEach(d => console.log('  ' + d.padEnd(52), String(byDir[d].n).padStart(3), 'files', (byDir[d].raw / 1024).toFixed(0).padStart(5), 'KB raw'));
rows.sort((a, b) => b.raw - a.raw);
console.log('\ntop 12 largest assets (encoded KB / pixels / decoded RGBA KB):');
rows.slice(0, 12).forEach(r => console.log('  ' + r.k.padEnd(56), (r.raw / 1024).toFixed(1).padStart(7) + ' KB', (r.w + 'x' + r.h).padStart(10), ((r.w * r.h * 4) / 1024).toFixed(0).padStart(7) + ' KB decoded'));

const withDim = rows.filter(r => r.w && r.h);
const decoded = withDim.reduce((s, r) => s + r.w * r.h * 4, 0);
console.log('\ndecoded RGBA bitmap estimate:', (decoded / 1048576).toFixed(1), 'MB across', withDim.length, 'images (4 bytes/px, no mip)');
console.log('largest decoded single image:', (() => { const t = withDim.slice().sort((a, b) => b.w * b.h - a.w * a.h)[0]; return t.k + ' ' + t.w + 'x' + t.h + ' = ' + ((t.w * t.h * 4) / 1048576).toFixed(1) + ' MB'; })());
const dims = {};
withDim.forEach(r => { const key = r.w + 'x' + r.h; dims[key] = (dims[key] || 0) + 1; });
console.log('distinct sizes:', Object.keys(dims).length, ' top:', Object.entries(dims).sort((a, b) => b[1] - a[1]).slice(0, 6).map(e => e[0] + '×' + e[1]).join(', '));

// 4G 预算：按几种吞吐估算
console.log('\n== 加载预算（单文件） ==');
const mb = buf.length / 1048576;
[['4G 良好 8Mbps / gzip 有效约', 1.0], ['4G 一般 4Mbps', 0.5], ['4G 弱 1.5Mbps', 0.19], ['未压缩直传 8Mbps', 1.0], ['未压缩直传 4Mbps', 0.5]].forEach(([label, eff]) => {
  const useBytes = label.indexOf('未压缩') === 0 ? buf.length : gz.length;
  const secs = useBytes * 8 / (8e6 * eff);
  console.log('  ' + label.padEnd(28), 'payload', (useBytes / 1048576).toFixed(2) + 'MB', '→ ~' + secs.toFixed(1) + 's');
});

function dim(b, key) {
  // PNG
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  // WebP
  if (b.length > 30 && b.toString('ascii', 0, 4) === 'RIFF') {
    const fmt = b.toString('ascii', 12, 16);
    if (fmt === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
    if (fmt === 'VP8L') { const bits = b.readUInt32LE(21); return { w: 1 + (bits & 0x3fff), h: 1 + ((bits >> 14) & 0x3fff) }; }
    if (fmt === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
  }
  // JPEG
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i < b.length - 9) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  return { w: 0, h: 0 };
}
