// a0-probe.mjs — 段階A0 の下調べ: 駅の位置（OSM）と、PLATEAU のタイル1枚の中身を見る。
// 使い方: node cyber-walk/tools/a0-probe.mjs [tools/places/<id>.json]（なければ渋谷）
import fs from 'node:fs';
import path from 'node:path';
import { OUT, cachedFetch, decodeMVT, tile2lonlat, lonlat2tile, parseB3dm, UA } from './lib-geo.mjs';

const start = JSON.parse(fs.readFileSync(process.argv[2] || new URL('./places/shibuya.json', import.meta.url), 'utf8'));
const tj = JSON.parse(await (await fetch('https://tiles.openfreemap.org/planet', { headers: UA })).text());
const tileUrl = tj.tiles[0];
console.log('OpenFreeMap tiles:', tileUrl, 'maxzoom', tj.maxzoom);

// 駅: z14 のまわり 3×3 枚の poi / transportation_name から名前で探す
const [tx, ty] = lonlat2tile(14, start.lon, start.lat);
const hits = [];
for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
  const x = tx + dx, y = ty + dy;
  const buf = await cachedFetch(tileUrl.replace('{z}', 14).replace('{x}', x).replace('{y}', y), `ofm-14-${x}-${y}.pbf`);
  const L = decodeMVT(buf, ['poi']);
  for (const f of (L.poi?.features || [])) {
    const nm = f.props['name:ja'] || f.props.name || '';
    if (f.type === 1 && nm.includes(start.name) && /rail|station|transit/.test(f.props.class + ' ' + f.props.subclass)) {
      const [lon, lat] = tile2lonlat(14, x, y, f.geom[0][0], f.geom[0][1], L.poi.extent);
      hits.push({ nm, cls: f.props.class, sub: f.props.subclass, lon: +lon.toFixed(6), lat: +lat.toFixed(6) });
    }
  }
}
console.log('station candidates:', hits);

// PLATEAU: 駅に近い末端のタイル1枚
const tsUrl = start.plateauLod1;   // その区・市の PLATEAU LOD1（places/<id>.json。索引は god-view/data/plateau-bldg.js）
const ts = JSON.parse(await cachedFetch(tsUrl + 'tileset.json', 'plateau-lod1-tileset.json'));
const D = 180 / Math.PI;
let leaf = null;
(function walk(n) {
  const r = n.boundingVolume.region;
  if (start.lon < r[0] * D || start.lon > r[2] * D || start.lat < r[1] * D || start.lat > r[3] * D) return;
  if (!(n.children && n.children.length) && n.content) leaf = n;
  (n.children || []).forEach(walk);
})(ts.root);
const uri = leaf.content.uri || leaf.content.url;
const b = parseB3dm(await cachedFetch(tsUrl + uri, 'plateau-lod1-' + path.basename(uri)));
console.log('leaf', uri, 'featureTable', b.ft, 'BATCH_LENGTH', b.ft.BATCH_LENGTH);
console.log('batchTable keys', Object.keys(b.bt).slice(0, 60));
console.log('glb extensionsUsed', b.glb.json.extensionsUsed, 'meshes', b.glb.json.meshes.length,
  'prim attrs', JSON.stringify(b.glb.json.meshes[0].primitives[0].attributes), 'nodes', JSON.stringify(b.glb.json.nodes).slice(0, 300));
for (const k of ['bldg:measuredHeight', 'uro:lod1HeightType', 'uro:BuildingDetailAttribute_uro:surveyYear', 'uro:geometrySrcDescLod1', 'bldg:usage', 'gml:name', 'attributes']) {
  const v = b.bt[k]; console.log(k, Array.isArray(v) ? JSON.stringify(v.slice(0, 4)).slice(0, 300) : typeof v);
}
fs.writeFileSync(path.join(OUT, 'probe.json'), JSON.stringify({ hits, leaf: uri }, null, 1));
