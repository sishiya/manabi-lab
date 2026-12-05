// ミニマップ: 北が上。建物の形・道を、自分のまわり R m だけ見せる。自分は まん中の矢印と見ている向きの扇。
// 街ぜんぶを 1 回だけ別の絵に描いておき、毎回はその一部を写すだけ（軽い）。
const PX = 2; // 下絵の 1 m あたりの画素
const RANGE = 120; // まん中から角までではなく、まん中から上下左右の端まで（m）

export class Minimap {
  constructor(canvas, pack) {
    this.cv = canvas; this.cx = canvas.getContext('2d');
    const half = pack.meta.half, S = Math.ceil(half * 2 * PX);
    this.half = half;
    const base = this.base = document.createElement('canvas');
    base.width = base.height = S;
    const g = base.getContext('2d');
    const X = e => (e + half) * PX, Y = n => (half - n) * PX; // 東→右、北→上
    // 道（トンネルは描かない）
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const r of pack.roads) {
      if (r.b === 'tunnel') continue;
      const rail = r.c === 'rail' || r.c === 'transit';
      g.strokeStyle = rail ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.10)';
      g.lineWidth = (rail ? 1.2 : r.c === 'path' || r.c === 'service' ? 1.5 : 4) * PX;
      g.beginPath();
      for (let i = 0; i < r.p.length; i += 2) (i ? g.lineTo : g.moveTo).call(g, X(r.p[i]), Y(r.p[i + 1]));
      g.stroke();
    }
    // 建物の足もとの形
    for (const b of pack.bldgs) {
      g.fillStyle = b.pass ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.42)';
      g.beginPath();
      for (const ring of b.r) {
        for (let i = 0; i < ring.length; i += 2) (i ? g.lineTo : g.moveTo).call(g, X(ring[i]), Y(ring[i + 1]));
        g.closePath();
      }
      g.fill('evenodd');
    }
    this.last = '';
  }
  // 色はそのときの見た目に合わせる（CSS の --k0 を矢印に使う）
  draw(me) {
    const cv = this.cv, w = cv.clientWidth, dpr = Math.min(devicePixelRatio, 2);
    if (!w) return;
    const key = [w, me.e.toFixed(1), me.n.toFixed(1), me.yaw.toFixed(3)].join();
    if (key === this.last) return; // 変わっていなければ描かない
    this.last = key;
    if (cv.width !== Math.round(w * dpr)) { cv.width = cv.height = Math.round(w * dpr); }
    const g = this.cx, S = cv.width, k = S / (RANGE * 2); // 画面の画素 / m
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, S, S);
    // 丸く切りぬく
    g.save();
    g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 1, 0, Math.PI * 2); g.clip();
    g.fillStyle = 'rgba(4,8,14,0.72)'; g.fillRect(0, 0, S, S);
    const sx = (me.e - RANGE + this.half) * PX, sy = (this.half - me.n - RANGE) * PX;
    g.imageSmoothingEnabled = true;
    g.drawImage(this.base, sx, sy, RANGE * 2 * PX, RANGE * 2 * PX, 0, 0, S, S);
    // 見ている向きの扇（yaw 0 = 北、左回りが正 → 画面では上から左へ）
    const c = S / 2, a = -Math.PI / 2 - me.yaw, fov = 0.6;
    const col = getComputedStyle(document.documentElement).getPropertyValue('--k0').trim() || '#3cff7e';
    const grd = g.createRadialGradient(c, c, 0, c, c, S * 0.42);
    grd.addColorStop(0, col + '66'); grd.addColorStop(1, col + '00');
    g.fillStyle = grd;
    g.beginPath(); g.moveTo(c, c); g.arc(c, c, S * 0.42, a - fov, a + fov); g.closePath(); g.fill();
    // 自分（矢印）
    g.translate(c, c); g.rotate(a + Math.PI / 2);
    const u = S / 28;
    g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = u * 0.25;
    g.beginPath(); g.moveTo(0, -u * 1.3); g.lineTo(u * 0.9, u); g.lineTo(0, u * 0.45); g.lineTo(-u * 0.9, u); g.closePath();
    g.stroke(); g.fill();
    g.restore();
    // ふち と 北の印
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = Math.max(1, dpr);
    g.beginPath(); g.arc(c, c, S / 2 - 1, 0, Math.PI * 2); g.stroke();
    g.font = `700 ${Math.round(S * 0.11)}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'top';
    g.fillStyle = '#ff6b5e'; g.fillText('N', c, S * 0.035);
    // 縮尺（50 m）
    const L = 50 * k, y = S * 0.86;
    g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = Math.max(1, dpr);
    g.beginPath(); g.moveTo(c - L / 2, y); g.lineTo(c + L / 2, y); g.stroke();
    g.font = `${Math.round(S * 0.075)}px system-ui,sans-serif`; g.textBaseline = 'bottom'; g.fillStyle = 'rgba(255,255,255,0.8)';
    g.fillText('50 m', c, y - 2);
  }
}
