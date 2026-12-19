/**
 * 数值层：所有等级、区域、传送、委托、掉落与冷却常量只在这里。
 * 改平衡先改本文件并同步测试，不要在 handler 或前端里写数字。
 */
import type { ActionKey, RegionKey, RegionView, TeleportView } from '../contract.ts';

/* ------------------------------ 等级 ------------------------------ */

export const TITLES = [
  '魂士', '魂师', '大魂师', '魂尊', '魂宗',
  '魂王', '魂帝', '魂圣', '魂斗罗', '封号斗罗',
] as const;

export const MAX_LEVEL = 100;

export function titleOf(level: number): string {
  if (level >= MAX_LEVEL) return '神级';
  const index = Math.floor((Math.max(1, level) - 1) / 10);
  return TITLES[index] ?? TITLES[0];
}

export function expNeed(level: number): number {
  if (level >= MAX_LEVEL) return 0;
  return Math.floor(90 * Math.pow(1.2, level - 1) + level * 20);
}

/** 每 10 级凝聚一枚魂环。 */
export const RING_INTERVAL = 10;
export const RING_BASE_YEAR = 1000;
export const RING_YEAR_SPREAD = 5000;

/* ------------------------------ 回放 ------------------------------ */

/** 惰性回放必须按整 2 秒步推进，见 CLAUDE.md 铁律 3。 */
export const SETTLE_STEP_MS = 2000;

/** 每个 2 秒步的修炼收益（未计等级加成）。 */
export const CULTIVATE_BASE = 6;
export const CULTIVATE_PER_LEVEL = 0.8;
/** 每 2 秒的精神力折算，仅用于展示成长节奏。 */
export const SPIRIT_SHARE = 0;

/* ------------------------------ 操作 ------------------------------ */

export type ActionSpec = {
  cooldownMs: number;
  exp: number;
  expPerLevel: number;
  crystals: number;
  crystalsPerLevel: number;
  /** 行动需要先支付的魂币（如商铺的魂力淬炼）；省略表示免费。 */
  cost?: number;
};

export const ACTIONS: Record<Exclude<ActionKey, 'cultivate' | 'boss'>, ActionSpec> = {
  mission: { cooldownMs: 45_000, exp: 40, expPerLevel: 8, crystals: 25, crystalsPerLevel: 0 },
  hunt: { cooldownMs: 20_000, exp: 30, expPerLevel: 6, crystals: 12, crystalsPerLevel: 1 },
  explore: { cooldownMs: 30_000, exp: 25, expPerLevel: 5, crystals: 20, crystalsPerLevel: 3 },
  rest: { cooldownMs: 0, exp: 0, expPerLevel: 0, crystals: 5, crystalsPerLevel: 0 },
  arena: { cooldownMs: 60_000, exp: 60, expPerLevel: 10, crystals: 20, crystalsPerLevel: 2 },
  shop: { cooldownMs: 10_000, exp: 120, expPerLevel: 12, crystals: 0, crystalsPerLevel: 0, cost: 30 },
};

export const MOVE_BOUNDS = { min: 0.04, max: 0.96 } as const;

/* ------------------------------ 世界 ------------------------------ */

export const REGIONS: readonly RegionView[] = [
  {
    key: 'plain', name: '武魂平原', sub: '斗罗城 · 主城', color: '#e8c87e', lv: '安全区',
    img: '/map/regions/plain.png',
    desc: '斗罗城坐落在平原中央，武魂广场、任务大厅与拍卖行都在这里。',
    actions: ['mission', 'rest'],
    spots: ['斗罗城', '武魂广场', '任务大厅', '拍卖行', '竞技场', '锻造街'],
  },
  {
    key: 'shrek', name: '史莱克城', sub: '学院 · 海神湖 · 唐门 · 斗兽场', color: '#7fd8ff', lv: '20–60',
    img: '/map/regions/shrek.png',
    desc: '斗罗星第一大城：西北是史莱克学院与海神阁，海神湖波光潋滟；东北是唐门与传灵塔；东南斗兽场鼓声不息；南街商铺林立，云端之上还有一座天空之城。',
    actions: ['cultivate', 'mission', 'arena', 'shop'],
    spots: ['史莱克学院', '海神阁', '海神湖', '唐门', '传灵塔', '斗兽场', '商铺街', '拍卖行', '天空之城', '中央广场'],
  },
  {
    key: 'forest', name: '星斗大森林', sub: '万兽之森', color: '#7dffb0', lv: '10–80',
    img: '/map/regions/forest.png',
    desc: '魂兽栖息之地，猎杀魂兽可淬炼魂力，也有机会获得魂环。',
    actions: ['hunt', 'cultivate'],
    spots: ['星斗大森林', '生命之湖', '魂兽祭坛', '十年区', '万年区', '核心禁地'],
  },
  {
    key: 'ice', name: '极北冰原', sub: '霜寂之北', color: '#bfefff', lv: '35–55',
    img: '/map/regions/ice.png',
    desc: '极光与暴雪之下，雪魂兽成群迁徙，冰层下封存着万年前的残骸。',
    actions: ['hunt', 'explore'],
    spots: ['极北冰原', '冰晶洞窟', '雪原营地', '极光台'],
  },
  {
    key: 'sky', name: '天空之城', sub: '浮空之境', color: '#c9b6ff', lv: '70–80',
    img: '/map/regions/sky.png',
    desc: '云海之上的浮空城，风元素与遗迹交织，只有强者能登临。',
    actions: ['explore', 'mission'],
    spots: ['天空之城', '浮空祭坛', '风之回廊', '雷云之巅'],
  },
  {
    key: 'battle', name: '荒古战场', sub: '万年前的回响', color: '#ffab6b', lv: '自由',
    img: '/map/regions/battle.png',
    desc: '自由 PvP 区，魂力紊乱、亡魂不散，掉落翻倍。',
    actions: ['hunt', 'explore'],
    spots: ['荒古战场', '断剑峡谷', '魂骨矿脉', '残破要塞'],
  },
  {
    key: 'swamp', name: '幽冥沼泽', sub: '瘴起之地', color: '#b58cff', lv: '30–50',
    img: '/map/regions/swamp.png',
    desc: '毒瘴弥漫，古墓与亡者渡口藏在沼泽深处。',
    actions: ['explore', 'hunt'],
    spots: ['幽冥沼泽', '毒瘴林', '古墓群', '亡者渡口'],
  },
  {
    key: 'volcano', name: '落日火山', sub: '赤炎之南', color: '#ff8f6a', lv: '40–70',
    img: '/map/regions/volcano.png',
    desc: '火山口终年喷发，火属性魂兽与地火精华在此汇聚。',
    actions: ['hunt', 'explore'],
    spots: ['落日火山', '熔岩洞', '火灵祭坛', '岩浆瀑布'],
  },
  {
    key: 'sea', name: '海神海域', sub: '潮汐与深蓝', color: '#6fb8ff', lv: '60–80',
    img: '/map/regions/sea.png',
    desc: '海神岛残留神念，深海沟中栖息着巨大的海魂兽。',
    actions: ['explore', 'hunt'],
    spots: ['海神海域', '海神岛', '深海沟', '沉船遗迹'],
  },
  {
    key: 'abyss', name: '深渊裂隙', sub: '不可回望之底', color: '#ff5f7a', lv: '90+',
    img: '/map/regions/abyss.png',
    desc: '深渊气息不断外溢，深渊圣君的投影在此降临。',
    actions: ['boss', 'explore'],
    spots: ['深渊裂隙', '地狱路入口', '深渊祭坛', '深渊圣君'],
  },
];

export const REGION_BY_KEY: ReadonlyMap<RegionKey, RegionView> = new Map(
  REGIONS.map((region) => [region.key, region]),
);

export const TELEPORT: TeleportView = {
  hubImage: '/map/teleport-hub.png',
  cost: 50,
  cooldownSec: 30,
  order: ['shrek', 'forest', 'ice', 'sky', 'battle', 'swamp', 'volcano', 'sea', 'abyss', 'plain'],
};

/* ------------------------------ 世界 Boss ------------------------------ */

export const BOSS = {
  maxHp: 100_000,
  respawnMs: 30_000,
  damageBase: 60,
  damagePerLevel: 12,
  damageSpread: 40,
  cooldownMs: 1000,
  rewardExp: 300,
  rewardCrystals: 200,
} as const;

/* ------------------------------ 边界 ------------------------------ */

export const LIMITS = {
  nameMax: 10,
  chatMax: 120,
  chatIntervalMs: 700,
  chatHistory: 40,
  storedPlayers: 200,
} as const;

export const START = {
  crystals: 120,
  region: 'plain' as RegionKey,
  x: 0.5,
  y: 0.55,
} as const;
