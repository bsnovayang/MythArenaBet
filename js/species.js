'use strict';
// =====================================================================
// species.js — 生物數值、名字、經濟數字（平衡面板改的就是這裡）
// hp 血量｜atk 每下傷害｜cd 攻擊間隔（秒）｜spd 移動速度（格/秒）｜jump 起跳速度（重力 1100，480 ≈ 跳 105 格）
// reach 攻擊距離（從身體邊緣算）｜w、h 身體大小（格）｜weight 越重越不容易被打飛｜fly 飛行體力（秒，0 = 不會飛）
// =====================================================================

const SPECIES = {
  dragon:   { name: '龍',     hp: 230, atk: 13, cd: 1.2,  spd: 85, jump: 450, reach: 12, w: 40, h: 52, weight: 1.6, fly: 4, armor: 0.8,
              trait: '龍鱗', desc: '受到的所有傷害 −20%；很重，不容易被擊飛',
              // 火焰吐息：mouth = 嘴巴相對腳底的位置；每 tick 秒判定一次扇形範圍（range 距離、cone 半角）
              active: { name: '火焰吐息', mp: 55, cd: 9, wind: 0.45, dur: 1.6, range: 130, cone: 0.42, tick: 0.2, power: 0.55, burn: 4, burnT: 3,
                        mouth: [46, -37], color: '#ff8a2a', desc: '吸氣蓄力後往前方扇形噴火 1.6 秒，被噴到的人持續受傷，還會燒傷 3 秒' } },
  slime:    { name: '史萊姆', hp: 180, atk: 7,  cd: 1.0,  spd: 44, jump: 335, reach: 5, w: 16, h: 12, weight: 1.3, fly: 0,
              trait: '分裂', desc: '血量降到 2/3、1/3 時各分裂出一隻小史萊姆' },
  goblin:   { name: '哥布林', hp: 160, atk: 7,  cd: 0.55, spd: 95, jump: 345, reach: 5, w: 10, h: 16, weight: 0.8, fly: 0,
              trait: '撿東西', desc: '會搶場上的藥水，回血加倍' },
  griffin:  { name: '獅鷲',   hp: 190, atk: 12, cd: 1.0,  spd: 120, jump: 480, reach: 10, w: 44, h: 54, weight: 1.0, fly: 5,
              trait: '俯衝', desc: '從上方俯衝，傷害 1.6 倍；飛行體力用完要落地休息',
              active: { name: '旋風', mp: 50, cd: 8, wind: 0.35, power: 1.3, color: '#bfe8ff',
                        desc: '振翅捲起往前推進的龍捲風，把碰到的敵人捲上天，飛行中的會被打落' } },
  gargoyle: { name: '石像鬼', hp: 200, atk: 12, cd: 1.0,  spd: 90, jump: 480, reach: 9, w: 30, h: 52, weight: 1.4, fly: 3,
              trait: '石皮', desc: '很重、不容易被擊飛；飛累落地休息時變成石頭，受到的傷害只剩 1/4',
              // 反制型：看到對手要放大招才石化，擋下的傷害在爆開時還回去
              active: { name: '石化護體', mp: 45, cd: 8, wind: 0, guard: 0.3, dur: 1.5, power: 1.0, absorb: 0.6, radius: 100, color: '#d8d0b8',
                        desc: '對手要放大招時立刻石化：傷害只剩 3 成、不會被擊飛或捲起；1.5 秒後碎石爆發，擋下越多傷害、反擊越痛' } },
  werewolf: { name: '狼人',   hp: 180, atk: 9,  cd: 0.8,  spd: 125, jump: 560, reach: 9, w: 26, h: 64, weight: 1.1, fly: 0,
              trait: '狂暴', desc: '血量低於一半時攻擊 1.5 倍、速度 1.3 倍',
              active: { name: '撕裂突進', mp: 40, cd: 6, wind: 0.25, power: 2, bleed: 4, color: '#ff6a4a',
                        desc: '蹲低蓄力後向前猛衝，撕裂路上所有敵人（2 倍傷害＋流血 4 秒）' } },
  mushroom: { name: '蘑菇人', hp: 195, atk: 10, cd: 0.9,  spd: 55, jump: 340, reach: 5, w: 14, h: 16, weight: 0.9, fly: 0,
              trait: '孢子', desc: '倒下時放出毒孢子，附近的選手持續受傷' },
};

const NAMES = {
  dragon: ['焰牙', '赤鱗', '炎王', '烈翼', '熔心', '翠鱗', '夜翼', '灰燼', '雷吼', '暗鱗', '金瞳', '煉獄'],
  slime: ['阿黏', '果凍', '布丁', 'QQ', '麻糬'],
  goblin: ['老王', '小刀', '阿賊', '皮皮', '扒手'],
  griffin: ['風切', '金爪', '鷹眼', '疾風', '天鉤', '銀翼', '雷喙', '赤羽', '雲獅', '蒼穹', '破曉', '鐵翎'],
  gargoyle: ['灰岩', '石頭', '夜守', '老灰', '角角', '碎岩', '鐵像', '黑曜', '守望', '苔石', '青銅', '獸首'],
  werewolf: ['阿凱', '月牙', '尖牙', '黑鬃', '滿月', '灰爪', '夜嚎', '銀狼', '大牙', '野火', '疤臉', '霜牙'],
  mushroom: ['菇菇', '毒傘', '小紅', '孢孢', '香菇'],
};

// 經濟與規則（平衡面板可改）
const ECON = {
  start: 100,        // 起始金幣
  minBet: 10,        // 每輪最少押多少
  rounds: 5,         // 一局幾輪（最後一輪是冠軍戰）
  feeRound: 3,       // 第幾輪結束要繳場地費
  fee: 150,          // 場地費
  scout: 15,         // 打聽消息
  buff: 20,          // 加油打氣（公開）
  frame: 30,         // 陷害（秘密）
  frameCatch: 0.2,   // 陷害被抓的機率
  frameFine: 40,     // 陷害被抓的罰金
  bribe: 50,         // 買通裁判（秘密）
  bribeCatch: 0.3,   // 買通裁判被抓的機率（被抓 → 賭金沒收）
  lava: 25,          // 提早放岩漿（公開）
  mp: 20,            // 偷灌 MP（公開，錦標賽）：開場 MP 全滿
  drug: 30,          // 下藥（秘密，錦標賽）：開場暈 2 秒、MP 歸零、技能冷卻 ×1.6；被抓機率、罰金同陷害
  cupFee: 50,        // 錦標賽：8 強打完要繳的場地費
  houseChance: 0.45, // 莊家這輪會出手的機率
  houseEdge: 0.9,    // 莊家抽成後的返還比例
  crowdPop: 0.35,    // 賠率裡「人氣」佔多少（其餘是模擬勝率）
  sims: 120,         // 算賠率時跑幾場模擬
  counterAdv: 1.2,   // 打被自己剋的對手：傷害倍率
  counterDis: 0.9,   // 打剋自己的對手：傷害倍率
};
// 目前上場的物種（其他的數值保留，之後再加）
const ACTIVE = ['werewolf', 'griffin', 'gargoyle', 'dragon'];

// 相剋表（目前留空）：COUNTER[A][B] = true → A 剋 B，A 打 B 傷害 × counterAdv、B 打 A × counterDis
// 先不特地設定：靠物種特性自然形成相剋（見企劃書）。自然的不夠明顯時，再在這裡補
const COUNTER = {};
const counterMul = (a, b) => (COUNTER[a] && COUNTER[a][b]) ? ECON.counterAdv : (COUNTER[b] && COUNTER[b][a]) ? ECON.counterDis : 1;
const FIELD_COUNT = [4, 4, 5, 5, 6];              // 每輪上場幾隻
const TEAM = ['#e8473c', '#3d8ee8', '#f2c230', '#a35fd6', '#22b89a', '#ee8a2c'];   // 上場位置的代表色
const COND = { good: { label: '絕佳', mul: 1.12 }, normal: { label: '普通', mul: 1 }, bad: { label: '欠佳', mul: 0.85 } };

if (typeof module !== 'undefined') module.exports = { SPECIES, NAMES, ECON, ACTIVE, COUNTER, counterMul, FIELD_COUNT, TEAM, COND };
