// 月を入れかえたら — 段階B: 太陽を入れかえる。星の値・計算・光の色（スペクトルから）
'use strict';
const AU_KM = 1.495978707e8, RSUN_KM = 695700;
const EARTH_BOND = 0.306;          // 地球のボンドアルベド（NASA Earth Fact Sheet）
const GEO_FLUX = 0.087;            // 地球の中から出てくる熱 W/m²（平均。目安）
const SIGMA = 5.670374e-8;

// R: 太陽の何倍の半径、T: 表面の温度 K、L: 太陽の何倍の明るさ（全部の波長）、M: 太陽の何倍の重さ
// note: 画面の説明に出す値の幅
// V・dpc: 見かけの明るさ（V 等級。目の感じ方に近い）と距離（パーセク）。目に見える光はここから出す（黒体の式だけだと赤い星が明るすぎる）
// rAu: 半径の幅（au。星の中に入るときの説明に）
const MV_SUN = 4.81;                // 太陽の V 等級の絶対等級（Willmer 2018）
const SUNS = [
  { id: 'sun', name: '太陽', chip: '太陽', R: 1, T: 5772, L: 1, M: 1, Mv: MV_SUN, note: '温度は IAU の基準値。V 等級の絶対等級 4.81 は Willmer 2018' },
  { id: 'proxima', name: 'プロキシマ・ケンタウリ', chip: 'プロキシマ（赤色矮星）', R: 0.141, T: 3050, L: 0.00155, M: 0.122, V: 11.13, dpc: 1.302, note: '半径・温度・明るさは Anglada-Escudé ほか 2016 の組（半径は 0.14〜0.16 倍、温度は 2,800〜3,050 K と測り方で幅がある）。重さは Kervella ほか 2017' },
  { id: 'epseri', name: 'エリダヌス座イプシロン', chip: 'イプシロン（オレンジ色）', R: 0.74, T: 5039, L: 0.32, M: 0.82, V: 3.73, dpc: 3.22, note: '半径・温度・明るさ・重さとも Baines・Armstrong 2012（干渉計の測定から）' },
  { id: 'sirius', name: 'シリウス', chip: 'シリウス', R: 1.711, T: 9940, L: 25.4, M: 2.063, V: -1.46, dpc: 2.64, note: '半径は干渉計の測定（Davis ほか 2011）、温度は Adelman 2004、明るさは Liebert ほか 2005、重さは Bond ほか 2017' },
  { id: 'rigel', name: 'リゲル', chip: 'リゲル（青白い超巨星）', R: 78.9, T: 12100, L: 120000, M: 18, V: 0.13, Av: 0.16, dpc: 264, note: '半径・温度・明るさは Moravveji ほか 2012（距離はヒッパルコス 264 pc。距離の見積もりで値は変わる）。重さは模型で約 18 倍（23 倍とする研究もある）。星間のちりで暗くなるぶん 0.16 等を直した（色超過 0.05 から）' },
  { id: 'betelgeuse', name: 'ベテルギウス', chip: 'ベテルギウス（赤色超巨星）', R: 764, T: 3600, L: 88000, M: 18, V: 0.42, Av: 0.62, dpc: 168, rAu: [3.3, 4.1], note: '半径 700〜880 倍・重さ 16.5〜19 倍・距離 168 pc（Joyce ほか 2020）、温度と星間のちりで暗くなるぶん 0.62 等（Levesque・Massey 2020）。明るさは半径と温度から出した。見かけの明るさは 0.0〜1.6 等で変わる（ふだんの 0.42 等とした）' },
  { id: 'siriusb', name: 'シリウスB', chip: 'シリウスB（白色矮星）', R: 0.008098, T: 25369, L: 0.02448, M: 1.018, V: 8.44, dpc: 2.64, note: '半径・温度・明るさ・重さは Bond ほか 2017、見かけの明るさ 8.44 等は Holberg ほか 1998' },
  { id: 'bh', name: '太陽と同じ重さのブラックホール', chip: 'ブラックホール', R: 2.953 / RSUN_KM, T: 0, L: 0, M: 1, bh: true, note: '大きさは事象の地平線（半径 約 3 km）' },
];
// 絶対等級（10 pc から見た明るさ）
for (const s of SUNS) if (s.V != null) s.Mv = s.V - (s.Av || 0) - 5 * Math.log10(s.dpc / 10);

// ---- 光の色（スペクトル → 画面の色） ----
// CIE 1931 の色合わせ関数の解析式（Wyman・Sloan・Shirley 2013, JCGT 2(2) の式4）
function cmf(l) {
  const g = (x, m, s1, s2) => { const t = (x - m) / (x < m ? s1 : s2); return Math.exp(-0.5 * t * t); };
  return [
    1.056 * g(l, 599.8, 37.9, 31.0) + 0.362 * g(l, 442.0, 16.0, 26.7) - 0.065 * g(l, 501.1, 20.4, 26.2),
    0.821 * g(l, 568.8, 46.9, 40.5) + 0.286 * g(l, 530.9, 16.3, 31.1),
    1.217 * g(l, 437.0, 11.8, 36.0) + 0.681 * g(l, 459.0, 26.0, 13.8),
  ];
}
// 黒体の光の強さ（波長 nm、温度 K。比だけ使うので定数は省く）
const planck = (l, T) => T <= 0 ? 0 : 1 / (Math.pow(l, 5) * (Math.exp(1.4388e7 / (l * T)) - 1));
// 空気を通る減り方（レイリー散乱。550 nm で光学的厚さ 0.097、空気の量 X 倍。チリは入れない）
const RAY_TAU = 0.097;
const airT = (l, X) => Math.exp(-RAY_TAU * Math.pow(550 / l, 4) * X);
// スペクトル f(λ) → XYZ
function toXYZ(f) {
  let X = 0, Y = 0, Z = 0;
  for (let l = 380; l <= 780; l += 5) { const [x, y, z] = cmf(l), v = f(l); X += x * v; Y += y * v; Z += z * v; }
  return [X, Y, Z];
}
// XYZ → リニア sRGB。画面に出せない色はうすめて入れ、いちばん強い色を 1 にそろえる
function xyzToRGB([X, Y, Z]) {
  if (!(Y > 0)) return [0, 0, 0];
  X /= Y; Z /= Y; Y = 1;
  let r = 3.2406 * X - 1.5372 * Y - 0.4986 * Z, g = -0.9689 * X + 1.8758 * Y + 0.0415 * Z, b = 0.0557 * X - 0.2040 * Y + 1.0570 * Z;
  const mn = Math.min(r, g, b); if (mn < 0) { r -= mn; g -= mn; b -= mn; }
  const mx = Math.max(r, g, b, 1e-12); return [r / mx, g / mx, b / mx];
}
const encS = v => Math.round(255 * Math.max(0, Math.min(1, v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)));
const rgbS = (c, k = 1) => `rgb(${encS(c[0] * k)},${encS(c[1] * k)},${encS(c[2] * k)})`;

// 黒体とした目に見える光の割合（ȳ で重みをつけた光 ÷ 全部の光 σT⁴）。くらべ用（画面の数は観測の等級から）
function visFrac(T) { if (T <= 0) return 0; return toXYZ(l => planck(l, T))[1] / Math.pow(T, 4); }
const VIS_SUN = visFrac(5772);

// ---- 計算 ----
// mode: 'same'（1 au）／'warm'（地球に届く光の量が今と同じ距離）
function starCalc(st, mode) {
  const o = { id: st.id };
  o.d = mode === 'warm' && st.L > 0 ? Math.sqrt(st.L) : 1;            // au
  o.warmNone = mode === 'warm' && !(st.L > 0);
  const rKm = st.R * RSUN_KM, dKm = o.d * AU_KM;
  o.inside = rKm >= dKm;
  o.ang = sphereAng(rKm, dKm);                                         // 空での直径（度）
  o.angSun = o.ang / sphereAng(RSUN_KM, AU_KM);
  o.years = Math.sqrt(Math.pow(o.d, 3) / (st.M + 3.003e-6));          // ケプラーの第3法則（年・au・太陽の重さ）
  o.flux = st.L / (o.d * o.d);                                         // 地球に届く光（全部の波長）、いまの何倍
  o.vis = st.Mv != null ? Math.pow(10, -0.4 * (st.Mv - MV_SUN)) / (o.d * o.d) : 0;   // 目に見える光、いまの何倍（観測の等級から）
  o.visBB = o.flux * visFrac(st.T) / VIS_SUN;                          // 黒体とした場合（くらべ用）
  // ならし温度（温室効果なし）: T = [ (S(1−A)/4 + 地球の中の熱) / σ ]^(1/4)
  const S = 1361 * o.flux;
  o.teq = Math.pow((S * (1 - EARTH_BOND) / 4 + GEO_FLUX) / SIGMA, 0.25);
  // 色（星の円盤: 空気を通ったあと／空: レイリー散乱）。高さ 16° の空気の量は 1/sin16° ≈ 3.6 倍
  const X = 1 / Math.sin(ALT / DEG);
  o.diskRGB = st.T > 0 ? xyzToRGB(toXYZ(l => planck(l, st.T) * airT(l, X))) : [0, 0, 0];
  o.skyRGB = st.T > 0 ? xyzToRGB(toXYZ(l => planck(l, st.T) * airT(l, 1) * Math.pow(550 / l, 4))) : [0, 0, 0];
  // 地平線の色: 空気の道が長く、何度も散らばって白っぽくなるのを λ^−1.3 で近似した目安（てっぺんの空気の量 1 も目安）
  o.horRGB = st.T > 0 ? xyzToRGB(toXYZ(l => planck(l, st.T) * airT(l, X) * Math.pow(550 / l, 1.3))) : [0, 0, 0];
  return o;
}
