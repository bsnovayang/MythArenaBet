'use strict';
// =====================================================================
// core.js — 常數、數學工具、亂數（複製自 TestAquarium 的 core.js，只留用得到的）
// 這個檔案和 species.js、fight.js 不碰 DOM，可以直接用 node 跑模擬
// =====================================================================

const PXW = 640, PXH = 360;                    // 像素畫面大小（世界座標 1 單位 = 1 格）
const STEP = 1 / 60;                           // 正式比賽的固定模擬步長
const SIM_STEP = 1 / 30;                       // 算賠率用的快速模擬步長

const rand = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const sign = v => (v > 0 ? 1 : v < 0 ? -1 : 0);

// 可重現的亂數（同一個種子 → 同一場比賽）。算賠率時每次都用同一組種子，
// 這樣介入前後的賠率差異只來自介入本身，不會是亂數雜訊
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const newSeed = () => (Math.random() * 4294967296) >>> 0;

function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

if (typeof module !== 'undefined') module.exports = { PXW, PXH, STEP, SIM_STEP, rand, lerp, clamp, pick, sign, mulberry32, newSeed, shuffle };
