/**
 * Werewolf (狼人) — 96x96 Pure JavaScript Pixel-Art Engine
 * 規格比照 griffin-pixel.js：每個部位 4 階色票、有色相的外框、骨架錨點決定姿勢
 * 結構：反關節的狼腿、厚實前傾的胸膛、蓬鬆鬃毛與背脊毛刺、長吻與立耳、大爪、蓬尾
 *
 * Variants (THEMES):
 * - timber (林狼褐：暖褐色毛、金色眼)
 * - frost  (霜狼白：銀白毛、冰藍眼)
 * - shadow (影狼黑：炭黑紫毛、火紅眼)
 * options.berserk = true：狂暴（鬃毛豎起、眼睛發紅、紅色怒氣）
 *
 * Animations (ANIM_DEFS):
 * - idle (待機), run (奔跑), attack (爪擊), crouch (蓄力蹲伏), lunge (撕裂突進), jump (跳躍)
 * 面向右邊，腳底在 GROUND_Y = 82
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WerewolfPixel = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const WIDTH = 96, HEIGHT = 96, GROUND_Y = 82;

  const THEMES = {
    timber: {
      name: '林狼褐',
      O0: '#1E140D',
      F0: '#D2A770', F1: '#9C6E3F', F2: '#6E4A27', F3: '#452A17',   // 毛：亮→暗
      B0: '#EBD3A8', B1: '#C4A273',                                  // 胸腹
      C0: '#F4ECDC', C1: '#B9AE98',                                  // 爪、牙
      E1: '#FFD93D', N0: '#1A110B', M0: '#B5383A', T0: '#FFFFFF',
      R0: '#FF4A2A', R1: '#FFB070',                                  // 狂暴怒氣
    },
    frost: {
      name: '霜狼白',
      O0: '#1B2230',
      F0: '#FFFFFF', F1: '#D3D9E2', F2: '#9AA3B2', F3: '#636C7C',
      B0: '#FFFFFF', B1: '#E3E8EF',
      C0: '#F7FBFF', C1: '#AFC0D2',
      E1: '#5CE6FF', N0: '#1B2230', M0: '#A84A69', T0: '#FFFFFF',
      R0: '#FF5A5A', R1: '#FFC0C0',
    },
    shadow: {
      name: '影狼黑',
      O0: '#0B090E',
      F0: '#76708A', F1: '#4A4558', F2: '#2E2A39', F3: '#1A1722',
      B0: '#958DA6', B1: '#6E6780',
      C0: '#E6E0EE', C1: '#9A90A8',
      E1: '#FF6A2B', N0: '#0B090E', M0: '#B83354', T0: '#F4F0FA',
      R0: '#FF3A2A', R1: '#FF9A60',
    },
  };

  const ANIM_DEFS = [
    { name: 'idle',   label: '待機',     period: (Math.PI * 2) / 2.4, fps: 6 },
    { name: 'run',    label: '奔跑',     period: 0.5,                 fps: 12 },
    { name: 'attack', label: '爪擊',     period: 0.4,                 fps: 12 },
    { name: 'crouch', label: '蓄力蹲伏', period: 0.5,                 fps: 12 },
    { name: 'lunge',  label: '撕裂突進', period: 0.3,                 fps: 12 },
    { name: 'jump',   label: '跳躍',     period: 0.6,                 fps: 8 },
  ];

  class PixelBuffer {
    constructor(w, h) { this.w = w; this.h = h; this.data = new Array(w * h).fill(null); }
    px(x, y, c) { x = Math.round(x); y = Math.round(y); if (x < 0 || x >= this.w || y < 0 || y >= this.h) return; this.data[y * this.w + x] = c; }
    hline(x1, x2, y, c) { const a = Math.round(Math.min(x1, x2)), b = Math.round(Math.max(x1, x2)); for (let x = a; x <= b; x++) this.px(x, y, c); }
    line(x0, y0, x1, y1, c) {
      x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
      const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let err = dx - dy;
      for (;;) { this.px(x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * err; if (e2 > -dy) { err -= dy; x0 += sx; } if (e2 < dx) { err += dx; y0 += sy; } }
    }
    thickLine(x0, y0, x1, y1, r, c) { const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0))); for (let i = 0; i <= n; i++) { const f = i / n; this.ellipse(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, r, r, c); } }
    ellipse(cx, cy, rx, ry, c) {
      for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
        const nx = (x - cx) / rx, ny = (y - cy) / ry; if (nx * nx + ny * ny <= 1) this.px(x, y, c);
      }
    }
    fillPoly(points, c) {
      let minY = Infinity, maxY = -Infinity; for (const p of points) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
      minY = Math.max(0, Math.floor(minY)); maxY = Math.min(this.h - 1, Math.ceil(maxY));
      for (let y = minY; y <= maxY; y++) {
        const nodes = []; let j = points.length - 1;
        for (let i = 0; i < points.length; i++) {
          const yi = points[i][1], yj = points[j][1], xi = points[i][0], xj = points[j][0];
          if ((yi <= y + .5 && yj > y + .5) || (yj <= y + .5 && yi > y + .5)) nodes.push(xi + ((y + .5 - yi) / (yj - yi)) * (xj - xi));
          j = i;
        }
        nodes.sort((a, b) => a - b);
        for (let i = 0; i < nodes.length - 1; i += 2) for (let x = Math.max(0, Math.ceil(nodes[i] - .5)); x <= Math.min(this.w - 1, Math.floor(nodes[i + 1] - .5)); x++) this.px(x, y, c);
      }
    }
    addOutline(col) {
      const copy = this.data.slice();
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
        if (copy[y * this.w + x] !== null) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && nx < this.w && ny >= 0 && ny < this.h && copy[ny * this.w + nx] !== null) { this.data[y * this.w + x] = col; break; }
        }
      }
    }
    composite(o) { for (let i = 0; i < o.data.length; i++) if (o.data[i] !== null) this.data[i] = o.data[i]; }
  }

  // 反關節狼腿：髖 → 膝（往前）→ 跗關節（往後）→ 腳掌
  function drawWolfLeg(t, hipX, hipY, kneeX, kneeY, hockX, hockY, footX, footY, isFar) {
    const c1 = isFar ? 'F2' : 'F1', c2 = isFar ? 'F3' : 'F2';
    t.ellipse(hipX, hipY + 2, 5.5, 6.5, c1);                            // 粗壯大腿
    if (!isFar) t.ellipse(hipX - 1, hipY, 3.5, 4, 'F0');
    t.thickLine(hipX, hipY + 3, kneeX, kneeY, 3.4, c1);
    t.thickLine(kneeX, kneeY, hockX, hockY, 2.3, c1);
    t.line(kneeX - 1, kneeY + 1, hockX - 1, hockY, c2);
    t.thickLine(hockX, hockY, footX, footY - 1, 1.7, c1);
    // 腳掌與爪
    t.ellipse(footX + 1.5, footY - 1, 3.6, 1.8, c1);
    t.hline(footX - 2, footX + 4, footY, c2);
    t.px(footX + 5, footY, isFar ? 'C1' : 'C0'); t.px(footX + 3, footY + 1, isFar ? 'C1' : 'C0');
  }

  // 手臂：肩 → 肘 → 腕，大手掌加四根爪
  function drawWolfArm(t, shX, shY, elX, elY, wrX, wrY, isFar, clawDir = 0) {
    const c1 = isFar ? 'F2' : 'F1', c2 = isFar ? 'F3' : 'F2';
    t.thickLine(shX, shY, elX, elY, 3.0, c1);
    t.thickLine(elX, elY, wrX, wrY, 2.4, c1);
    if (!isFar) t.line(shX + 1, shY - 1, elX + 1, elY - 1, 'F0');
    t.line(elX - 1, elY + 1, wrX - 1, wrY + 1, c2);
    t.ellipse(wrX, wrY, 2.8, 2.6, c1);                                 // 手掌
    const cc = isFar ? 'C1' : 'C0';
    for (let k = -1.5; k <= 1.5; k += 1) {
      const a = clawDir + k * 0.35;
      const x0 = wrX + Math.cos(a) * 2, y0 = wrY + Math.sin(a) * 2;
      t.line(x0, y0, wrX + Math.cos(a) * 5.5, wrY + Math.sin(a) * 5.5, cc);
    }
  }

  function renderWerewolfFrame(t, options = {}) {
    const state = options.state || 'idle';
    const theme = options.theme || 'timber';
    const berserk = !!options.berserk;
    const useOutline = options.outline !== undefined ? options.outline : true;
    const pal = THEMES[theme] || THEMES.timber;

    const buf = new PixelBuffer(WIDTH, HEIGHT);
    const body = new PixelBuffer(WIDTH, HEIGHT);

    // 骨架錨點（站姿）
    let hipX = 40, hipY = 52;          // 骨盆
    let chX = 47, chY = 38;            // 胸口
    let hx = 57, hy = 25;              // 頭
    let jaw = 0;                       // 張嘴程度
    let earBack = 0;                   // 耳朵往後貼
    let blink = false;
    let tailWave = Math.sin(t * 2.6);
    // 腿：近側 n、遠側 f
    let nK = [46, 63], nH = [41, 73], nF = [46, GROUND_Y];
    let fK = [43, 63], fH = [37, 73], fF = [42, GROUND_Y];
    // 手：近側 n、遠側 f（肘、腕）、爪的方向
    let nE = [57, 46], nW = [61, 57], nDir = 1.3;
    let fE = [53, 46], fW = [56, 57], fDir = 1.4;
    let slash = 0;                     // 爪痕（attack）
    let speed = 0;                     // 速度線（lunge）

    if (state === 'idle') {
      const period = (Math.PI * 2) / 2.4, ph = (((t % period) + period) % period) / period;
      const br = 0.5 + 0.5 * Math.sin(t * 2.4);
      chY = 38 + br; hy = 25 + br * 1.2;
      nW = [61, 57 + br]; fW = [56, 57 + br];
      blink = ph > 0.86 && ph < 0.95;
    } else if (state === 'run') {
      const p = (((t / 0.5) % 1) + 1) % 1, s = Math.sin(p * Math.PI * 2), c = Math.cos(p * Math.PI * 2);
      const bob = Math.abs(Math.sin(p * Math.PI * 2)) * 2;
      hipX = 40; hipY = 53 - bob * .5; chX = 50; chY = 41 - bob; hx = 61; hy = 31 - bob; earBack = 2;
      // 近腿與遠腿相差半個週期；抬起的腳往前
      const leg = (ph, base) => {
        const sw = -Math.cos(ph * Math.PI * 2) * 9, lift = Math.max(0, Math.sin(ph * Math.PI * 2)) * 7;
        return { k: [base + 6 + sw * .5, 63 - lift * .6], h: [base + sw * .7 - 3, 72 - lift], f: [base + sw + 2, GROUND_Y - lift] };
      };
      const a = leg(p, 41), b = leg((p + .5) % 1, 38);
      nK = a.k; nH = a.h; nF = a.f; fK = b.k; fH = b.h; fF = b.f;
      // 手臂和腿反向擺動
      nE = [55 - s * 5, 47 + c]; nW = [60 - s * 8, 54 - Math.abs(c) * 2]; nDir = .4;
      fE = [51 + s * 5, 47 - c]; fW = [53 + s * 8, 54 - Math.abs(c) * 2]; fDir = .6;
      tailWave = Math.sin(t * 12) * 1.5;
    } else if (state === 'attack') {
      const p = (((t / 0.4) % 1) + 1) % 1, k = Math.sin(Math.min(1, p / .45) * Math.PI * .5);
      chX = 49 + k * 2; chY = 39; hx = 60 + k * 2; hy = 27; jaw = 3; earBack = 3;
      nE = [56 + k * 8, 37 - k * 2]; nW = [62 + k * 12, 31 + k * 6]; nDir = .9 - k * .8;     // 由上往下揮爪
      fE = [47, 46]; fW = [44, 53];
      nK = [47, 63]; nF = [49, GROUND_Y]; fH = [35, 73]; fF = [38, GROUND_Y];
      slash = k;
    } else if (state === 'crouch') {
      const q = Math.sin(t * 30) * .5;                                 // 蓄力時微微顫抖
      hipX = 38; hipY = 60; chX = 47; chY = 49 + q; hx = 59; hy = 40 + q; jaw = 2; earBack = 4;
      nK = [50, 68]; nH = [40, 75]; nF = [47, GROUND_Y];
      fK = [46, 68]; fH = [35, 75]; fF = [40, GROUND_Y];
      nE = [46, 56]; nW = [40, 60]; nDir = 2.6;                          // 手往後拉
      fE = [43, 56]; fW = [37, 60]; fDir = 2.7;
      tailWave = 1.2;
    } else if (state === 'lunge') {
      const v = Math.sin(t * 40) * .6;
      hipX = 34; hipY = 54 + v; chX = 52; chY = 47 + v; hx = 66; hy = 43 + v; jaw = 4; earBack = 5;
      nK = [30, 62]; nH = [22, 68]; nF = [15, 72];                       // 腿往後蹬直
      fK = [33, 64]; fH = [26, 72]; fF = [20, 78];
      nE = [64, 48]; nW = [75, 47]; nDir = 0;                            // 雙爪往前
      fE = [61, 52]; fW = [72, 54]; fDir = .2;
      tailWave = -1.5; speed = 1;
    } else if (state === 'jump') {
      const p = (((t / .6) % 1) + 1) % 1, s = Math.sin(p * Math.PI * 2) * .8;
      chY = 37 + s; hy = 24 + s; earBack = 2;
      nK = [49, 58]; nH = [42, 64]; nF = [47, 70];                       // 收腿
      fK = [46, 59]; fH = [38, 66]; fF = [43, 72];
      nE = [56, 42]; nW = [62, 36]; nDir = -.7;                          // 手舉起
      fE = [52, 43]; fW = [56, 37]; fDir = -.6;
    }

    // 狂暴：紅色怒氣（畫在最後面）
    if (berserk) {
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7 + t * 6, r = 18 + Math.sin(t * 9 + i) * 3;
        buf.px(chX - 4 + Math.cos(a) * r * .8, chY - 4 + Math.sin(a) * r, i % 2 ? 'R0' : 'R1');
      }
    }

    // =========================================================================
    // 1. 蓬鬆的尾巴
    // =========================================================================
    const tbX = hipX - 7, tbY = hipY - 1;
    const tmX = tbX - 7, tmY = tbY + 6 + tailWave * 2;
    const ttX = tbX - 13, ttY = tbY + 9 - tailWave * 3;
    for (let i = 0; i <= 10; i++) {                                    // 由粗到細的毛束
      const f = i / 10, x = f < .5 ? tbX + (tmX - tbX) * f * 2 : tmX + (ttX - tmX) * (f - .5) * 2;
      const y = f < .5 ? tbY + (tmY - tbY) * f * 2 : tmY + (ttY - tmY) * (f - .5) * 2;
      body.ellipse(x, y, 3.4 - f * .6, 2.8 - f * .4, f < .3 ? 'F2' : 'F1');
    }
    body.ellipse(ttX - 1, ttY + 1, 3.4, 2.6, 'F1');                     // 蓬鬆的尾端
    body.line(tbX - 2, tbY + 1, ttX, ttY - 1, 'F0');
    body.px(ttX - 4, ttY + 1, 'F3'); body.px(ttX - 2, ttY + 3, 'F3'); body.px(ttX - 3, ttY + 2, 'F2');

    // =========================================================================
    // 2. 遠側的手和腿
    // =========================================================================
    drawWolfLeg(body, hipX - 2, hipY, fK[0], fK[1], fH[0], fH[1], fF[0], fF[1], true);
    drawWolfArm(body, chX - 2, chY - 3, fE[0], fE[1], fW[0], fW[1], true, fDir);

    // =========================================================================
    // 3. 身體：骨盆、前傾的胸膛、胸腹的淺色毛
    // =========================================================================
    body.ellipse(hipX, hipY, 8.5, 7.5, 'F1');
    body.fillPoly([[hipX - 6, hipY - 4], [chX - 8, chY - 6], [chX + 8, chY + 2], [hipX + 6, hipY + 5]], 'F1');
    body.ellipse(chX, chY, 11, 11.5, 'F1');
    body.ellipse(chX - 3, chY - 4, 7, 6, 'F0');                        // 受光的背肩
    body.ellipse(chX + 4, chY + 4, 6, 8.5, 'B1');                       // 胸腹
    body.ellipse(chX + 5, chY + 2, 4, 5.5, 'B0');
    for (let i = 0; i < 3; i++) body.line(chX + 1, chY + 8 + i * 2, chX + 6, chY + 7 + i * 2, 'B1');   // 腹部的毛紋
    body.line(hipX - 5, hipY + 6, chX - 4, chY + 9, 'F2');

    // 鬃毛：肩頸一圈深色厚毛，背上一排毛刺（狂暴時豎得更高）
    body.fillPoly([[hx - 5, hy - 3], [chX - 7, chY - 12], [chX - 12, chY - 6], [chX - 11, chY], [chX - 8, chY - 3], [chX - 6, chY + 2],
      [chX - 3, chY - 2], [chX, chY + 3], [chX + 3, chY - 3], [hx - 1, hy + 5]], 'F2');
    for (let i = 0; i < 4; i++) body.line(hx - 5 - i, hy - 1 + i, chX - 9 + i * 3, chY - 4 + (i % 2) * 3, 'F1');   // 毛流
    body.line(hx - 5, hy - 3, chX - 7, chY - 11, 'F1');
    if (berserk) for (let i = 0; i < 4; i++) {                         // 狂暴：背上的毛豎起來
      const bx = chX - 9 + i * 3, by = chY - 11 + i * .6;
      body.fillPoly([[bx - 1.5, by + 1], [bx - 3, by - 6 - (i % 2) * 2], [bx + 1.5, by]], i % 2 ? 'F2' : 'F3');
    }

    // =========================================================================
    // 4. 近側的腿
    // =========================================================================
    drawWolfLeg(body, hipX + 2, hipY + 1, nK[0], nK[1], nH[0], nH[1], nF[0], nF[1], false);

    // =========================================================================
    // 5. 頭：脖子、頭蓋、長吻、下顎、立耳、眼、鼻、獠牙
    // =========================================================================
    body.fillPoly([[chX - 4, chY - 10], [hx - 6, hy + 1], [hx + 3, hy + 5], [chX + 7, chY - 4]], 'F1');
    body.line(hx - 6, hy + 2, chX - 5, chY - 9, 'F2');
    body.ellipse(hx, hy, 7, 6, 'F1');
    body.ellipse(hx - 1, hy - 2, 4.5, 3, 'F0');
    // 臉頰的毛
    body.fillPoly([[hx - 4, hy + 2], [hx - 8, hy + 7], [hx - 2, hy + 5]], 'F2');
    // 長吻（上顎）
    const mX = hx + 4, mY = hy - 1;
    body.fillPoly([[mX - 1, mY - 3], [mX + 10, mY - 1], [mX + 11, mY + 2], [mX - 1, mY + 3]], 'F1');
    body.line(mX, mY - 3, mX + 9, mY - 1, 'F0');
    // 下顎（張嘴時往下）
    if (jaw > .5) {
      body.fillPoly([[mX - 1, mY + 2], [mX + 9, mY + 2 + jaw * .6], [mX + 8, mY + 3 + jaw], [mX - 1, mY + 4 + jaw * .5]], 'M0');
      body.fillPoly([[mX - 1, mY + 3 + jaw * .5], [mX + 8, mY + 3 + jaw], [mX + 7, mY + 5 + jaw], [mX - 1, mY + 6 + jaw * .4]], 'B1');
      body.px(mX + 2, mY + 3, 'T0'); body.px(mX + 6, mY + 3, 'T0');                      // 上排獠牙
      body.px(mX + 4, mY + 2 + jaw, 'T0'); body.px(mX + 7, mY + 2 + jaw, 'T0');           // 下排獠牙
    } else {
      body.fillPoly([[mX - 1, mY + 2], [mX + 9, mY + 2.5], [mX + 7, mY + 5], [mX - 1, mY + 5]], 'B1');
      body.line(mX, mY + 2, mX + 9, mY + 2, 'F3');
    }
    body.px(mX + 11, mY, 'N0'); body.px(mX + 10, mY - 1, 'N0'); body.px(mX + 11, mY + 1, 'N0');   // 鼻頭
    // 立耳（往後貼代表兇狠）
    body.fillPoly([[hx - 4, hy - 3], [hx - 7 - earBack, hy - 14 + earBack * .6], [hx - 1, hy - 5]], 'F2');
    body.fillPoly([[hx - 1, hy - 4], [hx - 1 - earBack, hy - 15 + earBack * .6], [hx + 3, hy - 4]], 'F1');
    body.line(hx - 1, hy - 6, hx - 1 - earBack * .8, hy - 12 + earBack * .5, 'B1');
    // 眼睛＋眉骨
    const ex = hx + 3, ey = hy - 2;
    if (blink) body.hline(ex - 1, ex + 1, ey, 'F3');
    else {
      body.hline(ex - 1, ex + 1, ey, berserk ? 'R0' : 'E1');
      body.px(ex + 1, ey, 'N0');
      body.line(ex - 2, ey - 1, ex + 2, ey - 2, 'F3');
      if (berserk) { body.px(ex + 2, ey - 1, 'R1'); body.px(ex - 2, ey, 'R0'); }
    }

    // =========================================================================
    // 6. 近側的手（最前面）＋爪痕
    // =========================================================================
    drawWolfArm(body, chX + 2, chY - 3, nE[0], nE[1], nW[0], nW[1], false, nDir);

    if (useOutline) body.addOutline('O0');
    buf.composite(body);

    if (slash > .3) {                                                  // 三道爪痕
      for (let i = 0; i < 3; i++) {
        const ox = nW[0] + 4 + i * 3, oy = nW[1] - 12 + i * 2;
        buf.line(ox, oy, ox + 6, oy + 12, i === 1 ? 'C0' : 'R1');
      }
    }
    if (speed) {                                                       // 突進的速度線
      const s = ((t / .3) % 1 + 1) % 1;
      for (let i = 0; i < 4; i++) buf.line(8 + s * 6, 40 + i * 6, 20 + s * 6, 40 + i * 6, 'C1');
    }
    return { buf, pal };
  }

  function renderToCanvas(ctx, buf, pal, scale = 1, offsetX = 0, offsetY = 0) {
    ctx.imageSmoothingEnabled = false;
    for (let y = 0; y < buf.h; y++) for (let x = 0; x < buf.w; x++) {
      const key = buf.data[y * buf.w + x]; if (!key || !pal[key]) continue;
      ctx.fillStyle = pal[key]; ctx.fillRect(offsetX + x * scale, offsetY + y * scale, scale, scale);
    }
  }

  return { WIDTH, HEIGHT, GROUND_Y, THEMES, ANIM_DEFS, renderWerewolfFrame, renderToCanvas };
});
