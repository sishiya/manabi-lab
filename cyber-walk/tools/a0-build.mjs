// a0-build.mjs — 段階A0: 街のまわり（±half m）の PLATEAU LOD1 と OSM（OpenFreeMap z14）を
// 同じ東・北・上の座標にそろえ、ずれ・地面の高さ・高架を測る。結果は out/a0.json（上から見る図 a0-view.html が読む）。
// 使い方: node cyber-walk/tools/a0-build.mjs
import fs from 'node:fs';
import path from 'node:path';
import {
  OUT, cachedFetch, decodeMVT, tile2lonlat, lonlat2tile, makeENU, lonlat2enu, ecef2llh,
  parseB3dm, dracoReady, decodeDracoPrimitive, UA } from './lib-geo.mjs';

// 場所の設定: node cyber-walk/tools/a0-build.mjs cyber-walk/tools/places/<id>.json
const start = JSON.parse(fs.readFileSync(process.argv[2] || new URL('./places/shibuya.json', import.meta.url), 'utf8'));
const ID = start.id;
const HALF = start.half || 600;
const GEOID = start.geoid;   // その市のジオイド高（god-view/data/plateau-bldg.js の索引の値）

// --- 1. OpenFreeMap: 駅の位置（OSM の railway station の点） ---
const tj = JSON.parse(await (await fetch('https://tiles.openfreemap.org/planet', { headers: UA })).text());
const tileUrl = tj.tiles[0];
const [cx, cy] = lonlat2tile(14, start.lon, start.lat);
const tiles = [];
for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
  const x = cx + dx, y = cy + dy;
  const buf = await cachedFetch(tileUrl.replace('{z}', 14).replace('{x}', x).replace('{y}', y), `${ID}-ofm-14-${x}-${y}.pbf`);
  tiles.push({ x, y, L: decodeMVT(buf, ['poi', 'building', 'transportation', 'water', 'transportation_name']) });
}
let st = null;
for (const t of tiles) for (const f of (t.L.poi?.features || [])) {
  const nm = f.props['name:ja'] || f.props.name || '';
  if (!st && f.type === 1 && nm.includes(start.name) && f.props.subclass === 'station') {
    const [lon, lat] = tile2lonlat(14, t.x, t.y, f.geom[0][0], f.geom[0][1], t.L.poi.extent);
    st = { name: nm, lon, lat };
  }
}
if (!st) throw new Error('駅が見つからない');
// 原点: 設定に origin があればそこ（例: 交差点のまん中）、なければ駅の点
const O = start.origin || st;
const enu = makeENU(O.lon, O.lat);
const stEN = lonlat2enu(enu, st.lon, st.lat, 0);
const inBox = (e, n, m = 0) => Math.abs(e) <= HALF + m && Math.abs(n) <= HALF + m;

// --- 2. OSM の線と建物を ENU（地面は楕円体高 0 の面に置く。2次元だけ使う） ---
const toEN = (t, extent, ex, ey) => { const [lon, lat] = tile2lonlat(14, t.x, t.y, ex, ey, extent); const p = lonlat2enu(enu, lon, lat, 0); return [+p[0].toFixed(2), +p[1].toFixed(2)]; };
const osm = { roads: [], water: [], buildings: [] };
for (const t of tiles) {
  const tr = t.L.transportation;
  for (const f of (tr?.features || [])) {
    if (f.type !== 2) continue;
    for (const g of f.geom) {
      const pts = []; for (let i = 0; i < g.length; i += 2) pts.push(toEN(t, tr.extent, g[i], g[i + 1]));
      if (pts.some(p => inBox(p[0], p[1], 100)))
        osm.roads.push({ c: f.props.class, s: f.props.subclass || '', b: f.props.brunnel || '', l: f.props.layer || 0, pts });
    }
  }
  const wa = t.L.water;
  for (const f of (wa?.features || [])) for (const g of f.geom) {
    const pts = []; for (let i = 0; i < g.length; i += 2) pts.push(toEN(t, wa.extent, g[i], g[i + 1]));
    if (pts.some(p => inBox(p[0], p[1], 100))) osm.water.push(pts);
  }
  const bu = t.L.building;
  for (const f of (bu?.features || [])) for (const g of f.geom) {
    const pts = []; for (let i = 0; i < g.length; i += 2) pts.push(toEN(t, bu.extent, g[i], g[i + 1]));
    if (pts.some(p => inBox(p[0], p[1]))) osm.buildings.push({ h: f.props.render_height || 0, pts });
  }
}

// --- 3. PLATEAU LOD1: ±half にかかる末端のタイルを読む ---
const tsUrl = start.plateauLod1;   // その市の PLATEAU LOD1（索引は god-view/data/plateau-bldg.js）
const ts = JSON.parse(await cachedFetch(tsUrl + 'tileset.json', `${ID}-plateau-lod1-tileset.json`));
const D = 180 / Math.PI;
const cornerLL = (e, n) => { // ENU の角 → だいたいの経緯度（タイル選びだけに使う）
  const dLat = n / 111320, dLon = e / (111320 * Math.cos(O.lat / D));
  return [O.lon + dLon, O.lat + dLat];
};
const [w, s] = cornerLL(-HALF, -HALF), [e, n] = cornerLL(HALF, HALF);
const leaves = [];
(function walk(nd) {
  const r = nd.boundingVolume.region;
  if (r[2] * D < w || r[0] * D > e || r[3] * D < s || r[1] * D > n) return;
  if (!(nd.children && nd.children.length) && nd.content) leaves.push(nd.content.uri || nd.content.url);
  (nd.children || []).forEach(walk);
})(ts.root);
await dracoReady();
const bldgs = [];
let fmt = null;
for (const uri of leaves) {
  const b = parseB3dm(await cachedFetch(tsUrl + uri, `${ID}-plateau-lod1-` + path.basename(uri)));
  const rtc = b.glb.json.extensions?.CESIUM_RTC?.center || b.ft.RTC_CENTER || [0, 0, 0];
  fmt = fmt || { b3dm: true, extensionsUsed: b.glb.json.extensionsUsed, rtc: !!b.glb.json.extensions?.CESIUM_RTC, nodes: b.glb.json.nodes };
  const per = new Map();
  for (const prim of b.glb.json.meshes[0].primitives) {
    const { pos, batch, index } = decodeDracoPrimitive(b.glb, prim);
    // glTF は y が上 → 3D Tiles 1.0 は z が上に回す: (x, y, z) → (x, -z, y)。そのあと RTC の中心を足して ECEF
    const P = new Float64Array(pos.length / 3 * 3);
    for (let i = 0; i < pos.length / 3; i++) {
      const X = pos[i * 3] + rtc[0], Y = -pos[i * 3 + 2] + rtc[1], Z = pos[i * 3 + 1] + rtc[2];
      const q = enu(X, Y, Z); P[i * 3] = q[0]; P[i * 3 + 1] = q[1]; P[i * 3 + 2] = q[2];
    }
    for (let f = 0; f < index.length; f += 3) {
      const a = index[f], c = index[f + 1], d = index[f + 2];
      const id = batch ? Math.round(batch[a]) : 0;
      let o = per.get(id); if (!o) per.set(id, o = { zmin: 1e9, zmax: -1e9, bottom: [], e: 0, n: 0, k: 0 });
      for (const v of [a, c, d]) { const z = P[v * 3 + 2]; if (z < o.zmin) o.zmin = z; if (z > o.zmax) o.zmax = z; o.e += P[v * 3]; o.n += P[v * 3 + 1]; o.k++; }
      // 上向きの面（屋根）の三角形を足もとの形として持つ（LOD1 は屋根＝床の形）
      const ux = P[c * 3] - P[a * 3], uy = P[c * 3 + 1] - P[a * 3 + 1], vx = P[d * 3] - P[a * 3], vy = P[d * 3 + 1] - P[a * 3 + 1];
      const nz = ux * vy - uy * vx;
      const flatTop = Math.abs(P[a * 3 + 2] - P[c * 3 + 2]) < 0.05 && Math.abs(P[a * 3 + 2] - P[d * 3 + 2]) < 0.05;
      if (flatTop && Math.abs(nz) > 1e-6) o.top = o.top || [], o.top.push({ z: P[a * 3 + 2], t: [a, c, d].map(v => [+P[v * 3].toFixed(2), +P[v * 3 + 1].toFixed(2)]) });
    }
  }
  for (const [id, o] of per) {
    const ce = o.e / o.k, cn = o.n / o.k;
    if (!inBox(ce, cn)) continue;
    const zt = o.top ? Math.max(...o.top.map(t => t.z)) : o.zmax;
    const tri = (o.top || []).filter(t => t.z > zt - 0.05).map(t => t.t);   // 屋根（いちばん上の平らな面）
    const at = (k) => { const v = b.bt[k]; return Array.isArray(v) ? v[id] : undefined; };
    bldgs.push({
      e: +ce.toFixed(2), n: +cn.toFixed(2), z0: +o.zmin.toFixed(2), z1: +o.zmax.toFixed(2), tri,
      h: at('bldg:measuredHeight'), how: at('uro:lod1HeightType'), yr: at('uro:BuildingDetailAttribute_uro:surveyYear'), use: at('bldg:usage'), name: at('gml:name'),
    });
  }
}

// --- 4. 測る ---
const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
// 4a. 地面の高さ（箱の底の楕円体高）と、国土地理院の標高＋ジオイド高
const z0s = bldgs.map(b => b.z0);
let gsi = null;
try {
  const r = await (await fetch(`https://cyberjapandata2.gsi.go.jp/general/dem/scripts/getelevation.php?lon=${O.lon}&lat=${O.lat}&outtype=JSON`)).json();
  gsi = { elevation: r.elevation, src: r.hsrc };
} catch (err) { gsi = { error: String(err) }; }
// 4b. ずれ: OSM の建物の重心 → いちばん近い PLATEAU の箱の重心（15 m 以内、面積が 0.6〜1.6 倍のものだけ）
const area = (tri) => tri.reduce((s, t) => s + Math.abs((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1])) / 2, 0);
const polyArea = (p) => { let s = 0; for (let i = 0; i < p.length - 1; i++) s += p[i][0] * p[i + 1][1] - p[i + 1][0] * p[i][1]; return Math.abs(s) / 2; };
const polyCent = (p) => { let x = 0, y = 0; const k = p.length - 1; for (let i = 0; i < k; i++) { x += p[i][0]; y += p[i][1]; } return [x / k, y / k]; };
const pb = bldgs.filter(b => b.tri.length).map(b => {
  let x = 0, y = 0, A = 0;
  for (const t of b.tri) { const a = area([t]); x += a * (t[0][0] + t[1][0] + t[2][0]) / 3; y += a * (t[0][1] + t[1][1] + t[2][1]) / 3; A += a; }
  return { e: x / A, n: y / A, A };
});
const pairs = [];
for (const ob of osm.buildings) {
  const A = polyArea(ob.pts); if (A < 40) continue;
  const [e0, n0] = polyCent(ob.pts);
  let best = null, bd = 15;
  for (const p of pb) { const d = Math.hypot(p.e - e0, p.n - n0); if (d < bd) { bd = d; best = p; } }
  if (best && best.A / A > 0.6 && best.A / A < 1.6) pairs.push([best.e - e0, best.n - n0]);
}
const offset = {
  pairs: pairs.length,
  dE_median: +med(pairs.map(p => p[0])).toFixed(2), dN_median: +med(pairs.map(p => p[1])).toFixed(2),
  dist_median: +med(pairs.map(p => Math.hypot(p[0], p[1]))).toFixed(2), dist_p90: +pct(pairs.map(p => Math.hypot(p[0], p[1])), 0.9).toFixed(2),
};
// 4c. 高架・橋（OSM の brunnel=bridge）の線路と道路
const bridges = osm.roads.filter(r => r.b === 'bridge' && r.pts.some(p => inBox(p[0], p[1], 0)));
const summary = {
  station: { name: st.name, lon: +st.lon.toFixed(6), lat: +st.lat.toFixed(6), e: +stEN[0].toFixed(1), n: +stEN[1].toFixed(1) },
  origin: { lon: O.lon, lat: O.lat },
  half: HALF, leaves: leaves.length, format: fmt,
  plateau: { buildings: bldgs.length, withRoof: pb.length, triangles: bldgs.reduce((s, b) => s + b.tri.length, 0),
    heightHow: Object.entries(bldgs.reduce((m, b) => (m[b.how] = (m[b.how] || 0) + 1, m), {})),
    surveyYear: Object.entries(bldgs.reduce((m, b) => (m[b.yr] = (m[b.yr] || 0) + 1, m), {})) },
  ground: { z0_median: +med(z0s).toFixed(2), z0_p10: +pct(z0s, 0.1).toFixed(2), z0_p90: +pct(z0s, 0.9).toFixed(2), geoid: GEOID, gsi,
    gsi_plus_geoid: gsi && gsi.elevation != null ? +(gsi.elevation + GEOID).toFixed(2) : null },
  osm: { roads: osm.roads.length, buildings: osm.buildings.length, water: osm.water.length,
    bridges: bridges.length, bridgeRail: bridges.filter(r => r.c === 'rail' || r.c === 'transit').length },
  offset,
};
console.log(JSON.stringify(summary, null, 1));
fs.writeFileSync(path.join(OUT, `${ID}-a0.json`), JSON.stringify({ summary, bldgs, osm }));
console.log('wrote', path.join(OUT, `${ID}-a0.json`), (fs.statSync(path.join(OUT, `${ID}-a0.json`)).size / 1e6).toFixed(1), 'MB');
