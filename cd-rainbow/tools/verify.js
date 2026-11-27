// CDの虹色のしくみ — 物理の確かめ（node tools/verify.js）。js/optics.js の式を、手で計算できる値と照らす。
'use strict';
const O = require('../js/optics.js');
let ng = 0;
function ok(name, cond, info = '') { console.log((cond ? 'OK  ' : 'NG  ') + name + (info ? '  ' + info : '')); if (!cond) ng++; }
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// 1. 格子の式: CD に真上から 550 nm → 1次は sin = 0.55/1.6 = 0.344（20.1°）
ok('CD 真上・550nm の1次の角度', near(Math.asin(O.gratingSin(0, 1, 550, 1.6)) * 180 / Math.PI, 20.1, 0.1));
// 2. CD に真上から: 3次が空気に出る最長の波長 = d/3 = 533 nm
ok('CD 真上・3次が出る境い目 533nm', near(1.6 / 3 * 1000, 533.3, 0.5) && Math.abs(O.gratingSin(0, 3, 530, 1.6)) < 1 && Math.abs(O.gratingSin(0, 3, 540, 1.6)) > 1);
// 3. ブルーレイ: λ > d(1+sinθi) では1次が空気に出ない／それより短いと出る
for (const deg of [0, 30, 60, 80]) {
  const s = Math.sin(deg * Math.PI / 180), lim = 0.32 * (1 + s) * 1000;
  const outShort = Math.abs(O.gratingSin(s, -1, lim - 5, 0.32)) <= 1, outLong = Math.abs(O.gratingSin(s, -1, lim + 5, 0.32)) <= 1;
  ok(`BD 入射${deg}°: 1次が出る境い目 ${lim.toFixed(0)}nm`, (lim - 5 < 380 ? true : outShort) && !outLong);
}
ok('BD 真上からは可視光の1次は出ない', Math.abs(O.gratingSin(0, 1, 380, 0.32)) > 1);
// 4. 次数の強さ: 全次数（±∞。ここでは ±400）＋もや ＝ 1（パーセバル）
for (const id of ['cd', 'dvd', 'bd']) for (const nm of [400, 550, 700]) {
  const d = O.DISCS[id], o = O.orders(d, nm); let s = o.eta[0] + o.fluct;
  const f = d.w / d.d, er = Math.cos(o.phi) - 1, ei = Math.sin(o.phi), e2 = er * er + ei * ei;
  for (let m = 1; m <= 400; m++) { const a = 0.5 * f * Math.sin(Math.PI * m * f) / (Math.PI * m * f); s += 2 * a * a * e2; }
  ok(`${id} ${nm}nm: 次数の合計＋もや＝1`, near(s, 1, 2e-3), s.toFixed(4));
}
// 5. 位相: CD・780nm で φ = 4π·1.55·0.11/0.78 ≈ 0.87π（λ/4n なら π）
ok('CD 780nm の位相差', near(O.orders(O.DISCS.cd, 780).phi / Math.PI, 0.874, 0.01), (O.orders(O.DISCS.cd, 780).phi / Math.PI).toFixed(3) + 'π');
// 6. もやのスペクトル: ∫S df = p(1−p) = 0.25
for (const id of ['cd', 'bd']) { const h = O.hazePSD(O.DISCS[id], 8, 128); let t = 0; for (const v of h.psd) t += 2 * v * h.fmax / h.bins; ok(`${id} もやのスペクトルの合計`, near(t, 0.25, 1e-6)); }
// 7. 等色関数: ȳ の山は 555nm 付近で約 1.0
ok('等色関数 ȳ(555)≈1', near(O.cmf(555)[1], 1.0, 0.03), O.cmf(555)[1].toFixed(3));
// 8. 見える波長の帯: CD、光は真上（a=0）、目は半径の向きに sin=0.344 → 1次の中心 550nm
{ const b = O.seenBands(O.DISCS.cd, [0, 0], [0.34375, 0], [1, 0], 0.03); const m1 = b.find(x => x.m === 1); ok('見える波長の帯 1次の中心 550nm', m1 && near(m1.center, 550, 0.5)); }
// 9. 読み取り機（js/readout.js）
{
  const R = require('../js/readout.js');
  for (const id of ['cd', 'dvd', 'bd']) {
    const d = O.DISCS[id], r = R.make(d), N = r.N, row = r.spotI.slice(N / 2 * N, N / 2 * N + N);
    let z = 0; for (let i = N / 2 + 1; i < N - 1; i++) if (row[i] < row[i - 1] && row[i] < row[i + 1]) { z = (i - N / 2) * r.dx; break; }
    ok(`${d.name} 光の点の最初の暗い輪 0.61λ/NA`, near(z, 0.61 * d.laser / d.NA, r.dx), `${z.toFixed(3)} µm（格子 ${r.dx.toFixed(3)}）`);
    const far = r.signal(0, 50 * d.d);    // ピットのない所（となりのトラックより遠く）＝鏡
    ok(`${d.name} ピットのない所の返る光＝1`, near(far, 1, 1e-9));
  }
  const cd = O.DISCS.cd, r = R.make(cd), smp = []; for (let u = 0; u < 300 * cd.T; u += cd.T / 4) smp.push([u, r.signal(u, 0)]);
  const sl = R.slice(smp, cd.T); let err = 0; for (let k = 8; k < 292; k++) if (r.trueBit(k) !== (sl.ones.has(k) ? 1 : 0)) err++;
  ok('CD トラックの上では読みちがいなし', err === 0, `${err} か所`);
  { const sm2 = []; for (let u = 0; u < 300 * cd.T; u += cd.T / 4) sm2.push([u, r.signal(u, cd.d)]);
    const s2 = R.slice(sm2, cd.T); let e2 = 0; for (let k = 8; k < 292; k++) if (r.trueBit(k, 1) !== (s2.ones.has(k) ? 1 : 0)) e2++;
    ok('CD となりのトラックの上では、そのトラックを読みちがいなく読む', e2 === 0, `${e2} か所`); }
  ok('CD 板の表面での光の幅 約0.73 mm', near(2 * r.footR, 0.73, 0.01), (2 * r.footR).toFixed(3));
  { const Mv = v => { let t = 0; for (let i = 0; i < r.MEAN_N; i++) t += r.meanAt(v, i); return t / r.MEAN_N; }, TE = v => Mv(v + cd.d / 4) - Mv(v - cd.d / 4);
    const t0 = TE(0), t1 = TE(cd.d / 4), t3 = TE(0.75 * cd.d);
    ok('3ビーム: トラックの上でずれの信号が 0、ずれると向きどおりの符号', Math.abs(t0) < 0.02 * Math.abs(t1) * 10 && t1 > 0.1 && t3 < -0.1, `${t0.toFixed(3)} / ${t1.toFixed(3)} / ${t3.toFixed(3)}`); }
  ok('ほこり: 真ん中なら f（2回数えない）', near(R.dustBlock(1, 0.1, 0), 0.01, 1e-9));
  ok('ほこり: 中心から離れれば 2f', near(R.dustBlock(1, 0.1, 0.5), 0.02, 1e-9));
  ok('円の重なり: 中心で小さい円が全部入る・離れると0', near(R.overlap(1, 0.1, 0), 0.01, 1e-12) && R.overlap(1, 0.1, 1.2) === 0 && near(R.overlap(1, 1, 0), 1, 1e-12));
}
console.log(ng ? `NG ${ng} 件` : 'すべて OK');
process.exit(ng ? 1 : 0);
