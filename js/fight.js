'use strict';
// =====================================================================
// fight.js — 大亂鬥模擬（不碰畫面，正式比賽和算賠率共用同一套）
// 座標：x 往右、y 往下；身體的 (x, y) 是「腳底中間」
// 比賽內的所有亂數都走 F.rng → 同一個種子會跑出同一場比賽
// =====================================================================

const ARENA = {
  left: 20, right: 620, ceil: 24, floor: 330, grav: 1100,
  // 單向平台：可以從下面跳上去、按住往下會穿過去
  // 上下層的平台在水平方向有重疊，選手站在下層平台的重疊處往上跳就能上去
  // 1 對 1 的大體型版本：兩層，間距大
  plats: [
    { x0: 50, x1: 250, y: 240 }, { x0: 390, x1: 590, y: 240 },   // 第一層（左右）
    { x0: 190, x1: 450, y: 150 },                                 // 第二層（中間）
  ],
  lavaStart: 25, lavaEarly: 10,   // 岩漿幾秒開始升（提早放岩漿 → 12 秒）
  lavaRate: 6, lavaTop: 60,       // 每秒升幾格、最高到哪
  lavaDps: 30,                    // 泡在岩漿裡每秒扣血
  suddenAt: 100, suddenDps: 8,    // 驟死：100 秒後所有人每秒扣血
  maxTime: 150,
  potionEvery: 11, potionHeal: 25,
};
const SPAWNS = [
  { x: 110, y: 330 }, { x: 530, y: 330 }, { x: 130, y: 240 }, { x: 510, y: 240 }, { x: 320, y: 150 }, { x: 320, y: 330 },
];

// entries：[{ fid, sp, name, hp, atk, spd }]（已經算好傷勢、狀態、BUFF）
// opts：{ seed, live, lavaStart, house: { fid, t }, ref: { fid } }
function createFight(entries, opts = {}) {
  const F = {
    t: 0, rng: mulberry32(opts.seed ?? newSeed()), live: !!opts.live,
    bodies: [], items: [], clouds: [], out: [], events: [], names: {}, kills: {},
    lavaStart: opts.lavaStart ?? ARENA.lavaStart, lavaOn: false, lavaY: PXH + 6,
    itemT: 7, sched: [], over: false, winner: null, sudden: false,
    projs: [], vfx: [], shake: 0,                                   // 技能的飛行物、特效（特效只在正式比賽產生）
  };
  entries.forEach((e, i) => {
    F.names[e.fid] = e.name; F.kills[e.fid] = 0;
    const s = SPAWNS[i % SPAWNS.length];
    F.bodies.push(makeBody(F, e, s.x, s.y, false));
  });
  if (opts.house) F.sched.push({ t: opts.house.t, kind: 'house', fid: opts.house.fid });
  if (opts.ref) {
    F.sched.push({ t: 6 + F.rng() * 8, kind: 'ref', fid: opts.ref.fid });
    F.sched.push({ t: 18 + F.rng() * 10, kind: 'ref', fid: opts.ref.fid });
  }
  return F;
}

function makeBody(F, e, x, y, mini) {
  const b = makeBody0(F, e, x, y, mini);
  if (e.mp0 != null && !mini) b.mp = e.mp0;                        // 介入：偷灌 MP／下藥
  return b;
}
function makeBody0(F, e, x, y, mini) {
  const S = SPECIES[e.sp], k = mini ? 0.6 : 1;
  return {
    fid: e.fid, sp: e.sp, theme: e.theme, S, mini, x, y, vx: 0, vy: 0, face: x < 320 ? 1 : -1,
    w: S.w * k, h: S.h * k,
    maxHp: e.hp * (mini ? 0.22 : 1), hp: e.hp * (mini ? 0.22 : 1),
    atk: e.atk * (mini ? 0.5 : 1), spd: e.spd * (mini ? 1.25 : 1),
    cd: 0.3 + F.rng() * 0.6, stun: e.stun0 || 0, stamina: S.fly, flying: false, resting: false, stone: false, berserk: false,
    onGround: true, plat: null, dropT: 0, target: null, retarget: 0, splits: 0,
    dead: false, deadT: 0, lastHit: null, lavaHop: 0,
    anim: F.rng() * 10, atkT: 0, hurtT: 0, moving: false, seed: F.rng() * 100,
    mp: 15 + F.rng() * 25, scd: (1 + F.rng() * 2) * (e.cdMul || 1), skill: null, bleed: null, burn: null, trail: null,
    cdMul: e.cdMul || 1,
  };
}

const say = (F, text, kind = 'say') => { if (F.live) F.events.push({ type: kind, text, t: F.t }); };
const alive = F => F.bodies.filter(b => !b.dead);
const nameOf = (F, b) => F.names[b.fid] + (b.mini ? '（小）' : '');

// ---------------------------------------------------------------------
// 一步模擬
// ---------------------------------------------------------------------
function stepFight(F, dt) {
  if (F.over) { for (const b of F.bodies) if (b.dead) b.deadT += dt; return; }
  F.t += dt;

  // 岩漿
  if (!F.lavaOn && F.t >= F.lavaStart) { F.lavaOn = true; say(F, '🌋 岩漿開始上升！快往高處跑！', 'big'); }
  if (F.lavaOn) F.lavaY = Math.max(ARENA.lavaTop, F.lavaY - ARENA.lavaRate * dt * (F.lavaY > ARENA.floor ? 4 : 1));   // 地板以下升得快
  if (!F.sudden && F.t >= ARENA.suddenAt) { F.sudden = true; say(F, '☠ 驟死時間！所有人持續扣血', 'big'); }

  // 排程事件：莊家出手、裁判判罰
  for (const s of F.sched) if (!s.done && F.t >= s.t) { s.done = true; runSched(F, s); }

  // 藥水
  F.itemT -= dt;
  if (F.itemT <= 0) { F.itemT = ARENA.potionEvery * (0.8 + F.rng() * 0.4); spawnPotion(F); }
  for (const it of F.items) { it.t -= dt; if (it.y >= F.lavaY) it.t = 0; }
  F.items = F.items.filter(it => it.t > 0);

  // 選手
  for (const b of F.bodies) {
    if (b.dead) { b.deadT += dt; continue; }
    b.mp = Math.min(MP_MAX, b.mp + MP_REGEN * dt);
    if (b.scd > 0) b.scd -= dt;
    if (b.skill) {                                                    // 施放技能中：技能接管移動
      updateSkill(F, b, dt);
      physics(F, b, dt, true);
    } else {
      think(F, b, dt);
      physics(F, b, dt, false);
      tryAttack(F, b);
      trySkill(F, b);
    }
    pickup(F, b);
    if (b.bleed) { const bl = b.bleed; if ((bl.t -= dt) <= 0) b.bleed = null; hurt(F, b, bl.dps * dt, bl.src, true); }
    if (b.burn && !b.dead) { const bu = b.burn; if ((bu.t -= dt) <= 0) b.burn = null; hurt(F, b, bu.dps * dt, bu.src, true); }
    // 環境傷害
    if (b.y >= F.lavaY - 0.5) {
      hurt(F, b, ARENA.lavaDps * dt, null, true);
      b.lavaHop -= dt;
      if (b.onGround && b.lavaHop <= 0) { b.vy = -b.S.jump * 0.55; b.lavaHop = 0.6; }
    }
    if (F.sudden) hurt(F, b, ARENA.suddenDps * dt, null, true);
  }

  // 毒孢子
  for (const c of F.clouds) {
    c.t -= dt;
    for (const b of F.bodies) if (!b.dead && b.fid !== c.fid && Math.abs(b.x - c.x) < c.r && Math.abs(b.y - b.h / 2 - c.y) < c.r * 0.8)
      hurt(F, b, 10 * dt, c.fid, true);
  }
  F.clouds = F.clouds.filter(c => c.t > 0);
  updateProjs(F, dt);
  if (F.live) { for (const v of F.vfx) v.t += dt; F.vfx = F.vfx.filter(v => v.t < v.dur); }
  if (F.shake > 0) F.shake = Math.max(0, F.shake - dt);

  // 勝負
  const fids = [...new Set(alive(F).map(b => b.fid))];
  if (fids.length <= 1 || F.t >= ARENA.maxTime) {
    F.over = true;
    if (fids.length === 1) F.winner = fids[0];
    else if (fids.length === 0) F.winner = F.out[F.out.length - 1];
    else {                                                            // 超時：剩餘血量比例最高的贏
      let best = -1;
      for (const fid of fids) { const r = alive(F).filter(b => b.fid === fid).reduce((s, b) => s + b.hp / b.maxHp, 0); if (r > best) { best = r; F.winner = fid; } }
    }
    say(F, `🏆 ${F.names[F.winner]} 獲勝！`, 'big');
    F.time = F.t;
  }
}

function runSched(F, s) {
  if (s.kind === 'house') {
    const b = alive(F).find(o => o.fid === s.fid && !o.mini); if (!b) return;
    say(F, `🥚 看台上有人朝 ${F.names[b.fid]} 丟臭雞蛋！（莊家的人？）`, 'big');
    b.stun = Math.max(b.stun, 2); b.flying = false; b.stamina = Math.max(0, b.stamina - 2);
    hurt(F, b, b.maxHp * 0.18, null, false);
  } else if (s.kind === 'ref') {
    if (!alive(F).some(o => o.fid === s.fid)) return;
    const foes = alive(F).filter(o => o.fid !== s.fid && !o.mini); if (!foes.length) return;
    const b = foes.reduce((a, o) => (o.hp > a.hp ? o : a));
    say(F, `🧑‍⚖️ 裁判吹哨：${F.names[b.fid]} 犯規，罰停 2.5 秒！`, 'big');
    b.stun = Math.max(b.stun, 2.5); b.flying = false; b.vx = 0;
  }
}

function spawnPotion(F) {
  const spots = [{ x0: ARENA.left + 20, x1: ARENA.right - 20, y: ARENA.floor }, ...ARENA.plats].filter(p => p.y < F.lavaY - 8);
  if (!spots.length) return;
  const p = spots[Math.floor(F.rng() * spots.length)];
  F.items.push({ x: p.x0 + 10 + F.rng() * (p.x1 - p.x0 - 20), y: p.y, t: 14 });
}

// ---------------------------------------------------------------------
// 想要去哪裡（AI）
// ---------------------------------------------------------------------
const jumpH = b => b.S.jump * b.S.jump / (2 * ARENA.grav);

function think(F, b, dt) {
  b.retarget -= dt;
  if (!b.target || b.target.dead || b.retarget <= 0) {
    let best = null, bs = Infinity;
    for (const o of F.bodies) {
      if (o.dead || o.fid === b.fid) continue;
      const s = Math.abs(o.x - b.x) + Math.abs(o.y - b.y) * 1.5 + F.rng() * 140 - (1 - o.hp / o.maxHp) * 60 + (o.mini ? 40 : 0);
      if (s < bs) { bs = s; best = o; }
    }
    b.target = best; b.retarget = 1 + F.rng() * 1.5;
  }
  let gx = b.x, gy = b.y;
  const t = b.target;
  if (t) { gx = t.x; gy = t.y; }

  // 撿藥水：哥布林一直在找，其他人血少才找
  if (F.items.length && (b.sp === 'goblin' || b.hp < b.maxHp * 0.4)) {
    let it = null, d = b.sp === 'goblin' ? 400 : 180;
    for (const o of F.items) { const dd = Math.abs(o.x - b.x) + Math.abs(o.y - b.y); if (dd < d) { d = dd; it = o; } }
    if (it) { gx = it.x; gy = it.y; }
  }

  // 飛行單位
  if (b.S.fly && !b.mini) {
    if (b.resting) {
      b.stamina += dt * b.S.fly * 0.28;
      if (b.stamina >= b.S.fly * 0.6) b.resting = false;
    }
    b.stone = b.sp === 'gargoyle' && b.resting && b.onGround;
    if (!b.resting && b.stamina > 0 && b.stun <= 0) b.flying = true;
    if (b.flying) {
      b.stamina -= dt;
      if (b.stamina <= 0) { b.flying = false; b.resting = true; b.stamina = 0; say(F, `${nameOf(F, b)} 飛不動了，掉下來！`); }
    }
  }
  if (b.stone) { b.dir = 0; b.wantJump = false; return; }

  if (b.flying) {
    // 獅鷲：攻擊冷卻中先在目標上方盤旋，冷卻好了就俯衝
    let ty = t ? t.y - t.h / 2 + b.h / 2 : gy;
    if (b.sp === 'griffin' && b.cd > 0.25) ty -= 56;
    if (F.lavaOn) ty = Math.min(ty, F.lavaY - 44);
    b.flyTo = { x: gx, y: Math.max(ARENA.ceil + b.h + 4, ty) };
    return;
  }

  // 岩漿快到腳下 → 往上層平台逃
  if (F.lavaOn && F.lavaY - b.y < 90) {
    const p = platAbove(b, b.x);
    if (p) { gx = clamp(b.x, p.x0 + 8, p.x1 - 8); gy = p.y - 1; }
  }

  // 地面導航
  const dx = gx - b.x, dy = gy - b.y, stop = b.w / 2 + b.S.reach;
  b.wantJump = false;
  if (dy < -24 && b.onGround) {
    const p = platAbove(b, gx);
    if (p) {
      if (b.x > p.x0 + 4 && b.x < p.x1 - 4) { b.wantJump = true; b.dir = sign(dx) * 0.6; }
      else b.dir = sign(clamp(b.x, p.x0 + 12, p.x1 - 12) - b.x);
    } else b.dir = Math.abs(dx) > stop ? sign(dx) : 0;
  } else if (dy > 24 && b.onGround && b.plat) {
    b.dropT = 0.3; b.dir = Math.abs(dx) > stop ? sign(dx) : 0;
  } else b.dir = Math.abs(dx) > stop ? sign(dx) : 0;
}

// 跳得上去、而且最靠近目標的上層平台
function platAbove(b, gx) {
  const jh = jumpH(b) - 2;
  let best = null, bs = Infinity;
  for (const p of ARENA.plats) {
    if (p.y >= b.y - 4 || p.y < b.y - jh) continue;
    const hx = clamp(b.x, p.x0 + 12, p.x1 - 12);
    const s = Math.abs(hx - b.x) * 1.5 + Math.abs(clamp(gx, p.x0, p.x1) - gx);
    if (s < bs) { bs = s; best = p; }
  }
  return best;
}

// ---------------------------------------------------------------------
// 物理
// ---------------------------------------------------------------------
function physics(F, b, dt, skillCtl) {
  if (b.stun > 0) b.stun -= dt;
  if (b.atkT > 0) b.atkT -= dt;
  if (b.hurtT > 0) b.hurtT -= dt;
  if (b.dropT > 0) b.dropT -= dt;
  b.anim += dt;
  const spd = b.spd * (b.berserk ? 1.3 : 1);
  const ctrl = b.stun <= 0 && !b.stone && !skillCtl;

  if (skillCtl) {                                                     // 技能自己設定速度，這裡只管重力
    if (!b.skill || !b.skill.noGrav) b.vy += ARENA.grav * dt;
    b.moving = false;
  } else if (b.flying) {
    const g = b.flyTo || { x: b.x, y: b.y };
    const tvx = clamp((g.x - b.x) * 3, -spd, spd), tvy = clamp((g.y - b.y) * 3, -spd * 1.1, spd * 1.6);
    const k = Math.min(1, dt * 5);
    b.vx += (tvx - b.vx) * k; b.vy += (tvy - b.vy) * k;
    b.moving = Math.abs(b.vx) > 10;
  } else {
    b.vy += ARENA.grav * dt;
    if (ctrl) {
      const tvx = (b.dir || 0) * spd;
      b.vx += (tvx - b.vx) * Math.min(1, dt * (b.onGround ? 12 : 4));
      if (b.wantJump && b.onGround) { b.vy = -b.S.jump * (b.mini ? 0.9 : 1); b.onGround = false; b.wantJump = false; }
    } else if (b.onGround) b.vx *= 1 - Math.min(1, dt * 6);
    b.moving = b.onGround && Math.abs(b.vx) > 8;
  }
  if (b.dir && Math.abs(b.vx) > 5 && !(b.target && Math.abs(b.target.x - b.x) < 30)) b.face = sign(b.vx);
  else if (b.target) b.face = sign(b.target.x - b.x) || b.face;

  const prevY = b.y;
  b.x += b.vx * dt; b.y += b.vy * dt;

  // 牆壁：被打飛撞牆會多受傷
  const hw = b.w / 2;
  if (b.x - hw < ARENA.left || b.x + hw > ARENA.right) {
    const fast = Math.abs(b.vx) - 230;
    b.x = b.x - hw < ARENA.left ? ARENA.left + hw : ARENA.right - hw;
    if (fast > 0 && b.stun > 0) { say(F, `💥 ${nameOf(F, b)} 撞上牆壁！`); hurt(F, b, fast * 0.045, b.lastHit, false); b.stun += 0.3; }
    b.vx = -b.vx * 0.3;
  }
  if (b.y - b.h < ARENA.ceil) { b.y = ARENA.ceil + b.h; if (b.vy < 0) b.vy = 0; }

  // 落地（地板、單向平台）
  b.onGround = false; b.plat = null;
  if (b.vy >= 0 && !b.flying) {
    if (b.y >= ARENA.floor) { b.y = ARENA.floor; b.vy = 0; b.onGround = true; }
    else if (b.dropT <= 0) for (const p of ARENA.plats) {
      if (prevY <= p.y + 0.01 && b.y >= p.y && b.x >= p.x0 && b.x <= p.x1) { b.y = p.y; b.vy = 0; b.onGround = true; b.plat = p; break; }
    }
  } else if (b.flying && b.y > ARENA.floor) { b.y = ARENA.floor; b.vy = 0; }
}

// ---------------------------------------------------------------------
// 攻擊
// ---------------------------------------------------------------------
function tryAttack(F, b) {
  b.cd -= F.lastDt || 0;
  if (b.cd > 0 || b.stun > 0 || b.stone) return;
  const cy = b.y - b.h / 2;
  let t = null, bd = Infinity;
  for (const o of F.bodies) {
    if (o.dead || o.fid === b.fid) continue;
    const dx = Math.abs(o.x - b.x) - (b.w + o.w) / 2, dy = Math.abs(o.y - o.h / 2 - cy) - (b.h + o.h) / 2;
    if (dx <= b.S.reach && dy <= 8) { const d = dx + dy + (o === b.target ? -20 : 0); if (d < bd) { bd = d; t = o; } }
  }
  if (!t) return;
  b.face = sign(t.x - b.x) || b.face;
  b.atkT = 0.2;
  b.cd = b.S.cd * (0.85 + F.rng() * 0.3);
  if (F.rng() < 0.08) { if (F.live && F.rng() < 0.35) say(F, `${nameOf(F, t)} 閃開了！`); return; }   // 揮空
  let dmg = b.atk * (0.85 + F.rng() * 0.3) * (b.berserk ? 1.5 : 1);
  let tag = '';
  if (b.sp === 'griffin' && b.flying && t.y - t.h / 2 > cy + 5) { dmg *= 1.6; tag = '俯衝'; }
  const cm = counterMul(b.sp, t.sp);
  if (cm > 1) { dmg *= cm; tag = '剋！'; } else if (cm < 1) dmg *= cm;
  const crit = F.rng() < 0.1;
  if (crit) { dmg *= 2.2; say(F, `⚡ ${nameOf(F, b)} 暴擊 ${nameOf(F, t)}！`); }
  if (!t.stone) {                                                     // 擊飛
    const kb = (95 + dmg * 9) / t.S.weight * (crit ? 1.7 : 1);
    t.vx = b.face * kb; t.vy = -Math.min(480, kb * 0.75);
    t.stun = Math.max(t.stun, 0.18 + dmg * 0.012 * (crit ? 2 : 1));
    if (t.flying) { t.flying = false; t.stamina = Math.max(0, t.stamina - 1.2); }
    t.onGround = false;
  }
  t.lastHit = b.fid;
  hurt(F, t, dmg, b.fid, false, crit, tag);
}

function hurt(F, b, dmg, src, quiet, crit, tag) {
  if (b.dead || dmg <= 0) return;
  if (b.S.armor) dmg *= b.S.armor;                                   // 龍鱗
  if (isGuarding(b)) {                                                // 石化護體：記下擋了多少，只受 1/5
    b.skill.absorbed += dmg; dmg *= b.S.active.guard;
    if (!quiet) tag = '擋下';
  } else if (b.stone && !(src != null && tag === '剋！')) dmg *= 0.25;
  b.hp -= dmg;
  if (!quiet) {
    b.hurtT = 0.12; b.mp = Math.min(MP_MAX, b.mp + MP_ON_HURT);
    if (src != null) { const a = F.bodies.find(o => o.fid === src && !o.dead && !o.mini); if (a) a.mp = Math.min(MP_MAX, a.mp + MP_ON_HIT); }
    if (F.live) F.events.push({ type: 'dmg', x: b.x, y: b.y - b.h, val: dmg, crit: !!crit, tag });
  }
  if (src != null) b.lastHit = src;
  if (b.sp === 'slime' && !b.mini && b.hp > 0) {                     // 分裂
    const r = b.hp / b.maxHp;
    if ((b.splits === 0 && r < 2 / 3) || (b.splits === 1 && r < 1 / 3)) {
      b.splits++;
      const m = makeBody(F, { fid: b.fid, sp: 'slime', hp: b.maxHp, atk: b.atk, spd: b.spd }, b.x, b.y - 2, true);
      m.vx = -b.face * 120; m.vy = -220; m.onGround = false; m.stun = 0.3;
      F.bodies.push(m);
      say(F, `🟢 ${F.names[b.fid]} 分裂了！`);
    }
  }
  if (!b.berserk && b.sp === 'werewolf' && b.hp > 0 && b.hp < b.maxHp / 2) { b.berserk = true; say(F, `🐺 ${F.names[b.fid]} 狂暴化！`); }
  if (b.hp <= 0) kill(F, b);
}

function kill(F, b) {
  b.skill = null; b.trail = null; b.bleed = null; b.burn = null;
  b.dead = true; b.hp = 0; b.deadT = 0; b.flying = false;
  if (b.sp === 'mushroom' && !b.mini) { F.clouds.push({ x: b.x, y: b.y - 8, r: 56, t: 6, fid: b.fid }); say(F, `🍄 ${F.names[b.fid]} 倒下時噴出毒孢子！`); }
  if (!F.bodies.some(o => !o.dead && o.fid === b.fid)) {
    F.out.push(b.fid);
    if (b.lastHit != null && b.lastHit !== b.fid) F.kills[b.lastHit] = (F.kills[b.lastHit] || 0) + 1;
    const by = b.lastHit != null && F.names[b.lastHit] && b.lastHit !== b.fid ? `（${F.names[b.lastHit]} 擊倒）` : '';
    say(F, `💀 ${F.names[b.fid]} 出局${by}`, 'out');
  }
}

function pickup(F, b) {
  for (const it of F.items) {
    if (it.t <= 0) continue;
    if (Math.abs(it.x - b.x) < b.w / 2 + 4 && Math.abs(it.y - b.y) < 12) {
      it.t = 0;
      const heal = ARENA.potionHeal * (b.sp === 'goblin' ? 2 : 1);
      b.hp = Math.min(b.maxHp, b.hp + heal);
      say(F, `🧪 ${nameOf(F, b)} 搶到藥水，回復 ${heal} 血`);
      if (F.live) F.events.push({ type: 'heal', x: b.x, y: b.y - b.h, val: heal });
    }
  }
}

// 包一層：tryAttack 需要知道這一步的 dt
const _step = stepFight;
function stepFightDt(F, dt) { F.lastDt = dt; _step(F, dt); }

// 跑完整場（不畫圖）
function runFight(entries, opts, dt = SIM_STEP) {
  const F = createFight(entries, opts);
  while (!F.over) stepFightDt(F, dt);
  return F;
}

// 用固定的一組種子跑 n 場，回傳每個選手的勝率
function simulateOdds(entries, opts, n) {
  const wins = {}; for (const e of entries) wins[e.fid] = 0;
  let time = 0;
  for (let i = 0; i < n; i++) {
    const F = runFight(entries, { ...opts, seed: 1000 + i * 7919, live: false });
    wins[F.winner]++; time += F.t;
  }
  const p = {}; for (const e of entries) p[e.fid] = wins[e.fid] / n;
  return { p, avgTime: time / n };
}

if (typeof module !== 'undefined') module.exports = { ARENA, createFight, stepFightDt, runFight, simulateOdds };
