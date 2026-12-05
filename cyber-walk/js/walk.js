// 歩く: 目の高さのカメラ、行き先へ歩く、キー、ぶつかり判定（建物の足もとの線と、人の円）。
// 座標は 東 e・北 n（m）。向き yaw は 0 = 北、左回りが正。
export const DASH = 3; // Shift を押しているあいだの倍率
export const G = 9.8, JUMP = 3.1; // 重力（m/s²）・跳びあがる速さ（m/s。ふつうの垂直跳びの約 0.5 m）
export const EYE = 1.6, REAL = 1.3, R = 0.6; // 目の高さ・本当に歩く速さ（m/s）・壁の手前で止まる距離（人の半径＋少し）
const CELL = 16;

export class Walls {
  constructor(bldgs) {
    this.grid = new Map();
    for (const b of bldgs) {
      if (b.pass) continue;
      for (const r of b.r) {
        const n = r.length / 2;
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n, s = [r[i * 2], r[i * 2 + 1], r[j * 2], r[j * 2 + 1]];
          const x0 = Math.floor((Math.min(s[0], s[2]) - R) / CELL), x1 = Math.floor((Math.max(s[0], s[2]) + R) / CELL);
          const y0 = Math.floor((Math.min(s[1], s[3]) - R) / CELL), y1 = Math.floor((Math.max(s[1], s[3]) + R) / CELL);
          for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
            const k = x + ',' + y; (this.grid.get(k) || this.grid.set(k, []).get(k)).push(s);
          }
        }
      }
    }
  }
  near(e, n) { return this.grid.get(Math.floor(e / CELL) + ',' + Math.floor(n / CELL)) || []; }
  // 円を壁の外へ押し出す（2回くり返す）
  push(p) {
    for (let it = 0; it < 2; it++) for (const s of this.near(p.e, p.n)) {
      const dx = s[2] - s[0], dy = s[3] - s[1], L = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((p.e - s[0]) * dx + (p.n - s[1]) * dy) / L));
      const qx = p.e - s[0] - t * dx, qy = p.n - s[1] - t * dy, d = Math.hypot(qx, qy);
      if (d < R && d > 1e-6) { p.e += qx / d * (R - d); p.n += qy / d * (R - d); }
    }
  }
}

export class Walker {
  constructor(walls, start, half) {
    this.walls = walls; this.half = half;
    this.e = start.e; this.n = start.n; this.pitch = -0.02;
    this.yaw = start.look ? Math.atan2(-(start.look[0] - start.e), start.look[1] - start.n) : 0;
    this.mul = 5; this.dash = false; this.target = null; this.keys = new Set(); this.blockT = 0;
    this.y = 0; this.vy = 0; // 足が地面からどれだけ上か（m）
  }
  jump() { if (this.y <= 0) this.vy = JUMP; }
  get air() { return this.y > 0 || this.vy > 0; }
  get speed() { return REAL * this.mul * (this.dash ? DASH : 1); }
  get moving() { return this.air || !!this.target || [...this.keys].some(k => MOVE[k] || TURN[k]); }
  // 1コマぶん進める。戻り値: { moved, blocked, edge }
  update(dt) {
    let ve = 0, vn = 0, out = {};
    if (this.air) { // 跳んでいるあいだ: 重力だけ（横の動きはそのまま）
      this.vy -= G * dt; this.y += this.vy * dt; out.moved = true;
      if (this.y <= 0) { this.y = 0; this.vy = 0; }
    }
    for (const k of this.keys) if (TURN[k]) this.yaw += TURN[k] * 1.6 * dt;
    let f = 0, s = 0;
    for (const k of this.keys) if (MOVE[k]) { f += MOVE[k][0]; s += MOVE[k][1]; }
    const fe = -Math.sin(this.yaw), fn = Math.cos(this.yaw), re = Math.cos(this.yaw), rn = Math.sin(this.yaw); // 前・右
    if (f || s) { this.target = null; const L = Math.hypot(f, s); ve = (fe * f + re * s) / L; vn = (fn * f + rn * s) / L; }
    else if (this.target) {
      const de = this.target.e - this.e, dn = this.target.n - this.n, d = Math.hypot(de, dn);
      if (d < 0.3) { this.target = null; out.arrived = true; }
      else { ve = de / d; vn = dn / d; const step = Math.min(this.speed * dt, d) / (this.speed * dt); ve *= step; vn *= step; }
    }
    if (!ve && !vn) { this.blockT = 0; return out; }
    const air = out.moved;
    // 1コマの移動を 0.2 m ずつに区切って、すりぬけないようにする
    const want = this.speed * dt * Math.hypot(ve, vn), n = Math.max(1, Math.ceil(want / 0.2));
    const e0 = this.e, n0 = this.n;
    for (let i = 0; i < n; i++) {
      const p = { e: this.e + ve * this.speed * dt / n, n: this.n + vn * this.speed * dt / n };
      this.walls.push(p);
      this.e = p.e; this.n = p.n;
    }
    const lim = this.half - 30;
    if (Math.abs(this.e) > lim || Math.abs(this.n) > lim) { this.e = Math.max(-lim, Math.min(lim, this.e)); this.n = Math.max(-lim, Math.min(lim, this.n)); out.edge = true; }
    const got = Math.hypot(this.e - e0, this.n - n0);
    out.moved = air || got > 1e-4;
    if (got < want * 0.3) {
      this.blockT += dt;
      if (this.blockT > 0.25) {
        // 行き先が壁ぎわ（止まる距離＋0.6 m 以内）なら「着いた」。そうでなければ「ぶつかった」
        const t = this.target;
        if (t && Math.hypot(t.e - this.e, t.n - this.n) < R + 0.6) out.arrived = true; else out.blocked = true;
        this.target = null; this.blockT = 0;
      }
    }
    else this.blockT = 0;
    if (out.edge) this.target = null;
    return out;
  }
}
const MOVE = { KeyW: [1, 0], ArrowUp: [1, 0], KeyS: [-1, 0], ArrowDown: [-1, 0], KeyA: [0, -1], KeyD: [0, 1] };
const TURN = { ArrowLeft: 1, ArrowRight: -1 };
export const KEYS = new Set([...Object.keys(MOVE), ...Object.keys(TURN)]);
