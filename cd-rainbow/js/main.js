// CDの虹色のしくみ — メイン（状態・操作・描く時期・結果の1行・デバッグ用の窓口）
'use strict';
window.__cdraErr = [];
window.addEventListener('error', e => window.__cdraErr.push(String(e.message)));

const $ = id => document.getElementById(id);
const O = window.Optics;
const cv = $('cv'), ov = $('ov'), octx = ov.getContext('2d');
const DEG = Math.PI / 180;
const FOV_MAX = 22 * DEG, FOV_MIN = 1.2e-5;
const S = {
  disc: 'cd', light: 'bulb', drag: 'eye',
  eye: { R: 420, el: 35 * DEG, az: -90 * DEG },
  bulb: { R: 1000, el: 62 * DEG, az: 95 * DEG },
  aim: [0, 0, 0], fov: FOV_MAX,
  probe: [-3.75, -40, 0],   // 調べている点（mm）
  sec: false, secNm: 520, secSinI: 0, secEye: null, secPlay: true, secStep: 0,
  rd: false, rdStep: 0, rdPlay: true, rdOff: 0, rdDust: 0.25, rdServo: false,   // 読み取り機（rdOff: トラックからのずれ µm、rdDust: ほこりの位置 mm）
  bright: 30, expo: 1.0, env: 0.03,
};
let ok = false;
try { ok = Scene.init(cv); } catch (e) { window.__cdraErr.push(String(e.message)); console.error(e); }
if (!ok) $('nogl').hidden = false;

// ---------- 描く時期（変化のあるときだけ。操作中は粗く、止まったらきれいに） ----------
let dirty = true, coarse = false, fineTimer = 0, info = null;
function invalidate(isCoarse) { dirty = true; coarse = !!isCoarse; clearTimeout(fineTimer); if (isCoarse) fineTimer = setTimeout(() => { coarse = false; dirty = true; req(); }, 180); req(); }
let rafOn = false;
function req() { if (!rafOn) { rafOn = true; requestAnimationFrame(frame); } }
function resize() {
  const r = cv.getBoundingClientRect(), dpr = Math.min(1.5, window.devicePixelRatio || 1), k = coarse ? 0.5 : 1;
  const W = Math.max(1, Math.round(r.width * dpr * k)), H = Math.max(1, Math.round(r.height * dpr * k));
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const ow = Math.round(r.width * dpr), oh = Math.round(r.height * dpr);
  if (ov.width !== ow || ov.height !== oh) { ov.width = ow; ov.height = oh; }
  octx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function frame() {
  rafOn = false; if (!dirty || !ok) return; dirty = false;
  resize();
  info = Scene.render(S, cv);
  drawOverlay(); updateResult(); updateScaleText();
}

// ---------- 重ね描き ----------
function drawOverlay() {
  const w = cv.clientWidth, h = cv.clientHeight;
  const pr = Scene.project(S, cv, S.probe);
  const disc = O.DISCS[S.disc];
  // 半径の向きを画面の向きに（溝の間かくの目印のため）
  const P = info.Pc, r = Math.hypot(P[0], P[1]) || 1, g = [P[0] / r, P[1] / r];
  const a = Scene.project(S, cv, P), b = Scene.project(S, cv, [P[0] + g[0] * 1e-4, P[1] + g[1] * 1e-4, 0]);
  let gs = [1, 0], dPx = 0;
  if (a && b) { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; gs = [dx / L, dy / L]; dPx = disc.d / 1000 / 1e-4 * L; }
  const zone = Scene.probe(S, w / h, info.Pc)?.zone;
  Overlay.draw(octx, w, h, { pxUm: cssPxUm(), micro: info.micro, gScreen: gs, dPx, dUm: disc.d, zone }, S, pr);
}
// ものさしは CSS の px で（render の pxUm は描く解像度の px なので、CSS の px に直す）
function cssPxUm() { const P0 = Scene.pickPx(S, cv, cv.clientWidth / 2, cv.clientHeight / 2), P1 = Scene.pickPx(S, cv, cv.clientWidth / 2 + 1, cv.clientHeight / 2); return P0 && P1 ? Math.hypot(P1[0] - P0[0], P1[1] - P0[1]) * 1000 : 1; }
function updateScaleText() {
  const umPerPx = cssPxUm(), wmm = umPerPx * cv.clientWidth / 1000;
  $('scaleText').textContent = '見えている幅: ' + Overlay.fmtLen(wmm) + '（' + (wmm < 0.3 ? '溝が見える' : wmm < 20 ? '色だけが見える' : '円盤全体') + '）';
  $('zoom').value = Math.round(1000 * Math.log(FOV_MAX / S.fov) / Math.log(FOV_MAX / FOV_MIN));
}

// ---------- 結果の1行（調べている点で、目に来ている光） ----------
function colorName(nm) { return nm < 450 ? '紫' : nm < 490 ? '青' : nm < 510 ? '青緑' : nm < 565 ? '緑' : nm < 590 ? '黄' : nm < 620 ? 'だいだい' : '赤'; }
function updateResult() {
  const p = Scene.probe(S, cv.clientWidth / cv.clientHeight, S.probe);
  const sw = $('sw'), t = $('resText');
  if (!p) { t.textContent = '円盤の上をタップすると、そこで目に来ている光を計算します'; sw.style.background = '#000'; return; }
  const ang = '光と目の角度 ' + p.angle.toFixed(0) + '°';
  const z = { hole: '中心の穴', clear: '透明な板（アルミの膜がない所）', mirror: '溝のない鏡の帯', out: '円盤の外' }[p.zone];
  if (z) { t.textContent = z + '・' + ang; sw.style.background = '#223'; return; }
  const light = O.LIGHTS[S.light], disc = O.DISCS[S.disc];
  const parts = []; let X = 0, Y = 0, Z = 0;
  for (const b of p.bands) {
    if (b.m === 0) { parts.push('光の映り込み（鏡の反射）'); X += 1; Y += 1; Z += 1; continue; }
    parts.push(Math.abs(b.m) + '次 ' + Math.round(b.nm0) + (b.nm1 - b.nm0 > 2 ? '–' + Math.round(b.nm1) : '') + ' nm（' + colorName((b.nm0 + b.nm1) / 2) + '）');
    for (let nm = Math.floor(b.nm0); nm <= b.nm1; nm++) { const c = O.cmf(nm), s = light.spec(nm) * O.orders(disc, nm).eta[Math.min(3, Math.abs(b.m))]; X += c[0] * s; Y += c[1] * s; Z += c[2] * s; }
  }
  if (!parts.length) { t.textContent = 'この点からは、決まった向きの回折の光は目に来ない（うすいもやだけ）・' + ang; sw.style.background = '#000'; return; }
  const k = Y > 0 ? 1 / Y : 0, rgb = O.xyz2rgb(X * k, Y * k, Z * k), mn = Math.min(...rgb), mx = Math.max(...rgb.map(v => v - Math.min(0, mn)));
  const c = rgb.map(v => Math.round(255 * Math.pow(Math.max(0, (v - Math.min(0, mn)) / mx), 1 / 2.2)));
  sw.style.background = `rgb(${c})`;
  t.textContent = '目に来ている光: ' + parts.join('、') + '・' + ang;
}

// ---------- 操作 ----------
function clampAim() { const r = Math.hypot(S.aim[0], S.aim[1]); if (r > 70) { S.aim[0] *= 70 / r; S.aim[1] *= 70 / r; } }
const R_MIN = 420, R_MAX = 1100; // 全体を見るときの目の距離（mm）。縮小しきったら目が遠ざかる
// 画面の点（px）を動かさずに拡大・縮小（k>1 で縮小）。視野を狭める（虫めがね）。いちばん広い視野より先は目が遠ざかる
function zoomAt(k, px, py) {
  const P = Scene.pickPx(S, cv, px, py);
  let f = S.fov, R = S.eye.R;
  if (k > 1) { f = Math.min(FOV_MAX, f * k); const rest = S.fov * k / f; if (rest > 1) R = Math.min(R_MAX, R * rest); }
  else { R = Math.max(R_MIN, R * k); const rest = S.eye.R * k / R; if (rest < 1) f = Math.max(FOV_MIN, f * rest); }
  if (f === S.fov && R === S.eye.R) return;
  S.fov = f; S.eye.R = R;
  if (P) for (let it = 0; it < 3; it++) { // P が同じ画面の点に来るよう、見る所（と目）を平行にずらす
    const Q = Scene.pickPx(S, cv, px, py); if (!Q) break; S.aim[0] += P[0] - Q[0]; S.aim[1] += P[1] - Q[1];
  }
  clampAim(); invalidate(true);
}
// まわす: 目が「見る所」のまわりを回る（左右は何周でも、上下は机の上だけ）
function orbit(dx, dy) { S.eye.az -= dx * 0.008; S.eye.el = Math.max(3 * DEG, Math.min(89.5 * DEG, S.eye.el + dy * 0.006)); syncSliders(); }
function moveBulb(dx, dy) { S.bulb.az -= dx * 0.008; S.bulb.el = Math.max(2 * DEG, Math.min(89 * DEG, S.bulb.el - dy * 0.006)); syncSliders(); }
// 動かす: つかんだ点が指についてくる
function pan(x0, y0, x1, y1) { const P0 = Scene.pickPx(S, cv, x0, y0), P1 = Scene.pickPx(S, cv, x1, y1); if (P0 && P1) { S.aim[0] += P0[0] - P1[0]; S.aim[1] += P0[1] - P1[1]; clampAim(); } }

// 左ドラッグ＝まわす（「光」を選ぶと光を動かす）、右ドラッグ・Shift＋ドラッグ・2本指＝動かす、ホイール・2本指＝拡大・縮小
// 手をはなしても少しまわりつづけて止まる（慣性。止まったら描かない）
const ptrs = new Map(); let moved = 0, pinch0 = 0, mid0 = null, last = null, btn = 0, vel = [0, 0], spinRaf = 0, lastT = 0;
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  try { cv.setPointerCapture(e.pointerId); } catch (_) {} ptrs.set(e.pointerId, [e.offsetX, e.offsetY]);
  moved = 0; last = [e.offsetX, e.offsetY]; btn = e.button === 2 || e.button === 1 || e.shiftKey ? 2 : 0; vel = [0, 0]; lastT = performance.now();
  cancelAnimationFrame(spinRaf); spinRaf = 0; cv.style.cursor = 'grabbing';
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); mid0 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
});
cv.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.set(e.pointerId, [e.offsetX, e.offsetY]);
  if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (mid0) pan(mid0[0], mid0[1], mid[0], mid[1]);
    if (pinch0 > 0 && d > 0) zoomAt(pinch0 / d, mid[0], mid[1]);
    pinch0 = d; mid0 = mid; moved += 10; invalidate(true); return;
  }
  if (ptrs.size > 2) return;
  const dx = e.offsetX - last[0], dy = e.offsetY - last[1]; last = [e.offsetX, e.offsetY]; moved += Math.abs(dx) + Math.abs(dy);
  if (moved < 4) return;
  const now = performance.now(), dt = Math.max(1, now - lastT); lastT = now;
  if (btn === 2) pan(e.offsetX - dx, e.offsetY - dy, e.offsetX, e.offsetY);
  else if (S.drag === 'bulb') moveBulb(dx, dy);
  else { // 慣性の速さ（1コマ 16ms あたり）。間が短いと大きく出すぎるので、ならして上限をつける
    orbit(dx, dy); const k = 16 / Math.max(12, dt), cap = v => Math.max(-10, Math.min(10, v));
    vel = [cap(vel[0] * 0.5 + dx * k * 0.5), cap(vel[1] * 0.5 + dy * k * 0.5)];
  }
  invalidate(true);
});
function spin() {
  spinRaf = 0; if (Power.away) return;
  vel = [vel[0] * 0.88, vel[1] * 0.88];   // はなしたあと最大でも 約80 px ぶん
  if (Math.hypot(vel[0], vel[1]) < 0.3) { invalidate(false); return; }
  orbit(vel[0], vel[1]); invalidate(true); spinRaf = requestAnimationFrame(spin);
}
function up(e) {
  if (!ptrs.has(e.pointerId)) return; ptrs.delete(e.pointerId); pinch0 = 0; mid0 = null; cv.style.cursor = '';
  if (ptrs.size === 1) { last = [...ptrs.values()][0]; return; }  // 2本指から1本に: そこから続ける
  if (moved < 4 && ptrs.size === 0) { const P = Scene.pickPx(S, cv, e.offsetX, e.offsetY); if (P) { S.probe = P; invalidate(false); if (S.sec) secSync(); } return; }
  if (ptrs.size === 0 && btn === 0 && S.drag === 'eye' && performance.now() - lastT < 80) spinRaf = requestAnimationFrame(spin);
}
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('wheel', e => { e.preventDefault(); const d = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY; zoomAt(Math.exp(Math.max(-1, Math.min(1, d * 0.002))), e.offsetX, e.offsetY); }, { passive: false });

function probeScreen() { const p = Scene.project(S, cv, S.probe); const w = cv.clientWidth, h = cv.clientHeight; return p && p[0] >= 0 && p[0] <= w && p[1] >= 0 && p[1] <= h ? p : [w / 2, h / 2]; }
$('zIn').onclick = () => { const [x, y] = probeScreen(); zoomAt(1 / 4, x, y); };
$('zOut').onclick = () => { zoomAt(4, cv.clientWidth / 2, cv.clientHeight / 2); };
$('zAll').onclick = () => { S.fov = FOV_MAX; S.eye.R = R_MIN; S.aim = [0, 0, 0]; invalidate(false); };
$('zoom').oninput = e => {
  const f = FOV_MAX * Math.pow(FOV_MIN / FOV_MAX, e.target.value / 1000); const [x, y] = probeScreen(); zoomAt(f / S.fov, x, y);
};
function seg(id, keyName, after) {
  const box = $(id);
  box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S[keyName] = b.dataset.v; for (const x of box.children) x.classList.toggle('on', x === b); after?.(); invalidate(false); });
}
function discText() { const d = O.DISCS[S.disc]; $('discText').textContent = `溝の間かく ${d.d} µm（規格）・ピットの幅 約${d.w} µm・深さ 約${d.h} µm（推定）`; }
seg('segDisc', 'disc', () => { discText(); if (S.sec) { secSync(); secKick(); } if (S.rd) { Reader.reset(S); secKick(); } }); seg('segLight', 'light'); seg('segDrag', 'drag');
$('eyeEl').oninput = e => { S.eye.el = e.target.value * DEG; invalidate(true); };
$('bulbEl').oninput = e => { S.bulb.el = e.target.value * DEG; invalidate(true); };
function syncSliders() { $('eyeEl').value = Math.round(S.eye.el / DEG); $('bulbEl').value = Math.round(S.bulb.el / DEG); }
discText();
new ResizeObserver(() => invalidate(false)).observe(cv);
// 画面を離れたら: 描く予定を止める（rAF はブラウザが止める。粗い→きれいの切りかえのタイマーだけ止める）
Power.on({ pause() { clearTimeout(fineTimer); }, resume() { invalidate(false); } });
invalidate(false);

// ---------- 断面の波 ----------
const sec = $('sec'), sctx = sec.getContext('2d');
let rdT = 0, secT = 0, secLast = 0, secRaf = 0, sweepT = 0, sweepDir = 1, sweep = false;
function secSync() {
  // 調べている点の光の向き（溝に直角な成分）と、見えている色の波長を持ちこむ
  const p = Scene.probe(S, cv.clientWidth / cv.clientHeight, S.probe);
  if (p) { S.secSinI = p.aG; S.secEye = p.zone === 'data' ? p.bG : null; const b = p.bands.find(x => x.m !== 0); if (b) S.secNm = Math.round((b.nm0 + b.nm1) / 2); }
  $('secNm').value = S.secNm; $('secNmText').textContent = S.secNm + ' nm';
}
function secFrame(now) {
  secRaf = 0; if (!S.sec && !S.rd) return;
  const dt = Math.min(0.05, (now - (secLast || now)) / 1000);
  if (S.rd) { // 読み取り機（②は動かないので、さわったときだけ描く）
    const live = (S.rdPlay || Reader.busy(S)) && S.rdStep !== 1;   // ⑤の計算中は止めていても進める
    const dtR = Math.min(0.25, (now - (secLast || now)) / 1000); // 描くのがおそい端末でも、進む速さは同じに
    if (live) { rdT += dtR; Reader.advance(S, dtR); }
    secLast = now;
    const r = sec.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    if (sec.width !== Math.round(r.width * dpr) || sec.height !== Math.round(r.height * dpr)) { sec.width = Math.round(r.width * dpr); sec.height = Math.round(r.height * dpr); }
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0); Reader.draw(sctx, r.width, r.height, S, rdT);
    if (live) secRaf = requestAnimationFrame(secFrame);
    return;
  }
  if (S.secPlay) secT += dt;
  // 5段目「色を変えると」: 波長をゆっくり行き来させる（420〜680 nm、0.5 秒ごとに 20 nm）
  if (S.secPlay && S.secStep === 4 && sweep) { sweepT += dt; if (sweepT > 0.5) { sweepT = 0; S.secNm += 20 * sweepDir; if (S.secNm >= 680 || S.secNm <= 420) sweepDir *= -1; $('secNm').value = S.secNm; $('secNmText').textContent = S.secNm + ' nm'; } }
  secLast = now;
  const r = sec.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  if (sec.width !== Math.round(r.width * dpr)) { sec.width = Math.round(r.width * dpr); sec.height = Math.round(r.height * dpr); }
  sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  Section.draw(sctx, r.width, r.height, S, secT);
  if (S.secPlay) secRaf = requestAnimationFrame(secFrame); // 止めているときは描き直さない（電池）
}
function secKick() { if (!secRaf) { secLast = 0; secRaf = requestAnimationFrame(secFrame); } }
function secStep(i) {
  S.secStep = Math.max(0, Math.min(4, i));
  $('secCap').textContent = Section.STEPS[S.secStep].c;
  $('secPrev').disabled = S.secStep === 0; $('secNext').disabled = S.secStep === 4;
  if (S.secStep === 3) secSync(); // 4段目は、調べている点の色にもどす
  sweep = S.secStep === 4;
  secKick();
}
$('secPrev').onclick = () => S.rd ? rdStep(S.rdStep - 1) : secStep(S.secStep - 1);
$('secNext').onclick = () => S.rd ? rdStep(S.rdStep + 1) : secStep(S.secStep + 1);
function setSec(on) {
  if (on && S.rd) setRd(false);
  $('rdBtn').hidden = on;
  S.sec = on; sec.hidden = !on; $('secGrp').hidden = !on; $('secNav').hidden = !on; $('result').hidden = on;
  if (on) secStep(0); $('secBtn').classList.toggle('on', on); $('secBtn').textContent = on ? '円盤にもどる' : '断面の波を見る';
  if (on) { secSync(); secKick(); } else invalidate(false);
}
$('secBtn').onclick = () => setSec(!S.sec);
$('secClose').onclick = () => setSec(false);
$('secPlay').onclick = () => { S.secPlay = !S.secPlay; $('secPlay').textContent = S.secPlay ? '止める' : 'うごかす'; secKick(); };
$('secNm').oninput = e => { sweep = false; S.secNm = +e.target.value; $('secNmText').textContent = S.secNm + ' nm'; secKick(); };

// ---------- 読み取り機（5段。計算は readout.js、絵は reader.js） ----------
function rdStep(i) {
  const last = Reader.STEPS.length - 1;
  S.rdStep = Math.max(0, Math.min(last, i));
  $('secCap').textContent = Reader.STEPS[S.rdStep].c;
  $('secPrev').disabled = S.rdStep === 0; $('secNext').disabled = S.rdStep === last;
  $('rdBack').hidden = S.rdStep < 2; $('rdServo').hidden = S.rdStep !== 4;
  secKick();
}
function setRd(on) {
  if (on && S.sec) setSec(false);
  S.rd = on; sec.hidden = !on; $('rdGrp').hidden = !on; $('secNav').hidden = !on; $('result').hidden = on; $('secBtn').hidden = on;
  $('rdBtn').classList.toggle('on', on); $('rdBtn').textContent = on ? '円盤にもどる' : '読み取り機を見る';
  if (on) { Reader.reset(S); rdStep(0); } else invalidate(false);
}
$('rdBtn').onclick = () => setRd(!S.rd);
$('rdClose').onclick = () => setRd(false);
$('rdPlay').onclick = () => { S.rdPlay = !S.rdPlay; $('rdPlay').textContent = S.rdPlay ? '止める' : 'うごかす'; secKick(); };
$('rdBack').onclick = () => { S.rdOff = 0; secKick(); };
$('rdServo').onclick = () => { S.rdServo = !S.rdServo; $('rdServo').classList.toggle('on', S.rdServo); $('rdServo').textContent = S.rdServo ? '追いかけ中（押すと止める）' : '追いかける'; secKick(); };
$('rdView').onclick = () => { Reader.resetCam(S); secKick(); };
{ // 読み取り機: 左ドラッグ＝まわす、右・中ドラッグ／Shift＝動かす、ホイール・2本指＝拡大縮小、ほこり・光の点はつかんで動かす、ダブルクリック＝向きをもどす
  const ptrs = new Map(); let mode = null, pinch = 0;
  const pt = e => [e.offsetX, e.offsetY];
  sec.addEventListener('contextmenu', e => { if (S.rd) e.preventDefault(); });
  sec.addEventListener('pointerdown', e => {
    if (!S.rd) return; ptrs.set(e.pointerId, pt(e)); try { sec.setPointerCapture(e.pointerId); } catch (_) {}
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); mode = 'two'; return; }
    mode = Reader.hit(S, e.offsetX, e.offsetY) ? 'obj' : (e.button === 2 || e.button === 1 || e.shiftKey) ? 'pan' : 'orbit';
    sec.style.cursor = mode === 'obj' ? 'grabbing' : 'move';
  });
  sec.addEventListener('pointermove', e => {
    if (!S.rd) return;
    if (!ptrs.has(e.pointerId)) { sec.style.cursor = Reader.hit(S, e.offsetX, e.offsetY) ? 'grab' : 'default'; return; }
    const p0 = ptrs.get(e.pointerId), p = pt(e), dx = p[0] - p0[0], dy = p[1] - p0[1];
    if (mode === 'two' && ptrs.size === 2) {
      const other = [...ptrs.entries()].find(([k]) => k !== e.pointerId)[1], d1 = Math.hypot(p[0] - other[0], p[1] - other[1]);
      if (pinch > 0) Reader.zoom(S, d1 / pinch); pinch = d1; Reader.pan(S, dx / 2, dy / 2);
    } else if (mode === 'obj') Reader.dragObj(S, dx, dy);
    else if (mode === 'pan') Reader.pan(S, dx, dy);
    else if (mode === 'orbit') Reader.orbit(S, dx, dy);
    ptrs.set(e.pointerId, p); secKick();
  });
  const end = e => { ptrs.delete(e.pointerId); if (ptrs.size === 0) { mode = null; sec.style.cursor = 'default'; } else if (mode === 'two') mode = 'orbit'; };
  sec.addEventListener('pointerup', end); sec.addEventListener('pointercancel', end);
  sec.addEventListener('wheel', e => { if (!S.rd) return; e.preventDefault(); const d = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY; Reader.zoom(S, Math.exp(-Math.max(-1, Math.min(1, d * 0.002)))); secKick(); }, { passive: false });
  sec.addEventListener('dblclick', () => { if (S.rd) { Reader.resetCam(S); secKick(); } });
}
Power.on({ pause() {}, resume() { if (S.sec || S.rd) secKick(); } });

// デバッグ用: 状態を見る・描かせる（ペインが隠れていると requestAnimationFrame が止まるため。RULES 5）
window.__cdra = { S, O, setSec, setRd, rdStep, rdDraw() { const r = sec.getBoundingClientRect(); return Reader.draw(sctx, r.width, r.height, S, rdT); }, secDraw() { const r = sec.getBoundingClientRect(); return Section.draw(sctx, r.width, r.height, S, secT); }, render() { dirty = true; rafOn = false; frame(); return info; }, probe: () => Scene.probe(S, cv.clientWidth / cv.clientHeight, S.probe), zoomAt, invalidate };
