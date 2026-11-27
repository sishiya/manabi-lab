// CDの虹色のしくみ — 断面の波（溝をまたぐ向きに切った断面で、溝から返る波を足し合わせる。ホイヘンス–フレネル）
// 5つの段で1つずつ見せる: ①溝1本 ②溝2本 ③たくさんの溝 ④本物の溝の形 ⑤色を変えると。
// ①〜③と⑤は溝1本を「小さな波の出どころ1つ」として描く（※ 簡単にした形。⑤は波長を動かすので速いほう）。④はピットの幅・深さから計算した反射。
// 場（複素数）は1回だけ計算し、毎コマは位相を回すだけ（e^{-iωt}）。波の速さは ※ 演出（本物の約 10^15 倍ゆっくり）。
'use strict';
window.Section = (() => {
  const O = window.Optics;
  let field = null, key = '';
  let GW = 300, GH = 240;             // 計算の格子（波長の 1/3 より細かく）
  const VIEW_W = 26; let VIEW_H = 20; // 見せる範囲（µm。高さは画面の縦横の比から。角度がゆがまないように）
  const SPOT = 4.5;                   // 光を当てる広さ（ガウスの半径 µm。溝 数本ぶん）
  const STEPS = [
    { t: '溝1本から', c: '光が溝1本に当たると、返る波は水面の波紋のように、円く広がります。' },
    { t: '溝2本から', c: '2本の溝からの波が重なると、山と山がそろう向き（点線）だけ強くなり、ほかの向きは打ち消し合います。' },
    { t: 'たくさんの溝から', c: '溝が多いほど、強め合う向きは細い筋になります。この筋が回折の光（0次・1次・2次…）です。' },
    { t: '本物の溝の形で', c: '黄の筋は円盤の外へ出て、灰の筋は板の中にとじこめられます。目に届く1本（●目へ）の色が、その点の色に見えます。' },
    { t: '色を変えると', c: '波長が長い（赤い）光ほど、1次より上の筋は大きく曲がります（0次は変わりません）。だから白い光は、向きごとの色＝虹に分かれます。' },
  ];

  // mode: 0〜2 = 溝ごとに小さな波の出どころ1つ（1本・2本・たくさん）、3 = ピットの形から
  function compute(disc, nm, sinIair, mode) {
    const lam = nm / 1000, n = disc.n, k = 2 * Math.PI * n / lam;  // 板の中の波数（波長は 1/n に縮む）
    const sinIn = sinIair / n;                                      // 板の中の入射角（面に沿った成分は保たれる）
    const src = [];
    if (mode <= 2) {
      const xs = mode === 0 ? [0] : mode === 1 ? [-disc.d / 2, disc.d / 2] : [];
      if (mode === 2) for (let j = -Math.ceil(SPOT * 2.6 / disc.d); j <= Math.ceil(SPOT * 2.6 / disc.d); j++) xs.push(j * disc.d);
      for (const x of xs) {
        const ph = k * sinIn * x, wgt = mode === 2 ? Math.exp(-Math.pow(x / SPOT, 2)) : 1;
        src.push([x, Math.cos(ph) * wgt, Math.sin(ph) * wgt]);
      }
    } else {
      const phiPit = -4 * Math.PI * n * disc.h / lam, p = 0.5; // ピットは読む側からは出っぱり（強さは符号によらない）
      const per = 10, NP = Math.ceil(SPOT * 2.6 / disc.d);
      for (let j = -NP * per; j <= NP * per; j++) {
        const x = j * disc.d / per, u = ((x / disc.d) % 1 + 1.5) % 1 - 0.5;
        const inPit = Math.abs(u * disc.d) < disc.w / 2;
        let ar = 1, ai = 0; if (inPit) { ar = 1 + p * (Math.cos(phiPit) - 1); ai = p * Math.sin(phiPit); } // トラックに沿って平均した反射
        const ph = k * sinIn * x, c = Math.cos(ph), s = Math.sin(ph), wgt = Math.exp(-Math.pow(x / SPOT, 2));
        src.push([x, (ar * c - ai * s) * wgt, (ar * s + ai * c) * wgt]);
      }
    }
    const re = new Float32Array(GW * GH), im = new Float32Array(GW * GH); let mx = 0;
    for (let gy = 0; gy < GH; gy++) {
      const y = (GH - gy) / GH * VIEW_H + 0.08;
      for (let gx = 0; gx < GW; gx++) {
        const x = (gx / (GW - 1) - 0.5) * VIEW_W; let R = 0, I = 0;
        for (const [sx, sr, si] of src) {
          const dx = x - sx, r = Math.sqrt(dx * dx + y * y), ph = k * r, a = (mode <= 1 ? 1 : y / r) / Math.sqrt(r); // 2次元の波は 1/√r で弱まる
          const c = Math.cos(ph), s = Math.sin(ph); R += a * (sr * c - si * s); I += a * (sr * s + si * c);
        }
        re[gy * GW + gx] = R; im[gy * GW + gx] = I;
        if (gy < GH * 0.85) mx = Math.max(mx, Math.hypot(R, I)); // 出どころのすぐそば（とがる所）は明るさの基準にしない
      }
    }
    // 強め合う向き（次数）: 板の中で sinθm = sinIn + mλ/(n d)。空気に出るのは |sinIair + mλ/d| < 1
    const ord = [];
    for (let m = -4; m <= 4; m++) {
      const sAir = sinIair + m * lam / disc.d, sIn = sAir / n;
      if (Math.abs(sIn) >= 1) continue;
      ord.push({ m, sIn, out: Math.abs(sAir) < 1, sAir });
    }
    return { re, im, mx, ord, sinIn, nm, xs: src.length < 40 ? src.map(q => q[0]) : null };
  }

  function draw(ctx, w, h, S, t) {
    const disc = O.DISCS[S.disc], nm = S.secNm, sinI = S.secSinI, step = S.secStep, mode = Math.min(3, step);
    const cm = step === 4 ? 2 : mode; // 計算の形（5段目は波長を動かすので、速い「溝1本＝出どころ1つ」で）
    const top = 30, bot = h - 40, vh = Math.max(4, Math.min(40, VIEW_W * (bot - top) / w));
    const k = [disc.id, nm.toFixed(1), sinI.toFixed(3), vh.toFixed(1), cm].join('/');
    if (k !== key) { key = k; VIEW_H = vh; GW = 300; GH = Math.max(60, Math.round(GW * vh / VIEW_W)); field = compute(disc, nm, sinI, cm); }
    ctx.clearRect(0, 0, w, h);
    const c = O.cmf(nm), rgb = O.xyz2rgb(c[0], c[1], c[2]), mn = Math.min(0, ...rgb), mx = Math.max(...rgb.map(v => v - mn));
    const col = rgb.map(v => Math.pow(Math.max(0, (v - mn) / mx), 1 / 2.2));
    // 波: 明るい所＝波の山、暗い所＝波の谷。時間で位相を回すと、波が進んで見える
    const img = ctx.createImageData(GW, GH), d = img.data, om = 2 * Math.PI * t / 1.6, cs = Math.cos(om), sn = Math.sin(om);
    for (let i = 0; i < GW * GH; i++) {
      const v = (field.re[i] * cs + field.im[i] * sn) / field.mx;
      const b = Math.min(1.4, Math.max(0, v) * 1.6);
      d[i * 4] = 255 * Math.min(1, 0.06 + col[0] * b); d[i * 4 + 1] = 255 * Math.min(1, 0.09 + col[1] * b); d[i * 4 + 2] = 255 * Math.min(1, 0.15 + col[2] * b); d[i * 4 + 3] = 255;
    }
    const tmp = draw.tmp || (draw.tmp = document.createElement('canvas')); tmp.width = GW; tmp.height = GH; tmp.getContext('2d').putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.drawImage(tmp, 0, top, w, bot - top);
    // アルミの面（下の灰色）とピット（読む側の上から見ると出っぱり。高さは本物の比率）
    const pxUm = w / VIEW_W, yS = bot, x0 = w / 2, y0 = yS;
    ctx.fillStyle = '#8a9bb0'; ctx.fillRect(0, yS, w, h - yS);
    if (cm === 3) for (let i = -12; i <= 12; i++) { const xc = x0 + i * disc.d * pxUm; ctx.fillRect(xc - disc.w / 2 * pxUm, yS - Math.max(1.5, disc.h * pxUm), disc.w * pxUm, Math.max(1.5, disc.h * pxUm)); }
    ctx.font = '12px "Zen Kaku Gothic New", sans-serif'; ctx.textBaseline = 'middle';
    // 溝の目印（①〜③: 波の出どころ）
    if (field.xs && mode < 3) { ctx.fillStyle = '#ffffff'; for (const sx of field.xs) { ctx.beginPath(); ctx.arc(x0 + sx * pxUm, yS - 2, mode === 2 ? 3 : 5, 0, 7); ctx.fill(); } }
    if (mode === 1) { // 2本の溝の間かく d
      const a = x0 - disc.d / 2 * pxUm, b = x0 + disc.d / 2 * pxUm; ctx.strokeStyle = '#ffc95a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(a, yS + 14); ctx.lineTo(b, yS + 14); ctx.stroke();
      lab(ctx, 'd = ' + disc.d + ' µm', x0, yS + 27, '#ffc95a', 'center');
    }
    // 入ってくる光
    const reach = (sx, cy) => Math.min(sx > 0 ? (w - 8 - x0) / sx : sx < 0 ? (x0 - 8) / -sx : 1e9, (y0 - top - 8) / cy);
    const ci = Math.sqrt(1 - field.sinIn * field.sinIn), Li = reach(-field.sinIn, ci);
    ctx.setLineDash([5, 5]); ctx.strokeStyle = '#ffffff99'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x0 - field.sinIn * Li, y0 - ci * Li); ctx.lineTo(x0, y0); ctx.stroke(); ctx.setLineDash([]);
    arrow(ctx, x0 - field.sinIn * Li, y0 - ci * Li, x0 - field.sinIn * Li * 0.8, y0 - ci * Li * 0.8, '#ffffff', 2);
    lab(ctx, '入る光', x0 - field.sinIn * Li * 0.8 + 6, y0 - ci * Li * 0.8, '#ffffff', 'left');
    // 強め合う向き（②から）。②は点線だけ、③は次数の名前、④⑤は外へ出る／とじこめ・目へ
    if (mode >= 1) for (const o of field.ord) {
      const cm = Math.sqrt(1 - o.sIn * o.sIn), L = reach(o.sIn, cm), ex = x0 + o.sIn * L, ey = y0 - cm * L;
      const colA = mode < 3 ? '#e8f0f4' : o.out ? '#ffc95a' : '#7d8ea3';
      ctx.setLineDash([3, 6]); ctx.strokeStyle = colA + 'aa'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]);
      if (mode === 1) continue;
      arrow(ctx, x0 + o.sIn * L * 0.82, y0 - cm * L * 0.82, ex, ey, colA, 2);
      const name = o.m === 0 ? '0次' : (o.m > 0 ? '+' : '−') + Math.abs(o.m) + '次';
      if (mode === 3 && S.secEye != null && o.out && Math.abs(o.sAir - S.secEye) < 0.06) { ctx.fillStyle = '#ffc95a'; ctx.beginPath(); ctx.arc(ex, ey, 6, 0, 7); ctx.fill(); lab(ctx, '●目へ', ex + (o.sIn >= 0 ? -8 : 8), ey + 26, '#ffc95a', o.sIn < 0 ? 'left' : 'right'); }
      lab(ctx, name + (mode === 3 && !o.out ? ' とじこめ' : ''), ex + (o.sIn >= 0 ? -8 : 8), ey + 10, colA, o.sIn < 0 ? 'left' : 'right');
    }
    // 見出しと凡例
    lab(ctx, `${step + 1}/5 ${STEPS[step].t}　${Math.round(nm)} nm の光`, 8, 14, '#e8f0f4', 'left');
    lab(ctx, '明るい縞＝波の山　下の灰色＝アルミの面', 8, h - 12, '#e8f0f4', 'left');
    const bar = 2 * pxUm; ctx.strokeStyle = '#e8f0f4'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(w - bar - 14, h - 12); ctx.lineTo(w - 14, h - 12); ctx.stroke(); lab(ctx, '2 µm', w - bar / 2 - 14, h - 26, '#e8f0f4', 'center');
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
  return { draw, compute, STEPS };
})();
