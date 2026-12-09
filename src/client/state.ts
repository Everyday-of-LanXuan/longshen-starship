import type {
  BloodlineKey,
  ChatEntry,
  MissionDef,
  RosterEntry,
  SelfState,
} from '../server/protocol.ts';

export type ConnMode = 'idle' | 'pending' | 'online' | 'offline';
export type Tab = 'create' | 'cultivate' | 'missions' | 'archive' | 'chat';
export type BagTab = 'bones' | 'materials' | 'spirits';
export type ToastKind = 'gold' | 'success' | 'danger';
export type LogKind = 'info' | 'success' | 'danger' | 'levelup';

export interface SavedIdentity {
  name: string;
  shipId: string;
  bloodline: BloodlineKey;
  token: string;
}

export interface LogEntry {
  text: string;
  kind: LogKind;
  ts: number;
}

export interface ChatState {
  kind: 'chat' | 'system';
  id?: string;
  name?: string;
  text: string;
  ts: number;
}

/** 全局 UI 状态，单例。 */
export interface AppState {
  ws: WebSocket | null;
  wsShip: string;
  conn: ConnMode;
  joined: boolean;
  joinPending: boolean;
  manualLeave: boolean;
  self: SelfState | null;
  roster: RosterEntry[];
  missions: MissionDef[];
  ranks: { soul: string[]; spirit: string[] };
  chats: ChatState[];
  log: LogEntry[];
  tab: Tab;
  bagTab: BagTab;
  unread: number;
  saved: SavedIdentity | null;
  shipId: string;
  token: string;
  reconnectDelay: number;
  reconnectTimer: number | null;
}

export const DEFAULT_SOUL_RANKS = [
  '魂士',
  '魂师',
  '大魂师',
  '魂尊',
  '魂宗',
  '魂王',
  '魂帝',
  '魂圣',
  '魂斗罗',
  '封号斗罗',
  '极限斗罗',
  '神级',
];

export const DEFAULT_SPIRIT_RANKS = [
  '灵初境',
  '灵海境',
  '灵渊境',
  '灵域境',
  '灵虚境',
  '神元境',
];

export type { ChatEntry };
