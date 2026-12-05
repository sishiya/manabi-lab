// 電脳の街を歩く: 読みこみ・描く・さわる・画面の文字。
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildCity, LOOKS, BG, label, loadPhoto } from './city.js';
import { Minimap } from './minimap.js';
import { Walls, Walker, EYE, REAL, KEYS, DASH } from './walk.js';

const $ = id => document.getElementById(id);
const cv = $('cv');
const HOW = ['点群（測量で取った点の集まり）の中央値', '航空写真から図にした、いちばん高い所', '測れなかったので一律 3 m'];

// ---------- 読みこむ街 ----------
// 街は data/places.json に並べる（?p=<id> で選ぶ。なければ最初の街）
async function loadPack() {
  const want = new URLSearchParams(location.search).get('p');
  const tryJson = async u => { try { const r = await fetch(u); return r.ok ? await r.json() : null; } catch { return null; } };
  const list = (await tryJson('data/places.json')) || [];
  const pl = list.find(x => x.id === want) || list[0];
  return pl ? tryJson(`data/${pl.id}.json`) : null;
}

const pack = await loadPack();
if (!pack) { $('cardMain').textContent = '街のデータがまだありません'; $('ctl').hidden = true; throw new Error('no pack'); }
const M = pack.meta;

// ---------- 描く道具 ----------
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
const DPR = Math.min(devicePixelRatio, 1.5);
renderer.setPixelRatio(DPR);
renderer.setClearColor(BG);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 1, 0.2, 2500);
camera.rotation.order = 'YXZ';
const city = buildCity(pack);
scene.add(city.group);
for (const m of city.mats) m.uniforms.uDpr.value = DPR;

const station = pack.bldgs.find(b => b.pass && b.n === M.name + '駅') || pack.bldgs.find(b => b.pass);
let nameSprite = null;
if (station) {
  const s = nameSprite = label(station.n, 7);
  const look = M.start.look || [0, 0];
  s.position.set(look[0], (station.h || station.z) + 7, -look[1]);
  scene.add(s);
}
// 行き先の印（地面の輪）
const marker = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.85, 40).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xffe2a8, transparent: true, depthWrite: false }));
marker.visible = false; marker.renderOrder = 4;
scene.add(marker);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.8, 0.4, 0.1);
composer.addPass(bloom);
composer.addPass(new OutputPass());

function resize() {
  const w = cv.clientWidth, h = cv.clientHeight;
  renderer.setSize(w, h, false); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  dirty = true; kick();
}

// ---------- 見た目の切りかえ ----------
let lookKey = 'w', photoState = null;
function setLook(k) {
  lookKey = k; const L = LOOKS[k];
  const P = city.setLook(L); // 駅の箱はいつも すける見た目（通りぬけられる）
  renderer.setClearColor(BG);
  if (nameSprite) nameSprite.material.color.set(P.label);
  P.road.forEach((c, i) => document.documentElement.style.setProperty('--k' + i, '#' + c.toString(16).padStart(6, '0'))); // 凡例の色
  [bloom.strength, bloom.radius, bloom.threshold] = L.bloom;
  bloom.enabled = L.bloom[0] > 0;
  $('photoCredit').hidden = L.mode !== 4;
  $('app').classList.toggle('photo', L.mode === 4); // 明るい空でも文字が読めるように
  $('legend').hidden = L.mode === 4; // 写真では光る道を引かない
  if (L.mode === 4 && !photoState) { // 空中写真は、はじめて「写真」にしたときだけ読む
    photoState = 'loading'; status('空中写真を読みこみ中…'); statusT = 20;
    loadPhoto(M, () => { photoState = 'done'; status('空中写真を読みこみました'); dirty = true; kick(); });
  }
  for (const b of $('look').children) b.classList.toggle('on', b.dataset.k === k);
  dirty = true; kick();
}

// ---------- 歩く ----------
const walls = new Walls(pack.bldgs);
const mini = new Minimap($('mini'), pack);
const me = new Walker(walls, M.start, M.half);
function setSpeed(m) {
  me.mul = m;
  for (const b of $('speed').children) b.classList.toggle('on', +b.dataset.s === m);
}

// ---------- 画面の文字 ----------
const card = (main, sub) => { $('cardMain').innerHTML = main; $('cardSub').textContent = sub; };
function startCard() {
  card(`<b>${esc(M.label || M.name)}</b> に立っています`, '地面にさわると歩く・なぞって見まわす・建物にさわると高さ');
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let statusT = 0;
function status(t) { $('status').textContent = t; statusT = 3; kick(); } // 3 秒で消える（消すために回す）

function showBuilding(id) {
  const b = pack.bldgs[id];
  for (const m of city.mats) m.uniforms.uSel.value = -1;
  if (!b) { startCard(); return; }
  (b.pass ? city.mats[1] : city.mats[0]).uniforms.uSel.value = id;
  const use = b.u && b.u !== '不明' ? `　${esc(b.u)}` : '';
  const nm = b.n ? `${esc(b.n)}　` : '';
  if (b.pass) card(`${nm}高さ <b>${b.h.toFixed(1)} m</b>${use}`, 'データでは駅全体が1つの箱。ここでは通りぬけられるようにした');
  else card(`${nm}高さ <b>${b.h.toFixed(1)} m</b>${use}`, `測り方: ${HOW[b.m] ?? 'データに書いてない'}（${b.y >= 1000 ? b.y + '年' : '調べた年の記録なし'}）`);
  dirty = true; kick();
}

// 出典（PLATEAU は市の著作物。加工したことと、国が作ったものではないことを書く）
const city2 = M.plateau.city ? `${M.plateau.city}（${M.plateau.year}年度）` : '';
const SRC = [
  `建物: 3D都市モデル（Project PLATEAU）${city2}を加工して作成（<a href="https://www.mlit.go.jp/plateau/site-policy/" target="_blank" rel="noopener">利用条件</a>）`,
  `空中写真（「写真」のときだけ）: <a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>（シームレス空中写真）`,
  `道・線路・川: <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>`,
];
// 画面の下は短く（全文は「このアプリについて」）
$('credit').innerHTML = '建物 © 3D都市モデル PLATEAU（加工）　道 © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors・<a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a><span id="photoCredit" hidden>　写真 <a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a></span>　<button id="srcBtn" class="link">出典</button>';
$('srcList').innerHTML = SRC.map(s => `<li>${s}</li>`).join('') +
  '<li>描画: <a href="https://threejs.org/" target="_blank" rel="noopener">three.js</a>（MIT）</li>' +
  '<li>このアプリはデータを加工して表示しています。国土交通省や市が作ったものではありません。</li>';

// ---------- さわる・ドラッグ ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function pick(x, y) {
  const r = cv.getBoundingClientRect();
  ndc.set((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects([city.solidMesh, city.passMesh], false);
  const gp = new THREE.Vector3(), hitG = ray.ray.intersectPlane(ground, gp);
  const gd = hitG ? camera.position.distanceTo(gp) : Infinity;
  const bidOf = h => h.object.geometry.attributes.aBid.getX(h.face.a);
  const solid = hits.find(h => h.object === city.solidMesh), passH = hits.find(h => h.object === city.passMesh);
  if (solid && solid.distance < gd) return { bid: bidOf(solid) };
  // 駅の箱は通りぬけられるので、地面に当たるクリックは歩くほう（空のほうをさわると駅の高さ）
  if (hitG && gd < M.half) return { e: gp.x, n: -gp.z };
  return passH ? { bid: bidOf(passH) } : null;
}
let down = null;
cv.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  if (down) { down.moved = true; return; } // 2本目の指: 歩かない（2本指の操作は A2）
  down = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => {
  if (!down || e.pointerId !== down.id) return;
  const dx = e.clientX - down.x, dy = e.clientY - down.y;
  if (!down.moved && Math.hypot(dx, dy) < 6) return;
  down.moved = true; cv.classList.add('drag');
  me.yaw += dx * 0.0045 * (opt.invX ? -1 : 1);
  me.pitch = Math.max(-1.3, Math.min(1.3, me.pitch + dy * 0.0045 * (opt.invY ? -1 : 1)));
  down.x = e.clientX; down.y = e.clientY;
  dirty = true; kick();
});
cv.addEventListener('pointerup', e => {
  if (down && e.pointerId !== down.id) return;
  cv.classList.remove('drag');
  if (down && !down.moved) {
    const p = pick(e.clientX, e.clientY);
    if (p && p.bid !== undefined) showBuilding(p.bid);
    else if (p) { me.target = { e: p.e, n: p.n }; marker.position.set(p.e, 0.05, -p.n); marker.visible = true; }
  }
  down = null; kick();
});
cv.addEventListener('pointercancel', () => { down = null; cv.classList.remove('drag'); });
function setDash(on) {
  if (me.dash === on) return;
  me.dash = on;
  if (on) status(`ダッシュ（秒速 ${(REAL * me.mul * DASH).toFixed(1)} m）`);
}
addEventListener('keydown', e => {
  if (e.target.closest?.('dialog')) return;
  if (e.key === 'Shift') { setDash(true); return; }
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) { me.jump(); kick(); } return; }
  if (!KEYS.has(e.code)) return;
  e.preventDefault(); me.keys.add(e.code); kick();
});
addEventListener('keyup', e => { if (e.key === 'Shift') setDash(false); me.keys.delete(e.code); });
addEventListener('blur', () => { me.keys.clear(); setDash(false); });

// ---------- 操作の設定（見まわしの上下・左右の反転。この端末に残す） ----------
const opt = (() => { try { return { invX: true, invY: true, ...JSON.parse(localStorage.getItem('cyber-walk-opt2') || '{}') }; } catch { return { invX: true, invY: true }; } })();
$('invX').checked = opt.invX; $('invY').checked = opt.invY;
for (const k of ['invX', 'invY']) $(k).addEventListener('change', () => {
  opt[k] = $(k).checked;
  try { localStorage.setItem('cyber-walk-opt2', JSON.stringify(opt)); } catch {}
});
$('optBtn').addEventListener('click', () => { me.keys.clear(); setDash(false); $('opts').showModal(); });

$('look').addEventListener('click', e => { const k = e.target.dataset.k; if (k) setLook(k); });
$('speed').addEventListener('click', e => { const s = +e.target.dataset.s; if (s) { setSpeed(s); status(s === 1 ? `本当の歩く速さ（秒速 ${REAL} m）` : `本当の歩く速さの ${s} 倍（秒速 ${(REAL * s).toFixed(1)} m）`); } });
function openAbout(src) {
  me.keys.clear(); me.target = null; marker.visible = false; // 裏で歩き続けない
  const d = $('about'); d.showModal();
  if (src) { const det = $('srcDetails'); det.open = true; det.scrollIntoView({ block: 'nearest' }); }
}
$('aboutBtn').addEventListener('click', () => openAbout(false));
$('srcBtn').addEventListener('click', () => openAbout(true));

// ---------- 描く（変わったときだけ） ----------
let dirty = true, running = false, last = 0, paused = false, lastDraw = 0;
function kick() { if (!running && !paused) { running = true; last = performance.now(); requestAnimationFrame(frame); } }
function frame(now) {
  if (paused) { running = false; return; }
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const r = me.update(dt);
  if (r.blocked) { status('建物にぶつかって止まりました（建物の中には入れません）'); }
  if (r.edge) status('ここから先は、街のデータを読みこんでいません');
  if (r.arrived || r.blocked || r.edge || !me.target) marker.visible = false;
  if (marker.visible) { const k = 1 + 0.15 * Math.sin(now / 150); marker.scale.set(k, 1, k); }
  if (statusT > 0) { statusT -= dt; if (statusT <= 0) $('status').textContent = ''; }
  // 数字の雨は動きつづける。そのときだけ 1 秒 30 コマにおさえて描く（電池）
  const rain = LOOKS[lookKey].rain > 0;
  const anim = me.moving || marker.visible || statusT > 0 || rain;
  const due = now - lastDraw > 32;
  if (r.moved || me.moving || marker.visible || dirty || (rain && due)) {
    lastDraw = now; city.tick(now / 1000, me.e, me.n);
    camera.position.set(me.e, EYE + me.y, -me.n);
    camera.rotation.set(me.pitch, me.yaw, 0);
    composer.render();
    mini.draw(me);
    dirty = false;
  }
  if (anim || dirty) requestAnimationFrame(frame); else running = false;
}
Power.on({ pause() { paused = true; me.keys.clear(); }, resume() { paused = false; dirty = true; kick(); } });

addEventListener('resize', resize);
setLook('w'); setSpeed(5); startCard();
resize();
window.__cw = { me, mini, camera, bloom, city, renderer, composer, pick, setLook, showBuilding, render: () => { dirty = true; kick(); } };
