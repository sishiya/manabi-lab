// CDの虹色のしくみ — 光の計算（画面から切りはなした部品。ブラウザと node の両方で使う。tools/verify.js が確かめる）
// 長さの単位: µm（波長も µm）。角度は sin の空間（面にそった方向の成分）で扱う。
'use strict';
(function (root) {

// ---------- 円盤の種類 ----------
// d: トラックの間かく（規格の値）。w・h: ピットの幅・深さ（規格では決まっていない。測った例からの推定）
// n: 透明な板の屈折率。T: チャンネルビットの長さ（1.2 m/s 換算など）。runs: ピット・ランドの長さ（T の何倍か）
const DISCS = {
  cd:  { id: 'cd',  name: 'CD',        d: 1.60, w: 0.50, h: 0.110, n: 1.55, T: 0.2777, runs: [3, 11], laser: 0.780, NA: 0.45 },
  dvd: { id: 'dvd', name: 'DVD',       d: 0.74, w: 0.32, h: 0.105, n: 1.55, T: 0.1330, runs: [3, 14], laser: 0.650, NA: 0.60 },
  bd:  { id: 'bd',  name: 'ブルーレイ', d: 0.32, w: 0.13, h: 0.065, n: 1.60, T: 0.0745, runs: [2, 8],  laser: 0.405, NA: 0.85 },
};

// ---------- CIE 1931 2° 等色関数（Wyman・Sloan・Shirley 2013 の多ローブのガウス近似。λ は nm） ----------
function g(x, mu, s1, s2) { const t = (x - mu) / (x < mu ? s1 : s2); return Math.exp(-0.5 * t * t); }
function cmf(nm) {
  return [
    1.056 * g(nm, 599.8, 37.9, 31.0) + 0.362 * g(nm, 442.0, 16.0, 26.7) - 0.065 * g(nm, 501.1, 20.4, 26.2),
    0.821 * g(nm, 568.8, 46.9, 40.5) + 0.286 * g(nm, 530.9, 16.3, 31.1),
    1.217 * g(nm, 437.0, 11.8, 36.0) + 0.681 * g(nm, 459.0, 26.0, 13.8),
  ];
}
// XYZ → 線形 sRGB（D65）
function xyz2rgb(X, Y, Z) {
  return [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.2040 * Y + 1.0570 * Z];
}

// ---------- 光の種類（分光の形。明るさは Y=1 にそろえる） ----------
function planck(nm, K) { const l = nm * 1e-9; return 1 / (Math.pow(l, 5) * (Math.exp(1.4388e-2 / (l * K)) - 1)); }
const LIGHTS = {
  bulb:  { id: 'bulb',  name: '電球',   spec: nm => planck(nm, 2856), size: 0.030, note: '白熱電球（2856 K の黒体＝CIE の光源 A）。1 m 先で半径 3 cm' },
  sun:   { id: 'sun',   name: '太陽',   spec: nm => planck(nm, 5778), size: 0.00465, note: '太陽（5778 K の黒体で近似。見かけの半径 0.27°）' },
  red:   { id: 'red',   name: '赤のレーザー', spec: nm => g(nm, 650, 0.8, 0.8), size: 0.004, laser: 650 },
  green: { id: 'green', name: '緑のレーザー', spec: nm => g(nm, 532, 0.8, 0.8), size: 0.004, laser: 532 },
  blue:  { id: 'blue',  name: '青のレーザー', spec: nm => g(nm, 450, 0.8, 0.8), size: 0.004, laser: 450 },
};
const NM0 = 360, NM1 = 830, NN = NM1 - NM0 + 1; // 1 nm きざみの表

// アルミの反射率（ポリカーボネートに接した面。推定。Rakić 1995 のアルミの値を板に接した分だけ少し下げた）
function rAl(nm) { const t = Math.min(1, Math.max(0, (nm - 400) / 400)); return 0.86 - 0.04 * t * t; }

// ---------- 溝の断面から、各次数の強さ（うすい位相の近似。キルヒホッフ。Stam 1999 の考え方を1方向の格子に） ----------
// 反射した光の位相: ランド 0、ピット φ=4π n h / λ（板の中の往復）。トラックに沿って割合 p がピット。
// トラックをまたぐ向きの平均の形 t(x) = 1 + p·rect_w(x)·(e^{iφ}−1) のフーリエ係数 c_m。
// 残り（トラックごとにばらばらなピットの並び）は、決まった向きに出ない、うすいもや（haze）になる。
function sinc(x) { return Math.abs(x) < 1e-9 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x); }
function orders(disc, nm, p = 0.5) {
  const lam = nm / 1000, phi = 4 * Math.PI * disc.n * disc.h / lam;
  const er = Math.cos(phi) - 1, ei = Math.sin(phi), e2 = er * er + ei * ei; // |e^{iφ}−1|²
  const f = disc.w / disc.d;
  const c0r = 1 + p * f * er, c0i = p * f * ei;
  const eta = [c0r * c0r + c0i * c0i];
  for (let m = 1; m <= 4; m++) { const a = p * f * sinc(m * f); eta.push(a * a * e2); }
  const fluct = p * (1 - p) * f * e2; // もやに行く分（パーセバルで、合計がちょうど 1 になる）
  return { eta, fluct, phi };
}

// ---------- トラックに沿ったピットの並びのゆらぎ（もやの形） ----------
// ピットとランドが交互に、長さ runs[0]〜runs[1]·T。長さの出かたは短いほど多い（等比 0.72。推定）。
function runPDF(disc) { const a = [], [r0, r1] = disc.runs; let s = 0; for (let n = r0; n <= r1; n++) { const v = Math.pow(0.72, n - r0); a.push([n, v]); s += v; } return a.map(([n, v]) => [n, v / s]); }
function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function runSeq(disc, count, rnd) { const pdf = runPDF(disc), out = []; for (let i = 0; i < count; i++) { let u = rnd(), k = 0; while (k < pdf.length - 1 && u > pdf[k][1]) { u -= pdf[k][1]; k++; } out.push(pdf[k][0]); } return out; }
// パワースペクトル S(f)（f: µm⁻¹、片側の表、∫_{-∞}^{∞} S df = p(1−p) にそろえる）
function hazePSD(disc, fmax = 8, bins = 256) {
  const N = 1 << 15, sub = 4, dx = disc.T / sub, rnd = mulberry(7);
  const out = new Float64Array(bins), reps = 6;
  for (let r = 0; r < reps; r++) {
    const x = new Float64Array(N); let i = 0, on = r & 1;
    const seq = runSeq(disc, N, rnd);
    for (const n of seq) { for (let k = 0; k < n * sub && i < N; k++) x[i++] = on; on ^= 1; if (i >= N) break; }
    let mean = 0; for (let k = 0; k < N; k++) mean += x[k]; mean /= N; for (let k = 0; k < N; k++) x[k] -= mean;
    for (let b = 0; b < bins; b++) { // 必要な周波数だけ直接に（Goertzel 相当。bins×N 回）
      const f = (b + 0.5) / bins * fmax, w = 2 * Math.PI * f * dx; let re = 0, im = 0, c = 1, s = 0; const cw = Math.cos(w), sw = Math.sin(w);
      for (let k = 0; k < N; k++) { re += x[k] * c; im -= x[k] * s; const c2 = c * cw - s * sw; s = s * cw + c * sw; c = c2; }
      out[b] += (re * re + im * im) * dx / N;
    }
  }
  let tot = 0; for (let b = 0; b < bins; b++) { out[b] /= reps; tot += 2 * out[b] * fmax / bins; }
  const k = 0.25 / tot; for (let b = 0; b < bins; b++) out[b] *= k;
  return { psd: out, fmax, bins };
}

// ---------- 光源×次数の強さ×等色関数の、波長の累積の表（シェーダーが2回引いて区間の積分にする） ----------
// 行 m=0..3 は c_m、行 4 は「もや」。値は Y で正規化した光源のもとでの XYZ。
function spectralTables(disc, light) {
  let ys = 0; for (let i = 0; i < NN; i++) ys += light.spec(NM0 + i) * cmf(NM0 + i)[1];
  const rows = 5, cum = new Float32Array(rows * NN * 4);
  const acc = Array.from({ length: rows }, () => [0, 0, 0]);
  for (let i = 0; i < NN; i++) {
    const nm = NM0 + i, s = light.spec(nm) / ys, c = cmf(nm), o = orders(disc, nm), ra = rAl(nm);
    for (let m = 0; m < rows; m++) {
      const e = m < 4 ? o.eta[m] : o.fluct;
      for (let k = 0; k < 3; k++) acc[m][k] += s * e * ra * c[k];
      cum.set([acc[m][0], acc[m][1], acc[m][2], 0], (m * NN + i) * 4);
    }
  }
  return { cum, NN, NM0, rows };
}
// もや用の波長の見本（16本）と、その重み（XYZ）
function hazeSamples(light, nS = 16) {
  let ys = 0; for (let i = 0; i < NN; i++) ys += light.spec(NM0 + i) * cmf(NM0 + i)[1];
  if (light.laser) { const c = cmf(light.laser); let s = 0; for (let i = 0; i < NN; i++) s += light.spec(NM0 + i) / ys; return { nm: Array(nS).fill(light.laser), w: Array(nS).fill(0).map(() => c.map(v => v * s / nS)) }; }
  const nm = [], w = [], a = 380, b = 780, step = (b - a) / nS;
  for (let j = 0; j < nS; j++) { const c0 = a + (j + 0.5) * step; let W = [0, 0, 0]; for (let q = 0; q < step; q++) { const l = a + j * step + q; const s = light.spec(l) / ys, c = cmf(l); W = W.map((v, k) => v + s * c[k]); } nm.push(c0); w.push(W); }
  return { nm, w };
}

// ---------- 1点での計算（CPU 版。シェーダーと同じ式。画面の数字と verify が使う） ----------
// a: 光が面に入る向き（伝わる向き）の面にそった成分、b: 目へ向かう向きの面にそった成分、gx,gy: 溝に垂直な向き（半径の向き）
// 戻り値: 次数ごとに、目に来る波長の範囲 [λ0−Δλ, λ0+Δλ]（nm）
function seenBands(disc, a, b, gHat, srcR) {
  const D = [b[0] - a[0], b[1] - a[1]], tHat = [-gHat[1], gHat[0]];
  const dg = D[0] * gHat[0] + D[1] * gHat[1], dt = D[0] * tHat[0] + D[1] * tHat[1];
  const out = [];
  for (let m = -4; m <= 4; m++) {
    if (m === 0) { const r = Math.hypot(dg, dt); if (r < srcR) out.push({ m, nm0: NM0, nm1: NM1 }); continue; }
    if (Math.abs(dt) >= srcR) continue;
    const half = Math.sqrt(srcR * srcR - dt * dt) * disc.d / Math.abs(m) * 1000, c = dg * disc.d / m * 1000;
    const lo = c - half, hi = c + half;
    if (hi > 380 && lo < 780) out.push({ m, nm0: Math.max(380, lo), nm1: Math.min(780, hi), center: c });
  }
  return out;
}
// 格子の式そのもの（verify 用）: 入射 sinθi、次数 m、波長 → 出る sinθm（|.|>1 なら出ない）
function gratingSin(sinI, m, nm, d) { return sinI + m * (nm / 1000) / d; }

const api = { DISCS, LIGHTS, cmf, xyz2rgb, planck, rAl, orders, runPDF, runSeq, mulberry, hazePSD, spectralTables, hazeSamples, seenBands, gratingSin, NM0, NM1, NN };
if (typeof module !== 'undefined') module.exports = api; else root.Optics = api;
})(typeof window !== 'undefined' ? window : globalThis);
