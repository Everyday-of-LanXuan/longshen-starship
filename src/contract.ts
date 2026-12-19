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

/** 可行走网格尺寸：十区统一 32×22（见 src/server/map-walkable.ts 与 tools/map/gen-walkable.mjs）。 */
export const WALK_COLS = 32;
export const WALK_ROWS = 22;

/** 账号 / 密码边界：前后端共用；服务端 LIMITS 从这里派生（避免两处手写数字）。 */
export const AUTH_RULES = { accountMax: 10, passwordMin: 6, passwordMax: 32 } as const;

/** 七怪「本命魂师」键：决定像素形象、武魂被动与可学魂技。 */
export const HERO_KEYS = ['xuanyu', 'baixiu', 'lanmeng', 'qianlei', 'liufeng', 'yuanen', 'tangyu'] as const;
export const HeroKeySchema = z.enum(HERO_KEYS);
export type HeroKey = z.infer<typeof HeroKeySchema>;

/** 登录页 / 头像展示用的本命魂师信息（定性提示；数值被动在 game-data.ts）。 */
export const HERO_META: Record<HeroKey, { name: string; epithet: string; hint: string }> = {
  xuanyu: { name: '蓝轩宇', epithet: '龙神', hint: '龙神血脉：修炼与行动魂力提升' },
  baixiu: { name: '白秀秀', epithet: '魔魂大白鲨公主', hint: '冰潮：对 Boss 的伤害提升' },
  lanmeng: { name: '蓝梦琴', epithet: '冰雪女神', hint: '冰雪：行动与 Boss 冷却缩短' },
  qianlei: { name: '钱磊', epithet: '召唤系', hint: '召唤金钱：魂币奖励更多' },
  liufeng: { name: '刘锋', epithet: '白龙王', hint: '疾风：行动魂力提升' },
  yuanen: { name: '原恩辉辉', epithet: '精灵王', hint: '精灵亲和：静心修炼更快' },
  tangyu: { name: '唐雨格', epithet: '天干麒麟', hint: '五行轮转：魂力与魂币均衡提升' },
};

/**
 * 本命魂师 / 武魂 key。
 * 旧档的 gold / silver / twin 保留（视为蓝轩宇的旧武魂被动）；新增 7 位七怪键。
 */
export const SoulSchema = z.enum([
  'gold', 'silver', 'twin',
  'xuanyu', 'baixiu', 'lanmeng', 'qianlei', 'liufeng', 'yuanen', 'tangyu',
]);
export type Soul = z.infer<typeof SoulSchema>;

/** 本命魂师可施放的魂技 id（每角色 2 个：1 级 / 10 级解锁）。 */
export const SkillIdSchema = z.enum([
  'xuanyu_roar', 'xuanyu_breath',
  'baixiu_tide', 'baixiu_dance',
  'lanmeng_snow', 'lanmeng_zero',
  'qianlei_gate', 'qianlei_legion',
  'liufeng_rift', 'liufeng_fall',
  'yuanen_drum', 'yuanen_war',
  'tangyu_dun', 'tangyu_slash',
]);
export type SkillId = z.infer<typeof SkillIdSchema>;

/** 魂技静态展示信息（威力/消耗/冷却数值只在 game-data 的 SKILLS 里）。 */
export const SkillViewSchema = z.object({
  id: SkillIdSchema,
  name: z.string(),
  desc: z.string(),
  unlockLevel: z.number().int().min(1),
  cost: z.number().int().nonnegative().describe('施放消耗的魂力（exp）'),
  cooldownMs: z.number().int().nonnegative(),
});
export type SkillView = z.infer<typeof SkillViewSchema>;

export const ActionKeySchema = z.enum([
  'cultivate', 'mission', 'hunt', 'explore', 'rest', 'boss', 'arena', 'shop',
]);
export type ActionKey = z.infer<typeof ActionKeySchema>;

export const ErrorCodeSchema = z.enum([
  'BAD_INPUT', 'NOT_LOGGED_IN', 'NAME_TAKEN', 'CHAT_TOO_FAST', 'COOLDOWN',
  'NO_CRYSTALS', 'REGION_LOCKED', 'NEED_LEVEL', 'NOT_HERE', 'ALREADY_DONE', 'BAD_TOKEN',
  'SKILL_LOCKED', 'NO_SOUL_POWER', 'BAD_CREDENTIALS', 'RATE_LIMITED',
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
  soul: SoulSchema.describe('本命魂师/武魂：七怪键或旧档的 gold/silver/twin'),
  passwordSalt: z.string().optional().describe('账号密码 PBKDF2 盐（旧式令牌存档缺省）'),
  passwordHash: z.string().optional().describe('账号密码 PBKDF2-SHA256 派生哈希（旧式令牌存档缺省）'),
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
  damage: z.record(z.string(), z.number()).optional().describe('本轮刷新以来各魂师造成的伤害（伤害榜）'),
  killer: z.string().optional().describe('最后一击的魂师名'),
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

/** 未登录连接的登录失败节流状态（存 WebSocket attachment，跨休眠保留）。 */
export const LoginThrottleSchema = z.object({
  windowStart: z.number(),
  failures: z.number().int().nonnegative(),
});
export type LoginThrottle = z.infer<typeof LoginThrottleSchema>;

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
  hero: HeroKeySchema.describe('本命魂师（决定像素形象；旧档按蓝轩宇）'),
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
  hero: HeroKeySchema.describe('本命魂师形象'),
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
  enraged: z.boolean().describe('狂暴阶段（生命 ≤ 50%）：玩家伤害提升'),
  damageBoard: z.array(z.object({ name: z.string(), damage: z.number() })).describe('本轮伤害榜（降序，前 5）'),
  killer: z.string().optional().describe('最后一击魂师（退潮后保留到下次刷新）'),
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
    password: z.string().optional().describe('账号密码：首次登录时设置；之后登录必填'),
  }),
  z.strictObject({ type: z.literal('move'), x: z.number(), y: z.number() }),
  z.strictObject({ type: z.literal('chat'), text: z.string() }),
  z.strictObject({ type: z.literal('action'), action: ActionKeySchema }),
  z.strictObject({ type: z.literal('teleport'), region: RegionKeySchema }),
  z.strictObject({ type: z.literal('skill'), skill: SkillIdSchema }),
]);
export type ClientMessage = z.infer<typeof ClientMessageSchema>;

export const ServerMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('welcome'),
    self: SelfStateSchema,
    token: z.string().describe('登录令牌：客户端保存用于自动重连'),
    soulPassive: SoulPassiveSchema,
    skills: z.array(SkillViewSchema).describe('当前本命魂师的两个魂技（1 级 / 10 级解锁）'),
    moveBounds: z.object({ min: z.number(), max: z.number() }).describe('可行走坐标边界（前端寻路用）'),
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
