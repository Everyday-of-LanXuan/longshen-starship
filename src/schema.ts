import { z } from 'zod';

/* ============================ 持久化结构 ============================ */

export const BloodlineKeySchema = z.enum(['gold', 'silver', 'balance']);
export type BloodlineKey = z.infer<typeof BloodlineKeySchema>;

/** 随机数来源，测试时可替换为固定序列。 */
export type Rng = () => number;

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

/* ============================ 入站消息 ============================ */

const TextField = z.string().max(200);

export const JoinMessageSchema = z.object({
  type: z.literal('join'),
  name: z.string().max(64),
  shipId: z.string().max(64),
  bloodline: z.string().max(16).optional(),
  token: z.string().max(64).optional(),
});

export const ChatMessageSchema = z.object({
  type: z.literal('chat'),
  text: TextField,
});

export const CultivateMessageSchema = z.object({
  type: z.literal('cultivate'),
  active: z.boolean(),
});

export const AcceptMissionMessageSchema = z.object({
  type: z.literal('acceptMission'),
  missionId: z.string().max(64),
});

export const CalmMessageSchema = z.object({
  type: z.literal('calm'),
  targetId: z.string().max(64),
});

export const ToggleBoneMessageSchema = z.object({
  type: z.literal('toggleBone'),
  boneId: z.string().max(64),
});

export const InboundMessageSchema = z.discriminatedUnion('type', [
  JoinMessageSchema,
  ChatMessageSchema,
  CultivateMessageSchema,
  AcceptMissionMessageSchema,
  z.object({ type: z.literal('claimMission') }),
  CalmMessageSchema,
  ToggleBoneMessageSchema,
  z.object({ type: z.literal('forgeBone') }),
  z.object({ type: z.literal('feedSpirit') }),
  z.object({ type: z.literal('leave') }),
  z.object({ type: z.literal('ping') }),
  z.object({ type: z.literal('sync') }),
]);
export type InboundMessage = z.infer<typeof InboundMessageSchema>;

/* ============================ 出站消息 ============================ */

export interface NotifyEvent {
  /** 发给单个玩家的通知。 */
  readonly kind: 'notify';
  readonly text: string;
  readonly level: 'info' | 'success' | 'danger' | 'levelup';
}

export interface SystemEvent {
  /** 写入房间聊天记录并广播给所有人。 */
  readonly kind: 'system';
  readonly text: string;
}

export type GameEvent = NotifyEvent | SystemEvent;
