// 月を入れかえたら — 画面（ボタン・数字・描く）。動くものはないので、押したときと大きさが変わったときだけ描く
'use strict';
window.__moswErr = [];
window.addEventListener('error', e => window.__moswErr.push(String(e.message)));

const $ = id => document.getElementById(id);
const cv = $('cv'), g = cv.getContext('2d');
const S = { id: 'moon', s: 0.5, fov: 50 };

const span = v => v >= 2 ? sig(v) + ' 日' : sig(v * 24) + ' 時間';
const fmt = (v, d = 0) => v.toLocaleString('ja-JP', { maximumFractionDigits: d, minimumFractionDigits: 0 });
function sig(v) { return v >= 100 ? fmt(Math.round(v)) : v >= 10 ? fmt(v, 1) : fmt(v, 2); }
function len(m) { return m >= 1000 ? sig(m / 1000) + ' km' : m >= 1 ? sig(m) + ' m' : fmt(m * 100, 0) + ' cm'; }

function resize() {
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.max(1, Math.round(r.height * dpr));
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  draw();
}

function draw() {
  const b = BODIES.find(x => x.id === S.id), c = calc(b), ph = phase(S.s, b);
  const w = cv.clientWidth, h = cv.clientHeight;
  g.clearRect(0, 0, w, h);
  drawScene(g, w, h, { b, c, ph, fov: S.fov });
  drawSide(g, w, h, b, c);
  S.last = { c, ph };
  // 数字
  const moon = b.id === 'moon';
  $('nAng').textContent = sig(c.ang) + '°';
  $('sAng').textContent = moon ? 'いまの月' : (b.rings ? `月の ${sig(c.angMoon)} 倍・環 ${fmt(c.angRing, 0)}°` : `月の ${sig(c.angMoon)} 倍`);
  if (b.star) { $('nBri').textContent = '—'; $('sBri').textContent = '自分で光る'; }
  else { $('nBri').textContent = moon ? '1 倍' : `${sig(c.bright)} 倍`; $('sBri').textContent = `地面は${luxWord(c.luxFull)}`; }
  $('nMon').textContent = span(c.synodicDays);
  $('sMon').textContent = `1周は ${span(c.periodDays)}・` + ({ earth: '月が地球を回る', double: '回り合う', body: '地球が回る' })[c.orbit];
  $('nTid').textContent = c.tideTooBig ? '100 m 超' : len(c.tideM);
  $('sTid').textContent = c.tideTooBig ? '式の外。高さは出せない' : (moon ? '外洋で。目安' : `月の ${sig(c.tideM / calc(BODIES[0]).tideM)} 倍。目安`);
  $('nTid').classList.toggle('warn', c.tideTooBig && !c.inside);
  if (c.inside) for (const k of ['Ang', 'Bri', 'Mon', 'Tid']) { $('n' + k).textContent = '—'; $('s' + k).textContent = '地球が中にいて出せない'; }
  $('say').textContent = saying(b, c);
  // 満ち欠けの文字
  const s = S.s, days = s * c.synodicDays;
  const word = Math.abs(s - 0.5) < 0.03 ? '満ちている' : (s < 0.03 || s > 0.97) ? '新' : s < 0.5 ? '満ちていく' : '欠けていく';
  // 星が高さ 16° にあるときの太陽の高さ → 時間帯（満ちていくなら夕方、欠けていくなら明け方）。−12° より下（天文薄明・夜）は「夜」
  const sa = sunSky(ph).alt, eve = ph.waxing;
  const when = sa > 0 ? '昼（太陽が出ている）' : sa > -6 ? (eve ? '日の入りすぐ' : '日の出まえ') : sa > -12 ? (eve ? '夕方の薄明' : '明け方の薄明') : '夜';
  $('phTxt').textContent = b.star ? '（自分で光るので、満ち欠けはない）' : `${word}（新から ${span(days)}）・${when}`;
  $('ph').disabled = !!b.star;
  // つまみ・ボタンの見た目を状態にそろえる（__mosw.set で変えたときも）
  $('ph').value = S.s;
  for (const x of $('pick').children) x.setAttribute('aria-pressed', x.dataset.id === S.id);
  for (const x of $('fov').children) x.classList.toggle('on', +x.dataset.f === S.fov);
}

function saying(b, c) {
  if (c.inside) return `太陽の半径は約 70 万 km。月の距離（38 万 km）に置くと、地球は太陽の中に入ってしまいます。`;
  if (c.earthBreaks) return `${b.name}に近すぎて、地球が引きちぎられる距離の内側です。`;
  if (c.bodyBreaks) return `地球に近すぎて、${b.name}が引きちぎられる距離の内側です。`;
  if (b.id === 'moon') return 'いまの空。月は、手をのばした先の 5 円玉の穴くらいの大きさです。';
  if (c.orbit === 'body') return `回る中心が${b.name}の中に入り、地球のほうが${b.name}の月になって ${span(c.periodDays)}でひとまわりします。地球が砕けるのは、いまの ${fmt(D_MOON / c.rocheEarth, 1)} 分の 1 の距離まで近づいたときです。`;
  if (c.orbit === 'double') return `回る中心が地球の外（${fmt(Math.round(c.bary / 1000) * 1000)} km）に出て、地球と${b.name}が宇宙の1点のまわりを回り合います（いまの月なら、中心は地球の中）。`;
  if (c.tideM > 3) return `外洋での潮の満ち干の差が、いまの月の ${sig(c.tideM / calc(BODIES[0]).tideM)} 倍になります（目安）。`;
  return `${b.name}は月の ${sig(c.angMoon)} 倍の大きさに見えます。ふつうの月と同じように地球のまわりを回ります。`;
}

// 星のボタン
for (const b of BODIES) {
  const bt = document.createElement('button');
  bt.textContent = b.name; bt.dataset.id = b.id; bt.setAttribute('aria-pressed', b.id === S.id);
  bt.onclick = () => { S.id = b.id; for (const x of $('pick').children) x.setAttribute('aria-pressed', x.dataset.id === S.id); draw(); };
  $('pick').appendChild(bt);
}
$('ph').oninput = e => { S.s = +e.target.value; draw(); };
for (const bt of $('fov').children) bt.onclick = () => { S.fov = +bt.dataset.f; for (const x of $('fov').children) x.classList.toggle('on', x === bt); draw(); };
new ResizeObserver(resize).observe(cv);
if (document.fonts) document.fonts.ready.then(draw);

// デバッグ用: 状態を見る・好きな値で描く
window.__mosw = { S, draw, calc, BODIES, set(o) { Object.assign(S, o); draw(); return S.last.c; } };
