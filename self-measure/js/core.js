// 測ってわかる自分 — 共通の部品（問題の登録・画面の切りかえ・予想→測る→結果・音・中断）
// 問題は SM.add({ id, group, name, hint, predict, run, srcs }) で登録する（t-*.js）。
//   predict: { q, opts:[{v,label}] } … 先に答える予想（なしでもよい）
//   run(ctx) は async。結果 { got, value, compare, norm, more } を返す。
'use strict';
window.__smErr = [];
window.addEventListener('error', e => window.__smErr.push(String(e.message)));
window.addEventListener('unhandledrejection', e => { if (e.reason !== SM.ABORT) window.__smErr.push(String(e.reason)); });

const SM = {
  ABORT: { abort: true },
  groups: [
    ['see', '見る'], ['hear', '聞く（イヤホンかスピーカー）'], ['body', '体と時間'],
    ['mem', '覚える・注意'], ['mind', '頭の中'], ['style', '言い方の型'], ['myth', 'よく言われるけど、確かめると'],
  ],
  tests: [], results: {}, cur: null, token: 0,
  add(t) { this.tests.push(t); },
};

// ---------- 小さな道具 ----------
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const k in attrs || {}) {
    const v = attrs[k];
    if (k === 'class') e.className = v; else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}
const $ = id => document.getElementById(id);
const rnd = n => Math.floor(Math.random() * n);
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const mean = a => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);
const median = a => { const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length ? (b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2) : NaN; };

// ---------- 音（小さめの音量。画面を離れたら止める） ----------
let actx = null, master = null;
SM.audio = () => {
  if (!actx) {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    // 音量は固定（0.2）。そのあとにリミッターを入れ、重なっても大きくなりすぎないようにする
    const lim = actx.createDynamicsCompressor(); lim.threshold.value = -14; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.1;
    master = actx.createGain(); master.gain.value = 0.2; master.connect(lim); lim.connect(actx.destination);
    Power.audio(actx);
  }
  if (actx.state === 'suspended') actx.resume();
  return { ctx: actx, out: master };
};
// 純音を1つ鳴らす（立ち上がり・終わりをなめらかにして、プツッという音を出さない）
SM.tone = (freq, dur, { at = 0, vol = 0.5, pan = 0 } = {}) => {
  const { ctx, out } = SM.audio(), t0 = ctx.currentTime + 0.03 + at;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.value = freq; g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.02); g.gain.setValueAtTime(vol, t0 + dur - 0.02); g.gain.linearRampToValueAtTime(0, t0 + dur);
  let node = g;
  if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
  o.connect(g); node.connect(out); o.start(t0); o.stop(t0 + dur + 0.02);
  return t0;
};

// ---------- 中断できる待ち（画面を離れた・一覧へもどったら止める） ----------
function makeCtx(el) {
  const my = ++SM.token;
  const alive = () => my === SM.token;
  const check = () => { if (!alive()) throw SM.ABORT; };
  const ctx = {
    el, alive, check,
    clear() { el.textContent = ''; },
    wait(ms) { return new Promise((res, rej) => setTimeout(() => alive() ? res() : rej(SM.ABORT), ms)); },
    frame() { return new Promise((res, rej) => requestAnimationFrame(t => alive() ? res(t) : rej(SM.ABORT))); },
    // ボタンを並べて、押されたものの v を返す
    choose(opts, { cls = 'opt', parent = el } = {}) {
      return new Promise((res, rej) => {
        const row = h('div', { class: 'row' });
        for (const o of opts) row.append(h('button', { class: cls, onclick: () => { if (!alive()) return rej(SM.ABORT); row.remove(); res(o.v); } }, o.label));
        parent.append(row);
      });
    },
    // 1つのボタン（大きめ）を押すまで待つ
    press(label, { cls = 'btn', parent = el } = {}) { return ctx.choose([{ v: 1, label }], { cls, parent }); },
    q(text) { const p = h('p', { class: 'q', html: text }); el.append(p); return p; },
    note(text) { const p = h('p', { class: 'note', html: text }); el.append(p); return p; },
    prog(text) { const p = h('p', { class: 'prog' }, text); el.append(p); return p; },
    canvas(w, hgt, { box = true } = {}) {
      const dpr = Math.min(2, devicePixelRatio || 1), c = h('canvas');
      c.width = Math.round(w * dpr); c.height = Math.round(hgt * dpr); c.style.width = w + 'px'; c.style.height = hgt + 'px';
      const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (box) { const b = h('div', { class: 'box' }, c); el.append(b); return { c, g, box: b }; }
      el.append(c); return { c, g };
    },
    // 幅に合わせた正方形に近い描画の大きさ（スマホで横にはみ出さない）
    fitW(max = 560) { return Math.max(240, Math.min(max, el.clientWidth - 28)); },
  };
  return ctx;
}

// ---------- 画面 ----------
SM.showMenu = () => {
  SM.token++; // 動いている問題を止める
  $('test').hidden = true; $('menu').hidden = false;
  const m = $('menu'); m.textContent = '';
  const done = Object.keys(SM.results).length;
  if (done) m.append(SM.summary());
  for (const [g, label] of SM.groups) {
    const list = SM.tests.filter(t => t.group === g);
    if (!list.length) continue;
    const cards = h('div', { class: 'cards' });
    for (const t of list) {
      const r = SM.results[t.id];
      cards.append(h('button', { class: 'card', onclick: () => SM.open(t.id) },
        h('b', null, t.name), h('span', null, t.hint), r ? h('span', { class: 'done' }, '✓ ' + r.got) : null));
    }
    m.append(h('div', { class: 'group' }, h('h2', null, label), cards));
  }
  if (SM.scrollY != null) { scrollTo(0, SM.scrollY); SM.scrollY = null; }
};

SM.summary = () => {
  const tb = h('table');
  for (const t of SM.tests) {
    const r = SM.results[t.id]; if (!r) continue;
    tb.append(h('tr', null, h('td', null, t.name), h('td', { class: 'mono' }, r.got), h('td', null, r.compare || '')));
  }
  return h('div', { class: 'summary' }, h('b', null, `やった問題のまとめ（${Object.keys(SM.results).length}/${SM.tests.length}）`), tb,
    h('p', { class: 'note' }, 'ページを閉じると消えます（どこにも送りません）。'));
};

SM.open = async id => {
  const t = SM.tests.find(x => x.id === id); if (!t) return;
  if (!$('test').hidden) {} else SM.scrollY = scrollY;
  SM.cur = t;
  $('menu').hidden = true; $('test').hidden = false; $('tname').textContent = t.name;
  scrollTo(0, 0);
  const el = $('stage'); el.textContent = '';
  const ctx = makeCtx(el);
  try {
    // 1) 予想
    let guess = null;
    if (t.predict) {
      ctx.q('<b>まず予想</b>　' + t.predict.q);
      guess = await ctx.choose(t.predict.opts);
      ctx.clear();
    }
    // 2) 測る
    const r = await t.run(ctx, guess);
    ctx.check();
    // 3) 結果
    r.guessLabel = t.predict ? (t.predict.opts.find(o => o.v === guess) || {}).label : null;
    if (t.predict && t.judge) r.compare = t.judge(guess, r.value);
    SM.results[t.id] = Object.assign({}, r, { after: null });
    ctx.clear(); SM.showResult(ctx, t, r);
  } catch (e) {
    if (e === SM.ABORT) return;
    window.__smErr.push(String(e && e.stack || e)); console.error(e);
    el.append(h('p', { class: 'note' }, 'うまく動きませんでした: ' + e.message));
  }
};

SM.showResult = (ctx, t, r) => {
  const el = ctx.el, box = h('div', { class: 'result' });
  box.append(h('div', { class: 'vs' },
    h('div', null, h('small', null, 'あなたの予想'), h('span', { class: 'v you' }, r.guessLabel || '—')),
    h('div', null, h('small', null, '測った結果'), h('span', { class: 'v got' }, r.got))));
  if (r.compare) box.append(h('p', { class: 'norm' }, h('b', null, r.compare)));
  const cmp = SM.cmp && SM.cmp[t.id]; if (cmp) box.append(cmp(r)); // 平均とくらべる（compare.js）
  if (r.norm) box.append(h('p', { class: 'norm', html: r.norm }));
  if (r.more) box.append(h('details', null, h('summary', null, 'くわしく'), h('div', { html: r.more })));
  if (r.after) box.append(r.after); // 結果のあとに見せる、さわれる部分（例: 色の点の見くらべ）
  if (t.srcs) box.append(h('p', { class: 'src' }, '出どころ: ' + t.srcs.join('／')));
  box.append(h('div', { class: 'row' },
    h('button', { class: 'btn', onclick: () => SM.open(t.id) }, 'もう一度'),
    h('button', { class: 'btn sub', onclick: SM.showMenu }, '一覧へ')));
  el.append(box);
};

// 画面を離れたら、やりかけの問題を止める（音・タイマーを残さない。RULES 9章）
Power.on({
  pause() {
    if ($('test').hidden || !SM.cur) return;
    SM.token++;
    const el = $('stage'); el.textContent = '';
    el.append(h('p', { class: 'q' }, '画面を離れたので止めました。'),
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => SM.open(SM.cur.id) }, 'もう一度'),
        h('button', { class: 'btn sub', onclick: SM.showMenu }, '一覧へ')));
  },
  resume() {},
});

// 予想と結果のずれの言い方（数のとき）
SM.diffWord = (g, v, unit, { same = 0 } = {}) => {
  const d = v - g;
  if (Math.abs(d) <= same) return '予想どおり';
  return `予想より ${Math.abs(+d.toFixed(2))}${unit} ${d > 0 ? '多い' : '少ない'}`;
};

// 階段法（2回正解で難しく・1回まちがいで易しく。約71%の正解率のところへ集まる。Levitt 1971）
SM.Stair = class {
  constructor(start, { factor = 0.6, min = -Infinity, max = Infinity, reversals = 6 } = {}) {
    Object.assign(this, { x: start, factor, min, max, need: reversals, rev: [], streak: 0, dir: 0, n: 0 });
  }
  get done() { return this.rev.length >= this.need || this.n >= 40; }
  answer(ok) {
    this.n++;
    let nd = 0;
    if (ok) { if (++this.streak >= 2) { this.streak = 0; nd = -1; } } else { this.streak = 0; nd = 1; }
    if (nd) {
      if (this.dir && nd !== this.dir) this.rev.push(this.x);
      this.dir = nd;
      this.x = nd < 0 ? this.x * this.factor : this.x / this.factor;
      this.x = Math.max(this.min, Math.min(this.max, this.x));
    }
  }
  get value() { const r = this.rev.slice(-4); return r.length ? Math.exp(mean(r.map(Math.log))) : this.x; }
};
