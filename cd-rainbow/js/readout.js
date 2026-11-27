// CDの虹色のしくみ — 読み取り機の計算（画面から切りはなした部品。node でも動く）
// 光の点: 丸いひとみ（NA）を FFT するとエアリーの円盤。返る光: 「光の点 × 面の反射」を FFT し、ひとみの中に戻る分だけ足す。
// （Hopkins 1979 の読み出しの回折の考え方を、スカラーの波・128×128 の格子で）
'use strict';
(function (root) {
  const O = root.Optics || (typeof require !== 'undefined' ? require('./optics.js') : null);
  const PLATE = { cd: 1.2, dvd: 0.6, bd: 0.1 };   // 光が通る板の厚さ（mm）

  // ---------- FFT（基数2・その場で） ----------
  function fft1(re, im, off, stride, n, inv) {
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit;
      if (i < j) { const a = off + i * stride, b = off + j * stride; let t = re[a]; re[a] = re[b]; re[b] = t; t = im[a]; im[a] = im[b]; im[b] = t; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = (inv ? 2 : -2) * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
      for (let i = 0; i < n; i += len) {
        let cr = 1, ci = 0;
        for (let k = 0; k < len / 2; k++) {
          const a = off + (i + k) * stride, b = off + (i + k + len / 2) * stride;
          const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
          re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
          const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
        }
      }
    }
  }
  function fft2(re, im, N, inv) { for (let r = 0; r < N; r++) fft1(re, im, r * N, 1, N, inv); for (let c = 0; c < N; c++) fft1(re, im, c, N, N, inv); }

  // ---------- 読み取り機ひとつ（円盤の種類ごと） ----------
  function make(disc, seed = 11) {
    const N = 128, lam = disc.laser, NA = disc.NA, L = 12 * lam / NA, dx = L / N, fc = NA / lam;
    // ひとみ（周波数の空間。FFT の並び）。中心に光の点が来るように (-1)^(i+j) をかける
    const pupil = new Uint8Array(N * N), Er = new Float64Array(N * N), Ei = new Float64Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const fx = (i < N / 2 ? i : i - N) / L, fy = (j < N / 2 ? j : j - N) / L;
      if (fx * fx + fy * fy <= fc * fc) { pupil[j * N + i] = 1; Er[j * N + i] = (i + j) & 1 ? -1 : 1; }
    }
    fft2(Er, Ei, N, true);
    const spotI = new Float64Array(N * N); let pk = 0;
    for (let k = 0; k < N * N; k++) { spotI[k] = Er[k] * Er[k] + Ei[k] * Ei[k]; pk = Math.max(pk, spotI[k]); }
    for (let k = 0; k < N * N; k++) spotI[k] /= pk;
    // トラック: ピットとランドが交互（長さは規格の範囲。読む向きに x）。となりも入れる（±2本）
    const tracks = [];
    for (let j = -2; j <= 2; j++) {
      const rnd = O.mulberry(seed + 101 * (j + 3)), runs = O.runSeq(disc, 6000, rnd), st = new Float64Array(runs.length + 1);
      for (let k = 0; k < runs.length; k++) st[k + 1] = st[k] + runs[k] * disc.T;
      tracks.push({ y: j * disc.d, runs, st, shift: j === 0 ? 0 : Math.round(rnd() * 40 / disc.T) * disc.T });   // ずらしは T の倍数（どのトラックのピットの端も同じマスの区切りに乗る）
    }
    const phi = -4 * Math.PI * disc.n * disc.h / lam, er = Math.cos(phi) - 1, ei = Math.sin(phi);
    const R = new Float64Array(N * N), I = new Float64Array(N * N), cov = new Float32Array(N * N);
    const self = { disc, N, L, dx, fc, lam, NA, spotI, tracks, phi, plate: PLATE[disc.id] };
    // 光の点の中心が トラックに沿って u、トラックから v ずれた所での、返る光（鏡＝1）
    let S0 = 1;
    self.signal = function (u, v) {
      cov.fill(0);
      const half = L / 2, hw = disc.w / 2;
      for (const tr of tracks) {
        const yc = tr.y - v; if (Math.abs(yc) > half + hw) continue;
        const uu = u + tr.shift, len = tr.st[tr.st.length - 1];
        const base = Math.floor((uu - half) / len) * len;                       // 長い並びをくり返す
        for (let rep = base; rep < uu + half; rep += len) {
          let lo = 0, hi = tr.runs.length;                                         // 窓の左端の run を二分探索
          const a0 = uu - half - rep; while (lo < hi) { const m = (lo + hi) >> 1; if (tr.st[m + 1] < a0) lo = m + 1; else hi = m; }
          for (let k = lo; k < tr.runs.length && rep + tr.st[k] - uu < half; k++) {
            if ((k & 1) === 0) continue;                                           // 偶数＝ランド、奇数＝ピット
            const a = rep + tr.st[k] - uu, b = rep + tr.st[k + 1] - uu;            // 光の点から見たピットの両端
            pitCover(a, b, yc, hw);
          }
        }
      }
      for (let k = 0; k < N * N; k++) { const c = cov[k]; R[k] = Er[k] * (1 + c * er) - Ei[k] * c * ei; I[k] = Er[k] * c * ei + Ei[k] * (1 + c * er); }
      fft2(R, I, N, false);
      let s = 0; for (let k = 0; k < N * N; k++) if (pupil[k]) s += R[k] * R[k] + I[k] * I[k];
      return s / S0;
    };
    // 角の丸い長方形（幅 w）が、各マスをおおう割合（4×4 の点で数える）
    function pitCover(a, b, yc, hw) {
      const i0 = Math.max(0, Math.floor(a / dx + N / 2)), i1 = Math.min(N - 1, Math.ceil(b / dx + N / 2));
      const j0 = Math.max(0, Math.floor((yc - hw) / dx + N / 2)), j1 = Math.min(N - 1, Math.ceil((yc + hw) / dx + N / 2));
      const ca = a + hw, cb = b - hw;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        let n = 0;
        for (let q = 0; q < 4; q++) for (let p = 0; p < 4; p++) {
          const x = (i - N / 2 + (p + 0.5) / 4 - 0.5) * dx, y = (j - N / 2 + (q + 0.5) / 4 - 0.5) * dx - yc;
          const cx = x < ca ? ca : x > cb ? cb : x; if ((x - cx) * (x - cx) + y * y <= hw * hw) n++;
        }
        if (n) cov[j * N + i] = Math.min(1, cov[j * N + i] + n / 16);
      }
    }
    // 鏡（ピットなし）での値で割る
    { const keep = tracks.splice(0); S0 = 1; S0 = self.signal(0, 0); tracks.push(...keep); }
    // u の所が、j 本となりのトラック（0＝まん中）でピットか
    self.isPit = (u, j = 0) => { const c = tracks[2 + j], len = c.st[c.st.length - 1], x = (((u + c.shift) % len) + len) % len; let lo = 0, hi = c.runs.length; while (lo < hi) { const m = (lo + hi) >> 1; if (c.st[m + 1] <= x) lo = m + 1; else hi = m; } return (lo & 1) === 1; };
    // 本当の 1: マス k の始まり（k·T）がピットの端かどうか
    self.trueBit = (k, j = 0) => (self.isPit((k - 0.5) * disc.T, j) !== self.isPit((k + 0.5) * disc.T, j)) ? 1 : 0;
    // トラックに沿って平均した返る光（横の光の点の受光器は、速い変化をならして測る）。u は光の点の幅より十分はなれた 64 か所
    self.meanAt = (v, i) => self.signal((i + 0.5) * 9.7 * lam / NA, v);
    self.MEAN_N = 64;
    // 板の表面での光の広がり（半径 mm）: 板の中の角度 sinθ = NA/n
    const sIn = NA / disc.n; self.footR = self.plate * sIn / Math.sqrt(1 - sIn * sIn);
    return self;
  }

  // 円が円をおおう割合（ほこり半径 r・中心のずれ x、光の半径 R）＝ 重なった面積 / 光の面積
  function overlap(R, r, x) {
    x = Math.abs(x); if (x >= R + r) return 0;
    if (x <= Math.abs(R - r)) return Math.min(R, r) ** 2 / (R * R);
    const a = r * r * Math.acos((x * x + r * r - R * R) / (2 * x * r)), b = R * R * Math.acos((x * x + R * R - r * r) / (2 * x * R));
    const c = 0.5 * Math.sqrt((-x + r + R) * (x + r - R) * (x - r + R) * (x + r + R));
    return (a + b - c) / (Math.PI * R * R);
  }

  // ほこりがさえぎる割合。光線は行きに r、帰りに −r を通るので、ほこり D と、中心をはさんだ −D を合わせた面積 ÷ 光の面積
  function dustBlock(R, r, x) {
    const a = overlap(R, r, x), b = overlap(R, r, -x);
    const both = overlap(r, r, 2 * x) * (r * r) / (R * R);   // D と −D の重なり（ほこりは光より小さく、重なりは中心の近くなので光の中）
    return Math.max(0, Math.min(1, a + b - Math.min(both, a, b)));
  }

  // 返る光の並び → 0/1（平均の高さで切り、横切った所をマスにそろえる）
  function slice(samples, T) { // samples: [[u, s], ...]（u が増える順）
    let m = 0; for (const q of samples) m += q[1]; m /= samples.length;
    const ones = new Set();
    for (let k = 1; k < samples.length; k++) {
      const [u0, s0] = samples[k - 1], [u1, s1] = samples[k];
      if ((s0 - m) * (s1 - m) < 0) { const uc = u0 + (u1 - u0) * (m - s0) / (s1 - s0); ones.add(Math.round(uc / T)); }
    }
    return { level: m, ones };
  }

  const api = { make, overlap, dustBlock, slice, fft2, PLATE };
  if (typeof module !== 'undefined') module.exports = api; else root.Readout = api;
})(typeof window !== 'undefined' ? window : globalThis);
