/** 前后端共享的协议类型。前端只读，不依赖 zod，避免把校验库打进浏览器。 */

export type BloodlineKey = 'gold' | 'silver' | 'balance';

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

export interface Bone {
  id: string;
  name: string;
  quality: string;
  color: string;
  bonus: number;
  equipped: boolean;
}

export interface Spirit {
  id: string;
  name: string;
  species: string;
  intimacy: number;
  bound: boolean;
}

export interface Inventory {
  crystals: number;
  boneMats: number;
  essence: number;
  bones: Bone[];
  spirits: Spirit[];
}

export interface ActiveMissionView {
  id: string;
  name: string;
  category: string;
  endsAt: number;
  done: boolean;
  remainMs: number;
}

export interface PlayerStats {
  cultivateSeconds: number;
  missions: number;
  calmGiven: number;
  calmReceived: number;
}

export interface SelfState {
  id: string;
  name: string;
  shipId: string;
  bloodlineKey: BloodlineKey;
  bloodlineLabel: string;
  soul: RankView;
  spirit: RankView;
  blood: BloodView;
  cultivating: boolean;
  boneBonus: number;
  onlineCount: number;
  rings: string[];
  inventory: Inventory;
  activeMission: ActiveMissionView | null;
  stats: PlayerStats;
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

export interface MissionRewards {
  crystals: number;
  boneMats: number;
  essence: number;
  boneChance: number;
}

export interface MissionDef {
  id: string;
  category: string;
  scene: string;
  name: string;
  desc: string;
  seconds: number;
  soulReq: number;
  spiritReq: number;
  tier: number;
  rewards: MissionRewards;
}

export interface ChatEntry {
  kind: 'chat' | 'system';
  id?: string;
  name?: string;
  text: string;
  ts: number;
}

/* ============================ 服务端 → 客户端 ============================ */

export interface HelloMessage {
  type: 'hello';
  serverTime: number;
}

export interface WelcomeMessage {
  type: 'welcome';
  state: SelfState;
  roster: RosterEntry[];
  onlineCount: number;
  chats: ChatEntry[];
  missions: MissionDef[];
  ranks: { soul: string[]; spirit: string[] };
  token: string;
}

export interface StateMessage {
  type: 'state';
  state: SelfState;
}

export interface RoomMessage {
  type: 'room';
  roster: RosterEntry[];
  onlineCount: number;
}

export interface ChatMessage {
  type: 'chat';
  id: string;
  name: string;
  text: string;
  ts: number;
}

export interface SystemMessage {
  type: 'system';
  text: string;
  ts: number;
}

export interface NotifyMessage {
  type: 'notify';
  text: string;
  kind: 'info' | 'success' | 'danger' | 'levelup';
}

export interface ErrorMessage {
  type: 'error';
  text: string;
}

export interface PongMessage {
  type: 'pong';
  t: number;
}

export type ServerMessage =
  | HelloMessage
  | WelcomeMessage
  | StateMessage
  | RoomMessage
  | ChatMessage
  | SystemMessage
  | NotifyMessage
  | ErrorMessage
  | PongMessage;

/* ============================ 客户端 → 服务端 ============================ */

export interface JoinMessage {
  type: 'join';
  name: string;
  shipId: string;
  bloodline?: BloodlineKey;
  token?: string;
}

export type ClientMessage =
  | JoinMessage
  | { type: 'chat'; text: string }
  | { type: 'cultivate'; active: boolean }
  | { type: 'acceptMission'; missionId: string }
  | { type: 'claimMission' }
  | { type: 'calm'; targetId: string }
  | { type: 'toggleBone'; boneId: string }
  | { type: 'forgeBone' }
  | { type: 'feedSpirit' }
  | { type: 'leave' }
  | { type: 'sync' }
  | { type: 'ping' };
