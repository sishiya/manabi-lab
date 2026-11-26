// うんちくショートのサムネイル（1080×1920）の中身。描くのは trivia-thumb.html、作るのは _dev/tools/make-trivia-thumbs.ps1（RULES 8.7）
// t: 絵を取る秒（台本を ?short&thumbart=<t> で開き、字を消した絵だけを撮る）。crop: その絵のどこを使うか [x, y, 幅, 高さ]（1080×1920 の座標）
// title: 大きな題名（動画のはじめの問いと同じ言葉。\n で改行、[ ] は朱。1行7字くらいまでに分けると大きく出る）。line: 小さな一言（15字くらいまで）。動画の中の言葉・数字だけ
window.TRIVIA_THUMBS = {
  'tiny-earth-trivia1':    { t: 1.5, crop: [150, 220, 780, 880], title: '歩いたら、\n[人工衛星]。', line: '地球を半径1kmに縮めたら？' },
  'evolution-trivia1':     { t: 22, crop: [40, 300, 1040, 800], title: '恐竜が\n絶滅した日\n[季節は？]', line: '6600万年前、あの隕石の日' },
  'ga-creatures-trivia1':  { t: 1.5, crop: [120, 440, 840, 700], title: 'プログラムが\n[死んだふり]？', line: 'テストを見やぶったプログラム' },
  'tree-of-life-trivia1':  { t: 1.0, crop: [100, 440, 880, 480], title: 'ヒトに\n[近いのは？]', line: 'ヒトデとタコ、ヒトの親せきは？' },
  'metamorphosis-trivia1': { t: 1.2, crop: [50, 470, 760, 480], title: 'ドロドロに\nなっても\n[記憶は残る？]', line: 'イモムシの記憶、ガになっても？' },
  'extreme-trivia1':       { t: 1.5, crop: [180, 150, 820, 620], title: 'つぶれるから、\n[じゃない]。', line: '深海魚の限界が8,200 mあたりのわけ' },
  'god-view-trivia3':      { t: 12.5, crop: [180, 140, 720, 620], title: 'この30秒で\nあなたは\n[何km]動く？', line: 'すわっているだけ。それでも動いている' },
  'net-route-trivia3':     { t: 16.8, crop: [130, 470, 680, 440], title: 'ハトで\nping [53分]？', line: '本当にハトでネットをやった' },
  'illusions-trivia1':     { t: 1.0, crop: [60, 380, 960, 680], title: 'ジグザグの線は\n[何本？]', line: '数えてみて' },
  'metamorphosis-trivia3': { t: 0.8, crop: [340, 600, 440, 240], title: '数週間で\n[1万倍]', line: 'イモムシ、人の赤ちゃんなら？' },
  'pitch-physics-trivia1': { t: 22, crop: [60, 330, 960, 780], title: 'ナックルは\n[揺れていない]', line: '1球ずつ調べた人がいる' },
  'big-bang-trivia1':      { t: 1.5, crop: [40, 200, 1000, 900], title: 'むかしの月は\n[約20倍]', line: 'できたての月が見えた空' },
  'animal-senses-trivia2': { t: 1.0, crop: [100, 620, 880, 560], title: 'コウモリの声\n[130 dB 以上]', line: 'すぐそばで大声。でも聞こえない' },
  'drop-evolution-trivia1': { t: 1.0, crop: [200, 380, 680, 720], title: 'いちばん多い\n光合成の生物\n[いつ見つかった？]', line: '数は3000じょ個。でも小さすぎた' },
  'illusions-trivia2':     { t: 1.0, crop: [140, 380, 800, 560], title: '矢羽の錯覚\n[効かない]\n人たちがいた', line: '2本は同じ長さ' },
  'crt-pixels-trivia2':    { t: 6.5, crop: [50, 170, 860, 660], title: 'ブラウン管が\n光らせたのは\n[1つの点]だけ', line: '横切る速さは秒速6.7km以上' },
  'extreme-trivia3':       { t: 18.0, crop: [150, 160, 830, 905], title: '37℃のお湯が\n[沸とう]\nするのは？', line: '富士山の頂上なら87℃' },
  'ferrofluid-trivia2':    { t: 1.0, crop: [40, 480, 1000, 640], title: 'これ、\n[ロケットの燃料]\nになるはずだった', line: '燃料に使われた回数は0回' },
  'animal-senses-trivia1': { t: 0.9, crop: [60, 700, 960, 460], title: 'シャコは\n人より\n[色が見える？]', line: '色センサー12種類。でも…' },
  'big-bang-trivia3':      { t: 1.0, crop: [40, 520, 1000, 400], title: 'いちばん\n[年上]の\n惑星は？', line: '地球・火星・木星のうち' },
  'air-flow-trivia1':      { t: 24.0, crop: [60, 230, 1000, 820], title: '2時間で\n空気は\n[全部入れかわる？]', line: '2時間後も37%は前の空気' },
  'animal-senses-trivia3': { t: 3.5, crop: [60, 250, 960, 820], title: 'トナカイは\n[紫外線]が\n見える', line: '雪の上でエサが黒く浮かぶ…説' },
  'black-hole-trivia3':    { t: 1.0, crop: [20, 560, 1040, 440], title: '地平線で\n[引きちぎられる]\nのは？', line: '小さいのと大きいの、どっち？' },
  'house-dust-trivia1':    { t: 8.5, crop: [60, 360, 960, 740], title: 'ほこりの\n[8割]は\n人の皮ふ？', line: '確かめた研究が見つからない' },
};
