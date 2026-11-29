// 月を入れかえたら — 絵（夜の海辺・星・横から見た図）。押したときだけ描く
'use strict';
const ALT = 16;   // 星の高さ（度）

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgb = c => `rgb(${c[0]},${c[1]},${c[2]})`;
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
// 星の並び（毎回同じ）
const STARS = (() => { let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; return Array.from({ length: 160 }, () => [r(), r() * 0.95, 0.4 + r() * 1.1, r()]); })();

function drawScene(g, w, h, st) {
  const { b, c, ph, fov } = st;
  // 星が画面の上に出るとき（望遠）は、カメラを星のほうへ上げる。水平線は下へ（画面の外へ出ることもある）
  const ppd = w / fov, hy0 = Math.round(h * 0.8), up = Math.max(0, h * 0.42 - (hy0 - ALT * ppd)), hy = hy0 + up, sky = Math.min(hy, h);
  // 地面の明るさ → 空の明るさ（0.1 ルクスで夜、1 万ルクスで昼の色）
  const lx = b.star ? 1e6 : c.luxFull * ph.k;
  const t = Math.max(0, Math.min(1, (Math.log10(Math.max(lx, 1e-4)) + 1) / 5));
  const top = mix([6, 9, 20], [58, 108, 170], t), low = mix([16, 24, 44], [150, 186, 214], t);
  if (c.inside) { drawInside(g, w, h); return; }
  let gr = g.createLinearGradient(0, 0, 0, Math.max(hy, 1)); gr.addColorStop(0, rgb(top)); gr.addColorStop(1, rgb(low));
  g.fillStyle = gr; g.fillRect(0, 0, w, sky);
  // 星（空が明るくなると見えなくなる）
  const sa = Math.max(0, 1 - t * 2.2);
  if (sa > 0) for (const [x, y, r, tw] of STARS) { g.globalAlpha = sa * (0.35 + 0.65 * tw); g.fillStyle = '#e8eef8'; g.fillRect(x * w, y * sky, r, r); }
  g.globalAlpha = 1;
  const cx = w * (fov < 20 ? 0.5 : 0.4), cy = hy - ALT * ppd, R = (c.ang / 2) * ppd;
  // 光の当たらない側の色: その高さの空の色（空気は星の手前で光る）＋地球の光でほんの少し
  const sk = mix(top, low, Math.max(0, Math.min(1, cy / Math.max(hy, 1))));
  st.night = rgb(sk.map(v => Math.min(255, v + 5)));
  if (hy >= h - 2) { drawBody(g, cx, cy, R, b, c, ph, t, st.night); return; }   // 水平線が見えない
  // 海
  const sea = mix([8, 13, 26], [46, 84, 120], t);
  g.fillStyle = rgb(sea); g.fillRect(0, hy, w, h - hy);
  // 海に映る光の道
  if (t > 0.02 || c.bright * ph.k > 0.3) {
    const a = Math.min(0.7, 0.15 + t), bw = Math.max(6, R * 1.2);
    for (let y = hy + 2; y < h; y += 3) {
      const q = (y - hy) / (h - hy), ww = bw * (0.6 + q * 1.6) * (0.7 + 0.3 * Math.sin(y * 1.7));
      g.globalAlpha = a * (1 - q * 0.5); g.fillStyle = '#f2ead0'; g.fillRect(cx - ww / 2, y, ww, 1);
    }
    g.globalAlpha = 1;
  }
  // 水平線・岬と灯台・浜と人（大きさの目安）
  g.strokeStyle = 'rgba(200,215,230,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, hy + .5); g.lineTo(w, hy + .5); g.stroke();
  const land = mix([10, 14, 24], [40, 52, 64], t);
  g.fillStyle = rgb(land);
  g.beginPath(); g.moveTo(w * 0.72, hy); g.quadraticCurveTo(w * 0.84, hy - 10, w, hy - 16); g.lineTo(w, hy); g.fill();
  const lx0 = w * 0.9; g.fillRect(lx0 - 2, hy - 30, 4, 18); g.fillStyle = '#ffe9a8'; g.fillRect(lx0 - 2, hy - 33, 4, 3);
  g.fillStyle = rgb(land);
  if (up < 1) {
  g.beginPath(); g.moveTo(0, h); g.lineTo(0, h - h * 0.1); g.quadraticCurveTo(w * 0.3, h - h * 0.16, w * 0.55, h - h * 0.07); g.lineTo(w * 0.55, h); g.fill();
  const px = w * 0.16, py = h - h * 0.125; g.fillRect(px - 2.5, py - 20, 5, 14); g.beginPath(); g.arc(px, py - 24, 3.5, 0, 7); g.fill(); g.fillRect(px - 2.5, py - 7, 2, 8); g.fillRect(px + .5, py - 7, 2, 8);
  }
  // 星（入れかえた相手）
  drawBody(g, cx, cy, R, b, c, ph, t, st.night);
}

function drawInside(g, w, h) {
  const gr = g.createRadialGradient(w / 2, h * 0.3, 10, w / 2, h / 2, Math.max(w, h));
  gr.addColorStop(0, '#fffdf2'); gr.addColorStop(0.5, '#ffe08a'); gr.addColorStop(1, '#ff9a3c');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}

function halo(g, cx, cy, R, a) {
  const gr = g.createRadialGradient(cx, cy, R * 0.8, cx, cy, R * 2.2 + 8);
  gr.addColorStop(0, `rgba(255,248,225,${a})`); gr.addColorStop(1, 'rgba(255,248,225,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R * 2.2 + 8, 0, 7); g.fill();
}

function drawBody(g, cx, cy, R, b, c, ph, t, night = 'rgb(11,14,25)') {
  const L = b.look;
  const tilt = Math.sin(20 / DEG);
  if (R < 1.5) {   // 点にしか見えない（光る側の広さだけ明るい。新月では見えない）
    const k = b.star ? 1 : ph.k;
    if (k < 0.01) return;
    halo(g, cx, cy, 1.5, Math.min(0.8, 0.6 * k));
    g.fillStyle = L.base; g.globalAlpha = Math.min(1, 0.15 + k); g.beginPath(); g.arc(cx, cy, 1.5, 0, 7); g.fill(); g.globalAlpha = 1; return;
  }
  const hk = b.star ? 1 : ph.k;
  if (hk > 0.005) halo(g, cx, cy, R, Math.min(0.5, 0.47 * hk * Math.min(1, t * 3 + 0.2)));
  const ring = (back) => {
    if (!b.rings) return;
    g.save(); g.translate(cx, cy); g.rotate(-0.12); g.scale(1, tilt);
    for (const [r1, r2, a] of b.rings) {
      const p1 = Math.atan(r1 / D_MOON) * DEG * (R / (c.ang / 2)) , p2 = Math.atan(r2 / D_MOON) * DEG * (R / (c.ang / 2));
      g.strokeStyle = `rgba(226,212,170,${a * (0.35 + 0.65 * ph.k)})`; g.lineWidth = p2 - p1;
      g.beginPath(); g.arc(0, 0, (p1 + p2) / 2, back ? Math.PI : 0, back ? 2 * Math.PI : Math.PI); g.stroke();
    }
    g.restore();
  };
  ring(true);
  g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip();
  g.fillStyle = L.base; g.fillRect(cx - R, cy - R, 2 * R, 2 * R);
  pattern(g, cx, cy, R, L);
  // 縁が暗い
  const lg = g.createRadialGradient(cx, cy, R * 0.55, cx, cy, R); lg.addColorStop(0, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(0,0,0,.35)');
  g.fillStyle = lg; g.fillRect(cx - R, cy - R, 2 * R, 2 * R);
  // かげ（満ち欠け）: 円から光の当たる形を抜く
  if (!b.star) {
    const s = ph.waxing ? 1 : -1, tx = -Math.cos(ph.a), n = 48;
    g.beginPath(); g.arc(cx, cy, R + 1, 0, 7);
    for (let i = 0; i <= n; i++) { const f = -Math.PI / 2 + Math.PI * i / n; const x = cx + s * R * Math.cos(f), y = cy + R * Math.sin(f); i ? g.lineTo(x, y) : g.moveTo(x, y); }
    for (let i = 0; i <= n; i++) { const f = Math.PI / 2 - Math.PI * i / n; g.lineTo(cx + s * R * tx * Math.cos(f), cy + R * Math.sin(f)); }
    g.closePath(); g.fillStyle = night; g.fill('evenodd');   // 光の当たらない側は模様も見えない（すき間なくぬる）
  }
  g.restore();
  ring(false);
}

// 模様（抽象。位置は半径に対する割合）
function pattern(g, cx, cy, R, L) {
  const blob = (x, y, rx, ry, col, a = 1) => { g.globalAlpha = a; g.fillStyle = col; g.beginPath(); g.ellipse(cx + x * R, cy + y * R, rx * R, ry * R, 0, 0, 7); g.fill(); g.globalAlpha = 1; };
  const band = (y, hh, col, a) => { g.globalAlpha = a; g.fillStyle = col; g.fillRect(cx - R, cy + y * R, 2 * R, hh * R); g.globalAlpha = 1; };
  switch (L.kind) {
    case 'maria': blob(-.25, -.3, .28, .22, L.dark, .8); blob(.1, -.05, .22, .3, L.dark, .7); blob(-.35, .25, .18, .14, L.dark, .6); blob(.3, .35, .08, .08, '#e8e5dc', .6); break;
    case 'craters': for (const [x, y, r] of [[-.4, -.3, .1], [.2, -.4, .07], [.3, .1, .12], [-.1, .35, .09], [-.3, .1, .06], [.05, -.05, .05]]) blob(x, y, r, r, L.dark, .6); break;
    case 'mars': blob(0, -.92, .5, .14, '#f3efe8', .9); blob(-.15, .05, .45, .18, L.dark, .6); blob(.3, .35, .2, .1, L.dark, .5); break;
    case 'clouds': band(-.5, .2, L.dark, .35); band(.1, .25, L.dark, .3); break;
    case 'earth': blob(-.3, -.1, .3, .35, L.dark, .9); blob(.35, .25, .2, .25, L.dark, .85); blob(0, -.9, .6, .15, '#f4f6f8', .9); blob(.1, -.35, .4, .06, '#f4f6f8', .7); blob(-.2, .45, .45, .05, '#f4f6f8', .6); break;
    case 'neptune': band(-.45, .12, L.dark, .5); band(.2, .1, '#7fa0ea', .4); blob(-.2, -.1, .12, .07, '#1e2f66', .8); break;
    case 'bands': for (const [y, hh, a] of [[-.6, .12, .35], [-.3, .18, .4], [.05, .1, .3], [.3, .14, .35], [.6, .1, .3]]) band(y, hh, L.dark, a); break;
    case 'jupiter': for (const [y, hh, a] of [[-.7, .1, .4], [-.45, .14, .6], [-.15, .08, .3], [.08, .16, .65], [.4, .1, .45], [.65, .08, .35]]) band(y, hh, L.dark, a); blob(.25, .28, .16, .09, '#b0553a', .85); break;
    case 'sun': break;
  }
}

// 横から見た図（地球と相手と距離を同じ縮尺で）
function drawSide(g, w, h, b, c) {
  const W = Math.min(220, Math.max(150, w * 0.3)), H = Math.min(120, Math.max(100, h * 0.4)), x0 = w - W - 8, y0 = 8;
  if (W < 60 || H < 40) return;
  g.save();
  g.fillStyle = 'rgba(8,12,24,.78)'; g.strokeStyle = 'rgba(160,185,210,.4)'; g.lineWidth = 1;
  g.beginPath(); if (g.roundRect) g.roundRect(x0, y0, W, H, 6); else g.rect(x0, y0, W, H); g.fill(); g.stroke();
  g.beginPath(); g.rect(x0, y0, W, H); g.clip();
  g.fillStyle = '#a3b4bf'; g.font = '11px "Zen Kaku Gothic New",sans-serif'; g.fillText('横から（同じ縮尺）', x0 + 8, y0 + 15);
  // 並び: 上に題、まん中に地球と相手、相手の下に「回る中心」、いちばん下の行に距離と点線の意味
  const span = EARTH.r + D_MOON + Math.min(b.r, D_MOON * 0.6), sc = (W - 24) / span;
  const ey = y0 + 22 + (H - 22 - 26) / 2, ex = x0 + 10 + EARTH.r * sc, bx = ex + D_MOON * sc, bR = Math.max(1.2, b.r * sc);
  if (c.rocheEarth > b.r * 1.05) {   // 地球が砕ける距離（相手のまわり）
    g.setLineDash([3, 3]); g.strokeStyle = 'rgba(255,140,120,.7)'; g.beginPath(); g.arc(bx, ey, c.rocheEarth * sc, 0, 7); g.stroke(); g.setLineDash([]);
    g.fillStyle = 'rgba(255,160,140,.95)'; g.textAlign = 'right'; g.fillText(W < 190 ? '点線＝砕ける距離' : '点線＝地球が砕ける距離', x0 + W - 6, y0 + H - 6); g.textAlign = 'left';
  }
  g.fillStyle = b.star ? '#ffb347' : b.look.base; g.beginPath(); g.arc(bx, ey, bR, 0, 7); g.fill();
  g.fillStyle = '#5aa0e8'; g.beginPath(); g.arc(ex, ey, Math.max(1.5, EARTH.r * sc), 0, 7); g.fill();
  g.fillStyle = '#a3b4bf'; g.fillText(b.star ? '' : '38万 km', x0 + 8, y0 + H - 6);
  const cxB = ex + c.bary * sc;
  g.strokeStyle = '#ffd37a'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(cxB - 4, ey - 4); g.lineTo(cxB + 4, ey + 4); g.moveTo(cxB + 4, ey - 4); g.lineTo(cxB - 4, ey + 4); g.stroke();
  if (!b.star) { g.fillStyle = '#ffd37a'; g.textAlign = 'center'; g.fillText('回る中心', Math.min(Math.max(cxB, x0 + 30), x0 + W - 30), Math.min(ey + Math.max(bR, 4) + 13, y0 + H - 19)); g.textAlign = 'left'; }
  g.restore();
}
