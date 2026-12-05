// 月を入れかえたら — 段階B の絵: 太陽を入れかえた空（星は高さ 16°、夕方に近い午後）と、上から見た図
'use strict';
// 空の昼の色: 明るさ（輝度）は「月を入れかえる」の昼の空（上 58,108,170／地平線 150,186,214）にそろえ、
//   色あいだけをスペクトルの計算から変える。画面に出せないほど濃い色は、同じ明るさのまま白へうすめる
const linC = c => c.map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
const lumL = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const Y_TOP = lumL(linC([58, 108, 170])), Y_LOW = lumL(linC([150, 186, 214]));
function skyCol(c, Y) {
  const k = Y / Math.max(lumL(c), 1e-9);
  let v = c.map(x => x * k);
  const mx = Math.max(...v);
  if (mx > 1) { const f = (1 - Y) / (mx - Y); v = v.map(x => Y + (x - Y) * f); }
  return v.map(encS);
}
const toS = (c, k) => c.map(v => encS(v * k));

function drawStarScene(g, w, h, st) {
  const { s, o, fov } = st;
  const ppd = w / fov, hy0 = Math.round(h * 0.8), up = Math.max(0, h * 0.42 - (hy0 - ALT * ppd)), hy = hy0 + up, sky = Math.min(hy, h);
  if (o.inside) { drawInsideStar(g, w, h, o.diskRGB); return; }
  // 地面の明るさ = いまの太陽が高さ 16° のときのルクス × 目に見える光の比 ＋ 星あかり
  const lx = sunLux(ALT) * o.vis + STARLIGHT_LUX;
  st.lux = lx;
  const t = Math.max(0, Math.min(1, (Math.log10(Math.max(lx, 1e-4)) + 1) / 5));
  const dayTop = s.T > 0 ? skyCol(o.skyRGB, Y_TOP) : [58, 108, 170], dayLow = s.T > 0 ? skyCol(o.horRGB, Y_LOW) : [150, 186, 214];
  const top = mix([6, 9, 20], dayTop, t), low = mix([16, 24, 44], dayLow, t);
  const gr = g.createLinearGradient(0, 0, 0, Math.max(hy, 1)); gr.addColorStop(0, rgb(top)); gr.addColorStop(1, rgb(low));
  g.fillStyle = gr; g.fillRect(0, 0, w, sky);
  // 星空（空が明るくなると見えなくなる）
  const sa = Math.max(0, 1 - t * 2.2);
  if (sa > 0) for (const [x, y, r, tw] of STARS) { g.globalAlpha = sa * (0.35 + 0.65 * tw); g.fillStyle = '#e8eef8'; g.fillRect(x * w, y * sky, r, r); }
  g.globalAlpha = 1;
  const cx = w * (fov < 20 ? 0.5 : 0.4), cy = hy - ALT * ppd, R = (o.ang / 2) * ppd;
  if (!s.bh) drawStarDisk(g, cx, cy, R, o);
  if (hy < h - 2) {
    const paths = s.bh || o.vis < 1e-6 ? [] : [{ x: cx, bw: Math.max(10, Math.min(R * 2, w * 0.5)), a: Math.min(0.85, 0.25 + 0.6 * t), col: rgbS(o.diskRGB) }];
    drawShore(g, w, h, hy, up, t, paths, mix([8, 13, 26], dayTop, 0.55), [40, 52, 64]);
  }
}

// 星の円盤（縁が暗い: 太陽で中心の約 4 割まで。目安）と、まぶしさのにじみ
function drawStarDisk(g, x, y, r, o) {
  const c = o.diskRGB, k = Math.max(0, Math.min(1, (Math.log10(Math.max(o.vis, 1e-9)) + 5) / 5));   // にじみの強さ（目に見える光で）
  const rr = Math.max(r, 1.5) * (1 + 10 * k) + 40 * k;
  if (k > 0) {
    const gg = g.createRadialGradient(x, y, Math.max(r, 1.5), x, y, rr);
    gg.addColorStop(0, `rgba(${toS(c, 1).join(',')},${0.85 * k})`); gg.addColorStop(0.25, `rgba(${toS(c, 1).join(',')},${0.3 * k})`); gg.addColorStop(1, `rgba(${toS(c, 1).join(',')},0)`);
    g.fillStyle = gg; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill();
  }
  if (r < 1.5) { g.fillStyle = rgbS(c); g.beginPath(); g.arc(x, y, 1.5, 0, 7); g.fill(); return; }
  const dg = g.createRadialGradient(x, y, 0, x, y, r);
  dg.addColorStop(0, rgbS(c, 1)); dg.addColorStop(0.7, rgbS(c, 0.85)); dg.addColorStop(1, rgbS(c, 0.42));
  g.fillStyle = dg; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
}

function drawInsideStar(g, w, h, c) {
  const gr = g.createRadialGradient(w / 2, h * 0.3, 10, w / 2, h / 2, Math.max(w, h));
  gr.addColorStop(0, rgbS(c, 1)); gr.addColorStop(0.5, rgbS(c, 0.75)); gr.addColorStop(1, rgbS(c, 0.45));
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}

// 上から見た図（星と地球の軌道を同じ縮尺で）
function drawStarSide(g, w, h, s, o) {
  const W = Math.min(220, Math.max(150, w * 0.3)), H = Math.min(120, Math.max(100, h * 0.4)), x0 = w - W - 8, y0 = 8;
  if (W < 60 || H < 40) return;
  g.save();
  g.fillStyle = 'rgba(8,12,24,.78)'; g.strokeStyle = 'rgba(160,185,210,.4)'; g.lineWidth = 1;
  g.beginPath(); if (g.roundRect) g.roundRect(x0, y0, W, H, 6); else g.rect(x0, y0, W, H); g.fill(); g.stroke();
  g.beginPath(); g.rect(x0, y0, W, H); g.clip();
  g.font = '11px "Zen Kaku Gothic New",sans-serif';
  // 星を左に、地球の軌道は星を中心にした円の右の一部
  const rAu = s.R * RSUN_KM / AU_KM, far = Math.max(o.d, 1, rAu);
  const cx = x0 + 18, cy = y0 + 22 + (H - 22 - 20) / 2, sc = (W - 32) / far;
  const arc = (rad, dash, col) => { g.setLineDash(dash); g.strokeStyle = col; g.beginPath(); g.arc(cx, cy, rad * sc, -0.55, 0.55); g.stroke(); g.setLineDash([]); };
  if (Math.abs(o.d - 1) > 1e-3) arc(1, [3, 3], 'rgba(163,180,191,.6)');   // いまの地球の軌道（1 au）
  arc(o.d, [], 'rgba(90,160,232,.8)');
  g.fillStyle = s.bh ? '#000' : rgbS(o.diskRGB); g.beginPath(); g.arc(cx, cy, Math.max(1.5, rAu * sc), 0, 7); g.fill();
  if (s.bh) { g.strokeStyle = '#a3b4bf'; g.stroke(); }
  g.fillStyle = '#5aa0e8'; g.beginPath(); g.arc(cx + o.d * sc, cy, 2.2, 0, 7); g.fill();
  // 文字は最後に、暗いふちどりで（大きな星の円にかさなっても読めるように）
  const label = (t, x, y) => { g.lineWidth = 3; g.strokeStyle = 'rgba(8,12,24,.9)'; g.strokeText(t, x, y); g.fillStyle = '#a3b4bf'; g.fillText(t, x, y); };
  label('上から（同じ縮尺）', x0 + 8, y0 + 15);
  const dTxt = o.d >= 10 ? Math.round(o.d) + ' au' : o.d >= 1 ? o.d.toFixed(2).replace(/0$/, '') + ' au' : o.d.toFixed(3) + ' au';
  label(o.inside ? '地球の軌道は星の中' : '地球まで ' + dTxt, x0 + 8, y0 + H - 6);
  if (Math.abs(o.d - 1) > 1e-3) { g.textAlign = 'right'; label('点線＝いまの 1 au', x0 + W - 6, y0 + H - 6); g.textAlign = 'left'; }
  g.restore();
}
