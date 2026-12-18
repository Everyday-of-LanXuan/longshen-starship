/**
 * 前后端唯一契约。
 *
 * 规则（见 CONTRIBUTING.md）：
 * - 所有跨模块 / 跨边界的结构都在这里用 zod 定义，类型一律 `z.infer` 派生；
 *   禁止在别处手写平行的 `interface`。
 * - 入站消息（客户端 / HTTP / localStorage）一律用 `strictObject`：未知键直接报错。
 * - 持久化记录用 `z.object`：旧档多出的字段会被剥离，而不是让整条记录失效。
 * - 本模块只依赖 zod，不依赖 Workers / DOM / Node 类型，前后端都能 import。
 */

import { z } from 'zod';

/* ============================ 基础类型 ============================ */

/** 随机数来源，测试时可替换为固定序列。 */
export type Rng = () => number;

export const BloodlineKeySchema = z.enum(['gold', 'silver', 'balance']);
export type BloodlineKey = z.infer<typeof BloodlineKeySchema>;

/* ============================ 持久化结构 ============================ */

export const BoneSchema = z.object({
  id: z.string(),
  name: z.string(),
  quality: z.string(),
  color: z.string(),
  bonus: z.number(),
  equipped: z.boolean(),
});
export type Bone = z.infer<typeof BoneSchema>;

export const SpiritSchema = z.object({
  id: z.string(),
  name: z.string(),
  species: z.string(),
  intimacy: z.number(),
  bound: z.boolean(),
});
export type Spirit = z.infer<typeof SpiritSchema>;

export const InventorySchema = z.object({
  crystals: z.number(),
  boneMats: z.number(),
  essence: z.number(),
  bones: z.array(BoneSchema),
  spirits: z.array(SpiritSchema),
});
export type Inventory = z.infer<typeof InventorySchema>;

export const ActiveMissionSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.string(),
  endsAt: z.number(),
  done: z.boolean(),
});
export type ActiveMission = z.infer<typeof ActiveMissionSchema>;

export const PlayerStatsSchema = z.object({
  cultivateSeconds: z.number(),
  missions: z.number(),
  calmGiven: z.number(),
  calmReceived: z.number(),
});
export type PlayerStats = z.infer<typeof PlayerStatsSchema>;

/**
 * 玩家持久化记录。
 *
 * `lastTickAt` 是上次结算到的步边界，`lastSeenAt` 是最后一次在线时刻，
 * 两者共同支撑「关页面继续挂机」的惰性回放。
 */
export const PlayerRecordSchema = z.object({
  id: z.string(),
  name: z.string(),
  shipId: z.string(),
  token: z.string(),
  bloodlineKey: BloodlineKeySchema,
  bloodlineLabel: z.string(),
  soul: z.object({ rank: z.number(), exp: z.number() }),
  spirit: z.object({ rank: z.number(), exp: z.number() }),
  blood: z.object({
    gold: z.number(),
    silver: z.number(),
    agitationUntil: z.number(),
    stableUntil: z.number(),
    buffUntil: z.number(),
  }),
  wasAgitated: z.boolean(),
  cultivating: z.boolean(),
  lastTickAt: z.number(),
  lastSeenAt: z.number(),
  calmCooldownUntil: z.number(),
  activeMission: ActiveMissionSchema.nullable(),
  inventory: InventorySchema,
  stats: PlayerStatsSchema,
});
export type PlayerRecord = z.infer<typeof PlayerRecordSchema>;

/* ============================ 聊天记录 ============================ */

export const ChatEntrySchema = z.union([
  z.object({
    kind: z.literal('chat'),
    id: z.string(),
    name: z.string(),
    text: z.string(),
    ts: z.number(),
  }),
  z.object({
    kind: z.literal('system'),
    text: z.string(),
    ts: z.number(),
  }),
]);
export type ChatEntry = z.infer<typeof ChatEntrySchema>;

/* ============================ 游戏事件（服务端内部） ============================ */

export const NotifyEventSchema = z.object({
  kind: z.literal('notify'),
  text: z.string(),
  level: z.enum(['info', 'success', 'danger', 'levelup']),
});
export type NotifyEvent = z.infer<typeof NotifyEventSchema>;

export const SystemEventSchema = z.object({
  kind: z.literal('system'),
  text: z.string(),
});
export type SystemEvent = z.infer<typeof SystemEventSchema>;

export const GameEventSchema = z.discriminatedUnion('kind', [
  NotifyEventSchema,
  SystemEventSchema,
]);
export type GameEvent = z.infer<typeof GameEventSchema>;

/* ============================ 委托数据 ============================ */

export const MissionRewardsSchema = z.object({
  crystals: z.number(),
  boneMats: z.number(),
  essence: z.number(),
  boneChance: z.number(),
});
export type MissionRewards = z.infer<typeof MissionRewardsSchema>;

export const MissionDefSchema = z.object({
  id: z.string(),
  category: z.string(),
  scene: z.string(),
  name: z.string(),
  desc: z.string(),
  seconds: z.number(),
  soulReq: z.number(),
  spiritReq: z.number(),
  tier: z.number(),
  rewards: MissionRewardsSchema,
});
export type MissionDef = z.infer<typeof MissionDefSchema>;

/* ============================ 视图结构 ============================ */

export const RankViewSchema = z.object({
  rank: z.number(),
  name: z.string(),
  exp: z.number(),
  need: z.number(),
  percent: z.number(),
  max: z.boolean(),
  next: z.string(),
});
export type RankView = z.infer<typeof RankViewSchema>;

export const BloodViewSchema = z.object({
  gold: z.number(),
  silver: z.number(),
  discord: z.number(),
  agitated: z.boolean(),
  agitationEndsAt: z.number(),
  resonance: z.boolean(),
  buffEndsAt: z.number(),
  stableUntil: z.number(),
});
export type BloodView = z.infer<typeof BloodViewSchema>;

export const ActiveMissionViewSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.string(),
  endsAt: z.number(),
  done: z.boolean(),
  remainMs: z.number(),
});
export type ActiveMissionView = z.infer<typeof ActiveMissionViewSchema>;

export const SelfStateSchema = z.object({
  id: z.string(),
  name: z.string(),
  shipId: z.string(),
  bloodlineKey: BloodlineKeySchema,
  bloodlineLabel: z.string(),
  soul: RankViewSchema,
  spirit: RankViewSchema,
  blood: BloodViewSchema,
  cultivating: z.boolean(),
  boneBonus: z.number(),
  onlineCount: z.number(),
  rings: z.array(z.string()),
  inventory: InventorySchema,
  activeMission: ActiveMissionViewSchema.nullable(),
  stats: PlayerStatsSchema,
  calmCooldownEndsAt: z.number(),
});
export type SelfState = z.infer<typeof SelfStateSchema>;

export const RosterEntrySchema = z.object({
  id: z.string(),
  name: z.string(),
  bloodlineLabel: z.string(),
  soulRank: z.string(),
  spiritRank: z.string(),
  cultivating: z.boolean(),
  agitated: z.boolean(),
  online: z.boolean(),
});
export type RosterEntry = z.infer<typeof RosterEntrySchema>;

/* ============================ 客户端 → 服务端 ============================ */

const TextField = z.string().max(200);

export const JoinMessageSchema = z.strictObject({
  type: z.literal('join'),
  name: z.string().max(64),
  shipId: z.string().max(64),
  bloodline: z.string().max(16).optional(),
  token: z.string().max(64).optional(),
});

export const ChatMessageSchema = z.strictObject({
  type: z.literal('chat'),
  text: TextField,
});

export const CultivateMessageSchema = z.strictObject({
  type: z.literal('cultivate'),
  active: z.boolean(),
});

export const AcceptMissionMessageSchema = z.strictObject({
  type: z.literal('acceptMission'),
  missionId: z.string().max(64),
});

export const CalmMessageSchema = z.strictObject({
  type: z.literal('calm'),
  targetId: z.string().max(64),
});

export const ToggleBoneMessageSchema = z.strictObject({
  type: z.literal('toggleBone'),
  boneId: z.string().max(64),
});

export const InboundMessageSchema = z.discriminatedUnion('type', [
  JoinMessageSchema,
  ChatMessageSchema,
  CultivateMessageSchema,
  AcceptMissionMessageSchema,
  z.strictObject({ type: z.literal('claimMission') }),
  CalmMessageSchema,
  ToggleBoneMessageSchema,
  z.strictObject({ type: z.literal('forgeBone') }),
  z.strictObject({ type: z.literal('feedSpirit') }),
  z.strictObject({ type: z.literal('leave') }),
  z.strictObject({ type: z.literal('ping') }),
  z.strictObject({ type: z.literal('sync') }),
]);
export type InboundMessage = z.infer<typeof InboundMessageSchema>;
export type ClientMessage = InboundMessage;

/* ============================ 服务端 → 客户端 ============================ */

export const HelloMessageSchema = z.object({
  type: z.literal('hello'),
  serverTime: z.number(),
});
export type HelloMessage = z.infer<typeof HelloMessageSchema>;

export const WelcomeMessageSchema = z.object({
  type: z.literal('welcome'),
  state: SelfStateSchema,
  roster: z.array(RosterEntrySchema),
  onlineCount: z.number(),
  chats: z.array(ChatEntrySchema),
  missions: z.array(MissionDefSchema),
  ranks: z.object({ soul: z.array(z.string()), spirit: z.array(z.string()) }),
  token: z.string(),
});
export type WelcomeMessage = z.infer<typeof WelcomeMessageSchema>;

export const StateMessageSchema = z.object({
  type: z.literal('state'),
  state: SelfStateSchema,
});
export type StateMessage = z.infer<typeof StateMessageSchema>;

export const RoomMessageSchema = z.object({
  type: z.literal('room'),
  roster: z.array(RosterEntrySchema),
  onlineCount: z.number(),
});
export type RoomMessage = z.infer<typeof RoomMessageSchema>;

export const ChatMessageOutSchema = z.object({
  type: z.literal('chat'),
  id: z.string(),
  name: z.string(),
  text: z.string(),
  ts: z.number(),
});
export type ChatMessageOut = z.infer<typeof ChatMessageOutSchema>;

export const SystemMessageSchema = z.object({
  type: z.literal('system'),
  text: z.string(),
  ts: z.number(),
});
export type SystemMessage = z.infer<typeof SystemMessageSchema>;

export const NotifyMessageSchema = z.object({
  type: z.literal('notify'),
  text: z.string(),
  kind: z.enum(['info', 'success', 'danger', 'levelup']),
});
export type NotifyMessage = z.infer<typeof NotifyMessageSchema>;

export const ErrorMessageSchema = z.object({
  type: z.literal('error'),
  text: z.string(),
});
export type ErrorMessage = z.infer<typeof ErrorMessageSchema>;

export const PongMessageSchema = z.object({
  type: z.literal('pong'),
  t: z.number(),
});
export type PongMessage = z.infer<typeof PongMessageSchema>;

export const ServerMessageSchema = z.discriminatedUnion('type', [
  HelloMessageSchema,
  WelcomeMessageSchema,
  StateMessageSchema,
  RoomMessageSchema,
  ChatMessageOutSchema,
  SystemMessageSchema,
  NotifyMessageSchema,
  ErrorMessageSchema,
  PongMessageSchema,
]);
export type ServerMessage = z.infer<typeof ServerMessageSchema>;

/* ============================ 浏览器本地存档 ============================ */

export const SavedIdentitySchema = z.strictObject({
  name: z.string().max(12),
  shipId: z.string().max(12),
  bloodline: BloodlineKeySchema,
  token: z.string(),
});
export type SavedIdentity = z.infer<typeof SavedIdentitySchema>;
