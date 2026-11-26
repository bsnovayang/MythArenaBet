'use strict';
// =====================================================================
// balance.js — 平衡調整面板（做法沿用 TestAquarium）：直接改 SPECIES、ECON
// 改了立刻生效、記在瀏覽器；下注／介入階段改了會重算賠率
// =====================================================================

const SP_FIELDS = [['hp', '血量'], ['atk', '每下傷害'], ['cd', '攻擊間隔（秒）'], ['spd', '移動速度'], ['jump', '起跳速度'], ['reach', '攻擊距離'], ['weight', '重量（抗擊飛）'], ['fly', '飛行體力（秒）']];
const ECON_LABEL = {
  start: '起始金幣', minBet: '最低下注', rounds: '一局幾輪', feeRound: '第幾輪後繳場地費', fee: '場地費', scout: '打聽消息',
  buff: '加油打氣', frame: '陷害', frameCatch: '陷害被抓機率', frameFine: '陷害罰金', bribe: '買通裁判', bribeCatch: '裁判被抓機率',
  lava: '提早放岩漿', mp: '偷灌 MP', drug: '下藥', cupFee: '錦標賽場地費（8 強後）', houseChance: '莊家出手機率', houseEdge: '返還比例（抽成後）', crowdPop: '賠率裡人氣的比重', counterAdv: '相剋：打被剋的傷害倍率', counterDis: '相剋：打剋自己的傷害倍率', sims: '算賠率的模擬場數',
};
const BAL_KEY = 'mytharena.balance';
function balanceData() {
  const species = {};
  for (const k of ACTIVE) { species[k] = {}; for (const [p] of SP_FIELDS) species[k][p] = SPECIES[k][p]; }
  return { species, econ: { ...ECON } };
}
function applyBalance(d) {
  for (const [k, f] of Object.entries(d.species || {})) if (SPECIES[k]) for (const [p, v] of Object.entries(f)) if (p in SPECIES[k]) SPECIES[k][p] = Number(v);
  for (const [k, v] of Object.entries(d.econ || {})) if (k in ECON) ECON[k] = Number(v);
}
const BAL_DEFAULT = JSON.stringify(balanceData());
function saveBalance() { try { localStorage.setItem(BAL_KEY, JSON.stringify(balanceData())); } catch { } }
function loadBalance() { try { const r = localStorage.getItem(BAL_KEY); if (r) applyBalance(JSON.parse(r)); } catch { } }

function buildBalancePanel() {
  const def = JSON.parse(BAL_DEFAULT), cur = balanceData();
  const inp = (path, v, d) => `<span class="balv${v !== d ? ' changed' : ''}"><input type="number" step="any" data-bal="${path}" value="${v}"></span>`;
  let html = '';
  for (const k of ACTIVE) {
    html += `<details open><summary>${SPECIES[k].name}</summary><div class="balgrid">`;
    for (const [p, label] of SP_FIELDS) html += `<label>${label}</label>${inp(`species.${k}.${p}`, cur.species[k][p], def.species[k]?.[p])}`;
    html += '</div></details>';
  }
  html += '<details><summary>經濟與規則</summary><div class="balgrid">';
  for (const k in cur.econ) html += `<label>${ECON_LABEL[k] || k}</label>${inp(`econ.${k}`, cur.econ[k], def.econ[k])}`;
  html += '</div></details>';
  $('balBody').innerHTML = html;
}
function openBalance() { buildBalancePanel(); $('balance').hidden = false; }
function bindBalance() {
  loadBalance();
  $('balClose').onclick = () => { $('balance').hidden = true; };
  $('balBody').addEventListener('change', ev => {
    const t = ev.target; if (!t.dataset.bal) return;
    const v = Number(t.value); if (!Number.isFinite(v)) return;
    const [g, a, b] = t.dataset.bal.split('.');
    applyBalance(g === 'species' ? { species: { [a]: { [b]: v } } } : { econ: { [a]: v } });
    saveBalance(); buildBalancePanel(); onBalanceChanged();
  });
  $('balReset').onclick = () => {
    if (!confirm('所有數值重設回預設值？')) return;
    applyBalance(JSON.parse(BAL_DEFAULT)); try { localStorage.removeItem(BAL_KEY); } catch { }
    buildBalancePanel(); onBalanceChanged(); toast('已重設平衡數值');
  };
}
