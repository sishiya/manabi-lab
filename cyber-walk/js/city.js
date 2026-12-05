// 街のデータ（tools/a1-pack.mjs が作る JSON）から、光る箱・地面・道を作る。
// 座標: three の x = 東、y = 上、z = −北（m）。
import * as THREE from 'three';

export const LOOKS = {
  // 光らせ方の3案（画面の中で切りかえる）
  a: { name: '輪郭が光る', add: false, face: 0x0a1a3c, faceA: 1.0, width: 1.6, halo: 0.45, bloom: [0.7, 0.1, 0.7] },
  b: { name: 'すける箱', add: true, face: 0x123a8a, faceA: 0.07, width: 1.0, halo: 0.08, edgeK: 0.3, bloom: [0.5, 0.1, 0.85] },
  c: { name: '細い線', add: false, face: 0x040919, faceA: 1.0, width: 0.75, halo: 0.0, bloom: [0.45, 0.0, 0.8] },
};
export const BG = new THREE.Color(0x050a1a);
const FOG = 380; // m（このあたりで紺に溶ける）
const HALF = { value: 600 }; // 読みこんだ範囲の半分（m）。buildCity で街に合わせる

const COMMON = /* glsl */`
  uniform vec3 uBg; uniform float uFog, uHalf;
  // カメラからの距離の霧＋読みこんだ範囲の端へ近いほど濃い霧（データの切れ目を見せない）
  float fogK(float d, vec2 xz) {
    float x = d / uFog, e = max(abs(xz.x), abs(xz.y));
    return max(1.0 - exp(-x * x), smoothstep(uHalf - 220.0, uHalf - 10.0, e));
  }
`;

// ---------- 建物 ----------
function buildingGeometry(bldgs, pick) {
  const P = [], E = [], B = [];
  const push = (x, y, z, s, t, L, H, id) => { P.push(x, y, -z); E.push(s, t, L, H); B.push(id); };
  bldgs.forEach((b, id) => {
    if (!pick(b)) return;
    const H = b.h > 0 ? b.h : b.z; // カードに出す測った高さ（measuredHeight）で箱を立てる
    for (const r of b.r) {
      const n = r.length / 2;
      for (let i = 0; i < n; i++) {
        const x0 = r[i * 2], y0 = r[i * 2 + 1], j = (i + 1) % n, x1 = r[j * 2], y1 = r[j * 2 + 1];
        const L = Math.hypot(x1 - x0, y1 - y0);
        if (L < 0.05) continue;
        // 壁の四角 = 三角形2つ。(s, t) は壁の上の m（輪郭までの距離を画面の画素で測るため）
        push(x0, 0, y0, 0, 0, L, H, id); push(x1, 0, y1, L, 0, L, H, id); push(x1, H, y1, L, H, L, H, id);
        push(x0, 0, y0, 0, 0, L, H, id); push(x1, H, y1, L, H, L, H, id); push(x0, H, y0, 0, H, L, H, id);
      }
    }
    for (let k = 0; k < b.t.length; k++) { // 屋根（輪郭は壁の上のふちが描く）
      const i = b.t[k];
      push(b.p[i * 2], H, b.p[i * 2 + 1], 0, H, -1, H, id);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(E, 4));
  g.setAttribute('aBid', new THREE.Float32BufferAttribute(B, 1));
  g.computeBoundingSphere();
  return g;
}

function buildingMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uBg: { value: BG }, uFog: { value: FOG }, uHalf: HALF,
      uFace: { value: new THREE.Color() }, uFaceA: { value: 1 }, uEdge: { value: new THREE.Color(0x4fd6ff) },
      uWidth: { value: 1.5 }, uHalo: { value: 0.4 }, uAdd: { value: 0 }, uEdgeK: { value: 1 },
      uSel: { value: -1 }, uSelCol: { value: new THREE.Color(0xffe2a8) }, uDpr: { value: 1 },
    },
    vertexShader: /* glsl */`
      attribute vec4 aEdge; attribute float aBid;
      varying vec4 vEdge; varying float vBid; varying float vDist; varying float vY; varying vec2 vXZ;
      void main() {
        vEdge = aEdge; vBid = aBid; vY = position.y; vXZ = position.xz;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vDist = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      ${COMMON}
      uniform vec3 uFace, uEdge, uSelCol; uniform float uFaceA, uWidth, uHalo, uAdd, uSel, uDpr, uEdgeK;
      varying vec4 vEdge; varying float vBid; varying float vDist; varying float vY; varying vec2 vXZ;
      void main() {
        float edge = 0.0, halo = 0.0;
        if (vEdge.z > 0.0) {
          vec2 st = vEdge.xy, fw = max(fwidth(st), vec2(1e-4));
          float d = min(min(st.x, vEdge.z - st.x) / fw.x, min(st.y, vEdge.w - st.y) / fw.y) / uDpr; // 画素（CSS px）
          edge = 1.0 - smoothstep(uWidth - 0.6, uWidth + 0.6, d);
          halo = uHalo * exp(-d / (uWidth * 4.0));
          // 近くの壁だけ、2 m ごとのうすい目盛り（ものさし。階の線ではない）
          vec2 q = abs(fract(st / 2.0 - 0.5) - 0.5) * 2.0 / fw;
          float gl = 1.0 - min(min(q.x, q.y), 1.0);
          vec2 q1 = abs(fract(st - 0.5) - 0.5) / fw;
          float g1 = 1.0 - min(min(q1.x, q1.y), 1.0);
          halo = max(halo, max(gl * 0.22 * (1.0 - smoothstep(8.0, 30.0, vDist)), g1 * 0.45 * (1.0 - smoothstep(2.0, 6.0, vDist)))); // とても近いと 1 m ごと
        }
        bool sel = abs(vBid - uSel) < 0.5;
        vec3 ec = sel ? uSelCol : uEdge;
        float up = clamp(vY / 45.0, 0.0, 1.0);
        vec3 face = uFace * (0.6 + 0.6 * up) * (sel ? 2.2 : 1.0);
        if (vEdge.z < 0.0) face *= 1.35; // 屋根は少し明るく
        float f = fogK(vDist, vXZ);
        float e = max(edge, halo) * (1.0 - f * 0.92);
        ec *= 1.0 + 0.7 * edge; // 線の芯は明るく（ブルームがここだけにじむ）
        if (uAdd > 0.5) {
          gl_FragColor = vec4((face * uFaceA + ec * e * (sel ? 1.0 : uEdgeK)) * (1.0 - f), 1.0);
        } else {
          vec3 c = mix(face, ec, e);
          gl_FragColor = vec4(mix(c, uBg, f * (1.0 - e * 0.5)), 1.0);
        }
      }`,
  });
}

export function applyLook(mat, look, always) {
  const L = always ? LOOKS.b : look;
  const u = mat.uniforms;
  u.uFace.value.set(L.face); u.uFaceA.value = L.faceA; u.uWidth.value = look.width; u.uHalo.value = look.halo; u.uAdd.value = L.add ? 1 : 0; u.uEdgeK.value = L.edgeK ?? 1;
  mat.transparent = L.add; mat.depthWrite = !L.add;
  mat.blending = L.add ? THREE.AdditiveBlending : THREE.NormalBlending;
  mat.needsUpdate = true;
}

// ---------- 地面（10 m と 100 m の格子） ----------
function groundMesh(half) {
  const g = new THREE.PlaneGeometry(half * 2 + 1200, half * 2 + 1200);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({
    uniforms: { uBg: { value: BG }, uFog: { value: FOG }, uHalf: HALF },
    vertexShader: /* glsl */`
      varying vec2 vXZ; varying float vDist;
      void main() { vXZ = position.xz; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */`
      ${COMMON}
      varying vec2 vXZ; varying float vDist;
      float grid(vec2 p, float step) { vec2 q = abs(fract(p / step - 0.5) - 0.5) * step / max(fwidth(p), vec2(1e-4)); return 1.0 - min(min(q.x, q.y), 1.0); }
      void main() {
        float g = grid(vXZ, 10.0) * 0.25 + grid(vXZ, 100.0) * 0.45;
        vec3 c = vec3(0.025, 0.05, 0.11) + vec3(0.12, 0.35, 0.7) * g;
        gl_FragColor = vec4(mix(c, uBg, fogK(vDist, vXZ)), 1.0);
      }`,
  });
  return new THREE.Mesh(g, m);
}

// ---------- 道・線路・高架（地面の上の光る帯） ----------
const ROAD_W = { motorway: 12, trunk: 11, primary: 10, secondary: 9, tertiary: 8, minor: 5.5, service: 4, track: 3, path: 2.2, rail: 3, transit: 3 };
const KIND_COL = [new THREE.Color(0x3f8fd8), new THREE.Color(0xff5fd2), new THREE.Color(0xffc640)]; // 道・線路・高架
function roadMesh(roads) {
  const P = [], A = [], C = [];
  for (const r of roads) {
    const rail = r.c === 'rail' || r.c === 'transit';
    const kind = r.b === 'bridge' ? 2 : rail ? 1 : 0;
    const w = (ROAD_W[r.c] ?? 4) / 2, y = 0.02 + kind * 0.01, col = KIND_COL[kind];
    const p = r.p, n = p.length / 2;
    for (let i = 0; i < n - 1; i++) {
      let x0 = p[i * 2], z0 = -p[i * 2 + 1], x1 = p[i * 2 + 2], z1 = -p[i * 2 + 3];
      const L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.01) continue;
      const ux = (x1 - x0) / L, uz = (z1 - z0) / L, nx = -uz * w, nz = ux * w;
      const ex = ux * w * 0.5, ez = uz * w * 0.5; // つなぎ目のすきまを埋める
      x0 -= ex; z0 -= ez; x1 += ex; z1 += ez;
      const q = [[x0 + nx, z0 + nz, 1], [x0 - nx, z0 - nz, -1], [x1 - nx, z1 - nz, -1], [x0 + nx, z0 + nz, 1], [x1 - nx, z1 - nz, -1], [x1 + nx, z1 + nz, 1]];
      for (const [x, z, a] of q) { P.push(x, y, z); A.push(a, w); C.push(col.r, col.g, col.b); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('aAcross', new THREE.Float32BufferAttribute(A, 2));
  g.setAttribute('aCol', new THREE.Float32BufferAttribute(C, 3));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { uBg: { value: BG }, uFog: { value: FOG }, uHalf: HALF },
    vertexShader: /* glsl */`
      attribute vec2 aAcross; attribute vec3 aCol; varying vec2 vA; varying vec3 vCol; varying float vDist; varying vec2 vXZ;
      void main() { vXZ = position.xz; vA = aAcross; vCol = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */`
      ${COMMON}
      varying vec2 vA; varying vec3 vCol; varying float vDist; varying vec2 vXZ;
      void main() {
        float x = abs(vA.x) * vA.y;                     // 真ん中からの m
        float fw = max(fwidth(x), 1e-4);
        float core = 1.0 - smoothstep(0.12, 0.12 + fw * 1.5, x);   // 真ん中の細い線（遠くでも 1 画素は残る）
        float side = 1.0 - smoothstep(vA.y - fw * 1.5, vA.y, x);   // 帯の両ふち
        float fill = 0.10;
        float a = max(core, max(side * 0.0, fill)) * (1.0 - fogK(vDist, vXZ));
        gl_FragColor = vec4(vCol * (0.4 + 1.4 * core), a);
      }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = 2;
  return mesh;
}

function waterMesh(water) {
  const P = [];
  for (const w of water) {
    const pts = []; for (let i = 0; i < w.length; i += 2) pts.push(new THREE.Vector2(w[i], w[i + 1]));
    if (pts.length < 3) continue;
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(pts, [])) for (const k of [a, b, c]) P.push(pts[k].x, 0.01, -pts[k].y);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uBg: { value: BG }, uFog: { value: FOG }, uHalf: HALF, uCol: { value: new THREE.Color(0x0f3f8f) } },
    vertexShader: /* glsl */`
      varying float vDist; varying vec2 vXZ;
      void main() { vXZ = position.xz; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */`
      ${COMMON}
      uniform vec3 uCol; varying float vDist; varying vec2 vXZ;
      void main() { gl_FragColor = vec4(uCol, 0.35 * (1.0 - fogK(vDist, vXZ))); }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = 1;
  return mesh;
}

// ---------- 浮かぶ文字（駅の名前） ----------
export function label(text, h = 9) {
  const cv = document.createElement('canvas'), cx = cv.getContext('2d');
  const fs = 64, font = `700 ${fs}px "Zen Kaku Gothic New","Hiragino Sans","Yu Gothic UI",sans-serif`;
  cx.font = font; const w = Math.ceil(cx.measureText(text).width) + 48;
  cv.width = w; cv.height = fs + 40;
  cx.font = font; cx.textBaseline = 'middle'; cx.textAlign = 'center';
  cx.shadowColor = '#2a9fd8'; cx.shadowBlur = 14; cx.fillStyle = '#a8e2ff';
  cx.fillText(text, w / 2, cv.height / 2);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
  s.scale.set(h * w / cv.height, h, 1);
  s.renderOrder = 5;
  return s;
}

// ---------- まとめ ----------
export function buildCity(pack) {
  HALF.value = pack.meta.half;
  const group = new THREE.Group();
  const solid = buildingGeometry(pack.bldgs, b => !b.pass);
  const pass = buildingGeometry(pack.bldgs, b => b.pass);
  const matSolid = buildingMaterial(), matPass = buildingMaterial();
  const solidMesh = new THREE.Mesh(solid, matSolid), passMesh = new THREE.Mesh(pass, matPass);
  passMesh.renderOrder = 3;
  group.add(groundMesh(pack.meta.half), waterMesh(pack.water), roadMesh(pack.roads), solidMesh, passMesh);
  return { group, solidMesh, passMesh, mats: [matSolid, matPass] };
}
