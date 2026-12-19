/**
 * 数值层：所有等级、区域、传送、委托、掉落与冷却常量只在这里。
 * 改平衡先改本文件并同步测试，不要在 handler 或前端里写数字。
 */
import type {
  ActionKey, HeroKey, RegionKey, RegionView, SkillId, Soul, TeleportView,
} from '../contract.ts';
import { AUTH_RULES, HeroKeySchema } from '../contract.ts';
import { WALKABLE } from './map-walkable.ts';

/** 本命魂师：七怪键即自身；旧档 gold / silver / twin 视为蓝轩宇。 */
export function heroOf(soul: Soul): HeroKey {
  const parsed = HeroKeySchema.safeParse(soul);
  return parsed.success ? parsed.data : 'xuanyu';
}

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

/** 单次离线回放上限：24 小时（超出的离线时间不再结算，避免一次交互打爆 CPU）。 */
export const MAX_OFFLINE_MS = 24 * 60 * 60 * 1000;
export const MAX_OFFLINE_STEPS = MAX_OFFLINE_MS / SETTLE_STEP_MS;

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
  rest: { cooldownMs: 30_000, exp: 0, expPerLevel: 0, crystals: 5, crystalsPerLevel: 0 },
  arena: { cooldownMs: 60_000, exp: 60, expPerLevel: 10, crystals: 20, crystalsPerLevel: 2 },
  shop: { cooldownMs: 10_000, exp: 120, expPerLevel: 12, crystals: 0, crystalsPerLevel: 0, cost: 30 },
};

/** 武魂被动：只作用在对应收益上；缺省倍率视为 1。 */
export type SoulPassiveSpec = {
  label: string;
  desc: string;
  /** 静心修炼（settle 每 2 秒步）的魂力倍率 */
  cultivateExpMul?: number;
  /** 行动与 Boss 魂力奖励的倍率 */
  actionExpMul?: number;
  /** 魂币奖励的倍率 */
  crystalMul?: number;
  /** 对世界 Boss 的伤害倍率（普攻与魂技都生效） */
  bossDamageMul?: number;
  /** 行动与 Boss 出手的冷却倍率（<1 为缩短） */
  cooldownMul?: number;
};

export const SOUL_PASSIVES: Record<Soul, SoulPassiveSpec> = {
  gold: {
    label: '金纹 · 生生不息',
    desc: '静心修炼的魂力收益 +10%。',
    cultivateExpMul: 1.1,
  },
  silver: {
    label: '银纹 · 聚财',
    desc: '所有魂币奖励 +20%。',
    crystalMul: 1.2,
  },
  twin: {
    label: '双生 · 共鸣',
    desc: '委托、猎杀、探索、斗兽场与 Boss 的魂力收益 +8%。',
    actionExpMul: 1.08,
  },
  // ---- 七怪本命魂师被动（P4） ----
  xuanyu: {
    label: '龙神血脉',
    desc: '修炼与行动的魂力收益 +6%。',
    cultivateExpMul: 1.06,
    actionExpMul: 1.06,
  },
  baixiu: {
    label: '冰潮',
    desc: '对世界 Boss 的伤害 +12%。',
    bossDamageMul: 1.12,
  },
  lanmeng: {
    label: '冰雪',
    desc: '行动与 Boss 出手的冷却时间 -12%。',
    cooldownMul: 0.88,
  },
  qianlei: {
    label: '召唤金钱',
    desc: '所有魂币奖励 +18%。',
    crystalMul: 1.18,
  },
  liufeng: {
    label: '疾风',
    desc: '行动与 Boss 的魂力收益 +12%。',
    actionExpMul: 1.12,
  },
  yuanen: {
    label: '精灵亲和',
    desc: '静心修炼的魂力收益 +14%。',
    cultivateExpMul: 1.14,
  },
  tangyu: {
    label: '五行轮转',
    desc: '行动与 Boss 的魂力收益 +8%，魂币奖励 +8%。',
    actionExpMul: 1.08,
    crystalMul: 1.08,
  },
};

/* ------------------------------ 魂技 ------------------------------ */

export type SkillSpec = {
  id: SkillId;
  name: string;
  desc: string;
  /** 解锁等级：1 级用基础魂技，10 级（凝聚第一枚魂环）解锁更强魂技 */
  unlockLevel: number;
  /** 施放消耗的魂力（exp） */
  cost: number;
  cooldownMs: number;
  damageBase: number;
  damagePerLevel: number;
  damageSpread: number;
};

/**
 * 七怪各两个代表魂技（名字取自原著；数值为网页 Demo 的游戏化演绎）。
 * 只在当前区域的世界 Boss 战里施放；伤害吃「冰潮」等 bossDamageMul 与狂暴倍率。
 */
export const SKILLS: Record<HeroKey, readonly SkillSpec[]> = {
  xuanyu: [
    { id: 'xuanyu_roar', name: '龙神咆哮', desc: '风元素与黄金龙吼合鸣，对当前世界 Boss 造成重击。', unlockLevel: 1, cost: 12, cooldownMs: 8_000, damageBase: 140, damagePerLevel: 34, damageSpread: 36 },
    { id: 'xuanyu_breath', name: '九元素龙息', desc: '九种元素汇于一息，轰向当前世界 Boss。', unlockLevel: 10, cost: 30, cooldownMs: 18_000, damageBase: 400, damagePerLevel: 84, damageSpread: 60 },
  ],
  baixiu: [
    { id: 'baixiu_tide', name: '冰潮', desc: '极寒冰潮拍向 Boss，附带刺骨寒意。', unlockLevel: 1, cost: 12, cooldownMs: 8_000, damageBase: 150, damagePerLevel: 34, damageSpread: 36 },
    { id: 'baixiu_dance', name: '天魔舞天机', desc: '天魔舞动，冰与暗的力量席卷 Boss。', unlockLevel: 10, cost: 30, cooldownMs: 18_000, damageBase: 430, damagePerLevel: 86, damageSpread: 60 },
  ],
  lanmeng: [
    { id: 'lanmeng_snow', name: '雪女降临', desc: '冰天雪女降临，召来暴雪重创 Boss。', unlockLevel: 1, cost: 12, cooldownMs: 9_000, damageBase: 135, damagePerLevel: 32, damageSpread: 34 },
    { id: 'lanmeng_zero', name: '绝对零度', desc: '将一切冻结的极寒，Boss 亦难幸免。', unlockLevel: 10, cost: 30, cooldownMs: 20_000, damageBase: 390, damagePerLevel: 82, damageSpread: 58 },
  ],
  qianlei: [
    { id: 'qianlei_gate', name: '召唤之门', desc: '打开召唤之门，接引魂兽扑向 Boss。', unlockLevel: 1, cost: 12, cooldownMs: 10_000, damageBase: 160, damagePerLevel: 36, damageSpread: 40 },
    { id: 'qianlei_legion', name: '比蒙军团召唤', desc: '九扇光门齐开，比蒙军团踏向 Boss。', unlockLevel: 10, cost: 30, cooldownMs: 22_000, damageBase: 450, damagePerLevel: 90, damageSpread: 64 },
  ],
  liufeng: [
    { id: 'liufeng_rift', name: '次元裂隙', desc: '白龙王枪撕开次元裂隙，瞬袭 Boss。', unlockLevel: 1, cost: 10, cooldownMs: 6_000, damageBase: 115, damagePerLevel: 28, damageSpread: 28 },
    { id: 'liufeng_fall', name: '舍身白龙陨', desc: '燃烧血脉的拼命一击，白龙陨落般砸向 Boss。', unlockLevel: 10, cost: 26, cooldownMs: 16_000, damageBase: 360, damagePerLevel: 78, damageSpread: 54 },
  ],
  yuanen: [
    { id: 'yuanen_drum', name: '雷灵战鼓', desc: '雷灵战鼓擂响，天罚落向 Boss。', unlockLevel: 1, cost: 12, cooldownMs: 9_000, damageBase: 145, damagePerLevel: 34, damageSpread: 36 },
    { id: 'yuanen_war', name: '斗灵战神', desc: '精灵王弓拉满，斗灵战神之力贯注一箭。', unlockLevel: 10, cost: 28, cooldownMs: 18_000, damageBase: 410, damagePerLevel: 84, damageSpread: 60 },
  ],
  tangyu: [
    { id: 'tangyu_dun', name: '五行遁法', desc: '借五行之力遁至 Boss 身侧，五色神光轰落。', unlockLevel: 1, cost: 12, cooldownMs: 8_000, damageBase: 140, damagePerLevel: 33, damageSpread: 36 },
    { id: 'tangyu_slash', name: '天地斩', desc: '麒麟之力汇于一斩，天地为之变色。', unlockLevel: 10, cost: 30, cooldownMs: 18_000, damageBase: 420, damagePerLevel: 86, damageSpread: 60 },
  ],
};

const allSkills: SkillSpec[] = [];
for (const list of Object.values(SKILLS)) allSkills.push(...list);
export const SKILL_BY_ID: ReadonlyMap<SkillId, SkillSpec> = new Map(allSkills.map((spec) => [spec.id, spec]));

export const MOVE_BOUNDS = { min: 0.04, max: 0.96 } as const;

/** 单次 move 允许的最大格距（格单位）：逐格行走；略大于 1 以容忍浮点误差，同格挪步也算 0。 */
export const MOVE_MAX_STEPS = 1.0001;

/* ------------------------------ 世界 ------------------------------ */

export const REGIONS: readonly RegionView[] = [
  {
    key: 'plain', name: '武魂平原', sub: '斗罗城 · 主城', color: '#e8c87e', lv: '安全区', minLevel: 1,
    img: '/map/regions/plain.webp',
    desc: '斗罗城坐落在平原中央，武魂广场、任务大厅与拍卖行都在这里。',
    actions: ['mission', 'rest', 'boss'],
    spots: ['斗罗城', '武魂广场', '任务大厅', '拍卖行', '竞技场', '锻造街'],
    walkable: WALKABLE.plain,
  },
  {
    key: 'shrek', name: '史莱克城', sub: '学院 · 海神湖 · 唐门 · 斗兽场', color: '#7fd8ff', lv: '3 级起', minLevel: 3,
    img: '/map/regions/shrek.webp',
    desc: '斗罗星第一大城：西北是史莱克学院与海神阁，海神湖波光潋滟；东北是唐门与传灵塔；东南斗兽场鼓声不息；南街商铺林立，云端之上还有一座天空之城。',
    actions: ['cultivate', 'mission', 'arena', 'shop', 'boss'],
    spots: ['史莱克学院', '海神阁', '海神湖', '唐门', '传灵塔', '斗兽场', '商铺街', '拍卖行', '天空之城', '中央广场'],
    walkable: WALKABLE.shrek,
  },
  {
    key: 'forest', name: '星斗大森林', sub: '万兽之森', color: '#7dffb0', lv: '1 级起', minLevel: 1,
    img: '/map/regions/forest.webp',
    desc: '魂兽栖息之地，猎杀魂兽可淬炼魂力，也有机会获得魂环。',
    actions: ['hunt', 'cultivate', 'boss'],
    spots: ['星斗大森林', '生命之湖', '魂兽祭坛', '十年区', '万年区', '核心禁地'],
    walkable: WALKABLE.forest,
  },
  {
    key: 'ice', name: '极北冰原', sub: '霜寂之北', color: '#bfefff', lv: '6 级起', minLevel: 6,
    img: '/map/regions/ice.webp',
    desc: '极光与暴雪之下，雪魂兽成群迁徙，冰层下封存着万年前的残骸。',
    actions: ['hunt', 'explore', 'boss'],
    spots: ['极北冰原', '冰晶洞窟', '雪原营地', '极光台'],
    walkable: WALKABLE.ice,
  },
  {
    key: 'sky', name: '永恒之城', sub: '浮空之境', color: '#c9b6ff', lv: '10 级起', minLevel: 10,
    img: '/map/regions/sky.webp',
    desc: '云海之上的浮空城，风元素与遗迹交织，只有强者能登临。',
    actions: ['explore', 'mission', 'boss'],
    spots: ['永恒之城', '浮空祭坛', '风之回廊', '雷云之巅'],
    walkable: WALKABLE.sky,
  },
  {
    key: 'battle', name: '荒古战场', sub: '万年前的回响', color: '#ffab6b', lv: '4 级起', minLevel: 4,
    img: '/map/regions/battle.webp',
    desc: '自由 PvP 区，魂力紊乱、亡魂不散，掉落翻倍。',
    actions: ['hunt', 'explore', 'boss'],
    spots: ['荒古战场', '断剑峡谷', '魂骨矿脉', '残破要塞'],
    walkable: WALKABLE.battle,
  },
  {
    key: 'swamp', name: '幽冥沼泽', sub: '瘴起之地', color: '#b58cff', lv: '5 级起', minLevel: 5,
    img: '/map/regions/swamp.webp',
    desc: '毒瘴弥漫，古墓与亡者渡口藏在沼泽深处。',
    actions: ['explore', 'hunt', 'boss'],
    spots: ['幽冥沼泽', '毒瘴林', '古墓群', '亡者渡口'],
    walkable: WALKABLE.swamp,
  },
  {
    key: 'volcano', name: '落日火山', sub: '赤炎之南', color: '#ff8f6a', lv: '7 级起', minLevel: 7,
    img: '/map/regions/volcano.webp',
    desc: '火山口终年喷发，火属性魂兽与地火精华在此汇聚。',
    actions: ['hunt', 'explore', 'boss'],
    spots: ['落日火山', '熔岩洞', '火灵祭坛', '岩浆瀑布'],
    walkable: WALKABLE.volcano,
  },
  {
    key: 'sea', name: '海神海域', sub: '潮汐与深蓝', color: '#6fb8ff', lv: '8 级起', minLevel: 8,
    img: '/map/regions/sea.webp',
    desc: '海神岛残留神念，深海沟中栖息着巨大的海魂兽。',
    actions: ['explore', 'hunt', 'boss'],
    spots: ['海神海域', '海神岛', '深海沟', '沉船遗迹'],
    walkable: WALKABLE.sea,
  },
  {
    key: 'abyss', name: '深渊裂隙', sub: '不可回望之底', color: '#ff5f7a', lv: '12 级起', minLevel: 12,
    img: '/map/regions/abyss.webp',
    desc: '深渊气息不断外溢，深渊圣君的投影在此降临。',
    actions: ['boss', 'explore'],
    spots: ['深渊裂隙', '地狱路入口', '深渊祭坛', '深渊圣君'],
    walkable: WALKABLE.abyss,
  },
];

export const REGION_BY_KEY: ReadonlyMap<RegionKey, RegionView> = new Map(
  REGIONS.map((region) => [region.key, region]),
);

export const TELEPORT: TeleportView = {
  hubImage: '/map/teleport-hub.webp',
  cost: 50,
  cooldownSec: 30,
  order: ['shrek', 'forest', 'ice', 'sky', 'battle', 'swamp', 'volcano', 'sea', 'abyss', 'plain'],
};

/** 传送落点（归一化坐标）；落日火山的默认中心在岩浆上，改落左侧岩地。 */
export const SPAWNS: Record<RegionKey, { x: number; y: number }> = {
  plain: { x: 0.5, y: 0.55 },
  shrek: { x: 0.5, y: 0.55 },
  forest: { x: 0.5, y: 0.55 },
  ice: { x: 0.5, y: 0.55 },
  sky: { x: 0.5, y: 0.55 },
  battle: { x: 0.5, y: 0.55 },
  swamp: { x: 0.5, y: 0.55 },
  volcano: { x: 0.22, y: 0.55 },
  sea: { x: 0.5, y: 0.55 },
  abyss: { x: 0.5, y: 0.55 },
};

/* ------------------------------ 世界 Boss ------------------------------ */

export type BossSpec = {
  name: string;
  title: string;
  maxHp: number;
  respawnMs: number;
  damageBase: number;
  damagePerLevel: number;
  damageSpread: number;
  cooldownMs: number;
  rewardExp: number;
  rewardCrystals: number;
};

/**
 * 十区各自的世界 Boss（数值只在这里；深渊圣君沿用原有数值，其余为新增）。
 * 每区一个，位置见客户端 BOSS_SPOTS；战斗规则统一走 game.ts 的 hitBoss / settleBoss。
 */
export const BOSSES: Record<RegionKey, BossSpec> = {
  plain: {
    name: '守擂斗罗·狂狮', title: '武魂广场 · 擂台守关',
    maxHp: 1_200, respawnMs: 20_000, damageBase: 30, damagePerLevel: 12, damageSpread: 20,
    cooldownMs: 1000, rewardExp: 60, rewardCrystals: 30,
  },
  shrek: {
    name: '海神投影', title: '海神湖 · 学院试炼',
    maxHp: 18_000, respawnMs: 25_000, damageBase: 50, damagePerLevel: 10, damageSpread: 30,
    cooldownMs: 1000, rewardExp: 180, rewardCrystals: 120,
  },
  forest: {
    name: '泰坦巨猿', title: '星斗大森林 · 万兽之王',
    maxHp: 30_000, respawnMs: 25_000, damageBase: 55, damagePerLevel: 10, damageSpread: 40,
    cooldownMs: 1000, rewardExp: 200, rewardCrystals: 140,
  },
  ice: {
    name: '冰碧帝皇蝎', title: '极北冰原 · 冰帝',
    maxHp: 26_000, respawnMs: 25_000, damageBase: 52, damagePerLevel: 10, damageSpread: 35,
    cooldownMs: 1000, rewardExp: 190, rewardCrystals: 130,
  },
  sky: {
    name: '风雷翼王', title: '永恒之城 · 云海霸主',
    maxHp: 60_000, respawnMs: 30_000, damageBase: 80, damagePerLevel: 14, damageSpread: 50,
    cooldownMs: 1000, rewardExp: 320, rewardCrystals: 220,
  },
  battle: {
    name: '断剑战将', title: '荒古战场 · 万年战魂',
    maxHp: 40_000, respawnMs: 25_000, damageBase: 65, damagePerLevel: 12, damageSpread: 45,
    cooldownMs: 1000, rewardExp: 240, rewardCrystals: 160,
  },
  swamp: {
    name: '碧磷蛇皇', title: '幽冥沼泽 · 毒沼之主',
    maxHp: 22_000, respawnMs: 25_000, damageBase: 48, damagePerLevel: 10, damageSpread: 30,
    cooldownMs: 1000, rewardExp: 170, rewardCrystals: 110,
  },
  volcano: {
    name: '火龙王·赤王', title: '落日火山 · 地火之王',
    maxHp: 42_000, respawnMs: 25_000, damageBase: 65, damagePerLevel: 12, damageSpread: 40,
    cooldownMs: 1000, rewardExp: 250, rewardCrystals: 170,
  },
  sea: {
    name: '深海魔鲸王', title: '海神海域 · 深海霸主',
    maxHp: 55_000, respawnMs: 30_000, damageBase: 75, damagePerLevel: 13, damageSpread: 45,
    cooldownMs: 1000, rewardExp: 300, rewardCrystals: 200,
  },
  abyss: {
    name: '深渊圣君', title: '深渊裂隙 · 世界 Boss',
    maxHp: 100_000, respawnMs: 30_000, damageBase: 60, damagePerLevel: 12, damageSpread: 40,
    cooldownMs: 1000, rewardExp: 300, rewardCrystals: 200,
  },
};

/** 最后一击奖励（击杀 Boss 的玩家额外获得；吃对应被动倍率）。 */
export const BOSS_FINISH_BONUS = { exp: 25, crystals: 20 } as const;
/** Boss 狂暴阶段：生命 ≤ 50% 时进入「狂暴」，玩家伤害 ×1.2（破绽大开）。 */
export const BOSS_ENRAGE_RATIO = 0.5;
export const BOSS_ENRAGE_DAMAGE_MUL = 1.2;
/** 伤害榜最多展示前 N 名。 */
export const BOSS_DAMAGE_BOARD_SIZE = 5;

/* ------------------------------ 边界 ------------------------------ */

export const LIMITS = {
  nameMax: AUTH_RULES.accountMax,
  passwordMin: AUTH_RULES.passwordMin,
  passwordMax: AUTH_RULES.passwordMax,
  chatMax: 120,
  chatIntervalMs: 700,
  chatHistory: 40,
  storedPlayers: 200,
  maxMessageBytes: 8192,
  loginAttemptsPerMinute: 10,
} as const;

/** 超过 30 天未登录的玩家在下次登录时清理（stale cleanup）。 */
export const STALE_AFTER_MS = 30 * 24 * 60 * 60 * 1000;

export const START = {
  crystals: 120,
  region: 'plain' as RegionKey,
  x: 0.5,
  y: 0.55,
} as const;
