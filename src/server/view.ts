/**
 * 视图层：把持久化记录组装成协议视图。
 */
import type {
  BossRecord, BossState, PlayerRecord, RegionKey, RosterEntry, SelfState, SkillView, Soul, SoulPassive,
} from '../contract.ts';
import { cooldownsRemaining } from './game.ts';
import {
  BOSSES, BOSS_DAMAGE_BOARD_SIZE, BOSS_ENRAGE_RATIO, SKILLS, SOUL_PASSIVES, expNeed, heroOf, titleOf,
} from './game-data.ts';

export function selfState(record: PlayerRecord, now: number): SelfState {
  return {
    name: record.name,
    soul: record.soul,
    hero: heroOf(record.soul),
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
    hero: heroOf(record.soul),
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
  const enraged = !boss.dead && boss.hp > 0 && boss.hp / boss.maxHp <= BOSS_ENRAGE_RATIO;
  const damageBoard = Object.entries(boss.damage ?? {})
    .map(([name, damage]) => ({ name, damage }))
    .sort((a, b) => b.damage - a.damage)
    .slice(0, BOSS_DAMAGE_BOARD_SIZE);
  return {
    region,
    name: spec.name,
    title: spec.title,
    hp: boss.hp,
    maxHp: boss.maxHp,
    dead: boss.dead,
    enraged,
    damageBoard,
    ...(boss.killer === undefined ? {} : { killer: boss.killer }),
  };
}

/** 武魂被动的展示信息（不含倍率，倍率只在 game-data）。 */
export function soulPassiveView(soul: Soul): SoulPassive {
  const spec = SOUL_PASSIVES[soul];
  return { label: spec.label, desc: spec.desc };
}

/** 当前本命魂师的两个魂技（展示信息；不含伤害数值）。 */
export function skillViews(soul: Soul): SkillView[] {
  return SKILLS[heroOf(soul)].map((spec) => ({
    id: spec.id,
    name: spec.name,
    desc: spec.desc,
    unlockLevel: spec.unlockLevel,
    cost: spec.cost,
    cooldownMs: spec.cooldownMs,
  }));
}
