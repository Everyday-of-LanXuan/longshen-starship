/**
 * 纯逻辑层：结算、升级、传送、委托、猎杀、探索、世界 Boss。
 * 不读时钟、不读随机数：now 与 rng 一律由调用方传入（CLAUDE.md 铁律 5）。
 */
import type {
  ActionKey, BossRecord, PlayerRecord, RegionKey, Ring, Soul,
} from '../contract.ts';
import {
  ACTIONS, BOSSES, CULTIVATE_BASE, CULTIVATE_PER_LEVEL, LIMITS, MAX_LEVEL,
  MOVE_BOUNDS, REGION_BY_KEY, RING_BASE_YEAR, RING_INTERVAL, RING_YEAR_SPREAD,
  SETTLE_STEP_MS, SOUL_PASSIVES, SPAWNS, START, TELEPORT, expNeed, titleOf,
} from './game-data.ts';
import { isWalkable } from './map-walkable.ts';

export type Rng = () => number;

export type Outcome = {
  record: PlayerRecord;
  code?: 'COOLDOWN' | 'NO_CRYSTALS' | 'REGION_LOCKED' | 'NEED_LEVEL' | 'NOT_HERE' | 'ALREADY_DONE';
  notice?: { level: 'info' | 'success' | 'danger'; text: string };
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function makeRing(level: number, rng: Rng): Ring {
  const base = level * RING_BASE_YEAR;
  return {
    year: base + Math.floor(rng() * RING_YEAR_SPREAD),
    color: '#f0d79a',
  };
}

export function createPlayer(name: string, soul: Soul, now: number): PlayerRecord {
  return {
    name,
    soul,
    level: 1,
    exp: 0,
    rings: [],
    crystals: START.crystals,
    region: START.region,
    x: START.x,
    y: START.y,
    cultivating: false,
    cooldowns: {},
    stats: { missions: 0, hunts: 0, explores: 0, bossHits: 0 },
    lastSettleAt: now,
    createdAt: now,
    lastSeenAt: now,
  };
}

/**
 * 加魂力。升级时 exp 归零、丢弃溢出（与既有 2 秒步回放保持一致的数值口径）。
 */
export function addSoulExp(record: PlayerRecord, amount: number, rng: Rng): PlayerRecord {
  if (record.level >= MAX_LEVEL) return record;
  let level = record.level;
  let exp = record.exp + amount;
  const rings = [...record.rings];

  while (level < MAX_LEVEL && exp >= expNeed(level)) {
    exp = 0;
    level += 1;
    if (level % RING_INTERVAL === 0) rings.push(makeRing(level, rng));
  }
  if (level >= MAX_LEVEL) exp = 0;

  return { ...record, level, exp, rings };
}

/**
 * 惰性回放：把 lastSettleAt 按整 2 秒推进到 now。
 * 不允许一次按大 dt 结算，否则升级溢出与收益都会变（CLAUDE.md 铁律 3）。
 */
export function settle(record: PlayerRecord, now: number, rng: Rng): PlayerRecord {
  if (now <= record.lastSettleAt) return record;

  let current = record;
  let cursor = record.lastSettleAt;

  while (cursor + SETTLE_STEP_MS <= now) {
    cursor += SETTLE_STEP_MS;
    if (!current.cultivating) continue;
    const gain = (CULTIVATE_BASE + current.level * CULTIVATE_PER_LEVEL)
      * (SOUL_PASSIVES[current.soul].cultivateExpMul ?? 1);
    current = addSoulExp(current, gain, rng);
  }

  if (current === record) return { ...record, lastSettleAt: cursor };
  return { ...current, lastSettleAt: cursor };
}

export function move(record: PlayerRecord, x: number, y: number): PlayerRecord {
  const nx = clamp(x, MOVE_BOUNDS.min, MOVE_BOUNDS.max);
  const ny = clamp(y, MOVE_BOUNDS.min, MOVE_BOUNDS.max);
  if (!isWalkable(record.region, nx, ny)) return record;
  return {
    ...record,
    x: nx,
    y: ny,
  };
}

function hasAction(region: RegionKey, action: ActionKey): boolean {
  const view = REGION_BY_KEY.get(region);
  return view ? view.actions.includes(action) : false;
}

/** 切换修炼；只有允许修炼的区域可以开启。 */
export function toggleCultivate(record: PlayerRecord): Outcome {
  if (!hasAction(record.region, 'cultivate')) {
    return { record, code: 'REGION_LOCKED', notice: { level: 'danger', text: '此地灵韵不足，无法修炼。' } };
  }
  const cultivating = !record.cultivating;
  return {
    record: { ...record, cultivating },
    notice: { level: 'info', text: cultivating ? '盘膝而坐，魂力缓缓流转……' : '已停止修炼。' },
  };
}

/** 委托 / 猎杀 / 探索 / 歇脚 / 斗兽场 / 商铺：统一走冷却与区域可用性校验。 */
export function doAction(record: PlayerRecord, action: ActionKey, now: number, rng: Rng): Outcome {
  if (action === 'cultivate') return toggleCultivate(record);
  if (action === 'boss') {
    return { record, code: 'NOT_HERE', notice: { level: 'danger', text: '请直接挑战当前区域的世界 Boss。' } };
  }
  if (!hasAction(record.region, action)) {
    return { record, code: 'REGION_LOCKED', notice: { level: 'danger', text: '此区域无法执行该行动。' } };
  }

  const spec = ACTIONS[action];
  const readyAt = record.cooldowns[action] ?? 0;
  if (readyAt > now) {
    const seconds = Math.ceil((readyAt - now) / 1000);
    return {
      record,
      code: 'COOLDOWN',
      notice: { level: 'danger', text: `尚需等待 ${seconds} 秒。` },
    };
  }

  const cost = spec.cost ?? 0;
  if (cost > 0 && record.crystals < cost) {
    return {
      record,
      code: 'NO_CRYSTALS',
      notice: { level: 'danger', text: `魂币不足，需要 ${cost} 魂币。` },
    };
  }

  const passive = SOUL_PASSIVES[record.soul];
  const exp = Math.round((spec.exp + record.level * spec.expPerLevel) * (passive.actionExpMul ?? 1));
  const crystals = Math.round((spec.crystals + record.level * spec.crystalsPerLevel) * (passive.crystalMul ?? 1)) - cost;
  let next = addSoulExp(record, exp, rng);
  next = {
    ...next,
    crystals: next.crystals + crystals,
    cooldowns: { ...next.cooldowns, [action]: now + spec.cooldownMs },
    stats: {
      ...next.stats,
      missions: next.stats.missions + (action === 'mission' ? 1 : 0),
      hunts: next.stats.hunts + (action === 'hunt' ? 1 : 0),
      explores: next.stats.explores + (action === 'explore' ? 1 : 0),
    },
  };

  const labels: Record<'mission' | 'hunt' | 'explore' | 'rest' | 'arena' | 'shop', string> = {
    mission: `完成一项委托：魂力 +${exp}，魂币 +${crystals}。`,
    hunt: `猎杀了一头魂兽：魂力 +${exp}，魂币 +${crystals}。`,
    explore: `探索有所收获：魂力 +${exp}，魂币 +${crystals}。`,
    rest: `在城中歇脚：魂币 +${crystals}。`,
    arena: `斗兽场试炼：魂力 +${exp}，魂币 +${crystals}。`,
    shop: `在商铺购得魂力淬炼：花费 ${cost} 魂币，魂力 +${exp}。`,
  };

  return { record: next, notice: { level: 'success', text: labels[action] } };
}

/** 万象传送阵：费用与冷却来自数值层，不写死。 */
export function teleport(record: PlayerRecord, region: RegionKey, now: number): Outcome {
  if (record.region === region) {
    return { record, notice: { level: 'info', text: '你已在此区域。' } };
  }
  const target = REGION_BY_KEY.get(region);
  if (target && record.level < target.minLevel) {
    return {
      record,
      code: 'NEED_LEVEL',
      notice: {
        level: 'danger',
        text: `「${target.name}」需达到 ${target.minLevel} 级才能进入（当前 ${record.level} 级）。`,
      },
    };
  }
  const readyAt = record.cooldowns['teleport'] ?? 0;
  if (readyAt > now) {
    const seconds = Math.ceil((readyAt - now) / 1000);
    return { record, code: 'COOLDOWN', notice: { level: 'danger', text: `传送阵冷却中（${seconds} 秒）。` } };
  }
  if (record.crystals < TELEPORT.cost) {
    return {
      record,
      code: 'NO_CRYSTALS',
      notice: { level: 'danger', text: `魂币不足，传送需要 ${TELEPORT.cost} 魂币。` },
    };
  }

  return {
    record: {
      ...record,
      region,
      x: SPAWNS[region].x,
      y: SPAWNS[region].y,
      cultivating: false,
      crystals: record.crystals - TELEPORT.cost,
      cooldowns: { ...record.cooldowns, teleport: now + TELEPORT.cooldownSec * 1000 },
    },
    notice: { level: 'success', text: `万象传送阵启动，已抵达「${target?.name ?? region}」。` },
  };
}

/** 世界 Boss 的惰性重生：不靠定时器，下一次交互时按时间判断。 */
export function settleBoss(region: RegionKey, boss: BossRecord, now: number): BossRecord {
  if (boss.dead && now >= boss.respawnAt) {
    const spec = BOSSES[region];
    return { hp: spec.maxHp, maxHp: spec.maxHp, dead: false, respawnAt: 0 };
  }
  return boss;
}

export function makeBoss(region: RegionKey, now: number): BossRecord {
  const spec = BOSSES[region];
  return { hp: spec.maxHp, maxHp: spec.maxHp, dead: false, respawnAt: now };
}

export type BossOutcome = {
  record: PlayerRecord;
  boss: BossRecord;
  code?: 'COOLDOWN' | 'ALREADY_DONE';
  notice?: { level: 'info' | 'success' | 'danger'; text: string };
};

export function hitBoss(
  record: PlayerRecord,
  boss: BossRecord,
  now: number,
  rng: Rng,
): BossOutcome {
  const spec = BOSSES[record.region];
  const readyAt = record.cooldowns['boss'] ?? 0;
  if (readyAt > now) {
    return { record, boss, code: 'COOLDOWN', notice: { level: 'danger', text: '出手太快了。' } };
  }
  if (boss.dead) {
    return {
      record,
      boss,
      code: 'ALREADY_DONE',
      notice: { level: 'info', text: `${spec.name}尚未降临。` },
    };
  }

  const damage = spec.damageBase + record.level * spec.damagePerLevel
    + Math.floor(rng() * spec.damageSpread);
  const hp = Math.max(0, boss.hp - damage);
  const dead = hp === 0;
  const nextBoss: BossRecord = dead
    ? { ...boss, hp, dead: true, respawnAt: now + spec.respawnMs }
    : { ...boss, hp };

  let nextRecord: PlayerRecord = {
    ...record,
    cooldowns: { ...record.cooldowns, boss: now + spec.cooldownMs },
    stats: { ...record.stats, bossHits: record.stats.bossHits + 1 },
  };

  const passive = SOUL_PASSIVES[record.soul];
  const rewardExp = Math.round(spec.rewardExp * (passive.actionExpMul ?? 1));
  const rewardCrystals = Math.round(spec.rewardCrystals * (passive.crystalMul ?? 1));
  if (dead) {
    nextRecord = addSoulExp(
      { ...nextRecord, crystals: nextRecord.crystals + rewardCrystals },
      rewardExp,
      rng,
    );
  }

  return {
    record: nextRecord,
    boss: nextBoss,
    notice: dead
      ? { level: 'success', text: `你击退了${spec.name}，魂币 +${rewardCrystals}。` }
      : { level: 'info', text: `对${spec.name}造成 ${damage} 点伤害。` },
  };
}

export function cooldownsRemaining(record: PlayerRecord, now: number): Record<string, number> {
  const result: Record<string, number> = {};
  for (const [key, readyAt] of Object.entries(record.cooldowns)) {
    const remain = readyAt - now;
    if (remain > 0) result[key] = remain;
  }
  return result;
}

export function clampName(name: string): string {
  return name.trim().slice(0, LIMITS.nameMax);
}

export function clampChat(text: string): string {
  return text.trim().slice(0, LIMITS.chatMax);
}

export function isTitleOf(level: number): string {
  return titleOf(level);
}
