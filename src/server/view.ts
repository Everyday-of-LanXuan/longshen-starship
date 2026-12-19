/**
 * 视图层：把持久化记录组装成协议视图。
 */
import type {
  BossRecord, BossState, PlayerRecord, RegionKey, RosterEntry, SelfState, Soul, SoulPassive,
} from '../contract.ts';
import { cooldownsRemaining } from './game.ts';
import { BOSSES, SOUL_PASSIVES, expNeed, titleOf } from './game-data.ts';

export function selfState(record: PlayerRecord, now: number): SelfState {
  return {
    name: record.name,
    soul: record.soul,
    level: record.level,
    title: titleOf(record.level),
    exp: Math.floor(record.exp),
    need: expNeed(record.level),
    rings: record.rings,
    crystals: record.crystals,
    region: record.region,
    x: record.x,
    y: record.y,
    cultivating: record.cultivating,
    cooldowns: cooldownsRemaining(record, now),
  };
}

export function rosterEntry(record: PlayerRecord, online: boolean): RosterEntry {
  return {
    name: record.name,
    level: record.level,
    title: titleOf(record.level),
    region: record.region,
    x: record.x,
    y: record.y,
    online,
  };
}

export function bossState(region: RegionKey, boss: BossRecord): BossState {
  const spec = BOSSES[region];
  return { region, name: spec.name, title: spec.title, hp: boss.hp, maxHp: boss.maxHp, dead: boss.dead };
}

/** 武魂被动的展示信息（不含倍率，倍率只在 game-data）。 */
export function soulPassiveView(soul: Soul): SoulPassive {
  const spec = SOUL_PASSIVES[soul];
  return { label: spec.label, desc: spec.desc };
}
