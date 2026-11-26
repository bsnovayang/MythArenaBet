/**
 * Gargoyle (石像鬼) — 96x96 Pure JavaScript Pixel-Art Engine
 * 規格比照 griffin-pixel.js：每個部位 4 階色票、有色相的外框、骨架錨點決定姿勢
 * 結構：蹲踞的惡魔體態、羊角般的彎角、尖耳、獠牙、背脊骨突、蝙蝠翼（翼骨＋扇形翼膜）、尖尾
 *
 * Variants (THEMES):
 * - granite  (花崗灰：灰石皮、紅色魔眼)
 * - obsidian (黑曜紫：黑紫石皮、紫晶角、紫色魔眼)
 * - moss     (青苔綠：長了青苔的古石、綠色魔眼)
 * 石化（state: 'stone' / 'slam'）：全身換成石頭色、眼睛熄滅、出現裂痕
 *
 * Animations (ANIM_DEFS):
 * - idle (蹲踞), walk (踏步), attack (爪擊), roar (張翼咆哮), fly (飛行), stone (石化), slam (落石俯衝)
 * 面向右邊，腳底在 GROUND_Y = 82
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GargoylePixel = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const WIDTH = 96, HEIGHT = 96, GROUND_Y = 82;

  const STONE = { S0: '#DAD6CC', S1: '#ADA99F', S2: '#827E75', S3: '#57544D' };
  const THEMES = {
    granite: {
      name: '花崗灰', O0: '#15171B',
      G0: '#BCC2CA', G1: '#8D949D', G2: '#636B75', G3: '#3F454D',     // 石皮：亮→暗
      W0: '#7C848E', W1: '#4F5661', W2: '#343941', W3: '#22262C',     // 翼膜、翼骨
      H0: '#56595F', H1: '#2C2F33',                                   // 角
      C0: '#E4E0D6', E1: '#FF4A3A', E0: '#FFC8B8', M0: '#7A1E22', ...STONE,
    },
    obsidian: {
      name: '黑曜紫', O0: '#08070B',
      G0: '#625C76', G1: '#403B4F', G2: '#2B2835', G3: '#19171F',
      W0: '#544B6A', W1: '#30293D', W2: '#1E1A27', W3: '#120F18',
      H0: '#9A78C4', H1: '#5A4180',
      C0: '#D8CCF0', E1: '#C27CFF', E0: '#F2DEFF', M0: '#5A1A48', ...STONE,
    },
    moss: {
      name: '青苔綠', O0: '#141A12',
      G0: '#AEBA9E', G1: '#808E74', G2: '#5B6751', G3: '#3B4535',
      W0: '#707C62', W1: '#4C5842', W2: '#31392A', W3: '#20261B',
      H0: '#62584A', H1: '#3C3428',
      C0: '#E6E8D8', E1: '#92FF6E', E0: '#E2FFD4', M0: '#3E2A1E', ...STONE,
      V0: '#6FA84A', V1: '#4C7E30',                                   // 青苔
    },
  };

  const ANIM_DEFS = [
    { name: 'idle',   label: '蹲踞',     period: (Math.PI * 2) / 1.8, fps: 6 },
    { name: 'walk',   label: '踏步',     period: 0.7,                 fps: 10 },
    { name: 'attack', label: '爪擊',     period: 0.4,                 fps: 12 },
    { name: 'roar',   label: '張翼咆哮', period: 0.6,                 fps: 12 },
    { name: 'fly',    label: '飛行',     period: (Math.PI * 2) / 7,   fps: 12 },
    { name: 'stone',  label: '石化',     period: 1,                   fps: 1 },
    { name: 'slam',   label: '落石俯衝', period: 0.3,                 fps: 12 },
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
    // 石化：把所有顏色換成對應亮度的石頭色
    petrify() {
      const map = { G0: 'S0', G1: 'S1', G2: 'S2', G3: 'S3', W0: 'S1', W1: 'S2', W2: 'S3', W3: 'S3', H0: 'S2', H1: 'S3', C0: 'S0', E1: 'S3', E0: 'S2', M0: 'S3', V0: 'S2', V1: 'S3' };
      for (let i = 0; i < this.data.length; i++) if (map[this.data[i]]) this.data[i] = map[this.data[i]];
    }
  }

  // 蝙蝠翼：肩 → 肘 → 三根指骨，指尖之間是往內凹的扇形翼膜
  // open 0 = 收起貼在背上，1 = 完全展開；lift 往上（+）或往下（-）
  function drawBatWing(t, shX, shY, open, lift, isBack) {
    const memb = isBack ? 'W2' : 'W1', bone = isBack ? 'W3' : 'W2', hi = isBack ? 'W1' : 'W0';
    if (open < .2) {                                                  // 收起：高高的尖翼貼在背後
      t.fillPoly([[shX + 1, shY], [shX - 6, shY - 16], [shX - 9, shY - 18], [shX - 11, shY - 6], [shX - 10, shY + 10], [shX - 4, shY + 14], [shX + 2, shY + 6]], memb);
      t.thickLine(shX, shY, shX - 7, shY - 16, 1.2, bone);
      t.line(shX - 7, shY - 16, shX - 10, shY + 10, bone);
      t.line(shX - 7, shY - 16, shX - 5, shY + 12, bone);
      t.px(shX - 9, shY - 19, 'C0');                                   // 翼爪
      t.line(shX - 1, shY - 1, shX - 6, shY - 14, hi);
      return;
    }
    const s = open, L = lift;
    const elX = shX - 12 * s, elY = shY - 10 * s - L * 6;
    const tips = [
      [shX - 30 * s, shY - 20 * s - L * 14],
      [shX - 34 * s, shY - 4 * s - L * 9],
      [shX - 26 * s, shY + 10 * s - L * 4],
    ];
    // 翼膜：每兩根指骨之間往內凹一點
    const pts = [[shX, shY], [elX, elY], tips[0]];
    for (let i = 0; i < 2; i++) {
      const a = tips[i], b = tips[i + 1];
      pts.push([(a[0] + b[0]) / 2 + 5 * s, (a[1] + b[1]) / 2 + 2]);
      pts.push(b);
    }
    pts.push([shX - 10 * s, shY + 10 * s], [shX - 2, shY + 6]);
    t.fillPoly(pts, memb);
    // 翼骨
    t.thickLine(shX, shY, elX, elY, 1.4, bone);
    for (const [tx, ty] of tips) t.line(elX, elY, tx, ty, bone);
    t.line(shX, shY - 1, elX, elY - 1, hi);
    t.px(elX - 1, elY - 2, 'C0'); t.px(elX - 2, elY - 2, 'C0');      // 翼爪
  }

  function drawLeg(t, hipX, hipY, kneeX, kneeY, footX, footY, isFar) {
    const c1 = isFar ? 'G2' : 'G1', c2 = isFar ? 'G3' : 'G2';
    t.ellipse(hipX, hipY, 6.5, 6, c1);                                  // 粗壯的大腿（蹲著）
    if (!isFar) t.ellipse(hipX + 1, hipY - 2, 4, 3, 'G0');
    t.thickLine(kneeX, kneeY, footX, footY - 2, 2.4, c1);
    t.line(kneeX - 2, kneeY + 1, footX - 2, footY - 2, c2);
    // 三爪的腳
    t.ellipse(footX + 1, footY - 1.5, 4, 2, c1);
    t.hline(footX - 3, footX + 4, footY, c2);
    const cc = isFar ? 'G3' : 'C0';
    t.px(footX + 5, footY, cc); t.px(footX + 6, footY, cc); t.px(footX + 2, footY + 1, cc); t.px(footX - 3, footY + 1, cc);
  }

  function drawArm(t, shX, shY, elX, elY, wrX, wrY, isFar, clawDir) {
    const c1 = isFar ? 'G2' : 'G1', c2 = isFar ? 'G3' : 'G2';
    t.thickLine(shX, shY, elX, elY, 2.7, c1);
    t.thickLine(elX, elY, wrX, wrY, 2.2, c1);
    if (!isFar) t.line(shX + 1, shY - 1, elX + 1, elY - 1, 'G0');
    t.line(elX - 1, elY + 1, wrX - 1, wrY + 1, c2);
    t.ellipse(wrX, wrY, 2.6, 2.4, c1);
    const cc = isFar ? 'G3' : 'C0';
    for (let k = -1; k <= 1; k++) {
      const a = clawDir + k * .4;
      t.line(wrX + Math.cos(a) * 2, wrY + Math.sin(a) * 2, wrX + Math.cos(a) * 5, wrY + Math.sin(a) * 5, cc);
    }
  }

  function renderGargoyleFrame(t, options = {}) {
    const state = options.state || 'idle';
    const theme = options.theme || 'granite';
    const useOutline = options.outline !== undefined ? options.outline : true;
    const pal = THEMES[theme] || THEMES.granite;
    const stone = state === 'stone' || state === 'slam';

    const buf = new PixelBuffer(WIDTH, HEIGHT);
    const body = new PixelBuffer(WIDTH, HEIGHT);

    // 骨架錨點（蹲踞）
    let hipX = 40, hipY = 68;
    let chX = 47, chY = 52;
    let hx = 57, hy = 38;
    let jaw = 0, blink = false;
    let wingOpen = 0, wingLift = 0;
    let tailWave = Math.sin(t * 1.8);
    let nK = [47, 69], nF = [51, GROUND_Y], fK = [43, 69], fF = [45, GROUND_Y];
    let nE = [56, 58], nW = [60, 68], nDir = 1.3;                       // 手撐在前面
    let fE = [52, 58], fW = [55, 68], fDir = 1.4;
    let pedestal = false, speed = 0;

    if (state === 'idle') {
      const period = (Math.PI * 2) / 1.8, ph = (((t % period) + period) % period) / period;
      const br = 0.5 + 0.5 * Math.sin(t * 1.8);
      chY = 52 + br * .8; hy = 38 + br; blink = ph > .88 && ph < .96;
    } else if (state === 'walk') {
      const p = (((t / .7) % 1) + 1) % 1, s = Math.sin(p * Math.PI * 2);
      const hop = Math.abs(s) * 2.5;
      hipY = 67 - hop * .5; chY = 50 - hop; hy = 37 - hop; chX = 48; hx = 58;
      nK = [48 + s * 3, 69 - Math.max(0, s) * 3]; nF = [52 + s * 6, GROUND_Y - Math.max(0, s) * 5];
      fK = [44 - s * 3, 69 - Math.max(0, -s) * 3]; fF = [46 - s * 6, GROUND_Y - Math.max(0, -s) * 5];
      nE = [57 - s * 2, 57]; nW = [62 - s * 4, 65]; fE = [53 + s * 2, 57]; fW = [57 + s * 4, 65];
    } else if (state === 'attack') {
      const p = (((t / .4) % 1) + 1) % 1, k = Math.sin(Math.min(1, p / .45) * Math.PI * .5);
      chX = 49 + k * 2; chY = 50; hx = 60 + k * 2; hy = 36; jaw = 3;
      nE = [58 + k * 6, 46 - k * 3]; nW = [64 + k * 10, 42 + k * 6]; nDir = .8 - k * .9;
      wingOpen = .35; wingLift = .3;
    } else if (state === 'roar') {
      const q = Math.sin(t * 24) * .6;
      chY = 50 + q; hy = 35 + q; hx = 58; jaw = 4;
      wingOpen = 1; wingLift = .6 + Math.sin(t * 10) * .15;
      nE = [56, 54]; nW = [62, 50]; nDir = -.4; fE = [52, 54]; fW = [56, 49]; fDir = -.3;
    } else if (state === 'fly') {
      const f = Math.sin(t * 7), bob = -f * 2.5;
      hipX = 40; hipY = 62 + bob; chX = 48; chY = 48 + bob; hx = 59; hy = 37 + bob;
      wingOpen = 1; wingLift = f;
      nK = [46, 66 + bob]; nF = [44, 76 + bob]; fK = [42, 66 + bob]; fF = [39, 75 + bob];   // 腳懸空收著
      nE = [55, 56 + bob]; nW = [58, 63 + bob]; fE = [51, 56 + bob]; fW = [53, 63 + bob];
      tailWave = Math.sin(t * 5) * 1.3;
    } else if (state === 'stone') {
      pedestal = true; tailWave = 0;
    } else if (state === 'slam') {
      // 抱成一團往下砸
      hipY = 64; chY = 52; hy = 42; hx = 56; chX = 46;
      wingOpen = .55; wingLift = 1;
      nK = [48, 66]; nF = [52, 74]; fK = [44, 66]; fF = [46, 74];
      nE = [54, 56]; nW = [57, 64]; fE = [50, 56]; fW = [53, 64];
      tailWave = 1; speed = 1;
    }

    // =========================================================================
    // 1. 遠側的翅膀、尾巴
    // =========================================================================
    const shX = chX - 6, shY = chY - 8;
    drawBatWing(body, shX + 4, shY - 1, wingOpen, wingLift, true);
    // 細長的尾巴：從臀部往後下方彎，再往上勾，尾端是箭頭形
    const tb = [hipX - 6, hipY + 3], tc = [hipX - 13, hipY + 9 + tailWave], te = [hipX - 19, hipY + 5 - tailWave * 2];
    for (let i = 0; i <= 12; i++) {
      const f = i / 12, u = 1 - f;                                     // 二次貝茲曲線
      const x = u * u * tb[0] + 2 * u * f * tc[0] + f * f * te[0], y = u * u * tb[1] + 2 * u * f * tc[1] + f * f * te[1];
      body.ellipse(x, y, 1.3 - f * .5, 1.3 - f * .5, f < .5 ? 'G2' : 'G1');
    }
    body.fillPoly([[te[0] + 1, te[1]], [te[0] - 3, te[1] - 4], [te[0] - 2, te[1] + 1], [te[0] - 4, te[1] + 3]], 'G3');

    // =========================================================================
    // 2. 遠側的手腳
    // =========================================================================
    drawLeg(body, hipX - 2, hipY, fK[0], fK[1], fF[0], fF[1], true);
    drawArm(body, chX - 2, chY - 4, fE[0], fE[1], fW[0], fW[1], true, fDir);

    // =========================================================================
    // 3. 駝背的身體：背脊骨突、胸前的石板紋
    // =========================================================================
    body.ellipse(hipX + 1, hipY - 3, 8, 7, 'G1');
    body.ellipse(chX, chY, 11, 12, 'G1');
    body.ellipse(chX - 4, chY - 5, 7, 6, 'G0');                        // 受光的背
    body.ellipse(chX + 4, chY + 4, 5.5, 7, 'G2');
    for (let i = 0; i < 3; i++) body.hline(chX + 2, chX + 7, chY + 1 + i * 3, i % 2 ? 'G1' : 'G0');   // 胸前石板
    for (let i = 0; i < 5; i++) {                                      // 背脊骨突
      const bx = chX - 10 + i * 2.6, by = chY - 9 - Math.sin(i / 4 * Math.PI) * 3;
      body.fillPoly([[bx - 1.5, by + 1], [bx - 1, by - 3], [bx + 1.5, by + 1]], 'G2');
    }
    // 石紋斑點
    for (let i = 0; i < 18; i++) {
      const a = Math.sin(i * 12.9898) * 43758.5453, r = a - Math.floor(a);
      const b2 = Math.sin(i * 78.233) * 43758.5453, r2 = b2 - Math.floor(b2);
      body.px(chX - 9 + r * 16, chY - 9 + r2 * 18, 'G2');
    }
    if (theme === 'moss') {                                            // 青苔
      body.ellipse(chX - 5, chY - 8, 4, 2, 'V1'); body.ellipse(chX - 6, chY - 9, 2.5, 1.2, 'V0');
      body.ellipse(hipX - 2, hipY - 6, 3, 1.5, 'V1');
    }

    // =========================================================================
    // 4. 近側的腿
    // =========================================================================
    drawLeg(body, hipX + 3, hipY + 1, nK[0], nK[1], nF[0], nF[1], false);

    // =========================================================================
    // 5. 頭：脖子、頭蓋、下顎、獠牙、尖耳、羊角、魔眼
    // =========================================================================
    body.fillPoly([[chX - 3, chY - 10], [hx - 5, hy + 1], [hx + 3, hy + 4], [chX + 6, chY - 5]], 'G1');
    body.ellipse(hx, hy, 6.5, 5.5, 'G1');
    body.ellipse(hx - 1, hy - 2, 4, 2.5, 'G0');
    // 吻部與下顎
    body.fillPoly([[hx + 3, hy - 2], [hx + 9, hy - 1], [hx + 9, hy + 2], [hx + 3, hy + 3]], 'G1');
    if (jaw > .5) {
      body.fillPoly([[hx + 2, hy + 2], [hx + 9, hy + 2], [hx + 8, hy + 3 + jaw], [hx + 2, hy + 4 + jaw * .6]], 'M0');
      body.fillPoly([[hx + 2, hy + 4 + jaw * .6], [hx + 8, hy + 3 + jaw], [hx + 7, hy + 5 + jaw], [hx + 1, hy + 6 + jaw * .5]], 'G2');
    } else body.fillPoly([[hx + 2, hy + 2], [hx + 9, hy + 2], [hx + 8, hy + 5], [hx + 2, hy + 5]], 'G2');
    body.px(hx + 4, hy + 3, 'C0'); body.px(hx + 7, hy + 3, 'C0');       // 獠牙
    body.px(hx + 4, hy + 4, 'C0');
    body.px(hx + 9, hy - 1, 'G3');                                      // 鼻孔
    // 尖耳
    body.fillPoly([[hx - 4, hy - 1], [hx - 11, hy - 6], [hx - 5, hy - 4]], 'G2');
    // 羊角：往後彎再往前勾
    body.thickLine(hx - 2, hy - 4, hx - 6, hy - 10, 1.6, 'H0');
    body.thickLine(hx - 6, hy - 10, hx - 11, hy - 11, 1.3, 'H0');
    body.thickLine(hx - 11, hy - 11, hx - 12, hy - 7, 1.0, 'H1');
    body.thickLine(hx + 2, hy - 4, hx + 2, hy - 11, 1.4, 'H0');
    body.line(hx + 2, hy - 11, hx, hy - 14, 'H1');
    body.line(hx - 3, hy - 6, hx - 6, hy - 11, 'H1');
    // 眉骨與魔眼
    const ex = hx + 3, ey = hy - 2;
    body.line(ex - 2, ey - 1, ex + 3, ey - 2, 'G3');
    if (!stone) {
      if (blink) body.hline(ex - 1, ex + 1, ey, 'G3');
      else { body.hline(ex - 1, ex + 1, ey, 'E1'); body.px(ex, ey, 'E0'); }
    } else body.hline(ex - 1, ex + 1, ey, 'G3');

    // =========================================================================
    // 6. 近側的手、近側的翅膀（展開時在最前面）
    // =========================================================================
    drawArm(body, chX + 2, chY - 4, nE[0], nE[1], nW[0], nW[1], false, nDir);
    if (wingOpen >= .2) drawBatWing(body, shX, shY, wingOpen * .95, wingLift, false);

    // =========================================================================
    // 7. 石化：底座、換成石頭色、裂痕
    // =========================================================================
    if (pedestal) {
      body.fillPoly([[30, GROUND_Y + 1], [64, GROUND_Y + 1], [62, GROUND_Y - 3], [32, GROUND_Y - 3]], 'G2');
      body.hline(32, 62, GROUND_Y - 3, 'G0');
    }
    if (stone) {
      body.petrify();
      body.line(chX - 2, chY - 6, chX + 1, chY + 2, 'S3'); body.line(chX + 1, chY + 2, chX - 1, chY + 7, 'S3');
      body.line(hx - 2, hy - 3, hx, hy + 1, 'S3'); body.line(hipX, hipY - 4, hipX + 3, hipY + 1, 'S3');
    }

    if (useOutline) body.addOutline('O0');
    buf.composite(body);

    if (speed) {                                                       // 往下砸的速度線
      const s = ((t / .3) % 1 + 1) % 1;
      for (let i = 0; i < 5; i++) buf.line(34 + i * 6, 14 + s * 8 - (i % 2) * 4, 34 + i * 6, 24 + s * 8 - (i % 2) * 4, i % 2 ? 'S0' : 'S1');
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

  return { WIDTH, HEIGHT, GROUND_Y, THEMES, ANIM_DEFS, renderGargoyleFrame, renderToCanvas };
});
