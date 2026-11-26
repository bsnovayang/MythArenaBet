'use strict';
// =====================================================================
// run.js — 一局遊戲的狀態：金幣、輪數、衛冕者、下注、介入、賠率、結算
// 規則：每輪是「衛冕者 vs 新挑戰者」，輸的選手直接淘汰；冠軍帶著傷勢、人氣、連勝回來衛冕
// 階段：bet（打聽、選選手、下注）→ intervene（花錢介入，賠率即時變動）
//       → fight（開賽封盤）→ result（結算）→ 下一輪…… → over（破產或通關）
// =====================================================================

const GAME = {};
let NEXT_FID = 1;

// 新挑戰者：同物種之間也有個體差異（公開的數值），賠率才有高低
function makeFighter(sp) {
  const used = new Set((GAME.all || []).filter(f => f.sp === sp).map(f => f.name));
  const name = NAMES[sp].find(n => !used.has(n)) || NAMES[sp][NEXT_FID % NAMES[sp].length] + '二世';
  const v = (a, b) => Math.round(rand(a, b) * 100) / 100;
  const f = { fid: NEXT_FID++, sp, name, nick: null, wins: 0, streak: 0, pop: 0, injury: 0, cond: 'normal', out: 0,
    mods: { hp: v(.9, 1.1), atk: v(.9, 1.1), spd: v(.92, 1.08) },
    theme: typeof ENGINES !== 'undefined' && ENGINES[sp] ? pick(ENGINES[sp].themes) : null };
  GAME.all.push(f);
  return f;
}
const displayName = f => (f.nick ? `「${f.nick}」` : '') + `${SPECIES[f.sp].name}・${f.name}`;
const fighter = fid => GAME.all.find(f => f.fid === fid);
// 卡片上顯示的數值（觀眾看得到的：個體差異、舊傷、公開的加油）
function publicStats(f) {
  const S = SPECIES[f.sp], nb = (GAME.iv && GAME.iv.buff[f.fid]) || 0;
  const hpMax = S.hp * f.mods.hp * (1 + 0.2 * nb);
  const atk = S.atk * f.mods.atk * (1 + 0.2 * nb);
  return { hpMax, hp: hpMax * (1 - f.injury), atk, dps: atk / S.cd, spd: S.spd * f.mods.spd, nb };
}

function newRun() {
  Object.assign(GAME, {
    gold: ECON.start, round: 1, all: [], field: [], champ: null, eliminated: [],
    phase: 'bet', pick: null, bet: null, scouted: false, iv: null, odds: {}, closing: null,
    house: null, result: null, history: [], spend: null, won: false, overMsg: '', mode: 'brawl',
  });
  startRound();
}

function startRound() {
  if (GAME.gold < ECON.minBet) return gameOver('破產了：剩下的錢不夠最低下注。');
  const n = FIELD_COUNT[Math.min(GAME.round, FIELD_COUNT.length) - 1];
  const field = GAME.champ ? [GAME.champ] : [];
  while (field.length < n) field.push(makeFighter(pick(ACTIVE)));
  GAME.field = shuffle(field);
  for (const f of GAME.field) { const r = Math.random(); f.cond = r < 0.25 ? 'good' : r < 0.75 ? 'normal' : 'bad'; }
  Object.assign(GAME, { phase: 'bet', pick: null, bet: null, scouted: false, closing: null, result: null,
    iv: { buff: {}, mp: {}, frame: null, bribe: false, lava: false }, spend: { scout: 0, bet: 0, iv: 0 } });
  GAME.seed = newSeed();
  GAME.roundStartGold = GAME.gold;
  GAME.odds = {};
  computeOdds();
  // 莊家：有機率對最熱門的前兩名之一動手腳（開賽後才知道；打聽可以先知道）
  GAME.house = null;
  if (Math.random() < ECON.houseChance) {
    const fav = GAME.field.slice().sort((a, b) => GAME.odds[a.fid] - GAME.odds[b.fid]).slice(0, 2);
    GAME.house = { fid: pick(fav).fid, t: 5 + Math.random() * 15 };
  }
}

// 比賽要用的選手數值；publicView = 觀眾看得到的（不知道狀態、不知道秘密行動）
function entryFor(f, publicView) {
  const st = publicStats(f);
  let hp = st.hp, atk = st.atk;
  const e = { fid: f.fid, sp: f.sp, name: displayName(f), hp, atk, spd: st.spd, theme: f.theme };
  if (GAME.iv.mp && GAME.iv.mp[f.fid]) e.mp0 = 100;                  // 偷灌 MP（公開）
  if (!publicView) {
    const m = COND[f.cond].mul; e.hp *= m; e.atk *= m;
    const fr = GAME.iv.frame;
    if (fr && fr.fid === f.fid) {
      if (fr.kind === 'drug') { e.stun0 = 2; e.mp0 = 0; e.cdMul = 1.6; }   // 下藥
      else e.hp *= 0.75;                                                  // 陷害
    }
  }
  return e;
}
const lavaStart = () => (GAME.iv.lava ? ARENA.lavaEarly : ARENA.lavaStart);

// 賠率 = 返還比例 ÷（模擬勝率和人氣的混合）
function computeOdds() {
  const entries = GAME.field.map(f => entryFor(f, true));
  const { p } = simulateOdds(entries, { lavaStart: lavaStart() }, ECON.sims);
  const popW = GAME.field.map(f => 1 + f.pop), popSum = popW.reduce((a, b) => a + b, 0);
  const n = GAME.field.length;
  GAME.prevOdds = { ...GAME.odds };
  GAME.odds = {};
  GAME.field.forEach((f, i) => {
    const pp = (p[f.fid] * ECON.sims + 0.5) / (ECON.sims + 0.5 * n);     // 避免 0%
    const crowd = (1 - ECON.crowdPop) * pp + ECON.crowdPop * popW[i] / popSum;
    GAME.odds[f.fid] = Math.round(clamp(ECON.houseEdge / crowd, 1.1, 30) * 10) / 10;
  });
}

// ---------------------------------------------------------------------
// 玩家動作（回傳錯誤訊息字串，成功回傳 null）
// ---------------------------------------------------------------------
function doScout() {
  if (GAME.scouted) return '已經打聽過了';
  if (GAME.gold < ECON.scout) return '錢不夠';
  GAME.gold -= ECON.scout; GAME.scouted = true; GAME.spend.scout += ECON.scout;
  return null;
}
function placeBet(fid, amount) {
  amount = Math.floor(amount);
  if (GAME.phase !== 'bet') return '現在不能下注';
  if (!GAME.field.some(f => f.fid === fid)) return '先選一位選手';
  if (amount < ECON.minBet) return `最少要押 ${ECON.minBet}`;
  if (amount > GAME.gold) return '錢不夠';
  GAME.gold -= amount; GAME.spend.bet += amount;
  GAME.bet = { fid, amount, oddsAtBet: GAME.odds[fid] };
  GAME.phase = 'intervene';
  return null;
}
// kind：buff / frame / bribe / lava
function canBuy(kind, fid) {
  const iv = GAME.iv;
  if (GAME.phase !== 'intervene') return '現在不能介入';
  if (GAME.gold < ECON[kind]) return '錢不夠';
  if (kind === 'buff' && fid != null && (iv.buff[fid] || 0) >= 2) return '同一位選手最多加油兩次';
  if (kind === 'frame' || kind === 'drug') { if (iv.frame) return '這場已經動過手腳了'; if (fid != null && fid === GAME.bet.fid) return '不能對自己押的選手下手'; }
  if (kind === 'mp' && fid != null && iv.mp[fid]) return '已經灌過了';
  if (kind === 'bribe' && iv.bribe) return '已經買通了';
  if (kind === 'lava' && iv.lava) return '已經安排了';
  return null;
}
function buyIntervention(kind, fid) {
  const err = canBuy(kind, fid); if (err) return err;
  const iv = GAME.iv;
  if (kind === 'buff') iv.buff[fid] = (iv.buff[fid] || 0) + 1;
  else if (kind === 'frame' || kind === 'drug') iv.frame = { fid, kind };
  else if (kind === 'mp') iv.mp[fid] = true;
  else if (kind === 'bribe') iv.bribe = true;
  else if (kind === 'lava') iv.lava = true;
  GAME.gold -= ECON[kind]; GAME.spend.iv += ECON[kind];
  if (kind === 'buff' || kind === 'lava' || kind === 'mp') computeOdds();             // 公開的介入才會影響賠率
  return null;
}

// 開賽：封盤、決定秘密行動有沒有被抓、建立正式比賽
function startFight() {
  GAME.closing = { ...GAME.odds };
  const iv = GAME.iv;
  iv.frameCaught = !!iv.frame && Math.random() < ECON.frameCatch;
  iv.bribeCaught = iv.bribe && Math.random() < ECON.bribeCatch;
  const opts = { seed: GAME.seed, live: true, lavaStart: lavaStart() };
  if (GAME.house) opts.house = GAME.house;
  if (iv.bribe && !iv.bribeCaught && GAME.bet) opts.ref = { fid: GAME.bet.fid };
  GAME.phase = 'fight';
  return createFight(GAME.field.map(f => entryFor(f, false)), opts);
}

// 比賽結束：發錢、冠軍留下（帶傷）、其他人淘汰、綽號、場地費
function finishFight(F) {
  if (GAME.mode === 'cup') return finishCupMatch(F);
  const iv = GAME.iv, bet = GAME.bet, odds = GAME.closing[F.winner];
  const R = { winner: F.winner, odds, lines: [], eliminated: [], nick: null, payout: 0, fine: 0, fee: 0, upset: odds >= 5, time: F.t };
  if (iv.bribeCaught) R.lines.push(`🚨 買通裁判被抓包！賭金 ${bet.amount} 被沒收。`);
  else if (bet.fid === F.winner) { R.payout = Math.floor(bet.amount * odds); GAME.gold += R.payout; R.lines.push(`💰 押中了！${bet.amount} × ${odds.toFixed(1)} = ${R.payout}`); }
  else R.lines.push(`💸 沒押中，賭金 ${bet.amount} 歸莊家。`);
  secretLines(R);
  if (iv.bribe && !iv.bribeCaught) R.lines.push('🧑‍⚖️ 裁判收了錢，有照辦。');
  if (GAME.house) R.lines.push(`🕶 這輪莊家對 ${displayName(fighter(GAME.house.fid))} 動了手腳。`);

  const w = fighter(F.winner);
  const main = F.bodies.find(b => b.fid === w.fid && !b.mini);
  const hpLeft = main ? Math.max(0, main.hp) / main.maxHp : 1;
  w.wins++; w.streak++; w.pop += 1 + (w.streak >= 2 ? 0.5 : 0);
  w.injury = clamp(w.injury * 0.5 + (1 - hpLeft) * 0.35, 0, 0.5);    // 舊傷好一半，再加上這場的傷
  if (!w.nick) {
    if (R.upset) w.nick = '爆冷王';
    else if (w.streak >= 3) w.nick = '不敗的';
    else if ((F.kills[w.fid] || 0) >= 3) w.nick = '屠夫';
    if (w.nick) R.nick = w;
  }
  for (const f of GAME.field) if (f !== w) { f.out = GAME.round; f.streak = 0; GAME.eliminated.push(f); R.eliminated.push(f); }
  GAME.champ = w;
  GAME.history.push({ round: GAME.round, winner: F.winner, odds, bet: bet.fid, payout: R.payout });

  if (GAME.round === ECON.feeRound) {
    if (GAME.gold >= ECON.fee) { GAME.gold -= ECON.fee; R.fee = ECON.fee; R.lines.push(`🏟 繳了場地費 ${ECON.fee}。`); }
    else R.fail = `繳不出場地費 ${ECON.fee}（只有 ${GAME.gold}）。`;
  }
  GAME.result = R; GAME.phase = 'result';
  return R;
}

// 秘密行動的結果（兩種模式共用）
function secretLines(R) {
  const iv = GAME.iv, fr = iv.frame; if (!fr) return;
  const what = fr.kind === 'drug' ? '下藥' : '陷害';
  if (iv.frameCaught) { R.fine = Math.min(GAME.gold, ECON.frameFine); GAME.gold -= R.fine; R.lines.push(`🚨 ${what}被發現，罰款 ${R.fine}。`); }
  else R.lines.push(`${fr.kind === 'drug' ? '💊' : '🧪'} 對 ${displayName(fighter(fr.fid))} 的${what}沒被發現。`);
}

function nextRound() {
  if (GAME.mode === 'cup') return nextCupMatch();
  const R = GAME.result;
  if (R && R.fail) return gameOver(R.fail);
  if (GAME.round >= ECON.rounds) { GAME.phase = 'over'; GAME.won = true; GAME.overMsg = `撐過冠軍戰！最後帶走 ${GAME.gold} 金幣。`; return; }
  GAME.round++;
  startRound();
}
function gameOver(msg) { GAME.phase = 'over'; GAME.won = false; GAME.overMsg = msg; }

const isFinal = () => GAME.mode === 'cup' ? GAME.cupRound === 2 : GAME.round === ECON.rounds;
