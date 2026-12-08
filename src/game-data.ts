/**
 * 游戏数据表。
 *
 * 全部数值逐字搬自 Node 版 server.js，任何调整都算改变游戏平衡。
 */

export interface RankDef {
  readonly name: string;
  /** 升入下一阶所需的经验；最高阶为 0。 */
  readonly need: number;
}

export const SOUL_RANKS: readonly RankDef[] = [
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

export const SPIRIT_RANKS: readonly RankDef[] = [
  { name: '灵初境', need: 100 },
  { name: '灵海境', need: 180 },
  { name: '灵渊境', need: 280 },
  { name: '灵域境', need: 400 },
  { name: '灵虚境', need: 540 },
  { name: '神元境', need: 0 },
];

export const MAX_SOUL_RANK = SOUL_RANKS.length - 1;
export const MAX_SPIRIT_RANK = SPIRIT_RANKS.length - 1;

export interface MissionRewards {
  readonly crystals: number;
  readonly boneMats: number;
  readonly essence: number;
  readonly boneChance: number;
}

export interface MissionDef {
  readonly id: string;
  readonly category: string;
  readonly scene: string;
  readonly name: string;
  readonly desc: string;
  readonly seconds: number;
  readonly soulReq: number;
  readonly spiritReq: number;
  readonly tier: number;
  readonly rewards: MissionRewards;
}

export const MISSIONS: readonly MissionDef[] = [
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
    name: '龙马古战场勘察',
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

export const BONE_SLOTS: readonly string[] = [
  '头骨',
  '躯干骨',
  '左臂骨',
  '右臂骨',
  '左腿骨',
  '右腿骨',
];

export const BONE_TRAITS: readonly string[] = [
  '金龙',
  '银龙',
  '生命',
  '毁灭',
  '空间',
  '极致之火',
  '极致之冰',
];

export interface BoneQualityDef {
  readonly name: string;
  readonly color: string;
}

export const BONE_QUALITIES: readonly BoneQualityDef[] = [
  { name: '千年', color: '#b58cff' },
  { name: '万年', color: '#6fa8ff' },
  { name: '十万年', color: '#ff9a8f' },
];

/** 同时可融合的魂骨数量上限（server.js 原值）。 */
export const MAX_EQUIPPED_BONES = 6;

/** 锻造一枚魂骨的材料消耗（server.js 原值）。 */
export const FORGE_COST_BONE_MATS = 18;
export const FORGE_COST_CRYSTALS = 10;
/** 锻造产出的固定品阶档位（server.js 原值）。 */
export const FORGE_TIER = 2;

/** 喂养魂灵的消耗与收益（server.js 原值）。 */
export const FEED_COST_ESSENCE = 2;
export const FEED_INTIMACY_GAIN = 4;
export const FEED_SPIRIT_EXP = 30;

/** 安抚机制相关数值（server.js 原值）。 */
export const CALM_COOLDOWN_MS = 12_000;
export const CALM_BUFF_MS = 25_000;
export const CALM_TARGET_STABLE_MS = 15_000;

/** 房间聊天记录保留条数（server.js 原值）。 */
export const CHAT_LIMIT = 100;
/** 登舰时回放的聊天条数（server.js 原值）。 */
export const ROOM_CHAT_HISTORY = 40;
