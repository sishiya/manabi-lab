// 月を入れかえたら — 絵（夜の海辺・星・横から見た図）。押したときだけ描く
'use strict';
const ALT = 16;   // 星の高さ（度）

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgb = c => `rgb(${c[0]},${c[1]},${c[2]})`;
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
// 星の並び（毎回同じ）
const STARS = (() => { let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; return Array.from({ length: 160 }, () => [r(), r() * 0.95, 0.4 + r() * 1.1, r()]); })();

// 太陽の位置: 星から、満ち欠けで決まる角度（離角 = 180° − 位相角）だけ、黄道にそって地平線のほうへ。
//   星の位置での黄道の傾きを ECL 度とする（地平線との角度は日本で 32〜78°。その間くらいの目安）。月の軌道の傾き（±5°）は入れない。
//   夕方（満ちていく）は右下、朝（欠けていく）は左下
const ECL = 55 / DEG;
function sunSky(ph) {
  const E = Math.PI - ph.a, s = ph.waxing ? 1 : -1, a0 = ALT / DEG;
  const B = [0, Math.sin(a0), Math.cos(a0)], eu = [0, Math.cos(a0), -Math.sin(a0)];
  const d = [s * Math.cos(ECL), -Math.sin(ECL) * eu[1], -Math.sin(ECL) * eu[2]];
  const S = B.map((v, i) => v * Math.cos(E) + d[i] * Math.sin(E));
  const alt = Math.asin(Math.max(-1, Math.min(1, S[1]))) * DEG, az = Math.atan2(S[0], S[2]) * DEG;
  return { alt, az, lux: sunLux(alt) };
}
// 太陽（と空）による地面の明るさ（晴れ。日の入り約 600 lx、市民薄明の終わり約 3.4 lx、航海薄明の終わり約 0.008 lx。目安）
const SUN_LUX = [[-90, -9], [-18, -3.15], [-12, -2.1], [-6, 0.53], [0, 2.78], [5, 3.6], [10, 4.0], [20, 4.48], [30, 4.74], [60, 5.0], [90, 5.05]];
function sunLux(alt) {
  for (let i = 1; i < SUN_LUX.length; i++) if (alt <= SUN_LUX[i][0]) {
    const [a0, l0] = SUN_LUX[i - 1], [a1, l1] = SUN_LUX[i];
    return Math.pow(10, l0 + (l1 - l0) * (alt - a0) / (a1 - a0));
  }
  return 1.1e5;
}
const STARLIGHT_LUX = 0.001;   // 星あかり・夜空の光。−18° の表の値にもふくまれているので、深い夜では少し二重になる（わずか）

// カメラを上げる量。星の中心が上から 42% より上に出るときに上げる。
// とても横長の景色（スマホの横向き）では 42% だと水平線が外へ出てしまうので、星の円が上の端に入るだけ上げる
function camUp(w, h, ppd, hy0, ang) {
  const top = w / h >= 1.8 ? Math.min(h * 0.42, Math.max(h * 0.15, (ang / 2) * ppd + h * 0.06)) : h * 0.42;
  return Math.max(0, top - (hy0 - ALT * ppd));
}

function drawScene(g, w, h, st) {
  const { b, c, ph, fov } = st;
  // 星が画面の上に出るとき（望遠）は、カメラを星のほうへ上げる。水平線は下へ（画面の外へ出ることもある）
  const ppd = w / fov, hy0 = Math.round(h * 0.8), up = camUp(w, h, ppd, hy0, c.ang), hy = hy0 + up, sky = Math.min(hy, h);
  if (c.inside) { drawInside(g, w, h); return; }
  // 地面の明るさ = 星の光 + 太陽（薄明・昼）+ 星あかり → 空の明るさ（0.1 ルクスで夜、1 万ルクスで昼の色）
  const sun = sunSky(ph);
  const lx = c.luxFull * ph.k + sun.lux + STARLIGHT_LUX;
  st.lux = lx; st.sun = sun;
  const t = Math.max(0, Math.min(1, (Math.log10(Math.max(lx, 1e-4)) + 1) / 5));
  const top = mix([6, 9, 20], [58, 108, 170], t), low = mix([16, 24, 44], [150, 186, 214], t);
  let gr = g.createLinearGradient(0, 0, 0, Math.max(hy, 1)); gr.addColorStop(0, rgb(top)); gr.addColorStop(1, rgb(low));
  g.fillStyle = gr; g.fillRect(0, 0, w, sky);
  const cx = w * (fov < 20 ? 0.5 : 0.4), cy = hy - ALT * ppd, R = (c.ang / 2) * ppd;
  // 夕焼け・朝焼け: 太陽が地平線の近く（−10〜+6°）のとき、太陽の方角の地平線を橙に
  const sx = cx + sun.az * ppd, sy = hy - sun.alt * ppd;
  const glow = Math.max(0, 1 - Math.abs(sun.alt + 2) / 8);
  if (glow > 0) {
    const rr = Math.max(w, h) * 0.9, gg = g.createRadialGradient(sx, Math.max(hy, sy), 0, sx, Math.max(hy, sy), rr);
    gg.addColorStop(0, `rgba(255,150,70,${0.75 * glow})`); gg.addColorStop(0.35, `rgba(240,120,90,${0.3 * glow})`); gg.addColorStop(1, 'rgba(240,120,90,0)');
    g.fillStyle = gg; g.fillRect(0, 0, w, sky);
  }
  // 太陽（地平線より上で、画面の中にあるとき）
  if (sun.alt > -0.3 && sx > -40 && sx < w + 40) drawSun(g, sx, sy, Math.max(1.5, 0.267 * ppd));
  // 光の当たらない側の下地: ここまでの空（夕焼け・太陽のにじみも）をそのまま写す。空気の光は星の手前にあるので、暗い側は空と見分けがつかない
  st.night = skyPattern(g);
  // 星（空が明るくなると見えなくなる）。うしろにあるので、相手の暗い側にかくれる
  const sa = Math.max(0, 1 - t * 2.2);
  if (sa > 0) for (const [x, y, r, tw] of STARS) { g.globalAlpha = sa * (0.35 + 0.65 * tw); g.fillStyle = '#e8eef8'; g.fillRect(x * w, y * sky, r, r); }
  g.globalAlpha = 1;
  if (hy >= h - 2) { drawBody(g, cx, cy, R, b, c, ph, t, st.night); return; }   // 水平線が見えない
  // 海に映る光の道（明るいほうの下に。太陽が出ていれば太陽の下）
  const bodyLux = c.luxFull * ph.k, paths = [];
  if (sun.alt > -0.3) paths.push({ x: sx, bw: Math.max(10, 0.6 * ppd), a: Math.min(0.85, 0.3 + 0.1 * sun.alt), col: sun.alt < 6 ? '#ffd9a0' : '#fff6e0' });
  else if (bodyLux > 0.05 * sun.lux && (t > 0.02 || c.bright * ph.k > 0.3)) paths.push({ x: cx, bw: Math.max(6, R * 1.2), a: Math.min(0.7, 0.15 + t), col: '#f2ead0' });
  drawShore(g, w, h, hy, up, t, paths);
  // 星（入れかえた相手）
  drawBody(g, cx, cy, R, b, c, ph, t, st.night);
}

// 海・光の道・水平線・岬と灯台・浜と人（大きさの目安）。sea: 海の昼の色（空の色に合わせるとき）
function drawShore(g, w, h, hy, up, t, paths, seaDay = [46, 84, 120], landDay = [40, 52, 64]) {
  const sea = mix([8, 13, 26], seaDay, t);
  g.fillStyle = rgb(sea); g.fillRect(0, hy, w, h - hy);
  for (const p of paths) {
    for (let y = hy + 2; y < h; y += 3) {
      const q = (y - hy) / (h - hy), ww = p.bw * (0.6 + q * 1.6) * (0.7 + 0.3 * Math.sin(y * 1.7));
      g.globalAlpha = p.a * (1 - q * 0.5); g.fillStyle = p.col; g.fillRect(p.x - ww / 2, y, ww, 1);
    }
    g.globalAlpha = 1;
  }
  g.strokeStyle = 'rgba(200,215,230,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, hy + .5); g.lineTo(w, hy + .5); g.stroke();
  const land = mix([10, 14, 24], landDay, t);
  g.fillStyle = rgb(land);
  g.beginPath(); g.moveTo(w * 0.72, hy); g.quadraticCurveTo(w * 0.84, hy - 10, w, hy - 16); g.lineTo(w, hy); g.fill();
  const lx0 = w * 0.9; g.fillRect(lx0 - 2, hy - 30, 4, 18); g.fillStyle = '#ffe9a8'; g.fillRect(lx0 - 2, hy - 33, 4, 3);
  g.fillStyle = rgb(land);
  if (up < 1) {
    g.beginPath(); g.moveTo(0, h); g.lineTo(0, h - h * 0.1); g.quadraticCurveTo(w * 0.3, h - h * 0.16, w * 0.55, h - h * 0.07); g.lineTo(w * 0.55, h); g.fill();
    const px = w * 0.16, py = h - h * 0.125; g.fillRect(px - 2.5, py - 20, 5, 14); g.beginPath(); g.arc(px, py - 24, 3.5, 0, 7); g.fill(); g.fillRect(px - 2.5, py - 7, 2, 8); g.fillRect(px + .5, py - 7, 2, 8);
  }
}

// いまの画面（空だけの段階）を写した模様。画面の画素の大きさに合わせる
let SKYC = null;
function skyPattern(g) {
  const cv = g.canvas, dpr = g.getTransform().a;
  SKYC = SKYC || document.createElement('canvas'); SKYC.width = cv.width; SKYC.height = cv.height;
  SKYC.getContext('2d', { willReadFrequently: true }).drawImage(cv, 0, 0);
  const p = g.createPattern(SKYC, 'no-repeat'); p.setTransform(new DOMMatrix([1 / dpr, 0, 0, 1 / dpr, 0, 0]));
  return p;
}

// 空の太陽（まぶしいので、まわりに大きなにじみ）
function drawSun(g, x, y, r) {
  const gg = g.createRadialGradient(x, y, r, x, y, r * 12 + 40);
  gg.addColorStop(0, 'rgba(255,250,232,.9)'); gg.addColorStop(0.25, 'rgba(255,240,200,.35)'); gg.addColorStop(1, 'rgba(255,240,200,0)');
  g.fillStyle = gg; g.beginPath(); g.arc(x, y, r * 12 + 40, 0, 7); g.fill();
  g.fillStyle = '#fffdf4'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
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

function drawBody(g, cx, cy, R, b, c, ph, t, night) {
  const L = b.look;
  const tilt = Math.sin(20 / DEG);
  if (R < 1.5) {   // 点にしか見えない（光る側の広さだけ明るい。新月では見えない）
    const k = b.star ? 1 : ph.k;
    if (k < 0.001) return;
    const v = Math.sqrt(k);   // 目に感じる明るさは、光の強さの平方根くらい（目安）
    halo(g, cx, cy, 1.5, Math.min(0.8, 0.6 * v));
    g.fillStyle = L.base; g.globalAlpha = Math.min(1, 0.15 + v); g.beginPath(); g.arc(cx, cy, 1.5, 0, 7); g.fill(); g.globalAlpha = 1; return;
  }
  // まわりのにじみ（目の中で光が散る）。目に感じる明るさ＝光の強さの平方根くらいで。小さい星ほど目立たせる
  const hk = Math.sqrt(b.star ? 1 : ph.k);
  if (hk > 0.03) halo(g, cx, cy, R, Math.min(0.5, 0.47 * hk * Math.min(1, t * 3 + (R < 6 ? 0.6 : 0.2))));
  const ring = back => drawRings(g, cx, cy, R, b, ph, night, back);
  ring(true);
  // 1) 円ぜんたいを、光の当たらない側の色（空と同じ）でぬる。うしろの星や環をかくす
  g.fillStyle = night; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
  // 2) 表面の光を1点ずつ計算して重ねる
  shadeBody(g, cx, cy, R, b, ph, t);
  ring(false);
}

// 太陽の向き（画面: x 右・y 上・z 見る人のほう）と、環の座標での向き
// 光の当たる側は太陽のほう（夕方は右下、朝は左下。黄道の傾き ECL）を向く
function sunDir(ph) { const s = ph.waxing ? 1 : -1, sa = Math.sin(ph.a); return [s * sa * Math.cos(ECL), -sa * Math.sin(ECL), Math.cos(ph.a)]; }
function ringFrame(ph) {
  const [sx, sy, sz] = sunDir(ph), X = sx, Y = -sy, cr = Math.cos(RING_ROT), sr = Math.sin(RING_ROT);   // 画面（y 下）→ 環の座標（y 上）
  const S = [X * cr + Y * sr, X * sr - Y * cr, sz], n = [0, Math.cos(RING_TILT), Math.sin(RING_TILT)];
  return { S, n, mu0: S[1] * n[1] + S[2] * n[2] };
}

// 表面の明るさ（1点ずつ）。光の当たる向き μ0・見る向き μ から:
//   岩の星（月・水星）: ロンメル＝ゼーリガー 2μ0/(μ0+μ)。満月でも縁まで同じ明るさ。全体が月の実測の満ち欠けになるよう倍率をかける
//   ほかの星（雲・大気）: ランベルト μ0。縁ほど暗く、明暗の境へなだらかに暗くなる
//   土星: 環の影（太陽へ向かう線が環を通ると e^(−τ/μ0) に減る）
// 計算は光の強さのまま（リニア）で行い、画面の色（sRGB）にもどす
let OFF = null;
const SKY_GAIN = 8;   // 表示の都合: 日の当たる面の色が空の色に勝つ速さ
const LIN = Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
const ENC = Array.from({ length: 4096 }, (_, i) => { const c = i / 4095; return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)); });
// 地球照: 地球に照らされた明るさ ÷ 太陽に照らされた明るさ = 地球の幾何アルベド ×（地球の半径/距離）² × 地球の満ち欠け（相手から見て位相角 180° − α）。
//   月で満地球のとき約 1.2×10⁻⁴（約 8,400 分の1。満地球 −17 等と太陽 −26.7 等の差とも合う）。
//   画面の明るさの幅に入らず真っ黒になるので、見た目に近づける表示の都合で ES_GAIN 倍にして描く（物理の値ではない。空が明るいと消える）
const ES_GAIN = 250;
function earthshine(ph, t) { return EARTH.p * Math.pow(EARTH.r / D_MOON, 2) * lambert(Math.PI - ph.a) * ES_GAIN * Math.pow(1 - t, 2); }
function shadeBody(g, cx, cy, R, b, ph, t = 0) {
  const dpr = g.getTransform().a, W = g.canvas.width, H = g.canvas.height;
  const x0 = Math.max(0, Math.floor((cx - R) * dpr)), x1 = Math.min(W, Math.ceil((cx + R) * dpr));
  const y0 = Math.max(0, Math.floor((cy - R) * dpr)), y1 = Math.min(H, Math.ceil((cy + R) * dpr));
  if (x1 <= x0 || y1 <= y0) return;
  const ow = x1 - x0, oh = y1 - y0;
  OFF = OFF || document.createElement('canvas'); OFF.width = ow; OFF.height = oh;
  const o = OFF.getContext('2d', { willReadFrequently: true });
  o.setTransform(dpr, 0, 0, dpr, -x0, -y0);
  o.fillStyle = b.look.base; o.fillRect(cx - R, cy - R, 2 * R, 2 * R);
  pattern(o, cx, cy, R, b.look);
  const img = o.getImageData(0, 0, ow, oh), d = img.data;
  // その場所の空（skyPattern で写したもの）
  const sd = SKYC && SKYC.width === W && SKYC.height === H ? SKYC.getContext('2d', { willReadFrequently: true }).getImageData(x0, y0, ow, oh).data : null;
  const [sx, sy, sz] = b.star ? [0, 0, 1] : sunDir(ph), es = b.star ? 0 : earthshine(ph, t);
  const F = ph.rock ? Math.min(2, ph.k / Math.max(lsDisk(ph.a), 1e-3)) : 1;
  const rf = b.rings ? ringFrame(ph) : null, cr = Math.cos(RING_ROT), sr = Math.sin(RING_ROT);
  const Rd = R * dpr;
  for (let py = 0; py < oh; py++) {
    const Y = ((y0 + py + 0.5) / dpr - cy) / R;
    for (let px = 0; px < ow; px++) {
      const i = (py * ow + px) * 4, X = ((x0 + px + 0.5) / dpr - cx) / R, r2 = X * X + Y * Y;
      const cov = Math.min(1, Math.max(0, (1 - Math.sqrt(r2)) * Rd + 0.5));
      let I = 0, Ie = 0;
      if (cov > 0) {
        const z = Math.sqrt(Math.max(0, 1 - r2)), mu0 = X * sx - Y * sy + z * sz;
        if (b.star) I = 1 - 0.6 * (1 - z);   // 太陽の縁が暗い（目安）
        else if (mu0 > 0 && ph.k > 1e-5) {
          I = ph.rock ? 2 * mu0 / (mu0 + z) * F : mu0;
          if (rf && Math.abs(rf.mu0) > 1e-4) {
            // 画面 → 環の座標（y 上）
            const lx = X * cr + Y * sr, ly = -X * sr + Y * cr, Q = [lx, -ly, z];
            const t = -(Q[0] * rf.n[0] + Q[1] * rf.n[1] + Q[2] * rf.n[2]) / rf.mu0;
            if (t > 0) {
              const rr = Math.hypot(Q[0] + t * rf.S[0], Q[1] + t * rf.S[1], Q[2] + t * rf.S[2]) * b.r;
              for (const [r1, r2b, tau] of b.rings) if (rr >= r1 && rr < r2b) { I *= Math.exp(-tau / Math.abs(rf.mu0)); break; }
            }
          }
        }
        // 地球照（地球は見る人の向きから照らす: μ0 = μ）
        if (!b.star && es > 0) Ie = es * (ph.rock ? 1 : z);
      }
      if (cov <= 0) { d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 0; continue; }
      // 色 = 空（手前の空気の光）＋ 表面の光。日の当たる面は空よりずっと明るい（数千倍）ので、色は表面の色へ早く移る
      //   （空＋K×表面）の色あいで、明るさは「空＋表面」（空より暗くはならない）。地球照はそのまま足す
      const s0 = sd ? LIN[sd[i]] : 0, s1 = sd ? LIN[sd[i + 1]] : 0, s2 = sd ? LIN[sd[i + 2]] : 0;
      const b0 = LIN[d[i]], b1 = LIN[d[i + 1]], b2 = LIN[d[i + 2]];
      const c0 = s0 + SKY_GAIN * b0 * I, c1 = s1 + SKY_GAIN * b1 * I, c2 = s2 + SKY_GAIN * b2 * I;
      const lc = 0.2126 * c0 + 0.7152 * c1 + 0.0722 * c2;
      const w = lc > 1e-9 ? (0.2126 * (s0 + b0 * I) + 0.7152 * (s1 + b1 * I) + 0.0722 * (s2 + b2 * I)) / lc : 1;
      const v0 = s0 + (c0 * w + b0 * Ie - s0) * cov, v1 = s1 + (c1 * w + b1 * Ie - s1) * cov, v2 = s2 + (c2 * w + b2 * Ie - s2) * cov;
      d[i] = ENC[Math.min(4095, (v0 * 4095) | 0)]; d[i + 1] = ENC[Math.min(4095, (v1 * 4095) | 0)]; d[i + 2] = ENC[Math.min(4095, (v2 * 4095) | 0)];
      d[i + 3] = 255;
    }
  }
  o.putImageData(img, 0, 0);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(OFF, x0, y0); g.restore();
}

// 環。光は「薄い層の粒が1回だけ光をはね返す」式（ロンメル＝ゼーリガー型。粒はランベルトの球）で、
//   日の当たる面: P·μ0/(μ0+μ)·(1−e^(−τ(1/μ0+1/μ)))、日の当たらない面（すけてくる光）: P·μ0/(μ0−μ)·(e^(−τ/μ0)−e^(−τ/μ))
//   μ0・μ は太陽・見る人の、環の面からの高さの sin。満月の B 環を 1 とする。うしろは e^(−τ/μ) だけ見える。
//   本体の影: 本体を太陽の向きに環の面へ写したときの、太陽と反対側の半分。
const RING_TILT = 20 / DEG, RING_ROT = -0.12;
function drawRings(g, cx, cy, R, b, ph, night, back) {
  if (!b.rings) return;
  const mu = Math.sin(RING_TILT), ce = Math.cos(RING_TILT), sc = R / b.r;
  // 太陽の向き（環の傾きの前の座標。x 右・y 上・z 見る人のほう）
  const { S, n, mu0 } = ringFrame(ph), m0 = Math.abs(mu0);
  const P = lambert(ph.a);
  const ref = 0.5 * (1 - Math.exp(-2 * 2.0 / mu));
  const scr = (x, y) => [cx + (x * Math.cos(RING_ROT) - y * Math.sin(RING_ROT)) * sc, cy + (x * Math.sin(RING_ROT) + y * Math.cos(RING_ROT)) * sc];   // 3D(x, y上) → 画面
  const band = (r1, r2) => {   // 半分の輪（うしろ＝上半分）
    g.save(); g.translate(cx, cy); g.rotate(RING_ROT); g.scale(sc, sc * mu);
    g.beginPath(); const a0 = back ? Math.PI : 0, a1 = back ? 2 * Math.PI : Math.PI;
    g.arc(0, 0, r2, a0, a1); g.arc(0, 0, r1, a1, a0, true); g.closePath(); g.restore();
  };
  // 本体の影（環の面の上の、半分のだ円）
  const shadow = () => {
    let u1 = [S[0] - mu0 * n[0], S[1] - mu0 * n[1], S[2] - mu0 * n[2]]; const l = Math.hypot(...u1);
    if (l < 1e-6) return false;
    u1 = u1.map(v => v / l);
    const u2 = [n[1] * u1[2] - n[2] * u1[1], n[2] * u1[0] - n[0] * u1[2], n[0] * u1[1] - n[1] * u1[0]];
    const st = Math.min(1e3, 1 / Math.max(m0, 1e-3)), N = 64;
    g.beginPath();
    for (let i = 0; i <= N; i++) {
      const f = Math.PI / 2 + Math.PI * i / N, a = b.r * Math.cos(f) * st, c2 = b.r * Math.sin(f);
      const X = [a * u1[0] + c2 * u2[0], a * u1[1] + c2 * u2[1]];
      const [px, py] = scr(X[0], -X[1]); i ? g.lineTo(px, py) : g.moveTo(px, py);
    }
    g.closePath(); return true;
  };
  for (const [r1, r2, tau] of b.rings) {
    const op = 1 - Math.exp(-tau / mu);
    let I = 0;
    if (mu0 > 1e-4) I = P * m0 / (m0 + mu) * (1 - Math.exp(-tau * (1 / m0 + 1 / mu)));
    else if (mu0 < -1e-4) I = Math.abs(m0 - mu) < 1e-6 ? P * (tau / mu) * Math.exp(-tau / mu) : P * m0 / (m0 - mu) * (Math.exp(-tau / m0) - Math.exp(-tau / mu));
    // うしろをかくす（空の色＝手前の空気の光は残る）
    band(r1, r2); g.globalAlpha = op; g.fillStyle = night; g.fill(); g.globalAlpha = 1;
    const al = Math.min(0.95, 0.9 * I / ref);
    if (al < 0.003) continue;
    g.save();
    if (shadow()) { g.rect(cx - 1e5, cy - 1e5, 2e5, 2e5); g.clip('evenodd'); }
    band(r1, r2); g.globalAlpha = al; g.fillStyle = '#e6d8ae'; g.fill(); g.globalAlpha = 1;
    g.restore();
  }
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
