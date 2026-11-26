// CDの虹色のしくみ — 円盤の場面（カメラ・光・WebGL2 で描く）。長さは mm（溝の中は µm）。
'use strict';
window.Scene = (() => {
  const O = window.Optics;
  let gl, prog, U = {}, texCum, texPsd, texPits, PITS_W = 4096, PITS_H = 256;
  const pitInfo = {}; // 円盤の種類ごとのピットの並び（データ）

  // ---------- カメラ ----------
  // 目の位置は円盤の中心のまわりの球の上（距離 R・高さの角 el・向き az）。見る所 aim（面の上の点）と視野 fov（たて、rad）。
  // 拡大は「虫めがね」: 目は動かさず、視野だけ狭める（その点の色は変わらない）。
  function sph(R, el, az) { return [R * Math.cos(el) * Math.cos(az), R * Math.cos(el) * Math.sin(az), R * Math.sin(el)]; }
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => mul(a, 1 / Math.hypot(a[0], a[1], a[2]));
  function camera(S, aspect) {
    const E = add(S.aim, sph(S.eye.R, S.eye.el, S.eye.az)); // 目は「見る所」のまわりを回る（どこを拡大していても、その点を中心にまわせる）
    const fwd = norm(sub(S.aim, E));
    let right = norm(cross(fwd, [0, 0, 1])); const up = cross(right, fwd);
    const tanH = Math.tan(S.fov / 2);
    return { E, fwd, right, up, tanH, aspect };
  }
  // 画面の uv（-1..1）→ 面の上の点（mm）。倍精度で計算する（拡大のため）。
  function pick(cam, u, v) {
    const d = norm(add(cam.fwd, add(mul(cam.right, u * cam.tanH * cam.aspect), mul(cam.up, v * cam.tanH))));
    if (d[2] >= -1e-9) return null;
    const t = -cam.E[2] / d[2]; return add(cam.E, mul(d, t));
  }
  function lightPos(S) { const L = O.LIGHTS[S.light]; const R = L.id === 'sun' ? 1e7 : S.bulb.R; return sph(R, S.bulb.el, S.bulb.az); }

  // ---------- 準備 ----------
  function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  function init(canvas) {
    gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true });
    if (!gl) return false;
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, Shaders.vs)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, Shaders.fs));
    gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(prog, i), nm = a.name.replace(/\[0\]$/, ''); U[nm] = gl.getUniformLocation(prog, a.name); }
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aP'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    texCum = gl.createTexture(); texPsd = gl.createTexture(); texPits = gl.createTexture();
    return true;
  }
  function setTex(tex, unit, w, h, ifmt, fmt, type, data, filter) {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  // ピットの並び（規格の長さの範囲で、でたらめな信号から）: R=ピットか, G=そのピット・ランドの始まりから何マス, B=終わりまで何マス
  function pits(disc) {
    if (pitInfo[disc.id]) return pitInfo[disc.id];
    const rnd = O.mulberry(11 + disc.d * 100 | 0), data = new Uint8Array(PITS_W * PITS_H * 4);
    for (let y = 0; y < PITS_H; y++) {
      let x = 0, on = rnd() < 0.5 ? 1 : 0;
      while (x < PITS_W) {
        const n = O.runSeq(disc, 1, rnd)[0];
        for (let k = 0; k < n && x < PITS_W; k++, x++) { const i = (y * PITS_W + x) * 4; data[i] = on ? 255 : 0; data[i + 1] = k; data[i + 2] = n - 1 - k; data[i + 3] = 255; }
        on ^= 1;
      }
    }
    return (pitInfo[disc.id] = data);
  }
  let tables = null, key = '';
  function prepare(S) {
    const k = S.disc + '/' + S.light; if (k === key) return; key = k;
    const disc = O.DISCS[S.disc], light = O.LIGHTS[S.light];
    const T = O.spectralTables(disc, light);
    setTex(texCum, 0, T.NN, T.rows, gl.RGBA32F, gl.RGBA, gl.FLOAT, T.cum, gl.NEAREST);
    if (!disc._psd) disc._psd = O.hazePSD(disc, 8, 256);
    setTex(texPsd, 1, disc._psd.bins, 1, gl.R32F, gl.RED, gl.FLOAT, new Float32Array(disc._psd.psd), gl.NEAREST);
    setTex(texPits, 2, PITS_W, PITS_H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, pits(disc), gl.NEAREST);
    const hs = O.hazeSamples(light);
    let src = [0, 0, 0]; for (let i = 0; i < O.NN; i++) { const c = O.cmf(O.NM0 + i), s = light.spec(O.NM0 + i); src = src.map((v, j) => v + s * c[j]); }
    tables = { disc, light, hs, src: src.map(v => v / src[1]) };
  }

  // ---------- 描く ----------
  function render(S, canvas) {
    prepare(S);
    const W = canvas.width, H = canvas.height, aspect = W / H;
    gl.viewport(0, 0, W, H);
    const cam = camera(S, aspect), { disc, light, hs } = tables;
    const f3 = (n, v) => gl.uniform3f(U[n], v[0], v[1], v[2]), f1 = (n, v) => gl.uniform1f(U[n], v), i1 = (n, v) => gl.uniform1i(U[n], v);
    f3('uEye', cam.E); f3('uFwd', cam.fwd); f3('uRight', cam.right); f3('uUp', cam.up);
    f1('uTanH', cam.tanH); f1('uAspect', aspect);
    // 拡大中は、面の点を「見る所＋ヤコビ行列×uv」で出す（float の精度が足りないため）
    const lin = S.fov < 0.02; i1('uLinear', lin ? 1 : 0);
    const Pc = pick(cam, 0, 0) || [0, 0, 0], eps = 1e-3;
    const Pu = pick(cam, eps, 0) || Pc, Pv = pick(cam, 0, eps) || Pc;
    const Jx = mul(sub(Pu, Pc), 1 / eps), Jy = mul(sub(Pv, Pc), 1 / eps);
    f3('uPc', Pc); gl.uniform2f(U.uJx, Jx[0], Jx[1]); gl.uniform2f(U.uJy, Jy[0], Jy[1]);
    f3('uLight', lightPos(S)); f1('uSrcR', light.size); f1('uSrcL', S.bright); f3('uSrcXYZ', tables.src);
    f1('uD', disc.d); f1('uW', disc.w); f1('uH', S.depth ?? disc.h); f1('uN', disc.n); f1('uT', disc.T);
    i1('uCum', 0); i1('uNN', O.NN); f1('uNM0', O.NM0); i1('uPsd', 1); f1('uPsdMax', disc._psd.fmax); i1('uPits', 2); f1('uPitsW', PITS_W);
    gl.uniform1fv(U.uHazeNm, new Float32Array(hs.nm)); gl.uniform3fv(U.uHazeW, new Float32Array(hs.w.flat()));
    f1('uExpo', S.expo); f1('uEnv', S.env);
    // 模式図: 見る所の半径方向 g・トラック方向 t の µm 座標（倍精度で、くり返しの長さで割ったあまり）
    const r = Math.hypot(Pc[0], Pc[1]), g = r > 0 ? [Pc[0] / r, Pc[1] / r] : [1, 0], t = [-g[1], g[0]];
    const um = 1000, Mg = [dot2(Jx, g) * um, dot2(Jy, g) * um], Mt = [dot2(Jx, t) * um, dot2(Jy, t) * um];
    const pxUm = Math.hypot(Jx[0], Jx[1]) * um * 2 / W; // 1 px あたり µm
    const trackIdx = Math.floor(r * um / disc.d), fracG = r * um - trackIdx * disc.d;
    const ang = Math.atan2(Pc[1], Pc[0]), sArc = ((ang * r * um) % (PITS_W * disc.T) + PITS_W * disc.T) % (PITS_W * disc.T);
    // 溝の線が 4 px より広く見えたら模式図を出しはじめる
    const pxPerTrack = disc.d / pxUm, micro = Math.max(0, Math.min(1, (pxPerTrack - 5) / 10));
    f1('uMicro', S.micro === false ? 0 : micro); gl.uniform2f(U.uMg, Mg[0], Mt[0]); gl.uniform2f(U.uMt, Mg[1], Mt[1]);
    f1('uFracG', fracG); f1('uFracT', sArc); f1('uTrackBase', trackIdx % 256); f1('uPxUm', pxUm);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return { cam, Pc, Jx, Jy, pxUm, micro, r, g };
  }
  const dot2 = (a, b) => a[0] * b[0] + a[1] * b[1];

  // 見る所の点で、目に来ている光（CPU で同じ式。画面の1行の表示に使う）
  function probe(S, aspect, Pin) {
    prepare(S);
    const cam = camera(S, aspect), P = Pin || pick(cam, 0, 0); if (!P) return null;
    const r = Math.hypot(P[0], P[1]); const L = lightPos(S), light = O.LIGHTS[S.light], disc = O.DISCS[S.disc];
    const uin = norm(sub(P, L)), v = norm(sub(cam.E, P));
    const g = r > 0 ? [P[0] / r, P[1] / r] : [1, 0];
    const zone = r < 7.5 ? 'hole' : r < 21 ? 'clear' : r < 23 ? 'mirror' : r < 58 ? 'data' : r < 58.5 ? 'mirror' : r < 60 ? 'clear' : 'out';
    const bands = zone === 'data' ? O.seenBands(disc, [uin[0], uin[1]], [v[0], v[1]], g, light.size) : [];
    const angle = Math.acos(Math.max(-1, Math.min(1, dot(mul(uin, -1), v)))) * 180 / Math.PI; // 光と目の角度（点から見て）
    return { P, r, zone, bands, aG: uin[0] * g[0] + uin[1] * g[1], bG: v[0] * g[0] + v[1] * g[1], angle, inc: Math.acos(Math.abs(uin[2])) * 180 / Math.PI, out: Math.acos(Math.abs(v[2])) * 180 / Math.PI };
  }
  // 画面の点（px）→ 面の点
  function pickPx(S, canvas, x, y) { const cam = camera(S, canvas.clientWidth / canvas.clientHeight); return pick(cam, x / canvas.clientWidth * 2 - 1, 1 - y / canvas.clientHeight * 2); }
  // 面の点（mm）→ 画面の点（px）
  function project(S, canvas, P) {
    const cam = camera(S, canvas.clientWidth / canvas.clientHeight), d = sub(P, cam.E), z = dot(d, cam.fwd); if (z <= 0) return null;
    const x = dot(d, cam.right) / z / (cam.tanH * cam.aspect), y = dot(d, cam.up) / z / cam.tanH;
    return [(x + 1) / 2 * canvas.clientWidth, (1 - y) / 2 * canvas.clientHeight];
  }
  return { init, render, probe, pickPx, project, camera, lightPos, sph };
})();
