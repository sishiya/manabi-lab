// CDの虹色のしくみ — 読み取り機の絵のための小さな3次元（カメラ・投影・奥から順に描く）。Canvas 2D だけで描く。
// y が上。カメラは「見る所 t」のまわりを yaw（横）・pitch（縦）でまわり、zoom で寄る。
'use strict';
window.View3D = (() => {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const nrm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  // c: { yaw, pitch, zoom, t:[x,y,z] }、R: 場面の半径（zoom=1 で枠にちょうど入る）、枠 (x0, y0, w, h)
  function camera(c, R, x0, y0, w, h) {
    const fov = 0.55, F = (h / 2) / Math.tan(fov / 2), dist = R * F / (0.46 * Math.min(w, h)) / c.zoom;
    const cp = Math.cos(c.pitch), e = [c.t[0] + dist * cp * Math.sin(c.yaw), c.t[1] + dist * Math.sin(c.pitch), c.t[2] + dist * cp * Math.cos(c.yaw)];
    const f = nrm(sub(c.t, e)), r = nrm(crs(f, [0, 1, 0])), u = crs(r, f), cx = x0 + w / 2, cy = y0 + h / 2, near = dist * 0.02;
    const p = P => { const d = sub(P, e), z = dot(d, f); if (z < near) return null; return [cx + dot(d, r) / z * F, cy - dot(d, u) / z * F, z]; };
    return { p, e, f, r, u, F, dist, x0, y0, w, h };
  }

  // 描くものを集めて、奥から順に描く（画家のやり方）。文字は最後に上へ
  function scene(cam) {
    const list = [], labels = [];
    const S = {
      cam,
      poly(pts, fill, stroke, lw = 1, bias = 0) {
        const q = []; let z = 0; for (const P of pts) { const s = cam.p(P); if (!s) return; q.push(s); z += s[2]; }
        list.push({ z: z / q.length + bias, f: ctx => { ctx.beginPath(); ctx.moveTo(q[0][0], q[0][1]); for (let i = 1; i < q.length; i++) ctx.lineTo(q[i][0], q[i][1]); ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } } });
      },
      line(a, b, color, lw = 1, dash = null, bias = 0) {
        const p = cam.p(a), q = cam.p(b); if (!p || !q) return;
        list.push({ z: (p[2] + q[2]) / 2 + bias, f: ctx => { if (dash) ctx.setLineDash(dash); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); ctx.setLineDash([]); } });
      },
      dot(P, rad, color, bias = 0) { const p = cam.p(P); if (!p) return; list.push({ z: p[2] + bias, f: ctx => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(p[0], p[1], rad, 0, 7); ctx.fill(); } }); },
      // 球（大きさのある点。ほこり）
      ball(P, R3, color, ring, bias = 0) {
        const p = cam.p(P); if (!p) return; const rp = Math.max(3, R3 / p[2] * cam.F);
        list.push({ z: p[2] + bias, f: ctx => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(p[0], p[1], rp, 0, 7); ctx.fill(); if (ring) { ctx.strokeStyle = ring; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(p[0], p[1], rp + 6, 0, 7); ctx.stroke(); } } });
        return [p[0], p[1], rp];
      },
      // 面の上に画像を貼る（その場で線形に近似。小さいものだけ）
      image(img, O3, ax, ay, comp, bias = 0, crop = null) { // crop: 画像の一部 [x, y, w, h]（O3・ax・ay はその部分に合わせる）
        const o = cam.p(O3), a = cam.p([O3[0] + ax[0], O3[1] + ax[1], O3[2] + ax[2]]), b = cam.p([O3[0] + ay[0], O3[1] + ay[1], O3[2] + ay[2]]); if (!o || !a || !b) return;
        list.push({ z: o[2] + bias, f: ctx => { ctx.save(); ctx.globalCompositeOperation = comp || 'source-over'; const [cx0, cy0, W, H] = crop || [0, 0, img.width, img.height]; ctx.transform((a[0] - o[0]) / W, (a[1] - o[1]) / W, (b[0] - o[0]) / H, (b[1] - o[1]) / H, o[0], o[1]); ctx.drawImage(img, cx0, cy0, W, H, 0, 0, W, H); ctx.restore(); } });
      },
      label(P, text, color, align = 'left', dx = 0, dy = 0) { const p = cam.p(P); if (p) labels.push([p[0] + dx, p[1] + dy, text, color, align]); },
      // 円（中心・面の2つの向き・半径）の点の列
      ring(C, A, B, rad, n = 32) { const out = []; for (let i = 0; i < n; i++) { const t = i / n * 2 * Math.PI, c = Math.cos(t) * rad, s = Math.sin(t) * rad; out.push([C[0] + A[0] * c + B[0] * s, C[1] + A[1] * c + B[1] * s, C[2] + A[2] * c + B[2] * s]); } return out; },
      // 円すい台（光の束）: 軸の始め C0 と終わり C1、半径 r0・r1、円の面の向き A・B。半透明の細い面を並べる
      cone(C0, C1, r0, r1, A, B, fill, n = 20) {
        const a = S.ring(C0, A, B, r0, n), b = S.ring(C1, A, B, r1, n);
        for (let i = 0; i < n; i++) { const j = (i + 1) % n; S.poly([a[i], a[j], b[j], b[i]], fill); }
      },
      box(c, s, fill, stroke, lw = 1, bias = 0) { // 中心 c・大きさ s の箱
        const [x, y, z] = c, [a, b, d] = [s[0] / 2, s[1] / 2, s[2] / 2], V = (i, j, k) => [x + i * a, y + j * b, z + k * d];
        const faces = [[V(-1, -1, -1), V(1, -1, -1), V(1, 1, -1), V(-1, 1, -1)], [V(-1, -1, 1), V(1, -1, 1), V(1, 1, 1), V(-1, 1, 1)], [V(-1, -1, -1), V(-1, 1, -1), V(-1, 1, 1), V(-1, -1, 1)], [V(1, -1, -1), V(1, 1, -1), V(1, 1, 1), V(1, -1, 1)], [V(-1, -1, -1), V(1, -1, -1), V(1, -1, 1), V(-1, -1, 1)], [V(-1, 1, -1), V(1, 1, -1), V(1, 1, 1), V(-1, 1, 1)]];
        for (const fc of faces) S.poly(fc, fill, stroke, lw, bias);
      },
      flush(ctx, lab) {
        ctx.save(); ctx.beginPath(); ctx.rect(cam.x0, cam.y0, cam.w, cam.h); ctx.clip();
        list.sort((a, b) => b.z - a.z); for (const it of list) it.f(ctx);
        ctx.restore();
        for (const [x, y, s, c, al] of labels) if (y > cam.y0 + 8 && y < cam.y0 + cam.h - 8) lab(ctx, s, x, y, c, al);
      },
    };
    return S;
  }

  // 画面の上での「場面の向き v を1動かしたときの動き」（つかんで動かすのに使う）
  function screenAxis(cam, P, v) { const a = cam.p(P), b = cam.p([P[0] + v[0], P[1] + v[1], P[2] + v[2]]); return a && b ? [b[0] - a[0], b[1] - a[1]] : [0, 0]; }

  return { camera, scene, screenAxis };
})();
