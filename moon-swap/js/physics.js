// 月を入れかえたら — 計算（どれも閉じた式。PLAN.md の「簡単にするところ」）
'use strict';
const G = 6.674e-11;
const DEG = 180 / Math.PI;
const FULLMOON_LUX = 0.25;   // 満月の夜の地面の明るさの目安（0.1〜0.3）

const vol = r => 4 / 3 * Math.PI * Math.pow(r * 1e3, 3);
const rho = b => b.m / vol(b.r);
// 満ち欠けの明るさ（ランベルトの球。alpha は位相角、0 で満ちている）
const lambert = a => (Math.sin(a) + (Math.PI - a) * Math.cos(a)) / Math.PI;

// 球の見かけの直径（度）: 球に接する視線の角度 = 2·asin(半径/中心までの距離)。近くて大きい星ほど atan との差が大きい（木星で 1.6%）
const sphereAng = (r, d) => 2 * Math.asin(Math.min(1, r / d)) * DEG;

function calc(b, d = D_MOON) {
  const moon = BODIES[0];
  const o = { id: b.id };
  o.ang = sphereAng(b.r, d);                                  // 空での直径（度）
  o.angMoon = o.ang / sphereAng(moon.r, D_MOON);
  if (b.rings) { const R = b.rings[b.rings.length - 1][1]; o.angRing = 2 * Math.atan(R / d) * DEG; }   // 環は平らな円板なので atan
  // ひと月（ふたつの重さの合計で回る）と、満ち欠けのくり返し（太陽に対して）
  const sec = 2 * Math.PI * Math.sqrt(Math.pow(d * 1e3, 3) / (G * (EARTH.m + b.m)));
  o.periodDays = sec / 86400;
  o.synodicDays = 1 / (1 / o.periodDays - 1 / YEAR_DAYS);
  // 回る中心（地球の中心から相手のほうへ km）
  o.bary = d * b.m / (EARTH.m + b.m);
  o.baryOutside = o.bary > EARTH.r;
  // 回り方: 中心が地球の中 → 相手が地球を回る／相手の中 → 地球が相手を回る／どちらの外 → 回り合う（二重惑星）
  o.orbit = !o.baryOutside ? 'earth' : (d - o.bary < b.r ? 'body' : 'double');
  // つりあいの潮の満ち干の差 h = 3/2 (M/Me) (Re/d)^3 Re
  o.tideM = 1.5 * (b.m / EARTH.m) * Math.pow(EARTH.r / d, 3) * EARTH.r * 1e3;
  o.tideTooBig = o.tideM > 100;  // 海の深さ（約 4km）にくらべて小さいときだけ使える。100m をこえたら式の外とする
  // ロシュ限界（流体）: 地球が砕ける距離・相手が砕ける距離
  o.rocheEarth = 2.44 * b.r * Math.cbrt(rho(b) / rho(EARTH));
  o.rocheBody = 2.44 * EARTH.r * Math.cbrt(rho(EARTH) / rho(b));
  o.inside = d < b.r + EARTH.r;
  o.earthBreaks = !o.inside && d < o.rocheEarth;
  o.bodyBreaks = !o.inside && d < o.rocheBody;
  // 満ちたときの明るさ（満月の何倍）と地面の明るさ
  o.bright = b.star ? Infinity : (b.p * b.r * b.r) / (moon.p * moon.r * moon.r);
  o.luxFull = b.star ? Infinity : FULLMOON_LUX * o.bright;
  return o;
}

// 大気のない岩の星（月・水星）の満ち欠けの明るさ: 月の実測の式 m(α) = 0.026|α| + 4.0e-9 α^4（等級、α は度。Allen's Astrophysical Quantities）
//   半月で満月の約 9%（ランベルトの球だと 32%）。でこぼこの影と、満月で急に明るくなる衝効果のため。
const moonLaw = a => { const d = a * DEG; return Math.pow(10, -0.4 * (0.026 * d + 4.0e-9 * Math.pow(d, 4))); };
// ロンメル＝ゼーリガーの球の、全体の明るさ（満ちたとき 1）。絵で1点ずつの明るさを実測に合わせるのに使う
const lsDisk = a => { if (a < 1e-6) return 1; const h = a / 2; return Math.max(0, 1 - Math.sin(h) * Math.tan(h) * Math.log(1 / Math.tan(a / 4))); };

// 満ち欠け: s は 0（新）→ 0.5（満）→ 1（新）。位相角と、全体の明るさ（満ちたとき 1）
function phase(s, b) {
  const a = Math.abs(Math.PI - 2 * Math.PI * s), rock = b && b.look && b.look.law === 'rock';
  return { a, k: rock ? moonLaw(a) : lambert(a), waxing: s < 0.5, rock };
}

// 地面の明るさのたとえ（ルクス）
function luxWord(lx) {
  if (lx < 0.02) return '星あかりくらい';
  if (lx < 0.5) return '月夜くらい';
  if (lx < 5) return '明るい月夜の数倍';
  if (lx < 50) return '街灯の下くらい';
  if (lx < 300) return '部屋の明かりくらい';
  if (lx < 3000) return '曇りの昼くらい';
  if (lx < 30000) return '明るい曇りの昼くらい';
  if (lx < 1.5e5) return '晴れの昼くらい';
  const n = lx / 1e5;
  return `晴れの昼の ${n >= 10 ? Number(n.toPrecision(2)).toLocaleString('ja-JP') : n.toFixed(1)} 倍`;
}
