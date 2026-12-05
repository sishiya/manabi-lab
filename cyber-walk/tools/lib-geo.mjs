// lib-geo.mjs — A0 の道具の共通部品（座標の変換・b3dm の読み・MVT の読み）。
// 座標: WGS84 の経緯度・楕円体高 → ECEF → 試す駅を原点にした東・北・上（ENU、メートル）。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const OUT = path.join(HERE, 'out');
fs.mkdirSync(OUT, { recursive: true });

// --- WGS84 ---
const A = 6378137, F = 1 / 298.257223563, E2 = F * (2 - F);
export function llh2ecef(lonDeg, latDeg, h) {
  const lo = lonDeg * Math.PI / 180, la = latDeg * Math.PI / 180;
  const s = Math.sin(la), c = Math.cos(la);
  const N = A / Math.sqrt(1 - E2 * s * s);
  return [(N + h) * c * Math.cos(lo), (N + h) * c * Math.sin(lo), (N * (1 - E2) + h) * s];
}
export function ecef2llh(x, y, z) {
  const lon = Math.atan2(y, x), p = Math.hypot(x, y);
  let lat = Math.atan2(z, p * (1 - E2)), h = 0;
  for (let i = 0; i < 6; i++) {
    const s = Math.sin(lat), N = A / Math.sqrt(1 - E2 * s * s);
    h = p / Math.cos(lat) - N;
    lat = Math.atan2(z, p * (1 - E2 * N / (N + h)));
  }
  return [lon * 180 / Math.PI, lat * 180 / Math.PI, h];
}
// 原点（経緯度・楕円体高 0）の ENU。返す関数は ECEF → [東, 北, 上(楕円体高にほぼ等しい)]
export function makeENU(lon0, lat0) {
  const o = llh2ecef(lon0, lat0, 0);
  const lo = lon0 * Math.PI / 180, la = lat0 * Math.PI / 180;
  const sl = Math.sin(lo), cl = Math.cos(lo), sp = Math.sin(la), cp = Math.cos(la);
  return (x, y, z) => {
    const dx = x - o[0], dy = y - o[1], dz = z - o[2];
    return [-sl * dx + cl * dy, -sp * cl * dx - sp * sl * dy + cp * dz, cp * cl * dx + cp * sl * dy + sp * dz];
  };
}
export function lonlat2enu(enu, lon, lat, h = 0) { const p = llh2ecef(lon, lat, h); return enu(p[0], p[1], p[2]); }

// --- 取ってきたものを out/cache に残す（2回目からは読みに行かない） ---
// OpenFreeMap の利用条件: 手元へまとめて取るときは、1回 3,000 タイル・50 MB まで、同時に 4 本まで、自分だとわかる User-Agent を付ける
export const UA = { 'User-Agent': 'manabi-lab-cyber-walk-tools/0.1 (offline preprocessing, few tiles)' };
export async function cachedFetch(url, name) {
  const dir = path.join(OUT, 'cache'); fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, name);
  if (fs.existsSync(f)) return fs.readFileSync(f);
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(r.status + ' ' + url);
  const b = Buffer.from(await r.arrayBuffer());
  fs.writeFileSync(f, b);
  return b;
}

// --- MVT（god-view/js/mvt.js をそのまま読みこむ） ---
const mvtSrc = fs.readFileSync(path.join(HERE, '../../god-view/js/mvt.js'), 'utf8');
const sandbox = { window: { GV: {} }, console, TextDecoder };
vm.runInNewContext(mvtSrc, sandbox);
export const decodeMVT = (buf, layers) => sandbox.window.GV.decodeMVT(new Uint8Array(buf), layers);

// タイルの番号（z, x, y）とタイル内の座標（0..extent）→ 経緯度
export function tile2lonlat(z, x, y, ex, ey, extent) {
  const n = 2 ** z;
  const lon = (x + ex / extent) / n * 360 - 180;
  const my = Math.PI * (1 - 2 * (y + ey / extent) / n);
  return [lon, Math.atan(Math.sinh(my)) * 180 / Math.PI];
}
export function lonlat2tile(z, lon, lat) {
  const n = 2 ** z, la = lat * Math.PI / 180;
  return [Math.floor((lon + 180) / 360 * n), Math.floor((1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2 * n)];
}

// --- b3dm（3D Tiles 1.0）: 見出し → 地物の表 → まとめの表（属性） → glb ---
export function parseB3dm(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const magic = buf.toString('ascii', 0, 4);
  if (magic !== 'b3dm') throw new Error('not b3dm: ' + magic);
  const ftJ = dv.getUint32(12, true), ftB = dv.getUint32(16, true), btJ = dv.getUint32(20, true), btB = dv.getUint32(24, true);
  let p = 28;
  const ft = ftJ ? JSON.parse(buf.toString('utf8', p, p + ftJ)) : {}; p += ftJ + ftB;
  const bt = btJ ? JSON.parse(buf.toString('utf8', p, p + btJ)) : {}; p += btJ + btB;
  return { ft, bt, glb: parseGlb(buf.subarray(p)) };
}
export function parseGlb(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (buf.toString('ascii', 0, 4) !== 'glTF') throw new Error('not glb');
  let p = 12, json = null, bin = null;
  while (p < buf.length) {
    const len = dv.getUint32(p, true), type = dv.getUint32(p + 4, true);
    const chunk = buf.subarray(p + 8, p + 8 + len);
    if (type === 0x4E4F534A) json = JSON.parse(chunk.toString('utf8'));
    else if (type === 0x004E4942) bin = chunk;
    p += 8 + len;
  }
  return { json, bin };
}
// --- Draco（KHR_draco_mesh_compression）。PLATEAU 2023 の b3dm はこれで圧縮されている ---
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let dracoMod = null;
export async function dracoReady() {
  if (!dracoMod) dracoMod = await require('draco3d').createDecoderModule({});
  return dracoMod;
}
// 1つの primitive を解く → { pos: Float32Array(xyz…), batch: Float32Array, index: Uint32Array }
export function decodeDracoPrimitive(glb, prim) {
  const ext = prim.extensions.KHR_draco_mesh_compression;
  const bv = glb.json.bufferViews[ext.bufferView];
  const bytes = glb.bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
  const M = dracoMod, dec = new M.Decoder(), db = new M.DecoderBuffer();
  db.Init(new Int8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength), bytes.byteLength);
  const mesh = new M.Mesh();
  const st = dec.DecodeBufferToMesh(db, mesh);
  if (!st.ok()) throw new Error('draco: ' + st.error_msg());
  const nPts = mesh.num_points(), nFaces = mesh.num_faces();
  const attr = (id, nc) => {
    const a = dec.GetAttributeByUniqueId(mesh, id), arr = new M.DracoFloat32Array();
    dec.GetAttributeFloatForAllPoints(mesh, a, arr);
    const out = new Float32Array(nPts * nc); for (let i = 0; i < out.length; i++) out[i] = arr.GetValue(i);
    M.destroy(arr); return out;
  };
  const pos = attr(ext.attributes.POSITION, 3);
  const batch = ext.attributes._BATCHID != null ? attr(ext.attributes._BATCHID, 1) : null;
  const index = new Uint32Array(nFaces * 3), fa = new M.DracoInt32Array();
  for (let f = 0; f < nFaces; f++) { dec.GetFaceFromMesh(mesh, f, fa); index[f * 3] = fa.GetValue(0); index[f * 3 + 1] = fa.GetValue(1); index[f * 3 + 2] = fa.GetValue(2); }
  M.destroy(fa); M.destroy(mesh); M.destroy(db); M.destroy(dec);
  return { pos, batch, index };
}

const NCOMP ={ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const CTYPE = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
export function readAccessor(glb, i) {
  const a = glb.json.accessors[i], bv = glb.json.bufferViews[a.bufferView];
  const T = CTYPE[a.componentType], n = NCOMP[a.type];
  const off = (bv.byteOffset || 0) + (a.byteOffset || 0);
  const stride = bv.byteStride || n * T.BYTES_PER_ELEMENT;
  const out = new Float64Array(a.count * n);
  const dv = new DataView(glb.bin.buffer, glb.bin.byteOffset, glb.bin.byteLength);
  const get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = dv[get](off + k * stride + c * T.BYTES_PER_ELEMENT, true);
  return { data: out, n, count: a.count };
}
