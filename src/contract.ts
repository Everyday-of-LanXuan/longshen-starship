/**
 * 契约层：唯一的结构定义来源。
 * 持久化记录、视图、协议、存档全部在这里，类型一律由 schema 派生。
 */
import { z } from 'zod';

/* ------------------------------ 基础枚举 ------------------------------ */

export const RegionKeySchema = z.enum([
  'plain', 'shrek', 'forest', 'ice', 'sky', 'battle', 'swamp', 'volcano', 'sea', 'abyss',
]);
export type RegionKey = z.infer<typeof RegionKeySchema>;

/** 可行走网格尺寸：十区统一 32×22（见 src/server/map-walkable.ts 与 tools/map/gen_walkable.py）。 */
export const WALK_COLS = 32;
export const WALK_ROWS = 22;

export const SoulSchema = z.enum(['gold', 'silver', 'twin']);
export type Soul = z.infer<typeof SoulSchema>;

export const ActionKeySchema = z.enum([
  'cultivate', 'mission', 'hunt', 'explore', 'rest', 'boss', 'arena', 'shop',
]);
export type ActionKey = z.infer<typeof ActionKeySchema>;

export const ErrorCodeSchema = z.enum([
  'BAD_INPUT', 'NOT_LOGGED_IN', 'NAME_TAKEN', 'CHAT_TOO_FAST', 'COOLDOWN',
  'NO_CRYSTALS', 'REGION_LOCKED', 'NEED_LEVEL', 'NOT_HERE', 'ALREADY_DONE', 'BAD_TOKEN',
]);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

/* ------------------------------ 持久化记录 ------------------------------ */

export const RingSchema = z.object({
  year: z.number().int().nonnegative().describe('魂环年限'),
  color: z.string().describe('魂环颜色'),
});
export type Ring = z.infer<typeof RingSchema>;

export const PlayerStatsSchema = z.object({
  missions: z.number().int().nonnegative(),
  hunts: z.number().int().nonnegative(),
  explores: z.number().int().nonnegative(),
  bossHits: z.number().int().nonnegative(),
});

export const PlayerRecordSchema = z.object({
  name: z.string(),
  token: z.string().optional().describe('登录令牌；旧存档没有此字段时首次登录补发'),
  soul: SoulSchema,
  level: z.number().int().min(1).max(100),
  exp: z.number().nonnegative(),
  rings: z.array(RingSchema),
  crystals: z.number().int().nonnegative(),
  region: RegionKeySchema,
  x: z.number(),
  y: z.number(),
  cultivating: z.boolean(),
  cooldowns: z.record(z.string(), z.number()),
  stats: PlayerStatsSchema,
  lastSettleAt: z.number().describe('惰性回放的步进锚点，必须按整 2 秒推进'),
  createdAt: z.number(),
  lastSeenAt: z.number(),
});
export type PlayerRecord = z.infer<typeof PlayerRecordSchema>;

export const BossRecordSchema = z.object({
  hp: z.number(),
  maxHp: z.number(),
  dead: z.boolean(),
  respawnAt: z.number(),
});
export type BossRecord = z.infer<typeof BossRecordSchema>;

export const ChatEntrySchema = z.object({
  name: z.string(),
  text: z.string(),
  at: z.number(),
});
export type ChatEntry = z.infer<typeof ChatEntrySchema>;

/** WebSocket attachment：DO 休眠唤醒后实例字段会重置，身份只能放这里。 */
export const ConnectionSchema = z.object({
  name: z.string().min(1),
  lastChatAt: z.number(),
});
export type Connection = z.infer<typeof ConnectionSchema>;

/* ------------------------------ 视图 ------------------------------ */

export const RegionViewSchema = z.object({
  key: RegionKeySchema,
  name: z.string(),
  sub: z.string(),
  color: z.string(),
  lv: z.string(),
  minLevel: z.number().int().min(1).describe('可以传送进入该区域的最低等级'),
  img: z.string(),
  desc: z.string(),
  actions: z.array(ActionKeySchema),
  spots: z.array(z.string()).describe('区域地标列表，供前端展示'),
  walkable: z.string().describe('可行走网格：WALK_COLS×WALK_ROWS 按行拼接，1 可走 / 0 阻挡'),
});
export type RegionView = z.infer<typeof RegionViewSchema>;

export const TeleportViewSchema = z.object({
  hubImage: z.string(),
  cost: z.number().int().nonnegative(),
  cooldownSec: z.number().int().nonnegative(),
  order: z.array(RegionKeySchema),
});
export type TeleportView = z.infer<typeof TeleportViewSchema>;

export const SelfStateSchema = z.object({
  name: z.string(),
  soul: SoulSchema,
  level: z.number().int(),
  title: z.string(),
  exp: z.number(),
  need: z.number(),
  rings: z.array(RingSchema),
  crystals: z.number().int(),
  region: RegionKeySchema,
  x: z.number(),
  y: z.number(),
  cultivating: z.boolean(),
  cooldowns: z.record(z.string(), z.number()),
});
export type SelfState = z.infer<typeof SelfStateSchema>;

export const RosterEntrySchema = z.object({
  name: z.string(),
  level: z.number().int(),
  title: z.string(),
  region: RegionKeySchema,
  x: z.number(),
  y: z.number(),
  online: z.boolean(),
});
export type RosterEntry = z.infer<typeof RosterEntrySchema>;

export const BossStateSchema = z.object({
  region: RegionKeySchema,
  name: z.string().describe('Boss 名称（来自 game-data 的 BOSSES）'),
  title: z.string().describe('Boss 称号 / 所在位置'),
  hp: z.number(),
  maxHp: z.number(),
  dead: z.boolean(),
});
export type BossState = z.infer<typeof BossStateSchema>;

/** 武魂被动的展示信息（具体倍率只在 game-data 的 SOUL_PASSIVES 里）。 */
export const SoulPassiveSchema = z.object({
  label: z.string(),
  desc: z.string(),
});
export type SoulPassive = z.infer<typeof SoulPassiveSchema>;

/** 浏览器 localStorage 里保存的登录凭据（自动重连 / 下次打开自动登录）。 */
export const StoredSessionSchema = z.object({
  name: z.string(),
  soul: SoulSchema,
  token: z.string(),
});
export type StoredSession = z.infer<typeof StoredSessionSchema>;

/* ------------------------------ 协议 ------------------------------ */

export const ClientMessageSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('login'), name: z.string(), soul: SoulSchema,
    token: z.string().optional(),
  }),
  z.strictObject({ type: z.literal('move'), x: z.number(), y: z.number() }),
  z.strictObject({ type: z.literal('chat'), text: z.string() }),
  z.strictObject({ type: z.literal('action'), action: ActionKeySchema }),
  z.strictObject({ type: z.literal('teleport'), region: RegionKeySchema }),
]);
export type ClientMessage = z.infer<typeof ClientMessageSchema>;

export const ServerMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('welcome'),
    self: SelfStateSchema,
    token: z.string().describe('登录令牌：客户端保存用于自动重连'),
    soulPassive: SoulPassiveSchema,
    regions: z.array(RegionViewSchema),
    teleport: TeleportViewSchema,
    roster: z.array(RosterEntrySchema),
    chat: z.array(ChatEntrySchema),
    bosses: z.array(BossStateSchema),
  }),
  z.object({ type: z.literal('state'), self: SelfStateSchema }),
  z.object({ type: z.literal('roster'), roster: z.array(RosterEntrySchema) }),
  z.object({ type: z.literal('chat'), entry: ChatEntrySchema }),
  z.object({
    type: z.literal('notify'),
    level: z.enum(['info', 'success', 'danger']),
    text: z.string(),
  }),
  z.object({ type: z.literal('boss'), boss: BossStateSchema }),
  z.object({ type: z.literal('error'), code: ErrorCodeSchema, text: z.string() }),
]);
export type ServerMessage = z.infer<typeof ServerMessageSchema>;
