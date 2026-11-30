// 体と時間: 反応の速さ・リズムに合わせて叩く・10秒をはかる・利き目・利き手・利き足・利き耳
'use strict';

// ---------- 反応の速さ ----------
SM.add({
  id: 'rt', group: 'body', name: '反応の速さ', hint: '色が変わったら、すぐ押す',
  predict: { q: '色が変わってから押すまで、どれくらいだと思う？', opts: [150, 250, 350, 500].map(v => ({ v, label: `${v}ms くらい` })) },
  judge: (g, v) => SM.diffWord(g, Math.round(v), 'ms', { same: 30 }).replace('多い', '長い').replace('少ない', '短い'),
  srcs: ['Bridges ほか 2020（ブラウザでの時間の正確さ）'],
  async run(ctx) {
    ctx.q('下の四角が<b>緑に変わったら、すぐに押して</b>ください。8回。');
    const box = h('button', { class: 'big', style: 'background:#2a3a48' }, '待って…'); ctx.el.append(box);
    const pr = ctx.prog('');
    const rts = [];
    let early = 0;
    for (let i = 0; i < 8;) {
      pr.textContent = `${i + 1} / 8`;
      box.style.background = '#2a3a48'; box.textContent = '待って…';
      let go = 0, res;
      const p = new Promise(r => { res = r; });
      box.onpointerdown = e => { e.preventDefault(); res(e.timeStamp); };
      const delay = 1200 + Math.random() * 2500;
      const timer = setTimeout(() => { if (!ctx.alive()) return; requestAnimationFrame(t => { box.style.background = '#2fbf71'; box.textContent = '押して！'; requestAnimationFrame(() => { go = performance.now(); }); go = t; }); }, delay);
      const t = await p; clearTimeout(timer); ctx.check();
      if (!go) { early++; box.style.background = '#5a2a2a'; box.textContent = '早すぎ。もう一度'; await ctx.wait(900); continue; }
      rts.push(t - go); i++;
      box.style.background = '#2a3a48'; box.textContent = `${Math.round(t - go)} ms`; await ctx.wait(700);
    }
    box.onpointerdown = null;
    const use = rts.slice(1), md = median(use), sd = Math.sqrt(mean(use.map(x => (x - mean(use)) ** 2)));
    return {
      value: md, got: `${Math.round(md)} ms`,
      norm: 'この数には、画面が色を出すまでの遅れや、タッチ・クリックが伝わるまでの遅れ（端末によって数十ms〜100ms以上）がふくまれます。ほかの端末の数や研究の数とはくらべず、同じ端末で家族とくらべてください。',
      more: `回ごと: ${rts.map(Math.round).join(', ')} ms（1回目は慣れのため使わない）。ばらつき（標準偏差）: ${Math.round(sd)} ms。早押し: ${early}回。`,
    };
  },
});

// ---------- リズムに合わせて叩く ----------
SM.add({
  id: 'tap', group: 'body', name: 'リズムに合わせて叩く', hint: '拍に合わせて叩くと、実は少し先に叩いている？',
  predict: { q: '拍に合わせて叩くと、あなたの手は…', opts: [{ v: -1, label: '少し早い' }, { v: 0, label: 'ぴったり' }, { v: 1, label: '少し遅い' }] },
  judge: (g, v) => { const s = Math.abs(v) < 15 ? 0 : Math.sign(v); return s === g ? '予想どおり' : '予想とちがう'; },
  srcs: ['Repp 2005（拍に合わせて叩く研究のまとめ）', 'Aschersleben 2002（先に叩く「負の非同期」）'],
  async run(ctx) {
    ctx.q('「カッ」という拍が4回鳴ったら、<b>拍に合わせて下の四角を叩いて</b>ください（拍は20回）。');
    ctx.note('<b>有線のイヤホンかスピーカーで。</b>Bluetooth のイヤホンは音が 0.1〜0.3 秒おくれて届くので、結果がずれます。音量は上げないでください。');
    const pad = h('button', { class: 'big' }, 'ここを叩く'); ctx.el.append(pad);
    const pr = ctx.prog('');
    await ctx.press('はじめる');
    const { ctx: ac } = SM.audio();
    const ioi = 0.6, n = 24, t0 = ac.currentTime + 0.4, clicks = [];
    for (let i = 0; i < n; i++) { SM.tone(1600, 0.03, { at: t0 - ac.currentTime - 0.03 + i * ioi, vol: 0.8 }); clicks.push(t0 + i * ioi); }
    const taps = [];
    pad.onpointerdown = e => { e.preventDefault(); taps.push(e.timeStamp); pad.style.background = '#2a4a44'; setTimeout(() => pad.style.background = '', 80); };
    pr.textContent = 'まず4回聞いて…';
    await ctx.wait(400 + 4 * ioi * 1000);
    pr.textContent = '叩いて！';
    await ctx.wait((n - 4) * ioi * 1000 + 400);
    pad.onpointerdown = null;
    // 音の時刻を画面の時刻（performance.now）に直す。出力の遅れ（outputLatency）も足す
    const ts = ac.getOutputTimestamp ? ac.getOutputTimestamp() : null;
    const lat = (ac.outputLatency || 0) + (ac.baseLatency || 0);
    const toPerf = tc => ts && ts.performanceTime ? ts.performanceTime + (tc - ts.contextTime) * 1000 + (ac.outputLatency || 0) * 1000 : NaN;
    const heard = clicks.slice(4).map(toPerf);
    const asy = [];
    for (const tp of taps) { let best = Infinity; for (const c of heard) if (Math.abs(tp - c) < Math.abs(best)) best = tp - c; if (Math.abs(best) < ioi * 500) asy.push(best); }
    if (asy.length < 8 || !heard.every(isFinite)) return { value: 0, got: '測れなかった', norm: asy.length < 8 ? '叩いた回数が少なかったようです。もう一度試してください。' : 'このブラウザでは音の時刻が取れませんでした。' };
    const m = mean(asy.slice(2));
    return {
      value: m, got: m < 0 ? `平均 ${Math.round(-m)}ms 早い` : `平均 ${Math.round(m)}ms 遅い`,
      norm: '拍に合わせて叩くと、多くの人は拍より数十ms<b>先に</b>叩きます（負の非同期）。本人は「ぴったり」と感じていることが多く、音楽の練習をした人ほど小さくなります。',
      more: `叩いた回数: ${taps.length}。この端末の音の出力の遅れ（ブラウザの見積もり）: ${Math.round(lat * 1000)}ms（差し引き済み）。画面のタッチの遅れは差し引けないので、数十msずれることがあります。`,
    };
  },
});

// ---------- 10秒をはかる ----------
SM.add({
  id: 'ten', group: 'body', name: '10秒をはかる', hint: '時計を見ずに10秒。実際は何秒？',
  predict: { q: '時計を見ずに「10秒」と思ったところで止めると…', opts: [{ v: -1, label: '短めになる' }, { v: 0, label: 'ほぼぴったり' }, { v: 1, label: '長めになる' }] },
  judge: (g, v) => { const s = Math.abs(v - 10) < 0.5 ? 0 : Math.sign(v - 10); return s === g ? '予想どおり' : '予想とちがう'; },
  srcs: ['Grondin 2010（時間の感じ方の研究のまとめ）'],
  async run(ctx) {
    ctx.q('「スタート」を押したら、<b>声に出さず、指も使わずに</b>、10秒たったと思ったら「ストップ」。2回。');
    const out = [];
    for (let i = 0; i < 2; i++) {
      await ctx.press(i ? '2回目スタート' : 'スタート');
      const t0 = performance.now();
      await ctx.press('ストップ');
      out.push((performance.now() - t0) / 1000);
    }
    const m = mean(out);
    return {
      value: m, got: `${m.toFixed(1)} 秒`,
      norm: '短めになる人も長めになる人もいて、同じ人でも、疲れ・緊張・気分で変わります。何度かくり返すと、自分のくせ（いつも短め、など）が見えてきます。',
      more: `1回目 ${out[0].toFixed(2)} 秒、2回目 ${out[1].toFixed(2)} 秒。`,
    };
  },
});

// ---------- 利き目 ----------
SM.add({
  id: 'eye', group: 'body', name: '利き目', hint: '手で作った輪から、遠くの物をのぞく',
  predict: { q: '利き目はどちらだと思う？', opts: [{ v: 'R', label: '右' }, { v: 'L', label: '左' }, { v: '?', label: 'わからない' }] },
  judge: (g, v) => g === '?' || v === '?' ? null : (g === v ? '予想どおり' : '予想と逆'),
  srcs: ['Porac & Coren 1976（利き目のまとめ）', 'Bourassa・McManus・Bryden 1996（利き目と利き手のメタ分析）'],
  async run(ctx) {
    ctx.q('<b>1.</b> 両手をのばし、親指と人さし指で小さな三角の窓を作ります。<br><b>2.</b> 両目をあけたまま、窓の中に遠くの物（時計・電気のスイッチなど）を入れます。<br><b>3.</b> 片目ずつ閉じます。<b>物が窓の中に残ったのは、どちらの目をあけていたとき？</b>');
    const a = await ctx.choose([{ v: 'R', label: '右目をあけていたとき' }, { v: 'L', label: '左目をあけていたとき' }, { v: '?', label: 'よくわからない' }]);
    const hand = SM.results.hand;
    let more = '';
    if (hand && hand.hand && a !== '?') more = `「利き手」の問題の答えでは、利き手は${hand.hand === 'R' ? '右' : hand.hand === 'L' ? '左' : 'どちらとも言えない'}。利き目と${(hand.hand === a) ? '同じ側' : 'ちがう側'}です。`;
    else more = '「利き手・利き足・利き耳」の問題もやると、利き目と同じ側かどうかがわかります。';
    return {
      value: a, got: a === 'R' ? '右目' : a === 'L' ? '左目' : 'わからない',
      norm: '多くの人（約3分の2）は右目が利き目です。利き手と利き目が逆の人もめずらしくありません。両目で見ているつもりでも、ねらう・のぞくときは、利き目の見え方を使っています。',
      more,
    };
  },
});

// ---------- 利き手・利き足・利き耳（答える問題） ----------
SM.add({
  id: 'hand', group: 'body', name: '利き手・利き足・利き耳', hint: '答える問題。動作ごとに、どちらを使う？',
  predict: { q: '自分は右利き？左利き？', opts: [{ v: 'R', label: '右利き' }, { v: 'L', label: '左利き' }, { v: 'B', label: 'どちらとも言えない' }] },
  judge: (g, v) => g === v ? '予想どおり' : '予想とちがう',
  srcs: ['Papadatou-Pastou ほか 2020（左利きの割合のメタ分析）', 'Packheiser ほか 2020（利き足のメタ分析）'],
  async run(ctx) {
    const items = [
      ['hand', '字を書くのは'], ['hand', 'ボールを投げるのは'], ['hand', 'はさみを持つのは'], ['hand', '歯ブラシを持つのは'],
      ['foot', 'ボールをけるのは'], ['foot', '階段で、最初の1段に出す足は'],
      ['ear', '電話（スマホ）を当てる耳は'], ['ear', '壁の向こうの小さな音を聞こうとして、寄せる耳は'],
    ];
    const sc = { hand: [], foot: [], ear: [] };
    const pr = ctx.prog('');
    for (let i = 0; i < items.length; i++) {
      pr.textContent = `${i + 1} / ${items.length}`;
      const q = ctx.q(items[i][1] + '？');
      const a = await ctx.choose([{ v: -1, label: '左' }, { v: 0, label: 'どちらも' }, { v: 1, label: '右' }]);
      sc[items[i][0]].push(a); q.remove();
    }
    const side = a => { const m = mean(a); return m > 0.3 ? 'R' : m < -0.3 ? 'L' : 'B'; };
    const w = { R: '右', L: '左', B: 'どちらも' };
    const r = { hand: side(sc.hand), foot: side(sc.foot), ear: side(sc.ear) };
    const eye = SM.results.eye;
    const parts = [`手: ${w[r.hand]}`, `足: ${w[r.foot]}`, `耳: ${w[r.ear]}`];
    if (eye && eye.value !== '?') parts.push(`目: ${eye.value === 'R' ? '右' : '左'}（利き目の問題）`);
    const mixed = new Set(Object.values(r).concat(eye && eye.value !== '?' ? [eye.value] : [])).size > 1;
    return {
      value: r.hand, hand: r.hand, foot: r.foot, got: parts.slice(0, 3).join('・'),
      norm: '左利きは、およそ1割（調べ方と国で変わり、日本は少なめ）。手・足・耳・目の利きが全部同じ側とはかぎりません。' + (mixed ? '<b>あなたも、利きの側がまざっています。</b>' : ''),
      more: parts.join('<br>') + '<br>これは答える問題です（測ってはいません）。利き耳は、両耳に別の言葉を同時に流す方法（両耳分離聴）で測れますが、ここでは質問だけにしています。',
    };
  },
});
