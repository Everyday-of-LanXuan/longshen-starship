import type { BloodlineKey, ClientMessage, WelcomeMessage } from '../contract.ts';
import { state } from './app.ts';
import { parseServerMessage } from './guards.ts';
import { $ } from './dom.ts';
import { toast } from './ui.ts';
import { saveGame } from './storage.ts';
import { handleMessage } from './messages.ts';
import type { ConnMode } from './state.ts';

export function setConn(mode: ConnMode, text: string): void {
  state.conn = mode;
  const el = $('#conn');
  if (!el) return;
  el.className = `conn ${mode}`;
  const label = $('#conn-text');
  if (label) label.textContent = text;
}

export function send(payload: ClientMessage): boolean {
  const ws = state.ws;
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
    return true;
  }
  return false;
}

export function joinShip(payload: {
  name: string;
  shipId: string;
  bloodline: BloodlineKey;
  token?: string;
}): void {
  if (state.joinPending) return;
  const outbound: ClientMessage = { type: 'join', ...payload };
  if (state.token) outbound.token = state.token;
  if (!send(outbound)) {
    toast('尚未连接到服务器，请稍候。', 'danger');
    return;
  }
  state.joinPending = true;
  const btn = $<HTMLButtonElement>('#join-btn');
  if (btn) {
    btn.disabled = true;
    btn.textContent = '正在接入星舰…';
  }
}

export function connect(shipId?: string): void {
  if (shipId) state.shipId = shipId;
  // 没有星舰编号时也连上：拿到 hello 才能把顶栏从「连接中」变成「已连接」
  const ship = shipId || state.shipId || (state.saved && state.saved.shipId) || 'LOBBY';
  const ws = state.ws;
  if (ws && ws.readyState === WebSocket.OPEN && state.wsShip === ship) return;
  if (ws && ws.readyState === WebSocket.CONNECTING && state.wsShip === ship) return;
  if (ws) {
    try {
      ws.onclose = null;
      ws.close();
    } catch {
      /* 忽略 */
    }
    state.ws = null;
  }

  setConn('pending', state.joined ? '重连中' : '连接中');
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  let socket: WebSocket;
  try {
    socket = new WebSocket(`${proto}//${location.host}/ws?ship=${encodeURIComponent(ship)}`);
  } catch {
    scheduleReconnect();
    return;
  }
  state.ws = socket;
  state.wsShip = ship;

  socket.onopen = () => {
    state.reconnectDelay = 1000;
    setConn('online', '已连接');
    // 每次连上都要重新 join：DO 连接是无状态的，重连不会自动恢复身份
    if (state.saved && !state.manualLeave) joinShip(state.saved);
  };

  socket.onmessage = (event: MessageEvent<string>) => {
    let raw: unknown;
    try {
      raw = JSON.parse(event.data);
    } catch {
      return;
    }
    const msg = parseServerMessage(raw);
    if (msg) handleMessage(msg);
  };

  socket.onclose = () => {
    setConn('offline', '已断开');
    state.joinPending = false;
    const btn = $<HTMLButtonElement>('#join-btn');
    if (btn) {
      btn.disabled = false;
      btn.textContent = '登 舰';
    }
    if (!state.manualLeave) scheduleReconnect();
  };

  socket.onerror = () => {
    try {
      socket.close();
    } catch {
      /* 忽略 */
    }
  };
}

function scheduleReconnect(): void {
  if (state.reconnectTimer !== null) return;
  const delay = state.reconnectDelay;
  state.reconnectDelay = Math.min(state.reconnectDelay * 1.6, 8000);
  setConn('pending', state.joined ? '重连中' : '连接中');
  state.reconnectTimer = window.setTimeout(() => {
    state.reconnectTimer = null;
    connect(state.shipId);
  }, delay);
}

/** 收到 welcome 后重新绑定身份（含 token）。 */
export function adoptIdentity(welcome: Pick<WelcomeMessage, 'state' | 'token'>): void {
  if (welcome.token) state.token = welcome.token;
  state.shipId = welcome.state.shipId;
  state.saved = {
    name: welcome.state.name,
    shipId: welcome.state.shipId,
    bloodline: welcome.state.bloodlineKey,
    token: state.token,
  };
  saveGame(state.saved);
}
