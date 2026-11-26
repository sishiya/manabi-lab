// CDの虹色のしくみ — 読み取り機の絵（4段）: ①横から見たしくみ ②板の表面ではまだ広い ③ピットの上を光の点が進む ④明るさの変わり目が「1」
// 計算は js/readout.js。①は ※ 模式（大きさは本物の比でない）、②は板の厚さと光の角度を本物の比で。
'use strict';
window.Reader = (() => {
  const O = window.Optics, RO = window.Readout;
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

  // ① 横から見たしくみ（※ 模式）
  function drawPickup(ctx, w, h, S, t) {
    const k = Math.min(w / 400, (h - 30) / 300), ox = (w - 400 * k) / 2, oy = 26 + (h - 30 - 300 * k) / 2;
    const X = x => ox + x * k, Y = y => oy + y * k;
    const d = rd.disc, sIn = d.NA / d.n, sAir = d.NA;
    // 円盤（上がラベル、下が読む面）
    const yAl = 30, yBot = 30 + 24 * rd.plate / 1.2 + 6;
    ctx.fillStyle = '#23405f'; ctx.fillRect(X(10), Y(yAl), 380 * k, (yBot - yAl) * k);
    ctx.fillStyle = '#c8d4e0'; ctx.fillRect(X(10), Y(yAl) - 2, 380 * k, 2);
    ctx.fillStyle = '#56657a'; ctx.fillRect(X(10), Y(yAl) - 7, 380 * k, 5);
    // ピット（回る円盤の上で流れる）
    ctx.fillStyle = '#9fb3c8'; const sh = (t * 30) % 24;
    for (let x = 10 - sh; x < 390; x += 24) { const a = Math.max(10, x), b = Math.min(390, x + 12); if (b > a) ctx.fillRect(X(a), Y(yAl), (b - a) * k, 2); }
    // 光（行き＝赤、帰り＝だいだい）。板の中は角度 sIn、空気は sAir（本物の角度）
    const fx = 200, tIn = Math.tan(Math.asin(sIn)), tAir = Math.tan(Math.asin(sAir));
    const hb = tIn * (yBot - yAl), yL = yBot + 40, hl = hb + tAir * (yL - yBot);
    ctx.fillStyle = 'rgba(255,90,90,0.22)';
    poly(ctx, [[X(fx), Y(yAl)], [X(fx + hb), Y(yBot)], [X(fx + hl), Y(yL)], [X(fx + hl), Y(200)], [X(fx - hl), Y(200)], [X(fx - hl), Y(yL)], [X(fx - hb), Y(yBot)]]);
    const yBS = 200, ld = 60, cl = 118;
    ctx.fillStyle = 'rgba(255,90,90,0.22)'; poly(ctx, [[X(ld), Y(yBS)], [X(cl), Y(yBS - hl)], [X(fx - 18), Y(yBS - hl)], [X(fx - 18), Y(yBS + hl)], [X(cl), Y(yBS + hl)]]);
    ctx.fillStyle = 'rgba(255,180,90,0.22)'; poly(ctx, [[X(fx - hl), Y(yBS + 18)], [X(fx + hl), Y(yBS + 18)], [X(fx), Y(268)]]);
    // 動く光の粒（行き: レーザー→鏡→上へ、帰り: 上→鏡→受光器）
    for (let i = 0; i < 6; i++) {
      const q = ((t * 0.35 + i / 6) % 1);
      const go = q < 0.35 ? [ld + (fx - ld) * q / 0.35, yBS] : [fx, yBS - (yBS - yAl) * (q - 0.35) / 0.65];
      dot(ctx, X(go[0]), Y(go[1]), '#ff6b6b');
      const bk = [fx, yAl + (268 - yAl) * q]; dot(ctx, X(bk[0] + 8), Y(bk[1]), '#ffb45a');
    }
    // 部品
    ctx.strokeStyle = '#9fd8ff'; ctx.lineWidth = 2;
    lens(ctx, X(fx), Y(yL), (hl + 8) * k, 7 * k, false);
    lens(ctx, X(cl), Y(yBS), 7 * k, (hl + 8) * k, true);
    lens(ctx, X(fx), Y(240), (hl + 4) * k, 5 * k, false);
    ctx.strokeRect(X(fx - 18), Y(yBS - 18), 36 * k, 36 * k); ctx.beginPath(); ctx.moveTo(X(fx - 18), Y(yBS + 18)); ctx.lineTo(X(fx + 18), Y(yBS - 18)); ctx.stroke();
    ctx.fillStyle = '#3a4a60'; ctx.fillRect(X(ld - 26), Y(yBS - 9), 26 * k, 18 * k); ctx.strokeRect(X(ld - 26), Y(yBS - 9), 26 * k, 18 * k);
    ctx.fillStyle = '#3a4a60'; ctx.fillRect(X(fx - 14), Y(268), 28 * k, 10 * k); ctx.strokeRect(X(fx - 14), Y(268), 28 * k, 10 * k);
    // 受光器の目もり（返る光の強さ。③と同じ計算）
    const s = current(S), bw = 60 * k;
    ctx.fillStyle = '#1d2a3c'; ctx.fillRect(X(fx + 26), Y(270), bw, 8 * k); ctx.fillStyle = '#ffb45a'; ctx.fillRect(X(fx + 26), Y(270), bw * Math.max(0, Math.min(1, s)), 8 * k);
    // 名前
    const f = k < 0.95 ? 11 : 12; ctx.font = f + 'px "Zen Kaku Gothic New", sans-serif';
    lab(ctx, `円盤（板 ${rd.plate} mm）`, X(14), Y(yBot) + 12, '#e8f0f4', 'left');
    lab(ctx, '溝の面の1点に集まる', X(fx + 12), Y(yAl) - 18, '#ffc95a', 'left');
    lab(ctx, `対物レンズ（NA ${rd.NA}）`, X(fx + hl + 14), Y(yL), '#9fd8ff', 'left');
    lab(ctx, `レーザー ${Math.round(rd.lam * 1000)} nm`, X(ld - 26), Y(yBS - 22), '#ff8b8b', 'left');
    lab(ctx, 'ななめの鏡', X(fx + 24), Y(yBS - 10), '#9fd8ff', 'left');
    lab(ctx, '受光器 → 返る光の強さ', X(fx + 26), Y(258), '#ffb45a', 'left');
    if (d.id === 'cd') lab(ctx, '※ 780 nm は目に見えない赤外線（色は演出）', X(10), h - 12, '#a3b4bf', 'left');
    lab(ctx, '※ 模式（大きさは本物の比でない）', w - 8, h - 12 - (d.id === 'cd' ? 18 : 0), '#a3b4bf', 'right');
  }

  // ② 板の表面ではまだ広い（板の厚さと光の角度は本物の比。どの円盤でも同じ縮尺）
  function drawPlate(ctx, w, h, S) {
    const d = rd.disc, pm = Math.min(w / 2.6, (h - 110) / 1.7), cx = w / 2, yAl = 52 + 0.1 * pm;
    const yBot = yAl + rd.plate * pm, yEnd = h - 50, R = rd.footR, tIn = R / rd.plate, tAir = Math.tan(Math.asin(d.NA));
    ctx.fillStyle = '#56657a'; ctx.fillRect(0, yAl - 8, w, 6);
    ctx.fillStyle = '#c8d4e0'; ctx.fillRect(0, yAl - 2, w, 2);
    ctx.fillStyle = '#23405f'; ctx.fillRect(0, yAl, w, yBot - yAl);
    const hl = R * pm + tAir * (yEnd - yBot);
    ctx.fillStyle = 'rgba(255,90,90,0.28)'; poly(ctx, [[cx, yAl], [cx + R * pm, yBot], [cx + hl, yEnd], [cx - hl, yEnd], [cx - R * pm, yBot]]);
    // 表面での光の幅
    const yB = yBot + Math.max(3, DUST_R * pm) * 2 + 14;
    ctx.strokeStyle = '#ffc95a'; ctx.lineWidth = 1.5; bracket(ctx, cx - R * pm, cx + R * pm, yB);
    lab(ctx, `表面での光の幅 ${(2 * R).toFixed(2)} mm`, cx, yB + 14, '#ffc95a', 'center');
    // 板の厚さ
    ctx.strokeStyle = '#e8f0f4'; ctx.beginPath(); ctx.moveTo(14, yAl); ctx.lineTo(14, yBot); ctx.stroke();
    lab(ctx, `板 ${rd.plate} mm`, 20, (yAl + yBot) / 2, '#e8f0f4', 'left');
    lab(ctx, '溝の面（ここでは光の点は 約' + (1.22 * rd.lam / rd.NA).toFixed(1) + ' µm）', cx + 10, yAl - 18, '#ffc95a', 'left');
    // ほこり（ドラッグで動く）
    const dx = cx + S.rdDust * pm, dr = Math.max(3, DUST_R * pm);
    ctx.fillStyle = '#d9c7a0'; ctx.beginPath(); ctx.arc(dx, yBot + dr, dr, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fff8'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(dx, yBot + dr, dr + 6, 0, 7); ctx.stroke();
    // さえぎる割合（面で見た重なり。行きと帰りは中心をはさんで反対側を通る）
    const fIn = RO.overlap(R, DUST_R, S.rdDust), fOut = RO.overlap(R, DUST_R, -S.rdDust);
    const drop = 1 - (1 - fIn) * (1 - fOut);
    const msg = drop < 0.0005 ? 'ほこりは光に当たっていません' : `ほこり（0.1 mm）で、返る光は ${(drop * 100).toFixed(drop < 0.1 ? 1 : 0)}% 減るだけ`;
    lab(ctx, msg, 8, h - 32, drop > 0.5 ? '#ff8b8b' : '#e8f0f4', 'left');
    lab(ctx, '←→ ほこりをドラッグ', w - 8, h - 12, '#a3b4bf', 'right');
    lab(ctx, '溝の面に ほこりがあったら、光の点より大きいので読めません', 8, h - 12, '#a3b4bf', 'left');
  }

  // ③④ ピットの上を光の点が進む（上から）＋返る光のグラフ（④は 0/1 も）
  function drawTrack(ctx, w, h, S, bits) {
    const d = rd.disc, W = viewW(), pxUm = w / W, cx = w / 2;
    const yTop = 26, yMid = Math.round(h * (bits ? 0.46 : 0.55)), gTop = yMid + 8, gBot = h - (bits ? 64 : 22);
    const cy = (yTop + yMid) / 2;
    // トラックとピット（光の点はまん中に止めて、円盤が左へ流れる）
    ctx.save(); ctx.beginPath(); ctx.rect(0, yTop, w, yMid - yTop); ctx.clip();
    ctx.fillStyle = '#1b2b40'; ctx.fillRect(0, yTop, w, yMid - yTop);
    for (const tr of rd.tracks) {
      const y = cy + (tr.y - S.rdOff) * pxUm; if (y < yTop - 20 || y > yMid + 20) continue;
      ctx.strokeStyle = '#2f4560'; ctx.setLineDash([3, 5]); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#7f98b4';
      const u0 = pos + tr.shift - W / 2, u1 = pos + tr.shift + W / 2, len = tr.st[tr.st.length - 1];
      for (let rep = Math.floor(u0 / len) * len; rep < u1; rep += len) for (let k = 1; k < tr.runs.length; k += 2) {
        const a = rep + tr.st[k], b = rep + tr.st[k + 1]; if (b < u0) continue; if (a > u1) break;
        rrect(ctx, cx + (a - pos - tr.shift) * pxUm, y - d.w / 2 * pxUm, (b - a) * pxUm, d.w * pxUm);
      }
    }
    // 光の点（計算したエアリーの円盤。明るさの平方根で、まわりの輪も見えるように）
    const img = spotImage(); const sz = rd.L * pxUm;
    ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(img, cx - sz / 2, cy - sz / 2, sz, sz); ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
    const off = S.rdOff;
    lab(ctx, Math.abs(off) < 0.005 ? '光の点はトラックの上' : `トラックから ${Math.abs(off).toFixed(2)} µm ずれている`, 8, yMid - 12, Math.abs(off) < 0.005 ? '#e8f0f4' : '#ffc95a', 'left');
    const bar = Math.pow(10, Math.floor(Math.log10(W / 4))); ctx.strokeStyle = '#e8f0f4'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(w - 14 - bar * pxUm, yMid - 12); ctx.lineTo(w - 14, yMid - 12); ctx.stroke();
    lab(ctx, bar + ' µm', w - 14 - bar * pxUm / 2, yMid - 26, '#e8f0f4', 'center');
    // グラフ（横は上の図とそろえる。光の点を通りすぎた所まで）
    const Ys = s => gBot - (gBot - gTop) * Math.max(0, Math.min(1.05, s)) / 1.05;
    ctx.strokeStyle = '#2a3a52'; ctx.lineWidth = 1; ctx.strokeRect(0.5, gTop, w - 1, gBot - gTop);
    ctx.strokeStyle = '#ffffff22'; ctx.beginPath(); ctx.moveTo(0, Ys(1)); ctx.lineTo(w, Ys(1)); ctx.stroke();
    ctx.strokeStyle = '#ffb45a'; ctx.lineWidth = 2; ctx.beginPath();
    hist.forEach((q, i) => { const x = cx + (q[0] - pos) * pxUm; if (i) ctx.lineTo(x, Ys(q[1])); else ctx.moveTo(x, Ys(q[1])); }); ctx.stroke();
    ctx.strokeStyle = '#ffffff55'; ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(cx, yTop); ctx.lineTo(cx, gBot); ctx.stroke(); ctx.setLineDash([]);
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

  // 画面の点 → ②のほこりの位置（mm）／③④のずれ（µm）
  function dragTo(S, w, h, x, y, dxPx, dyPx) {
    if (S.rdStep === 1) { const pm = Math.min(w / 2.6, (h - 110) / 1.7); S.rdDust = Math.max(-1.2, Math.min(1.2, (x - w / 2) / pm)); }
    else if (S.rdStep >= 2) { const pxUm = w / viewW(); S.rdOff = Math.max(-rd.disc.d, Math.min(rd.disc.d, S.rdOff - dyPx / pxUm)); }
  }

  // ---------- 小さな道具 ----------
  function poly(ctx, p) { ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]); ctx.closePath(); ctx.fill(); }
  function dot(ctx, x, y, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 7); ctx.fill(); }
  function lens(ctx, x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.stroke(); }
  function rrect(ctx, x, y, w, h) { const r = Math.min(h / 2, w / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.fill(); }
  function bracket(ctx, a, b, y) { ctx.beginPath(); ctx.moveTo(a, y - 5); ctx.lineTo(a, y); ctx.lineTo(b, y); ctx.lineTo(b, y - 5); ctx.stroke(); }
  function lab(ctx, s, x, y, c, al) {
    ctx.textAlign = al; const tw = ctx.measureText(s).width, bx = al === 'right' ? x - tw : al === 'center' ? x - tw / 2 : x;
    ctx.fillStyle = 'rgba(10,16,26,0.75)'; ctx.fillRect(bx - 3, y - 9, tw + 6, 18); ctx.fillStyle = c; ctx.fillText(s, x, y); ctx.textAlign = 'left';
  }
  return { STEPS, draw, advance, dragTo, reset: S => { ensure(S); reset(S); }, info: () => ({ pos, n: hist.length, ones: ones.size, rd }) };
})();
