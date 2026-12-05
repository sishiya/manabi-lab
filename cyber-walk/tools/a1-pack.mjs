// 段階A1: A0 で作った out/a0.json を、画面が読む小さな街のデータ（1 つの JSON）にする。
//   node cyber-walk/tools/a1-pack.mjs [cyber-walk/tools/places/<id>.json]  → cyber-walk/data/<id>.json
// 座標は駅を原点にした 東・北（m）。高さは地面（箱の底の中央値）からの m。
// 建物: 屋根の三角形 → まわりの線（輪）に直し、まっすぐ続く点は間引く。壁は画面で輪から作る。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const cfgPath = path.resolve(process.argv[2] || path.join(HERE, 'places', 'shibuya.json'));
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
const id = cfg.id;
const A0 = JSON.parse(fs.readFileSync(path.join(HERE, 'out', id + '-a0.json'), 'utf8'));
const outPath = path.resolve(process.argv[3] || path.join(ROOT, 'data', id + '.json'));

const G = A0.summary.ground.z0_median;
const r1 = v => Math.round(v * 10) / 10;           // 10 cm
const HOW = { '点群から取得_中央値': 0, '航空写真図化_最高高さ': 1, '取得不可のため一律値（3m）': 2 };

// ---- 屋根の三角形 → 点・三角形の番号・まわりの輪 ----
function roofToRings(tris) {
  const key = p => Math.round(p[0] * 20) + ',' + Math.round(p[1] * 20); // 5 cm で同じ点
  const idx = new Map(), pts = [];
  const vi = p => { const k = key(p); if (!idx.has(k)) { idx.set(k, pts.length); pts.push(p); } return idx.get(k); };
  const T = tris.map(t => t.map(vi)).filter(t => t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]);
  const cnt = new Map();
  for (const t of T) for (let i = 0; i < 3; i++) {
    const a = t[i], b = t[(i + 1) % 3], k = a < b ? a + '_' + b : b + '_' + a;
    cnt.set(k, (cnt.get(k) || 0) + 1);
  }
  const adj = new Map();
  for (const [k, c] of cnt) if (c === 1) {
    const [a, b] = k.split('_').map(Number);
    (adj.get(a) || adj.set(a, []).get(a)).push(b);
    (adj.get(b) || adj.set(b, []).get(b)).push(a);
  }
  const used = new Set(), rings = [];
  const ek = (a, b) => a < b ? a + '_' + b : b + '_' + a;
  for (const [s, ns] of adj) for (const n0 of ns) {
    if (used.has(ek(s, n0))) continue;
    const ring = [s]; let prev = s, cur = n0; used.add(ek(s, n0));
    for (let guard = 0; cur !== s && guard < 10000; guard++) {
      ring.push(cur);
      const nx = (adj.get(cur) || []).find(m => m !== prev && !used.has(ek(cur, m)));
      if (nx === undefined) break;
      used.add(ek(cur, nx)); prev = cur; cur = nx;
    }
    if (ring.length >= 3) rings.push(simplify(ring.map(i => pts[i])));
  }
  return { pts, T, rings: rings.filter(r => r.length >= 3) };
}
// まっすぐ続く点（向きの変化 3° 未満、または 20 cm 未満の辺）を間引く
function simplify(r) {
  let out = r.slice(), changed = true;
  while (changed && out.length > 3) {
    changed = false;
    for (let i = 0; i < out.length && out.length > 3; i++) {
      const a = out[(i + out.length - 1) % out.length], b = out[i], c = out[(i + 1) % out.length];
      const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1];
      const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
      const sin = Math.abs(ux * vy - uy * vx) / (lu * lv || 1), dot = ux * vx + uy * vy;
      if (lu < 0.2 || (dot > 0 && sin < 0.052)) { out.splice(i, 1); changed = true; i--; }
    }
  }
  return out;
}
function inRing(x, y, r) {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const inRings = (x, y, rs) => rs.reduce((a, r) => a !== inRing(x, y, r), false);
function segDist(px, py, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / L));
  return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy);
}

// ---- 建物 ----
const bldgs = [];
let nPts = 0;
for (const b of A0.bldgs) {
  const { pts, T, rings } = roofToRings(b.tri);
  if (!rings.length) continue;
  const top = r1(b.z1 - G);
  if (top < 1) continue;
  const pass = !!(b.name && /駅$/.test(b.name)); // 駅の箱は通りぬけられる（データでは 1 つの箱、と画面で言う）
  bldgs.push({
    p: pts.flatMap(q => [r1(q[0]), r1(q[1])]),       // 屋根の点
    t: T.flat(),                                       // 屋根の三角形
    r: rings.map(rg => rg.flatMap(q => [r1(q[0]), r1(q[1])])), // まわりの輪
    z: top, h: b.h, m: HOW[b.how] ?? -1, y: +b.yr || 0, u: b.use || '', n: b.name || '', ...(pass ? { pass: 1 } : {}),
  });
  nPts += pts.length;
}

// ---- 最初に立つ場所: 駅の箱の外、まわりが開けた所。駅の方を向く ----
const allRings = bldgs.map(b => ({ b, rs: b.r.map(f => { const o = []; for (let i = 0; i < f.length; i += 2) o.push([f[i], f[i + 1]]); return o; }) }));
const passes = allRings.filter(x => x.b.pass);
const st = passes.find(x => x.b.n === cfg.name + '駅') || passes.sort((a, b) => Math.hypot(...a.rs[0][0]) - Math.hypot(...b.rs[0][0]))[0];
let start = { e: 0, n: 0, yaw: 0 };
if (st) {
  const ps = st.rs.flat(), cx = ps.reduce((s, p) => s + p[0], 0) / ps.length, cy = ps.reduce((s, p) => s + p[1], 0) / ps.length;
  const near = allRings.filter(x => !x.b.pass && x.rs[0].some(p => Math.hypot(p[0] - cx, p[1] - cy) < 400));
  const clearance = (x, y) => {
    let d = 1e9;
    for (const o of near) { if (inRings(x, y, o.rs)) return 0; for (const r of o.rs) for (let i = 0; i < r.length; i++) d = Math.min(d, segDist(x, y, r[i], r[(i + 1) % r.length])); }
    return d;
  };
  let best = null;
  for (let k = 0; k < 48; k++) {
    const th = k / 48 * Math.PI * 2, ux = Math.cos(th), uy = Math.sin(th);
    let s = 0; while (s < 400 && inRings(cx + ux * s, cy + uy * s, st.rs)) s += 1;
    const x = cx + ux * (s + 14), y = cy + uy * (s + 14);
    let ds = 1e9; for (const r of st.rs) for (let i = 0; i < r.length; i++) ds = Math.min(ds, segDist(x, y, r[i], r[(i + 1) % r.length]));
    const c = inRings(x, y, st.rs) ? 0 : Math.min(clearance(x, y), 8, ds); // 駅の箱の外で、箱からも離れる
    const score = c * 10 - (s + 14) * 0.2 - Math.hypot(x, y) * 0.1; // 開けている・駅の箱に近い・駅の点（原点）に近い
    if (!best || score > best.score) best = { x, y, score, c };
  }
  start = { e: r1(best.x), n: r1(best.y), look: [r1(cx), r1(cy)], clear: r1(best.c) };
}
// 設定に origin（例: 交差点のまん中）があれば、そこにいちばん近い開けた所に立ち、駅の方を向く
if (cfg.origin && st) {
  const all = allRings.filter(x => x.rs[0].some(p => Math.hypot(p[0], p[1]) < 200));
  const clear = (x, y) => { let d = 1e9; for (const o of all) { if (inRings(x, y, o.rs)) return 0; for (const r of o.rs) for (let i = 0; i < r.length; i++) d = Math.min(d, segDist(x, y, r[i], r[(i + 1) % r.length])); } return d; };
  let best = null;
  for (let rr = 0; rr <= 60 && !best; rr += 2) for (let k = 0; k < Math.max(1, rr * 2); k++) {
    const th = k / Math.max(1, rr * 2) * Math.PI * 2, x = rr * Math.cos(th), y = rr * Math.sin(th);
    if (clear(x, y) >= 4) { best = { x, y }; break; }
  }
  if (best) start = { e: r1(best.x), n: r1(best.y), look: start.look, clear: 4 };
}

// ---- 道・線路・川 ----
const roads = A0.osm.roads.map(r => ({ c: r.c, b: r.b || '', l: r.l || 0, p: r.pts.flatMap(q => [r1(q[0]), r1(q[1])]) }));
const water = A0.osm.water.map(w => w.flatMap(q => [r1(q[0]), r1(q[1])]));

const pack = {
  v: 1,
  meta: {
    id, name: cfg.name, half: A0.summary.half,
    ground: { ellipsoidal: G, geoid: cfg.geoid },
    plateau: { city: cfg.plateauCity || '', year: cfg.plateauYear || 0, lod: 1 },
    label: cfg.label || cfg.name,
    origin: A0.summary.origin, // 空中写真を重ねる原点（経緯度）
    start,
    made: new Date().toISOString().slice(0, 10),
  },
  bldgs, roads, water,
};
fs.mkdirSync(path.dirname(outPath), { recursive: true });
const txt = JSON.stringify(pack);
fs.writeFileSync(outPath, txt);
console.log(`建物 ${bldgs.length}（屋根の点 ${nPts}、通りぬけ ${bldgs.filter(b => b.pass).length}）・道 ${roads.length}・水 ${water.length}`);
console.log('最初に立つ場所', start);
console.log(`wrote ${path.relative(process.cwd(), outPath)} ${(txt.length / 1024).toFixed(0)} KB`);
