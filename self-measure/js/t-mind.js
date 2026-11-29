// 頭の中（心の中の絵・頭の中の声）・言い方の型（読み方が分かれる文）・よく言われるけど（視覚優位・聴覚優位）
'use strict';

// 1〜5 の答え
async function scale(ctx, items, labels) {
  const out = [];
  const pr = ctx.prog('');
  for (let i = 0; i < items.length; i++) {
    pr.textContent = `${i + 1} / ${items.length}`;
    const q = ctx.q(items[i]);
    const a = await ctx.choose(labels.map((l, k) => ({ v: k + 1, label: `${k + 1} ${l}` })), { cls: 'opt' });
    out.push(a); q.remove();
  }
  pr.remove();
  return out;
}

// ---------- 心の中の絵 ----------
SM.add({
  id: 'image', group: 'mind', name: '心の中の絵', hint: '答える問題。思い浮かべた物は、どれくらいはっきり見える？',
  srcs: ['Galton 1880（朝食の食卓の思い浮かべ方の調べ）', 'Zeman・Dewar・Della Sala 2015（アファンタジアの名づけ）', 'Dance ほか 2022（割合の推定）'],
  async run(ctx) {
    ctx.note('目を閉じて思い浮かべてから答えてください。正解はありません（答える問題）。');
    const items = [
      '<b>りんご</b>を1つ思い浮かべて。形・色・つやは？',
      '<b>家族か友だちの顔</b>を思い浮かべて。表情は？',
      '<b>海に沈む夕日</b>を思い浮かべて。空の色は？',
      '<b>今朝の朝ごはん</b>の食卓を思い浮かべて。どこに何が置いてあった？',
      '<b>雨の音</b>を思い浮かべて。聞こえる？（音の想像）',
    ];
    const a = await scale(ctx, items, ['浮かばない（知っているだけ）', 'ぼんやり', 'ふつう', 'かなりはっきり', '本物を見ている（聞いている）よう']);
    const m = mean(a.slice(0, 4));
    return {
      value: m, got: `見る想像 ${m.toFixed(1)}／音の想像 ${a[4]}（5段階）`,
      norm: '心の中の絵のはっきりさは、人によってとても大きくちがいます。まったく浮かばない人（アファンタジア）も数%いると推定されています（調べ方で幅があります）。多くの人は「みんな自分と同じくらい」と思いこんでいて、大人になって初めてちがいに気づくこともあります。<b>家族や友だちにも同じ質問をして、くらべてみてください。</b>',
      more: `答え: ${a.join('・')}。思い浮かべ方がちがっても、覚える・考える力の高さとは別のことが多いと言われています。これは答える問題で、測ってはいません。`,
    };
  },
});

// ---------- 頭の中の声 ----------
SM.add({
  id: 'voice', group: 'mind', name: '頭の中の声', hint: '答える問題。考えるとき、頭の中で言葉が聞こえる？（研究途中）',
  srcs: ['Heavey & Hurlburt 2008（ふだんの体験を記録する方法で調べた）', 'Nedergaard & Lupyan 2024（頭の中の声がほとんどない人）'],
  async run(ctx) {
    ctx.note('研究がまだ新しいテーマです。正解はありません（答える問題）。');
    const items = [
      '考えごとをするとき、<b>頭の中で言葉</b>が聞こえる？',
      '文を読むとき、<b>頭の中で声に出して</b>読んでいる？',
      '頭の中で<b>自分と会話</b>することがある？',
      '頭の中の声に、<b>声の高さや話し方</b>がある？',
    ];
    const a = await scale(ctx, items, ['まったくない', 'たまに', 'ときどき', 'よくある', 'いつも']);
    const m = mean(a);
    return {
      value: m, got: `${m.toFixed(1)}（5段階）`,
      norm: '頭の中の声が「いつもある」人も、「ほとんどない」人もいます。ふだんの体験をその場で記録する調べでは、頭の中の声は、本人が思っているより少ない人が多いという結果もあります。この分野は研究がまだ途中です。',
      more: `答え: ${a.join('・')}。これは答える問題で、測ってはいません。`,
    };
  },
});

// ---------- 言い方の型（読み方が分かれる文） ----------
SM.add({
  id: 'read', group: 'style', name: '同じ文、どう読む？', hint: '同じことばでも、読み方は人によって分かれる',
  predict: { q: 'ことばの裏の意味を読むほう？ 文字どおりに読むほう？', opts: [{ v: 'lit', label: '文字どおり' }, { v: 'imp', label: '裏を読む' }, { v: 'mix', label: 'どちらも' }] },
  srcs: ['Milton 2012（すれちがいは両方向に起きる）', 'Crompton ほか 2020（読み方の近い人どうしは伝わりやすい）'],
  async run(ctx) {
    ctx.note('架空の場面です。<b>正解はありません。</b>書いた人が本当はどちらのつもりだったかは、書いた人にしかわかりません。');
    const S = [
      ['職場の人', '「この資料、あとで見ておいてもらえる？」', '時間のあるときに見ればいい', '今日中に見て、意見がほしい'],
      ['友だち', '「この部屋、ちょっと暑くない？」', '感じたことを言っただけ', '窓を開けてほしい'],
      ['家族', '「別にいいけど。」', '本当にいいと思っている', '本当はいやだと思っている'],
      ['先輩', '「時間があったら、手伝ってくれるとうれしいな。」', '時間があるときだけでいい', 'できれば今、手伝ってほしい'],
      ['友だち', '「その服、思い切ったね。」', '大胆だね、と言っただけ', '似合っていないと思っている'],
      ['お店の人', '「よろしければ、こちらでお待ちください。」', '待つ場所は好きに選んでいい', 'ここで待ってほしい'],
    ];
    const cnt = { lit: 0, imp: 0, ask: 0 }, ans = [];
    const pr = ctx.prog('');
    for (let i = 0; i < S.length; i++) {
      const [who, msg, lit, imp] = S[i];
      pr.textContent = `${i + 1} / ${S.length}`;
      const q = ctx.q(`${who}が言いました。<br><b style="font-size:18px">${msg}</b><br>どういう意味だと思う？`);
      const opts = shuffle([{ v: 'lit', label: lit }, { v: 'imp', label: imp }]).concat([{ v: 'ask', label: 'わからない。聞いて確かめる' }]);
      const a = await ctx.choose(opts);
      cnt[a]++; ans.push(`${msg} → ${a === 'lit' ? lit : a === 'imp' ? imp : '聞いて確かめる'}`); q.remove();
    }
    const got = `文字どおり ${cnt.lit}・裏を読む ${cnt.imp}・聞く ${cnt.ask}`;
    const tend = cnt.lit > cnt.imp ? 'lit' : cnt.imp > cnt.lit ? 'imp' : 'mix';
    return {
      value: tend, got,
      norm: '同じ文でも、文字どおりに読む人と、裏の意味を読む人がいます。どちらが正しいということはなく、<b>読み方のちがう人どうしで、すれちがいが起きやすくなります</b>（どちらか片方のせいではありません）。迷ったら「聞いて確かめる」、伝える側は「はっきり言う」と、すれちがいは減らせます。<b>家族や友だちにも同じ6つを答えてもらうと、読み方が分かれるのがわかります。</b>',
      more: ans.join('<br>'),
    };
  },
  judge: (g, v) => g === v ? '予想どおり' : '予想とちがう',
});

// ---------- よく言われるけど: 視覚優位・聴覚優位 ----------
const WORDS = ['いす', 'かさ', 'とけい', 'くつ', 'まど', 'はさみ', 'ほん', 'かぎ', 'こま', 'なべ', 'つくえ', 'ふね', 'かばん', 'たまご', 'さくら', 'ねこ',
  'えんぴつ', 'てがみ', 'ぼうし', 'りんご', 'くるま', 'でんわ', 'めがね', 'かがみ', 'たいこ', 'ふうせん', 'やかん', 'はし', 'きっぷ', 'すず', 'こおり', 'まくら'];
function jaVoice() {
  return new Promise(res => {
    if (!('speechSynthesis' in window)) return res(null);
    const pick = () => speechSynthesis.getVoices().find(v => /^ja/i.test(v.lang) && v.localService) || null; // 端末の中の声だけ（外へ送る声は使わない）
    const v = pick(); if (v) return res(v);
    let done = false; speechSynthesis.onvoiceschanged = () => { if (!done) { done = true; res(pick()); } };
    setTimeout(() => { if (!done) { done = true; res(pick()); } }, 1200);
  });
}
function say(ctx, text, voice) {
  return new Promise((res, rej) => {
    const u = new SpeechSynthesisUtterance(text); u.voice = voice; u.lang = voice.lang; u.rate = 0.9;
    u.onend = () => ctx.alive() ? res() : rej(SM.ABORT); u.onerror = () => res();
    speechSynthesis.speak(u);
  });
}
Power.on({ pause() { if ('speechSynthesis' in window) speechSynthesis.cancel(); }, resume() {} });

async function recallGrid(ctx, targets, pool) {
  const lures = shuffle(pool.filter(w => !targets.includes(w))).slice(0, targets.length);
  const all = shuffle([...targets, ...lures]), on = new Set();
  ctx.q('出てきた（聞こえた）ことばを<b>全部</b>選んで「決定」。');
  const row = h('div', { class: 'row' });
  for (const w of all) row.append(h('button', { class: 'opt', onclick: e => { on.has(w) ? on.delete(w) : on.add(w); e.target.classList.toggle('on'); } }, w));
  ctx.el.append(row);
  await ctx.press('決定');
  row.remove();
  const hit = targets.filter(w => on.has(w)).length, fa = lures.filter(w => on.has(w)).length;
  return Math.max(0, hit - fa);
}
SM.add({
  id: 'style', group: 'myth', name: '視覚優位？聴覚優位？', hint: '「見て覚える型」「聞いて覚える型」は本当？',
  predict: { q: 'あなたは、見て覚えるのと聞いて覚えるの、どちらが得意だと思う？', opts: [{ v: 'see', label: '見るほうが得意' }, { v: 'hear', label: '聞くほうが得意' }, { v: 'same', label: '同じくらい' }] },
  judge: (g, v) => g === v ? '予想どおり' : '予想とちがう',
  srcs: ['Pashler・McDaniel・Rohrer・Bjork 2008（学習スタイルの研究のまとめ）'],
  async run(ctx, guess) {
    const voice = await jaVoice();
    const pool = shuffle([...WORDS]), A = pool.slice(0, 8), B = pool.slice(8, 16);
    ctx.q('ことばを8つ、<b>見て</b>覚えます。そのあと8つ、<b>聞いて</b>覚えます。');
    if (!voice) ctx.note('この端末には、端末の中で読み上げる日本語の声が見つかりませんでした。見て覚えるほうだけ試せます。');
    const disp = h('div', { class: 'box', style: 'height:110px;font-size:40px;font-weight:700' }, ''); ctx.el.append(disp);
    await ctx.press('はじめる');
    for (const w of A) { disp.textContent = w; await ctx.wait(1100); disp.textContent = ''; await ctx.wait(250); }
    disp.remove();
    const sSee = await recallGrid(ctx, A, pool.slice(16));
    let sHear = null;
    if (voice) {
      ctx.clear(); ctx.q('次は<b>聞いて</b>覚えます（画面には出ません）。音量は小さめで。');
      await ctx.press('聞きはじめる');
      for (const w of B) { await say(ctx, w, voice); await ctx.wait(450); }
      ctx.clear();
      sHear = await recallGrid(ctx, B, pool.slice(16));
    }
    const got = sHear == null ? `見る ${sSee}/8` : `見る ${sSee}/8・聞く ${sHear}/8`;
    const v = sHear == null ? '?' : sSee > sHear ? 'see' : sHear > sSee ? 'hear' : 'same';
    return {
      value: v, got,
      norm: '見る・聞くで、覚えやすさに得意・不得意がある人はいます。ただ、「自分の型に合わせた教え方をすると、よく覚えられる」という効果は、きちんと調べた研究では確かめられていません。覚えやすさは「型」より、<b>覚える中身に合った見せ方</b>（地図は絵で、発音は音で）や、くり返し思い出すことで大きく変わります。',
      more: '点 = 選んだ正解の数 − まちがって選んだ数。8つずつの小さなテストなので、1〜2の差は偶然でも出ます。この1回の結果で、学習スタイルの話が正しいかどうかは決められません。' + (sHear == null ? '' : `<br>聞く方は、端末の中の読み上げの声（${voice.name}）を使いました。`),
    };
  },
});
