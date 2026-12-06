// 月を入れかえたら — 数の確かめ。アプリの式とは別に、SI の定数と別の書き方で計算しなおし、アプリの結果とくらべる。
// node moon-swap/tools/verify.js   （ずれが許した幅をこえたら終了コード 1）
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const dir = path.join(__dirname, '..', 'js');
const ctx = { Math, console };
vm.createContext(ctx);
// 絵の部分（draw.js）は読まない。ALT だけ用意する
vm.runInContext('const ALT = 16;\n' + ['bodies.js', 'physics.js', 'stars.js'].map(f => fs.readFileSync(path.join(dir, f), 'utf8').replace(/'use strict';/g, '')).join('\n') + '\n;globalThis.__x = { BODIES, EARTH, calc, phase, lambert, moonLaw, SUNS, starCalc, MV_SUN };', ctx);
const A = ctx.__x;

// ---- 定数（SI） ----
const G = 6.67430e-11;                 // CODATA 2018
const GM_SUN = 1.32712440018e20;       // IAU 2015
const L_SUN = 3.828e26;                // IAU 2015 B3
const R_SUN = 6.957e8;                 // IAU 2015 B3
const AU = 1.495978707e11;
const SIG = 5.670374419e-8;
const YR = 365.25 * 86400;
const S_SUN = L_SUN / (4 * Math.PI * AU * AU);   // 約 1361 W/m²
const RAD = 180 / Math.PI;

let bad = 0;
function chk(name, app, ref, tol) {
  const rel = ref === 0 ? Math.abs(app) : Math.abs(app - ref) / Math.abs(ref);
  const ok = rel <= tol;
  if (!ok) bad++;
  console.log(`${ok ? 'OK ' : 'NG '} ${name.padEnd(34)} アプリ ${fmt(app).padStart(12)}  確かめ ${fmt(ref).padStart(12)}  ずれ ${(rel * 100).toFixed(2)}%`);
}
const fmt = v => Math.abs(v) >= 1e5 || (Math.abs(v) < 1e-3 && v !== 0) ? v.toExponential(4) : v.toFixed(4);

// ---- 月を入れかえる ----
console.log('== 月を入れかえる（38.44 万 km）');
const d = 3.844e8, Re = 6.3710e6, Me = 5.972e24;
for (const b of A.BODIES) {
  const c = A.calc(b), R = b.r * 1e3, M = b.m;
  if (b.star) { console.log(`--  太陽: inside=${c.inside}（地球の半径＋太陽の半径 > 距離: ${R + Re > d}）`); continue; }
  chk(`${b.name} 空での大きさ °`, c.ang, 2 * Math.asin(R / d) * RAD, 1e-4);
  chk(`${b.name} 1周 日`, c.periodDays, 2 * Math.PI * Math.sqrt(d ** 3 / (G * (Me + M))) / 86400, 1e-3);
  chk(`${b.name} 潮の差 m`, c.tideM, 1.5 * (M / Me) * (Re / d) ** 3 * Re, 1e-3);
  chk(`${b.name} 明るさ（月の何倍）`, c.bright, b.p * R * R / (0.12 * 1.7374e6 ** 2), 1e-3);
  const rhoB = M / (4 / 3 * Math.PI * R ** 3), rhoE = Me / (4 / 3 * Math.PI * Re ** 3);
  chk(`${b.name} 地球が砕ける距離 km`, c.rocheEarth, 2.44 * b.r * Math.cbrt(rhoB / rhoE), 1e-3);
  const bary = d * M / (Me + M) / 1e3;
  const orbit = bary < 6371 ? 'earth' : (d / 1e3 - bary < b.r ? 'body' : 'double');
  if (orbit !== c.orbit) { bad++; console.log(`NG  ${b.name} 回り方 ${c.orbit} ≠ ${orbit}`); }
}
chk('半月の明るさ（月の式）', A.phase(0.25, A.BODIES[0]).k, Math.pow(10, -0.4 * (0.026 * 90 + 4e-9 * 90 ** 4)), 1e-6);
chk('半月の明るさ（ランベルト）', A.lambert(Math.PI / 2), 1 / Math.PI, 1e-6);

// ---- 太陽を入れかえる ----
console.log('== 太陽を入れかえる');
const Q_GEO = 0.087, BOND = 0.306;
for (const s of A.SUNS) for (const mode of ['same', 'warm']) {
  const o = A.starCalc(s, mode), tag = `${s.id}/${mode}`;
  // 距離: 届く光（全部の波長）を同じに → L/d² = 1
  const dAu = mode === 'warm' && s.L > 0 ? Math.sqrt(s.L) : 1, dm = dAu * AU, R = s.R * R_SUN;
  chk(`${tag} 距離 au`, o.d, dAu, 1e-9);
  // 明るさが R と T から出す値と合っているか（入力の組の確かめ）
  if (mode === 'same' && s.T > 0) chk(`${tag} L と 4πR²σT⁴`, s.L, 4 * Math.PI * R * R * SIG * s.T ** 4 / L_SUN, 0.03);
  if (R >= dm) { if (!o.inside) { bad++; console.log(`NG  ${tag} 星の中のはず`); } else console.log(`--  ${tag} 星の中（半径 ${(R / AU).toFixed(3)} au）`); continue; }
  chk(`${tag} 空での大きさ °`, o.ang, 2 * Math.asin(R / dm) * RAD, 1e-4);
  chk(`${tag} 1年 年`, o.years, 2 * Math.PI * Math.sqrt(dm ** 3 / (GM_SUN * s.M + 3.986004e14)) / YR, 2e-3);
  const flux = s.L * L_SUN / (4 * Math.PI * dm * dm);
  const teq = Math.pow((flux * (1 - BOND) / 4 + Q_GEO) / SIG, 0.25);
  chk(`${tag} ならし温度 K`, o.teq, teq, 2e-3);
  if (s.V != null || s.id === 'sun') {
    const Mv = s.id === 'sun' ? 4.81 : s.V - (s.Av || 0) - 5 * Math.log10(s.dpc / 10);
    chk(`${tag} 目に見える光（いまの何倍）`, o.vis, Math.pow(10, -0.4 * (Mv - 4.81)) / (dAu * dAu), 1e-6);
  }
}
// 目に見える光（観測）と全部の光の比から、補正（BC_V）が星の種類として自然か（目安: 太陽 −0.1、M 型矮星 −3〜−4、赤色超巨星 −1〜−2、B 型 −0.5〜−1、白色矮星 −2〜−3）
console.log('== 補正 BC_V = 全部の光の等級 − 目に見える光の等級（観測の等級と L の組が自然か）');
for (const s of A.SUNS) if (s.L > 0) {
  const Mbol = 4.74 - 2.5 * Math.log10(s.L), Mv = s.id === 'sun' ? 4.81 : s.Mv;
  console.log(`    ${s.id.padEnd(11)} BC_V = ${(Mbol - Mv).toFixed(2)}`);
}
// ブラックホール: 事象の地平線の半径 = 2GM/c²
chk('ブラックホールの半径 km', A.SUNS.find(s => s.bh).R * 695700, 2 * GM_SUN / 299792458 ** 2 / 1e3, 1e-3);
chk('1 au で届く光 W/m²（1361 とした）', 1361, S_SUN, 2e-3);

console.log(bad ? `\nずれ ${bad} 件` : '\nすべて許した幅の中');
process.exit(bad ? 1 : 0);
