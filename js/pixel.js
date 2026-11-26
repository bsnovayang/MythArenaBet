'use strict';
// =====================================================================
// pixel.js — 像素畫面（PixBuf 複製自 TestAquarium 的 pixel.js）
// 畫在 640×360 的格子上，再整數倍放大到螢幕
// =====================================================================

const _pc = {};
function C(h) {
  let v = _pc[h]; if (v !== undefined) return v;
  const r = parseInt(h.slice(1, 3), 16), g = parseInt(h.slice(3, 5), 16), b = parseInt(h.slice(5, 7), 16);
  return (_pc[h] = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0);
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16);
const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
function mixU(a, b, t) {
  const r = (a & 255) + ((b & 255) - (a & 255)) * t, g = ((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t, bl = ((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t;
  return ((255 << 24) | (Math.round(bl) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0;
}
const hash2 = (x, y, s = 0) => { const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); };

class PixBuf {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint32Array(w * h); this.tag = new Uint8Array(w * h); this.resetBox(); }
  resetBox() { this.x0 = this.w; this.y0 = this.h; this.x1 = -1; this.y1 = -1; }
  set(x, y, c, tag = 0) {
    x = Math.floor(x + .5); y = Math.floor(y + .5);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x; this.d[i] = typeof c === 'string' ? C(c) : c; this.tag[i] = tag;
    if (x < this.x0) this.x0 = x; if (x > this.x1) this.x1 = x; if (y < this.y0) this.y0 = y; if (y > this.y1) this.y1 = y;
  }
  poly(pts, c, tag = 1) {
    if (!pts || pts.length < 3) return;
    let ya = Infinity, yb = -Infinity; for (const p of pts) { if (p.y < ya) ya = p.y; if (p.y > yb) yb = p.y; }
    const col = typeof c === 'string' ? C(c) : c;
    for (let y = Math.max(0, Math.floor(ya)); y <= Math.min(this.h - 1, Math.ceil(yb)); y++) {
      const xs = [], yc = y + .5;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const a = pts[i], b = pts[j];
        if ((a.y <= yc && b.y > yc) || (b.y <= yc && a.y > yc)) xs.push(a.x + (yc - a.y) / (b.y - a.y) * (b.x - a.x));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const xa = Math.max(0, Math.ceil(xs[k] - .5)), xb = Math.min(this.w - 1, Math.floor(xs[k + 1] - .5));
        for (let x = xa; x <= xb; x++) this.set(x, y, col, tag);
      }
    }
  }
  line(x0, y0, x1, y1, c, tag = 0) {                                   // Bresenham
    x0 = Math.floor(x0 + .5); y0 = Math.floor(y0 + .5); x1 = Math.floor(x1 + .5); y1 = Math.floor(y1 + .5);
    const col = typeof c === 'string' ? C(c) : c;
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let err = dx + dy, n = 0;
    for (;;) {
      this.set(x0, y0, col, tag);
      if (x0 === x1 && y0 === y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; }
      if (++n > 2000) break;
    }
  }
  ell(cx, cy, rx, ry, c, tag = 1) {
    const col = typeof c === 'string' ? C(c) : c;
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + .5 - cx) / rx, dy = (y + .5 - cy) / ry; if (dx * dx + dy * dy <= 1) this.set(x, y, col, tag);
    }
  }
  rect(x, y, w, h, c, tag = 1) { const col = typeof c === 'string' ? C(c) : c; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, col, tag); }
  setOn(x, y, c, onTags = [1]) { x = Math.floor(x + .5); y = Math.floor(y + .5); if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; const i = y * this.w + x; if (onTags.includes(this.tag[i])) this.d[i] = typeof c === 'string' ? C(c) : c; }
  // 外框：身體（tag 1）外圍加一圈
  outline(col) {
    if (this.x1 < 0) return;
    const co = C(col), w = this.w;
    const xa = Math.max(0, this.x0 - 1), xb = Math.min(w - 1, this.x1 + 1), ya = Math.max(0, this.y0 - 1), yb = Math.min(this.h - 1, this.y1 + 1);
    const body = (x, y) => x >= 0 && y >= 0 && x < w && y < this.h && this.tag[y * w + x] === 1;
    const marks = [];
    for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
      const i = y * w + x; if (this.d[i]) continue;
      if (body(x, y + 1) || body(x, y - 1) || body(x - 1, y) || body(x + 1, y)) marks.push(i);
    }
    for (const i of marks) { this.d[i] = co; this.tag[i] = 2; }
    this.x0 = xa; this.x1 = xb; this.y0 = ya; this.y1 = yb;
  }
  // 內側受光邊：上緣往內一格變亮、下緣變暗
  rim(lightK = .28, darkK = .22) {
    if (this.x1 < 0) return;
    const w = this.w, ch = [];
    const isIn = (x, y) => x >= 0 && y >= 0 && x < w && y < this.h && this.tag[y * w + x] === 1;
    for (let y = this.y0; y <= this.y1; y++) for (let x = this.x0; x <= this.x1; x++) {
      if (!isIn(x, y)) continue; const i = y * w + x;
      if (!isIn(x, y - 1)) ch.push(i, mixU(this.d[i], 0xffffffff, lightK));
      else if (!isIn(x, y + 1)) ch.push(i, mixU(this.d[i], 0xff201018, darkK));
    }
    for (let k = 0; k < ch.length; k += 2) this.d[ch[k]] = ch[k + 1];
  }
  map(fn) { if (this.x1 < 0) return; for (let y = this.y0; y <= this.y1; y++) for (let x = this.x0, i = y * this.w + x; x <= this.x1; x++, i++) if (this.d[i]) this.d[i] = fn(this.d[i]); }
  blitTo(dst) {
    if (this.x1 < 0) return;
    const w = this.w;
    for (let y = this.y0; y <= this.y1; y++) for (let x = this.x0, i = y * w + this.x0; x <= this.x1; x++, i++)
      if (this.d[i]) { dst.d[i] = this.d[i]; this.d[i] = 0; this.tag[i] = 0; }
    this.resetBox();
  }
}
const PXB = new PixBuf(PXW, PXH);                                     // 主畫面
const SPR = new PixBuf(PXW, PXH);                                     // 精靈暫存：先畫一隻、加外框，再貼上主畫面

// ---------------------------------------------------------------------
// 背景（靜態，只畫一次）：看台、觀眾、石牆、地板、平台
// ---------------------------------------------------------------------
let BACK = null, CROWD = [];
function buildBack() {
  const B = new PixBuf(PXW, PXH);
  const RAIL = 76;
  // 天空／屋頂陰影
  for (let y = 0; y < RAIL; y++) for (let x = 0; x < PXW; x++) {
    const v = y / RAIL;
    B.d[y * PXW + x] = mixU(C('#1b1424'), C('#3a2a3c'), v + (bayer(x, y) - .5) * .12);
  }
  // 看台的階梯
  for (const ty of [28, 44, 60]) for (let x = 0; x < PXW; x++) { B.d[ty * PXW + x] = C('#52404e'); B.d[(ty + 1) * PXW + x] = C('#2a1f2c'); }
  // 觀眾（每幀才畫，因為會跳）
  CROWD = [];
  const shirts = ['#c0392b', '#2e86c1', '#d4ac0d', '#7d3c98', '#17a589', '#ca6f1e', '#cfcfcf', '#5d6d7e'];
  const skins = ['#f0c8a0', '#c89870', '#8d5a3b', '#9fcf7a', '#a0a8c8'];
  for (const ty of [28, 44, 60]) for (let x = 6; x < PXW - 4; x += 5 + Math.floor(hash2(x, ty) * 3)) {
    if (hash2(x, ty, 2) < .12) continue;
    CROWD.push({ x, y: ty, shirt: C(pick(shirts)), skin: C(pick(skins)), ph: Math.random() * 6.28, hype: Math.random() });
  }
  // 圍欄
  for (let x = 0; x < PXW; x++) { B.d[RAIL * PXW + x] = C('#b49a72'); B.d[(RAIL + 1) * PXW + x] = C('#8a7050'); B.d[(RAIL + 2) * PXW + x] = C('#3a2c22'); }
  // 競技場的石牆
  for (let y = RAIL + 3; y < ARENA.floor; y++) for (let x = 0; x < PXW; x++) {
    const row = Math.floor((y - RAIL - 3) / 9), off = (row & 1) * 11, bx = (x + off) % 22, by = (y - RAIL - 3) % 9;
    const dark = (y - RAIL) / (ARENA.floor - RAIL);
    let c = mixU(C('#4a3c48'), C('#2c2430'), dark * .7 + hash2(Math.floor((x + off) / 22), row) * .25);
    if (bx === 0 || by === 0) c = C('#211a24');
    B.d[y * PXW + x] = c;
  }
  // 兩側柱子
  for (const [x0, x1] of [[0, ARENA.left], [ARENA.right, PXW]]) for (let y = RAIL + 3; y < ARENA.floor; y++) for (let x = x0; x < x1; x++) {
    const t = (x - x0) / (x1 - x0);
    B.d[y * PXW + x] = mixU(C('#7a6a5e'), C('#4a3e36'), Math.abs(t - .4) * 1.6 + (bayer(x, y) - .5) * .15);
  }
  // 掛旗
  for (const fx of [120, 320, 520]) {
    const cols = ['#8e2b2b', '#2b4a8e', '#8e2b2b'];
    B.poly([{ x: fx - 14, y: RAIL + 4 }, { x: fx + 14, y: RAIL + 4 }, { x: fx + 14, y: RAIL + 40 }, { x: fx, y: RAIL + 32 }, { x: fx - 14, y: RAIL + 40 }], cols[[120, 320, 520].indexOf(fx)], 0);
    B.line(fx - 14, RAIL + 4, fx + 14, RAIL + 4, '#d4b04a');
    B.ell(fx, RAIL + 18, 5, 5, '#d4b04a', 0); B.ell(fx, RAIL + 18, 3, 3, cols[[120, 320, 520].indexOf(fx)], 0);
  }
  // 地板
  for (let y = ARENA.floor; y < PXH; y++) for (let x = 0; x < PXW; x++) {
    const by = y - ARENA.floor, bx = (x + (Math.floor(by / 8) & 1) * 8) % 16;
    let c = mixU(C('#6b5644'), C('#3e3028'), by / 30 + hash2(Math.floor(x / 16), Math.floor(by / 8)) * .2);
    if (by === 0) c = C('#a48a6a'); else if (by === 1) c = C('#7e6650'); else if (bx === 0 || by % 8 === 0) c = C('#33281f');
    B.d[y * PXW + x] = c;
  }
  // 平台：石板＋下方支架的影子
  for (const p of ARENA.plats) {
    for (let x = p.x0; x <= p.x1; x++) {
      B.set(x, p.y, '#c8b08c'); B.set(x, p.y + 1, '#a08868');
      for (let y = p.y + 2; y < p.y + 6; y++) B.set(x, y, (x - p.x0) % 14 === 0 ? '#3a2e24' : mixU(C('#7c6650'), C('#54443a'), (y - p.y - 2) / 4));
      B.set(x, p.y + 6, '#2a2018');
    }
    for (const sx of [p.x0 + 8, p.x1 - 8]) for (let y = p.y + 7; y < p.y + 12; y++) B.set(sx, y, '#3a2e24'), B.set(sx + 1, y, '#2a2018');
  }
  BACK = B.d.slice();
}

// 選手的點陣動畫在 sprites.js

let F_NOW = null;

// ---------------------------------------------------------------------
// 技能特效（behind = 畫在選手後面的部分）
// ---------------------------------------------------------------------
function drawSkillFx(F, t, behind) {
  const R = (a, s) => hash2(a, s, 7);
  for (const v of F.vfx) {
    const k = v.t / v.dur;
    if (v.kind === 'cast' && behind) {                                 // 腳下的光圈＋往上飄的光點
      const r = 6 + k * 22;
      for (let i = 0; i < 28; i++) { const a = i / 28 * 6.283; PXB.set(v.x + Math.cos(a) * r, v.y - 1 + Math.sin(a) * r * .3, i % 2 ? v.col : '#ffffff'); }
      for (let i = 0; i < 12; i++) PXB.set(v.x - 16 + R(i, 1) * 32, v.y - 4 - k * (16 + R(i, 2) * 28), v.col);
    } else if (v.kind === 'slash' && !behind) {                        // 三道爪痕
      const len = 10 + k * 14, cx = Math.round(v.x), cy = Math.round(v.y);
      for (let i = -1; i <= 1; i++) {
        const c = k < .5 ? '#ffffff' : '#ff6a4a';
        PXB.line(cx - v.dir * len * .5 + i * 4, cy - len * .6 + i, cx + v.dir * len * .5 + i * 4, cy + len * .6 + i, c);
      }
    } else if (v.kind === 'ring' && !behind) {                         // 震波
      const rx = v.r * (.25 + k * .9), ry = 4 + k * 9;
      for (let i = 0; i < 110; i++) { const a = i / 110 * 6.283, s = Math.sin(a); if (s > .2) continue; PXB.set(v.x + Math.cos(a) * rx, v.y + s * ry, k < .5 ? '#fff4d8' : '#c8b898'); }
      if (k < .3) for (let i = -2; i <= 2; i++) PXB.line(v.x + i * 6, v.y, v.x + i * 9, v.y + 3 + Math.abs(i), '#3a2e24');   // 地面裂痕
    } else if (v.kind === 'shell' && !behind) {                        // 石化：石屑往身上收攏
      for (let i = 0; i < 18; i++) {
        const a = R(i, 3) * 6.283, r = (1 - k) * 26 + 4;
        PXB.set(v.x + Math.cos(a) * r, v.y - v.h / 2 + Math.sin(a) * r * .9, i % 2 ? '#d8d0b8' : '#8a8478');
      }
    } else if (v.kind === 'shards' && !behind) {                       // 碎石爆發：石塊往外飛
      for (let i = 0; i < v.n; i++) {
        const a = R(i, v.seed) * 6.283, sp = 70 + R(i, v.seed + 3) * 120, tt = v.t;
        const x = v.x + Math.cos(a) * sp * tt, y = v.y + Math.sin(a) * sp * tt * .8 + 180 * tt * tt;
        const c = i % 3 ? '#b8b2a6' : '#7e786e';
        PXB.set(x, y, c); PXB.set(x + 1, y, c); if (i % 2) PXB.set(x, y + 1, c);
      }
    } else if (v.kind === 'dust' && !behind) {                         // 塵土往外噴
      for (let i = 0; i < 26; i++) {
        const dir = R(i, v.seed) < .5 ? -1 : 1, sp = 40 + R(i, v.seed + 1) * 110, up = 60 + R(i, v.seed + 2) * 110, tt = v.t;
        const x = v.x + dir * sp * tt, y = v.y - up * tt + 160 * tt * tt;
        if (y <= v.y) PXB.set(x, y, i % 3 ? '#a89880' : '#d8ccb0');
      }
    }
  }
  if (behind) return;
  // 火焰吐息：吸氣時火星往嘴裡收，噴火時是一道往前擴散的火焰
  for (const b of F.bodies) {
    const s = b.skill; if (!s || s.kind !== 'dragon' || b.dead) continue;
    const A = b.S.active;
    if (s.phase === 'wind') {
      const mx = b.x + b.face * A.mouth[0], my = b.y + A.mouth[1];
      for (let i = 0; i < 14; i++) {
        const k = ((t * 2.2 + R(i, 5)) % 1), a = R(i, 6) * 6.283, r = (1 - k) * 34;
        PXB.set(mx + Math.cos(a) * r, my + Math.sin(a) * r, k > .7 ? '#fff4b0' : '#ffb020');
      }
    } else if (s.phase === 'breath' && s.mx != null) {
      for (let i = 0; i < 90; i++) {
        const d = ((t * 300 + i * 37) % A.range) + 2, sp = (R(i, 9) - .5) * 2 * A.cone * Math.min(1, d / 40);
        const a = s.aim + sp, x = s.mx + s.face * Math.cos(a) * d, y = s.my + Math.sin(a) * d - (d / A.range) * 6;
        const k = d / A.range, c = k < .2 ? '#fff4b0' : k < .5 ? '#ffd040' : k < .8 ? '#ff8a20' : '#d2401a';
        PXB.set(x, y, c); if (k < .6) PXB.set(x + 1, y, c); if (k < .35) PXB.set(x, y + 1, c);
        if (k > .85 && i % 3 === 0) PXB.set(x, y - 3, '#6a5a52');               // 末端的煙
      }
    }
  }
  for (const p of F.projs) if (p.kind === 'gale') {                    // 旋風柱
    const fade = p.t > p.life - .3 ? (p.life - p.t) / .3 : 1, H = 92 * Math.min(1, p.t * 4) * fade;
    for (let h = 0; h < H; h += 1.5) {
      const w = 4 + h * .2, a = t * 16 - h * .22;
      PXB.set(p.x + Math.cos(a) * w, p.y - h, h % 3 < 1.5 ? '#f0faff' : '#9fd0ef');
      PXB.set(p.x + Math.cos(a + 3.14) * w * .7, p.y - h, '#cfe8f8');
    }
    for (let i = 0; i < 6; i++) { const a = t * 9 + i, r = 10 + (i % 3) * 4; PXB.set(p.x + Math.cos(a) * r, p.y - 3 - (i * 7 + t * 40) % 40, '#8a7a60'); }   // 捲起的碎石
  }
}

function drawBody(b, t, teamCol) {
  const eng = isEngine(b.sp);                                          // 引擎式：自帶明暗和外框
  const draw = eng ? drawEngine : SPRITES[b.sp] || SPRITES.generic;
  if (b.dead) {
    if (b.deadT > 1.6 || (b.deadT > .8 && Math.floor(b.deadT * 10) % 2)) return;
    draw(SPR, b, 0);
    SPR.map(c => mixU(c, C('#555060'), .65));
    SPR.outline('#1a1418'); SPR.blitTo(PXB); return;
  }
  const sk = b.skill, A = b.S.active;
  // 突進的殘影：往前的幾個位置畫成代表色的影子
  if (b.trail && F_NOW) for (let i = 0; i < b.trail.length; i += 3) {
    const p = b.trail[i], age = F_NOW.t - p.t; if (age > .22) continue;
    const ghost = { ...b, x: p.x, y: p.y, hurtT: 0 };
    draw(SPR, ghost, b.anim);
    const tc = C(teamCol), k = .45 + age * 2;
    SPR.map(c => mixU(tc, C('#1a1218'), k));
    SPR.blitTo(PXB);
  }
  // 蓄力：蹲低、動作加快；石像鬼砸下時拉出速度線
  let body = b, at = b.anim;
  if (sk && sk.phase === 'wind') { body = { ...b, y: b.y + (b.sp === 'werewolf' ? 2 : 0), atkT: b.sp === 'werewolf' ? 1 : 0 }; at = b.anim * 2.5; }
  draw(SPR, body, at);
  if (!eng) { SPR.rim(); if (SPRITES[b.sp + 'Eyes']) SPRITES[b.sp + 'Eyes'](SPR, body, at); }
  if (b.hurtT > 0) SPR.map(isGuarding(b) ? c => mixU(c, 0xffffffff, .35) : () => C('#ffffff'));   // 石化護體被打只微微發亮
  // 施放技能時外框發出技能的顏色（蓄力時閃爍）
  const glow = sk && A && (sk.phase !== 'wind' || Math.floor(t * 16) % 2);
  if (glow) SPR.outline(A.color); else if (!eng) SPR.outline('#120c10');
  SPR.blitTo(PXB);
  if (sk && sk.phase === 'slam') for (let i = 0; i < 5; i++) {
    const lx = Math.round(b.x) - 10 + i * 5, ly = Math.round(b.y - b.h) - 4;
    PXB.line(lx, ly - 4 - (i % 2) * 7, lx, ly - 20 - (i % 3) * 6, i % 2 ? '#f0e6c8' : '#9a9488');
  }
  // 燒傷：身上冒小火苗
  if (b.burn) for (let i = 0; i < 7; i++) {
    const k = ((t * 3 + hash2(i, b.seed)) % 1), fx = b.x - b.w / 2 + hash2(i, b.seed + 1) * b.w, fy = b.y - b.h * (.2 + hash2(i, b.seed + 2) * .7) - k * 10;
    PXB.set(fx, fy, k < .4 ? '#fff0a0' : k < .7 ? '#ff9a20' : '#d2401a');
  }
  // 頭上的血條和代表色
  if (b.mini) return;
  const X = Math.round(b.x), top = Math.round(b.y - b.h) - 9;
  const w = 24, hpw = Math.max(0, Math.round(w * b.hp / b.maxHp));
  for (let i = -1; i <= w; i++) { PXB.set(X - w / 2 + i, top - 1, '#120c10'); PXB.set(X - w / 2 + i, top + 2, '#120c10'); }
  PXB.set(X - w / 2 - 1, top, '#120c10'); PXB.set(X - w / 2 - 1, top + 1, '#120c10'); PXB.set(X + w / 2, top, '#120c10'); PXB.set(X + w / 2, top + 1, '#120c10');
  for (let i = 0; i < w; i++) { const c = i < hpw ? teamCol : '#3a2a2a'; PXB.set(X - w / 2 + i, top, c); PXB.set(X - w / 2 + i, top + 1, i < hpw ? mixU(C(teamCol), 0xff000000, .3) : C('#2a1e1e')); }
  // MP（紫）：滿到可以放技能時變亮
  if (A) { const mw = Math.round(w * b.mp / MP_MAX), ready = b.mp >= A.mp && b.scd <= 0; for (let i = 0; i < w; i++) PXB.set(X - w / 2 + i, top + 3, i < mw ? (ready ? '#d0a0ff' : '#7a4ad0') : '#241a2c'); }
  // 飛行體力（小藍條）
  if (b.S.fly) { const sw = Math.round(w * b.stamina / b.S.fly); for (let i = 0; i < sw; i++) PXB.set(X - w / 2 + i, top + 4, b.resting ? '#7a8aa0' : '#6ad0ff'); }
  // 代表色的小三角形
  PXB.set(X, top - 2, teamCol); PXB.set(X - 1, top - 3, teamCol); PXB.set(X, top - 3, teamCol); PXB.set(X + 1, top - 3, teamCol);
}

// ---------------------------------------------------------------------
// 一幀
// ---------------------------------------------------------------------
function renderPixels(F, t, opts) {
  if (!BACK) buildBack();
  PXB.d.set(BACK);
  // 觀眾：比賽中熱度高會跳
  const hype = opts.hype || 0;
  for (const p of CROWD) {
    const jump = hype > p.hype ? Math.max(0, Math.round(Math.sin(t * 9 + p.ph) * 2)) : (Math.sin(t * 1.5 + p.ph) > .97 ? 1 : 0);
    const y = p.y - 1 - jump;
    PXB.d[(y - 4) * PXW + p.x] = p.skin; PXB.d[(y - 4) * PXW + p.x + 1] = p.skin; PXB.d[(y - 3) * PXW + p.x] = p.skin; PXB.d[(y - 3) * PXW + p.x + 1] = p.skin;
    for (let dy = -2; dy <= 0; dy++) for (let dx = -1; dx <= 2; dx++) PXB.d[(y + dy) * PXW + p.x + dx] = p.shirt;
    if (jump && hype > p.hype + .3) { PXB.d[(y - 6) * PXW + p.x - 1] = p.skin; PXB.d[(y - 6) * PXW + p.x + 2] = p.skin; }   // 舉手
  }
  // 火把
  for (const tx of [60, 580]) {
    const ty = 150; PXB.rect(tx - 1, ty, 3, 8, '#5a3a20', 0);
    for (let i = 0; i < 9; i++) {
      const fx = tx + Math.round(Math.sin(t * 13 + i) * 1.5), fy = ty - 1 - i;
      const w = Math.max(0, 2 - Math.floor(i / 3)), c = i < 3 ? '#ffe28a' : i < 6 ? '#ff9a2a' : '#d04a1a';
      for (let dx = -w; dx <= w; dx++) if (hash2(i, dx, Math.floor(t * 12)) > .15) PXB.set(fx + dx, fy, c);
    }
  }
  if (!F) return;
  // 藥水
  for (const it of F.items) {
    const x = Math.round(it.x), y = Math.round(it.y) - 1 - (Math.sin(t * 4 + it.x) > 0 ? 1 : 0);
    if (it.t < 3 && Math.floor(t * 8) % 2) continue;
    SPR.rect(x - 2, y - 4, 5, 4, '#e0405a'); SPR.rect(x - 1, y - 6, 3, 2, '#c8d0dc'); SPR.set(x - 1, y - 3, '#ffb0c0', 1);
    SPR.outline('#120c10'); SPR.blitTo(PXB);
  }
  // 毒孢子雲
  for (const c of F.clouds) for (let i = 0; i < 40; i++) {
    const a = i * 2.4 + t * .8, r = c.r * Math.sqrt((i + 1) / 40);
    PXB.set(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r * .6, i % 3 ? '#9ad04a' : '#c8f080');
  }
  F_NOW = F;
  drawSkillFx(F, t, true);
  const order = F.bodies.slice().sort((a, b) => (a.dead ? 0 : 1) - (b.dead ? 0 : 1));
  for (const b of order) drawBody(b, t, opts.colors[b.fid] || '#ffffff');
  drawSkillFx(F, t, false);
  // 岩漿（畫在選手前面）
  if (F.lavaY < PXH) {
    for (let x = 0; x < PXW; x++) {
      const surf = F.lavaY + Math.sin(x * .09 + t * 2.6) * 1.5 + Math.sin(x * .023 - t * 1.1) * 1.2;
      const s0 = Math.max(0, Math.floor(surf));
      for (let y = Math.max(0, s0 - 10); y < s0; y++) { const i = y * PXW + x, k = (1 - (s0 - y) / 10) * .35; PXB.d[i] = mixU(PXB.d[i], C('#ff7a2a'), k); }
      for (let y = s0; y < PXH; y++) {
        const d = y - surf + (bayer(x, y) - .5) * 2.5 + Math.sin(x * .3 + y * .2 + t * 3) * 1.2;
        PXB.d[y * PXW + x] = C(d < 1.5 ? '#ffe9a0' : d < 4 ? '#ffb238' : d < 10 ? '#f2601e' : '#b8301a');
      }
    }
  }
}
