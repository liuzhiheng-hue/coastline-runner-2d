// T-7 落盘脚本：把 production/polish/audio/p0_patch_spec.md 里的 P0 音频补丁应用到 src/adventure.js
// 用法：node production/polish/audio/apply_p0_patch.js            （dry-run：只算不写）
//       node production/polish/audio/apply_p0_patch.js --write    （真正写回，保持 BOM + CRLF）
// 约束：只动 src/adventure.js；S1 整段替换 335–404(HEAD) 等价区间 + 19 个 old→new 块 + OPT-2 两处升级。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../../..');
const SRC = path.join(REPO, 'src/adventure.js');
const SPEC = path.join(HERE, 'p0_patch_spec.md');
const WRITE = process.argv.includes('--write');

const md = fs.readFileSync(SPEC, 'utf8').replace(/\r\n/g, '\n');
const raw = fs.readFileSync(SRC, 'utf8');
const hasBOM = raw.charCodeAt(0) === 0xFEFF;
const body = (hasBOM ? raw.slice(1) : raw);
if (!body.includes('\r\n') || /(^|[^\r])\n/.test(body)) { console.error('ABORT: 源文件不是纯 CRLF'); process.exit(1); }
let src = body.replace(/\r\n/g, '\n');

function fenceAfter(marker) {
  const s = md.indexOf(marker); if (s < 0) throw new Error('spec marker missing: ' + marker);
  const a = md.indexOf('```js\n', s); if (a < 0) throw new Error('no js fence after ' + marker);
  const b = md.indexOf('\n```', a + 6); if (b < 0) throw new Error('unclosed fence after ' + marker);
  return md.slice(a + 6, b);
}
function count(hay, needle) { return hay.split(needle).length - 1; }

// ---- S1：整段替换 ----
const s1 = fenceAfter('## 1. S1');
const A = '  // ==================== 音效 ====================';
const B = '  // ==================== 绘制小工具 ====================';
const ia = src.indexOf(A), ib = src.indexOf(B);
if (ia < 0 || ib < 0 || ib < ia) { console.error('ABORT: 音频段锚点缺失'); process.exit(1); }
const oldSec = src.slice(ia, ib);
src = src.slice(0, ia) + s1 + '\n\n' + src.slice(ib);
console.log('S1 replaced: old', oldSec.length, 'chars → new', s1.length, 'chars');

// ---- T 系列（19 个 old→new 对，来自 spec 的 "- old…：```js … ``` / - new…：```js … ```"）----
const re = /- old[^\n]*：\n```js\n([\s\S]*?)\n```\n- new[^\n]*：\n```js\n([\s\S]*?)\n```/g;
const pairs = []; let m;
while ((m = re.exec(md))) pairs.push([m[1], m[2]]);
if (pairs.length !== 19) { console.error('ABORT: 解析到 ' + pairs.length + ' 个 old/new 块，预期 19'); process.exit(1); }
let ok = 0;
for (let i = 0; i < pairs.length; i++) {
  const [o, nw] = pairs[i];
  const c = count(src, o);
  if (c !== 1) { console.error('ABORT: pair#' + (i + 1) + ' 旧块命中 ' + c + ' 次（需 1）:: ' + o.split('\n')[0].slice(0, 90)); process.exit(1); }
  src = src.replace(o, nw); ok++;
}
console.log('T pairs applied:', ok, '/', pairs.length);

// ---- OPT-2：两处静音切换升级为「取消静音即时确认音」----
const baseMute = 'syncMuteBus(); return; }';
const opt2Mute = "syncMuteBus(); if (!G.muted) sfx('ui_on'); return; }";
const mc = count(src, baseMute);
if (mc !== 2) { console.error('ABORT: OPT-2 基线静音行命中 ' + mc + ' 次（需 2）'); process.exit(1); }
src = src.split(baseMute).join(opt2Mute);
console.log('OPT-2 upgraded 2 mute sites');

// ---- 结构自检 ----
const checks = {
  cases: (src.match(/case '[a-z0-9_]+'/g) || []).length,
  bareBossSfx: count(src, "sfx('boss')"),
  teleSfx: count(src, 'TELE_SFX[name]'),
  connectDest: (src.match(/connect\(ac\.destination\)/g) || []).length,
  destRefs: (src.match(/ac\.destination/g) || []).length,
  syncMuteBus: (src.match(/syncMuteBus/g) || []).length,
  land: count(src, "sfx('land')"),
  mobWarn: count(src, "sfx('mob_warn')"),
  vuln: count(src, "sfx('vuln')"),
  vulnEnd: count(src, "sfx('vuln_end')"),
  enrage: count(src, "sfx('enrage')"),
  boomTick: count(src, "sfx('boom_tick')"),
  bossdie: count(src, "sfx('bossdie')"),
  meteorWarn: count(src, "sfx('meteor_warn')"),
  uiOn: count(src, "sfx('ui_on')"),
  bossWake: count(src, "sfx('boss_wake')"),
};
console.log('struct:', JSON.stringify(checks));
const want = { cases: 42, bareBossSfx: 0, teleSfx: 2, connectDest: 1, syncMuteBus: 3, land: 2, mobWarn: 3, vuln: 1, vulnEnd: 1, enrage: 1, boomTick: 1, bossdie: 1, meteorWarn: 1, uiOn: 2, bossWake: 1 };
let bad = 0;
for (const k in want) if (checks[k] !== want[k]) { console.error('MISMATCH', k, checks[k], '!=', want[k]); bad++; }
if (bad) process.exit(1);

// ---- 语法检查 ----
try { new Function(src); console.log('syntax OK (new Function)'); } catch (e) { console.error('SYNTAX FAIL:', e.message); process.exit(1); }

// ---- 写回（保持 BOM + CRLF）----
const outBody = src.replace(/\n/g, '\r\n');
if (/(^|[^\r])\n/.test(outBody)) { console.error('ABORT: 生成内容存在 bare LF'); process.exit(1); }
const out = (hasBOM ? '\uFEFF' : '') + outBody;
const outBuf = Buffer.from(out, 'utf8');
console.log('out bytes', outBuf.length, 'CR', (outBuf.toString('utf8').match(/\r/g) || []).length, 'BOM', outBuf[0] === 0xEF);
if (WRITE) {
  fs.writeFileSync(SRC, outBuf);
  console.log('WROTE', SRC);
} else {
  console.log('DRY-RUN only (pass --write to apply)');
}
