import type { AppState } from './state.ts';
import { DEFAULT_SOUL_RANKS, DEFAULT_SPIRIT_RANKS } from './state.ts';
import { loadSave } from './storage.ts';

/** 全局单例状态。放在独立模块里，避免各渲染模块循环 import。 */
export const state: AppState = {
  ws: null,
  wsShip: '',
  conn: 'idle',
  joined: false,
  joinPending: false,
  manualLeave: false,
  self: null,
  roster: [],
  missions: [],
  ranks: { soul: [...DEFAULT_SOUL_RANKS], spirit: [...DEFAULT_SPIRIT_RANKS] },
  chats: [],
  log: [],
  tab: 'create',
  bagTab: 'bones',
  unread: 0,
  saved: loadSave(),
  shipId: '',
  token: '',
  reconnectDelay: 1000,
  reconnectTimer: null,
};
