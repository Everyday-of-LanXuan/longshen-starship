/**
 * 纯游戏逻辑。
 *
 * 全部数值与判定搬自 Node 版 server.js 的同名函数，不做任何平衡调整。
 * 这个模块不 import 任何 Cloudflare 类型，也不读时钟：`now` 与随机源都由调用方注入，
 * 以便在 Node 的 `node --test` 里逐帧对账。
 */

import {
  BONE_QUALITIES,
  BONE_SLOTS,
  BONE_TRAITS,
  CALM_BUFF_MS,
  CALM_COOLDOWN_MS,
  CALM_TARGET_STABLE_MS,
  FEED_COST_ESSENCE,
  FEED_INTIMACY_GAIN,
  FEED_SPIRIT_EXP,
  FORGE_COST_BONE_MATS,
  FORGE_COST_CRYSTALS,
  FORGE_TIER,
  MAX_EQUIPPED_BONES,
  MAX_SOUL_RANK,
  MAX_SPIRIT_RANK,
  MISSIONS,
  SOUL_RANKS,
  SPIRIT_RANKS,
  type MissionDef,
} from './game-data.ts';
import type {
  ActiveMission,
  BloodlineKey,
  Bone,
  GameEvent,
  Inventory,
  PlayerRecord,
  Rng,
} from './schema.ts';

/** 原版 setInterval 的结算周期。回放必须按整步推进，否则升级清空经验会改变结果。 */
export const TICK_MS = 2000;
/** 单个 tick 的秒数。 */
export const TICK_SECONDS = TICK_MS / 1000;
/** 单次结算最多回放 24 小时（离线补算上限）。 */
export const MAX_STEPS = (24 * 60 * 60 * 1000) / TICK_MS;
/** 30 天未登录的记录在下次 sweep 时清理。 */
export const STALE_AFTER_MS = 30 * 24 * 60 * 60 * 1000;

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function rand(rng: Rng, min: number, max: number): number {
  return min + rng() * (max - min);
}

export function pick<T>(rng: Rng, list: readonly T[]): T {
  const item = list[Math.floor(rng() * list.length)];
  if (item === undefined) {
    throw new Error('pick() 收到空列表');
  }
  return item;
}

export function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

/* ============================ 派生状态 ============================ */

export function isAgitated(p: PlayerRecord, now: number): boolean {
  return now < p.blood.agitationUntil;
}

export function discordOf(p: PlayerRecord): number {
  return Math.round(Math.abs(p.blood.gold - p.blood.silver) * 2.2);
}

export function getBoneBonus(p: PlayerRecord): number {
  let bonus = 0;
  for (const bone of p.inventory.bones) {
    if (bone.equipped) bonus += bone.bonus;
  }
  return round1(bonus);
}

export function soulRingsOf(rank: number): string[] {
  const count = Math.min(9, rank);
  const rings: string[] = [];
  for (let i = 0; i < count; i += 1) {
    if (rank >= MAX_SOUL_RANK) rings.push('#f0d79a');
    else if (i % 3 === 0) rings.push('#e8c87e');
    else if (i % 3 === 1) rings.push('#cfe9ff');
    else rings.push('#8fc9ef');
  }
  return rings;
}

/* ============================ 经验与突破 ============================ */

/**
 * 增加魂力经验。与原版一致：突破时经验直接清零，溢出部分丢弃。
 * 这正是「必须小步回放、不能一次大 dt」的原因。
 */
export function addSoulExp(
  p: PlayerRecord,
  amount: number,
  events: GameEvent[],
): void {
  if (p.soul.rank >= MAX_SOUL_RANK) return;
  p.soul.exp += amount;
  let current = SOUL_RANKS[p.soul.rank];
  while (
    p.soul.rank < MAX_SOUL_RANK &&
    current !== undefined &&
    p.soul.exp >= current.need
  ) {
    p.soul.exp = 0;
    p.soul.rank += 1;
    const next = SOUL_RANKS[p.soul.rank];
    if (next === undefined) break;
    events.push({
      kind: 'notify',
      level: 'levelup',
      text: `魂力突破，晋入「${next.name}」！`,
    });
    events.push({
      kind: 'system',
      text: `【魂力突破】${p.name} 晋入「${next.name}」。`,
    });
    current = next;
  }
  if (p.soul.rank >= MAX_SOUL_RANK) p.soul.exp = 0;
}

export function addSpiritExp(
  p: PlayerRecord,
  amount: number,
  events: GameEvent[],
): void {
  if (p.spirit.rank >= MAX_SPIRIT_RANK) return;
  p.spirit.exp += amount;
  let current = SPIRIT_RANKS[p.spirit.rank];
  while (
    p.spirit.rank < MAX_SPIRIT_RANK &&
    current !== undefined &&
    p.spirit.exp >= current.need
  ) {
    p.spirit.exp = 0;
    p.spirit.rank += 1;
    const next = SPIRIT_RANKS[p.spirit.rank];
    if (next === undefined) break;
    events.push({
      kind: 'notify',
      level: 'levelup',
      text: `精神力凝练，踏入「${next.name}」！`,
    });
    events.push({
      kind: 'system',
      text: `【精神凝练】${p.name} 踏入「${next.name}」。`,
    });
    current = next;
  }
  if (p.spirit.rank >= MAX_SPIRIT_RANK) p.spirit.exp = 0;
}

/* ============================ 血脉 ============================ */

export function triggerAgitation(p: PlayerRecord, now: number, rng: Rng): void {
  p.blood.agitationUntil = now + rand(rng, 24_000, 36_000);
  p.blood.stableUntil = p.blood.agitationUntil + 12_000;
  p.blood.buffUntil = 0;
  p.wasAgitated = true;
  const push = rng() < 0.5 ? -1 : 1;
  p.blood.gold = clamp(p.blood.gold + push * 2, 35, 65);
  p.blood.silver = 100 - p.blood.gold;
}

/** 单个 2 秒步的修炼结算。 */
export function cultivateTick(
  p: PlayerRecord,
  dt: number,
  now: number,
  rng: Rng,
  events: GameEvent[],
): void {
  const agitated = isAgitated(p, now);
  const buffed = now < p.blood.buffUntil;
  const boneBonus = getBoneBonus(p);
  const multiplier = (agitated ? 0.4 : 1) * (buffed ? 1.25 : 1) * (1 + boneBonus / 100);

  addSoulExp(p, (2.4 + p.soul.rank * 0.45) * multiplier * dt, events);
  addSpiritExp(p, (1.5 + p.spirit.rank * 0.25) * multiplier * dt, events);
  p.stats.cultivateSeconds += dt;

  if (!agitated) {
    p.blood.gold = clamp(p.blood.gold + rand(rng, -0.12, 0.12) * dt, 38, 62);
    p.blood.silver = 100 - p.blood.gold;
  }

  if (p.wasAgitated && !agitated) {
    p.wasAgitated = false;
    events.push({
      kind: 'notify',
      level: 'success',
      text: '血脉躁动已平息，可继续安心修炼。',
    });
  }

  if (!agitated && now > p.blood.stableUntil) {
    const chancePerSecond = 0.004 + (discordOf(p) / 100) * 0.01;
    if (rng() < chancePerSecond * dt) {
      triggerAgitation(p, now, rng);
      events.push({
        kind: 'notify',
        level: 'danger',
        text: '金龙与银龙血脉相冲，进入血脉躁动，修炼收益下降。',
      });
      events.push({
        kind: 'system',
        text: `【血脉躁动】${p.name} 体内两脉相斥，气息紊乱，需同舰魂师安抚。`,
      });
    }
  }
}

export function checkMission(p: PlayerRecord, now: number, events: GameEvent[]): void {
  const active = p.activeMission;
  if (active && !active.done && now >= active.endsAt) {
    active.done = true;
    events.push({
      kind: 'notify',
      level: 'success',
      text: '委托目标已完成，请前往传灵委托站领取奖励。',
    });
    events.push({
      kind: 'system',
      text: `【委托完成】${p.name} 完成了「${active.name}」。`,
    });
  }
}

/* ============================ 惰性回放 ============================ */

export interface SettleResult {
  readonly changed: boolean;
  readonly events: GameEvent[];
}

/**
 * 把一个玩家的状态推进到 `now`。
 *
 * 只按整 2 秒步推进，不足一步的余数留在 `lastTickAt` 里，下次接着算 ——
 * 这样既复刻了原版 tick 循环的步边界语义，又不会累积时间漂移。
 * 单次最多回放 24 小时，超出部分直接丢弃并提示。
 */
export function settle(
  p: PlayerRecord,
  now: number,
  rng: Rng,
): SettleResult {
  const events: GameEvent[] = [];
  if (p.lastTickAt === 0) {
    // 新角色：以下一个整步为起点
    p.lastTickAt = now - (now % TICK_MS);
    p.lastSeenAt = now;
    return { changed: true, events };
  }

  let elapsed = now - p.lastTickAt;
  if (elapsed < TICK_MS) {
    return { changed: false, events };
  }

  let steps = Math.floor(elapsed / TICK_MS);
  if (steps > MAX_STEPS) {
    steps = MAX_STEPS;
    events.push({
      kind: 'notify',
      level: 'info',
      text: '离线时间过长，仅补算最近 24 小时的修炼与委托。',
    });
    p.lastTickAt = now - (now % TICK_MS) - MAX_STEPS * TICK_MS;
    elapsed = now - p.lastTickAt;
  }

  for (let i = 0; i < steps; i += 1) {
    const stepNow = p.lastTickAt + TICK_MS;
    p.lastTickAt = stepNow;
    if (p.cultivating) {
      cultivateTick(p, TICK_SECONDS, stepNow, rng, events);
    }
    checkMission(p, stepNow, events);
  }

  return { changed: true, events };
}

export interface PlayerSettleResult {
  readonly player: PlayerRecord;
  readonly events: GameEvent[];
}

export interface SweepResult {
  readonly changed: readonly PlayerRecord[];
  /** 每个发生变化的玩家各自的结算事件（通知要定向发给本人）。 */
  readonly perPlayer: readonly PlayerSettleResult[];
}

/** 结算整艘星舰的所有玩家（任意玩家上线时调用）。 */
export function settleAll(
  players: readonly PlayerRecord[],
  now: number,
  rng: Rng,
): SweepResult {
  const changed: PlayerRecord[] = [];
  const perPlayer: PlayerSettleResult[] = [];
  for (const p of players) {
    const result = settle(p, now, rng);
    if (result.changed) {
      changed.push(p);
      perPlayer.push({ player: p, events: result.events });
    }
  }
  return { changed, perPlayer };
}

/* ============================ 魂骨 ============================ */

export function makeBone(rng: Rng, tier: number, id: string): Bone {
  const roll = rng();
  let qi: number;
  if (tier >= 3) qi = roll < 0.25 ? 0 : roll < 0.8 ? 1 : 2;
  else if (tier === 2) qi = roll < 0.45 ? 0 : roll < 0.9 ? 1 : 2;
  else qi = roll < 0.7 ? 0 : roll < 0.97 ? 1 : 2;

  const quality = BONE_QUALITIES[qi];
  if (quality === undefined) {
    throw new Error('魂骨品阶越界');
  }
  const bonus = Math.round((2 + qi * 2 + rng() * 1.5) * 10) / 10;
  return {
    id,
    name: `${pick(rng, BONE_TRAITS)}·${pick(rng, BONE_SLOTS)}`,
    quality: quality.name,
    color: quality.color,
    bonus,
    equipped: false,
  };
}

/* ============================ 角色初始化 ============================ */

export interface MakePlayerInput {
  readonly id: string;
  readonly name: string;
  readonly shipId: string;
  readonly token: string;
  readonly bloodline: BloodlineKey;
  readonly now: number;
}

export function makePlayer(input: MakePlayerInput): PlayerRecord {
  const gold = bloodlineStartGold(input.bloodline);
  return {
    id: input.id,
    name: input.name,
    shipId: input.shipId,
    token: input.token,
    bloodlineKey: input.bloodline,
    bloodlineLabel:
      input.bloodline === 'gold' ? '金龙' : input.bloodline === 'silver' ? '银龙' : '均衡',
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
    lastTickAt: input.now - (input.now % TICK_MS),
    lastSeenAt: input.now,
    calmCooldownUntil: 0,
    activeMission: null,
    inventory: makeStarterInventory(),
    stats: { cultivateSeconds: 0, missions: 0, calmGiven: 0, calmReceived: 0 },
  };
}

function bloodlineStartGold(bloodline: BloodlineKey): number {
  return bloodline === 'gold' ? 58 : bloodline === 'silver' ? 42 : 50;
}

function makeStarterInventory(): Inventory {
  return {
    crystals: 12,
    boneMats: 4,
    essence: 1,
    bones: [],
    spirits: [
      { id: 'spirit-bxx', name: '白秀秀', species: '魔魂大白鲨', intimacy: 60, bound: true },
    ],
  };
}

/* ============================ 委托 ============================ */

export function findMission(id: string): MissionDef | undefined {
  return MISSIONS.find((m) => m.id === id);
}

export interface MissionGate {
  readonly ok: boolean;
  readonly text: string;
}

/** 检查能否接下某个委托；返回拒绝原因时 ok 为 false。 */
export function checkMissionGate(p: PlayerRecord, mission: MissionDef): MissionGate {
  if (p.activeMission) {
    return { ok: false, text: '已有一项进行中的委托。' };
  }
  if (p.soul.rank < mission.soulReq) {
    const rank = SOUL_RANKS[mission.soulReq];
    return { ok: false, text: `魂力需达到「${rank?.name ?? '—'}」。` };
  }
  if (p.spirit.rank < mission.spiritReq) {
    const rank = SPIRIT_RANKS[mission.spiritReq];
    return { ok: false, text: `精神力需达到「${rank?.name ?? '—'}」。` };
  }
  return { ok: true, text: '' };
}

export function makeActiveMission(mission: MissionDef, now: number): ActiveMission {
  return {
    id: mission.id,
    name: mission.name,
    category: mission.category,
    endsAt: now + mission.seconds * 1000,
    done: false,
  };
}

export interface ClaimResult {
  readonly lootText: string;
  readonly events: GameEvent[];
}

/** 领取委托奖励；调用方需先确认 activeMission 存在且 done。 */
export function claimMission(
  p: PlayerRecord,
  mission: MissionDef,
  rng: Rng,
  boneId: string,
): ClaimResult {
  const r = mission.rewards;
  p.inventory.crystals += r.crystals;
  p.inventory.boneMats += r.boneMats;
  if (r.essence) p.inventory.essence += r.essence;

  let lootText = `本源晶石 +${r.crystals}，魂骨材料 +${r.boneMats}`;
  if (r.essence) lootText += `，魂灵精魄 +${r.essence}`;
  if (r.boneChance && rng() < r.boneChance) {
    const bone = makeBone(rng, mission.tier, boneId);
    p.inventory.bones.push(bone);
    lootText += `，获得魂骨「${bone.quality}·${bone.name}」`;
  }

  p.activeMission = null;
  p.stats.missions += 1;
  return { lootText, events: [] };
}

/* ============================ 魂骨操作 ============================ */

export interface ToggleBoneResult {
  readonly ok: boolean;
  readonly text: string;
  readonly level: 'info' | 'success' | 'danger';
}

export function toggleBone(p: PlayerRecord, boneId: string): ToggleBoneResult {
  const bone = p.inventory.bones.find((b) => b.id === boneId);
  if (!bone) return { ok: false, text: '', level: 'danger' };

  if (!bone.equipped) {
    const equipped = p.inventory.bones.filter((b) => b.equipped).length;
    if (equipped >= MAX_EQUIPPED_BONES) {
      return { ok: false, text: `最多同时融合 ${MAX_EQUIPPED_BONES} 枚魂骨。`, level: 'danger' };
    }
  }
  bone.equipped = !bone.equipped;
  return {
    ok: true,
    text: bone.equipped
      ? `已融合「${bone.quality}·${bone.name}」，修炼效率 +${bone.bonus}%。`
      : `已卸下「${bone.name}」。`,
    level: 'success',
  };
}

export interface ForgeResult {
  readonly ok: boolean;
  readonly text: string;
  readonly level: 'info' | 'success' | 'danger';
}

export function forgeBone(p: PlayerRecord, rng: Rng, boneId: string): ForgeResult {
  if (
    p.inventory.boneMats < FORGE_COST_BONE_MATS ||
    p.inventory.crystals < FORGE_COST_CRYSTALS
  ) {
    return {
      ok: false,
      text: `锻造需要 ${FORGE_COST_BONE_MATS} 魂骨材料与 ${FORGE_COST_CRYSTALS} 本源晶石。`,
      level: 'danger',
    };
  }
  p.inventory.boneMats -= FORGE_COST_BONE_MATS;
  p.inventory.crystals -= FORGE_COST_CRYSTALS;
  const bone = makeBone(rng, FORGE_TIER, boneId);
  p.inventory.bones.push(bone);
  return {
    ok: true,
    text: `魂骨锻造成功：「${bone.quality}·${bone.name}」，修炼效率 +${bone.bonus}%。`,
    level: 'success',
  };
}

export interface FeedResult {
  readonly ok: boolean;
  readonly text: string;
  readonly level: 'info' | 'success' | 'danger';
}

export function feedSpirit(p: PlayerRecord, events: GameEvent[]): FeedResult {
  const spirit = p.inventory.spirits[0];
  if (!spirit) return { ok: false, text: '', level: 'danger' };
  if (p.inventory.essence < FEED_COST_ESSENCE) {
    return {
      ok: false,
      text: `魂灵精魄不足（需要 ${FEED_COST_ESSENCE} 枚）。`,
      level: 'danger',
    };
  }
  if (spirit.intimacy >= 100) {
    return { ok: false, text: '白秀秀的亲密度已满。', level: 'danger' };
  }
  p.inventory.essence -= FEED_COST_ESSENCE;
  spirit.intimacy = Math.min(100, spirit.intimacy + FEED_INTIMACY_GAIN);
  addSpiritExp(p, FEED_SPIRIT_EXP, events);
  return {
    ok: true,
    text: `白秀秀的亲密度提升至 ${spirit.intimacy}，精神力获得淬炼。`,
    level: 'success',
  };
}

/* ============================ 安抚 ============================ */

export interface CalmResult {
  readonly ok: boolean;
  readonly text: string;
  readonly level: 'info' | 'success' | 'danger';
}

export function calmBlood(
  healer: PlayerRecord,
  target: PlayerRecord,
  now: number,
): CalmResult {
  if (now >= target.blood.agitationUntil) {
    return { ok: false, text: '对方血脉平稳，暂时不需要安抚。', level: 'danger' };
  }
  if (now < healer.calmCooldownUntil) {
    return {
      ok: false,
      text: `调息中，还需 ${Math.ceil((healer.calmCooldownUntil - now) / 1000)} 秒。`,
      level: 'danger',
    };
  }

  target.blood.agitationUntil = 0;
  target.blood.stableUntil = now + CALM_TARGET_STABLE_MS;
  target.blood.buffUntil = now + CALM_BUFF_MS;
  healer.blood.buffUntil = now + CALM_BUFF_MS;
  target.blood.gold = clamp(target.blood.gold + (50 - target.blood.gold) * 0.3, 35, 65);
  target.blood.silver = 100 - target.blood.gold;
  healer.blood.gold = clamp(healer.blood.gold + (50 - healer.blood.gold) * 0.15, 35, 65);
  healer.blood.silver = 100 - healer.blood.gold;
  healer.calmCooldownUntil = now + CALM_COOLDOWN_MS;
  target.wasAgitated = false;
  target.stats.calmReceived += 1;
  healer.stats.calmGiven += 1;

  const spirit = target.inventory.spirits[0];
  if (spirit && spirit.intimacy < 100) {
    spirit.intimacy = Math.min(100, spirit.intimacy + 1);
  }

  return { ok: true, text: '', level: 'success' };
}
