// 測ってわかる自分 — 平均とくらべる（結果の下に出す）
// 数は論文で確かめたものだけ（記憶から書かない）。確かな数がない問題は、くらべないと書く。
// 4つの出し方:
//   band  … 平均とばらつきが研究にある → 帯（多くの人が入る幅）に自分の点
//   share … 良い悪いのない特性 → 同じ答えの人の割合
//   shape … 研究と条件がちがいすぎる → 数でなく形でくらべる
//   none  … 確かな数がない → くらべない理由
'use strict';

SM.cmp = {};

// 帯: mean±sd を「多くの人（約7割）」の幅として塗り、自分の位置に点を打つ
SM.band = ({ you, mean: mu, sd, min, max, unit, fmt = v => v.toFixed(1), who, src, caveat }) => {
  const pos = v => Math.max(0, Math.min(100, (v - min) / (max - min) * 100));
  const lo = mu - sd, hi = mu + sd;
  const word = you > hi ? '平均より上' : you < lo ? '平均より下' : 'ふつうの幅';
  const track = h('div', { class: 'band' },
    h('div', { class: 'band-mid', style: `left:${pos(lo)}%;width:${pos(hi) - pos(lo)}%` }),
    h('div', { class: 'band-mean', style: `left:${pos(mu)}%` }),
    h('div', { class: 'band-you', style: `left:${pos(you)}%` }));
  const axis = h('div', { class: 'band-axis' },
    h('span', null, fmt(min) + unit), h('span', { style: `left:${pos(mu)}%` }, '平均 ' + fmt(mu) + unit), h('span', null, fmt(max) + unit));
  return SM.cmpBox(
    h('p', { class: 'cmp-word' }, h('b', null, word), `（あなた ${fmt(you)}${unit}）`),
    track, axis,
    h('p', { class: 'note' }, `塗った幅 ＝ ${who}の約7割が入る幅（${fmt(lo)}〜${fmt(hi)}${unit}）。` + (caveat || '')),
    h('p', { class: 'src' }, '出どころ: ' + src));
};

// 割合: rows = [[ラベル, %, 自分か]]
SM.share = ({ rows, lead, src, foot }) => SM.cmpBox(
  h('p', { class: 'cmp-word' }, lead || '良い悪いはありません。同じ答えの人の割合です。'),
  h('div', { class: 'share' }, rows.map(([label, pct, me]) => h('div', { class: 'share-row' + (me ? ' me' : '') },
    h('span', null, label + (me ? '（あなた）' : '')),
    h('div', { class: 'share-bar' }, h('i', { style: `width:${Math.max(1, pct)}%` })),
    h('span', { class: 'mono' }, pct == null ? '—' : (Number.isInteger(pct) ? pct : pct.toFixed(1)) + '%')))),
  foot ? h('p', { class: 'note', html: foot }) : null,
  src ? h('p', { class: 'src' }, '出どころ: ' + src) : null);

SM.cmpText = (word, text, src) => SM.cmpBox(
  h('p', { class: 'cmp-word' }, word),
  text ? h('p', { class: 'note', html: text }) : null, src ? h('p', { class: 'src' }, '出どころ: ' + src) : null);

SM.cmpBox = (...kids) => h('div', { class: 'cmp' }, h('small', null, '平均とくらべると'), ...kids);

// ---------- 1. 帯でくらべる ----------
SM.cmp.digits = r => SM.band({
  you: r.value, mean: 6.35, sd: 1.15, min: 3, max: 10, unit: 'けた', fmt: v => String(Math.round(v * 10) / 10),
  who: '18〜65歳の763人',
  caveat: '研究では、数字を耳で聞いて（1秒に1つ）声で答えました。ここでは目で見て入力するので、少しずれます。',
  src: 'Woods ほか 2011（同じけた数で2回まちがえるまでの最長）',
});
SM.cmp.vwm = r => SM.band({
  you: r.value, mean: 2.6, sd: 0.8, min: 0, max: 6, unit: 'こ',
  who: '大学生（約100人）',
  caveat: '研究では、色は4こと8こ・0.15秒でした。ここでは4こと6こ・0.1秒です。',
  src: 'Fukuda & Vogel 2019（色の変化の見つけ方。Cowan の K）',
});

// 高い音: 年代を選ぶと、その年代で何%の耳がその高さに答えたかを出す（Wang ほか 2021 の表2）
const HIGH = { f: [12.5, 14, 16, 18, 20], age: {
  '20代': [100, 100, 100, 78.3, 52.2], '30代': [100, 96, 64, 20, 8], '40代': [93.2, 79.5, 38.6, 2.3, 2.3],
  '50代': [82.1, 59, 30.8, 2.6, 0], '60代': [74.2, 45.2, 16.1, 0, 0] } };
SM.cmp.high = r => {
  const rows = h('div', { class: 'share' });
  const draw = age => {
    rows.textContent = '';
    HIGH.f.forEach((f, i) => {
      const pct = age ? HIGH.age[age][i] : null, me = r.value >= f && (i === HIGH.f.length - 1 || r.value < HIGH.f[i + 1]);
      rows.append(h('div', { class: 'share-row' + (me ? ' me' : '') },
        h('span', null, `${f} kHz` + (me ? '（あなたの上限）' : '')),
        h('div', { class: 'share-bar' }, h('i', { style: `width:${pct == null ? 0 : Math.max(1, pct)}%` })),
        h('span', { class: 'mono' }, pct == null ? '—' : Math.round(pct) + '%')));
    });
  };
  const btns = h('div', { class: 'row' });
  for (const a of Object.keys(HIGH.age)) btns.append(h('button', { class: 'opt', onclick: e => {
    btns.querySelectorAll('.opt').forEach(b => b.classList.toggle('on', b === e.currentTarget)); draw(a);
  } }, a));
  draw(null);
  return SM.cmpBox(
    h('p', { class: 'cmp-word' }, '年代を選ぶと、その高さが聞こえた人の割合が出ます。'),
    btns, rows,
    h('p', { class: 'note' }, '研究は検査用のヘッドホン（162人・324の耳）。ふつうのイヤホンやスピーカーは 16 kHz より上が出にくいので、ここでの上限は低めに出やすいです。'),
    h('p', { class: 'src' }, '出どころ: Wang ほか 2021（20〜70歳、表2）'));
};

// ---------- 3. 割合（良い悪いなし） ----------
SM.cmp.hand = r => SM.share({
  rows: [['左利き（書く手など）', 10.6, r.hand === 'L'], ['左足が利き足', 12.1, r.foot === 'L']],
  foot: 'ほかは右か、どちらも。数え方で変わり、左手とどちらもを合わせると約18%、左足とどちらもを合わせると約24%。左利きの人の約6割は左足も利き足です。利き耳は、研究で割合がそろっていないので出していません。',
  src: 'Papadatou-Pastou ほか 2020（約240万人のメタ分析）／Packheiser ほか 2020（164の研究のメタ分析）',
});
SM.cmp.eye = r => SM.share({
  rows: [['右目', 63.5, r.value === 'R'], ['左目', 36.5, r.value === 'L']],
  foot: '調べ方で変わり、右目は約3分の2〜7割。',
  src: 'Bourassa・McManus・Bryden 1996（54の調べのメタ分析）',
});
SM.cmp.image = r => SM.share({
  rows: [['ほとんど浮かばない・ぼんやり', 3.9, r.value <= 2], ['それより、はっきり', 96.1, r.value > 2]],
  foot: '研究は16問の質問（VVIQ）で、平均が「ぼんやり」以下の人を数えました。ここは4問なので目安です。まったく浮かばない人は約0.8%。',
  src: 'Dance・Ipser・Simner 2022（1000人あまり）',
});

// ---------- 4. 形でくらべる ----------
SM.cmp.blink = r => {
  if (!isFinite(r.value) || !isFinite(r.far)) return SM.cmpText('数えられる回が少なく、くらべられませんでした。', 'もう一度試すと、形が見えやすくなります。');
  const dip = r.far - r.value;
  return SM.cmpText(dip > 0.15 ? '多くの人と同じ形' : '見落としがあまり増えない形',
    `多くの人は、0.2〜0.5秒あとに見落としが増え、0.7秒ほどあとには戻ります。<b>あなた: 0.2〜0.3秒あと ${Math.round(r.value * 100)}% → 0.7秒あと ${Math.round(r.far * 100)}%</b>。条件によっては、約5%の人がほとんど見落としません。良い悪いではありません。`,
    'Raymond ほか 1992／Martens & Johnson 2008');
};

// ---------- 2. 目安（帯は出さない） ----------
SM.cmp.stroop = r => SM.cmpText(r.value > 0 ? '多くの人と同じく、おそくなった' : 'おそくならなかった（めずらしい）',
  `ほとんどの人で、意味と色がちがうとおそくなります。オンラインの研究（色の名前を打ちこむ答え方）では、平均 293ms おそくなりました。ここはボタンで答えるので、ms の大きさはそのままくらべられません。`,
  'Crump・McDonnell・Gureckis 2013');
SM.cmp.ten = r => SM.cmpText('平均とはくらべていません',
  '10秒くらいの長さを何度か作ると、同じ人でも1回ごとに1〜2割ずれるのがふつうです（10秒なら±1〜1.6秒）。2回の差がその中なら、ふつうのゆれです。',
  'Wearden 1991');
SM.cmp.pitch = r => SM.cmpText('平均とはくらべていません',
  'よく聞き分けられる人で、1000 Hz より高い音で約10セントという目安があります。楽器を長く続けた人は、そうでない人の数分の1の差まで聞き分けます。ここで使う音や音量がちがうので、帯にはしていません。',
  'Kollmeier ほか 2008／Micheyl ほか 2006');
SM.cmp.tap = r => SM.cmpText(r.value < 0 ? '多くの人と同じく、少し早め' : '早めにならなかった',
  '拍に合わせて叩くと、多くの人は拍より少し早く叩きます（楽器を続けた人ほど小さい）。何 ms が平均かは、確かな数を確かめられなかったので出していません。',
  'Repp 2005');
const NONE = 'ブラウザや端末によって数十 ms 以上ずれるため、研究の値とはくらべていません。同じ端末で、家族や友だちとくらべてください。';
SM.cmp.rt = () => SM.cmpText('平均とはくらべていません', NONE, 'Pronk ほか 2020（ブラウザで測る反応時間の精度）');
SM.cmp.navon = () => SM.cmpText('平均とはくらべていません', '多くの人は大きな形のほうが少し早く目に入りますが、差の大きさは文字の大きさや間かくで大きく変わるので、数ではくらべていません。');
SM.cmp.ml = () => SM.cmpText('平均とはくらべていません', '錯視の大きさは、矢羽の長さや角度で大きく変わります。この図と同じ形で測った研究の数がないので、くらべていません。');
SM.cmp.hue = () => SM.cmpText('平均とはくらべていません', '画面の色や明るさで結果が大きく変わるので、くらべていません。');

// 良い悪いがないもの
const NOGOOD = '良い悪いはありません。人によってちがうだけです。';
for (const id of ['blind', 'tritone', 'read', 'voice', 'style', 'plate']) SM.cmp[id] = () => SM.cmpText(NOGOOD, '');
