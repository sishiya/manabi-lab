// 測ってわかる自分 — 起動（一覧・出どころ）とデバッグ用の窓口
'use strict';
$('back').addEventListener('click', SM.showMenu);
// 画面の「おもな出どころ」を、問題ごとの出どころから集める
const srcs = [...new Set(SM.tests.flatMap(t => t.srcs || []))].sort((a, b) => a.localeCompare(b, 'ja'));
$('srcs').append(...srcs.map(s => h('li', null, s)));
SM.showMenu();
// デバッグ用: 問題を開く・結果を見る（RULES 5）
window.__sm = { SM, open: SM.open, results: () => SM.results };
