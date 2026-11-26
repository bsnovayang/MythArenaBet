/**
 * Fantasy Griffin (獅鷲獸) — 96x96 Pure JavaScript Pixel-Art Engine
 * Fuses a giant golden eagle forebody (hooked beak, ear-tufts, feathered ruff,
 * scaled talons, huge fingered primary wings) with a majestic lion hindquarters
 * (muscular haunches, padded paws, sinuous tufted tail).
 *
 * Variants (THEMES):
 * - royal    (皇家金獅鷲: snow-white eagle head/ruff, golden-bronze wings, tawny lion body)
 * - snow     (霜羽雪獅鷲: arctic white & silver-ice plumage, sapphire eyes)
 * - obsidian (暗影黑獅鷲: charcoal-violet plumage, glowing amber eyes, bronze talons)
 *
 * Render styles:
 * - outline: true  (寫實色相外框線)
 * - outline: false (無外框奇幻光影 — luminous rim lighting & painterly planes)
 *
 * Animations (ANIM_DEFS):
 * - idle (王者佇立), walk (四足巡步), roar (展翼咆哮), fly (巨翼飛翔), dive (俯衝獵襲)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GriffinPixel = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const WIDTH = 96;
  const HEIGHT = 96;
  const GROUND_Y = 82;

  const THEMES = {
    royal: {
      name: '皇家金獅鷲',
      O0: '#241815', // Deep warm umber outline
      R0: '#FFF4C2', // Warm sunlit rim light (for lineless mode)
      // Eagle head & neck ruff (snowy white -> warm cream)
      H0: '#FFFFFF',
      H1: '#F5EDE0',
      H2: '#D9C7B0',
      H3: '#A89178',
      // Hooked raptor beak & scaled eagle talons (burnished gold)
      K0: '#FFE066',
      K1: '#F0AE2B',
      K2: '#B57018',
      // Claws & eye details
      C0: '#1A161C',
      E1: '#FFD93D', // Fierce golden eye
      // Tawny lion hindquarters & belly
      L0: '#F2C57C',
      L1: '#D99B4E',
      L2: '#B06E2C',
      L3: '#7A461B',
      // Giant bronze-chestnut eagle wings
      W0: '#E3B06B',
      W1: '#B87639',
      W2: '#874D22',
      W3: '#4D2814',
      // Tail tuft
      T0: '#5C3118',
      T1: '#381B0E',
      // Dive wind & roar accents
      S0: '#E8F7FF',
      M0: '#C94747', // Open beak mouth interior
    },
    snow: {
      name: '霜羽雪獅鷲',
      O0: '#1D2940',
      R0: '#C4F7FF',
      H0: '#FFFFFF',
      H1: '#ECF5FC',
      H2: '#C2D9EB',
      H3: '#8EAAC4',
      K0: '#D4EEFF',
      K1: '#8EC5E8',
      K2: '#5589B0',
      C0: '#182233',
      E1: '#5CE6FF', // Icy sapphire predator eye
      L0: '#F7FBFF',
      L1: '#D6E4F2',
      L2: '#A5BCD4',
      L3: '#718BA8',
      W0: '#FFFFFF',
      W1: '#C5DCF0',
      W2: '#8AA9C9',
      W3: '#547294',
      T0: '#6886A8',
      T1: '#3F5878',
      S0: '#D9FAFF',
      M0: '#A84A69',
    },
    obsidian: {
      name: '暗影黑獅鷲',
      O0: '#0E0B14',
      R0: '#C88AFF',
      H0: '#6E5E85',
      H1: '#493D5C',
      H2: '#312840',
      H3: '#1D1726',
      K0: '#FFD066',
      K1: '#D98B2B',
      K2: '#8F4E14',
      C0: '#0A080E',
      E1: '#FF9E2B', // Glowing amber-fire eye
      L0: '#5A4D6E',
      L1: '#3E344F',
      L2: '#282136',
      L3: '#171221',
      W0: '#8C62B0',
      W1: '#593C75',
      W2: '#36234A',
      W3: '#1C1129',
      T0: '#4F2B6B',
      T1: '#231233',
      S0: '#D4A8FF',
      M0: '#B83354',
    },
  };

  const ANIM_DEFS = [
    { name: 'idle', label: '王者佇立', period: (Math.PI * 2) / 2.2, fps: 6 },
    { name: 'walk', label: '四足巡步', period: 1.2,                 fps: 10 },
    { name: 'roar', label: '展翼咆哮', period: 1.5,                 fps: 10 },
    { name: 'fly',  label: '巨翼飛翔', period: (Math.PI * 2) / 8.5, fps: 12 },
    { name: 'dive', label: '俯衝獵襲', period: 0.6,                 fps: 12 },
  ];

  class PixelBuffer {
    constructor(w, h) {
      this.w = w;
      this.h = h;
      this.data = new Array(w * h).fill(null);
    }

    px(x, y, c) {
      x = Math.round(x);
      y = Math.round(y);
      if (x < 0 || x >= this.w || y < 0 || y >= this.h) return;
      this.data[y * this.w + x] = c;
    }

    hline(x1, x2, y, c) {
      y = Math.round(y);
      const a = Math.round(Math.min(x1, x2));
      const b = Math.round(Math.max(x1, x2));
      for (let x = a; x <= b; x++) this.px(x, y, c);
    }

    line(x0, y0, x1, y1, c) {
      x0 = Math.round(x0); y0 = Math.round(y0);
      x1 = Math.round(x1); y1 = Math.round(y1);
      const dx = Math.abs(x1 - x0);
      const dy = Math.abs(y1 - y0);
      const sx = x0 < x1 ? 1 : -1;
      const sy = y0 < y1 ? 1 : -1;
      let err = dx - dy;
      while (true) {
        this.px(x0, y0, c);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 > -dy) { err -= dy; x0 += sx; }
        if (e2 < dx) { err += dx; y0 += sy; }
      }
    }

    thickLine(x0, y0, x1, y1, r, c) {
      const steps = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        this.ellipse(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, r, r, c);
      }
    }

    ellipse(cx, cy, rx, ry, c) {
      for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) {
        for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
          const nx = (x - cx) / rx;
          const ny = (y - cy) / ry;
          if (nx * nx + ny * ny <= 1.0) this.px(x, y, c);
        }
      }
    }

    fillPoly(points, c) {
      if (!points.length) return;
      let minY = Infinity, maxY = -Infinity;
      for (const p of points) {
        if (p[1] < minY) minY = p[1];
        if (p[1] > maxY) maxY = p[1];
      }
      minY = Math.max(0, Math.floor(minY));
      maxY = Math.min(this.h - 1, Math.ceil(maxY));
      for (let y = minY; y <= maxY; y++) {
        const nodes = [];
        let j = points.length - 1;
        for (let i = 0; i < points.length; i++) {
          const yi = points[i][1], yj = points[j][1];
          const xi = points[i][0], xj = points[j][0];
          if ((yi <= y + 0.5 && yj > y + 0.5) || (yj <= y + 0.5 && yi > y + 0.5)) {
            nodes.push(xi + ((y + 0.5 - yi) / (yj - yi)) * (xj - xi));
          }
          j = i;
        }
        nodes.sort((a, b) => a - b);
        for (let i = 0; i < nodes.length - 1; i += 2) {
          const xStart = Math.max(0, Math.ceil(nodes[i] - 0.5));
          const xEnd = Math.min(this.w - 1, Math.floor(nodes[i + 1] - 0.5));
          for (let x = xStart; x <= xEnd; x++) this.px(x, y, c);
        }
      }
    }

    addOutline(col = 'O0') {
      const copy = this.data.slice();
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let y = 0; y < this.h; y++) {
        for (let x = 0; x < this.w; x++) {
          if (copy[y * this.w + x] !== null) continue;
          for (const [dx, dy] of dirs) {
            const nx = x + dx, ny = y + dy;
            if (nx >= 0 && nx < this.w && ny >= 0 && ny < this.h) {
              if (copy[ny * this.w + nx] !== null) {
                this.data[y * this.w + x] = col;
                break;
              }
            }
          }
        }
      }
    }

    composite(other) {
      for (let i = 0; i < other.data.length; i++) {
        if (other.data[i] !== null) this.data[i] = other.data[i];
      }
    }
  }

  // Helper: draw a spread feathered eagle wing with distinct fingered primary pinions!
  function drawSpreadWing(target, shX, shY, wristX, wristY, tipX, tipY, isBack, isLineless) {
    const colBase = isBack ? 'W2' : 'W1';
    const colHi   = isBack ? 'W1' : 'W0';
    const colShd  = isBack ? 'W3' : 'W2';
    const colTip  = 'W3';

    // Trailing covert edge point
    const elbowX = shX - 10;
    const elbowY = shY + (tipY < shY ? 4 : -2);

    // Main wing membrane & covert mass
    target.fillPoly([
      [shX, shY],
      [wristX, wristY],
      [tipX, tipY],
      [(tipX + elbowX) * 0.5, (tipY + elbowY) * 0.5 + 3],
      [elbowX, elbowY],
    ], colBase);

    // Leading edge covert highlight
    target.thickLine(shX, shY - 1, wristX, wristY, 1.5, colHi);
    target.line(wristX, wristY, tipX, tipY, isLineless ? 'R0' : colHi);

    // Layered secondary covert scallop band
    const midX = (shX + tipX) * 0.5;
    const midY = (shY + tipY) * 0.5;
    target.line(shX - 3, shY + 2, midX, midY + 2, colShd);

    // 4 distinct splayed primary flight feather pinions at wingtip!
    for (let f = 0; f < 4; f++) {
      const frac = f / 3;
      const fx0 = wristX + (elbowX - wristX) * (0.25 + frac * 0.55);
      const fy0 = wristY + (elbowY - wristY) * (0.25 + frac * 0.55);
      const fx1 = tipX - f * 4.2;
      const fy1 = tipY + f * (tipY < shY ? 3.8 : -3.2);
      target.thickLine(fx0, fy0, fx1, fy1, 1.25, colBase);
      target.line(fx1 + (fx0 - fx1) * 0.35, fy1 + (fy0 - fy1) * 0.35, fx1, fy1, colTip);
    }
  }

  // Helper: draw scaled golden eagle foreleg + curved black talons
  function drawEagleLeg(target, shX, shY, kneeX, kneeY, footX, footY, isFar, isAirborne = false) {
    // Muscular feathered eagle thigh + knee cuff
    target.thickLine(shX, shY, kneeX, kneeY, 2.7, isFar ? 'H2' : 'H1');
    // Sturdy scaled golden tarsus
    target.thickLine(kneeX, kneeY, footX, footY, 1.55, isFar ? 'K2' : 'K1');
    if (!isFar) target.line(kneeX, kneeY, footX, footY - 1, 'K0');

    // Raptor talons (3 front toes + rear hallux + curved black claws)
    if (isAirborne) {
      target.line(footX, footY, footX + 4, footY + 2, isFar ? 'K2' : 'K1');
      target.line(footX, footY, footX + 2, footY + 4, isFar ? 'K2' : 'K1');
      target.px(footX + 5, footY + 3, 'C0');
      target.px(footX + 2, footY + 5, 'C0');
      target.px(footX - 2, footY + 2, 'C0');
    } else {
      target.hline(footX - 3, footX + 5, footY, isFar ? 'K2' : 'K1');
      target.hline(footX - 2, footX + 4, footY - 1, isFar ? 'K2' : 'K1');
      target.px(footX + 6, footY, 'C0');
      target.px(footX + 6, footY + 1, 'C0');
      target.px(footX + 3, footY + 1, 'C0');
      target.px(footX - 4, footY + 1, 'C0');
    }
  }

  // Helper: draw muscular tawny lion hind leg + padded paw
  function drawLionLeg(target, hipX, hipY, hockX, hockY, pawX, pawY, isFar) {
    const colMain = isFar ? 'L2' : 'L1';
    const colShd  = isFar ? 'L3' : 'L2';
    // Muscular lion haunch & hock
    target.thickLine(hipX, hipY, hockX, hockY, 2.7, colMain);
    target.thickLine(hockX, hockY, pawX, pawY, 1.7, colMain);
    target.line(hipX - 1, hipY, hockX - 1, hockY, colShd);
    // Padded lion paw
    target.ellipse(pawX + 1.5, pawY - 0.5, 3.2, 1.8, colMain);
    target.hline(pawX - 1, pawX + 4, pawY + 0.5, colShd);
    if (!isFar) target.px(pawX + 3, pawY - 1, 'L0');
  }

  /**
   * Render one 96x96 frame of the Griffin (facing RIGHT by default, feet at GROUND_Y = 82).
   * @param {number} t - Time in seconds
   * @param {Object} options
   * @param {'idle'|'walk'|'roar'|'fly'|'dive'} options.state
   * @param {'royal'|'snow'|'obsidian'} options.theme
   * @param {boolean} options.outline - true = realistic colored outline, false = lineless painterly
   */
  function renderGriffinFrame(t, options = {}) {
    const state = options.state || 'idle';
    const theme = options.theme || 'royal';
    const useOutline = options.outline !== undefined ? options.outline : true;
    const pal = THEMES[theme] || THEMES.royal;

    const buf = new PixelBuffer(WIDTH, HEIGHT);
    const body = new PixelBuffer(WIDTH, HEIGHT);

    // Core anatomical anchors
    let chestX = 54, chestY = 51;
    let hipX = 33, hipY = 55;
    let hx = 64, hy = 34;
    let beakOpen = 0;
    let headPitch = 0; // negative = tilted up, positive = tilted down
    let blink = false;
    let wingMode = 'folded'; // 'folded' | 'spread' | 'flap' | 'dive'
    let wingFlap = 0;
    let tailWave = Math.sin(t * 2.4);

    // 4-leg foot anchors (Front Eagle talons + Rear Lion paws)
    let flX = 50, flY = GROUND_Y, flKx = 51, flKy = 68;
    let frX = 58, frY = GROUND_Y, frKx = 58, frKy = 68;
    let rlX = 27, rlY = GROUND_Y, rlHx = 25, rlHy = 68;
    let rrX = 35, rrY = GROUND_Y, rrHx = 32, rrHy = 68;
    let airborne = false;

    if (state === 'idle') {
      const period = (Math.PI * 2) / 2.2;
      const phase = (((t % period) + period) % period) / period;
      const br = 0.5 + 0.5 * Math.sin(t * 2.2);
      chestY = 51 + br * 0.8;
      hy = 34 + br * 1.1;
      blink = phase > 0.85 && phase < 0.94;
    } else if (state === 'walk') {
      // Proper forward-stepping diagonal quadruped prowl (NO moonwalk!)
      // Lifted foot moves FORWARD (+x); planted foot sweeps BACKWARD (-x)
      const p = (((t / 1.2) % 1) + 1) % 1;
      const bob = Math.sin(p * Math.PI * 4) * 1.1;
      chestY = 51 + bob;
      hipY = 55 - bob * 0.6;
      hx = 65;
      hy = 35 + bob * 0.8;

      function quadFoot(phaseOff, baseX, stride, liftH, isRear) {
        const ph = (p + phaseOff) % 1;
        const lift = Math.max(0, Math.sin(ph * Math.PI * 2));
        // Forward when lifted (0..0.5: -cos goes -1 -> +1), backward when planted (0.5..1: +1 -> -1)
        const swingX = -Math.cos(ph * Math.PI * 2) * stride;
        const fx = baseX + swingX;
        const fy = GROUND_Y - lift * liftH;
        const jx = baseX + swingX * 0.45 + (isRear ? -3.5 : 1.5);
        const jy = (isRear ? 68 : 66) - lift * (liftH * 0.55);
        return { fx, fy, jx, jy };
      }

      // Diagonal pairs: Front-Right & Rear-Left move together (0.0); Front-Left & Rear-Right (0.5)
      const fr = quadFoot(0.0, 57, 6.0, 4.5, false);
      const rl = quadFoot(0.05, 29, 6.0, 4.0, true);
      const fl = quadFoot(0.5, 52, 6.0, 4.5, false);
      const rr = quadFoot(0.55, 34, 6.0, 4.0, true);

      frX = fr.fx; frY = fr.fy; frKx = fr.jx; frKy = fr.jy;
      flX = fl.fx; flY = fl.fy; flKx = fl.jx; flKy = fl.jy;
      rlX = rl.fx; rlY = rl.fy; rlHx = rl.jx; rlHy = rl.jy;
      rrX = rr.fx; rrY = rr.fy; rrHx = rr.jx; rrHy = rr.jy;
    } else if (state === 'roar') {
      // Majestic rearing wing-spread cry!
      const p = (((t / 1.5) % 1) + 1) % 1;
      const surge = p < 0.25
        ? Math.sin((p / 0.25) * Math.PI * 0.5)
        : (p < 0.78 ? 1.0 + Math.sin((p - 0.25) * Math.PI * 8) * 0.06 : Math.cos(((p - 0.78) / 0.22) * Math.PI * 0.5));
      chestX = 52;
      chestY = 51 - surge * 6.0;
      hipX = 32;
      hipY = 57;
      hx = 61;
      hy = 34 - surge * 9.0;
      headPitch = -surge * 4.8; // tilts head skyward to shriek!
      beakOpen = surge * 3.8;
      wingMode = 'spread';
      wingFlap = surge;
      // Front right talon lifts proudly in challenge!
      frX = 63; frY = GROUND_Y - surge * 10; frKx = 60; frKy = 62 - surge * 5;
      flX = 52; flY = GROUND_Y;
      tailWave = Math.sin(t * 7.0) * 1.4;
    } else if (state === 'fly') {
      airborne = true;
      wingMode = 'flap';
      wingFlap = Math.sin(t * 8.5);
      const bob = -wingFlap * 3.2;
      chestX = 55;
      chestY = 48 + bob;
      hipX = 34;
      hipY = 51 + bob;
      hx = 71;
      hy = 41 + bob;
      // Eagle talons tucked neatly forward under chest; lion hind legs stretched trailing back!
      flX = 56; flY = 62 + bob; flKx = 52; flKy = 56 + bob;
      frX = 62; frY = 63 + bob; frKx = 58; frKy = 57 + bob;
      rlX = 16; rlY = 58 + bob; rlHx = 25; rlHy = 56 + bob;
      rrX = 19; rrY = 61 + bob; rrHx = 28; rrHy = 58 + bob;
    } else if (state === 'dive') {
      airborne = true;
      wingMode = 'dive';
      const vib = Math.sin(t * 28) * 0.7;
      chestX = 56;
      chestY = 54 + vib;
      hipX = 36;
      hipY = 42 + vib;
      hx = 71;
      hy = 61 + vib;
      headPitch = 3.5;
      beakOpen = 1.6;
      // Outstretched strike talons forward & down!
      flX = 64; flY = 74 + vib; flKx = 56; flKy = 65 + vib;
      frX = 72; frY = 76 + vib; frKx = 63; frKy = 66 + vib;
      // Hind legs tucked tight behind
      rlX = 22; rlY = 39 + vib; rlHx = 29; rlHy = 43 + vib;
      rrX = 25; rrY = 43 + vib; rrHx = 31; rrHy = 46 + vib;
      // Wind speed-lines streaming diagonally upward-left
      const sp = ((t / 0.6) % 1 + 1) % 1;
      buf.line(84 - sp * 20, 74 - sp * 12, 72 - sp * 20, 66 - sp * 12, 'S0');
      buf.line(42 - sp * 18, 22 - sp * 10, 30 - sp * 18, 15 - sp * 10, 'S0');
      buf.line(78 - sp * 16, 40 - sp * 8, 68 - sp * 16, 34 - sp * 8, 'S0');
    }

    // =========================================================================
    // 1. FAR-SIDE WING (drawn behind torso on roar, fly & dive)
    // =========================================================================
    const shX = chestX - 5;
    const shY = chestY - 6;
    if (wingMode === 'spread') {
      drawSpreadWing(body, shX + 3, shY - 1, shX + 12, shY - 22 * wingFlap - 4, shX - 2, Math.max(5, shY - 34 * wingFlap - 6), true, !useOutline);
    } else if (wingMode === 'flap' && wingFlap > -0.3) {
      const lift = Math.max(0, wingFlap) * 32 + 6;
      drawSpreadWing(body, shX + 3, shY - 1, shX + 8, Math.max(7, shY - lift * 0.7), shX - 10, Math.max(4, shY - lift), true, !useOutline);
    } else if (wingMode === 'dive') {
      // Swept-back falcon dive far wing
      drawSpreadWing(body, shX + 2, shY - 2, shX - 10, shY - 18, shX - 26, shY - 26, true, !useOutline);
    }

    // =========================================================================
    // 2. SINUOUS TUFTED LION TAIL (S-curve waving gracefully behind haunches)
    // =========================================================================
    const tailBaseX = hipX - 8;
    const tailBaseY = hipY - 2;
    const tailMidX = tailBaseX - 10;
    const tailMidY = tailBaseY - 4 + tailWave * 4.5;
    const tailTipX = Math.max(5, tailBaseX - 18);
    const tailTipY = tailBaseY - 9 - tailWave * 5.0;
    body.thickLine(tailBaseX, tailBaseY, tailMidX, tailMidY, 1.3, 'L2');
    body.thickLine(tailMidX, tailMidY, tailTipX, tailTipY, 1.1, 'L1');
    // Fluffy dark lion tail tuft
    body.ellipse(tailTipX - 2, tailTipY - 1, 3.6, 2.5, 'T0');
    body.px(tailTipX - 4, tailTipY - 1, 'T1');
    body.px(tailTipX - 2, tailTipY + 1, 'T1');

    // =========================================================================
    // 3. FAR-SIDE LEGS (Far Lion Hind Leg + Far Eagle Foreleg)
    // =========================================================================
    drawLionLeg(body, hipX - 2, hipY + 3, rlHx, rlHy, rlX, rlY, true);
    drawEagleLeg(body, chestX - 2, chestY + 5, flKx, flKy, flX, flY, true, airborne);

    // =========================================================================
    // 4. LION HINDQUARTERS & FEATHERED EAGLE CHEST TORSO
    // =========================================================================
    // Lion muscular haunch & waist
    body.ellipse(hipX, hipY, 10.5, 8.2, 'L1');
    body.ellipse(hipX - 2, hipY - 3, 7.5, 4.5, 'L0'); // sunlit upper flank
    body.fillPoly([
      [hipX - 2, hipY - 7],
      [chestX - 2, chestY - 9],
      [chestX - 2, chestY + 8],
      [hipX + 1, hipY + 7],
    ], 'L1');
    // Lower lion belly shadow
    body.line(hipX - 2, hipY + 7, chestX - 6, chestY + 7, 'L3');
    body.line(hipX - 1, hipY + 6, chestX - 5, chestY + 6, 'L2');

    // Proud feathered eagle chest & shoulder mantle (overlapping lion midriff with scalloped feathers!)
    body.ellipse(chestX, chestY, 10.5, 9.5, 'H1');
    body.ellipse(chestX + 2, chestY - 2, 7.5, 6.5, 'H0');
    body.ellipse(chestX - 2, chestY + 4, 7.2, 4.8, 'H2');
    // Scalloped feather border blending eagle ruff into tawny lion torso
    for (let fy = chestY - 6; fy <= chestY + 6; fy += 3) {
      body.px(chestX - 10, fy, 'H1');
      body.px(chestX - 11, fy + 1, 'H2');
    }

    // =========================================================================
    // 5. NEAR-SIDE LEGS (Near Lion Hind Leg + Near Eagle Foreleg)
    // =========================================================================
    drawLionLeg(body, hipX + 3, hipY + 3, rrHx, rrHy, rrX, rrY, false);
    drawEagleLeg(body, chestX + 3, chestY + 5, frKx, frKy, frX, frY, false, airborne || state === 'roar');

    // =========================================================================
    // 6. EAGLE NECK RUFF, HEAD, TUFTED EARS, HOOKED BEAK & PREDATOR EYE
    // =========================================================================
    // Thick feathered eagle neck
    body.fillPoly([
      [chestX - 5, chestY - 6],
      [hx - 6, hy + 2],
      [hx + 4, hy + 3],
      [chestX + 8, chestY - 3],
    ], 'H1');
    body.line(hx + 3, hy + 4, chestX + 7, chestY - 2, 'H0');
    body.line(hx - 5, hy + 3, chestX - 4, chestY - 5, 'H2');
    // Layered nape hackle feathers
    body.line(hx - 6, hy + 3, hx - 9, hy + 6, 'H2');
    body.line(hx - 5, hy + 6, hx - 8, hy + 9, 'H1');

    // Eagle head dome
    body.ellipse(hx, hy, 6.2, 5.2, 'H1');
    body.ellipse(hx + 1, hy - 1.5, 4.5, 2.8, 'H0');
    if (!useOutline) body.line(hx - 3, hy - 5, hx + 2, hy - 5, 'R0');

    // Signature Griffin swept eagle ear-tufts (立耳羽冠 — iconic Griffin silhouette!)
    body.fillPoly([
      [hx - 3, hy - 3],
      [hx - 10, hy - 8],
      [hx - 6, hy - 1],
    ], 'H1');
    body.line(hx - 3, hy - 4, hx - 10, hy - 8, 'H0');
    body.line(hx - 4, hy - 2, hx - 9, hy - 4, 'H2');

    // Fierce hooked golden raptor beak (opens during 'roar' & 'dive'!)
    const bBaseX = hx + 5;
    const bBaseY = hy - 1 + headPitch * 0.3;
    const bTipX = bBaseX + 8;
    const bTipY = bBaseY + 2 + headPitch * 0.7;

    if (beakOpen > 0.5) {
      // Open screaming mouth interior + lower mandible
      body.fillPoly([
        [bBaseX - 1, bBaseY + 1],
        [bBaseX + 6, bBaseY + 2 + beakOpen],
        [bBaseX - 1, bBaseY + 3 + beakOpen * 0.6],
      ], 'M0');
      body.line(bBaseX, bBaseY + 3 + beakOpen * 0.5, bBaseX + 6, bBaseY + 2 + beakOpen, 'K2');
    }
    // Upper hooked eagle beak
    body.fillPoly([
      [bBaseX - 1, bBaseY - 2],
      [bBaseX + 5, bBaseY - 1.5 + headPitch * 0.4],
      [bTipX, bTipY + 2], // sharp downward raptor hook!
      [bBaseX + 4, bBaseY + 1.5 + headPitch * 0.4],
      [bBaseX - 1, bBaseY + 1.5],
    ], 'K1');
    body.line(bBaseX, bBaseY - 1.5, bBaseX + 5, bBaseY - 1 + headPitch * 0.4, 'K0');
    body.px(bTipX, bTipY + 2, 'K2');

    // Fierce predator eye with stern raptor brow ridge
    const ex = hx + 2;
    const ey = hy - 1;
    if (blink) {
      body.hline(ex - 1, ex + 1, ey, 'H3');
    } else {
      body.hline(ex - 1, ex + 1, ey - 1, 'E1');
      body.hline(ex - 1, ex + 1, ey, 'E1');
      body.px(ex, ey, 'C0'); // sharp fierce pupil
      body.px(ex - 1, ey - 1, 'H0'); // crisp eye catchlight
      // Heavy stern raptor brow ridge above eye!
      body.line(ex - 2, ey - 2, ex + 2, ey - 1, 'H3');
    }

    // =========================================================================
    // 7. FOREGROUND GIANT EAGLE WING (folded on land, sweeping wide in roar/fly/dive)
    // =========================================================================
    if (wingMode === 'folded') {
      // Majestic folded bronze-gold wing resting smoothly across lion back!
      const wTopY = chestY - 7;
      body.fillPoly([
        [shX + 4, wTopY + 1],
        [shX - 4, wTopY - 2],
        [hipX - 11, hipY - 4],
        [hipX - 14, hipY + 3],
        [hipX + 4, hipY + 3],
        [shX + 6, chestY + 2],
      ], 'W1');
      // Wing covert highlight crest & layered feather rows
      body.line(shX + 2, wTopY, shX - 5, wTopY - 1, useOutline ? 'W0' : 'R0');
      body.line(shX - 4, wTopY - 1, hipX - 10, hipY - 3, 'W0');
      body.line(shX + 1, chestY - 3, hipX - 11, hipY - 1, 'W2');
      body.line(shX, chestY, hipX - 12, hipY + 1, 'W2');
      // Dark primary flight feather tips
      body.line(hipX - 11, hipY - 2, hipX - 14, hipY + 2, 'W3');
      body.line(hipX - 8, hipY + 1, hipX - 13, hipY + 3, 'W3');
    } else if (wingMode === 'spread') {
      drawSpreadWing(body, shX, shY, shX - 14, shY - 20 * wingFlap - 4, shX - 30, Math.max(6, shY - 30 * wingFlap - 4), false, !useOutline);
    } else if (wingMode === 'flap') {
      const spanY = -wingFlap * 33;
      const tipY = Math.max(5, Math.min(HEIGHT - 7, shY + spanY));
      const wristY = Math.max(8, Math.min(HEIGHT - 12, shY + spanY * 0.65));
      drawSpreadWing(body, shX, shY, shX - 10, wristY, shX - 28, tipY, false, !useOutline);
    } else if (wingMode === 'dive') {
      // Tucked aerodynamic dive wing sweeping sharply up-left!
      drawSpreadWing(body, shX - 1, shY, shX - 18, shY - 16, shX - 34, shY - 22, false, !useOutline);
    }

    if (useOutline) body.addOutline('O0');
    buf.composite(body);
    return { buf, pal };
  }

  function renderToCanvas(ctx, buf, pal, scale = 1, offsetX = 0, offsetY = 0) {
    ctx.imageSmoothingEnabled = false;
    for (let y = 0; y < buf.h; y++) {
      for (let x = 0; x < buf.w; x++) {
        const key = buf.data[y * buf.w + x];
        if (!key) continue;
        const hex = pal[key];
        if (!hex) continue;
        ctx.fillStyle = hex;
        ctx.fillRect(offsetX + x * scale, offsetY + y * scale, scale, scale);
      }
    }
  }

  return {
    WIDTH,
    HEIGHT,
    GROUND_Y,
    THEMES,
    ANIM_DEFS,
    renderGriffinFrame,
    renderToCanvas,
  };
});
