// 月を入れかえたら — 画面（ボタン・数字・描く）。動くものはないので、押したときと大きさが変わったときだけ描く
'use strict';
window.__moswErr = [];
window.addEventListener('error', e => window.__moswErr.push(String(e.message)));

const $ = id => document.getElementById(id);
const cv = $('cv'), g = cv.getContext('2d');
const S = { mode: 'moon', id: 'moon', s: 0.5, fov: 50, star: 'sun', dist: 'same' };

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

const LABS = { moon: ['空での大きさ', '満ちたときの明るさ', '満ち欠けのひとめぐり', '潮の満ち干の差'], sun: ['空での大きさ', '昼の明るさ', '1年の長さ', '地球のならし温度'] };
// 小さい数も2けたで（0.00035 倍など）
const sigS = v => v === 0 ? '0' : v < 1 ? String(Number(v.toPrecision(2))) : sig(v);

function draw() {
  // 画面の切りかえ（上の固定部分の高さは変わらない。ボタンの列だけ入れかわる）
  for (const el of document.querySelectorAll('[data-for]')) el.hidden = el.dataset.for !== S.mode;
  for (const x of $('mode').children) x.classList.toggle('on', x.dataset.m === S.mode);
  document.querySelectorAll('.num .lab').forEach((el, i) => { el.textContent = LABS[S.mode][i]; });
  $('top').firstElementChild.textContent = S.mode === 'sun' ? '太陽を入れかえたら' : '月を入れかえたら';
  if (S.mode === 'sun') return drawSunMode();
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

function drawSunMode() {
  const s = SUNS.find(x => x.id === S.star), o = starCalc(s, S.dist);
  const w = cv.clientWidth, h = cv.clientHeight, st = { s, o, fov: S.fov };
  g.clearRect(0, 0, w, h);
  drawStarScene(g, w, h, st);
  drawStarSide(g, w, h, s, o);
  S.last = { c: o };
  const tC = Math.round(o.teq - 273.15), hot = o.teq + 33 >= 373, cold = o.teq + 33 < 273;
  $('nAng').textContent = s.bh ? '見えない' : sigS(o.ang) + '°';
  $('sAng').textContent = s.bh ? '光らない。半径 約 3 km' : s.id === 'sun' ? 'いまの太陽' : `太陽の ${sigS(o.angSun)} 倍`;
  $('nBri').textContent = `${sigS(o.vis)} 倍`;
  $('sBri').textContent = s.bh ? '昼が来ない' : `地面は${luxWord(st.lux)}`;
  $('nMon').textContent = o.years < 1 ? span(o.years * 365.25) : `${o.years >= 100 ? fmt(Math.round(o.years)) : sig(o.years)} 年`;
  const dTxt = o.d >= 10 ? fmt(Math.round(o.d)) : o.d >= 1 ? sig(o.d) : String(Number(o.d.toPrecision(2)));
  $('sMon').textContent = `星まで ${dTxt} au`;
  $('nTid').textContent = `${tC}℃`;
  $('sTid').textContent = s.id === 'sun' ? '温室効果なし（実際 15℃）' : '温室効果なし';
  $('nTid').classList.toggle('warn', hot || cold);
  if (o.inside) for (const k of ['Ang', 'Bri', 'Mon', 'Tid']) { $('n' + k).textContent = '—'; $('s' + k).textContent = '地球が星の中にいて出せない'; }
  $('say').textContent = sayingSun(s, o, tC, hot, cold);
  for (const x of $('pickS').children) x.setAttribute('aria-pressed', x.dataset.id === S.star);
  for (const x of $('dist').children) x.classList.toggle('on', x.dataset.d === S.dist);
  for (const x of $('fov').children) x.classList.toggle('on', +x.dataset.f === S.fov);
  $('starNotes').textContent = SUNS.filter(x => x.note).map(x => `${x.name}: ${x.note}`).join('／');
}

function sayingSun(s, o, tC, hot, cold) {
  if (o.inside) {
    const r = s.rAu ? `約 ${sig(s.R * RSUN_KM / AU_KM)} au（測り方で ${s.rAu[0]}〜${s.rAu[1]} au）` : `約 ${sig(s.R * RSUN_KM / AU_KM)} au`;
    return `${s.name}の半径は${r}。地球の軌道（1 au）も火星の軌道（1.5 au）も、まるごと星の中です。`;
  }
  if (s.bh) return `${S.dist === 'warm' ? 'どこまで近づいても光は届かず、同じあたたかさの距離はありません。' : '光がないので昼が来ません。'}重さは同じなので 1 年の長さは変わりません。地面は長い時間をかけて、地球の中の熱だけの約 ${tC}℃ まで冷えます（推定）。`;
  if (s.id === 'sun') return 'いまの空。太陽は、手をのばした先の 5 円玉の穴くらいの大きさです。';
  if (S.dist === 'warm') {
    const dir = o.d < 1 ? '近づける' : '遠ざける';
    const vis = o.vis < 0.6 ? `目に見える光はいまの ${Math.round(o.vis * 100)}% で、光の多くが${s.T < 5772 ? '赤外線' : '紫外線'}です。` : '';
    const lock = o.d < 0.2 ? '潮の力で、地球はいつも同じ面を星に向けるようになるかもしれません（計算していない）。' : '';
    return `届く光をいまと同じにするには ${o.d < 0.1 ? sigS(o.d) : sig(o.d)} au まで${dir}。1年は ${o.years < 1 ? span(o.years * 365.25) : sig(o.years) + ' 年'}。${vis}${lock}`;
  }
  const big = o.ang >= 5 ? `空の ${Math.round(o.ang)}° をおおう大きさで、` : '';
  const temp = tC >= 2500 ? '岩も蒸発する熱さ。地球はとけて、少しずつ蒸発していきます（速さは計算していない）。'
    : tC >= 1200 ? '岩もとける熱さです（目安）。'
    : tC >= 100 ? '温室効果がなくても海が沸く熱さです。'
    : hot ? 'いまと同じ温室効果なら、海が沸く熱さです（目安）。'
    : tC <= -210 ? '空気（窒素や酸素）もこおって地面に積もる冷たさです。'
    : cold ? 'いまと同じ温室効果でも、海が凍る冷たさです（目安）。' : '';
  return `${s.name}を 1 au に置くと、${big}地球のならし温度は ${tC}℃。${temp}`;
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
// 太陽のかわりの星のボタン・距離・切りかえ
for (const s of SUNS) {
  const bt = document.createElement('button');
  bt.textContent = s.chip; bt.dataset.id = s.id; bt.setAttribute('aria-pressed', s.id === S.star);
  bt.onclick = () => { S.star = s.id; draw(); };
  $('pickS').appendChild(bt);
}
for (const bt of $('dist').children) bt.onclick = () => { S.dist = bt.dataset.d; draw(); };
for (const bt of $('mode').children) bt.onclick = () => { S.mode = bt.dataset.m; draw(); };
$('ph').oninput = e => { S.s = +e.target.value; draw(); };
for (const bt of $('fov').children) bt.onclick = () => { S.fov = +bt.dataset.f; for (const x of $('fov').children) x.classList.toggle('on', x === bt); draw(); };
new ResizeObserver(resize).observe(cv);
if (document.fonts) document.fonts.ready.then(draw);

// デバッグ用: 状態を見る・好きな値で描く
window.__mosw = { S, draw, calc, BODIES, SUNS, starCalc, set(o) { Object.assign(S, o); draw(); return S.last.c; } };
