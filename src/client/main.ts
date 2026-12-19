/**
 * 前端入口：渲染与交互。只做契约 + 守卫，不复制业务规则。
 */
import type {
  ActionKey, RegionView, RosterEntry, SelfState, TeleportView,
} from '../contract.ts';
import { parseServerMessage } from './guards.ts';

const $ = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`missing element #${id}`);
  return element as T;
};

function esc(value: string): string {
  return value.replace(/[&<>"]/g, (ch) => {
    switch (ch) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      case '>': return '&gt;';
      default: return '&quot;';
    }
  });
}

type State = {
  self?: SelfState;
  regions: RegionView[];
  teleport?: TeleportView;
  roster: RosterEntry[];
  chat: { name: string; text: string; at: number }[];
  boss?: { hp: number; maxHp: number; dead: boolean };
  socket?: WebSocket;
};

const state: State = { regions: [], roster: [], chat: [] };
let soul = 'gold';

/* ------------------------------ 登录 ------------------------------ */

const soulButtons = document.querySelectorAll<HTMLButtonElement>('[data-soul]');
soulButtons.forEach((button) => {
  button.addEventListener('click', () => {
    soul = button.dataset.soul ?? 'gold';
    soulButtons.forEach((item) => item.classList.toggle('on', item === button));
  });
});

$('enter').addEventListener('click', () => {
  const name = ($('name') as HTMLInputElement).value.trim();
  if (!name) {
    $('tip').textContent = '请输入魂师名讳。';
    return;
  }
  ($('enter') as HTMLButtonElement).disabled = true;
  connect(name);
});

function connect(name: string): void {
  const protocol = location.protocol === 'https:' ? 'wss' : 'ws';
  const socket = new WebSocket(`${protocol}://${location.host}/ws?ship=01`);
  state.socket = socket;

  socket.addEventListener('open', () => {
    socket.send(JSON.stringify({ type: 'login', name, soul }));
  });
  socket.addEventListener('message', (event) => {
    if (typeof event.data !== 'string') return;
    let raw: unknown;
    try {
      raw = JSON.parse(event.data);
    } catch {
      return;
    }
    const message = parseServerMessage(raw);
    if (!message) return;
    handle(message);
  });
  socket.addEventListener('close', () => toast('与服务器的连接已断开'));
}

/* ------------------------------ 消息 ------------------------------ */

function handle(message: ReturnType<typeof parseServerMessage>): void {
  if (!message) return;
  switch (message.type) {
    case 'welcome':
      state.self = message.self;
      state.regions = message.regions;
      state.teleport = message.teleport;
      state.roster = message.roster;
      state.chat = message.chat;
      state.boss = message.boss;
      $('login').hidden = true;
      $('app').hidden = false;
      renderChatAll();
      render();
      buildHub();
      break;
    case 'state':
      state.self = message.self;
      render();
      break;
    case 'roster':
      state.roster = message.roster;
      renderRoster();
      renderMarkers();
      break;
    case 'chat':
      state.chat.push(message.entry);
      appendChat(message.entry.name, message.entry.text);
      break;
    case 'notify':
      toast(message.text, message.level);
      break;
    case 'boss':
      state.boss = message.boss;
      renderBoss();
      break;
    case 'error':
      toast(message.text, 'danger');
      break;
  }
}

/* ------------------------------ 渲染 ------------------------------ */

function currentRegion(): RegionView | undefined {
  return state.regions.find((region) => region.key === state.self?.region);
}

function render(): void {
  const self = state.self;
  if (!self) return;
  const region = currentRegion();
  if (!region) return;

  $('hname').textContent = self.name;
  $('hlv').textContent = `${self.title} ${self.level} 级`;
  $('hexp').textContent = `${self.exp} / ${self.need}`;
  $('hbar').style.width = `${Math.min(100, Math.round((self.exp / Math.max(1, self.need)) * 100))}%`;
  $('crystals').textContent = String(self.crystals);
  $('rings').textContent = String(self.rings.length);

  const image = $('zoneimg') as HTMLImageElement;
  if (image.getAttribute('src') !== region.img) image.src = region.img;
  $('zonelabel').innerHTML = `${esc(region.name)}<small>${esc(region.sub)}</small>`;
  $('rdesc').textContent = region.desc;
  renderSpots(region);
  renderActions(region);
  renderBoss();
  renderRoster();
  renderMarkers();
}

const ACTION_LABELS: Record<ActionKey, string> = {
  cultivate: '静心修炼',
  mission: '接取委托',
  hunt: '猎杀魂兽',
  explore: '探索此地',
  rest: '城内歇脚',
  boss: '攻击深渊圣君',
  arena: '斗兽场试炼',
  shop: '商铺淬炼',
};

function renderSpots(region: RegionView): void {
  const box = $('rspots');
  box.innerHTML = '';
  for (const spot of region.spots) {
    const chip = document.createElement('span');
    chip.className = 'spot';
    chip.textContent = spot;
    box.appendChild(chip);
  }
}

function renderActions(region: RegionView): void {
  const box = $('acts');
  box.innerHTML = '';
  for (const action of region.actions) {
    const button = document.createElement('button');
    button.textContent = ACTION_LABELS[action];
    button.addEventListener('click', () => send({ type: 'action', action }));
    box.appendChild(button);
  }
  const teleport = document.createElement('button');
  teleport.className = 'tp';
  teleport.textContent = '开启万象传送阵';
  teleport.addEventListener('click', () => $('hub').classList.add('on'));
  box.appendChild(teleport);
}

function renderBoss(): void {
  const bar = $('bossbar');
  const boss = state.boss;
  if (!boss || state.self?.region !== 'abyss') {
    bar.hidden = true;
    return;
  }
  bar.hidden = false;
  const percent = Math.max(0, Math.round((boss.hp / boss.maxHp) * 100));
  $('bosshp').textContent = boss.dead ? '已退潮' : `${percent}%`;
  $('bossfill').style.width = `${percent}%`;
}

function renderRoster(): void {
  const list = $('onlineList');
  const same = state.roster.filter((entry) => entry.region === state.self?.region);
  list.innerHTML = '';
  if (same.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = '此区域暂无其他魂师';
    list.appendChild(empty);
    return;
  }
  for (const entry of same) {
    const row = document.createElement('div');
    row.className = 'row';
    const name = document.createElement('span');
    name.textContent = entry.name;
    const level = document.createElement('span');
    level.textContent = `${entry.title} ${entry.level}`;
    row.append(name, level);
    list.appendChild(row);
  }
}

function renderMarkers(): void {
  const layer = $('markers');
  layer.innerHTML = '';
  const region = state.self?.region;
  const stage = $('stage').getBoundingClientRect();
  const image = $('zoneimg').getBoundingClientRect();
  const offsetX = image.left - stage.left;
  const offsetY = image.top - stage.top;
  for (const entry of state.roster) {
    if (entry.region !== region) continue;
    const marker = document.createElement('div');
    marker.className = entry.name === state.self?.name ? 'marker me' : 'marker';
    // 地图以 object-fit: contain 完整显示，光点按图片实际渲染区域定位
    marker.style.left = `${offsetX + entry.x * image.width}px`;
    marker.style.top = `${offsetY + entry.y * image.height}px`;
    const dot = document.createElement('div');
    dot.className = 'dot';
    const tag = document.createElement('div');
    tag.className = 'tag';
    tag.textContent = entry.name;
    marker.append(dot, tag);
    layer.appendChild(marker);
  }
}

/* ------------------------------ 聊天 ------------------------------ */

function renderChatAll(): void {
  $('chatlog').innerHTML = '';
  for (const entry of state.chat) appendChat(entry.name, entry.text);
}

function appendChat(name: string, text: string): void {
  const log = $('chatlog');
  const line = document.createElement('div');
  if (name === '系统') {
    line.className = 'sys';
    line.textContent = text;
  } else {
    const who = document.createElement('b');
    who.textContent = `${name}：`;
    line.append(who, document.createTextNode(text));
  }
  log.appendChild(line);
  log.scrollTop = log.scrollHeight;
}

function toast(text: string, level: 'info' | 'success' | 'danger' = 'info'): void {
  const box = $('toast');
  const item = document.createElement('div');
  item.className = level;
  item.textContent = text;
  box.appendChild(item);
  setTimeout(() => item.remove(), 3000);
}

/* ------------------------------ 传送阵 ------------------------------ */

function buildHub(): void {
  const teleport = state.teleport;
  if (!teleport) return;
  ($('hubimg') as HTMLImageElement).src = teleport.hubImage;
  const layer = $('hots');
  layer.innerHTML = '';
  teleport.order.forEach((key, index) => {
    const region = state.regions.find((item) => item.key === key);
    if (!region) return;
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / teleport.order.length;
    const button = document.createElement('button');
    button.className = 'hot';
    button.style.left = `${50 + Math.cos(angle) * 0.3809 * 100}%`;
    button.style.top = `${50 + Math.sin(angle) * 0.3560 * 100}%`;
    button.title = region.name;
    button.addEventListener('click', () => {
      send({ type: 'teleport', region: key });
      $('hub').classList.remove('on');
    });
    layer.appendChild(button);
  });
}

$('hubclose').addEventListener('click', () => $('hub').classList.remove('on'));
$('hub').addEventListener('click', (event) => {
  if (event.target === $('hub')) $('hub').classList.remove('on');
});

/* ------------------------------ 输入 ------------------------------ */

function send(payload: unknown): void {
  if (!state.socket || state.socket.readyState !== WebSocket.OPEN) return;
  state.socket.send(JSON.stringify(payload));
}

$('send').addEventListener('click', sendChat);
$('chatinput').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') sendChat();
});

function sendChat(): void {
  const input = $('chatinput') as HTMLInputElement;
  const text = input.value.trim();
  if (!text) return;
  send({ type: 'chat', text });
  input.value = '';
}

($('zoneimg') as HTMLImageElement).addEventListener('click', (event) => {
  if (!state.self) return;
  const image = event.currentTarget as HTMLImageElement;
  const rect = image.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width;
  const y = (event.clientY - rect.top) / rect.height;
  send({ type: 'move', x, y });
});

($('zoneimg') as HTMLImageElement).addEventListener('load', renderMarkers);
