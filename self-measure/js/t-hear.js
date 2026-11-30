// 聞く: 高い音の上限・音の高さの聞き分け・三全音のパラドックス
// 音量は最初に決めた小さめの値のまま変えない（高い音は大きいと耳を傷めるので、上げさせない）
'use strict';

const hearNote = '音量はこのアプリが小さめに決めています。<b>端末の音量を上げないでください</b>（高い音は大きいと耳を傷めます）。';

// ---------- 高い音の上限 ----------
SM.add({
  id: 'high', group: 'hear', name: '高い音の上限', hint: 'だんだん高くなる音が、どこまで聞こえるか',
  predict: { q: '何 kHz まで聞こえると思う？（人の耳はおよそ 20 kHz まで、と言われます）', opts: [10, 13, 15, 17, 19].map(v => ({ v, label: `${v} kHz くらい` })) },
  judge: (g, v) => SM.diffWord(g, v, ' kHz'),
  srcs: ['ISO 7029（年齢と聞こえ。8 kHz まで）', 'Wang ほか 2021（9〜20 kHz の聞こえと年代）'],
  async run(ctx) {
    ctx.q('音が1つ鳴ります。聞こえたら「聞こえた」、聞こえなければ「聞こえない」。');
    ctx.note(hearNote + '<br>イヤホンがおすすめ。Bluetooth のイヤホンやスマホのスピーカーは高い音が出ないことがあります。');
    await ctx.press('はじめる');
    const sr = SM.audio().ctx.sampleRate, top = Math.min(20, Math.floor(sr / 2000) - 2);
    const steps = [8, 10, 12, 13, 14, 15, 16, 17, 18, 19, 20].filter(k => k <= top);
    const seq = steps.map(k => ({ k })); seq.splice(3 + rnd(4), 0, { k: 0 }); // 1回だけ音なしをまぜる（聞こえた気がする、を見るため）
    let best = 0, misses = 0, falseYes = false;
    const pr = ctx.prog('');
    for (const s of seq) {
      pr.textContent = s.k ? `音を鳴らしています…` : `音を鳴らしています…`;
      if (s.k) SM.tone(s.k * 1000, 1.0, { vol: 0.3 });
      await ctx.wait(1150);
      pr.textContent = '聞こえましたか？';
      const a = await ctx.choose([{ v: 1, label: '聞こえた' }, { v: 0, label: '聞こえない' }, { v: 2, label: 'もう一度' }]);
      if (a === 2) { seq.splice(seq.indexOf(s) + 1, 0, s); continue; }
      if (!s.k) { if (a) falseYes = true; continue; }
      if (a) { best = s.k; misses = 0; } else if (++misses >= 2) break;
    }
    return {
      value: best, got: best ? `${best} kHz` : '8 kHz も聞こえなかった',
      norm: '「この機器で聞こえたいちばん高い音」です。機器が出せない音は聞こえないので、本当の耳の上限より低く出ることがあります。年をとると、高い音から聞こえにくくなります。',
      more: (falseYes ? '<b>1回、音を鳴らさなかったのに「聞こえた」と答えています。</b>音がないのに聞こえた気がすることはよくあります。もう一度試すと確かになります。<br>' : '') +
        `この端末の音の出力は ${sr} Hz（出せる上限はその半分の ${(sr / 2000).toFixed(1)} kHz）。高い音を大きく鳴らすと、ひずみで低い音がまざって聞こえることがあります。`,
    };
  },
});

// ---------- 音の高さの聞き分け ----------
SM.add({
  id: 'pitch', group: 'hear', name: '音の高さの聞き分け', hint: '2つの音、どちらが高い？ 差を小さくしていく',
  predict: { q: '音の高さの小さなちがいを聞き分けるのは？', opts: [{ v: 2, label: '得意' }, { v: 1, label: 'ふつう' }, { v: 0, label: '苦手' }] },
  srcs: ['Levitt 1971（階段法）', 'Micheyl ほか 2006（音楽の訓練で大きく変わる）'],
  async run(ctx) {
    ctx.q('音が2つ鳴ります。<b>高かったのはどちら？</b>');
    ctx.note(hearNote);
    await ctx.press('はじめる');
    const S = new SM.Stair(100, { factor: 0.7, min: 1, max: 400, reversals: 6 });
    const pr = ctx.prog('');
    while (!S.done) {
      const f = 400 + Math.random() * 300, up = Math.random() < .5, f2 = f * 2 ** (S.x / 1200);
      pr.textContent = `差 ${S.x.toFixed(0)} セント（${S.n + 1}回目）。鳴らしています…`;
      SM.tone(up ? f : f2, 0.4, { vol: 0.5 }); SM.tone(up ? f2 : f, 0.4, { at: 0.7, vol: 0.5 });
      await ctx.wait(1300);
      pr.textContent = `差 ${S.x.toFixed(0)} セント（${S.n + 1}回目）`;
      const a = await ctx.choose([{ v: 1, label: '1つめが高い' }, { v: 2, label: '2つめが高い' }]);
      S.answer(a === (up ? 2 : 1));
    }
    const v = S.value;
    return {
      value: v, got: `${v.toFixed(0)} セント`,
      norm: `ピアノのとなりの鍵盤（半音）が 100 セント。数が小さいほど細かく聞き分けられています。${v < 100 ? '半音より小さな差も聞き分けられました。' : ''}音楽の練習で大きく変わる力です。`,
      more: 'およそ7割正解できる差を、階段法で求めています。回数が少ないので、くり返すと数がかわります。',
    };
  },
});

// ---------- 三全音のパラドックス ----------
// シェパード音（オクターブちがいの音を重ね、高さの段がはっきりしない音）を、半オクターブ（三全音）ちがいで2つ鳴らす。
// 「上がった」「下がった」は、人によって、また最初の音の名前（ド・ド#…）によって逆になる（Deutsch 1986）。
function shepard(pc, at, dur) {
  const { ctx, out } = SM.audio(), t0 = ctx.currentTime + 0.03 + at, fc = 261.63 * 2 ** (pc / 12);
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.35, t0 + 0.02); g.gain.setValueAtTime(0.35, t0 + dur - 0.02); g.gain.linearRampToValueAtTime(0, t0 + dur); g.connect(out);
  for (let n = -4; n <= 4; n++) {
    const f = fc * 2 ** n; if (f < 30 || f > 8000) continue;
    const w = Math.exp(-((Math.log2(f) - Math.log2(300)) ** 2) / (2 * 1.0 ** 2)); // 300 Hz を中心にした山の形（1オクターブ幅）
    const o = ctx.createOscillator(), a = ctx.createGain(); o.frequency.value = f; a.gain.value = w * 0.25; o.connect(a); a.connect(g); o.start(t0); o.stop(t0 + dur + 0.02);
  }
}
const PC = ['ド', 'ド#', 'レ', 'レ#', 'ミ', 'ファ', 'ファ#', 'ソ', 'ソ#', 'ラ', 'ラ#', 'シ'];
SM.add({
  id: 'tritone', group: 'hear', name: '上がる？下がる？（三全音のパラドックス）', hint: '同じ2つの音が、人によって上がって聞こえたり下がって聞こえたり',
  predict: { q: '同じ2つの音を聞いたら、「上がった」「下がった」はだれでも同じに聞こえると思う？', opts: [{ v: 'same', label: '同じに聞こえる' }, { v: 'diff', label: '人によってちがう' }] },
  srcs: ['Deutsch 1986（三全音のパラドックス）', 'Shepard 1964（シェパード音）'],
  async run(ctx) {
    ctx.q('音が2つ鳴ります。2つめは1つめより<b>上がった？下がった？</b>　迷っても、近いほうを選んでください。');
    ctx.note(hearNote + ' イヤホンかヘッドホンで。');
    await ctx.press('はじめる');
    const order = shuffle([...Array(12).keys()]), down = {};
    const pr = ctx.prog('');
    for (let i = 0; i < 12; i++) {
      const pc = order[i];
      let a = 'again';
      while (a === 'again') {
        pr.textContent = `${i + 1} / 12　鳴らしています…`;
        shepard(pc, 0, 0.5); shepard((pc + 6) % 12, 0.5, 0.5);
        await ctx.wait(1200);
        pr.textContent = `${i + 1} / 12`;
        a = await ctx.choose([{ v: 'up', label: '上がった' }, { v: 'down', label: '下がった' }, { v: 'again', label: 'もう一度' }]);
      }
      down[pc] = a === 'down';
    }
    // 「下がった」と聞こえた音から始まる側が、その人にとって高い側
    const high = Object.keys(down).filter(k => down[k]).map(Number).sort((a, b) => a - b);
    const nDown = high.length;
    const list = PC.map((n, i) => `${n}→${PC[(i + 6) % 12]}: ${down[i] == null ? '—' : down[i] ? '下がった' : '上がった'}`).join('<br>');
    return {
      value: nDown, got: `12組のうち「下がった」${nDown}組`,
      norm: '2つの音は、どちらも半オクターブだけちがう、高さの段がはっきりしない音です。物理的には「上がった」とも「下がった」とも言えません。どちらに聞こえるかは人によってちがい、始まりの音の名前でも入れかわります。家族や友だちとくらべると、同じ音で逆に聞こえることがあります。',
      more: list,
    };
  },
});
