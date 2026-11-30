// 覚える・注意: 数字の記憶・色の記憶（Luck & Vogel 1997）・2つめの見落とし（注意の瞬き）・ストループ
'use strict';

// 数字ボタンで答えを入れる（入れた数字を見せる・消せる）
function keypad(ctx, len) {
  return new Promise((res, rej) => {
    let s = '';
    const show = h('div', { class: 'mono', style: 'font-size:28px;letter-spacing:.2em;min-height:40px' }, '');
    const pad = h('div', { class: 'row', style: 'max-width:360px' });
    const upd = () => { show.textContent = s || '　'; ok.disabled = s.length < 1; };
    for (const d of [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]) pad.append(h('button', { class: 'opt', style: 'width:56px', onclick: () => { if (s.length < len + 3) { s += d; upd(); } } }, String(d)));
    pad.append(h('button', { class: 'opt', onclick: () => { s = s.slice(0, -1); upd(); } }, '1つ消す'));
    const ok = h('button', { class: 'btn', onclick: () => { if (!ctx.alive()) return rej(SM.ABORT); wrap.remove(); res(s); } }, '決定');
    const wrap = h('div', { style: 'display:flex;flex-direction:column;gap:8px' }, show, pad, ok);
    ctx.el.append(wrap); upd();
  });
}

// ---------- 数字の記憶 ----------
SM.add({
  id: 'digits', group: 'mem', name: '数字の記憶', hint: '1つずつ出る数字を、何けたまで覚えられる？',
  predict: { q: '1つずつ出る数字を、順番どおりに何けたまで覚えられると思う？', opts: [4, 5, 6, 7, 8, 9].map(v => ({ v, label: v + 'けた' })) },
  judge: (g, v) => SM.diffWord(g, v, 'けた'),
  srcs: ['Miller 1956', 'Cowan 2001（覚えておける量は、まとまりにして数えると約4つ）', 'Woods ほか 2011（数字の記憶の平均）'],
  async run(ctx) {
    ctx.q('数字が1つずつ出ます。消えたら、<b>出た順に</b>入れてください。');
    const disp = h('div', { class: 'box mono', style: 'height:120px;font-size:56px' }, ''); ctx.el.append(disp);
    const pr = ctx.prog('');
    await ctx.press('はじめる');
    let len = 3, best = 0, fails = 0;
    while (len <= 12) {
      pr.textContent = `${len}けた`;
      const seq = Array.from({ length: len }, () => rnd(10));
      await ctx.wait(600);
      for (const d of seq) { disp.textContent = d; await ctx.wait(800); disp.textContent = ''; await ctx.wait(200); }
      const a = await keypad(ctx, len);
      if (a === seq.join('')) { best = len; len++; fails = 0; disp.textContent = '○'; }
      else { disp.textContent = '×'; if (++fails >= 2) break; }
      await ctx.wait(600); disp.textContent = '';
    }
    return {
      value: best, got: `${best}けた`,
      norm: 'よく「7つ前後」と言われますが、数字の読み方の長さ（言語）、測り方、その日の調子で変わります。声に出さずに頭の中でくり返す、2〜3けたずつまとめる、などの工夫でものびます。',
      more: '同じけた数で2回続けてまちがえたところで終わりにしています。',
    };
  },
});

// ---------- 色の記憶 ----------
SM.add({
  id: 'vwm', group: 'mem', name: '色の記憶', hint: '一瞬だけ見た色、いくつ覚えていられる？',
  predict: { q: '一瞬だけ見た色の四角を、いくつまで覚えていられると思う？', opts: [2, 3, 4, 5, 6, 8].map(v => ({ v, label: v + 'こ' })) },
  judge: (g, v) => SM.diffWord(g, +v.toFixed(1), 'こ', { same: 0.5 }),
  srcs: ['Luck & Vogel 1997', 'Cowan 2001（K の求め方）'],
  async run(ctx) {
    ctx.q('色の四角が<b>一瞬</b>出ます。少しあとにもう一度出たとき、<b>どれか1つの色が変わったか</b>を答えてください。24回。');
    const W = Math.min(320, ctx.fitW(320)), { g } = ctx.canvas(W, W);
    const cols = ['#e74c3c', '#3498db', '#2ecc71', '#f1c40f', '#9b59b6', '#ecf0f1', '#e67e22', '#1abc9c', '#111111'];
    const pr = ctx.prog('');
    const draw = items => {
      g.fillStyle = '#5c6670'; g.fillRect(0, 0, W, W);
      g.fillStyle = '#222'; g.fillRect(W / 2 - 3, W / 2 - 3, 6, 6);
      for (const it of items || []) { g.fillStyle = it.c; g.fillRect(it.x, it.y, W * 0.1, W * 0.1); }
    };
    draw(); await ctx.press('はじめる');
    const trials = shuffle([...Array(12)].map((_, i) => ({ n: 4, ch: i % 2 === 0 })).concat([...Array(12)].map((_, i) => ({ n: 6, ch: i % 2 === 0 }))));
    const tally = { 4: { h: 0, fa: 0, s: 0, d: 0 }, 6: { h: 0, fa: 0, s: 0, d: 0 } };
    for (let i = 0; i < trials.length; i++) {
      const tr = trials[i]; pr.textContent = `${i + 1} / ${trials.length}`;
      // 重ならない位置
      const pos = [];
      while (pos.length < tr.n) {
        const x = W * (0.08 + Math.random() * 0.74), y = W * (0.08 + Math.random() * 0.74);
        if (pos.every(p => Math.hypot(p.x - x, p.y - y) > W * 0.16) && Math.hypot(x + W * .05 - W / 2, y + W * .05 - W / 2) > W * 0.1) pos.push({ x, y });
      }
      const cc = shuffle([...cols]).slice(0, tr.n), items = pos.map((p, k) => ({ ...p, c: cc[k] }));
      draw(); await ctx.wait(700);
      draw(items); await ctx.frame(); const t0 = performance.now(); await ctx.wait(100); draw(); // 約0.1秒だけ見せる
      await ctx.wait(900);
      const test = items.map(x => ({ ...x }));
      if (tr.ch) { const k = rnd(tr.n), unused = cols.filter(c => !cc.includes(c)); test[k].c = unused[rnd(unused.length)]; }
      draw(test);
      const a = await ctx.choose([{ v: false, label: '同じ' }, { v: true, label: 'どれか変わった' }]);
      const t = tally[tr.n];
      if (tr.ch) { t.d++; if (a) t.h++; } else { t.s++; if (a) t.fa++; }
      draw();
    }
    const K = n => { const t = tally[n]; return Math.max(0, n * (t.h / t.d - t.fa / t.s)); };
    const k = (K(4) + K(6)) / 2;
    return {
      value: k, got: `約 ${k.toFixed(1)} こ`,
      norm: '一瞬見たものを覚えておける量は、多くの大人で3〜4こほど。思ったより少ないと感じる人が多い数です。',
      more: `4こ: ${K(4).toFixed(1)}、6こ: ${K(6).toFixed(1)}（K = こ数 ×（変わったときに「変わった」と答えた割合 − 変わらないのに「変わった」と答えた割合））。回数が少ないので、数は大きくぶれます。`,
    };
  },
});

// ---------- 2つめの見落とし（注意の瞬き） ----------
SM.add({
  id: 'blink', group: 'mem', name: '2つめの見落とし', hint: 'すばやく流れる文字の中の、2つの数字',
  predict: { q: 'すばやく流れる文字の中に数字が2つ。2つめを見落とすことはあると思う？', opts: [{ v: 0, label: 'ほとんどない' }, { v: 1, label: 'ときどき' }, { v: 2, label: 'よくある' }] },
  srcs: ['Raymond・Shapiro・Arnell 1992（注意の瞬き）'],
  async run(ctx) {
    ctx.note('<b>光の点滅が苦手な人は、この問題をとばしてください。</b>文字が1秒に約10こ、小さな四角の中で入れかわります。');
    ctx.q('文字が次々に出ます。その中に<b>数字が2つ</b>まざっています。終わったら、見えた数字を2つ答えてください。');
    const disp = h('div', { class: 'box mono', style: 'height:110px;width:110px;margin:0 auto;font-size:40px;color:#b8c4cc;background:#3a4650' }, '＋'); ctx.el.append(disp);
    const pr = ctx.prog('');
    await ctx.press('はじめる');
    // 1コマの長さを測って、約100msになるコマ数を決める
    let t = await ctx.frame(); const t1 = t; for (let i = 0; i < 20; i++) t = await ctx.frame();
    const fd = (t - t1) / 20, per = Math.max(1, Math.round(100 / fd));
    const lags = shuffle([1, 2, 3, 5, 7, 1, 2, 3, 5, 7, 2, 3, 5, 7, 3]);
    const L = 'ABCDEFGHJKLMNPRSTUVWXYZ'.split('');
    const st = {}; let dropped = 0;
    for (let i = 0; i < lags.length; i++) {
      pr.textContent = `${i + 1} / ${lags.length}`;
      const lag = lags[i], p1 = 5 + rnd(4), p2 = p1 + lag, len = p2 + 4;
      const d1 = 2 + rnd(8); let d2 = 2 + rnd(8); while (d2 === d1) d2 = 2 + rnd(8);
      const seq = Array.from({ length: len }, () => L[rnd(L.length)]); seq[p1] = String(d1); seq[p2] = String(d2);
      disp.textContent = '＋'; await ctx.wait(800);
      const shown = [];
      for (const ch of seq) { disp.textContent = ch; const a = await ctx.frame(); shown.push(a); for (let k = 1; k < per; k++) await ctx.frame(); }
      disp.textContent = '';
      // コマ落ち（1こが予定の1.5倍より長く出た）の回は数えない
      const bad = shown.slice(1).some((x, k) => x - shown[k] > per * fd * 1.5);
      const a1 = await keypad(ctx, 2);
      if (bad) { dropped++; continue; }
      const got1 = a1.includes(String(d1)), got2 = a1.includes(String(d2));
      if (!got1) continue; // 1つめが見えた回だけで、2つめを見る（研究と同じ数え方）
      st[lag] = st[lag] || { n: 0, k: 0 }; st[lag].n++; if (got2) st[lag].k++;
    }
    const ms = lag => Math.round(lag * per * fd);
    const rows = Object.keys(st).map(Number).sort((a, b) => a - b).map(l => `${ms(l)}ms あと: ${st[l].k}/${st[l].n}`);
    const near = [2, 3].reduce((s, l) => s + (st[l] ? st[l].k : 0), 0), nearN = [2, 3].reduce((s, l) => s + (st[l] ? st[l].n : 0), 0);
    const far = [7].reduce((s, l) => s + (st[l] ? st[l].k : 0), 0), farN = [7].reduce((s, l) => s + (st[l] ? st[l].n : 0), 0);
    const pn = nearN ? near / nearN : NaN, pf = farN ? far / farN : NaN;
    return {
      value: pn, far: pf, got: isFinite(pn) ? `0.2〜0.3秒あと: ${Math.round(pn * 100)}% 見えた` : '数えられる回が少なかった',
      norm: '1つめの数字に気づいてから0.2〜0.5秒ほどのあいだ、2つめを見落としやすくなります（注意の瞬き）。すぐ直後（約0.1秒）や、0.7秒ほどあとだと見えやすくなります。目は見ているのに、注意が追いつかないために起きます。',
      more: `1つめが見えた回のうち、2つめが見えた割合: <br>${rows.join('<br>')}<br>（0.7秒あと: ${isFinite(pf) ? Math.round(pf * 100) + '%' : '—'}）。1コマ ${fd.toFixed(1)}ms × ${per}。コマ落ちで数えなかった回: ${dropped}。`,
    };
  },
});

// ---------- ストループ ----------
SM.add({
  id: 'stroop', group: 'mem', name: '色と文字（ストループ）', hint: '文字の「色」を答える。意味にまどわされる？',
  predict: { q: '「あお」と赤い色で書いた字の色を答えるとき、字の意味にまどわされると思う？', opts: [{ v: 0, label: 'まどわされない' }, { v: 1, label: '少し' }, { v: 2, label: 'かなり' }] },
  srcs: ['Stroop 1935', 'MacLeod 1991（研究のまとめ）'],
  async run(ctx) {
    ctx.q('字の<b>意味ではなく、字の色</b>のボタンを、できるだけ早く押してください。24回。');
    const C = [['あか', '#e74c3c'], ['あお', '#3d8bfd'], ['みどり', '#2ecc71'], ['きいろ', '#f1c40f']];
    const disp = h('div', { class: 'box', style: 'height:120px;font-size:48px;font-weight:700' }, ''); ctx.el.append(disp);
    const pr = ctx.prog('');
    await ctx.press('はじめる');
    const trials = shuffle([...Array(24)].map((_, i) => i % 2 === 0));
    const rt = { s: [], d: [] }; let err = 0;
    for (let i = 0; i < trials.length; i++) {
      pr.textContent = `${i + 1} / ${trials.length}`;
      const ci = rnd(4), wi = trials[i] ? ci : (ci + 1 + rnd(3)) % 4;
      disp.textContent = '＋'; disp.style.color = '#8aa'; await ctx.wait(400 + rnd(300));
      disp.textContent = C[wi][0]; disp.style.color = C[ci][1];
      await ctx.frame(); const t0 = performance.now();
      const a = await ctx.choose(C.map((c, k) => ({ v: k, label: c[0] })));
      const t = performance.now() - t0;
      if (a !== ci) err++; else if (i > 1) (trials[i] ? rt.s : rt.d).push(t);
    }
    const d = median(rt.d) - median(rt.s);
    return {
      value: d, got: `意味がちがうと ${Math.round(d)}ms おそい`,
      norm: '字を読むことは慣れすぎていて、読まないようにしても自然に読んでしまいます。そのため、意味と色がちがうと答えがおそくなります。ほとんどの人に起きる、強くて安定した効果です。',
      more: `意味と色が同じ: ${Math.round(median(rt.s))}ms、ちがう: ${Math.round(median(rt.d))}ms（中央値）。まちがい: ${err}回。`,
    };
  },
});
