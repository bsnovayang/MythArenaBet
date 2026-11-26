'use strict';
// =====================================================================
// cup.js — 主模式：1 對 1 錦標賽（一局 = 一個錦標賽）
// 8 強（4 場）→ 4 強（2 場）→ 決賽（1 場），每場都能下注或觀望
// 晉級的選手帶著這場的傷進下一輪；輸的淘汰
// 狀態整屆固定：看完一場（有押、觀望、跳過都算）就知道兩邊的狀態 → 先觀望再押是一種策略
// 下注、介入、封盤、結算的共用部分在 run.js
// =====================================================================

const CUP_STAGE = ['8 強', '4 強', '決賽'];
const CUP_FIRST = [0, 4, 6];                                          // 每一輪第一場是全部的第幾場

function newCup() {
  Object.assign(GAME, {
    mode: 'cup', gold: ECON.start, all: [], field: [], champ: null, eliminated: [],
    phase: 'bet', pick: null, bet: null, scouted: false, iv: null, odds: {}, closing: null,
    house: null, result: null, history: [], spend: null, won: false, overMsg: '',
  });
  const seeds = [];
  for (let i = 0; i < 8; i++) {
    const f = makeFighter(ACTIVE[i % ACTIVE.length]), r = Math.random();
    f.cond = r < 0.25 ? 'good' : r < 0.75 ? 'normal' : 'bad';     // 整屆固定
    f.condKnown = false;
    seeds.push(f);
  }
  GAME.bracket = [shuffle(seeds), [], [], []];                       // bracket[3] = 冠軍
  GAME.cupRound = 0; GAME.matchIdx = 0;
  startMatch();
}
const matchNo = () => CUP_FIRST[GAME.cupRound] + GAME.matchIdx + 1;   // 1～7
const matchLabel = (r = GAME.cupRound, i = GAME.matchIdx) => r === 2 ? '決賽' : `${CUP_STAGE[r]} 第 ${i + 1} 場`;
const isLastOfStage = () => (GAME.matchIdx + 1) * 2 >= GAME.bracket[GAME.cupRound].length;

function startMatch() {
  if (GAME.gold < ECON.minBet) return gameOver('破產了：剩下的錢不夠最低下注。');
  const list = GAME.bracket[GAME.cupRound];
  GAME.field = [list[GAME.matchIdx * 2], list[GAME.matchIdx * 2 + 1]];
  GAME.round = matchNo();
  Object.assign(GAME, { phase: 'bet', pick: null, bet: null, scouted: false, closing: null, result: null,
    iv: { buff: {}, mp: {}, frame: null, bribe: false, lava: false }, spend: { scout: 0, bet: 0, iv: 0 } });
  GAME.seed = newSeed();
  GAME.roundStartGold = GAME.gold;
  GAME.odds = {};
  computeOdds();
  // 莊家：有機率對熱門的那一邊動手腳
  GAME.house = null;
  if (Math.random() < ECON.houseChance * 0.7) {
    const fav = GAME.field.slice().sort((a, b) => GAME.odds[a.fid] - GAME.odds[b.fid])[0];
    GAME.house = { fid: fav.fid, t: 4 + Math.random() * 10 };
  }
}

// 觀望：不下注、不介入，直接看
function watchMatch() { GAME.bet = null; }

function finishCupMatch(F) {
  const iv = GAME.iv, bet = GAME.bet, odds = GAME.closing[F.winner];
  const w = fighter(F.winner), l = GAME.field.find(f => f !== w);
  const R = { winner: F.winner, loser: l.fid, odds, lines: [], eliminated: [l], nick: null, payout: 0, fine: 0, fee: 0, upset: odds >= 3, time: F.t };
  if (!bet) R.lines.push('👀 這場觀望，沒有下注。');
  else if (iv.bribeCaught) R.lines.push(`🚨 買通裁判被抓包！賭金 ${bet.amount} 被沒收。`);
  else if (bet.fid === F.winner) { R.payout = Math.floor(bet.amount * odds); GAME.gold += R.payout; R.lines.push(`💰 押中了！${bet.amount} × ${odds.toFixed(1)} = ${R.payout}`); }
  else R.lines.push(`💸 沒押中，賭金 ${bet.amount} 歸莊家。`);
  secretLines(R);
  const seen = GAME.field.filter(f => !f.condKnown);
  for (const f of GAME.field) f.condKnown = true;                    // 看完比賽就知道狀態
  if (seen.length) R.lines.push(`👀 看完這場：${GAME.field.map(f => `${f.name} 狀態${COND[f.cond].label}`).join('、')}`);
  if (iv.bribe && !iv.bribeCaught) R.lines.push('🧑‍⚖️ 裁判收了錢，有照辦。');
  if (GAME.house) R.lines.push(`🕶 這場莊家對 ${displayName(fighter(GAME.house.fid))} 動了手腳。`);

  // 晉級：帶著這場的傷（舊傷好一點）
  const main = F.bodies.find(b => b.fid === w.fid && !b.mini);
  const hpLeft = main ? Math.max(0, main.hp) / main.maxHp : 1;
  w.wins++; w.streak++; w.pop += 1;
  w.injury = clamp(w.injury * 0.4 + (1 - hpLeft) * 0.5, 0, 0.6);
  if (!w.nick && R.upset) { w.nick = '黑馬'; R.nick = w; }
  l.out = GAME.round; l.streak = 0; GAME.eliminated.push(l);
  GAME.bracket[GAME.cupRound + 1][GAME.matchIdx] = w;
  R.next = GAME.cupRound === 2 ? '🏆 奪得冠軍！' : `晉級 ${CUP_STAGE[GAME.cupRound + 1]}`;
  GAME.history.push({ label: matchLabel(), winner: F.winner, loser: l.fid, odds, bet: bet ? bet.fid : null, payout: R.payout, stake: bet ? bet.amount : 0 });

  if (GAME.cupRound === 0 && isLastOfStage()) {                      // 8 強打完：場地費
    if (GAME.gold >= ECON.cupFee) { GAME.gold -= ECON.cupFee; R.fee = ECON.cupFee; R.lines.push(`🏟 8 強結束，繳了場地費 ${ECON.cupFee}。`); }
    else R.fail = `繳不出場地費 ${ECON.cupFee}（只有 ${GAME.gold}）。`;
  }
  if (GAME.cupRound === 2) GAME.champ = w;
  GAME.result = R; GAME.phase = 'result';
  return R;
}

function nextCupMatch() {
  const R = GAME.result;
  if (R && R.fail) return gameOver(R.fail);
  if (GAME.cupRound === 2) {
    GAME.phase = 'over'; GAME.won = true;
    GAME.overMsg = `${displayName(GAME.champ)} 拿下冠軍！你帶走 ${GAME.gold} 金幣。`;
    return;
  }
  if (isLastOfStage()) { GAME.cupRound++; GAME.matchIdx = 0; } else GAME.matchIdx++;
  startMatch();
}

// 結局評價：帶走的金幣是起始的幾倍
function cupRank(gold) {
  const k = gold / ECON.start;
  return k >= 5 ? 'S' : k >= 3 ? 'A' : k >= 1.5 ? 'B' : k >= 1 ? 'C' : 'D';
}
