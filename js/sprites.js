'use strict';
// =====================================================================
// sprites.js — 選手的點陣動畫（1 對 1 用的大尺寸：約 30～44 格高）
// 座標：(X, Y) = 腳底中間；dx 往「面向的方向」為正，dy 往上為負
// 每個物種一個 draw(B, b, t) 畫身體；xxxEyes(B, b, t) 在受光邊之後補眼睛（才不會被提亮）
// 姿勢：待機呼吸、跑步、跳躍、攻擊、蓄力（b.skill.phase === 'wind'）、飛行、石化
// =====================================================================

// 繪圖小幫手：把相對座標換成畫面座標，並自動左右翻轉
function rig(B, b) {
  const X = Math.round(b.x), Y = Math.round(b.y), f = b.face || 1;
  const px = dx => X + f * dx;
  return {
    e(dx, dy, rx, ry, c) { B.ell(px(dx), Y + dy, rx, ry, c); },
    // 粗線（膠囊）：沿著折線畫一串圓
    cap(pts, r, c) {
      for (let i = 0; i + 1 < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay)));
        for (let k = 0; k <= n; k++) { const s = k / n; B.ell(px(ax + (bx - ax) * s), Y + ay + (by - ay) * s, r, r, c); }
      }
    },
    poly(pts, c) { B.poly(pts.map(([dx, dy]) => ({ x: px(dx), y: Y + dy })), c); },
    line(x0, y0, x1, y1, c) { B.line(px(x0), Y + y0, px(x1), Y + y1, c, 1); },
    dot(dx, dy, c) { B.set(px(dx), Y + dy, c, 1); },
    on(dx, dy, c) { B.setOn(px(dx), Y + dy, c); },
  };
}

// 共用的姿勢參數（身體和眼睛要用同一組）
function pose(b, t) {
  const fly = !!(b.flying || (b.skill && b.skill.noGrav));
  const run = b.moving && !fly && !b.stone ? Math.sin(t * 14) : 0;
  const idle = !b.moving && !fly && !b.stone;
  const wind = !!(b.skill && b.skill.phase === 'wind');
  return { fly, run, wind, air: !b.onGround && !fly && !b.skill, breathe: idle ? Math.sin(t * 3) * 0.6 : 0 };
}

// ---------------------------------------------------------------------
// 狼人：反關節腿、鬃毛、長吻、蓬鬆尾巴；狂暴時毛色變紅、眼睛發紅
// ---------------------------------------------------------------------
function wolfLift(b, t) { const p = pose(b, t); return (p.wind ? 4 : 0) - (b.moving ? Math.abs(p.run) * 1.5 : p.breathe); }
function wolfLeg(R, ox, hy, sw, col, air) {
  if (air) { R.e(ox + 1, -16 + hy, 3.5, 4, col); R.cap([[ox, -15 + hy], [ox + 5, -11 + hy], [ox + 1, -7 + hy], [ox + 5, -5 + hy]], 2.2, col); return; }
  R.e(ox + 1, -16 + hy, 3.5, 4.5, col);                                 // 大腿
  R.cap([[ox + 1, -14 + hy], [ox + 4 + sw * .5, -9], [ox + sw, -4], [ox + 3 + sw, -1]], 2.1, col);
}
function drawWolf(B, b, t) {
  const R = rig(B, b), p = pose(b, t), bz = b.berserk;
  const fur = bz ? '#93412c' : '#7a5232', dk = bz ? '#5e2418' : '#4f341e', lt = bz ? '#bb6440' : '#a2754a', belly = bz ? '#d08a64' : '#c49a6c', claw = '#efe6d6';
  const hy = wolfLift(b, t), sw = p.air ? 0 : p.run * 5, atk = b.atkT > 0 || p.wind;
  // 尾巴
  R.cap([[-6, -19 + hy], [-11, -21 + hy + p.run], [-15, -26 + hy + p.run]], 2.4, dk);
  R.e(-16, -28 + hy + p.run, 3, 3, fur);
  // 後腿、後手
  wolfLeg(R, -1, hy, -sw, dk, p.air);
  if (!atk) R.cap([[-1, -31 + hy], [-4 - p.run * 2, -24 + hy], [-3 - p.run * 3, -19 + hy]], 1.8, dk);
  else R.cap([[-1, -31 + hy], [-6, -27 + hy], [-9, -24 + hy]], 1.8, dk);
  // 身體
  R.e(0, -26 + hy, 7.5, 9.5, fur);
  R.e(3, -24 + hy, 4.5, 7, belly);
  R.e(-1, -33 + hy, 8.5, 5, dk);                                         // 鬃毛
  R.e(0, -34 + hy, 6, 3.5, fur);
  if (bz) for (let i = 0; i < 4; i++) R.poly([[-6 + i * 3, -36 + hy], [-7 + i * 3, -41 + hy], [-4 + i * 3, -37 + hy]], dk);   // 狂暴：鬃毛豎起
  // 前腿
  wolfLeg(R, 2, hy, sw, fur, p.air);
  // 頭
  const hh = -38 + hy;
  R.poly([[0, hh - 3], [-1.5, hh - 10], [3, hh - 4]], dk);              // 後耳
  R.e(4, hh, 5.5, 4.5, fur);
  R.poly([[7, hh - 2.5], [13.5, hh - 1], [14, hh + 2], [8, hh + 3]], fur);   // 長吻
  R.poly([[8, hh + 2], [14, hh + 2], [12.5, hh + 4], [8, hh + 4.5]], lt);    // 下巴
  R.poly([[3, hh - 4], [5, hh - 10.5], [7.5, hh - 3]], fur);            // 前耳
  R.dot(5, hh - 7, lt); R.dot(5, hh - 6, lt);
  // 前手
  if (atk) {
    const reach = p.wind ? 6 : 15;
    R.cap([[3, -31 + hy], [reach * .5 + 3, -30 + hy], [reach, -31 + hy]], 2.1, fur);
    for (const [a, c] of [[-2, -3], [0, 0], [2, 3]]) R.line(reach + 1, -31 + hy + a, reach + 4, -31 + hy + c, claw);
  } else {
    R.cap([[3, -31 + hy], [6 + p.run * 2, -24 + hy], [8 + p.run * 3, -19 + hy]], 2.1, fur);
    R.dot(9 + p.run * 3, -17 + hy, claw); R.dot(10 + p.run * 3, -18 + hy, claw);
  }
}
function wolfEyes(B, b, t) {
  const R = rig(B, b), hh = -38 + wolfLift(b, t);
  R.dot(6, hh - 1, b.berserk ? '#ff3030' : '#ffd34d'); R.dot(7, hh - 1, b.berserk ? '#ff8060' : '#fff0a0');
  R.dot(14, hh, '#1e140c');                                             // 鼻子
  if (b.berserk || b.atkT > 0) { R.dot(11, hh + 3, '#ffffff'); R.dot(13, hh + 3, '#ffffff'); }   // 獠牙
}

// ---------------------------------------------------------------------
// 獅鷲：鷹頭、白色胸羽、獅子的後半身和尾巴、大翅膀
// ---------------------------------------------------------------------
function griffLift(b, t) { const p = pose(b, t); return -p.breathe + (p.fly ? Math.sin(t * 14 + 1) : 0); }
function featherWing(R, hy, flap, col, edge, s) {
  const bx = 2, by = -20 + hy, tx = -16 * s, ty = by - 18 * flap * s;
  R.poly([[bx + 4, by], [bx - 3, by - 2], [tx - 4, ty - 3], [tx - 10, ty + 3], [tx - 9, ty + 9], [tx - 3, ty + 10], [bx - 7, by + 6]], col);
  for (let i = 0; i < 4; i++) R.line(bx - 2 - i * 2, by + 1 + i, tx - 6 + i * 2, ty + 3 + i * 2, edge);
}
function drawGriffin(B, b, t) {
  const R = rig(B, b), p = pose(b, t);
  const gold = '#c8963e', gdk = '#93692a', glt = '#e2b866', wh = '#f6f1e3', whd = '#d6ccb4', beak = '#f2b33d', talon = '#e8b040', tuft = '#6e4c1c';
  const flap = p.fly ? Math.sin(t * (p.wind ? 30 : 14)) : 0, hy = griffLift(b, t), r = p.run;
  if (p.fly) featherWing(R, hy, flap, gdk, tuft, .9);                   // 後翼
  // 尾巴
  R.cap([[-13, -15 + hy], [-19, -18 + hy + r], [-23, -15 + hy + r]], 1.5, gdk);
  R.e(-24, -14 + hy + r, 2.6, 2.6, tuft);
  // 後腿（獅子）
  if (!p.fly) {
    R.cap([[-10, -11 + hy], [-11 - r * 3, -5], [-10 - r * 4, -1]], 2.3, gdk);
    R.cap([[-5, -11 + hy], [-4 + r * 3, -5], [-5 + r * 4, -1]], 2.3, gold);
  } else R.cap([[-9, -11 + hy], [-16, -9 + hy]], 2, gdk);
  // 身體
  R.e(-3, -14 + hy, 12, 7, gold);
  R.e(-3, -10 + hy, 10, 3.5, glt);
  R.e(6, -16 + hy, 6, 7, wh);                                            // 胸羽
  R.e(7, -12 + hy, 4, 4, whd);
  // 前腳（鷹爪）
  if (!p.fly) {
    R.cap([[2, -10 + hy], [1 - r * 3, -4], [2 - r * 4, -1]], 1.6, '#c89030');
    R.cap([[5, -10 + hy], [6 + r * 3, -4], [7 + r * 4, -1]], 1.6, talon);
    R.dot(9 + r * 4, -1, '#3a2a10');
  } else R.cap([[5, -10 + hy], [2, -6 + hy], [4, -4 + hy]], 1.5, talon);
  // 脖子、頭、嘴
  R.e(9, -20 + hy, 4, 5, wh);
  R.e(12, -24 + hy, 5, 4.5, wh);
  R.poly([[8, -27 + hy], [4, -30 + hy], [9, -28.5 + hy]], whd);          // 頭頂羽
  const open = b.atkT > 0 || p.wind ? 2 : 0;
  R.poly([[15, -27 + hy], [21, -24 + hy], [19, -22 + hy], [15.5, -22.5 + hy]], beak);
  if (open) R.poly([[15.5, -22 + hy], [19, -21 + hy], [16, -19 + hy]], '#d89420');
  R.dot(21, -23 + hy, '#a06810');
  // 前翼／收起的翅膀
  if (p.fly) featherWing(R, hy, flap, glt, gdk, 1);
  else {
    R.poly([[6, -20 + hy], [-7, -23 + hy], [-15, -16 + hy], [-12, -12 + hy], [-2, -12 + hy]], gdk);
    for (let i = 0; i < 3; i++) R.line(-3 - i * 3, -20 + hy + i, -9 - i * 2, -13 + hy, tuft);
    R.line(4, -20 + hy, -7, -22 + hy, glt);
  }
}
function griffEyes(B, b, t) {
  const R = rig(B, b), hy = griffLift(b, t);
  R.dot(13, -25 + hy, '#1c1410'); R.dot(14, -25 + hy, '#f2b33d');
  R.line(11, -27 + hy, 14, -26 + hy, '#b8ae98');                         // 眉骨
}

// ---------------------------------------------------------------------
// 石像鬼：駝背的惡魔、彎角、蝙蝠翼、尖尾巴、石紋；石化時整隻變灰並長出底座
// ---------------------------------------------------------------------
function gargLift(b, t) { const p = pose(b, t); return -p.breathe + (p.wind ? 3 : 0); }
function batWing(R, hy, flap, col, bone, open) {
  const bx = -1, by = -23 + hy;
  if (!open) {                                                          // 收起：貼在背後
    R.poly([[bx + 1, by], [bx - 7, by - 13], [bx - 12, by - 5], [bx - 11, by + 8], [bx - 4, by + 12]], col);
    R.line(bx, by, bx - 7, by - 13, bone); R.line(bx - 7, by - 13, bx - 11, by + 8, bone);
    return;
  }
  const u = flap, ex = bx - 9, ey = by - 9 - u * 8;
  const t1 = [bx - 21, by - 12 - u * 14], t2 = [bx - 23, by - 1 - u * 10], t3 = [bx - 16, by + 7 - u * 5];
  R.poly([[bx, by], [ex, ey], t1, [bx - 18, by - 4 - u * 10], t2, [bx - 14, by + 3 - u * 6], t3, [bx - 4, by + 6]], col);
  R.line(bx, by, ex, ey, bone);
  for (const tp of [t1, t2, t3]) R.line(ex, ey, tp[0], tp[1], bone);
}
function drawGargoyle(B, b, t) {
  const R = rig(B, b), p = pose(b, t), st = b.stone;
  const body = st ? '#a6a39a' : '#6f7884', dk = st ? '#7e7b73' : '#49505b', lt = st ? '#c6c3ba' : '#939ca8';
  const wingC = st ? '#8e8b83' : '#3a404a', wingL = st ? '#9c998f' : '#525a66', horn = st ? '#86837b' : '#2a2e34';
  const hy = gargLift(b, t), flap = p.fly ? Math.sin(t * (p.wind ? 26 : 13)) : 0, r = p.run;
  batWing(R, hy, flap, wingC, dk, p.fly);                               // 後翼（收起時只有這一片）
  // 尾巴
  R.cap([[-6, -8 + hy], [-13, -5], [-17, -9]], 1.6, dk);
  R.poly([[-17, -9], [-22, -12], [-20, -7], [-22, -4]], dk);
  if (st) R.poly([[-11, 0], [11, 0], [10, -3], [-10, -3]], dk);         // 石化底座
  // 後腿
  R.e(-3, -9 + hy, 4.5, 5, dk);
  R.cap([[-4, -6 + hy], [-6 - r * 2, -2]], 2, dk); R.e(-6 - r * 2, -1.5, 3, 1.5, dk);
  // 身體（駝背）
  R.e(0, -17 + hy, 8, 9, body);
  R.e(3, -15 + hy, 4.5, 6, lt);
  for (let i = 0; i < 3; i++) R.line(1, -18 + hy + i * 3, 5, -18 + hy + i * 3, dk);   // 胸前的紋路
  // 前腿
  R.e(3, -8 + hy, 4.5, 5, body);
  R.cap([[3, -6 + hy], [5 + r * 2, -2]], 2, body); R.e(5 + r * 2, -1.5, 3, 1.5, body);
  // 手
  if ((b.atkT > 0 || p.wind) && !st) {
    R.cap([[4, -21 + hy], [10, -20 + hy], [16, -21 + hy]], 2, body);
    for (const a of [-2, 0, 2]) R.line(17, -21 + hy + a, 20, -21 + hy + a * 1.5, lt);
  } else {
    R.cap([[4, -21 + hy], [8, -15 + hy], [9, -10 + hy]], 2, body);
    R.dot(10, -8 + hy, lt); R.dot(8, -8 + hy, lt);
  }
  // 頭、下顎、角、耳
  R.e(5, -27 + hy, 5, 4.5, body);
  R.poly([[6, -25 + hy], [11, -25.5 + hy], [10, -22 + hy], [6, -22.5 + hy]], dk);
  R.dot(8, -23 + hy, lt); R.dot(10, -23 + hy, lt);                       // 獠牙
  R.cap([[3, -30 + hy], [1, -34 + hy], [-2, -36 + hy]], 1.3, horn);
  R.cap([[7, -30 + hy], [8, -34 + hy], [7, -37 + hy]], 1.3, horn);
  R.poly([[1, -28 + hy], [-4, -31 + hy], [2, -30 + hy]], dk);
  if (p.fly) batWing(R, hy, flap * .9, wingL, dk, true);                 // 前翼
  // 石紋斑點、裂痕
  const sd = b.seed || 0;
  for (let i = 0; i < 26; i++) R.on(-8 + hash2(i, sd) * 18, -34 + hash2(i, sd + 1) * 32 + hy, dk);
  if (st) { R.line(-1, -22 + hy, 2, -14 + hy, '#6a675f'); R.line(2, -14 + hy, 0, -9 + hy, '#6a675f'); R.line(5, -29 + hy, 4, -26 + hy, '#6a675f'); }
}
function gargEyes(B, b, t) {
  if (b.stone) return;
  const R = rig(B, b), hy = gargLift(b, t);
  R.dot(6, -28 + hy, '#ff4a3a'); R.dot(8, -28 + hy, '#ff4a3a'); R.dot(7, -28 + hy, '#ffb0a0');
}

// ---------------------------------------------------------------------
// 引擎式點陣圖：直接使用 TestPixelArt 的 96×96 生物引擎（js/art/*.js），每一幀快取起來
// ax, ay：引擎畫布上對應「腳底中間」的點；ayFly：飛行／俯衝時用的對齊點
// state(b)：遊戲狀態 → 引擎的動作名稱；themes：可用的配色（每位選手隨機一種）
// ---------------------------------------------------------------------
const ENGINES = {
  dragon: {
    lib: () => window.DragonPixel, render: (t, o) => window.DragonPixel.renderDragonFrame(t, o),
    ax: 44, ay: 82, ayFly: 68, themes: ['crimson', 'emerald', 'obsidian'],
    state(b) {
      if (b.dead) return 'idle';
      const s = b.skill;
      if (s) return s.phase === 'wind' ? 'inhale' : 'breath';
      if (b.flying || !b.onGround) return 'fly';
      if (b.atkT > 0) return 'attack';
      return b.moving ? 'walk' : 'idle';
    },
  },
  werewolf: {
    lib: () => window.WerewolfPixel, render: (t, o) => window.WerewolfPixel.renderWerewolfFrame(t, o),
    ax: 46, ay: 82, ayFly: 82, themes: ['timber', 'frost', 'shadow'],
    opts: b => (b.berserk ? { berserk: true } : null),                  // 狂暴：鬃毛豎起、紅眼、怒氣
    state(b) {
      if (b.dead) return 'idle';
      const s = b.skill;
      if (s) return s.phase === 'wind' ? 'crouch' : s.phase === 'dash' ? 'lunge' : 'attack';
      if (!b.onGround) return 'jump';
      if (b.atkT > 0) return 'attack';
      return b.moving ? 'run' : 'idle';
    },
  },
  gargoyle: {
    lib: () => window.GargoylePixel, render: (t, o) => window.GargoylePixel.renderGargoyleFrame(t, o),
    ax: 44, ay: 82, ayFly: 80, themes: ['granite', 'obsidian', 'moss'],
    state(b) {
      if (b.dead) return 'idle';
      const s = b.skill;
      if (s) return s.phase === 'burst' ? 'roar' : 'stone';                      // 護體中是石像，爆開時張翼
      if (b.stone) return 'stone';
      if (b.flying || !b.onGround) return 'fly';
      if (b.atkT > 0) return 'attack';
      return b.moving ? 'walk' : 'idle';
    },
  },
  griffin: {
    lib: () => window.GriffinPixel, render: (t, o) => window.GriffinPixel.renderGriffinFrame(t, o),
    ax: 44, ay: 82, ayFly: 80, themes: ['royal', 'snow', 'obsidian'],
    state(b) {
      if (b.dead) return 'idle';
      if (b.skill && b.skill.phase === 'wind') return 'roar';                       // 旋風蓄力：展翼咆哮
      if (b.flying || (b.skill && b.skill.noGrav)) return b.atkT > 0 || b.vy > 160 ? 'dive' : 'fly';
      if (!b.onGround) return 'fly';
      if (b.atkT > 0) return 'roar';
      return b.moving ? 'walk' : 'idle';
    },
  },
};
const _engCache = new Map();
function engineFrame(sp, theme, state, t, extra) {
  const E = ENGINES[sp], def = E.lib().ANIM_DEFS.find(a => a.name === state) || E.lib().ANIM_DEFS[0];
  const n = Math.max(1, Math.round(def.period * def.fps)), fi = ((Math.floor(t * def.fps) % n) + n) % n;
  const key = sp + '|' + theme + '|' + state + '|' + fi + (extra ? '|' + JSON.stringify(extra) : '');
  let fr = _engCache.get(key);
  if (!fr) {
    const { buf, pal } = E.render(fi / def.fps, { state, theme, outline: true, ...(extra || {}) });
    const d = new Uint32Array(buf.w * buf.h);
    for (let k = 0; k < d.length; k++) { const c = buf.data[k] && pal[buf.data[k]]; if (c) d[k] = C(c); }
    fr = { d, w: buf.w, h: buf.h };
    _engCache.set(key, fr);
  }
  return fr;
}
function drawEngine(B, b, t) {
  const E = ENGINES[b.sp], st = E.state(b), fr = engineFrame(b.sp, b.theme || E.themes[0], st, t, E.opts && E.opts(b));
  const X = Math.round(b.x), Y = Math.round(b.y), f = b.face || 1, ay = st === 'fly' || st === 'dive' || st === 'slam' ? E.ayFly : E.ay;
  for (let y = 0; y < fr.h; y++) for (let x = 0; x < fr.w; x++) { const c = fr.d[y * fr.w + x]; if (c) B.set(X + f * (x - E.ax), Y + y - ay, c, 1); }
}
const isEngine = sp => !!(ENGINES[sp] && ENGINES[sp].lib());

const SPRITES = {
  werewolf: drawWolf, werewolfEyes: wolfEyes,
  griffin: drawGriffin, griffinEyes: griffEyes,                         // 舊的程式畫法（引擎沒載入時才用）
  gargoyle: drawGargoyle, gargoyleEyes: gargEyes,
  // 還沒畫的物種：先用圓餅代替
  generic(B, b) { const X = Math.round(b.x), Y = Math.round(b.y); B.ell(X, Y - b.h / 2, b.w / 2, b.h / 2, '#8888aa'); },
};
