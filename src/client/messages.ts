import type { ServerMessage, WelcomeMessage } from '../server/protocol.ts';
import { state } from './app.ts';
import { setConn, adoptIdentity } from './net.ts';
import { pushLog, toast } from './ui.ts';
import {
  appendChatNode,
  renderAll,
  renderChat,
  renderChatRoster,
  renderCultivate,
  renderHeader,
  renderTabs,
  scrollChat,
  switchTab,
} from './render.ts';

export function handleMessage(raw: unknown): void {
  const msg = raw as ServerMessage;
  if (!msg || typeof msg !== 'object') return;
  switch (msg.type) {
    case 'hello':
      setConn('online', '已连接');
      break;
    case 'welcome':
      onWelcome(msg);
      break;
    case 'state':
      if (msg.state) {
        state.self = msg.state;
        renderAll();
      }
      break;
    case 'room':
      state.roster = Array.isArray(msg.roster) ? msg.roster : [];
      if (state.self && typeof msg.onlineCount === 'number') {
        state.self.onlineCount = msg.onlineCount;
      }
      renderHeader();
      renderCultivate();
      renderChatRoster();
      break;
    case 'chat':
      onChatMessage(msg);
      break;
    case 'system':
      onSystemMessage(msg);
      break;
    case 'notify':
      onNotify(msg);
      break;
    case 'error':
      onError(msg.text);
      break;
    case 'pong':
      break;
    default:
      break;
  }
}

function onWelcome(msg: WelcomeMessage): void {
  const firstJoin = !state.joined;
  state.joined = true;
  state.joinPending = false;
  state.self = msg.state;
  state.roster = Array.isArray(msg.roster) ? msg.roster : [];
  state.missions = Array.isArray(msg.missions) ? msg.missions : [];
  if (msg.ranks && Array.isArray(msg.ranks.soul)) state.ranks = msg.ranks;
  state.chats = Array.isArray(msg.chats) ? msg.chats : [];
  state.unread = 0;
  adoptIdentity(msg);

  const btn = document.querySelector<HTMLButtonElement>('#join-btn');
  if (btn) {
    btn.disabled = false;
    btn.textContent = '登 舰';
  }

  pushLog(`已接入星舰 ${msg.state.shipId}，通讯频道同步完成。`, 'success');
  if (firstJoin) {
    switchTab('cultivate');
    toast(`登舰成功，欢迎来到「${msg.state.shipId}」号星舰。`, 'gold');
  } else {
    toast('已重新接入星舰。', 'success');
  }
  renderAll();
  renderChat();
}

function onChatMessage(msg: Extract<ServerMessage, { type: 'chat' }>): void {
  const entry = { kind: 'chat' as const, id: msg.id, name: msg.name, text: msg.text, ts: msg.ts };
  state.chats.push(entry);
  if (state.chats.length > 120) state.chats.shift();
  if (state.tab === 'chat') {
    appendChatNode(entry);
    scrollChat();
  } else if (state.self && msg.id !== state.self.id) {
    state.unread += 1;
    renderTabs();
  }
}

function onSystemMessage(msg: Extract<ServerMessage, { type: 'system' }>): void {
  const entry = { kind: 'system' as const, text: msg.text, ts: msg.ts || Date.now() };
  state.chats.push(entry);
  if (state.chats.length > 120) state.chats.shift();
  if (state.tab === 'chat') {
    appendChatNode(entry);
    scrollChat();
  }
  if (state.self) pushLog(msg.text, 'info');
  if (state.tab === 'cultivate') renderCultivate();
}

function onNotify(msg: Extract<ServerMessage, { type: 'notify' }>): void {
  const kind =
    msg.kind === 'danger'
      ? 'danger'
      : msg.kind === 'success'
        ? 'success'
        : msg.kind === 'levelup'
          ? 'levelup'
          : 'info';
  pushLog(msg.text, kind);
  toast(msg.text, msg.kind === 'danger' ? 'danger' : msg.kind === 'success' ? 'success' : 'gold');
  if (state.tab === 'cultivate') renderCultivate();
}

function onError(text: string): void {
  toast(text, 'danger');
  state.joinPending = false;
  const btn = document.querySelector<HTMLButtonElement>('#join-btn');
  if (btn) {
    btn.disabled = false;
    btn.textContent = '登 舰';
  }
}
