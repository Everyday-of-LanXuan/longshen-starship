import { z } from 'zod';

import { MAX_SPIRIT_RANK, MAX_SOUL_RANK, SOUL_RANKS, SPIRIT_RANKS } from './game-data.ts';
import { discordOf, getBoneBonus, isAgitated, round1, soulRingsOf } from './game.ts';
import type { PlayerRecord, Rng } from './schema.ts';

/* ============================ 视图结构 ============================ */

export interface RankView {
  rank: number;
  name: string;
  exp: number;
  need: number;
  percent: number;
  max: boolean;
  next: string;
}

export interface BloodView {
  gold: number;
  silver: number;
  discord: number;
  agitated: boolean;
  agitationEndsAt: number;
  resonance: boolean;
  buffEndsAt: number;
  stableUntil: number;
}

export interface ActiveMissionView {
  id: string;
  name: string;
  category: string;
  endsAt: number;
  done: boolean;
  remainMs: number;
}

export interface SelfState {
  id: string;
  name: string;
  shipId: string;
  bloodlineKey: string;
  bloodlineLabel: string;
  soul: RankView;
  spirit: RankView;
  blood: BloodView;
  cultivating: boolean;
  boneBonus: number;
  onlineCount: number;
  rings: string[];
  inventory: PlayerRecord['inventory'];
  activeMission: ActiveMissionView | null;
  stats: PlayerRecord['stats'];
  calmCooldownEndsAt: number;
}

export interface RosterEntry {
  id: string;
  name: string;
  bloodlineLabel: string;
  soulRank: string;
  spiritRank: string;
  cultivating: boolean;
  agitated: boolean;
  online: boolean;
}

function rankView(
  rank: number,
  exp: number,
  table: readonly { name: string; need: number }[],
  maxRank: number,
): RankView {
  const def = table[rank];
  const isMax = rank >= maxRank;
  const need = isMax ? 0 : (def?.need ?? 0);
  const next = isMax ? '已至巅峰' : (table[rank + 1]?.name ?? '已至巅峰');
  return {
    rank,
    name: def?.name ?? '—',
    exp: Math.floor(exp),
    need,
    percent: isMax ? 100 : Math.min(100, Math.floor((exp / (need || 1)) * 100)),
    max: isMax,
    next,
  };
}

/** 单个玩家的完整视图（原版 selfState）。 */
export function selfState(
  p: PlayerRecord,
  now: number,
  onlineCount: number,
): SelfState {
  const buffed = now < p.blood.buffUntil;
  return {
    id: p.id,
    name: p.name,
    shipId: p.shipId,
    bloodlineKey: p.bloodlineKey,
    bloodlineLabel: p.bloodlineLabel,
    soul: rankView(p.soul.rank, p.soul.exp, SOUL_RANKS, MAX_SOUL_RANK),
    spirit: rankView(p.spirit.rank, p.spirit.exp, SPIRIT_RANKS, MAX_SPIRIT_RANK),
    blood: {
      gold: round1(p.blood.gold),
      silver: round1(p.blood.silver),
      discord: discordOf(p),
      agitated: isAgitated(p, now),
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
          id: p.activeMission.id,
          name: p.activeMission.name,
          category: p.activeMission.category,
          endsAt: p.activeMission.endsAt,
          done: p.activeMission.done,
          remainMs: Math.max(0, p.activeMission.endsAt - now),
        }
      : null,
    stats: p.stats,
    calmCooldownEndsAt: p.calmCooldownUntil,
  };
}

/** 在线列表条目（原版 rosterOf）。 */
export function rosterEntry(
  p: PlayerRecord,
  online: boolean,
  now: number,
): RosterEntry {
  return {
    id: p.id,
    name: p.name,
    bloodlineLabel: p.bloodlineLabel,
    soulRank: SOUL_RANKS[p.soul.rank]?.name ?? '—',
    spiritRank: SPIRIT_RANKS[p.spirit.rank]?.name ?? '—',
    cultivating: p.cultivating,
    agitated: isAgitated(p, now),
    online,
  };
}

export function sortRoster(list: RosterEntry[]): RosterEntry[] {
  return list.sort(
    (a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name, 'zh'),
  );
}

/* ============================ 入站校验 ============================ */

export function safeParseOrNull<T>(schema: z.ZodType<T>, value: unknown): T | null {
  const parsed = schema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/* ============================ 小工具 ============================ */

export function newId(rng: Rng, prefix: string): string {
  return `${prefix}${Math.floor(rng() * 0x1_0000_0000).toString(36)}`;
}
