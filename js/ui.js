'use strict';
// =====================================================================
// ui.js — 畫面（像商業遊戲一樣，每個功能一個畫面）
//   title 標題 → map 賽程 → lineup 選手休息室 → bet 下注 → plot 幕後操作
//   → fight 比賽 → result 結算 → (map …) → over 結局
// 所有畫面都從 GAME 重畫；比賽中只更新血條和實況
// =====================================================================

const $ = id => document.getElementById(id);
const UI = { screen: 'title', amount: 0, speed: 1, chg: {}, flash: new Set(), lastGold: null, targeting: null };
let _toastT = 0;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(_toastT); _toastT = setTimeout(() => t.classList.remove('show'), 1800); }
let _banT = 0;
function showBanner(text, ms = 1400) { const b = $('banner'); b.textContent = text; b.classList.add('show'); clearTimeout(_banT); _banT = setTimeout(() => b.classList.remove('show'), ms); }
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const teamOf = fid => TEAM[Math.max(0, GAME.field.findIndex(f => f.fid === fid))];
const oddsNow = fid => (GAME.closing || GAME.odds)[fid];
const hpScale = () => Math.max(...ACTIVE.map(k => SPECIES[k].hp)) * 1.4;
const coin = n => `<span class="coin"></span> ${n}`;

// ---------------------------------------------------------------------
// 選手頭像：用遊戲裡同一套點陣圖
// ---------------------------------------------------------------------
const _portraits = {};
function portraitURL(who, face = 1) {
  const sp = typeof who === 'string' ? who : who.sp, theme = typeof who === 'string' ? null : who.theme;
  const key = sp + face + (theme || ''); if (_portraits[key]) return _portraits[key];
  let W = 60, H = 50, B;
  if (isEngine(sp)) {                                                   // 引擎式：取待機第一幀，裁掉空白
    const E = ENGINES[sp], fr = engineFrame(sp, theme || E.themes[0], 'idle', 0);
    let x0 = fr.w, x1 = 0, y0 = fr.h, y1 = 0;
    for (let y = 0; y < fr.h; y++) for (let x = 0; x < fr.w; x++) if (fr.d[y * fr.w + x]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    W = x1 - x0 + 3; H = Math.max(y1 - y0 + 3, Math.round(W * .8)); B = new PixBuf(W, H);
    const oy = H - (y1 - y0 + 2);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const c = fr.d[y * fr.w + x]; if (c) B.set(face > 0 ? x - x0 + 1 : x1 - x + 1, y - y0 + oy, c); }
  } else {
    const S = SPECIES[sp]; B = new PixBuf(W, H);
    const b = { x: W / 2 + (sp === 'werewolf' ? -3 : 1) * face, y: H - 2, seed: 3, face, moving: false, onGround: true, flying: false, atkT: 0, berserk: false, stone: false, anim: 0, h: S.h, w: S.w };
    (SPRITES[sp] || SPRITES.generic)(B, b, 0); B.rim();
    if (SPRITES[sp + 'Eyes']) SPRITES[sp + 'Eyes'](B, b, 0);
    B.outline('#120c10');
  }
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(B.d.buffer.slice(0)), W, H), 0, 0);
  return (_portraits[key] = cv.toDataURL());
}

// ---------------------------------------------------------------------
// 畫面切換
// ---------------------------------------------------------------------
const SCREENS = { title: 'scTitle', bracket: 'scBracket', vs: 'scVs', map: 'scMap', lineup: 'scLineup', bet: 'scBet', plot: 'scPlot', fight: 'scFight', result: 'scResult', over: 'scOver' };
const RENDER = {};
function show(name) {
  UI.screen = name; UI.targeting = null;
  for (const [k, id] of Object.entries(SCREENS)) $(id).classList.toggle('on', k === name);
  const g = $('game');
  g.classList.toggle('dim', name !== 'fight');
  g.classList.toggle('notitle', name !== 'title');
  render();
}
function render() { renderHud(); RENDER[UI.screen] && RENDER[UI.screen]($(SCREENS[UI.screen])); }

function renderHud() {
  let html = '';
  const cup = GAME.mode === 'cup', total = cup ? 7 : ECON.rounds;
  for (let i = 1; i <= total; i++) {
    const done = i < GAME.round || (i === GAME.round && (GAME.phase === 'result' || GAME.phase === 'over'));
    if (i > 1) html += `<i class="pipline${cup && (i === 5 || i === 7) ? ' gap' : ''}"></i>`;
    const lbl = cup ? (i === 7 ? '🏆' : i <= 4 ? i : i - 4) : (i === ECON.rounds ? '🏆' : i);
    html += `<span class="pip ${done ? 'done' : i === GAME.round ? 'now' : ''}${cup ? ' small' : ''}" title="${cup ? matchLabel(i <= 4 ? 0 : i <= 6 ? 1 : 2, i <= 4 ? i - 1 : i - 5) : `第 ${i} 輪`}">${lbl}</span>`;
  }
  $('hudRound').innerHTML = html;
  $('hudTitle').textContent = { bracket: '對戰表', vs: GAME.mode === 'cup' ? matchLabel() : '', map: '賽程', lineup: '選手休息室', bet: '下注', plot: '幕後操作', fight: GAME.mode === 'cup' ? matchLabel() : isFinal() ? '冠軍戰' : `第 ${GAME.round} 輪`, result: '結算', over: '結局' }[UI.screen] || '';
  $('gold').textContent = GAME.gold ?? 0;
  if (UI.lastGold !== null && GAME.gold !== undefined && UI.lastGold !== GAME.gold) {
    const d = GAME.gold - UI.lastGold, el = $('goldDelta');
    el.textContent = (d > 0 ? '+' : '') + d; el.className = 'show ' + (d > 0 ? 'plus' : 'minus');
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 1500);
  }
  UI.lastGold = GAME.gold ?? null;
}

// ---------------------------------------------------------------------
// 共用片段
// ---------------------------------------------------------------------
function badges(f) {
  const b = [], iv = GAME.iv || { buff: {} };
  if (GAME.mode === 'cup') { if (f.wins) b.push(`<span class="badge hot">🏅 本屆 ${f.wins} 勝</span>`); }
  else if (f === GAME.champ) b.push(`<span class="badge hot">👑 衛冕者${f.streak >= 2 ? ` ${f.streak} 連勝` : ''}</span>`);
  else b.push('<span class="badge">🆕 挑戰者</span>');
  if (f.injury > 0.01) b.push(`<span class="badge bad">🩹 帶傷 −${Math.round(f.injury * 100)}%</span>`);
  const seen = GAME.mode === 'cup' && f.condKnown;
  if (GAME.scouted || seen) b.push(`<span class="badge ${f.cond === 'good' ? 'good' : f.cond === 'bad' ? 'bad' : ''}" title="${seen ? '上一場看到的' : '打聽到的'}">${seen ? '👀' : '🕵'} 狀態${COND[f.cond].label}</span>`);
  if (GAME.scouted && GAME.house && GAME.house.fid === f.fid) b.push('<span class="badge secret">🕶 莊家盯上</span>');
  if (iv.buff[f.fid]) b.push(`<span class="badge good">💪 加油 ×${iv.buff[f.fid]}</span>`);
  if (iv.mp && iv.mp[f.fid]) b.push('<span class="badge good">🔮 MP 全滿開場</span>');
  if (iv.frame && iv.frame.fid === f.fid) b.push(`<span class="badge secret">${iv.frame.kind === 'drug' ? '💊 已下藥' : '🧪 已陷害'}</span>`);
  return b.join('');
}
function counterLine(f) {
  const beats = ACTIVE.filter(o => (COUNTER[f.sp] || {})[o] > 1).map(o => SPECIES[o].name);
  const fears = ACTIVE.filter(o => (COUNTER[o] || {})[f.sp] > 1).map(o => SPECIES[o].name);
  if (!beats.length && !fears.length) return '';
  return `<div class="ftrait">${beats.length ? `<span class="plus">▲ 剋 ${beats.join('、')}</span>` : ''}${beats.length && fears.length ? '　' : ''}${fears.length ? `<span class="minus">▼ 怕 ${fears.join('、')}</span>` : ''}</div>`;
}
function statRow(f) {
  const st = publicStats(f), M = hpScale();
  return `<div class="statrow">
    <div class="st">血量 <b>${Math.round(st.hp)}</b><div class="meter"><i style="width:${st.hp / M * 100}%"></i>${f.injury > .01 ? `<i class="inj" style="right:${100 - st.hpMax / M * 100}%;width:${(st.hpMax - st.hp) / M * 100}%"></i>` : ''}</div></div>
    <div class="st">攻擊 <b>${st.dps.toFixed(0)}</b><div class="meter atk"><i style="width:${st.dps / 22 * 100}%"></i></div></div>
    <div class="st">速度 <b>${Math.round(st.spd)}</b><div class="meter spd"><i style="width:${st.spd / 110 * 100}%"></i></div></div>
  </div>`;
}
function skillBlock(sp, full) {
  const S = SPECIES[sp], A = S.active;
  return `<div class="skills">
    <div class="skill"><span class="sk pas">被動</span><b>${S.trait}</b><span class="sd">${S.desc}</span></div>
    ${A ? `<div class="skill"><span class="sk act">主動</span><b>${A.name}</b><span class="mpcd">MP ${A.mp}・CD ${A.cd} 秒</span>${full ? `<span class="sd">${A.desc}</span>` : ''}</div>` : ''}
  </div>`;
}
const record = f => `${f.wins ? `${f.wins} 勝` : '新人'} · 人氣 ${f.pop >= 1 ? '★'.repeat(Math.min(5, Math.round(f.pop))) : '—'}`;

// ---------------------------------------------------------------------
// 標題
// ---------------------------------------------------------------------
RENDER.title = el => {
  el.innerHTML = `<div class="logo"><h1>MythArenaBet</h1><p>奇幻鬥技場</p></div>
    <button class="btn gold huge" data-go="start">🏆 錦標賽（1 對 1）</button>
    <button class="btn big" data-go="startBrawl">⚔ 大亂鬥模式</button>
    <button class="btn big" data-go="rules">規則說明</button>
    <button class="btn big ghost" data-go="balance">平衡調整（開發用）</button>
    <div class="ver">雛形 v0.4 · ${ACTIVE.map(k => SPECIES[k].name).join('、')}</div>`;
};

// ---------------------------------------------------------------------
// 對戰表（錦標賽）
// ---------------------------------------------------------------------
const seedColor = f => TEAM[GAME.bracket[0].indexOf(f) % TEAM.length];
RENDER.bracket = el => {
  const B = GAME.bracket, curR = GAME.cupRound, curI = GAME.matchIdx, over = GAME.phase === 'over';
  const slot = (f, r) => {
    if (!f) return '<div class="bslot empty">？</div>';
    const won = B[r + 1] && B[r + 1].includes(f), lost = !won && f.out > 0;
    return `<div class="bslot${lost ? ' lost' : ''}${won ? ' won' : ''}" style="--team:${seedColor(f)}"><img src="${portraitURL(f)}" alt=""><span>${esc(f.name)}${won ? ' <i class="ok">✓</i>' : ''}<small>${SPECIES[f.sp].name}${f.injury > .01 && !lost ? ` · 🩹${Math.round(f.injury * 100)}%` : ''}${f.condKnown && !lost ? ` · <b class="cond ${f.cond}">${COND[f.cond].label}</b>` : ''}</small></span></div>`;
  };
  let cols = '';
  for (let r = 0; r < 3; r++) {
    const n = 4 >> r; let boxes = '';
    for (let i = 0; i < n; i++) {
      const now = !over && r === curR && i === curI;
      boxes += `<div class="bmatch${now ? ' now' : ''}">${now ? '<span class="bnow">下一場</span>' : ''}${slot(B[r][i * 2], r)}${slot(B[r][i * 2 + 1], r)}</div>`;
    }
    cols += `<div class="bcol"><h4>${CUP_STAGE[r]}</h4><div class="bbox">${boxes}</div></div>`;
  }
  const ch = B[3][0];
  cols += `<div class="bcol"><h4>冠軍</h4><div class="bbox"><div class="bchamp">${ch ? `<img src="${portraitURL(ch)}" alt=""><b>${esc(displayName(ch))}</b>` : '<span>🏆</span>'}</div></div></div>`;
  const [a, b] = GAME.field;
  const fee = curR === 0 ? `<span class="sub">　🏟 8 強打完要繳場地費 <b>${ECON.cupFee}</b></span>` : '';
  el.innerHTML = `<div class="shead"><div><h2 class="title">對戰表</h2><p class="sub">8 位選手 1 對 1 淘汰賽。每場都可以下注，也可以觀望。</p></div></div>
    <div class="bracket">${cols}</div>
    <div class="panel nextbar">
      <div class="nm">下一場 <b>${matchLabel()}</b>：<b>${esc(a.name)}</b>（${SPECIES[a.sp].name}） vs <b>${esc(b.name)}</b>（${SPECIES[b.sp].name}）${fee}</div>
      <button class="btn gold big" data-go="vs">前往對戰 →</button>
    </div>`;
};

// ---------------------------------------------------------------------
// VS 畫面（錦標賽）：左右兩位選手，選一邊押、或觀望
// ---------------------------------------------------------------------
RENDER.vs = el => {
  const side = (f, i) => `
    <div class="panel vscard ${i ? 'r' : 'l'}" style="--team:${seedColor(f)}">
      <div class="hero"><img src="${portraitURL(f, i ? -1 : 1)}" alt=""></div>
      <h2>${esc(displayName(f))}</h2><div class="rec">${record(f)}</div>
      ${statRow(f)}
      ${skillBlock(f.sp, true)}
      <div class="fbadges">${badges(f)}</div>
      <div class="vsfoot"><div class="vsodds"><small>預估賠率</small><b>${GAME.odds[f.fid].toFixed(1)}</b></div>
      <button class="btn gold big" data-pickfid="${f.fid}">押 ${esc(f.name)}</button></div>
    </div>`;
  const scout = GAME.scouted
    ? `<div class="scoutmsg">🕵 ${GAME.house ? `聽說莊家盯上了 <b>${esc(fighter(GAME.house.fid).name)}</b>。` : '這場莊家好像沒有動作。'}狀態已經標在卡片上。</div>`
    : `<button class="btn" data-go="scout" ${GAME.gold < ECON.scout ? 'disabled' : ''}>🕵 ${GAME.field.every(f => f.condKnown) ? '打聽莊家動向' : '打聽'}　${coin(ECON.scout)}</button>`;
  el.innerHTML = `${side(GAME.field[0], 0)}
    <div class="vsmid"><div class="vsstage">${matchLabel()}</div><div class="vs">VS</div>${scout}
      <button class="btn ghost" data-go="watch">👀 觀望這場</button>
      <button class="btn ghost" data-go="bracket">← 對戰表</button></div>
    ${side(GAME.field[1], 1)}`;
};

// ---------------------------------------------------------------------
// 賽程
// ---------------------------------------------------------------------
RENDER.map = el => {
  let road = '';
  for (let i = 1; i <= ECON.rounds; i++) {
    const cls = i < GAME.round ? 'done' : i === GAME.round ? 'now' : '';
    if (i > 1) road += `<i class="link ${i <= GAME.round ? 'done' : ''}"></i>`;
    const label = i === ECON.rounds ? '冠軍戰' : i === ECON.feeRound ? `繳場地費 ${ECON.fee}` : `${FIELD_COUNT[i - 1]} 人亂鬥`;
    road += `<div class="node ${cls}"><div class="disc">${i < GAME.round ? '✓' : i === ECON.rounds ? '🏆' : i === ECON.feeRound ? '🏟' : i}</div><small>${label}</small></div>`;
  }
  const c = GAME.champ;
  const champBox = c
    ? `<div class="minfo"><h4>👑 衛冕者</h4><div class="row"><img src="${portraitURL(c)}" alt=""><div><b>${esc(displayName(c))}</b><div class="sub">${c.wins} 勝${c.streak >= 2 ? ` · ${c.streak} 連勝` : ''}${c.injury > .01 ? ` · 帶傷 −${Math.round(c.injury * 100)}%` : ''}</div></div></div></div>`
    : `<div class="minfo"><h4>👑 衛冕者</h4><b>還沒有</b><div class="sub">第一輪全部都是新人</div></div>`;
  const toFee = ECON.feeRound - GAME.round;
  const feeBox = toFee >= 0
    ? `<div class="minfo"><h4>🏟 場地費</h4><div class="big">${ECON.fee}</div><div class="sub">${toFee === 0 ? '<b class="minus">這一輪結束就要繳！</b>' : `第 ${ECON.feeRound} 輪結束時繳`}</div></div>`
    : `<div class="minfo"><h4>🏆 目標</h4><div class="big">撐過冠軍戰</div><div class="sub">贏得越多越好</div></div>`;
  el.innerHTML = `<div class="panel mapbox">
    <h2 class="title">${isFinal() ? '🏆 冠軍戰' : `第 ${GAME.round} 輪`}</h2>
    <p class="sub">${GAME.field.length} 位選手大亂鬥，最後站著的贏。輸的選手直接淘汰。</p>
    <div class="road">${road}</div>
    <div class="mapinfo">${champBox}
      <div class="minfo"><h4>⚔ 本輪</h4><div class="big">${GAME.field.length} 位</div><div class="sub">${GAME.champ ? `衛冕者 vs ${GAME.field.length - 1} 位挑戰者` : '全部都是新人'}</div></div>
      ${feeBox}</div>
    <button class="btn gold huge" data-go="lineup">進入選手休息室 →</button>
  </div>`;
};

// ---------------------------------------------------------------------
// 選手休息室
// ---------------------------------------------------------------------
RENDER.lineup = el => {
  const scout = GAME.scouted
    ? `<div class="scoutmsg">🕵 ${GAME.house ? `聽說莊家盯上了 <b>${esc(displayName(fighter(GAME.house.fid)))}</b>，比賽中可能會出事。` : '這輪莊家好像沒有動作。'}每個人的狀態已經標在卡片上。</div>`
    : `<button class="btn" data-go="scout" ${GAME.gold < ECON.scout ? 'disabled' : ''}>🕵 找情報販子打聽　${coin(ECON.scout)}</button>`;
  const cards = GAME.field.map((f, i) => `
    <button class="fcard" data-fid="${f.fid}" style="--team:${TEAM[i]}">
      <div class="top"><img src="${portraitURL(f)}" alt="">
        <div class="fname">${esc(displayName(f))}<small>${record(f)}</small></div>
        <div class="oddsbig"><b>${GAME.odds[f.fid].toFixed(1)}</b><small>預估賠率</small></div></div>
      ${statRow(f)}
      ${skillBlock(f.sp, false)}
      ${counterLine(f)}
      <div class="fbadges">${badges(f)}</div>
    </button>`).join('');
  el.innerHTML = `<div class="shead"><div><h2 class="title">選手休息室</h2><p class="sub">點一位選手，查看並下注。賠率越高，代表大家越不看好。</p></div><div class="scout">${scout}</div></div>
    <div class="grid ${GAME.field.length === 4 ? 'n4' : ''}">${cards}</div>`;
};

// ---------------------------------------------------------------------
// 下注
// ---------------------------------------------------------------------
RENDER.bet = el => {
  const f = fighter(GAME.pick), odds = GAME.odds[f.fid], S = SPECIES[f.sp];
  const min = Math.min(ECON.minBet, GAME.gold), max = GAME.gold;
  UI.amount = clamp(UI.amount || Math.max(min, Math.round(max * .3 / 5) * 5), min, max);
  el.innerHTML = `
    <div class="panel betL" style="--team:${teamOf(f.fid)}">
      <div class="hero"><img src="${portraitURL(f)}" alt=""></div>
      <h2>${esc(displayName(f))}</h2><div class="rec">${record(f)}</div>
      ${statRow(f)}
      ${skillBlock(f.sp, true)}
      ${counterLine(f)}
      <div class="fbadges">${badges(f)}</div>
    </div>
    <div class="panel betR">
      <h3>預估賠率</h3>
      <div class="oddsHuge">${odds.toFixed(1)}<small>倍</small></div>
      <div class="amtbox">
        <div class="amtrow"><input type="range" id="amtRange" min="${min}" max="${max}" step="1" value="${UI.amount}"><div class="amtval"><span class="coin"></span> <span id="amtVal">${UI.amount}</span></div></div>
        <div class="chips"><button class="chip" data-amt="min">最低</button><button class="chip" data-amt=".25">1/4</button><button class="chip" data-amt=".5">一半</button><button class="chip" data-amt="1">全押</button></div>
        <div class="winrow"><span>押中預估可拿</span><b id="winEst">${Math.floor(UI.amount * odds)}</b></div>
      </div>
      <div class="warn">⚠ 還沒封盤：下注後你做的<b>公開</b>介入會讓賠率變動，<b>開賽那一刻的賠率才算數</b>。</div>
      <div class="betbtns"><button class="btn big ghost" data-go="back">← 換人</button><button class="btn gold big" data-go="confirmBet">確定下注</button></div>
    </div>`;
};
function setAmount(v, from) {
  const min = Math.min(ECON.minBet, GAME.gold);
  UI.amount = clamp(Math.floor(v) || min, min, GAME.gold);
  if (from !== 'range' && $('amtRange')) $('amtRange').value = UI.amount;
  if ($('amtVal')) $('amtVal').textContent = UI.amount;
  if ($('winEst')) $('winEst').textContent = Math.floor(UI.amount * GAME.odds[GAME.pick]);
}

// ---------------------------------------------------------------------
// 幕後操作
// ---------------------------------------------------------------------
const ITEMS_CUP = [
  { k: 'mp', ic: '🔮', nm: '偷灌 MP', pub: true, target: true, ds: () => '指定選手開場 MP 全滿，一開打就能放技能。' },
  { k: 'drug', ic: '💊', nm: '下藥', pub: false, target: true, ds: () => `對手開場暈 2 秒、MP 歸零、技能冷卻變 1.6 倍。${Math.round(ECON.frameCatch * 100)}% 會被抓，罰 ${ECON.frameFine}。` },
  { k: 'bribe', ic: '🧑‍⚖️', nm: '買通裁判', pub: false, ds: () => `比賽中判對手犯規兩次。${Math.round(ECON.bribeCatch * 100)}% 被抓 → 賭金沒收。` },
  { k: 'lava', ic: '🌋', nm: '提早放岩漿', pub: true, ds: () => `岩漿 ${ARENA.lavaEarly} 秒就開始升（平常 ${ARENA.lavaStart} 秒）。會飛的比較有利。` },
];
const itemList = () => GAME.mode === 'cup' ? ITEMS_CUP : ITEMS;
const ITEMS = [
  { k: 'buff', ic: '💪', nm: '加油打氣', pub: true, target: true, ds: () => '指定選手攻擊、血量 +20%。同一位最多 2 次。' },
  { k: 'frame', ic: '🧪', nm: '陷害', pub: false, target: true, ds: () => `讓一名對手開賽時少 25% 血。${Math.round(ECON.frameCatch * 100)}% 會被抓，罰 ${ECON.frameFine}。` },
  { k: 'bribe', ic: '🧑‍⚖️', nm: '買通裁判', pub: false, ds: () => `比賽中判對手犯規兩次。${Math.round(ECON.bribeCatch * 100)}% 被抓 → 賭金沒收。` },
  { k: 'lava', ic: '🌋', nm: '提早放岩漿', pub: true, ds: () => `岩漿 ${ARENA.lavaEarly} 秒就開始升（平常 ${ARENA.lavaStart} 秒）。會飛的比較有利。` },
];
RENDER.plot = el => {
  const T = UI.targeting, mine = GAME.bet.fid;
  const rows = GAME.field.map((f, i) => {
    const chg = UI.chg[f.fid], ok = T ? !canBuy(T, f.fid) : false;
    return `<button class="brow${f.fid === mine ? ' mine' : ''}${T ? (ok ? ' ok' : ' no') : ''}${UI.flash.has(f.fid) ? ' flash' : ''}" data-fid="${f.fid}" style="--team:${TEAM[i]}" ${T ? '' : 'tabindex="-1"'}>
      <span class="bar"></span><img src="${portraitURL(f)}" alt="">
      <span class="nm">${esc(displayName(f))}<small>${badges(f).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()}</small></span>
      <span class="od"><b>${GAME.odds[f.fid].toFixed(1)}</b>${chg ? `<small class="${chg < 0 ? 'dn' : 'up'}">${chg < 0 ? '▼' : '▲'} ${Math.abs(chg).toFixed(1)}</small>` : '<small>&nbsp;</small>'}</span>
    </button>`;
  }).join('');
  const iv = GAME.iv;
  const items = itemList().map(it => {
    const bought = it.k === 'bribe' ? iv.bribe : it.k === 'lava' ? iv.lava : it.k === 'frame' || it.k === 'drug' ? !!iv.frame : false;
    const dis = bought || GAME.gold < ECON[it.k];
    return `<button class="item${bought ? ' bought' : ''}${T === it.k ? ' active' : ''}" data-item="${it.k}" ${dis ? 'disabled' : ''}>
      <span class="ic">${it.ic}</span><span class="nm">${it.nm} <span class="tag ${it.pub ? 'pub' : 'sec'}">${it.pub ? '公開' : '秘密'}</span></span>
      <span class="ds">${it.ds()}</span><span class="pr"><span class="coin"></span>${ECON[it.k]}</span></button>`;
  }).join('');
  const hint = T ? `<div class="hint target">👈 在左邊的賠率看板點一位選手來「${itemList().find(i => i.k === T).nm}」。再按一次道具可以取消。</div>`
    : '<div class="hint"><span class="tag pub">公開</span> 大家都看得到，賠率會跟著變。　<span class="tag sec">秘密</span> 賠率不變，但可能被抓。</div>';
  const f = fighter(mine), odds = GAME.odds[mine];
  el.innerHTML = `<div class="shead"><div><h2 class="title">幕後操作</h2><p class="sub">開賽前最後的機會。不做任何事也可以直接開賽。</p></div></div>
    <div class="panel board${T ? ' targeting' : ''}"><h3>賠率看板</h3>${rows}</div>
    <div class="panel shop"><h3>可以做的事</h3><div class="items">${items}</div>${hint}</div>
    <div class="panel plotbar">
      <div class="who"><img src="${portraitURL(f)}" alt=""><div>你押了 <b>${GAME.bet.amount}</b> 在 <b>${esc(displayName(f))}</b><br><span class="sub">目前賠率 ${odds.toFixed(1)}${odds !== GAME.bet.oddsAtBet ? `（下注時 ${GAME.bet.oddsAtBet.toFixed(1)}）` : ''} · 押中可拿 </span><b class="pay">${Math.floor(GAME.bet.amount * odds)}</b></div></div>
      <button class="btn gold huge" data-go="fight">🔔 開賽（封盤）</button>
    </div>`;
  UI.flash.clear();
};
function act(kind, fid) {
  const before = { ...GAME.odds };
  const err = buyIntervention(kind, fid);
  if (err) return toast(err);
  const name = fid ? displayName(fighter(fid)) : '';
  toast({ buff: `💪 幫 ${name} 加油！`, mp: `🔮 偷偷幫 ${name} 灌滿 MP`, drug: `💊 在 ${name} 的水裡下了藥…`, frame: `🧪 偷偷對 ${name} 下手了…`, bribe: '🧑‍⚖️ 裁判收下了紅包', lava: '🌋 岩漿會提早放' }[kind]);
  UI.chg = {};
  for (const f of GAME.field) { const d = Math.round((GAME.odds[f.fid] - before[f.fid]) * 10) / 10; if (d) { UI.chg[f.fid] = d; UI.flash.add(f.fid); } }
  UI.targeting = null;
  rebuildPreview(); render();
}

// ---------------------------------------------------------------------
// 比賽
// ---------------------------------------------------------------------
RENDER.fight = el => {
  const mine = GAME.bet ? GAME.bet.fid : null;
  const chips = GAME.field.map((f, i) => `<div class="fchip${f.fid === mine ? ' mine' : ''}" data-fid="${f.fid}" style="--team:${TEAM[i]}">
    <img src="${portraitURL(f)}" alt=""><span class="n">${esc(f.name)}</span><span class="hp"><i style="width:100%"></i></span><span class="mp"><i style="width:0%"></i></span></div>`).join('');
  const odds = mine ? GAME.closing[mine] : 0;
  const duel = GAME.field.length === 2;
  el.innerHTML = `<div class="fhud${duel ? ' duel' : ''}">${duel ? chips.replace('</div><div class="fchip', '</div><div class="fvs">VS</div><div class="fchip') : chips}</div>
    <div class="fbottom">
      <div class="fbet">${mine ? `押 <b>${esc(fighter(mine).name)}</b> ${GAME.bet.amount} × ${odds.toFixed(1)} → <b class="pay">${Math.floor(GAME.bet.amount * odds)}</b>` : '👀 觀戰中，沒有下注'}</div>
      <div class="ticker" id="ticker"></div>
      <div class="fctl">${[1, 2, 4].map(s => `<button data-speed="${s}" class="${UI.speed === s ? 'on' : ''}">${s}x</button>`).join('')}<button data-go="skip">⏭ 跳過</button></div>
    </div>`;
};
function updateLive(F) {
  for (const el of document.querySelectorAll('.fchip')) {
    const fid = +el.dataset.fid, bodies = F.bodies.filter(b => b.fid === fid), main = bodies.find(b => !b.mini);
    if (!main) continue;
    el.querySelector('.hp i').style.width = Math.max(0, main.hp / main.maxHp * 100) + '%';
    const A = main.S.active, mp = el.querySelector('.mp i');
    if (mp) { mp.style.width = main.mp / MP_MAX * 100 + '%'; mp.parentNode.classList.toggle('ready', !!A && main.mp >= A.mp && main.scd <= 0); }
    el.classList.toggle('casting', !!main.skill);
    el.classList.toggle('out', bodies.every(b => b.dead));
  }
}
function tick(ev) {
  const T = $('ticker'); if (!T) return;
  const d = document.createElement('div');
  d.className = 'tick' + (ev.type === 'big' ? ' big' : '');
  d.textContent = ev.text;
  T.appendChild(d);
  while (T.children.length > 1) T.firstChild.remove();
  [...T.children].forEach((c, i, a) => c.classList.toggle('old', i < a.length - 1));
  clearTimeout(d._t); d._t = setTimeout(() => d.remove(), 4000);
}

// ---------------------------------------------------------------------
// 結算
// ---------------------------------------------------------------------
RENDER.result = el => {
  const R = GAME.result, w = fighter(R.winner), net = GAME.gold - GAME.roundStartGold, sp = GAME.spend;
  const extra = [];
  if (R.nick) extra.push(`🏅 ${esc(SPECIES[w.sp].name)}・${esc(w.name)} 得到綽號「${esc(w.nick)}」`);
  const cup = GAME.mode === 'cup';
  if (cup && R.next) extra.push(`➡ ${esc(w.name)} ${R.next}`);
  if (R.eliminated.length) extra.push(`❌ 淘汰：${R.eliminated.map(f => esc(f.name)).join('、')}`);
  if (!cup && GAME.round + 1 === ECON.feeRound) extra.push(`⚠ 下一輪結束要繳場地費 ${ECON.fee}`);
  if (cup && GAME.cupRound === 0 && GAME.matchIdx === 2) extra.push(`⚠ 下一場打完要繳場地費 ${ECON.cupFee}`);
  if (R.fail) extra.push(`<b class="minus">💀 ${esc(R.fail)}</b>`);
  el.innerHTML = `<div class="panel resbox">
    <h2 class="title">${cup ? `${matchLabel()} 結果` : isFinal() ? '冠軍戰結果' : `第 ${GAME.round} 輪結果`}</h2>
    ${R.upset ? '<div class="upset">⚡ 爆 冷 ⚡</div>' : ''}
    <div class="champ" style="--team:${teamOf(w.fid)}"><div class="crown">👑</div><img src="${portraitURL(w)}" alt=""><b>${esc(displayName(w))}</b><small>封盤賠率 ${R.odds.toFixed(1)} 倍 · ${Math.round(R.time)} 秒</small></div>
    <div>
      <div class="net ${net >= 0 ? 'plus' : 'minus'}" id="netNum" data-to="${net}">${net >= 0 ? '+' : ''}0</div>
      <div class="ledger"><span>收入 <b class="plus">+${R.payout}</b></span>${sp.bet ? `<span>下注 <b>−${sp.bet}</b></span>` : ''}${sp.iv ? `<span>介入 <b>−${sp.iv}</b></span>` : ''}${sp.scout ? `<span>打聽 <b>−${sp.scout}</b></span>` : ''}${R.fine ? `<span>罰款 <b>−${R.fine}</b></span>` : ''}${R.fee ? `<span>場地費 <b>−${R.fee}</b></span>` : ''}</div>
      <ul class="reslines">${R.lines.map(l => `<li>${esc(l)}</li>`).join('')}${extra.map(l => `<li>${l}</li>`).join('')}</ul>
    </div>
    <button class="btn gold huge" data-go="next">${R.fail ? '看結局' : cup ? (GAME.cupRound === 2 ? '看結局' : '回到對戰表 →') : GAME.round >= ECON.rounds ? '看結局' : GAME.round + 1 === ECON.rounds ? '前往冠軍戰 →' : '繼續 →'}</button>
  </div>`;
  // 數字跳動
  const n = $('netNum'), to = net, t0 = performance.now();
  const step = now => { const k = Math.min(1, (now - t0) / 700), v = Math.round(to * (1 - Math.pow(1 - k, 3))); n.textContent = (v >= 0 ? '+' : '') + v; if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
};

// ---------------------------------------------------------------------
// 結局
// ---------------------------------------------------------------------
RENDER.over = el => {
  if (GAME.mode === 'cup') return renderCupOver(el);
  const rows = GAME.history.map(h => `<tr><td>${h.round === ECON.rounds ? '🏆' : h.round}</td><td>${esc(displayName(fighter(h.winner)))}</td><td>${h.odds.toFixed(1)}</td><td>${h.bet === h.winner ? '<span class="plus">✓ 押中</span>' : '<span class="minus">✗</span>'}</td><td>${h.payout || '—'}</td></tr>`).join('');
  el.innerHTML = `<div class="panel overbox">
    <h2 class="title">${GAME.won ? '🏆 通關！' : '💀 遊戲結束'}</h2>
    <p class="sub" style="font-size:18px">${esc(GAME.overMsg)}</p>
    <table><tr><th>輪</th><th>冠軍</th><th>賠率</th><th>你</th><th>收入</th></tr>${rows || '<tr><td colspan="5">—</td></tr>'}</table>
    <div class="btns"><button class="btn gold big" data-go="start">↻ 再玩一次</button><button class="btn big ghost" data-go="title">回標題</button></div>
  </div>`;
};

function renderCupOver(el) {
  const rows = GAME.history.map(h => `<tr><td>${h.label}</td><td>${esc(fighter(h.winner).name)} <span class="sub">勝</span> ${esc(fighter(h.loser).name)}</td><td>${h.odds.toFixed(1)}</td><td>${h.bet == null ? '<span class="sub">觀望</span>' : h.bet === h.winner ? `<span class="plus">✓ +${h.payout}</span>` : `<span class="minus">✗ −${h.stake}</span>`}</td></tr>`).join('');
  const ch = GAME.champ, rank = GAME.won ? cupRank(GAME.gold) : '—';
  el.innerHTML = `<div class="panel overbox cup">
    <h2 class="title">${GAME.won ? '🏆 錦標賽結束' : '💀 遊戲結束'}</h2>
    <p class="sub" style="font-size:18px">${esc(GAME.overMsg)}</p>
    ${GAME.won ? `<div class="cupend"><div class="champ" style="--team:${seedColor(ch)}"><div class="crown">👑</div><img src="${portraitURL(ch)}" alt=""><b>${esc(displayName(ch))}</b></div>
      <div class="rank"><small>評價</small><b class="r${rank}">${rank}</b><small>帶走 ${GAME.gold} 金幣（起始 ${ECON.start}）</small></div></div>` : ''}
    <table><tr><th>場次</th><th>結果</th><th>賠率</th><th>你</th></tr>${rows || '<tr><td colspan="4">—</td></tr>'}</table>
    <div class="btns"><button class="btn gold big" data-go="start">↻ 再玩一次</button><button class="btn big ghost" data-go="title">回標題</button></div>
  </div>`;
}

// ---------------------------------------------------------------------
// 對話框：規則、選單
// ---------------------------------------------------------------------
function dialog(html) { const d = $('dialog'); d.innerHTML = html; d.hidden = false; }
const closeDialog = () => { $('dialog').hidden = true; };
function showRules() {
  const tri = ACTIVE.filter(a => ACTIVE.some(b => (COUNTER[a] || {})[b] > 1)).map(a => `${SPECIES[a].name} 剋 ${ACTIVE.filter(b => COUNTER[a][b] > 1).map(b => SPECIES[b].name).join('、')}`).join('；');
  const cup = GAME.mode !== 'brawl';
  dialog(`<div class="panel dbox"><h2>規則${cup ? '（錦標賽）' : '（大亂鬥）'}</h2><ul>
    ${cup ? `<li>8 位選手 1 對 1 淘汰賽：8 強 → 4 強 → 決賽，一局 7 場。晉級的選手會帶著傷進下一輪。</li>
    <li>每場：<b>對戰表 → VS → 下注（或觀望）→ 幕後操作 → 開賽 → 結算</b>。押中拿「賭金 × 封盤賠率」。</li>
    <li>8 強打完要繳場地費 ${ECON.cupFee}。打完決賽依帶走的金幣評價（S～D）。</li>
    <li><b>狀態整屆固定</b>。看完一場比賽（有押、觀望都算）就會知道兩邊的狀態（👀）。賠率不反映狀態，先觀望再押是一種策略。</li>`
    : `<li>一局 ${ECON.rounds} 輪，每輪大亂鬥，<b>最後站著的贏</b>。輸的選手直接淘汰，冠軍下一輪回來衛冕。</li>
    <li>每輪：<b>選手休息室 → 下注 → 幕後操作 → 開賽 → 結算</b>。押中拿「賭金 × 封盤賠率」。</li>
    <li>第 ${ECON.feeRound} 輪結束要繳場地費 ${ECON.fee}。</li>`}
    <li><b>賠率開賽才封盤</b>：下注後的公開介入會讓賠率變動；秘密介入不影響賠率，但可能被抓。</li>
    ${tri ? `<li><b>相剋</b>：${tri}。打到被剋的對手傷害大增。</li>` : ''}
    <li>錢少於最低下注 ${ECON.minBet} 就結束。</li>
    <li>莊家有時會對熱門選手動手腳，冷門常常會爆。花錢打聽可以先知道。</li>
    <li>每位選手有<b>被動</b>和<b>主動技能</b>。主動技能要消耗 MP（自然回復，打人、被打也會回），放完有冷卻時間。頭上的紫色條就是 MP，亮起來代表可以放了。</li>
    <li>${ARENA.lavaStart} 秒後岩漿從下面升上來，大家只能往平台上逃。</li>
  </ul><button class="btn gold big" data-go="closeDialog">知道了</button></div>`);
}
function showMenu() {
  dialog(`<div class="panel menulist"><h2 style="margin:0 0 6px;text-align:center">選單</h2>
    <button class="btn big gold" data-go="closeDialog">繼續</button>
    <button class="btn big" data-go="rules">規則說明</button>
    <button class="btn big" data-go="balance">平衡調整（開發用）</button>
    <button class="btn big ghost" data-go="quit">放棄這局，回標題</button></div>`);
}

// ---------------------------------------------------------------------
// 事件
// ---------------------------------------------------------------------
const GO = {
  start() { UI.lastGold = null; newCup(); rebuildPreview(); closeDialog(); show('bracket'); },
  startBrawl() { UI.lastGold = null; newRun(); rebuildPreview(); closeDialog(); show('map'); },
  bracket() { show('bracket'); },
  vs() { show('vs'); },
  back() { show(GAME.mode === 'cup' ? 'vs' : 'lineup'); },
  watch() { watchMatch(); beginFight(); show('fight'); },
  title() { show('title'); },
  rules: showRules,
  balance() { closeDialog(); openBalance(); },
  closeDialog,
  quit() { closeDialog(); if (confirm('放棄這一局？')) { PREVIEW = null; LIVE = null; show('title'); } },
  lineup() { show('lineup'); },
  scout() { const e = doScout(); if (e) return toast(e); toast('🕵 打聽到消息了'); render(); },
  confirmBet() {
    const e = placeBet(GAME.pick, UI.amount); if (e) return toast(e);
    UI.chg = {}; showBanner(`押下 ${UI.amount}！`, 900); show('plot');
  },
  fight() { beginFight(); show('fight'); },
  skip() { skipFight(); },
  next() {
    UI.chg = {}; UI.amount = 0;
    nextRound();
    if (GAME.phase === 'over') return show('over');
    rebuildPreview(); show(GAME.mode === 'cup' ? 'bracket' : 'map');
  },
};
function bindUI() {
  $('game').addEventListener('click', ev => {
    const go = ev.target.closest('[data-go]');
    if (go && !go.disabled) { GO[go.dataset.go](); return; }
    const card = ev.target.closest('.fcard');
    if (card) { GAME.pick = +card.dataset.fid; UI.amount = 0; show('bet'); return; }
    const pk = ev.target.closest('[data-pickfid]');
    if (pk) { GAME.pick = +pk.dataset.pickfid; UI.amount = 0; show('bet'); return; }
    const chip = ev.target.closest('[data-amt]');
    if (chip) { setAmount(chip.dataset.amt === 'min' ? ECON.minBet : Math.floor(GAME.gold * +chip.dataset.amt)); return; }
    const item = ev.target.closest('[data-item]');
    if (item && !item.disabled) {
      const it = itemList().find(i => i.k === item.dataset.item);
      if (it.target) { UI.targeting = UI.targeting === it.k ? null : it.k; render(); }
      else act(it.k);
      return;
    }
    const row = ev.target.closest('.brow');
    if (row && UI.targeting) { act(UI.targeting, +row.dataset.fid); return; }
    const sp = ev.target.closest('[data-speed]');
    if (sp) { UI.speed = +sp.dataset.speed; document.querySelectorAll('[data-speed]').forEach(b => b.classList.toggle('on', b === sp)); }
  });
  $('game').addEventListener('input', ev => { if (ev.target.id === 'amtRange') setAmount(+ev.target.value, 'range'); });
  $('menuBtn').onclick = showMenu;
  window.addEventListener('keydown', ev => {
    if (ev.key !== 'Escape') return;
    if (!$('dialog').hidden) closeDialog();
    else if (UI.targeting) { UI.targeting = null; render(); }
    else if (UI.screen === 'bet') GO.back();
  });
}
function onBalanceChanged() {
  if (GAME.phase === 'bet' || GAME.phase === 'intervene') { computeOdds(); rebuildPreview(); }
  if (UI.screen !== 'fight') render();
}
