// CDの虹色のしくみ — 読み取り機の絵（4段）: ①横から見たしくみ ②板の表面ではまだ広い ③ピットの上を光の点が進む ④明るさの変わり目が「1」
// 計算は js/readout.js。①は ※ 模式（大きさは本物の比でない）、②は板の厚さと光の角度を本物の比で。
'use strict';
window.Reader = (() => {
  const O = window.Optics, RO = window.Readout, V = window.View3D;
  const STEPS = [
    { t: '横から見た読み取り機', c: 'レーザーをレンズでしぼり、板を通して溝の面の1点に集めます。返った光は受光器へ。' },
    { t: '板の表面ではまだ広い', c: '光は板の表面ではまだ広いので、小さなほこりでは読みが乱れにくい。ほこりをドラッグしてみて。' },
    { t: 'ピットの上を光の点が進む', c: 'ピットの上では返る光が打ち消し合って暗くなります。上下にドラッグでトラックからずらせます。' },
    { t: '明るさの変わり目が「1」', c: '返る光を平均の高さで切り、横切った所を「1」として読みます。ピットの長さが信号です。' },
  ];
  const SPEED = { cd: 1.2, dvd: 3.49, bd: 4.92 };     // 読む速さ（m/s。規格の値）
  const DUST_R = 0.05;                                 // ほこりの半径（mm）
  let rd = null, pos = 0, hist = [], lv = [], ones = new Map(), lastV = 0;

  function ensure(S) {
    if (rd && rd.disc.id === S.disc) return;
    rd = RO.make(O.DISCS[S.disc]); reset(S);
  }
  function viewW() { return 10 * rd.lam / rd.NA; }
  function reset(S) {
    hist = []; lv = []; ones = new Map(); pos = 0; lastV = S.rdOff;
    const st = rd.disc.T / 4;                         // 光の点の後ろ半分ぶんを先に計算しておく
    for (let u = -viewW() * 0.6; u <= 0; u += st) add(u, S.rdOff);
  }
  function add(u, v) {
    const s = rd.signal(u, v), lvl = lv.length ? lv.reduce((a, b) => a + b, 0) / lv.length : 0.5;
    const p = hist[hist.length - 1];
    if (p && lv.length > 40 && (p[1] - lvl) * (s - lvl) < 0) { const uc = p[0] + (u - p[0]) * (lvl - p[1]) / (s - p[1]); ones.set(Math.round(uc / rd.disc.T), true); }
    hist.push([u, s, lvl]); lv.push(s); if (lv.length > 800) lv.shift();
  }
  // 時間を進める（③④）。dt 秒ぶん、見かけの速さで光の点を進め、T/4 ごとに返る光を計算する
  function advance(S, dt) {
    ensure(S);
    const st = rd.disc.T / 4, target = pos + viewW() / 8 * dt;
    while (pos + st <= target) { pos += st; add(pos, S.rdOff); }
    const keep = pos - viewW() * 0.6; while (hist.length && hist[0][0] < keep) hist.shift();
    for (const k of ones.keys()) if (k * rd.disc.T < keep - 1) ones.delete(k);
  }
  function current(S) { ensure(S); return hist.length ? hist[hist.length - 1][1] : 1; }

  // ---------- カメラ（段ごと。③④は同じ） ----------
  const DEF = [
    { yaw: 0.45, pitch: -0.2, zoom: 1, t: [0, 0, 0] },   // 少し下から（読む面の側）
    { yaw: 0.55, pitch: -0.22, zoom: 1, t: [0, -0.7, 0] },
    { yaw: 0, pitch: 1.05, zoom: 1, t: [0, 0, 0] },
  ];
  const camIdx = S => Math.min(2, S.rdStep);
  function camState(S) { if (!S.rdCam) S.rdCam = DEF.map(c => ({ ...c, t: c.t.slice() })); return S.rdCam[camIdx(S)]; }
  function resetCam(S) { const i = camIdx(S); camState(S); S.rdCam[i] = { ...DEF[i], t: DEF[i].t.slice() }; }
  let lastCam = null, hot = null;   // 最後に描いたカメラ、つかめる物（ほこり・光の点）の画面の位置

  // ---------- 描く ----------
  function draw(ctx, w, h, S, t) {
    ensure(S);
    ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#0c1420'; ctx.fillRect(0, 0, w, h);
    ctx.font = '12px "Zen Kaku Gothic New", sans-serif'; ctx.textBaseline = 'middle';
    const st = S.rdStep;
    if (st === 0) drawPickup(ctx, w, h, S, t);
    else if (st === 1) drawPlate(ctx, w, h, S);
    else drawTrack(ctx, w, h, S, st === 3);
    lab(ctx, `${st + 1}/4 ${STEPS[st].t}　${rd.disc.name}`, 8, 14, '#e8f0f4', 'left');
  }

  // ① 読み取り機のしくみ（※ 模式。光の角度だけ本物）。y が上、円盤は上で読む面を下に向けて回る
  function drawPickup(ctx, w, h, S, t) {
    const cam = V.camera(camState(S), 215, 0, 22, w, h - 40), sc = V.scene(cam); lastCam = cam; hot = null;
    const d = rd.disc, sIn = d.NA / d.n, sAir = d.NA, tIn = Math.tan(Math.asin(sIn)), tAir = Math.tan(Math.asin(sAir));
    const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
    const yAl = 110, th = 24 * rd.plate / 1.2 + 6, yB = yAl - th, hb = tIn * th, yL = yB - 40, hl = hb + tAir * 40, yBS = -60, ld = -140, cl = -82, yDet = -128;
    // 円盤（一部を箱で）: 板・アルミ・ラベル
    sc.box([0, yAl - th / 2, 0], [380, th, 220], 'rgba(35,64,95,0.35)', 'rgba(159,216,255,0.25)');
    // 上から見ると、ラベルとアルミが中をかくす（いちばん手前に描く）。下から見ると、いちばん奥に描く
    const above = cam.e[1] > yAl, lb = above ? -1e7 : 1e7;
    sc.box([0, yAl + 1, 0], [380, 2, 220], 'rgb(200,212,224)', null, 1, lb);
    sc.box([0, yAl + 5, 0], [380, 6, 220], 'rgb(86,101,122)', 'rgba(159,216,255,0.25)', 1, lb - 1);
    // ピット（回る円盤の上で流れる。5本のトラック）
    const sh = (t * 30) % 24;
    for (let zt = -16; zt <= 16; zt += 8) for (let x = -190 - sh + Math.abs(zt * 1.7 % 12); x < 190; x += 24) {
      const a = Math.max(-190, x), b = Math.min(190, x + 12); if (b > a) sc.box([(a + b) / 2, yAl - 1, zt], [b - a, 2, 3], '#9fb3c8');
    }
    // 光（行き＝赤、帰り＝だいだい）
    const red = 'rgba(255,90,90,0.10)', org = 'rgba(255,180,90,0.12)';
    sc.cone([0, yAl, 0], [0, yB, 0], 0, hb, X, Z, red);
    sc.cone([0, yB, 0], [0, yL, 0], hb, hl, X, Z, red);
    sc.cone([0, yL, 0], [0, yBS + 18, 0], hl, hl, X, Z, red, 14);
    sc.cone([ld, yBS, 0], [cl, yBS, 0], 0, hl, Y, Z, red, 14);
    sc.cone([cl, yBS, 0], [-18, yBS, 0], hl, hl, Y, Z, red, 14);
    sc.cone([0, yBS - 18, 0], [0, yDet + 5, 0], hl, 1, X, Z, org, 14);
    // 動く光の粒
    for (let i = 0; i < 6; i++) {
      const q = (t * 0.35 + i / 6) % 1;
      sc.dot(q < 0.35 ? [ld + (0 - ld) * q / 0.35, yBS, 0] : [0, yBS + (yAl - yBS) * (q - 0.35) / 0.65, 0], 2.5, '#ff6b6b');
      sc.dot([6, yAl + (yDet - yAl) * q, 0], 2.5, '#ffb45a');
    }
    // 部品
    const lensC = '#9fd8ff';
    sc.poly(sc.ring([0, yL, 0], X, Z, hl + 8), 'rgba(159,216,255,0.12)', lensC, 2);
    sc.poly(sc.ring([cl, yBS, 0], Y, Z, hl + 8), 'rgba(159,216,255,0.12)', lensC, 2);
    sc.poly(sc.ring([0, -100, 0], X, Z, hl + 4), 'rgba(159,216,255,0.12)', lensC, 2);
    sc.box([0, yBS, 0], [36, 36, 36], 'rgba(159,216,255,0.06)', lensC, 1.5);
    sc.poly([[-18, yBS - 18, -18], [18, yBS + 18, -18], [18, yBS + 18, 18], [-18, yBS - 18, 18]], 'rgba(159,216,255,0.22)', lensC, 1);
    sc.box([ld - 13, yBS, 0], [26, 18, 18], '#3a4a60', lensC, 1.5);
    sc.box([0, yDet - 5, 0], [28, 10, 28], '#3a4a60', lensC, 1.5);
    // 名前
    sc.label([-186, yB, 110], `円盤（板 ${rd.plate} mm）`, '#e8f0f4', 'left', 0, 12);
    sc.label([0, yAl + 8, 0], '溝の面の1点に集まる', '#ffc95a', 'left', 12, -14);
    sc.label([hl + 10, yL, 0], `対物レンズ（NA ${rd.NA}）`, '#9fd8ff', 'left', 6, 0);
    sc.label([ld - 26, yBS + 12, 0], `レーザー ${Math.round(rd.lam * 1000)} nm`, '#ff8b8b', 'left', 0, -10);
    sc.label([20, yBS + 10, 0], 'ななめの鏡', '#9fd8ff', 'left', 6, 0);
    sc.label([16, yDet, 0], '受光器 → 返る光の強さ', '#ffb45a', 'left', 6, 0);
    sc.flush(ctx, lab);
    // 受光器の目もり（返る光の強さ。③と同じ計算）
    const p = cam.p([16, yDet, 0]);
    if (p && p[1] < h - 40) { const s = current(S); ctx.fillStyle = '#1d2a3c'; ctx.fillRect(p[0] + 6, p[1] + 12, 70, 7); ctx.fillStyle = '#ffb45a'; ctx.fillRect(p[0] + 6, p[1] + 12, 70 * Math.max(0, Math.min(1, s)), 7); }
    if (d.id === 'cd') lab(ctx, '※ 780 nm は目に見えない赤外線（色は演出）', 8, h - 12, '#a3b4bf', 'left');
    lab(ctx, '※ 模式（大きさは本物の比でない）', w - 8, h - 12 - (d.id === 'cd' ? 18 : 0), '#a3b4bf', 'right');
  }

  // ② 板の表面ではまだ広い（板の厚さと光の角度は本物の比。単位 mm、どの円盤も同じ縮尺）
  function drawPlate(ctx, w, h, S) {
    const cam = V.camera(camState(S), 1.55, 0, 22, w, h - 62), sc = V.scene(cam); lastCam = cam;
    const d = rd.disc, T = rd.plate, R = rd.footR, tAir = Math.tan(Math.asin(d.NA)), yE = -1.9, rE = R + tAir * (-T - yE);   // 板の下（空気）では、レンズへ向かって広がる
    const X = [1, 0, 0], Z = [0, 0, 1];
    sc.box([0, -T / 2, 0], [2.6, T, 1.8], 'rgba(35,64,95,0.30)', 'rgba(159,216,255,0.25)');
    const above = cam.e[1] > 0, lb = above ? -1e7 : 1e7;
    sc.box([0, 0.01, 0], [2.6, 0.02, 1.8], 'rgb(200,212,224)', null, 1, lb);
    sc.box([0, 0.04, 0], [2.6, 0.04, 1.8], 'rgb(86,101,122)', 'rgba(159,216,255,0.25)', 1, lb - 1);
    sc.cone([0, 0, 0], [0, -T, 0], 0, R, X, Z, 'rgba(255,90,90,0.13)', 28);
    sc.cone([0, -T, 0], [0, yE, 0], R, rE, X, Z, 'rgba(255,90,90,0.10)', 28);
    sc.poly(sc.ring([0, -T - 0.001, 0], X, Z, R, 48), null, '#ffc95a', 1.5, -0.01);
    // ほこり（つかんで左右に動かす）
    const dp = sc.ball([S.rdDust, -T - DUST_R, 0], DUST_R, '#d9c7a0', '#fff8', -1e6);
    hot = dp ? { kind: 'dust', x: dp[0], y: dp[1], r: dp[2] + 14, P: [S.rdDust, -T - DUST_R, 0], axis: X } : null;
    sc.label([R, -T, 0], `表面での光の幅 ${(2 * R).toFixed(2)} mm`, '#ffc95a', 'left', 14, 30);
    sc.label([-1.3, -T / 2, 0.9], `板 ${T} mm`, '#e8f0f4', 'left', 4, 0);
    sc.label([0, 0.06, 0], '溝の面（ここでは光の点は 約' + (1.22 * rd.lam / rd.NA).toFixed(1) + ' µm）', '#ffc95a', 'left', 8, -12);
    sc.flush(ctx, lab);
    // さえぎる割合（面で見た重なり。行きと帰りは中心をはさんで反対側を通る）
    const fIn = RO.overlap(R, DUST_R, S.rdDust), fOut = RO.overlap(R, DUST_R, -S.rdDust), drop = 1 - (1 - fIn) * (1 - fOut);
    const msg = drop < 0.0005 ? 'ほこりは光に当たっていません' : `ほこり（0.1 mm）で、返る光は ${(drop * 100).toFixed(drop < 0.1 ? 1 : 0)}% 減るだけ`;
    lab(ctx, msg, 8, h - 32, drop > 0.5 ? '#ff8b8b' : '#e8f0f4', 'left');
    lab(ctx, 'ほこりをつかんで左右へ', w - 8, h - 32, '#a3b4bf', 'right');
    lab(ctx, '溝の面に ほこりがあったら、光の点より大きいので読めません', 8, h - 12, '#a3b4bf', 'left');
  }

  // ③④ ピットの上を光の点が進む（3次元）＋返る光のグラフ（④は 0/1 も）。単位 µm、x＝トラックに沿う、z＝トラックをまたぐ
  function drawTrack(ctx, w, h, S, bits) {
    const d = rd.disc, W = viewW(), pxUm = w / W, cx = w / 2;
    const yTop = 22, yMid = Math.round(h * (bits ? 0.46 : 0.55)), gTop = yMid + 8, gBot = h - (bits ? 64 : 22);
    const cam = V.camera(camState(S), rd.L * 0.27, 0, yTop, w, yMid - yTop), sc = V.scene(cam); lastCam = cam;
    const X = [1, 0, 0], Z = [0, 0, 1], hw = rd.L / 2, zr = Math.min(rd.L / 2, 2.4 * d.d), ht = d.h;   // 面: 沿う向きは光の点の計算の窓（12λ/NA）、またぐ向きは計算に入れたトラック（±2本）まで
    sc.poly([[-hw, 0, -zr], [hw, 0, -zr], [hw, 0, zr], [-hw, 0, zr]], '#1b2b40', null, 1, 1e6);
    for (const tr of rd.tracks) {
      const z = tr.y - S.rdOff; if (Math.abs(z) > zr - d.w / 2) continue;
      sc.line([-hw, 0, z], [hw, 0, z], '#2f4560', 1, [3, 5], 1e5);
      const u0 = pos + tr.shift - hw, u1 = pos + tr.shift + hw, len = tr.st[tr.st.length - 1];
      for (let rep = Math.floor(u0 / len) * len; rep < u1; rep += len) for (let k = 1; k < tr.runs.length; k += 2) {
        const a = rep + tr.st[k], b = rep + tr.st[k + 1]; if (b < u0) continue; if (a > u1) break;
        pit3(sc, Math.max(-hw, a - u0 - hw), Math.min(hw, b - u0 - hw), z, d.w / 2, ht, a - u0 - hw >= -hw, b - u0 - hw <= hw);
      }
    }
    // 光の点（計算したエアリーの円盤を面に貼る）と、上から集まってくる光
    { const N = rd.N, j0 = Math.max(0, Math.floor(N * (0.5 - zr / rd.L))), j1 = Math.min(N, Math.ceil(N * (0.5 + zr / rd.L))), z0 = (j0 / N - 0.5) * rd.L;
      sc.image(spotImage(), [-rd.L / 2, 0.002, z0], [rd.L, 0, 0], [0, 0, (j1 - j0) / N * rd.L], 'lighter', -1e7, [0, j0, N, j1 - j0]); }
    const Hc = W * 0.5, rc = Hc * Math.tan(Math.asin(d.NA / d.n));
    const top = sc.ring([0, Hc, 0], X, Z, rc, 16);   // 上（レンズ）から集まってくる光の円すいを、線で
    for (const q of top) sc.line([0, 0, 0], q, 'rgba(255,110,110,0.35)', 1, null, -2e6);
    sc.poly(top, 'rgba(255,90,90,0.06)', 'rgba(255,110,110,0.45)', 1, -2e6);
    const sp = cam.p([0, 0, 0]); hot = sp ? { kind: 'spot', x: sp[0], y: sp[1], r: 36, P: [0, 0, 0], axis: Z } : null;
    const bar = Math.pow(10, Math.floor(Math.log10(W / 4)));
    sc.line([hw - 0.4 - bar, 0, zr - 0.4], [hw - 0.4, 0, zr - 0.4], '#e8f0f4', 2, null, -1e6);
    sc.label([hw - 0.4 - bar / 2, 0, zr - 0.4], bar + ' µm', '#e8f0f4', 'center', 0, -14);
    sc.flush(ctx, lab);
    const off = S.rdOff;
    lab(ctx, Math.abs(off) < 0.005 ? '光の点はトラックの上' : `トラックから ${Math.abs(off).toFixed(2)} µm ずれている`, 8, yMid - 12, Math.abs(off) < 0.005 ? '#e8f0f4' : '#ffc95a', 'left');
    // グラフ（横の位置は、真上から見たときの上の図とそろう。光の点を通りすぎた所まで）
    const Ys = s => gBot - (gBot - gTop) * Math.max(0, Math.min(1.05, s)) / 1.05;
    ctx.strokeStyle = '#2a3a52'; ctx.lineWidth = 1; ctx.strokeRect(0.5, gTop, w - 1, gBot - gTop);
    ctx.strokeStyle = '#ffffff22'; ctx.beginPath(); ctx.moveTo(0, Ys(1)); ctx.lineTo(w, Ys(1)); ctx.stroke();
    ctx.strokeStyle = '#ffb45a'; ctx.lineWidth = 2; ctx.beginPath();
    hist.forEach((q, i) => { const x = cx + (q[0] - pos) * pxUm; if (i) ctx.lineTo(x, Ys(q[1])); else ctx.moveTo(x, Ys(q[1])); }); ctx.stroke();
    ctx.strokeStyle = '#ffffff55'; ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(cx, gTop); ctx.lineTo(cx, gBot); ctx.stroke(); ctx.setLineDash([]);
    lab(ctx, '返る光の強さ（鏡＝1）', 6, gTop + 12, '#ffb45a', 'left');
    lab(ctx, `本物は ${SPEED[d.id]} m/s。約${Math.round(SPEED[d.id] * 1e6 / (W / 8) / 1e4)}万倍ゆっくり（※ 演出）`, w - 6, gBot - 10, '#a3b4bf', 'right');
    if (!bits) return;
    // 平均の高さ（切る線）
    const lvl = hist.length ? hist[hist.length - 1][2] : 0.5;
    ctx.strokeStyle = '#9fd8ff'; ctx.setLineDash([6, 4]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, Ys(lvl)); ctx.lineTo(cx, Ys(lvl)); ctx.stroke(); ctx.setLineDash([]);
    lab(ctx, '切る高さ（平均）', cx - 6, Ys(lvl) - 10, '#9fd8ff', 'right');
    // 0/1 の列（1マス＝T）。本当（ピットの端）と、読んだもの
    const T = d.T, cw = T * pxUm, k0 = Math.ceil((pos - W / 2) / T), k1 = Math.floor((pos - 4 * T) / T);
    const yA = gBot + 18, yB = gBot + 42; let bad = 0;
    lab(ctx, '本当', 4, yA, '#a3b4bf', 'left'); lab(ctx, '読んだ', 4, yB, '#a3b4bf', 'left');
    ctx.textAlign = 'center';
    for (let k = k0; k <= k1; k++) {
      const x = cx + (k * T - pos) * pxUm; if (x < 44) continue;
      const tb = rd.trueBit(k), rb = ones.has(k) ? 1 : 0; if (tb !== rb) bad++;
      for (const [y, b, wrong] of [[yA, tb, false], [yB, rb, tb !== rb]]) {
        if (cw >= 8) { ctx.fillStyle = wrong ? '#ff6b6b' : b ? '#ffc95a' : '#55667c'; ctx.fillText(String(b), x, y); }
        else { ctx.fillStyle = wrong ? '#ff6b6b' : b ? '#ffc95a' : '#3a4a60'; ctx.fillRect(x - 1, y - (b ? 7 : 2), 2, b ? 14 : 4); }
      }
    }
    ctx.textAlign = 'left';
    const note = bad ? `読みちがい ${bad} か所` + (d.id === 'bd' && Math.abs(off) < 0.01 ? '（短いピットが光の点より小さい）' : '') : '読みちがいなし';
    lab(ctx, note, w - 6, h - 6 - 4, bad ? '#ff8b8b' : '#9fe0a8', 'right');
  }

  let spotCv = null, spotKey = '';
  function spotImage() {
    if (spotKey === rd.disc.id) return spotCv;
    const N = rd.N; spotCv = spotCv || document.createElement('canvas'); spotCv.width = N; spotCv.height = N;
    const c = spotCv.getContext('2d'), im = c.createImageData(N, N);
    for (let k = 0; k < N * N; k++) { const v = Math.sqrt(rd.spotI[k]); im.data[k * 4] = 255; im.data[k * 4 + 1] = 70 + 120 * v; im.data[k * 4 + 2] = 60 + 60 * v; im.data[k * 4 + 3] = 235 * Math.min(1, v * 1.1); }
    c.putImageData(im, 0, 0); spotKey = rd.disc.id; return spotCv;
  }

  // ---------- マウス・指 ----------
  // つかめる物（②ほこり・③④光の点）の上か
  function hit(S, x, y) { return hot && S.rdStep !== 0 && Math.hypot(x - hot.x, y - hot.y) < hot.r ? hot.kind : null; }
  // つかんだ物を画面で dx, dy 動かす（その物の向きの画面上の動きに直して）
  function dragObj(S, dx, dy) {
    if (!hot || !lastCam) return;
    const a = V.screenAxis(lastCam, hot.P, hot.axis), L2 = a[0] * a[0] + a[1] * a[1]; if (L2 < 1e-6) return;
    const m = (dx * a[0] + dy * a[1]) / L2;
    if (hot.kind === 'dust') S.rdDust = Math.max(-1.2, Math.min(1.2, S.rdDust + m));
    else S.rdOff = Math.max(-rd.disc.d, Math.min(rd.disc.d, S.rdOff + m));
  }
  function orbit(S, dx, dy) { const c = camState(S), lo = S.rdStep >= 2 ? 0.12 : -1.45; c.yaw -= dx * 0.008; c.pitch = Math.max(lo, Math.min(1.5, c.pitch + dy * 0.008)); }
  function pan(S, dx, dy) { if (!lastCam) return; const c = camState(S), k = lastCam.dist / lastCam.F; for (let i = 0; i < 3; i++) c.t[i] += (-lastCam.r[i] * dx + lastCam.u[i] * dy) * k; }
  function zoom(S, f) { const c = camState(S); c.zoom = Math.max(0.35, Math.min(12, c.zoom * f)); }

  // ---------- 小さな道具 ----------
  // 3次元のピット（角の丸い長方形を高さ h だけ持ち上げた形。読む側から見ると出っぱり）。端が窓の外なら丸めない
  function pit3(sc, a, b, z, r, h, capA, capB) {
    if (b - a < 1e-4) return;
    const pts = [], n = 6;
    if (capA && b - a > 2 * r) for (let i = 0; i <= n; i++) { const t = Math.PI / 2 + Math.PI * i / n; pts.push([a + r + r * Math.cos(t), z - r * Math.sin(t)]); }
    else pts.push([a, z - r], [a, z + r]);
    if (capB && b - a > 2 * r) for (let i = 0; i <= n; i++) { const t = -Math.PI / 2 + Math.PI * i / n; pts.push([b - r + r * Math.cos(t), z - r * Math.sin(t)]); }
    else pts.push([b, z + r], [b, z - r]);
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; sc.poly([[p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], h, q[1]], [p[0], h, p[1]]], '#55708e'); }
    sc.poly(pts.map(p => [p[0], h, p[1]]), '#8aa3bf', null, 1, -h);
  }
  function lab(ctx, s, x, y, c, al) {
    ctx.textAlign = al; const tw = ctx.measureText(s).width, bx = al === 'right' ? x - tw : al === 'center' ? x - tw / 2 : x;
    ctx.fillStyle = 'rgba(10,16,26,0.75)'; ctx.fillRect(bx - 3, y - 9, tw + 6, 18); ctx.fillStyle = c; ctx.fillText(s, x, y); ctx.textAlign = 'left';
  }
  return { STEPS, draw, advance, hit, dragObj, orbit, pan, zoom, resetCam, reset: S => { ensure(S); reset(S); }, info: () => ({ pos, n: hist.length, ones: ones.size, rd }) };
})();
