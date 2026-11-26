// CDの虹色のしくみ — 断面の波（溝をまたぐ向きに切った断面で、溝1本ずつから返る波を足し合わせる。ホイヘンス–フレネル）
// 場（複素数）は1回だけ計算し、毎コマは位相を回すだけ（e^{-iωt}）。波の速さは ※ 演出（本物の約 10^15 倍ゆっくり）。
'use strict';
window.Section = (() => {
  const O = window.Optics;
  let field = null, key = '', cw = 0, ch = 0;
  let GW = 300, GH = 240;           // 計算の格子（波長の 1/3 より細かく）
  const VIEW_W = 26; let VIEW_H = 20; // 見せる範囲（µm。高さは画面の縦横の比から。角度がゆがまないように）
  const SPOT = 4.5;                 // 光を当てる広さ（ガウスの半径 µm。溝 数本ぶん。ここから各次数が扇形に分かれて出ていく）
  // sinI: 板の中での入射の向き（断面に沿った成分、sin。左→右が +）、nm: 波長、disc
  function compute(disc, nm, sinIair) {
    const lam = nm / 1000, n = disc.n, k = 2 * Math.PI * n / lam;  // 板の中の波数
    const sinIn = sinIair / n;                                      // 板の中の入射角（面に沿った成分は保たれる）
    const phiPit = -4 * Math.PI * n * disc.h / lam, p = 0.5; // 出っぱりなので道のりが短い（強さは符号によらない）
    // 面の上の小さな波の出どころ: 1周期に 12 個、±40 周期。光の当たる広さはガウス（はしの影響を減らす）
    const per = 10, NP = Math.ceil(SPOT * 2.6 / disc.d), src = [];
    for (let j = -NP * per; j <= NP * per; j++) {
      const x = j * disc.d / per, u = ((x / disc.d) % 1 + 1.5) % 1 - 0.5;  // 溝の中心からのずれ（周期の割合）
      const inPit = Math.abs(u * disc.d) < disc.w / 2;
      // トラックに沿って平均した反射（割合 p がピット）: 1 + p(e^{iφ}−1)
      let ar = 1, ai = 0; if (inPit) { ar = 1 + p * (Math.cos(phiPit) - 1); ai = p * Math.sin(phiPit); }
      const ph = k * sinIn * x, c = Math.cos(ph), s = Math.sin(ph), wgt = Math.exp(-Math.pow(x / SPOT, 2));
      src.push([x, (ar * c - ai * s) * wgt, (ar * s + ai * c) * wgt]);
    }
    const re = new Float32Array(GW * GH), im = new Float32Array(GW * GH); let mx = 0;
    for (let gy = 0; gy < GH; gy++) {
      const y = (GH - gy) / GH * VIEW_H + 0.08;
      for (let gx = 0; gx < GW; gx++) {
        const x = (gx / (GW - 1) - 0.5) * VIEW_W; let R = 0, I = 0;
        for (const [sx, sr, si] of src) {
          const dx = x - sx, r = Math.sqrt(dx * dx + y * y), ph = k * r, a = (y / r) / Math.sqrt(r); // 傾きの係数 cos と 2次元の 1/√r
          const c = Math.cos(ph), s = Math.sin(ph); R += a * (sr * c - si * s); I += a * (sr * s + si * c);
        }
        re[gy * GW + gx] = R; im[gy * GW + gx] = I; mx = Math.max(mx, Math.hypot(R, I));
      }
    }
    // 強め合う向き（次数）: 板の中で sinθm = sinIn + mλ/(n d)。空気に出るのは |sinIair + mλ/d| < 1
    const ord = [];
    for (let m = -4; m <= 4; m++) {
      const sAir = sinIair + m * lam / disc.d, sIn = sAir / n;
      if (Math.abs(sIn) >= 1) continue;
      const eta = m === 0 ? O.orders(disc, nm).eta[0] : O.orders(disc, nm).eta[Math.abs(m)] ?? 0;
      ord.push({ m, sIn, out: Math.abs(sAir) < 1, sAir, eta });
    }
    return { re, im, mx, ord, sinIn, nm };
  }
  function draw(ctx, w, h, S, t) {
    const disc = O.DISCS[S.disc], nm = S.secNm, sinI = S.secSinI;
    const top = 54, bot = h - 46, vh = Math.max(4, Math.min(40, VIEW_W * (bot - top) / w));
    const k = disc.id + nm.toFixed(1) + sinI.toFixed(3) + vh.toFixed(1);
    if (k !== key) { key = k; VIEW_H = vh; GW = 300; GH = Math.max(60, Math.round(GW * vh / VIEW_W)); field = compute(disc, nm, sinI); }
    ctx.clearRect(0, 0, w, h);
    const c = O.cmf(nm), rgb = O.xyz2rgb(c[0], c[1], c[2]), mn = Math.min(0, ...rgb), mx = Math.max(...rgb.map(v => v - mn));
    const col = rgb.map(v => Math.pow(Math.max(0, (v - mn) / mx), 1 / 2.2));
    // 図の場所（上 8 割が波、下にアルミの面）
    const img = ctx.createImageData(GW, GH), d = img.data, om = 2 * Math.PI * t / 1.6, cs = Math.cos(om), sn = Math.sin(om);
    for (let i = 0; i < GW * GH; i++) {
      const v = (field.re[i] * cs + field.im[i] * sn) / field.mx; // 実部（時間で回す）
      const b = Math.max(0, v) * 1.6, dk = Math.max(0, -v) * 0.35;
      d[i * 4] = 255 * Math.min(1, 0.07 + col[0] * b - dk * 0.05); d[i * 4 + 1] = 255 * Math.min(1, 0.10 + col[1] * b - dk * 0.05); d[i * 4 + 2] = 255 * Math.min(1, 0.16 + col[2] * b - dk * 0.05); d[i * 4 + 3] = 255;
    }
    const tmp = draw.tmp || (draw.tmp = document.createElement('canvas')); tmp.width = GW; tmp.height = GH; tmp.getContext('2d').putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.drawImage(tmp, 0, top, w, bot - top);
    // アルミの面とピット（深さは本物の比率）
    const pxUm = w / VIEW_W, yS = bot;
    ctx.fillStyle = '#8a9bb0';
    ctx.fillRect(0, yS, w, h - yS);
    // ピットは、読む側（上）から見ると出っぱり（アルミが h だけ近い）。深さは本物の比率
    for (let i = -12; i <= 12; i++) { const xc = w / 2 + i * disc.d * pxUm; ctx.fillRect(xc - disc.w / 2 * pxUm, yS - Math.max(1.5, disc.h * pxUm), disc.w * pxUm, Math.max(1.5, disc.h * pxUm)); }
    // 入ってくる光（矢印）と、強め合う向き
    ctx.font = '12px "Zen Kaku Gothic New", sans-serif'; ctx.textBaseline = 'middle';
    const x0 = w / 2, y0 = yS;
    // 点から、向き (sx, −cy) に、絵のふちまでの長さ
    const reach = (sx, cy) => Math.min(sx > 0 ? (w - 8 - x0) / sx : sx < 0 ? (x0 - 8) / -sx : 1e9, (y0 - top - 8) / cy);
    const ci = Math.sqrt(1 - field.sinIn * field.sinIn), Li = reach(-field.sinIn, ci);
    ctx.setLineDash([5, 5]); ctx.strokeStyle = '#ffffff99'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x0 - field.sinIn * Li, y0 - ci * Li); ctx.lineTo(x0, y0); ctx.stroke(); ctx.setLineDash([]);
    arrow(ctx, x0 - field.sinIn * Li, y0 - ci * Li, x0 - field.sinIn * Li * 0.8, y0 - ci * Li * 0.8, '#ffffff', 2);
    lab(ctx, '入る光', x0 - field.sinIn * Li * 0.8 + 6, y0 - ci * Li * 0.8, '#ffffff', 'left');
    for (const o of field.ord) {
      const cm = Math.sqrt(1 - o.sIn * o.sIn), L = reach(o.sIn, cm), ex = x0 + o.sIn * L, ey = y0 - cm * L;
      const colA = o.out ? '#ffc95a' : '#7d8ea3';
      ctx.setLineDash([3, 6]); ctx.strokeStyle = colA + 'aa'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]);
      arrow(ctx, x0 + o.sIn * L * 0.82, y0 - cm * L * 0.82, ex, ey, colA, 2);
      if (S.secEye != null && o.out && Math.abs(o.sAir - S.secEye) < 0.06) { ctx.fillStyle = '#ffc95a'; ctx.beginPath(); ctx.arc(ex, ey, 6, 0, 7); ctx.fill(); lab(ctx, '目へ', ex + (o.sIn >= 0 ? -8 : 8), ey + 26, '#ffc95a', o.sIn < 0 ? 'left' : 'right'); }
      lab(ctx, (o.m === 0 ? '0次' : (o.m > 0 ? '+' : '−') + Math.abs(o.m) + '次') + (o.out ? '' : ' とじこめ'), ex + (o.sIn >= 0 ? -8 : 8), ey + 10, colA, o.sIn < 0 ? 'left' : 'right');
    }
    lab(ctx, '※ 断面の模式図・波は演出（約10¹⁵倍ゆっくり）', 8, 14, '#e8f0f4', 'left');
    lab(ctx, `${Math.round(nm)} nm の光・溝の間かく ${disc.d} µm・板の中（屈折率 ${disc.n}）`, 8, h - 32, '#e8f0f4', 'left');
    lab(ctx, '黄＝外へ出る向き　灰＝板の中にとじこめられる向き', 8, h - 14, '#ffc95a', 'left');
    // ものさし
    const bar = 2 * pxUm; ctx.strokeStyle = '#e8f0f4'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(w - bar - 14, h - 14); ctx.lineTo(w - 14, h - 14); ctx.stroke(); lab(ctx, '2 µm', w - bar / 2 - 14, h - 28, '#e8f0f4', 'center');
    return field;
  }
  function arrow(ctx, x1, y1, x2, y2, c, lw) {
    ctx.strokeStyle = c; ctx.fillStyle = c; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    const a = Math.atan2(y2 - y1, x2 - x1); ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x2 - 9 * Math.cos(a - 0.4), y2 - 9 * Math.sin(a - 0.4)); ctx.lineTo(x2 - 9 * Math.cos(a + 0.4), y2 - 9 * Math.sin(a + 0.4)); ctx.fill();
  }
  function lab(ctx, s, x, y, c, al) {
    ctx.textAlign = al; const tw = ctx.measureText(s).width, bx = al === 'right' ? x - tw : al === 'center' ? x - tw / 2 : x;
    ctx.fillStyle = 'rgba(10,16,26,0.75)'; ctx.fillRect(bx - 3, y - 9, tw + 6, 18); ctx.fillStyle = c; ctx.fillText(s, x, y); ctx.textAlign = 'left';
  }
  return { draw, compute };
})();
