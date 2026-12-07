'use strict';

/**
 * 终极斗罗 · 龙神星舰
 * 同人联机养成网页 Demo（非官方）
 *
 * 技术栈：Node.js + Express + ws
 * 数据：全部保存在进程内存中，重启即清空，无需数据库。
 *
 * 两套修炼体系严格独立：
 *   魂力等级：魂士 → 魂师 → 大魂师 → 魂尊 → 魂宗 → 魂王 → 魂帝 →
 *             魂圣 → 魂斗罗 → 封号斗罗 → 极限斗罗 → 神级
 *   精神力境界：灵初境 → 灵海境 → 灵渊境 → 灵域境 → 灵虚境 → 神元境
 */

const path = require('path');
const http = require('http');
const express = require('express');
const { WebSocketServer } = require('ws');

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

const PORT = Number(process.env.PORT) || 3000;

app.disable('x-powered-by');
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/index.html', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/healthz', (req, res) => {
  let players = 0;
  for (const room of rooms.values()) players += room.players.size;
  res.json({ ok: true, rooms: rooms.size, players });
});

/* ============================ 修炼体系 ============================ */

const SOUL_RANKS = [
  { name: '魂士', need: 120 },
  { name: '魂师', need: 200 },
  { name: '大魂师', need: 300 },
  { name: '魂尊', need: 420 },
  { name: '魂宗', need: 560 },
  { name: '魂王', need: 720 },
  { name: '魂帝', need: 900 },
  { name: '魂圣', need: 1100 },
  { name: '魂斗罗', need: 1320 },
  { name: '封号斗罗', need: 1560 },
  { name: '极限斗罗', need: 1820 },
  { name: '神级', need: 0 },
];

const SPIRIT_RANKS = [
  { name: '灵初境', need: 100 },
  { name: '灵海境', need: 180 },
  { name: '灵渊境', need: 280 },
  { name: '灵域境', need: 400 },
  { name: '灵虚境', need: 540 },
  { name: '神元境', need: 0 },
];

const MAX_SOUL_RANK = SOUL_RANKS.length - 1;
const MAX_SPIRIT_RANK = SPIRIT_RANKS.length - 1;

/* ============================ 委托任务 ============================ */

const MISSIONS = [
  {
    id: 'shrek-1',
    category: '史莱克学院任务',
    scene: '史莱克海神阁',
    name: '海神湖巡夜',
    desc: '沿湖巡视，借海神湖的水汽稳固魂力根基。',
    seconds: 20,
    soulReq: 0,
    spiritReq: 0,
    tier: 1,
    rewards: { crystals: 8, boneMats: 2, essence: 0, boneChance: 0.12 },
  },
  {
    id: 'shrek-2',
    category: '史莱克学院任务',
    scene: '史莱克海神阁',
    name: '武魂共鸣课',
    desc: '在内院导师的注视下，让龙神武魂与魂环重新共鸣。',
    seconds: 30,
    soulReq: 1,
    spiritReq: 0,
    tier: 1,
    rewards: { crystals: 12, boneMats: 3, essence: 0, boneChance: 0.18 },
  },
  {
    id: 'shrek-3',
    category: '史莱克学院任务',
    scene: '史莱克海神阁',
    name: '七怪陪练',
    desc: '与史莱克七怪候选切磋，在实战中打磨魂技。',
    seconds: 45,
    soulReq: 2,
    spiritReq: 1,
    tier: 2,
    rewards: { crystals: 18, boneMats: 5, essence: 1, boneChance: 0.3 },
  },
  {
    id: 'tower-1',
    category: '传灵塔委托',
    scene: '传灵塔',
    name: '魂灵安抚',
    desc: '为传灵塔内躁动的魂灵疏导精神力，换取本源材料。',
    seconds: 25,
    soulReq: 1,
    spiritReq: 0,
    tier: 1,
    rewards: { crystals: 10, boneMats: 1, essence: 2, boneChance: 0.08 },
  },
  {
    id: 'tower-2',
    category: '传灵塔委托',
    scene: '传灵塔',
    name: '传灵阵维护',
    desc: '协助修复传灵阵的节点，让精神力的潮汐重新平稳。',
    seconds: 40,
    soulReq: 2,
    spiritReq: 1,
    tier: 2,
    rewards: { crystals: 15, boneMats: 4, essence: 3, boneChance: 0.2 },
  },
  {
    id: 'tower-3',
    category: '传灵塔委托',
    scene: '传灵塔',
    name: '魂骨鉴定',
    desc: '辨认一批出土魂骨的年份与属性，报酬是一份魂骨材料。',
    seconds: 55,
    soulReq: 3,
    spiritReq: 2,
    tier: 2,
    rewards: { crystals: 22, boneMats: 6, essence: 2, boneChance: 0.35 },
  },
  {
    id: 'dragon-1',
    category: '龙马星系探索',
    scene: '龙马星系',
    name: '星舰外围巡航',
    desc: '驾驶星舰绕过陨石带，记录龙马星系的外围舰路。',
    seconds: 35,
    soulReq: 2,
    spiritReq: 1,
    tier: 2,
    rewards: { crystals: 14, boneMats: 4, essence: 1, boneChance: 0.18 },
  },
  {
    id: 'dragon-2',
    category: '龙马星系探索',
    scene: '龙马星系',
    name: '古战场勘察',
    desc: '深入龙马古战场，寻找残留的魂骨与本源晶石矿脉。',
    seconds: 60,
    soulReq: 4,
    spiritReq: 2,
    tier: 3,
    rewards: { crystals: 24, boneMats: 8, essence: 3, boneChance: 0.42 },
  },
  {
    id: 'dragon-3',
    category: '龙马星系探索',
    scene: '龙马星系',
    name: '深渊裂隙取样',
    desc: '在空间裂隙边缘采集本源样本，危险与收获并存。',
    seconds: 90,
    soulReq: 5,
    spiritReq: 3,
    tier: 3,
    rewards: { crystals: 35, boneMats: 12, essence: 5, boneChance: 0.55 },
  },
];

/* ============================ 魂骨定义 ============================ */

const BONE_SLOTS = ['头骨', '躯干骨', '左臂骨', '右臂骨', '左腿骨', '右腿骨'];
const BONE_TRAITS = ['金龙', '银龙', '生命', '毁灭', '空间', '极致之火', '极致之冰'];
const BONE_QUALITIES = [
  { name: '千年', color: '#b58cff' },
  { name: '万年', color: '#6fa8ff' },
  { name: '十万年', color: '#ff9a8f' },
];

/* ============================ 房间与玩家 ============================ */

const rooms = new Map(); // shipId -> room
const clients = new Map(); // ws -> ctx
let idSeq = 1;

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function round1(v) {
  return Math.round(v * 10) / 10;
}

function makeId(prefix) {
  return prefix + (idSeq++).toString(36) + Math.random().toString(36).slice(2, 6);
}

function makePlayer({ name, shipId, bloodline }) {
  const gold = bloodline === 'gold' ? 58 : bloodline === 'silver' ? 42 : 50;
  return {
    id: makeId('p'),
    name,
    shipId,
    bloodlineKey: bloodline,
    bloodlineLabel: bloodline === 'gold' ? '金龙' : bloodline === 'silver' ? '银龙' : '均衡',
    online: true,
    ws: null,
    soul: { rank: 0, exp: 0 },
    spirit: { rank: 0, exp: 0 },
    blood: {
      gold,
      silver: 100 - gold,
      agitationUntil: 0,
      stableUntil: 0,
      buffUntil: 0,
    },
    wasAgitated: false,
    cultivating: false,
    lastTick: Date.now(),
    calmCooldownUntil: 0,
    activeMission: null,
    inventory: {
      crystals: 12,
      boneMats: 4,
      essence: 1,
      bones: [],
      spirits: [
        { id: 'spirit-bxx', name: '白秀秀', species: '魔魂大白鲨', intimacy: 60, bound: true },
      ],
    },
    stats: { cultivateSeconds: 0, missions: 0, calmGiven: 0, calmReceived: 0 },
    removalTimer: null,
  };
}

function getRoom(shipId) {
  let room = rooms.get(shipId);
  if (!room) {
    room = { id: shipId, players: new Map(), chats: [], createdAt: Date.now(), rosterTick: 0 };
    rooms.set(shipId, room);
  }
  return room;
}

/* ============================ 状态序列化 ============================ */

function isAgitated(p, now = Date.now()) {
  return now < p.blood.agitationUntil;
}

function discordOf(p) {
  return Math.round(Math.abs(p.blood.gold - p.blood.silver) * 2.2);
}

function getBoneBonus(p) {
  let bonus = 0;
  for (const bone of p.inventory.bones) {
    if (bone.equipped) bonus += bone.bonus;
  }
  return round1(bonus);
}

function soulRingsOf(rank) {
  const count = Math.min(9, rank);
  const rings = [];
  for (let i = 0; i < count; i += 1) {
    if (rank >= MAX_SOUL_RANK) rings.push('#f0d79a');
    else if (i % 3 === 0) rings.push('#e8c87e');
    else if (i % 3 === 1) rings.push('#cfe9ff');
    else rings.push('#8fc9ef');
  }
  return rings;
}

function selfState(p) {
  const now = Date.now();
  const soulDef = SOUL_RANKS[p.soul.rank];
  const spiritDef = SPIRIT_RANKS[p.spirit.rank];
  const soulMax = p.soul.rank >= MAX_SOUL_RANK;
  const spiritMax = p.spirit.rank >= MAX_SPIRIT_RANK;
  const soulNeed = soulMax ? 0 : soulDef.need;
  const spiritNeed = spiritMax ? 0 : spiritDef.need;
  const agitated = isAgitated(p, now);
  const buffed = now < p.blood.buffUntil;
  let onlineCount = 0;
  const room = rooms.get(p.shipId);
  if (room) {
    for (const mate of room.players.values()) if (mate.online) onlineCount += 1;
  }

  return {
    id: p.id,
    name: p.name,
    shipId: p.shipId,
    bloodlineKey: p.bloodlineKey,
    bloodlineLabel: p.bloodlineLabel,
    soul: {
      rank: p.soul.rank,
      name: soulDef.name,
      exp: Math.floor(p.soul.exp),
      need: soulNeed,
      percent: soulMax ? 100 : Math.min(100, Math.floor((p.soul.exp / soulNeed) * 100)),
      max: soulMax,
      next: soulMax ? '已至巅峰' : SOUL_RANKS[p.soul.rank + 1].name,
    },
    spirit: {
      rank: p.spirit.rank,
      name: spiritDef.name,
      exp: Math.floor(p.spirit.exp),
      need: spiritNeed,
      percent: spiritMax ? 100 : Math.min(100, Math.floor((p.spirit.exp / spiritNeed) * 100)),
      max: spiritMax,
      next: spiritMax ? '已至巅峰' : SPIRIT_RANKS[p.spirit.rank + 1].name,
    },
    blood: {
      gold: round1(p.blood.gold),
      silver: round1(p.blood.silver),
      discord: discordOf(p),
      agitated,
      agitationEndsAt: p.blood.agitationUntil,
      resonance: buffed,
      buffEndsAt: p.blood.buffUntil,
      stableUntil: p.blood.stableUntil,
    },
    cultivating: p.cultivating,
    boneBonus: getBoneBonus(p),
    onlineCount,
    rings: soulRingsOf(p.soul.rank),
    inventory: p.inventory,
    activeMission: p.activeMission
      ? {
          ...p.activeMission,
          remainMs: Math.max(0, p.activeMission.endsAt - now),
        }
      : null,
    stats: p.stats,
    calmCooldownEndsAt: p.calmCooldownUntil,
  };
}

function rosterOf(room) {
  const now = Date.now();
  return [...room.players.values()]
    .map((p) => ({
      id: p.id,
      name: p.name,
      bloodlineLabel: p.bloodlineLabel,
      soulRank: SOUL_RANKS[p.soul.rank].name,
      spiritRank: SPIRIT_RANKS[p.spirit.rank].name,
      cultivating: p.cultivating,
      agitated: isAgitated(p, now),
      online: p.online,
    }))
    .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name, 'zh'));
}

/* ============================ 发送工具 ============================ */

function send(ws, payload) {
  if (!ws || ws.readyState !== 1) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch (err) {
    /* 连接已失效，交给 close 处理 */
  }
}

function sendToPlayer(p, payload) {
  if (!p || !p.online) return;
  send(p.ws, payload);
}

function notify(p, text, kind = 'info') {
  sendToPlayer(p, { type: 'notify', text, kind });
}

function roomSystem(room, text) {
  const entry = { kind: 'system', text, ts: Date.now() };
  room.chats.push(entry);
  if (room.chats.length > 100) room.chats.shift();
  broadcast(room, { type: 'system', text, ts: entry.ts });
}

function broadcast(room, payload) {
  for (const p of room.players.values()) {
    if (p.online) send(p.ws, payload);
  }
}

function broadcastRoom(room) {
  const roster = rosterOf(room);
  broadcast(room, {
    type: 'room',
    roster,
    onlineCount: roster.filter((r) => r.online).length,
  });
}

function broadcastStates(room) {
  for (const p of room.players.values()) {
    if (p.online) send(p.ws, { type: 'state', state: selfState(p) });
  }
  room.rosterTick += 1;
  if (room.rosterTick % 3 === 1) broadcastRoom(room);
}

/* ============================ 修炼结算 ============================ */

function addSoulExp(p, amount) {
  if (p.soul.rank >= MAX_SOUL_RANK) return;
  p.soul.exp += amount;
  while (p.soul.rank < MAX_SOUL_RANK && p.soul.exp >= SOUL_RANKS[p.soul.rank].need) {
    p.soul.exp = 0;
    p.soul.rank += 1;
    notify(p, `魂力突破，晋入「${SOUL_RANKS[p.soul.rank].name}」！`, 'levelup');
    roomSystem(rooms.get(p.shipId), `【魂力突破】${p.name} 晋入「${SOUL_RANKS[p.soul.rank].name}」。`);
  }
  if (p.soul.rank >= MAX_SOUL_RANK) p.soul.exp = 0;
}

function addSpiritExp(p, amount) {
  if (p.spirit.rank >= MAX_SPIRIT_RANK) return;
  p.spirit.exp += amount;
  while (p.spirit.rank < MAX_SPIRIT_RANK && p.spirit.exp >= SPIRIT_RANKS[p.spirit.rank].need) {
    p.spirit.exp = 0;
    p.spirit.rank += 1;
    notify(p, `精神力凝练，踏入「${SPIRIT_RANKS[p.spirit.rank].name}」！`, 'levelup');
    roomSystem(rooms.get(p.shipId), `【精神凝练】${p.name} 踏入「${SPIRIT_RANKS[p.spirit.rank].name}」。`);
  }
  if (p.spirit.rank >= MAX_SPIRIT_RANK) p.spirit.exp = 0;
}

function triggerAgitation(p, room, now) {
  p.blood.agitationUntil = now + rand(24000, 36000);
  p.blood.stableUntil = p.blood.agitationUntil + 12000;
  p.blood.buffUntil = 0;
  p.wasAgitated = true;
  // 躁动时两脉进一步分离
  const push = Math.random() < 0.5 ? -1 : 1;
  p.blood.gold = clamp(p.blood.gold + push * 2, 35, 65);
  p.blood.silver = 100 - p.blood.gold;
  notify(p, '金龙与银龙血脉相冲，进入血脉躁动，修炼收益下降。', 'danger');
  roomSystem(room, `【血脉躁动】${p.name} 体内两脉相斥，气息紊乱，需同舰魂师安抚。`);
}

function cultivateTick(p, room, dt, now) {
  const agitated = isAgitated(p, now);
  const buffed = now < p.blood.buffUntil;
  const boneBonus = getBoneBonus(p);
  const multiplier = (agitated ? 0.4 : 1) * (buffed ? 1.25 : 1) * (1 + boneBonus / 100);

  addSoulExp(p, (2.4 + p.soul.rank * 0.45) * multiplier * dt);
  addSpiritExp(p, (1.5 + p.spirit.rank * 0.25) * multiplier * dt);
  p.stats.cultivateSeconds += dt;

  // 两脉自然波动
  if (!agitated) {
    p.blood.gold = clamp(p.blood.gold + rand(-0.12, 0.12) * dt, 38, 62);
    p.blood.silver = 100 - p.blood.gold;
  }

  // 躁动结束提示
  if (p.wasAgitated && !agitated) {
    p.wasAgitated = false;
    notify(p, '血脉躁动已平息，可继续安心修炼。', 'success');
  }

  // 触发新的躁动：排斥度越高，概率越大
  if (!agitated && now > p.blood.stableUntil) {
    const chancePerSecond = 0.004 + (discordOf(p) / 100) * 0.01;
    if (Math.random() < chancePerSecond * dt) {
      triggerAgitation(p, room, now);
    }
  }
}

function checkMission(p, now) {
  if (p.activeMission && !p.activeMission.done && now >= p.activeMission.endsAt) {
    p.activeMission.done = true;
    notify(p, '委托目标已完成，请前往传灵委托站领取奖励。', 'success');
    roomSystem(rooms.get(p.shipId), `【委托完成】${p.name} 完成了「${p.activeMission.name}」。`);
  }
}

/* ============================ 魂骨生成 ============================ */

function makeBone(tier) {
  const roll = Math.random();
  let qi;
  if (tier >= 3) qi = roll < 0.25 ? 0 : roll < 0.8 ? 1 : 2;
  else if (tier === 2) qi = roll < 0.45 ? 0 : roll < 0.9 ? 1 : 2;
  else qi = roll < 0.7 ? 0 : roll < 0.97 ? 1 : 2;

  const quality = BONE_QUALITIES[qi];
  const bonus = Math.round((2 + qi * 2 + Math.random() * 1.5) * 10) / 10;
  return {
    id: makeId('bone'),
    name: `${pick(BONE_TRAITS)}·${pick(BONE_SLOTS)}`,
    quality: quality.name,
    color: quality.color,
    bonus,
    equipped: false,
  };
}

/* ============================ 消息处理 ============================ */

function handleJoin(ws, ctx, msg) {
  if (ctx.player) {
    send(ws, { type: 'error', text: '你已经登舰了。' });
    return;
  }
  const now = Date.now();
  if (now - ctx.lastJoin < 1500) {
    send(ws, { type: 'error', text: '操作太快了，请稍候。' });
    return;
  }
  ctx.lastJoin = now;

  let name = String(msg.name || '').trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 12);
  let shipId = String(msg.shipId || '')
    .trim()
    .replace(/[^\w\u4e00-\u9fa5-]/g, '')
    .slice(0, 12)
    .toUpperCase();
  const bloodline = ['gold', 'silver', 'balance'].includes(msg.bloodline) ? msg.bloodline : 'balance';

  if (!name || !shipId) {
    send(ws, { type: 'error', text: '魂师名讳与星舰编号不能为空。' });
    return;
  }

  const room = getRoom(shipId);
  let player = room.players.get(name);

  if (player && player.online) {
    send(ws, { type: 'error', text: '该星舰内已有同名魂师在线，请更换名讳。' });
    return;
  }

  if (player) {
    // 断线重连：沿用原有进度
    if (player.removalTimer) {
      clearTimeout(player.removalTimer);
      player.removalTimer = null;
    }
    player.online = true;
    player.ws = ws;
    player.cultivating = false;
    player.lastTick = now;
    if (!player.bloodlineKey) player.bloodlineKey = bloodline;
  } else {
    player = makePlayer({ name, shipId, bloodline });
    player.ws = ws;
    room.players.set(name, player);
  }

  ctx.player = player;

  const welcome = {
    type: 'welcome',
    state: selfState(player),
    roster: rosterOf(room),
    onlineCount: [...room.players.values()].filter((p) => p.online).length,
    chats: room.chats.slice(-40),
    missions: MISSIONS,
    ranks: {
      soul: SOUL_RANKS.map((r) => r.name),
      spirit: SPIRIT_RANKS.map((r) => r.name),
    },
  };
  send(ws, welcome);
  roomSystem(room, `【登舰】${player.name} 进入星舰 ${room.id}。`);
  broadcastRoom(room);
  send(ws, { type: 'state', state: selfState(player) });
}

function handleChat(ws, ctx, msg) {
  const p = ctx.player;
  const now = Date.now();
  if (now - ctx.lastChat < 800) {
    send(ws, { type: 'error', text: '发言太快，请稍候。' });
    return;
  }
  const text = String(msg.text || '').trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 120);
  if (!text) return;
  ctx.lastChat = now;

  const room = rooms.get(p.shipId);
  const entry = { kind: 'chat', id: p.id, name: p.name, text, ts: now };
  room.chats.push(entry);
  if (room.chats.length > 100) room.chats.shift();
  broadcast(room, { type: 'chat', ...entry });
}

function handleCultivate(ws, ctx, msg) {
  const p = ctx.player;
  p.cultivating = Boolean(msg.active);
  p.lastTick = Date.now();
  send(ws, { type: 'state', state: selfState(p) });
  sendToPlayer(p, {
    type: 'notify',
    text: p.cultivating ? '已进入海神湖修炼，每 2 秒结算一次。' : '已停止修炼。',
    kind: 'info',
  });
  broadcastRoom(rooms.get(p.shipId));
}

function handleAcceptMission(ws, ctx, msg) {
  const p = ctx.player;
  const mission = MISSIONS.find((m) => m.id === msg.missionId);
  if (!mission) return;
  if (p.activeMission) {
    send(ws, { type: 'error', text: '已有一项进行中的委托。' });
    return;
  }
  if (p.soul.rank < mission.soulReq) {
    send(ws, { type: 'error', text: `魂力需达到「${SOUL_RANKS[mission.soulReq].name}」。` });
    return;
  }
  if (p.spirit.rank < mission.spiritReq) {
    send(ws, { type: 'error', text: `精神力需达到「${SPIRIT_RANKS[mission.spiritReq].name}」。` });
    return;
  }
  p.activeMission = {
    id: mission.id,
    name: mission.name,
    category: mission.category,
    endsAt: Date.now() + mission.seconds * 1000,
    done: false,
  };
  send(ws, { type: 'state', state: selfState(p) });
  sendToPlayer(p, { type: 'notify', text: `已接下「${mission.name}」，${mission.seconds} 秒后完成。`, kind: 'success' });
  roomSystem(rooms.get(p.shipId), `【接受委托】${p.name} 前往「${mission.category}」。`);
}

function handleClaimMission(ws, ctx) {
  const p = ctx.player;
  const active = p.activeMission;
  if (!active || !active.done) {
    send(ws, { type: 'error', text: '委托尚未完成。' });
    return;
  }
  const mission = MISSIONS.find((m) => m.id === active.id);
  if (!mission) {
    p.activeMission = null;
    return;
  }
  const r = mission.rewards;
  p.inventory.crystals += r.crystals;
  p.inventory.boneMats += r.boneMats;
  if (r.essence) p.inventory.essence += r.essence;

  let lootText = `本源晶石 +${r.crystals}，魂骨材料 +${r.boneMats}`;
  if (r.essence) lootText += `，魂灵精魄 +${r.essence}`;
  if (r.boneChance && Math.random() < r.boneChance) {
    const bone = makeBone(mission.tier);
    p.inventory.bones.push(bone);
    lootText += `，获得魂骨「${bone.quality}·${bone.name}」`;
  }

  p.activeMission = null;
  p.stats.missions += 1;
  send(ws, { type: 'state', state: selfState(p) });
  sendToPlayer(p, { type: 'notify', text: `委托完成：${lootText}。`, kind: 'success' });
  roomSystem(rooms.get(p.shipId), `【领取奖励】${p.name} 完成「${mission.name}」。`);
}

function handleCalm(ws, ctx, msg) {
  const p = ctx.player;
  const room = rooms.get(p.shipId);
  if (!room) return;
  const target = [...room.players.values()].find((t) => t.id === msg.targetId);
  if (!target || !target.online) {
    send(ws, { type: 'error', text: '对方不在舰上。' });
    return;
  }
  if (target.id === p.id) {
    send(ws, { type: 'error', text: '无法为自己梳理血脉。' });
    return;
  }
  const now = Date.now();
  if (now >= target.blood.agitationUntil) {
    send(ws, { type: 'error', text: '对方血脉平稳，暂时不需要安抚。' });
    return;
  }
  if (now < p.calmCooldownUntil) {
    send(ws, { type: 'error', text: `调息中，还需 ${Math.ceil((p.calmCooldownUntil - now) / 1000)} 秒。` });
    return;
  }

  // 平息躁动，两脉向平衡回归
  target.blood.agitationUntil = 0;
  target.blood.stableUntil = now + 15000;
  target.blood.buffUntil = now + 25000;
  p.blood.buffUntil = now + 25000;
  target.blood.gold = clamp(target.blood.gold + (50 - target.blood.gold) * 0.3, 35, 65);
  target.blood.silver = 100 - target.blood.gold;
  p.blood.gold = clamp(p.blood.gold + (50 - p.blood.gold) * 0.15, 35, 65);
  p.blood.silver = 100 - p.blood.gold;
  p.calmCooldownUntil = now + 12000;
  target.wasAgitated = false;
  target.stats.calmReceived += 1;
  p.stats.calmGiven += 1;

  const spirit = target.inventory.spirits[0];
  if (spirit && spirit.intimacy < 100) spirit.intimacy = Math.min(100, spirit.intimacy + 1);

  sendToPlayer(target, {
    type: 'notify',
    text: `${p.name} 以龙神本源为你梳理血脉，躁动平息，获得 25 秒共鸣（修炼收益 +25%）。`,
    kind: 'success',
  });
  sendToPlayer(p, {
    type: 'notify',
    text: `你安抚了 ${target.name} 的血脉躁动，双方进入 25 秒共鸣状态。`,
    kind: 'success',
  });
  roomSystem(room, `【血脉安抚】${p.name} 为 ${target.name} 平复了躁动，两脉暂归平衡。`);
  broadcastStates(room);
  broadcastRoom(room);
}

function handleToggleBone(ws, ctx, msg) {
  const p = ctx.player;
  const bone = p.inventory.bones.find((b) => b.id === msg.boneId);
  if (!bone) return;
  if (!bone.equipped) {
    const equipped = p.inventory.bones.filter((b) => b.equipped).length;
    if (equipped >= 6) {
      send(ws, { type: 'error', text: '最多同时融合 6 枚魂骨。' });
      return;
    }
  }
  bone.equipped = !bone.equipped;
  send(ws, { type: 'state', state: selfState(p) });
  sendToPlayer(p, {
    type: 'notify',
    text: bone.equipped ? `已融合「${bone.quality}·${bone.name}」，修炼效率 +${bone.bonus}%。` : `已卸下「${bone.name}」。`,
    kind: 'success',
  });
}

function handleForge(ws, ctx) {
  const p = ctx.player;
  const COST_MATS = 18;
  const COST_CRYSTALS = 10;
  if (p.inventory.boneMats < COST_MATS || p.inventory.crystals < COST_CRYSTALS) {
    send(ws, { type: 'error', text: `锻造需要 ${COST_MATS} 魂骨材料与 ${COST_CRYSTALS} 本源晶石。` });
    return;
  }
  p.inventory.boneMats -= COST_MATS;
  p.inventory.crystals -= COST_CRYSTALS;
  const bone = makeBone(2);
  p.inventory.bones.push(bone);
  send(ws, { type: 'state', state: selfState(p) });
  sendToPlayer(p, { type: 'notify', text: `魂骨锻造成功：「${bone.quality}·${bone.name}」，修炼效率 +${bone.bonus}%。`, kind: 'success' });
}

function handleFeedSpirit(ws, ctx) {
  const p = ctx.player;
  const spirit = p.inventory.spirits[0];
  if (!spirit) return;
  if (p.inventory.essence < 2) {
    send(ws, { type: 'error', text: '魂灵精魄不足（需要 2 枚）。' });
    return;
  }
  if (spirit.intimacy >= 100) {
    send(ws, { type: 'error', text: '白秀秀的亲密度已满。' });
    return;
  }
  p.inventory.essence -= 2;
  spirit.intimacy = Math.min(100, spirit.intimacy + 4);
  addSpiritExp(p, 30);
  send(ws, { type: 'state', state: selfState(p) });
  sendToPlayer(p, { type: 'notify', text: `白秀秀的亲密度提升至 ${spirit.intimacy}，精神力获得淬炼。`, kind: 'success' });
}

function handleLeave(ws, ctx) {
  const p = ctx.player;
  if (!p) return;
  const room = rooms.get(p.shipId);
  ctx.player = null;
  if (!room) return;
  if (p.removalTimer) {
    clearTimeout(p.removalTimer);
    p.removalTimer = null;
  }
  room.players.delete(p.name);
  roomSystem(room, `【离舰】${p.name} 离开了星舰。`);
  if (room.players.size === 0) rooms.delete(room.id);
  else broadcastRoom(room);
}

/* ============================ WebSocket 生命周期 ============================ */

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });

  const ctx = { player: null, lastChat: 0, lastJoin: 0 };
  clients.set(ws, ctx);
  send(ws, { type: 'hello', serverTime: Date.now() });

  ws.on('message', (raw) => {
    if (raw.length > 8192) return;
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch (err) {
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'ping') {
      send(ws, { type: 'pong', t: Date.now() });
      return;
    }
    if (msg.type === 'join') {
      handleJoin(ws, ctx, msg);
      return;
    }
    if (!ctx.player) {
      send(ws, { type: 'error', text: '请先登舰。' });
      return;
    }
    if (msg.type === 'chat') return handleChat(ws, ctx, msg);
    if (msg.type === 'cultivate') return handleCultivate(ws, ctx, msg);
    if (msg.type === 'acceptMission') return handleAcceptMission(ws, ctx, msg);
    if (msg.type === 'claimMission') return handleClaimMission(ws, ctx, msg);
    if (msg.type === 'calm') return handleCalm(ws, ctx, msg);
    if (msg.type === 'toggleBone') return handleToggleBone(ws, ctx, msg);
    if (msg.type === 'forgeBone') return handleForge(ws, ctx);
    if (msg.type === 'feedSpirit') return handleFeedSpirit(ws, ctx);
    if (msg.type === 'leave') return handleLeave(ws, ctx);
  });

  ws.on('close', () => {
    clients.delete(ws);
    const p = ctx.player;
    if (!p) return;
    const room = rooms.get(p.shipId);
    p.online = false;
    p.cultivating = false;
    p.ws = null;
    if (!room) return;
    roomSystem(room, `【暂离】${p.name} 的信号暂时中断。`);
    broadcastRoom(room);
    p.removalTimer = setTimeout(() => {
      p.removalTimer = null;
      if (p.online) return;
      const r = rooms.get(p.shipId);
      if (!r) return;
      r.players.delete(p.name);
      if (r.players.size === 0) rooms.delete(r.id);
      else broadcastRoom(r);
    }, 180000);
  });

  ws.on('error', () => {
    /* 忽略单个连接的异常，close 会完成清理 */
  });
});

/* ============================ 主循环 ============================ */

setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    for (const p of room.players.values()) {
      if (!p.online) {
        p.lastTick = now;
        continue;
      }
      const dt = clamp((now - p.lastTick) / 1000, 0, 10);
      p.lastTick = now;
      if (p.cultivating) cultivateTick(p, room, dt, now);
      checkMission(p, now);
    }
    broadcastStates(room);
  }
}, 2000);

const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    try {
      ws.ping();
    } catch (err) {
      /* 忽略 */
    }
  }
}, 30000);

wss.on('close', () => clearInterval(heartbeat));

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[龙神星舰] 已启航：http://0.0.0.0:${PORT}`);
});
