/**
 * Dragon (龍) — 96x96 Pure JavaScript Pixel-Art Engine
 * 規格比照 griffin-pixel.js：每個部位 4 階色票、有色相的外框、骨架錨點決定姿勢
 * 結構：四足西方龍、S 形長頸、帶角的龍頭、背脊棘刺、腹甲、巨大的蝙蝠翼、長尾＋尾鰭
 *
 * Variants (THEMES):
 * - crimson  (赤焰紅：紅鱗金腹、金眼)
 * - emerald  (翡翠綠：綠鱗淡黃腹、橙眼)
 * - obsidian (暗夜紫：黑紫鱗、紫腹、紫眼)
 *
 * Animations (ANIM_DEFS):
 * - idle (待機，鼻孔冒煙), walk (四足步行), attack (撲咬), inhale (吸氣蓄力，胸口發光),
 *   breath (噴火，嘴巴大張；火焰本身由遊戲畫), fly (飛行)
 * 面向右邊，腳底在 GROUND_Y = 82。MOUTH[state]：嘴巴的位置（給遊戲接火焰用）
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DragonPixel = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const WIDTH = 96, HEIGHT = 96, GROUND_Y = 82;

  const FIRE = { F0: '#FFF4B0', F1: '#FFB020', F2: '#E8501A', S0: '#B8B0A8', S1: '#8A827C' };
  const THEMES = {
    crimson: {
      name: '赤焰紅', O0: '#1E0A0A',
      D0: '#F07A5A', D1: '#C2402E', D2: '#86241E', D3: '#4E1214',      // 鱗：亮→暗
      B0: '#F6D08A', B1: '#D9A35A',                                    // 腹甲
      W0: '#D86A4A', W1: '#9A3426', W2: '#64201C', W3: '#3A1212',      // 翼膜、翼骨
      H0: '#EDE2C6', H1: '#A8987A',                                    // 角、爪
      E1: '#FFE04A', M0: '#5A1010', T0: '#FFFFFF', ...FIRE,
    },
    emerald: {
      name: '翡翠綠', O0: '#0A1A0E',
      D0: '#7CD88A', D1: '#3E9E5A', D2: '#256A3C', D3: '#123E22',
      B0: '#E8EAA6', B1: '#BCC474',
      W0: '#6CC08A', W1: '#2E7A50', W2: '#1C5034', W3: '#0E2C1C',
      H0: '#EDE6CC', H1: '#A9A07E',
      E1: '#FFB02A', M0: '#3A1410', T0: '#FFFFFF', ...FIRE,
    },
    obsidian: {
      name: '暗夜紫', O0: '#08060E',
      D0: '#6C6488', D1: '#3E3858', D2: '#26223A', D3: '#141222',
      B0: '#BC90DC', B1: '#7E5CA8',
      W0: '#5A4A80', W1: '#342A50', W2: '#1E1832', W3: '#100C1C',
      H0: '#DCD4EC', H1: '#8E86A8',
      E1: '#C870FF', M0: '#2A0E30', T0: '#F4F0FA', ...FIRE,
    },
  };

  const ANIM_DEFS = [
    { name: 'idle',   label: '待機',     period: (Math.PI * 2) / 1.6, fps: 6 },
    { name: 'walk',   label: '步行',     period: 1.0,                 fps: 10 },
    { name: 'attack', label: '撲咬',     period: 0.45,                fps: 12 },
    { name: 'inhale', label: '吸氣蓄力', period: 0.5,                 fps: 12 },
    { name: 'breath', label: '噴火',     period: 0.3,                 fps: 12 },
    { name: 'fly',    label: '飛行',     period: (Math.PI * 2) / 6,   fps: 12 },
  ];
  // 嘴巴位置（96×96 畫布座標），遊戲用來接火焰
  const MOUTH = { breath: [90, 45], fly: [84, 40], idle: [81, 31] };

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

  // 二次貝茲曲線上的點
  const bez = (a, b, c, f) => { const u = 1 - f; return [u * u * a[0] + 2 * u * f * b[0] + f * f * c[0], u * u * a[1] + 2 * u * f * b[1] + f * f * c[1]]; };

  // 龍翼：肩 → 肘 → 四根指骨，指骨之間是扇形翼膜；open 0 = 收起，lift 往上（+）往下（-）
  function drawWing(t, shX, shY, open, lift, isBack) {
    const memb = isBack ? 'W2' : 'W1', bone = isBack ? 'W3' : 'W2', hi = isBack ? 'W1' : 'W0';
    if (open < .2) {                                                  // 收起：折在背上
      t.fillPoly([[shX + 2, shY], [shX - 6, shY - 12], [shX - 12, shY - 14], [shX - 22, shY - 6], [shX - 24, shY + 2], [shX - 12, shY + 4], [shX - 2, shY + 5]], memb);
      t.thickLine(shX, shY, shX - 10, shY - 13, 1.4, bone);
      t.line(shX - 10, shY - 13, shX - 23, shY - 4, bone);
      t.line(shX - 10, shY - 13, shX - 16, shY + 3, bone);
      t.line(shX - 1, shY - 1, shX - 9, shY - 12, hi);
      t.px(shX - 11, shY - 15, 'H0');
      return;
    }
    const s = open, L = lift;
    const elX = shX - 9 * s, elY = shY - 13 * s - L * 6;
    const tips = [[shX - 32 * s, shY - 24 * s - L * 12], [shX - 38 * s, shY - 9 * s - L * 9], [shX - 34 * s, shY + 5 * s - L * 5], [shX - 22 * s, shY + 13 * s - L * 2]];
    const pts = [[shX, shY], [elX, elY], tips[0]];
    for (let i = 0; i < 3; i++) { const a = tips[i], b = tips[i + 1]; pts.push([(a[0] + b[0]) / 2 + 6 * s, (a[1] + b[1]) / 2 + 2], b); }
    pts.push([shX - 8 * s, shY + 10 * s], [shX - 1, shY + 6]);
    t.fillPoly(pts, memb);
    t.thickLine(shX, shY, elX, elY, 1.8, bone);
    for (const [tx, ty] of tips) t.line(elX, elY, tx, ty, bone);
    t.line(shX, shY - 2, elX, elY - 2, hi);
    t.px(elX, elY - 3, 'H0'); t.px(elX - 1, elY - 3, 'H0');           // 翼爪
  }

  function drawLeg(t, hX, hY, kX, kY, fX, fY, isFar, isFront) {
    const c1 = isFar ? 'D2' : 'D1', c2 = isFar ? 'D3' : 'D2';
    t.ellipse(hX, hY, isFront ? 5 : 7, isFront ? 6 : 7.5, c1);          // 大腿（後腿比較粗）
    if (!isFar) t.ellipse(hX - 1, hY - 2, isFront ? 3 : 4.5, 3, 'D0');
    t.thickLine(hX, hY + 2, kX, kY, isFront ? 2.8 : 3.4, c1);
    t.thickLine(kX, kY, fX, fY - 1.5, 2.3, c1);
    t.line(kX - 1, kY + 1, fX - 1, fY - 2, c2);
    t.ellipse(fX + 1, fY - 1.5, 4, 2, c1);
    t.hline(fX - 3, fX + 4, fY, c2);
    const cc = isFar ? 'H1' : 'H0';
    t.px(fX + 5, fY, cc); t.px(fX + 6, fY, cc); t.px(fX + 2, fY + 1, cc); t.px(fX - 2, fY + 1, cc);
  }

  function renderDragonFrame(t, options = {}) {
    const state = options.state || 'idle';
    const theme = options.theme || 'crimson';
    const useOutline = options.outline !== undefined ? options.outline : true;
    const pal = THEMES[theme] || THEMES.crimson;

    const buf = new PixelBuffer(WIDTH, HEIGHT);
    const body = new PixelBuffer(WIDTH, HEIGHT);

    // 骨架錨點
    let bodyX = 40, bodyY = 57;        // 軀幹中心
    let neckBase = [52, 52];           // 脖子根部
    let neckMid = [60, 44];            // 脖子中段（S 形）
    let hx = 69, hy = 30;              // 頭
    let pitch = 0;                     // 頭往下（+）往上（-）
    let jaw = 0, blink = false, glow = 0, smoke = false;
    let wingOpen = 0, wingLift = 0;
    let tailWave = Math.sin(t * 1.8);
    let fl = [[50, 60], [52, 71], [54, GROUND_Y]], fr = [[54, 61], [57, 71], [59, GROUND_Y]];   // 前腿：大腿、膝、腳
    let hl = [[28, 60], [25, 71], [28, GROUND_Y]], hr = [[33, 61], [31, 71], [35, GROUND_Y]];   // 後腿

    if (state === 'idle') {
      const period = (Math.PI * 2) / 1.6, ph = (((t % period) + period) % period) / period;
      const br = .5 + .5 * Math.sin(t * 1.6);
      bodyY = 57 + br * .6; neckMid = [60, 44 + br * .6]; hy = 30 + br;
      blink = ph > .9 && ph < .97; smoke = ph < .5;
    } else if (state === 'walk') {
      const p = (((t / 1.0) % 1) + 1) % 1;
      const step = (off, base, lift) => {
        const ph = (p + off) % 1, l = Math.max(0, Math.sin(ph * Math.PI * 2)) * lift, sw = -Math.cos(ph * Math.PI * 2) * 6;
        return [[base[0][0], base[0][1]], [base[1][0] + sw * .5, base[1][1] - l * .6], [base[2][0] + sw, GROUND_Y - l]];
      };
      fr = step(0, fr, 4); hl = step(.05, hl, 4); fl = step(.5, fl, 4); hr = step(.55, hr, 4);
      const bob = Math.sin(p * Math.PI * 4) * .8;
      bodyY = 57 + bob; neckMid = [61, 45 + bob]; hx = 70; hy = 32 + bob;
      tailWave = Math.sin(t * 6);
    } else if (state === 'attack') {
      const p = (((t / .45) % 1) + 1) % 1, k = Math.sin(Math.min(1, p / .4) * Math.PI * .5);
      neckMid = [63 + k * 3, 46 - k * 2]; hx = 73 + k * 4; hy = 36 + k * 5; pitch = 2 * k; jaw = 4 * k;
      bodyX = 42; fr = [[55, 61], [60, 68], [64, GROUND_Y - 3 * k]];
      wingOpen = .3; wingLift = .2;
    } else if (state === 'inhale') {
      const q = Math.sin(t * 26) * .5;
      bodyY = 56; neckMid = [56, 40 + q]; hx = 63; hy = 24 + q; pitch = -3; glow = 1;   // 抬頭吸氣，胸口發光
      wingOpen = .7; wingLift = .7;
      fr = [[54, 60], [58, 66], [60, GROUND_Y - 4]];
    } else if (state === 'breath') {
      const v = Math.sin(t * 40) * .6;
      neckMid = [66, 46 + v]; hx = 77; hy = 42 + v; pitch = 3; jaw = 5; glow = .6;   // 頭往前伸、嘴巴大開
      wingOpen = .8; wingLift = .4;
      bodyX = 41;
    } else if (state === 'fly') {
      const f = Math.sin(t * 6), bob = -f * 3;
      bodyX = 42; bodyY = 50 + bob; neckBase = [53, 46 + bob]; neckMid = [62, 40 + bob]; hx = 72; hy = 36 + bob; pitch = 1;
      wingOpen = 1; wingLift = f;
      fl = [[50, 54 + bob], [55, 60 + bob], [58, 64 + bob]]; fr = [[54, 54 + bob], [59, 60 + bob], [62, 63 + bob]];   // 前腳收在胸前
      hl = [[30, 54 + bob], [24, 60 + bob], [17, 62 + bob]]; hr = [[34, 55 + bob], [28, 62 + bob], [21, 64 + bob]];   // 後腳往後伸
      tailWave = Math.sin(t * 4) * 1.4;
    }
    if (state !== 'fly') neckBase = [bodyX + 12, bodyY - 5];

    // =========================================================================
    // 1. 遠側的翅膀、長尾＋尾鰭
    // =========================================================================
    const shX = bodyX + 5, shY = bodyY - 9;
    drawWing(body, shX + 4, shY - 1, wingOpen, wingLift, true);
    const tb = [bodyX - 13, bodyY + 1], tc = [bodyX - 25, bodyY + 10 + tailWave * 3], te = [bodyX - 31, bodyY + 1 - tailWave * 4];
    for (let i = 0; i <= 18; i++) {
      const f = i / 18, [x, y] = bez(tb, tc, te, f);
      body.ellipse(x, y, 4.2 - f * 3, 3.6 - f * 2.6, f < .4 ? 'D1' : 'D2');
      if (i % 3 === 0 && f < .9) body.fillPoly([[x - 1.5, y - 2.5 + f], [x - .5, y - 5.5 + f * 2], [x + 1.5, y - 2.5 + f]], 'D3');   // 尾巴上的棘
    }
    body.fillPoly([[te[0] + 1, te[1] - 1], [te[0] - 5, te[1] - 6], [te[0] - 4, te[1]], [te[0] - 6, te[1] + 4], [te[0] + 1, te[1] + 1]], 'W1');   // 尾鰭
    for (let i = 0; i < 12; i++) { const [x, y] = bez(tb, tc, te, i / 12); body.px(x + 1, y + 2.5 - i * .15, 'B1'); }   // 尾巴腹面

    // =========================================================================
    // 2. 遠側的腿
    // =========================================================================
    drawLeg(body, hl[0][0], hl[0][1], hl[1][0], hl[1][1], hl[2][0], hl[2][1], true, false);
    drawLeg(body, fl[0][0], fl[0][1], fl[1][0], fl[1][1], fl[2][0], fl[2][1], true, true);

    // =========================================================================
    // 3. 軀幹：鱗片、腹甲、背棘
    // =========================================================================
    body.ellipse(bodyX, bodyY, 16, 10, 'D1');
    body.ellipse(bodyX - 3, bodyY - 4, 11, 5, 'D0');                    // 受光的背
    body.ellipse(bodyX + 2, bodyY + 7.5, 13, 2.6, 'B1');                // 腹甲：肚子下緣一條
    for (let i = 0; i < 8; i++) body.px(bodyX - 9 + i * 3.2, bodyY + 7, 'B0');   // 腹甲分節
    body.line(bodyX - 10, bodyY + 5, bodyX + 13, bodyY + 5, 'D2');
    for (let i = 0; i < 9; i++) {                                     // 鱗片紋
      const a = Math.sin(i * 12.9898) * 43758.5453, r = a - Math.floor(a);
      body.px(bodyX - 12 + i * 3, bodyY - 2 + r * 3, 'D2');
    }
    for (let i = 0; i < 6; i++) {                                     // 背棘
      const bx = bodyX - 12 + i * 4.5, by = bodyY - 9 + Math.abs(i - 2.5) * .8;
      body.fillPoly([[bx - 2, by + 1], [bx - .5, by - 5 - (i % 2)], [bx + 2, by + 1]], 'D3');
    }
    if (glow) {                                                       // 胸口的火光
      body.ellipse(bodyX + 10, bodyY + 1, 4 * glow + 1, 3.5 * glow + 1, 'F1');
      body.ellipse(bodyX + 10, bodyY + 1, 2 * glow + .5, 2 * glow, 'F0');
    }

    // =========================================================================
    // 4. 近側的腿
    // =========================================================================
    drawLeg(body, hr[0][0], hr[0][1], hr[1][0], hr[1][1], hr[2][0], hr[2][1], false, false);

    // =========================================================================
    // 5. S 形長頸、頭、角、嘴
    // =========================================================================
    const nb = neckBase, nm = neckMid, nh = [hx - 5, hy + 3];
    for (let i = 0; i <= 14; i++) {
      const f = i / 14, [x, y] = bez(nb, nm, nh, f);
      body.ellipse(x, y, 6 - f * 2.4, 6 - f * 2.4, 'D1');
    }
    for (let i = 0; i <= 12; i++) { const [x, y] = bez([nb[0] + 4, nb[1] + 3], [nm[0] + 3, nm[1] + 2], [nh[0] + 3, nh[1] + 2], i / 12); body.ellipse(x, y, 2, 2, i % 2 ? 'B1' : 'B0'); }   // 喉部腹甲
    for (let i = 0; i < 5; i++) { const [x, y] = bez(nb, nm, nh, i / 5); body.fillPoly([[x - 3, y - 4], [x - 4.5, y - 8], [x - 1, y - 5]], 'D3'); }   // 頸棘
    // 頭蓋
    body.ellipse(hx, hy, 7, 5, 'D1');
    body.ellipse(hx - 1, hy - 2, 4.5, 2.5, 'D0');
    // 上顎（長吻）
    const mX = hx + 4, mY = hy - 1 + pitch * .3;
    body.fillPoly([[mX - 2, mY - 3], [mX + 9, mY - 1 + pitch * .5], [mX + 10, mY + 2 + pitch * .6], [mX - 2, mY + 2]], 'D1');
    body.line(mX - 1, mY - 3, mX + 8, mY - 1 + pitch * .5, 'D0');
    body.px(mX + 8, mY - 1 + pitch * .5, 'D3');                        // 鼻孔
    // 下顎
    if (jaw > .5) {
      const jy = mY + 2 + jaw;
      body.fillPoly([[mX - 2, mY + 2], [mX + 9, mY + 2 + pitch * .6], [mX + 8, jy + pitch * .6], [mX - 2, mY + 4 + jaw * .5]], glow ? 'F1' : 'M0');
      if (glow) body.fillPoly([[mX, mY + 3], [mX + 7, mY + 3 + pitch * .5], [mX + 6, jy - 1 + pitch * .5], [mX, mY + 3 + jaw * .4]], 'F0');
      body.fillPoly([[mX - 2, mY + 4 + jaw * .5], [mX + 8, jy + pitch * .6], [mX + 7, jy + 2 + pitch * .6], [mX - 2, mY + 6 + jaw * .5]], 'D2');
      for (let i = 0; i < 3; i++) { body.px(mX + 1 + i * 3, mY + 2 + pitch * .2, 'T0'); body.px(mX + 2 + i * 3, jy + pitch * .5, 'T0'); }   // 牙
    } else {
      body.fillPoly([[mX - 2, mY + 2], [mX + 9, mY + 2.5 + pitch * .6], [mX + 7, mY + 5], [mX - 2, mY + 5]], 'D2');
      body.px(mX + 3, mY + 3, 'T0'); body.px(mX + 6, mY + 3, 'T0');
    }
    // 角：兩根往後彎
    body.thickLine(hx - 3, hy - 3, hx - 9, hy - 8, 1.6, 'H0');
    body.thickLine(hx - 9, hy - 8, hx - 14, hy - 8, 1.1, 'H1');
    body.thickLine(hx, hy - 4, hx - 4, hy - 11, 1.4, 'H0');
    body.line(hx - 4, hy - 11, hx - 8, hy - 13, 'H1');
    body.fillPoly([[hx - 5, hy + 1], [hx - 11, hy + 3], [hx - 5, hy + 4]], 'D2');   // 顎邊的鰭
    // 眼睛
    const ex = hx + 2, ey = hy - 1;
    if (blink) body.hline(ex - 1, ex + 1, ey, 'D3');
    else { body.hline(ex - 1, ex + 1, ey, 'E1'); body.px(ex + 1, ey, 'O0'); body.line(ex - 2, ey - 1, ex + 2, ey - 2, 'D3'); }

    // =========================================================================
    // 6. 近側的前腿、近側的翅膀
    // =========================================================================
    drawLeg(body, fr[0][0], fr[0][1], fr[1][0], fr[1][1], fr[2][0], fr[2][1], false, true);
    if (wingOpen >= .2) drawWing(body, shX, shY, wingOpen, wingLift, false);
    else drawWing(body, shX, shY, 0, 0, false);

    if (useOutline) body.addOutline('O0');
    buf.composite(body);

    if (smoke) {                                                       // 鼻孔冒煙
      const s = ((t * 1.6) % 1 + 1) % 1;
      buf.px(mX + 9 + s * 3, mY - 3 - s * 7, 'S0'); buf.px(mX + 10 + s * 4, mY - 5 - s * 9, 'S1');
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

  return { WIDTH, HEIGHT, GROUND_Y, THEMES, ANIM_DEFS, MOUTH, renderDragonFrame, renderToCanvas };
});
