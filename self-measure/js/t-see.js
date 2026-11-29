// 見る: 盲点・色の見分け・色の点の数字（二色覚のシミュレーションつき）・ミュラー・リヤー錯視・全体と細部（Navon）
'use strict';

// ---------- 盲点 ----------
SM.add({
  id: 'blind', group: 'see', name: '盲点', hint: '片目で見ると、点が消える場所がある',
  predict: { q: '片目で1点を見つめたとき、すぐ近くに<b>見えない場所</b>はあると思う？', opts: [{ v: 'yes', label: 'ある' }, { v: 'no', label: 'ない' }, { v: '?', label: 'わからない' }] },
  srcs: ['Mariotte 1668（盲点の発見）', 'Ramachandran 1992（脳がうめる）'],
  async run(ctx) {
    ctx.q('<b>左目を手でかくし</b>、右目で左の <b>＋</b> だけを見つめてください。顔は画面から 40〜50cm。<br>丸がゆっくり右へ動きます。<b>丸が消えたら</b>「消えた」、<b>また見えたら</b>「見えた」。');
    const W = ctx.fitW(640), H = 160, { g } = ctx.canvas(W, H);
    const st = { x: 40, gone: null, back: null, ended: false };
    const row = h('div', { class: 'row' });
    const bGone = h('button', { class: 'btn', onclick: () => { if (st.gone == null) { st.gone = st.x; bGone.disabled = true; bBack.disabled = false; } } }, '消えた');
    const bBack = h('button', { class: 'btn', disabled: true, onclick: () => { st.back = st.x; st.ended = true; } }, '見えた');
    const bStop = h('button', { class: 'btn sub', onclick: () => { st.ended = true; } }, '最後まで消えなかった');
    row.append(bGone, bBack, bStop); ctx.el.append(row);
    await ctx.press('はじめる');
    let last = await ctx.frame();
    while (!st.ended && st.x < W - 16) {
      const t = await ctx.frame(); st.x += Math.min(0.05, (t - last) / 1000) * 45; last = t;
      g.fillStyle = '#e8eef2'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#111'; g.font = '28px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('＋', 24, H / 2);
      g.fillStyle = '#c0392b'; g.beginPath(); g.arc(st.x, H / 2, 10, 0, 7); g.fill();
    }
    row.remove();
    const found = st.gone != null;
    return {
      value: found ? 1 : 0,
      got: found ? '見えない場所があった' : '見つからなかった',
      compare: null,
      norm: found
        ? 'だれの目にも盲点があります。視神経が目から出ていく所には、光を感じる細胞がないためです。ふだん気づかないのは、もう片方の目と、脳がまわりの模様で穴をうめているからです。'
        : 'だれの目にも盲点はあります（＋から耳の側へ約15°）。顔と画面の距離を変えると見つかりやすくなります。',
      more: '盲点の大きさは、たて約7°・よこ約5°ほど（月なら10個以上入る大きさ）。盲点の中に入った丸のあとが、まわりの白でうまっていたなら、それが脳の「うめる」はたらきです。',
    };
  },
});

// ---------- 色の見分け（階段法） ----------
SM.add({
  id: 'hue', group: 'see', name: '色の見分け', hint: '4つの色から、1つだけちがう色を選ぶ',
  predict: { q: '色の小さなちがいを見分けるのは？', opts: [{ v: 2, label: '得意' }, { v: 1, label: 'ふつう' }, { v: 0, label: '苦手' }] },
  srcs: ['Levitt 1971（階段法）'],
  async run(ctx) {
    ctx.q('4つのうち、<b>1つだけ少しちがう色</b>を押してください。正解すると差が小さくなります。');
    const p = ctx.prog('');
    const S = new SM.Stair(24, { factor: 0.7, min: 0.3, max: 60, reversals: 6 });
    const grid = h('div', { class: 'row' }); ctx.el.append(grid);
    while (!S.done) {
      const base = rnd(360), odd = rnd(4), d = S.x * (Math.random() < .5 ? 1 : -1);
      p.textContent = `差 ${S.x.toFixed(1)}°（${S.n + 1}回目）`;
      const ok = await new Promise((res, rej) => {
        grid.textContent = '';
        for (let i = 0; i < 4; i++) {
          const hue = (base + (i === odd ? d : 0) + 360) % 360;
          grid.append(h('button', { style: `width:72px;height:72px;border-radius:10px;border:none;background:hsl(${hue} 55% 55%)`, 'aria-label': '色 ' + (i + 1),
            onclick: () => ctx.alive() ? res(i === odd) : rej(SM.ABORT) }));
        }
      });
      S.answer(ok);
      await ctx.wait(150);
    }
    const v = S.value;
    return {
      value: v, got: `色相の差 ${v.toFixed(1)}°`,
      norm: '数が小さいほど、小さな色のちがいを見分けられたことになります。画面の色の出方で大きく変わるので、ほかの人とくらべるときは同じ画面で。',
      more: '色相（色の輪の角度）で差をつけています。輪のどこの色かで見分けやすさが変わります（ここでは毎回ばらばらの色）。2回正解で差を小さく、1回まちがいで大きくする「階段法」で、およそ7割正解できる差を求めています。',
    };
  },
});

// ---------- 色の点の数字 ----------
// 線形 RGB ↔ LMS（Viénot・Brettel・Mollon 1999）。L だけ（または M だけ）がちがう2色は、
// 同じ論文の二色覚のシミュレーションでは同じ色になる（その錐体が無い見え方では区別がつかない）。
const LMS = [[17.8824, 43.5161, 4.11935], [3.45565, 27.1554, 3.86714], [0.0299566, 0.184309, 1.46709]];
const inv3 = m => {
  const [a, b, c] = m[0], [d, e, f] = m[1], [g, hh, i] = m[2], A = e * i - f * hh, B = -(d * i - f * g), C = d * hh - e * g, det = a * A + b * B + c * C;
  return [[A / det, -(b * i - c * hh) / det, (b * f - c * e) / det], [B / det, (a * i - c * g) / det, -(a * f - c * d) / det], [C / det, -(a * hh - b * g) / det, (a * e - b * d) / det]];
};
const RGB = inv3(LMS);
const mul = (m, v) => m.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const lin = c => (c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const gam = c => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const toLin = rgb => rgb.map(lin), toS = l => l.map(c => Math.round(Math.max(0, Math.min(255, gam(Math.max(0, c))))));
// 二色覚のシミュレーション（Viénot 1999。線形 RGB → 線形 RGB）
SM.dichro = (l, type) => {
  const [L, M, S] = mul(LMS, l);
  const q = type === 'p' ? [2.02344 * M - 2.52581 * S, M, S] : [L, 0.494207 * L + 1.24827 * S, S];
  return mul(RGB, q);
};
function plateColors(type) {
  // 背景色（線形）と、ある錐体だけを変えた図の色
  const bg = toLin([150, 140, 90]), lms = mul(LMS, bg);
  if (type === 'p') lms[0] *= 0.80; else if (type === 'd') lms[1] *= 1.22; else { lms[0] *= 0.72; lms[1] *= 0.72; lms[2] *= 0.72; }
  return { bg, fg: mul(RGB, lms) };
}
function drawPlate(g, W, digit, type, sim, seed) {
  // 数字の形をマスクに描く
  const mk = document.createElement('canvas'); mk.width = mk.height = W;
  const m = mk.getContext('2d'); m.fillStyle = '#000'; m.font = `bold ${W * 0.62}px sans-serif`; m.textAlign = 'center'; m.textBaseline = 'middle'; m.fillText(digit, W / 2, W / 2 + W * 0.03);
  const mask = m.getImageData(0, 0, W, W).data;
  const { bg, fg } = plateColors(type);
  let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.fillStyle = '#0b131a'; g.fillRect(0, 0, W, W);
  const R = W / 2 - 4;
  for (let k = 0; k < 2600; k++) {
    const x = r() * W, y = r() * W, rad = W * (0.008 + r() * 0.016);
    if ((x - W / 2) ** 2 + (y - W / 2) ** 2 > (R - rad) ** 2) continue;
    const inFig = mask[((y | 0) * W + (x | 0)) * 4 + 3] > 128;
    const k2 = 0.72 + r() * 0.56; // 明るさをばらばらにして、明るさの手がかりを消す
    let c = (inFig ? fg : bg).map(v => v * k2);
    if (sim) c = SM.dichro(c, sim);
    const [R8, G8, B8] = toS(c);
    g.fillStyle = `rgb(${R8},${G8},${B8})`; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
  }
}
SM.add({
  id: 'plate', group: 'see', name: '色の点の数字', hint: '点の中の数字を読む。二色覚の見え方のシミュレーションも',
  predict: { q: '色の点の中に隠れた数字、3枚のうち何枚読めると思う？', opts: [0, 1, 2, 3].map(v => ({ v, label: v + '枚' })) },
  judge: (g, v) => SM.diffWord(g, v, '枚'),
  srcs: ['Viénot・Brettel・Mollon 1999（二色覚のシミュレーションの式）', '日本眼科学会（色覚の多様性: 日本の男性の約5%、女性の約0.2%）'],
  async run(ctx) {
    ctx.q('点の中に見える<b>数字</b>を押してください。見えなければ「見えない」。');
    ctx.note('色覚の検査ではありません。画面の色の出方（明るさ・夜間モードなど）で見え方は大きく変わります。');
    const W = Math.min(300, ctx.fitW(300)), { g, box } = ctx.canvas(W, W);
    const types = shuffle(['p', 'd', 'n']), digits = shuffle([2, 3, 5, 6, 7, 8, 9]).slice(0, 3), seeds = [11, 23, 37].map(x => x * 7919 + rnd(9999));
    const ans = {}, pr = ctx.prog('');
    for (let i = 0; i < 3; i++) {
      pr.textContent = `${i + 1} / 3`;
      drawPlate(g, W, digits[i], types[i], null, seeds[i]);
      const a = await ctx.choose([...[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(v => ({ v, label: String(v) })), { v: -1, label: '見えない' }]);
      ans[types[i]] = a === digits[i];
    }
    const n = Object.values(ans).filter(Boolean).length;
    // 結果のあとに、シミュレーションで見くらべる
    ctx.clear();
    const names = { p: '1枚: L錐体（赤によく反応）だけがちがう色', d: '1枚: M錐体（緑によく反応）だけがちがう色', n: '1枚: 明るさだけがちがう色' };
    const sel = h('div', { class: 'row' });
    const W2 = W, cv = h('canvas'); cv.width = W2; cv.height = W2; cv.style.width = W2 + 'px';
    const g2 = cv.getContext('2d');
    let pi = 0, sim = null;
    const redraw = () => { const i = pi; drawPlate(g2, W2, digits[i], types[i], sim, seeds[i]); cap.textContent = `${i + 1}枚目（${digits[i]}）— ${names[types[i]].slice(4)}${ans[types[i]] ? '　あなた: 読めた' : '　あなた: 読めなかった'}`; };
    const cap = h('p', { class: 'note' });
    const bt = (label, f) => h('button', { class: 'opt', onclick: e => { f(); [...e.target.parentNode.children].forEach(b => b.classList.remove('on')); e.target.classList.add('on'); redraw(); } }, label);
    const after = h('div', { class: 'result' }, h('p', { class: 'q' }, h('b', null, '見くらべ')), h('div', { class: 'box' }, cv), cap,
      h('div', { class: 'row' }, ...[0, 1, 2].map(i => bt(`${i + 1}枚目`, () => { pi = i; }))),
      sel);
    sel.append(bt('ふつうの見え方', () => { sim = null; }), bt('1型（L錐体がない）のシミュレーション', () => { sim = 'p'; }), bt('2型（M錐体がない）のシミュレーション', () => { sim = 'd'; }));
    sel.firstChild.classList.add('on'); redraw();
    return {
      value: n, got: `${n} / 3 枚`, after,
      norm: '色を感じる細胞（錐体）は3種類。L錐体だけ、M錐体だけがちがう色は、その錐体がはたらかない見え方では同じ色になります。上の「見くらべ」で、その見え方のシミュレーションを試せます。<br>色覚の多様性は、日本の男性の約5%、女性の約0.2%にあります。',
      more: 'どの錐体の色でも点の明るさをばらばらにしてあるので、明るさの手がかりでは読みにくくしています。画面の色が正確でないと「Lだけがちがう色」は正しく出せません。読めなかったのが画面のせいか目のせいかは、この問題では分かりません。',
    };
  },
});

// ---------- ミュラー・リヤー錯視 ----------
SM.add({
  id: 'ml', group: 'see', name: '錯視（ミュラー・リヤー）', hint: '同じ長さに見えるまで線をのばす',
  predict: { q: '矢羽根のついた線の錯視に、だまされにくいほうだと思う？', opts: [{ v: 0, label: 'だまされにくい' }, { v: 1, label: 'ふつう' }, { v: 2, label: 'だまされやすい' }] },
  srcs: ['Müller-Lyer 1889'],
  async run(ctx) {
    const W = ctx.fitW(560), H = 200, { g } = ctx.canvas(W, H);
    ctx.q('下の線が上の線と<b>同じ長さに見える</b>ように、つまみを動かして「決定」。');
    const sl = h('input', { type: 'range', min: 0, max: 1000, value: 500 }); ctx.el.append(sl);
    const res = [];
    for (const fin of shuffle([1, -1])) {
      const L = W * 0.42, start = 0.6 + Math.random() * 0.8;
      sl.value = Math.round((start - 0.5) * 1000);
      // 上: 矢羽根つきの線（fin=1 は外向き＝長く見える、-1 は内向き＝短く見える）。下: 長さを変えられるただの線
      const drawFins = () => {
        const L2 = L * (0.5 + sl.value / 1000);
        g.fillStyle = '#0b131a'; g.fillRect(0, 0, W, H);
        g.strokeStyle = '#e8f0f4'; g.lineWidth = 3; g.lineCap = 'round';
        g.beginPath(); const x2 = (W - L2) / 2; g.moveTo(x2, 150); g.lineTo(x2 + L2, 150); g.stroke();
        const y1 = 60, x1 = (W - L) / 2, d = 20, out = fin > 0;
        g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 + L, y1);
        for (const [x, s] of [[x1, -1], [x1 + L, 1]]) {
          const dx = out ? d * s : -d * s;
          g.moveTo(x, y1); g.lineTo(x + dx, y1 - d); g.moveTo(x, y1); g.lineTo(x + dx, y1 + d);
        }
        g.stroke();
      };
      sl.oninput = drawFins; drawFins();
      await ctx.press('決定');
      res.push({ fin, ratio: (0.5 + sl.value / 1000) - 1 });
    }
    sl.remove();
    const outR = res.find(r => r.fin > 0).ratio, inR = res.find(r => r.fin < 0).ratio, amt = (outR - inR) * 100;
    return {
      value: amt, got: `錯視の大きさ ${amt.toFixed(0)}%`,
      norm: '外向きの矢羽根の線は長く、内向きは短く見えます。数は「外向きに合わせた長さ − 内向きに合わせた長さ」を、もとの長さの%にしたもの。0%なら錯視なし。かかり方は人によってちがいます。',
      more: `外向き: ${(outR * 100).toFixed(0)}%、内向き: ${(inR * 100).toFixed(0)}%（もとの長さとの差）。錯視の大きさは、矢羽根の角度や長さでも大きく変わるので、ほかの研究の数とは比べられません。同じ画面で、家族や友だちとくらべてみてください。`,
    };
  },
});

// ---------- 全体と細部（Navon） ----------
SM.add({
  id: 'navon', group: 'see', name: '全体と細部', hint: '小さな文字で作った大きな文字。どちらが早く目に入る？',
  predict: { q: '大きな形と、それを作る小さな文字。先に目に入るのは？', opts: [{ v: 'g', label: '大きな形' }, { v: 'l', label: '小さな文字' }, { v: '?', label: 'わからない' }] },
  judge: (g, v) => g === '?' ? null : ((v > 0) === (g === 'g') ? '予想どおり' : '予想と逆'),
  srcs: ['Navon 1977'],
  async run(ctx) {
    const W = Math.min(260, ctx.fitW(260)), { g } = ctx.canvas(W, W);
    const pat = { H: ['1001', '1001', '1111', '1001', '1001'], T: ['1111', '0110', '0110', '0110', '0110'] };
    const draw = (big, small) => {
      g.fillStyle = '#0b131a'; g.fillRect(0, 0, W, W);
      if (!big) return;
      g.fillStyle = '#e8f0f4'; g.font = `${W / 9}px 'IBM Plex Mono',monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
      const p = pat[big], cs = W / 6;
      p.forEach((row, y) => [...row].forEach((c, x) => { if (c === '1') g.fillText(small, W / 2 + (x - 1.5) * cs, W / 2 + (y - 2) * cs); }));
    };
    const rts = { g: [], l: [] };
    const q = ctx.q(''), pr = ctx.prog('');
    for (const level of shuffle(['g', 'l'])) {
      q.innerHTML = level === 'g' ? '<b>大きな形</b>は H と T のどちら？ できるだけ早く。' : '<b>小さな文字</b>は H と T のどちら？ できるだけ早く。';
      draw(null); await ctx.press('はじめる');
      for (let i = 0; i < 10; i++) {
        pr.textContent = `${i + 1} / 10`;
        draw(null); await ctx.wait(500 + rnd(500));
        const big = Math.random() < .5 ? 'H' : 'T', small = Math.random() < .5 ? 'H' : 'T';
        draw(big, small); const t0 = performance.now();
        const a = await ctx.choose([{ v: 'H', label: 'H' }, { v: 'T', label: 'T' }], { cls: 'opt' });
        const rt = performance.now() - t0, right = a === (level === 'g' ? big : small);
        if (right && i > 0) rts[level].push(rt); // 1回目は慣れのため使わない
      }
    }
    const mg = median(rts.g), ml = median(rts.l), d = ml - mg;
    return {
      value: d, got: d >= 0 ? `大きな形が ${d.toFixed(0)}ms 速い` : `小さな文字が ${(-d).toFixed(0)}ms 速い`,
      norm: '多くの人では、大きな形のほうを少し早く答えられます（全体が先）。ただし差は人と図の大きさで変わり、細部が先の人もいます。どちらがよい・わるいではありません。',
      more: `大きな形: ${mg.toFixed(0)}ms、小さな文字: ${ml.toFixed(0)}ms（正解した回の中央値）。ボタンを押す時間もふくむので、差だけを見てください。`,
    };
  },
});
