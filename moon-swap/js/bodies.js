// 月を入れかえたら — 星の値（NASA Planetary Fact Sheet。半径は平均の半径 km、質量 kg、p は幾何アルベド）
'use strict';
const EARTH = { r: 6371.0, m: 5.972e24, p: 0.434 };   // p: 幾何アルベド（地球照に使う）
const D_MOON = 384400;          // いまの月までの距離 km（相手はみなここに置く）
const YEAR_DAYS = 365.256;      // 地球の1年（満ち欠けのくり返しを出すため）
const SUN = { r: 695700, m: 1.989e30 };

// look: 絵の色と模様（抽象の絵。写真は使わない）
const BODIES = [
  { id: 'moon', name: '月', r: 1737.4, m: 0.07346e24, p: 0.12,
    look: { base: '#c9c6bd', dark: '#8f8b82', kind: 'maria', law: 'rock' } },
  { id: 'mercury', name: '水星', r: 2439.7, m: 0.330e24, p: 0.142,
    look: { base: '#b5ab9f', dark: '#857b70', kind: 'craters', law: 'rock' } },
  { id: 'mars', name: '火星', r: 3389.5, m: 0.642e24, p: 0.170,
    look: { base: '#c8724a', dark: '#8e4a30', kind: 'mars' } },
  { id: 'venus', name: '金星', r: 6051.8, m: 4.87e24, p: 0.689,
    look: { base: '#efe3c0', dark: '#d8c89a', kind: 'clouds' } },
  { id: 'earth2', name: 'もう1つの地球', r: 6371.0, m: 5.97e24, p: 0.434,
    look: { base: '#3d78b8', dark: '#4f8a4a', kind: 'earth' } },
  { id: 'neptune', name: '海王星', r: 24622, m: 102e24, p: 0.442,
    look: { base: '#4a74d4', dark: '#2f4f9e', kind: 'neptune' } },
  { id: 'uranus', name: '天王星', r: 25362, m: 86.8e24, p: 0.488,
    look: { base: '#9fd8dc', dark: '#86c2c8', kind: 'plain' } },
  { id: 'saturn', name: '土星', r: 58232, m: 568e24, p: 0.499,
    look: { base: '#e2cf9a', dark: '#c4ab72', kind: 'bands' },
    // 環（NASA Saturnian Rings Fact Sheet の半径 km）: C・B・カッシーニのすきま・A
    // 3つめは光学的厚さ τ（垂直に通るとき光が e^-τ に減る。代表値・目安）
    rings: [[74658, 92000, 0.1], [92000, 117580, 2.0], [117580, 122170, 0.1], [122170, 136775, 0.6]] },
  { id: 'jupiter', name: '木星', r: 69911, m: 1898e24, p: 0.538,
    look: { base: '#dcc4a0', dark: '#a8805c', kind: 'jupiter' } },
  { id: 'sun', name: '太陽', r: SUN.r, m: SUN.m, p: 0, star: true,
    look: { base: '#fff4d6', dark: '#ffd27a', kind: 'sun' } },
];
