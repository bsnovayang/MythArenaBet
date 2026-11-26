'use strict';
// =====================================================================
// main.js — 遊戲畫框縮放、主迴圈、正式比賽的推進
// 畫框固定 1280×720 設計尺寸（= 像素畫面 640×360 的 2 倍），整體等比縮放到視窗
// =====================================================================

const canvas = $('cv'), ctx = canvas.getContext('2d');
const SMALL = document.createElement('canvas'); SMALL.width = PXW; SMALL.height = PXH;
const sctx = SMALL.getContext('2d'), IMG = sctx.createImageData(PXW, PXH);
const IMG32 = new Uint32Array(IMG.data.buffer);
let K = 2;                                                            // 畫布每個設計 px 對應幾個實際像素 ×2

function resize() {
  const s = Math.min(innerWidth / 1280, innerHeight / 720);
  $('game').style.setProperty('--s', s);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  K = clamp(Math.round(2 * s * dpr), 2, 6);                           // 像素畫面整數倍放大
  canvas.width = PXW * K; canvas.height = PXH * K;
}
window.addEventListener('resize', resize);
$('game').addEventListener('scroll', e => { e.target.scrollTop = 0; e.target.scrollLeft = 0; });   // 保險：畫框永遠不捲動

// ---------------------------------------------------------------------
// 比賽：開賽前是靜止的預覽，開賽後是正式比賽
// ---------------------------------------------------------------------
let PREVIEW = null, LIVE = null, overWait = 0, hype = 0;
const FX = [];                                                        // 飄字：傷害、回血
const colorMap = () => { const m = {}; GAME.field.forEach((f, i) => m[f.fid] = TEAM[i]); return m; };

function rebuildPreview() {
  if (GAME.phase !== 'bet' && GAME.phase !== 'intervene') return;
  PREVIEW = createFight(GAME.field.map(f => entryFor(f, true)), { seed: 1, live: false });
  LIVE = null;
}

function beginFight() {
  LIVE = startFight(); overWait = 0; hype = .3; FX.length = 0;
  setTimeout(() => showBanner(isFinal() ? '🏆 冠軍戰 開賽！' : '🔔 開賽！', 1100), 150);
}

function drainEvents(F, quiet) {
  for (const ev of F.events) {
    if (ev.type === 'skillname') {
      if (!quiet) FX.push({ x: ev.x, y: ev.y, txt: `「${ev.name}」`, col: SPECIES[ev.sp].active.color, big: true, skill: true, t: 0 });
      hype = Math.min(1, hype + .15);
    } else if (ev.type === 'dmg' || ev.type === 'heal') {
      if (!quiet) FX.push({ x: ev.x, y: ev.y, txt: (ev.type === 'heal' ? '+' : '') + Math.round(ev.val) + (ev.tag === '俯衝' || ev.tag === '剋！' || ev.tag === '擋下' ? ' ' + ev.tag : ''), col: ev.type === 'heal' ? '#7dff9a' : ev.tag === '擋下' ? '#b8b2a6' : ev.crit ? '#ffd23a' : ev.tag ? '#ff9a5a' : '#ffffff', big: ev.crit || !!ev.tag, t: 0 });
      if (ev.crit) hype = Math.min(1, hype + .25);
    } else {
      if (!quiet) tick(ev);
      if (ev.type === 'big' && !quiet && !ev.text.startsWith('🏆')) showBanner(ev.text.replace(/（.*?）/g, '').replace(/[！!].*$/, '！'), 1200);
      hype = Math.min(1, hype + (ev.type === 'out' ? .4 : ev.type === 'big' ? .3 : .08));
    }
  }
  F.events.length = 0;
}

function finishLive() {
  const R = finishFight(LIVE);
  show('result');
  if (R.upset) showBanner('⚡ 爆冷！', 1600);
}

function skipFight() {
  if (GAME.phase !== 'fight' || !LIVE) return;
  while (!LIVE.over) stepFightDt(LIVE, STEP);
  drainEvents(LIVE, true);
  overWait = 99;
}

// ---------------------------------------------------------------------
// 主迴圈
// ---------------------------------------------------------------------
let last = performance.now(), acc = 0, liveTick = 0;
function frame(now) {
  const real = Math.min(.1, (now - last) / 1000); last = now;
  const t = now / 1000;
  if (GAME.phase === 'fight' && LIVE) {
    if (!LIVE.over) {
      acc += real * UI.speed; let n = 0;
      while (acc >= STEP && n < 40) { stepFightDt(LIVE, STEP); acc -= STEP; n++; }
      drainEvents(LIVE);
    } else {
      for (const b of LIVE.bodies) if (b.dead) b.deadT += real;
      overWait += real;
      if (overWait > 1.8) finishLive();
    }
    liveTick += real; if (liveTick > .1) { liveTick = 0; updateLive(LIVE); }
  } else if (PREVIEW) for (const b of PREVIEW.bodies) b.anim += real;
  hype = Math.max(GAME.phase === 'fight' ? .15 : 0, hype - real * .25);
  draw(t, real);
  requestAnimationFrame(frame);
}

function draw(t, real) {
  const F = UI.screen === 'title' ? null : (GAME.phase === 'fight' || GAME.phase === 'result') && LIVE ? LIVE : PREVIEW;
  renderPixels(F, t, { hype: UI.screen === 'title' ? .2 : hype, colors: F ? colorMap() : {} });
  IMG32.set(PXB.d);
  sctx.putImageData(IMG, 0, 0);
  ctx.imageSmoothingEnabled = false;
  const sh = F && F.shake > 0 ? F.shake * 14 * K : 0;                // 畫面震動
  if (sh) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.drawImage(SMALL, sh ? (Math.random() - .5) * sh : 0, sh ? (Math.random() - .5) * sh : 0, canvas.width, canvas.height);
  if (!F) return;
  const u = K / 2;                                                    // 設計 px → 畫布 px
  ctx.textAlign = 'center';
  // 名字（比賽中也顯示，方便對照下面的選手列）
  ctx.textBaseline = 'bottom';
  ctx.font = `700 ${Math.round(13 * u)}px system-ui, "Microsoft JhengHei", sans-serif`;
  const cm = colorMap();
  for (const b of F.bodies) {
    if (b.dead || b.mini) continue;
    const f = fighter(b.fid); if (!f) continue;
    const x = b.x * K, y = (b.y - b.h - 13) * K;
    ctx.lineWidth = 3 * u; ctx.strokeStyle = 'rgba(10,6,12,.9)'; ctx.strokeText(f.name, x, y);
    ctx.fillStyle = cm[b.fid]; ctx.fillText(f.name, x, y);
  }
  // 飄字
  ctx.textBaseline = 'middle';
  for (let i = FX.length - 1; i >= 0; i--) {
    const p = FX[i]; p.t += real * Math.max(1, UI.speed * .7);
    const life = p.skill ? 1.3 : .9;
    if (p.t > life) { FX.splice(i, 1); continue; }
    const s = (p.skill ? 22 : p.big ? 24 : 17) * u * (p.t < .1 ? .6 + p.t * 4 : 1);
    ctx.font = `900 ${Math.round(s)}px system-ui, sans-serif`;
    ctx.globalAlpha = p.t > life - .3 ? 1 - (p.t - (life - .3)) / .3 : 1;
    const x = p.x * K, y = (p.y - 4 - (p.skill ? p.t * 6 : p.t * 14)) * K;
    ctx.lineWidth = 4 * u; ctx.strokeStyle = '#120c10'; ctx.strokeText(p.txt, x, y);
    ctx.fillStyle = p.col; ctx.fillText(p.txt, x, y);
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------------
// 開始
// ---------------------------------------------------------------------
bindBalance();
bindUI();
resize();
show('title');
requestAnimationFrame(frame);
