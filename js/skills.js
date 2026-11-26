'use strict';
// =====================================================================
// skills.js — 主動技能（MP、冷卻、施放流程）
// 每個技能分階段：wind 蓄力（給觀眾看清楚是誰要放）→ 動作 → recover 收招
// 技能的數值寫在 species.js 的 active 裡；這裡只有「怎麼放」
// 不碰畫面：特效只是資料（F.vfx），正式比賽才產生，pixel.js 負責畫
// =====================================================================

const MP_MAX = 100, MP_REGEN = 7, MP_ON_HIT = 6, MP_ON_HURT = 8;

const isGuarding = b => !!(b.skill && b.skill.phase === 'guard');
const vfx = (F, v) => { if (F.live) F.vfx.push({ t: 0, ...v }); };

// AI：技能準備好、時機也對，才施放
const SKILL_WHEN = {
  werewolf: (b, t, dx, dy) => b.onGround && Math.abs(dx) > 30 && Math.abs(dx) < 190 && Math.abs(dy) < 40,
  griffin: (b, t, dx, dy) => Math.abs(dx) > 40 && Math.abs(dx) < 320 && Math.abs(dy) < 150,
  dragon: (b, t, dx, dy) => Math.abs(dx) > 30 && Math.abs(dx) < 150 && Math.abs(dy) < 80,
  // 石像鬼（反制）：對手蓄力／突進中、旋風朝自己飛來時石化；危急時也拿來自保
  gargoyle: (b, t, dx, dy, F) => {
    if (F.bodies.some(o => !o.dead && o.fid !== b.fid && o.skill && (o.skill.phase === 'wind' || o.skill.phase === 'dash')
      && Math.abs(o.x - b.x) < 230 && Math.abs(o.y - b.y) < 120)) return true;
    if (F.projs.some(p => p.fid !== b.fid && Math.abs(p.x - b.x) < 150 && sign(b.x - p.x) === p.dir)) return true;
    return b.hp < b.maxHp * 0.45 && Math.abs(dx) < 70 && b.mp >= MP_MAX * 0.9;
  },
};

function trySkill(F, b) {
  const A = b.S.active, when = SKILL_WHEN[b.sp];
  if (!A || !when || b.mini || b.stun > 0 || b.scd > 0 || b.mp < A.mp) return;
  const t = b.target; if (!t || t.dead) return;
  const dx = t.x - b.x, dy = (t.y - t.h / 2) - (b.y - b.h / 2);
  if (!when(b, t, dx, dy, F)) return;
  b.mp -= A.mp; b.scd = A.cd * (b.cdMul || 1);
  b.stone = false; b.resting = false;
  b.skill = { kind: b.sp, phase: 'wind', t: 0, hit: new Set(), dir: sign(dx) || b.face, ty: t.y };
  b.face = b.skill.dir;
  say(F, `✨ ${nameOf(F, b)} 使出「${A.name}」！`, 'skill');
  if (F.live) F.events.push({ type: 'skillname', x: b.x, y: b.y - b.h - 10, name: A.name, sp: b.sp });
  vfx(F, { kind: 'cast', x: b.x, y: b.y, col: A.color, dur: Math.max(.3, A.wind) });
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
  // 龍：火焰吐息 —— 抬頭吸氣 → 往前方扇形噴火（會慢慢轉向目標）→ 收招
  dragon(F, b, s, A, dt) {
    s.noGrav = b.flying;
    b.vx *= 0.85; if (b.flying) b.vy *= 0.85;
    if (s.phase === 'wind') {
      if (s.t >= A.wind) { next(s, 'breath'); s.tick = 0; s.aim = null; }
    } else if (s.phase === 'breath') {
      const mx = b.x + b.face * A.mouth[0], my = b.y + A.mouth[1], t = b.target;
      let want = 0.25;                                                  // 預設稍微往下噴
      if (t && !t.dead) { const ax = (t.x - mx) * b.face, ay = (t.y - t.h / 2) - my; if (ax > 0) want = clamp(Math.atan2(ay, ax), -0.5, 0.8); }
      s.aim = s.aim == null ? want : s.aim + clamp(want - s.aim, -1.6 * dt, 1.6 * dt);
      s.mx = mx; s.my = my; s.face = b.face;
      if ((s.tick -= dt) <= 0) {
        s.tick = A.tick;
        for (const o of F.bodies) {
          if (o.dead || o.fid === b.fid) continue;
          const ox = (o.x - mx) * b.face, oy = (o.y - o.h / 2) - my, d = Math.hypot(ox, oy);
          if (ox < -6 || d > A.range + o.w / 2) continue;
          if (Math.abs(Math.atan2(oy, ox) - s.aim) > A.cone + 10 / Math.max(20, d)) continue;
          hurt(F, o, b.atk * A.power, b.fid, false, false, '火焰');
          o.burn = { t: A.burnT, dps: A.burn, src: b.fid };
        }
      }
      if (s.t >= A.dur) next(s, 'recover');
    } else if (s.t >= 0.3) b.skill = null;
  },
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
        if (!isGuarding(o)) o.bleed = { t: 4, dps: A.bleed, src: b.fid };   // 石化中抓不出血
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
  // 石像鬼：石化護體 → 碎石爆發
  //   guard：石化 1.5 秒（傷害 ×0.2、不會被擊飛），把擋下的傷害記在 s.absorbed
  //   burst：石殼爆開，傷害 = 攻擊 × power ＋ 擋下的傷害 × absorb
  gargoyle(F, b, s, A) {
    if (s.phase === 'wind') {
      b.stone = true; b.flying = false; b.resting = false; s.absorbed = 0;
      vfx(F, { kind: 'shell', x: b.x, y: b.y, h: b.h, dur: 0.3 });
      next(s, 'guard');
    } else if (s.phase === 'guard') {
      b.stone = true; b.vx *= 0.8;
      if (s.t >= A.dur) {
        const R = A.radius, dmg = b.atk * A.power + s.absorbed * A.absorb;
        for (const o of foesIn(F, b, s, o => Math.abs(o.x - b.x) < R && Math.abs(o.y - b.y) < 70)) {
          hurt(F, o, dmg * (1 - Math.abs(o.x - b.x) / (R * 1.6)), b.fid, false, false, '碎石');
          knock(o, sign(o.x - b.x || 1) * (300 + s.absorbed * 4), -340, 0.6);
        }
        say(F, `💥 ${nameOf(F, b)} 碎石爆發！${s.absorbed >= 5 ? `（擋下 ${Math.round(s.absorbed)} 點，反擊加成）` : ''}`, s.absorbed >= 20 ? 'big' : 'say');
        if (F.live) F.events.push({ type: 'skillname', x: b.x, y: b.y - b.h - 10, name: '碎石爆發', sp: b.sp });
        vfx(F, { kind: 'ring', x: b.x, y: b.y, r: R, dur: 0.45 });
        vfx(F, { kind: 'dust', x: b.x, y: b.y, dur: 0.6, seed: F.t });
        vfx(F, { kind: 'shards', x: b.x, y: b.y - b.h / 2, dur: 0.7, seed: F.t, n: 10 + Math.min(20, s.absorbed / 2) });
        F.shake = Math.max(F.shake, 0.25 + Math.min(0.35, s.absorbed / 100));
        b.stone = false;
        next(s, 'burst');
      }
    } else {
      b.vx *= 0.7;
      if (s.t >= 0.3) b.skill = null;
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
