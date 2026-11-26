'use strict';
// =====================================================================
// skills.js — 主動技能（MP、冷卻、施放流程）
// 每個技能分階段：wind 蓄力（給觀眾看清楚是誰要放）→ 動作 → recover 收招
// 技能的數值寫在 species.js 的 active 裡；這裡只有「怎麼放」
// 不碰畫面：特效只是資料（F.vfx），正式比賽才產生，pixel.js 負責畫
// =====================================================================

const MP_MAX = 100, MP_REGEN = 7, MP_ON_HIT = 6, MP_ON_HURT = 8;

const vfx = (F, v) => { if (F.live) F.vfx.push({ t: 0, ...v }); };

// AI：技能準備好、時機也對，才施放
const SKILL_WHEN = {
  werewolf: (b, t, dx, dy) => b.onGround && Math.abs(dx) > 30 && Math.abs(dx) < 190 && Math.abs(dy) < 40,
  griffin: (b, t, dx, dy) => Math.abs(dx) > 40 && Math.abs(dx) < 320 && Math.abs(dy) < 150,
  gargoyle: (b, t, dx, dy) => Math.abs(dx) < 110 && dy > -36 && (b.onGround || b.flying),
};

function trySkill(F, b) {
  const A = b.S.active, when = SKILL_WHEN[b.sp];
  if (!A || !when || b.mini || b.stun > 0 || b.scd > 0 || b.mp < A.mp) return;
  const t = b.target; if (!t || t.dead) return;
  const dx = t.x - b.x, dy = (t.y - t.h / 2) - (b.y - b.h / 2);
  if (!when(b, t, dx, dy)) return;
  b.mp -= A.mp; b.scd = A.cd * (b.cdMul || 1);
  b.stone = false; b.resting = false;
  b.skill = { kind: b.sp, phase: 'wind', t: 0, hit: new Set(), dir: sign(dx) || b.face, ty: t.y };
  b.face = b.skill.dir;
  say(F, `✨ ${nameOf(F, b)} 使出「${A.name}」！`, 'skill');
  if (F.live) F.events.push({ type: 'skillname', x: b.x, y: b.y - b.h - 10, name: A.name, sp: b.sp });
  vfx(F, { kind: 'cast', x: b.x, y: b.y, col: A.color, dur: A.wind });
}

const next = (s, phase) => { s.phase = phase; s.t = 0; };

function updateSkill(F, b, dt) {
  const s = b.skill, A = b.S.active;
  s.t += dt;
  if (b.stun > 0 && s.phase === 'wind') { b.skill = null; return; }  // 蓄力時被打斷
  SKILL_RUN[s.kind](F, b, s, A, dt);
}

// 範圍內的敵人（還沒被這招打過的）
function* foesIn(F, b, s, test) {
  for (const o of F.bodies) {
    if (o.dead || o.fid === b.fid || s.hit.has(o)) continue;
    if (test(o)) { s.hit.add(o); yield o; }
  }
}
function knock(o, vx, vy, stun) {
  if (o.stone) return;
  o.vx = vx / o.S.weight; o.vy = vy; o.stun = Math.max(o.stun, stun); o.onGround = false;
  if (o.flying) { o.flying = false; o.stamina = Math.max(0, o.stamina - 1.5); }
  if (o.skill && o.skill.phase === 'wind') o.skill = null;
}

const SKILL_RUN = {
  // 狼人：撕裂突進 —— 蹲低蓄力 → 水平猛衝，撕裂路上所有敵人
  werewolf(F, b, s, A) {
    if (s.phase === 'wind') {
      b.vx *= 0.7;
      if (s.t >= A.wind) { next(s, 'dash'); b.trail = []; }
    } else if (s.phase === 'dash') {
      b.vx = s.dir * 560;
      if (F.live) b.trail.push({ x: b.x, y: b.y, t: F.t });
      for (const o of foesIn(F, b, s, o => Math.abs(o.x - b.x) < (b.w + o.w) / 2 + 6 && Math.abs((o.y - o.h / 2) - (b.y - b.h / 2)) < (b.h + o.h) / 2)) {
        hurt(F, o, b.atk * A.power * (b.berserk ? 1.5 : 1), b.fid, false, false, A.name);
        o.bleed = { t: 4, dps: A.bleed, src: b.fid };
        knock(o, s.dir * 380, -300, 0.45);
        vfx(F, { kind: 'slash', x: o.x, y: o.y - o.h / 2, dir: s.dir, dur: 0.3 });
        F.shake = Math.max(F.shake, 0.12);
      }
      if (s.t >= 0.32 || b.x <= ARENA.left + b.w / 2 + 1 || b.x >= ARENA.right - b.w / 2 - 1) next(s, 'recover');
    } else {
      b.vx *= 0.8;
      if (s.t >= 0.18) { b.skill = null; b.trail = null; }
    }
  },
  // 獅鷲：旋風 —— 在空中振翅蓄力 → 放出往前推進的龍捲風
  griffin(F, b, s, A) {
    if (s.phase === 'wind') {
      s.noGrav = b.flying; b.vx *= 0.85; if (b.flying) b.vy *= 0.85;
      if (s.t >= A.wind) {
        const gy = groundBelow(b.x + s.dir * 22, Math.max(b.y, s.ty) - 2);
        F.projs.push({ kind: 'gale', x: b.x + s.dir * 22, y: gy, dir: s.dir, t: 0, life: 2.4, fid: b.fid, atk: b.atk * A.power, hit: new Set() });
        next(s, 'recover');
      }
    } else {
      s.noGrav = b.flying;
      if (s.t >= 0.25) b.skill = null;
    }
  },
  // 石像鬼：落石重擊 —— 往上跳 → 化成石頭砸下 → 落地震波
  gargoyle(F, b, s, A) {
    if (s.phase === 'wind') {
      b.vx *= 0.7; s.noGrav = b.flying; if (b.flying) b.vy *= 0.8;
      if (s.t >= A.wind) { b.flying = false; b.vy = -620; b.vx = s.dir * 60; b.onGround = false; s.noGrav = false; next(s, 'rise'); }
    } else if (s.phase === 'rise') {
      if (b.vy >= -40 || s.t > 0.6) { b.stone = true; b.vy = 950; b.vx *= 0.3; next(s, 'slam'); }
    } else if (s.phase === 'slam') {
      b.stone = true; b.vy = Math.max(b.vy, 950);
      if (b.onGround || s.t > 1.6) {
        const R = A.radius;
        for (const o of foesIn(F, b, s, o => Math.abs(o.x - b.x) < R && Math.abs(o.y - b.y) < 50)) {
          const k = 1 - Math.abs(o.x - b.x) / (R * 1.3);
          hurt(F, o, b.atk * A.power * k, b.fid, false, false, A.name);
          knock(o, sign(o.x - b.x || 1) * 420, -420, 0.8);
        }
        vfx(F, { kind: 'ring', x: b.x, y: b.y, r: R, dur: 0.45 });
        vfx(F, { kind: 'dust', x: b.x, y: b.y, dur: 0.6, seed: F.t });
        F.shake = Math.max(F.shake, 0.4);
        next(s, 'recover');
      }
    } else {
      b.vx *= 0.7;
      if (s.t >= 0.35) { b.stone = false; b.skill = null; }
    }
  },
};

// 某個 x 往下最近的落腳處（地板或平台）
function groundBelow(x, y) {
  let gy = ARENA.floor;
  for (const p of ARENA.plats) if (x >= p.x0 && x <= p.x1 && p.y >= y - 1 && p.y < gy) gy = p.y;
  return gy;
}

// 飛行物：旋風
function updateProjs(F, dt) {
  for (const p of F.projs) {
    p.t += dt;
    if (p.kind === 'gale') {
      p.x += p.dir * 210 * dt;
      if (p.x < ARENA.left + 6 || p.x > ARENA.right - 6) p.t = p.life;
      for (const o of F.bodies) {
        if (o.dead || o.fid === p.fid || p.hit.has(o)) continue;
        if (Math.abs(o.x - p.x) < 18 + o.w / 2 && o.y > p.y - 96 && o.y - o.h < p.y + 4) {
          p.hit.add(o);
          hurt(F, o, p.atk, p.fid, false, false, '旋風');
          knock(o, p.dir * 120, -560, 0.75);
        }
      }
    }
  }
  F.projs = F.projs.filter(p => p.t < p.life);
}

if (typeof module !== 'undefined') module.exports = { MP_MAX, trySkill, updateSkill, updateProjs };
