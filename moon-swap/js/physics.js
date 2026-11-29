// 月を入れかえたら — 計算（どれも閉じた式。PLAN.md の「簡単にするところ」）
'use strict';
const G = 6.674e-11;
const DEG = 180 / Math.PI;
const FULLMOON_LUX = 0.25;   // 満月の夜の地面の明るさの目安（0.1〜0.3）

const vol = r => 4 / 3 * Math.PI * Math.pow(r * 1e3, 3);
const rho = b => b.m / vol(b.r);
// 満ち欠けの明るさ（ランベルトの球。alpha は位相角、0 で満ちている）
const lambert = a => (Math.sin(a) + (Math.PI - a) * Math.cos(a)) / Math.PI;

function calc(b, d = D_MOON) {
  const moon = BODIES[0];
  const o = { id: b.id };
  o.ang = 2 * Math.atan(b.r / d) * DEG;                       // 空での直径（度）
  o.angMoon = o.ang / (2 * Math.atan(moon.r / D_MOON) * DEG);
  if (b.rings) { const R = b.rings[b.rings.length - 1][1]; o.angRing = 2 * Math.atan(R / d) * DEG; }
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

// 満ち欠け: s は 0（新）→ 0.5（満）→ 1（新）。位相角と、地面の明るさ
function phase(s) { const a = Math.abs(Math.PI - 2 * Math.PI * s); return { a, k: lambert(a), waxing: s < 0.5 }; }

// 地面の明るさのたとえ（ルクス）
function luxWord(lx) {
  if (lx < 0.02) return '星あかりくらい';
  if (lx < 0.5) return '月夜くらい';
  if (lx < 5) return '明るい月夜の数倍';
  if (lx < 50) return '街灯の下くらい';
  if (lx < 300) return '部屋の明かりくらい';
  if (lx < 3000) return '曇りの昼くらい';
  if (lx < 30000) return '明るい曇りの昼くらい';
  return '晴れの昼くらい';
}
