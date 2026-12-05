// 街のデータ（tools/a1-pack.mjs が作る JSON）から、光る箱・地面・道を作る。
// 座標: three の x = 東、y = 上、z = −北（m）。
import * as THREE from 'three';

// 色の組（青い街・緑の街）。道・線路・高架の3色は凡例と同じ
export const PALS = {
  blue: { bg: 0x08132a, top: 0x02040b, edge: 0x4fd6ff, sel: 0xffe2a8, grid: 0x5aa0e8, base: 0x07101f, road: [0x3f8fd8, 0xff5fd2, 0xffc640], water: 0x0f3f8f, label: 0xa8e2ff },
  photo: { bg: 0xc4d2df, top: 0x5f93cf, edge: 0x2a2f36, sel: 0xffb13b, grid: 0x000000, base: 0x000000, road: [0x3f8fd8, 0xff5fd2, 0xffc640], water: 0x000000, label: 0xffffff },
  green: { bg: 0x03100a, top: 0x000201, edge: 0x3cff7e, sel: 0xf2ffe0, grid: 0x2fbf5c, base: 0x020a05, road: [0x1f9e4c, 0xb8ff3c, 0xfff27a], water: 0x0b3a22, label: 0x5fc983 },
};
// 光らせ方の3案（画面の中で切りかえる）。rain = 壁を流れ落ちる数字（その建物の測った高さと調べた年）
export const LOOKS = {
  // mode 0 = 箱を描く、1〜3 = 面も線も描かない（すけて、壁は数字・足もとの光・スキャンだけで伝える）
  m: { name: 'データの雨', pal: 'green', mode: 0, add: false, face: 0x02120a, faceA: 1.0, width: 1.0, halo: 0.15, rain: 1, rainBg: 0.07, near: [35, 150], bloom: [0.8, 0.15, 0.55] },
  w: { name: '文字の滝', pal: 'green', mode: 1, rain: 1, rainBg: 0.0, near: [20, 85], base: 0.0, refl: 0.32, bloom: [0.75, 0.2, 0.45] },
  s: { name: 'スキャン', pal: 'green', mode: 2, rain: 0.2, rainBg: 0.0, near: [10, 35], base: 0.0, refl: 0.25, bloom: [0.8, 0.2, 0.45] },
  p: { name: '写真', pal: 'photo', mode: 4, rain: 0, near: [1, 2], bloom: [0, 0, 1] },
  n: { name: '近くだけ', pal: 'green', mode: 3, rain: 1, rainBg: 0.04, near: [10, 32], base: 0.0, refl: 0.3, bloom: [0.75, 0.2, 0.45] },
};
export const BG = new THREE.Color(PALS.blue.bg);
const FOG = 380; // m（このあたりで紺に溶ける）
const U = { // いくつもの材質で同じものを使う
  bg: { value: BG }, fog: { value: FOG }, half: { value: 600 }, time: { value: 0 }, mode: { value: 0 }, top: { value: new THREE.Color() }, roadK: { value: 1 },
  photo: { value: null }, photoOn: { value: 0 }, photoBox: { value: new THREE.Vector4(-1, -1, 1, 1) }, cam: { value: new THREE.Vector3() },
  grid: { value: new THREE.Color() }, base: { value: new THREE.Color() }, water: { value: new THREE.Color() },
  road: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] },
};

const COMMON = /* glsl */`
  uniform vec3 uBg; uniform float uFog, uHalf;
  // カメラからの距離の霧＋読みこんだ範囲の端へ近いほど濃い霧（データの切れ目を見せない）
  float fogK(float d, vec2 xz) {
    float x = d / uFog, e = max(abs(xz.x), abs(xz.y));
    return max(1.0 - exp(-x * x), smoothstep(uHalf - 220.0, uHalf - 10.0, e));
  }
`;
const fogU = () => ({ uBg: U.bg, uFog: U.fog, uHalf: U.half });

// ---------- 流れ落ちる文字（0〜9 . m /）。映画の文字は写さず、数字だけを自前で描く ----------
const GLYPHS = '0123456789.m/';
function glyphTexture() {
  const W = 48, H = 64, cv = document.createElement('canvas');
  cv.width = W * GLYPHS.length; cv.height = H;
  const cx = cv.getContext('2d');
  cx.fillStyle = '#fff'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  cx.font = `500 52px "IBM Plex Mono", "Consolas", monospace`;
  [...GLYPHS].forEach((ch, i) => cx.fillText(ch, W * i + W / 2, H / 2 + 2));
  const t = new THREE.CanvasTexture(cv);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
  return t;
}

// ---------- 建物 ----------
function buildingGeometry(bldgs, pick) {
  const P = [], E = [], B = [], D = [];
  const push = (x, y, z, s, t, L, H, id, d0, d1) => { P.push(x, y, -z); E.push(s, t, L, H); B.push(id); D.push(d0, d1); };
  bldgs.forEach((b, id) => {
    if (!pick(b)) return;
    const H = b.h > 0 ? b.h : b.z; // カードに出す測った高さ（measuredHeight）で箱を立てる
    const h10 = Math.round(H * 10), yr = b.y || 0; // 壁を流れる数字のもと
    for (const r of b.r) {
      const n = r.length / 2;
      let area = 0; // 輪の向き（左回りなら正）
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += r[i * 2] * r[j * 2 + 1] - r[j * 2] * r[i * 2 + 1]; }
      for (let i = 0; i < n; i++) {
        let x0 = r[i * 2], y0 = r[i * 2 + 1], j = (i + 1) % n, x1 = r[j * 2], y1 = r[j * 2 + 1];
        if (area < 0) { [x0, x1] = [x1, x0]; [y0, y1] = [y1, y0]; } // 外から見て s が右へふえる向きにそろえる（数字が裏返らない）
        const L = Math.hypot(x1 - x0, y1 - y0);
        if (L < 0.05) continue;
        // 壁の四角 = 三角形2つ。(s, t) は壁の上の m（輪郭までの距離を画面の画素で測るため）
        push(x0, 0, y0, 0, 0, L, H, id, h10, yr); push(x1, 0, y1, L, 0, L, H, id, h10, yr); push(x1, H, y1, L, H, L, H, id, h10, yr);
        push(x0, 0, y0, 0, 0, L, H, id, h10, yr); push(x1, H, y1, L, H, L, H, id, h10, yr); push(x0, H, y0, 0, H, L, H, id, h10, yr);
      }
    }
    for (let k = 0; k < b.t.length; k++) { // 屋根（輪郭は壁の上のふちが描く）
      const i = b.t[k];
      push(b.p[i * 2], H, b.p[i * 2 + 1], 0, H, -1, H, id, h10, yr);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(E, 4));
  g.setAttribute('aBid', new THREE.Float32BufferAttribute(B, 1));
  g.setAttribute('aData', new THREE.Float32BufferAttribute(D, 2));
  g.computeBoundingSphere();
  return g;
}

function buildingMaterial(glyph) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      ...fogU(), uTime: U.time, uGlyph: { value: glyph }, uMode: U.mode, uCam: U.cam,
      uRainBg: { value: 0.07 }, uNear: { value: new THREE.Vector2(35, 150) }, uBaseK: { value: 0 }, uRefl: { value: 0 }, uReflK: { value: 0.3 }, uAlpha: { value: 1 },
      uPhoto: U.photo, uPhotoOn: U.photoOn, uPhotoBox: U.photoBox,
      uFace: { value: new THREE.Color() }, uFaceA: { value: 1 }, uEdge: { value: new THREE.Color() },
      uWidth: { value: 1.5 }, uHalo: { value: 0.4 }, uAdd: { value: 0 }, uEdgeK: { value: 1 }, uRain: { value: 0 },
      uSel: { value: -1 }, uSelCol: { value: new THREE.Color() }, uDpr: { value: 1 },
    },
    vertexShader: /* glsl */`
      attribute vec4 aEdge; attribute float aBid; attribute vec2 aData;
      varying vec4 vEdge; varying float vBid; varying float vDist; varying float vY; varying vec2 vXZ; varying vec2 vData;
      void main() {
        vEdge = aEdge; vBid = aBid; vY = position.y; vXZ = position.xz; vData = aData;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vDist = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      ${COMMON}
      uniform vec3 uFace, uEdge, uSelCol, uCam; uniform float uFaceA, uWidth, uHalo, uAdd, uSel, uDpr, uEdgeK, uRain, uTime, uMode, uRainBg, uBaseK, uRefl, uReflK, uAlpha, uPhotoOn;
      uniform sampler2D uPhoto; uniform vec4 uPhotoBox; uniform vec2 uNear;
      uniform sampler2D uGlyph;
      varying vec4 vEdge; varying float vBid; varying float vDist; varying float vY; varying vec2 vXZ; varying vec2 vData;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      // 壁の上の数字の並び: 「12.3m/2023/」（その建物の測った高さと調べた年）をくり返す
      float glyphIndex(float k) {
        float H = vData.x, Y = vData.y;
        if (k < 0.5) return mod(floor(H / 100.0), 10.0);
        if (k < 1.5) return mod(floor(H / 10.0), 10.0);
        if (k < 2.5) return 10.0;
        if (k < 3.5) return mod(H, 10.0);
        if (k < 4.5) return 11.0;
        if (k < 5.5) return 12.0;
        if (k < 9.5) return mod(floor(Y / pow(10.0, 9.0 - k)), 10.0);
        return 12.0;
      }
      // 流れ落ちる数字（明るさ）。列ごとに速さがちがう
      float rain(vec2 st, float rowsH, out float head) {
        vec2 cell = vec2(0.6, 0.85);
        vec2 cst = st / cell, c = floor(cst), lp = fract(cst);
        float rows = floor(rowsH / cell.y);
        float seed = hash(vec2(c.x + vBid * 7.31, vBid * 1.37));
        float sp = 2.5 + 6.0 * seed;                       // 1 秒に何行おりるか
        float span = rows + 16.0;
        float hd = mod(uTime * sp + seed * 97.0, span);    // いまの頭（上から何行目）
        float dd = hd - (rows - 1.0 - c.y);                // 頭が通ってから何行
        float trail = (dd >= 0.0 && dd < 14.0) ? 1.0 - dd / 14.0 : 0.0;
        head = (dd >= 0.0 && dd < 1.0) ? 1.0 : 0.0;
        float k = mod(c.y + floor(seed * 11.0), 11.0);
        vec2 uv = vec2((glyphIndex(k) + lp.x) / 13.0, lp.y);
        float a = textureGrad(uGlyph, uv, dFdx(cst) / vec2(13.0, 1.0), dFdy(cst) / vec2(13.0, 1.0)).a;
        return a * (uRainBg + (1.0 - uRainBg) * trail);    // 頭が通っていない所もうすく見える（案による）
      }
      // 自分から広がる光の輪（スキャン）: 輪の上と、通ったあとの残り火
      float scanAt(vec2 xz) {
        float R = mod(uTime * 28.0, 160.0), x = distance(xz, uCam.xz) - R;
        return (exp(-x * x / 0.8) + (x < 0.0 ? 0.3 * exp(x / 9.0) : 0.0)) * (1.0 - R / 160.0);
      }
      void main() {
        bool sel = abs(vBid - uSel) < 0.5;
        if (uMode > 3.5) {
          // 写真: 屋根は空中写真、壁は灰色に日の当たり方の陰。輪郭はうすい線
          vec3 wp = vec3(vXZ.x, vY, vXZ.y);
          vec3 nrm = normalize(cross(dFdx(wp), dFdy(wp)));
          float lit = 0.55 + 0.45 * abs(dot(nrm, normalize(vec3(0.45, 0.8, 0.35))));
          vec3 c = vec3(0.70, 0.71, 0.72) * lit * (0.78 + 0.22 * clamp(vY / 8.0, 0.0, 1.0));
          if (vEdge.z < 0.0 && uPhotoOn > 0.5) {
            vec2 uv = vec2((vXZ.x - uPhotoBox.x) / (uPhotoBox.z - uPhotoBox.x), (-vXZ.y - uPhotoBox.y) / (uPhotoBox.w - uPhotoBox.y));
            c = texture2D(uPhoto, uv).rgb;
          }
          if (vEdge.z > 0.0) {
            vec2 st = vEdge.xy, fw = max(fwidth(st), vec2(1e-4));
            float d = min(min(st.x, vEdge.z - st.x) / fw.x, min(st.y, vEdge.w - st.y) / fw.y) / uDpr;
            c *= 1.0 - 0.35 * (1.0 - smoothstep(0.4, 1.4, d));
          }
          if (sel) c = mix(c, uSelCol, 0.45);
          gl_FragColor = vec4(mix(c, uBg, fogK(vDist, vXZ)), uAlpha);
          return;
        }
        if (uMode > 0.5) {
          // 面も線も描かない。壁は 数字の雨・足もとにたまる光・スキャンの輪 だけで見せる（外向きの面だけ）
          if (vEdge.z < 0.0) discard; // 屋根は描かない
          vec2 st = vEdge.xy;
          float near = 1.0 - smoothstep(uNear.x, uNear.y, vDist);
          float hd = 0.0, rn = rain(st, vEdge.w, hd) * uRain * near;
          float base = uBaseK * exp(-st.y / 0.7) * (0.12 + 0.88 * near); // 足もとにたまる光（遠くは弱く: 重なって白く飛ばない）
          float sc = uMode > 1.5 && uMode < 2.5 ? scanAt(vXZ) * 1.6 * (1.0 - smoothstep(0.0, 25.0, st.y) * 0.5) : 0.0;
          float f = fogK(vDist, vXZ);
          vec3 col = sel ? uSelCol : uEdge;
          if (sel) { rn = max(rn, rain(st, vEdge.w, hd) * 0.8); base *= 2.0; }
          vec3 c = col * (rn * (1.0 + hd) + base + sc) + vec3(0.85, 1.0, 0.9) * hd * rn * 0.6;
          // 映り込み（地面の下にさかさに描いたもの）: 深いほど早く消え、ゆっくりゆらぐ＝データの水面
          if (uRefl > 0.5) c *= uReflK * exp(-vY / 4.0) * (0.75 + 0.25 * sin(vXZ.x * 0.9 + uTime * 1.3) * sin(vXZ.y * 0.7 - uTime));
          gl_FragColor = vec4(c * (1.0 - f), 1.0);
          return;
        }
        float edge = 0.0, halo = 0.0, rn = 0.0, head = 0.0;
        if (vEdge.z > 0.0) {
          vec2 st = vEdge.xy, fw = max(fwidth(st), vec2(1e-4));
          float d = min(min(st.x, vEdge.z - st.x) / fw.x, min(st.y, vEdge.w - st.y) / fw.y) / uDpr; // 画素（CSS px）
          edge = 1.0 - smoothstep(uWidth - 0.6, uWidth + 0.6, d);
          halo = uHalo * exp(-d / (uWidth * 4.0));
          if (uRain > 0.0) {
            rn = rain(st, vEdge.w, head) * uRain * (1.0 - smoothstep(uNear.x, uNear.y, vDist));
          } else {
            // 近くの壁だけ、2 m ごとのうすい目盛り（ものさし。階の線ではない）
            vec2 q = abs(fract(st / 2.0 - 0.5) - 0.5) * 2.0 / fw;
            float gl = 1.0 - min(min(q.x, q.y), 1.0);
            vec2 q1 = abs(fract(st - 0.5) - 0.5) / fw;
            float g1 = 1.0 - min(min(q1.x, q1.y), 1.0);
            halo = max(halo, max(gl * 0.22 * (1.0 - smoothstep(8.0, 30.0, vDist)), g1 * 0.45 * (1.0 - smoothstep(2.0, 6.0, vDist)))); // とても近いと 1 m ごと
          }
        }
        vec3 ec = sel ? uSelCol : uEdge;
        float up = clamp(vY / 45.0, 0.0, 1.0);
        vec3 face = uFace * (0.6 + 0.6 * up) * (sel ? 2.2 : 1.0);
        if (vEdge.z < 0.0) face *= 1.35; // 屋根は少し明るく
        float f = fogK(vDist, vXZ);
        float e = max(edge, halo) * (1.0 - f * 0.92);
        vec3 rc = mix(ec, vec3(0.85, 1.0, 0.9), head * 0.7) * rn * (1.0 + head) * (1.0 - f);
        ec *= 1.0 + 0.7 * edge; // 線の芯は明るく（ブルームがここだけにじむ）
        if (uAdd > 0.5) {
          gl_FragColor = vec4((face * uFaceA + ec * e * (sel ? 1.0 : uEdgeK)) * (1.0 - f) + rc, 1.0);
        } else {
          vec3 c = mix(face, ec, e);
          gl_FragColor = vec4(mix(c, uBg, f * (1.0 - e * 0.5)) + rc, 1.0);
        }
      }`,
  });
}

// pass = 駅の箱（通りぬけられる）: 箱を描く案では いつも すける見た目
function applyLook(mat, look, pass) {
  const P = PALS[look.pal], u = mat.uniforms, ghost = look.mode > 0 && look.mode < 4, photo = look.mode === 4;
  const add = !photo && (ghost || pass || look.add);
  u.uFace.value.set(pass ? (look.pal === 'green' ? 0x0c5a2a : 0x123a8a) : (look.face ?? 0));
  u.uFaceA.value = pass ? 0.07 : (look.faceA ?? 0);
  u.uWidth.value = look.width ?? 1; u.uHalo.value = look.halo ?? 0; u.uAdd.value = add ? 1 : 0;
  u.uEdgeK.value = pass ? 0.3 : (look.edgeK ?? 1);
  u.uRain.value = pass && !ghost ? look.rain * 0.5 : look.rain;
  u.uRainBg.value = look.rainBg ?? 0; u.uNear.value.set(...look.near); u.uBaseK.value = look.base ?? 0;
  u.uEdge.value.set(P.edge); u.uSelCol.value.set(P.sel);
  u.uAlpha.value = photo && pass ? 0.4 : 1; // 写真では駅の箱（通りぬけられる）をうすく
  mat.transparent = add || (photo && pass); mat.depthWrite = !mat.transparent;
  mat.blending = add ? THREE.AdditiveBlending : THREE.NormalBlending;
  mat.side = ghost ? THREE.FrontSide : THREE.DoubleSide; // 外向きの面だけ（裏から重ならない）
  mat.needsUpdate = true;
}

// ---------- 地面（10 m と 100 m の格子） ----------
function groundMesh(half) {
  const g = new THREE.PlaneGeometry(half * 2 + 1200, half * 2 + 1200);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({
    uniforms: { ...fogU(), uGrid: U.grid, uBase: U.base, uMode: U.mode, uCam: U.cam, uTime: U.time, uPhoto: U.photo, uPhotoOn: U.photoOn, uPhotoBox: U.photoBox },
    vertexShader: /* glsl */`
      varying vec2 vXZ; varying float vDist;
      void main() { vXZ = position.xz; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */`
      ${COMMON}
      uniform vec3 uGrid, uBase, uCam; uniform float uMode, uTime, uPhotoOn; uniform sampler2D uPhoto; uniform vec4 uPhotoBox;
      varying vec2 vXZ; varying float vDist;
      float grid(vec2 p, float step) { vec2 q = abs(fract(p / step - 0.5) - 0.5) * step / max(fwidth(p), vec2(1e-4)); return 1.0 - min(min(q.x, q.y), 1.0); }
      void main() {
        float g = grid(vXZ, 10.0) * 0.25 + grid(vXZ, 100.0) * 0.45;
        if (uMode > 0.5) g = (grid(vXZ, 10.0) * 0.13 + grid(vXZ, 50.0) * 0.06) * (1.0 - smoothstep(6.0, 45.0, vDist)); // 格子は足もとだけ、うっすら
        vec3 c = uBase + uGrid * 0.55 * g;
        if (uMode > 3.5) { // 写真: 地面は空中写真（読みこむまでは灰色）
          vec2 uv = vec2((vXZ.x - uPhotoBox.x) / (uPhotoBox.z - uPhotoBox.x), (-vXZ.y - uPhotoBox.y) / (uPhotoBox.w - uPhotoBox.y));
          c = uPhotoOn > 0.5 && uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0 ? texture2D(uPhoto, uv).rgb : vec3(0.42, 0.43, 0.44);
        }
        if (uMode > 1.5 && uMode < 2.5) { // スキャンの輪は地面も通る
          float R = mod(uTime * 28.0, 160.0), x = distance(vXZ, uCam.xz) - R;
          c += uGrid * (1.4 * exp(-x * x / 0.8) + (x < 0.0 ? 0.25 * exp(x / 9.0) : 0.0)) * (1.0 - R / 160.0);
        }
        gl_FragColor = vec4(mix(c, uBg, fogK(vDist, vXZ)), 1.0);
      }`,
  });
  m.depthWrite = false; // 映り込み（地面の下）が見えるように
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = -1;
  return mesh;
}

// ---------- 空（上は暗く、地平線は霧と同じ色: 地平線の線を見せない） ----------
function skyMesh() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    uniforms: { uBg: U.bg, uTop: U.top },
    vertexShader: /* glsl */`
      varying vec3 vP;
      void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform vec3 uBg, uTop; varying vec3 vP;
      void main() { float h = normalize(vP).y; gl_FragColor = vec4(mix(uBg, uTop, smoothstep(0.0, 0.45, h)), 1.0); }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), m);
  mesh.renderOrder = -2; mesh.frustumCulled = false;
  return mesh;
}

// ---------- 道・線路・高架（地面の上の光る帯） ----------
const ROAD_W = { motorway: 12, trunk: 11, primary: 10, secondary: 9, tertiary: 8, minor: 5.5, service: 4, track: 3, path: 2.2, rail: 3, transit: 3 };
function roadMesh(roads) {
  const P = [], A = [];
  for (const r of roads) {
    const rail = r.c === 'rail' || r.c === 'transit';
    const kind = r.b === 'bridge' ? 2 : rail ? 1 : 0; // 道・線路・高架
    const w = (ROAD_W[r.c] ?? 4) / 2, y = 0.02 + kind * 0.01;
    const p = r.p, n = p.length / 2;
    for (let i = 0; i < n - 1; i++) {
      let x0 = p[i * 2], z0 = -p[i * 2 + 1], x1 = p[i * 2 + 2], z1 = -p[i * 2 + 3];
      const L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.01) continue;
      const ux = (x1 - x0) / L, uz = (z1 - z0) / L, nx = -uz * w, nz = ux * w;
      const ex = ux * w * 0.5, ez = uz * w * 0.5; // つなぎ目のすきまを埋める
      x0 -= ex; z0 -= ez; x1 += ex; z1 += ez;
      const q = [[x0 + nx, z0 + nz, 1], [x0 - nx, z0 - nz, -1], [x1 - nx, z1 - nz, -1], [x0 + nx, z0 + nz, 1], [x1 - nx, z1 - nz, -1], [x1 + nx, z1 + nz, 1]];
      for (const [x, z, a] of q) { P.push(x, y, z); A.push(a, w, kind); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('aAcross', new THREE.Float32BufferAttribute(A, 3));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { ...fogU(), uRoad: U.road, uRoadK: U.roadK },
    vertexShader: /* glsl */`
      attribute vec3 aAcross; uniform vec3 uRoad[3]; varying vec2 vA; varying vec3 vCol; varying float vDist; varying vec2 vXZ;
      void main() {
        vXZ = position.xz; vA = aAcross.xy;
        vCol = aAcross.z < 0.5 ? uRoad[0] : aAcross.z < 1.5 ? uRoad[1] : uRoad[2];
        vec4 mv = modelViewMatrix * vec4(position, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      ${COMMON}
      uniform float uRoadK;
      varying vec2 vA; varying vec3 vCol; varying float vDist; varying vec2 vXZ;
      void main() {
        float x = abs(vA.x) * vA.y;                     // 真ん中からの m
        float fw = max(fwidth(x), 1e-4);
        float core = 1.0 - smoothstep(0.12, 0.12 + fw * 1.5, x);   // 真ん中の細い線（遠くでも 1 画素は残る）
        float a = max(core, 0.10) * (1.0 - fogK(vDist, vXZ)) * uRoadK;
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
    uniforms: { ...fogU(), uCol: U.water },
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

// ---------- 浮かぶ文字（駅の名前）。色は材質の色でかける ----------
export function label(text, h = 9) {
  const cv = document.createElement('canvas'), cx = cv.getContext('2d');
  const fs = 64, font = `700 ${fs}px "Zen Kaku Gothic New","Hiragino Sans","Yu Gothic UI",sans-serif`;
  cx.font = font; const w = Math.ceil(cx.measureText(text).width) + 48;
  cv.width = w; cv.height = fs + 40;
  cx.font = font; cx.textBaseline = 'middle'; cx.textAlign = 'center';
  cx.shadowColor = '#ffffff'; cx.shadowBlur = 14; cx.fillStyle = '#ffffff';
  cx.fillText(text, w / 2, cv.height / 2);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
  s.scale.set(h * w / cv.height, h, 1);
  s.renderOrder = 5;
  return s;
}

// ---------- 空中写真（国土地理院 シームレス空中写真、ズーム 18）を 1 枚の絵にする ----------
// 狭い範囲なので、東・北（m）と経緯度は原点のまわりの一次式で行き来する
export async function loadPhoto(meta, onDone) {
  const o = meta.origin, D = Math.PI / 180, phi = o.lat * D;
  const mLat = 111132.954 - 559.822 * Math.cos(2 * phi) + 1.175 * Math.cos(4 * phi);
  const mLon = (Math.PI / 180) * 6378137 * Math.cos(phi) / Math.sqrt(1 - 0.00669438 * Math.sin(phi) ** 2);
  const Z = 18, N = 2 ** Z, h = meta.half + 60;
  const tx = lon => (lon + 180) / 360 * N, ty = lat => (1 - Math.log(Math.tan(lat * D) + 1 / Math.cos(lat * D)) / Math.PI) / 2 * N;
  const lon2 = x => x / N * 360 - 180, lat2 = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / N))) / D;
  const x0 = Math.floor(tx(o.lon - h / mLon)), x1 = Math.floor(tx(o.lon + h / mLon));
  const y0 = Math.floor(ty(o.lat + h / mLat)), y1 = Math.floor(ty(o.lat - h / mLat));
  const W = (x1 - x0 + 1) * 256, H = (y1 - y0 + 1) * 256;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const cx = cv.getContext('2d');
  const jobs = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) jobs.push([x, y]);
  let k = 0;
  const one = async () => {
    while (k < jobs.length) {
      const [x, y] = jobs[k++];
      await new Promise(res => {
        const im = new Image(); im.crossOrigin = 'anonymous';
        im.onload = () => { cx.drawImage(im, (x - x0) * 256, (y - y0) * 256); res(); };
        im.onerror = res;
        im.src = `https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/${Z}/${x}/${y}.jpg`;
      });
    }
  };
  await Promise.all([one(), one(), one(), one()]); // 同時に 4 本まで
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  // 絵の四すみ → 東・北（m）
  const eW = (lon2(x0) - o.lon) * mLon, eE = (lon2(x1 + 1) - o.lon) * mLon;
  const nN = (lat2(y0) - o.lat) * mLat, nS = (lat2(y1 + 1) - o.lat) * mLat;
  U.photo.value = tex; U.photoBox.value.set(eW, nS, eE, nN); U.photoOn.value = 1;
  onDone?.({ tiles: jobs.length, size: [W, H] });
}

// ---------- まとめ ----------
export function buildCity(pack) {
  U.half.value = pack.meta.half;
  const glyph = glyphTexture();
  const group = new THREE.Group();
  const solid = buildingGeometry(pack.bldgs, b => !b.pass);
  const pass = buildingGeometry(pack.bldgs, b => b.pass);
  const matSolid = buildingMaterial(glyph), matPass = buildingMaterial(glyph);
  const solidMesh = new THREE.Mesh(solid, matSolid), passMesh = new THREE.Mesh(pass, matPass);
  passMesh.renderOrder = 3;
  // 映り込み: 同じ形を上下さかさに。uniform は元の材質と同じものを使う（選んだ建物も映る）
  const mirror = (geo, mat) => {
    const m = new THREE.ShaderMaterial({ vertexShader: mat.vertexShader, fragmentShader: mat.fragmentShader, uniforms: { ...mat.uniforms, uRefl: { value: 1 }, uReflK: { value: 0.3 } } });
    const mesh = new THREE.Mesh(geo, m); mesh.scale.y = -1; mesh.renderOrder = 1;
    return mesh;
  };
  const reflSolid = mirror(solid, matSolid), reflPass = mirror(pass, matPass);
  const sky = skyMesh();
  const water = waterMesh(pack.water), roads = roadMesh(pack.roads);
  group.add(sky, groundMesh(pack.meta.half), water, roads, reflSolid, reflPass, solidMesh, passMesh);
  return {
    group, solidMesh, passMesh, mats: [matSolid, matPass],
    setLook(look) {
      const P = PALS[look.pal];
      BG.set(P.bg); U.grid.value.set(P.grid); U.base.value.set(P.base); U.water.value.set(P.water);
      P.road.forEach((c, i) => U.road.value[i].set(c));
      U.mode.value = look.mode; U.top.value.set(P.top); U.roadK.value = look.mode === 4 ? 0 : look.mode > 0 ? 0.55 : 1;
      applyLook(matSolid, look, false); applyLook(matPass, look, true);
      water.visible = roads.visible = look.mode !== 4; // 写真では写真の道・川を見せる
      for (const [r, pass] of [[reflSolid, false], [reflPass, true]]) {
        applyLook(r.material, look, pass);
        r.material.uniforms.uReflK.value = look.refl ?? 0;
        r.visible = look.mode > 0 && !!look.refl;
      }
      return P;
    },
    tick(t, e, n) { U.time.value = t; U.cam.value.set(e, 0, -n); sky.position.set(e, 0, -n); },
  };
}
