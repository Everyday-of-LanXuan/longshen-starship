/**
 * 前端入口：渲染与交互。只做契约 + 守卫，不复制业务规则。
 */
import type {
  ActionKey, BossState, RegionKey, RegionView, RosterEntry, SelfState, TeleportView,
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
  bosses: BossState[];
  socket?: WebSocket;
};

const state: State = { regions: [], roster: [], chat: [], bosses: [] };
let soul = 'gold';

/** 十区 Boss 在地图上的落脚点（归一化坐标：祭坛 / 擂台 / 湖心等，按地图取点）。 */
const BOSS_SPOTS: Record<RegionKey, { x: number; y: number }> = {
  plain: { x: 0.53, y: 0.76 },
  shrek: { x: 0.23, y: 0.72 },
  forest: { x: 0.56, y: 0.72 },
  ice: { x: 0.73, y: 0.42 },
  sky: { x: 0.53, y: 0.42 },
  battle: { x: 0.48, y: 0.8 },
  swamp: { x: 0.46, y: 0.55 },
  volcano: { x: 0.82, y: 0.47 },
  sea: { x: 0.4, y: 0.47 },
  abyss: { x: 0.53, y: 0.27 },
};

function currentBoss(): BossState | undefined {
  return state.bosses.find((boss) => boss.region === state.self?.region);
}

function bossSheet(region: RegionKey): string {
  return `/art/bosses/${region}.png`;
}

/** 像素小人的朝向与走路状态（按玩家名记录，仅前端表现）。 */
type Facing = 'down' | 'left' | 'right' | 'up';
const facing = new Map<string, Facing>();
const lastPositions = new Map<string, { x: number; y: number }>();
const walking = new Set<string>();
const walkTimers = new Map<string, number>();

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
      state.bosses = message.bosses;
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
      if (state.bosses.some((boss) => boss.region === message.boss.region)) {
        state.bosses = state.bosses.map((boss) => (boss.region === message.boss.region ? message.boss : boss));
      } else {
        state.bosses = [...state.bosses, message.boss];
      }
      renderBoss();
      renderMarkers();
      flashBoss();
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
  boss: '挑战世界 Boss',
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
  const boss = currentBoss();
  for (const action of region.actions) {
    const button = document.createElement('button');
    button.textContent = action === 'boss' && boss ? `挑战${boss.name}` : ACTION_LABELS[action];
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
  const boss = currentBoss();
  if (!boss) {
    bar.hidden = true;
    return;
  }
  bar.hidden = false;
  bar.classList.toggle('dead', boss.dead);
  $('bossname').textContent = boss.name;
  $('bosssub').textContent = boss.title;
  $('bosshplabel').textContent = `${boss.name} HP`;
  $('bosssprite').style.backgroundImage = `url("${bossSheet(boss.region)}")`;
  const percent = Math.max(0, Math.round((boss.hp / boss.maxHp) * 100));
  $('bosshp').textContent = boss.dead ? '已退潮' : `${percent}%`;
  $('bossstate').textContent = boss.dead ? '已退潮 · 等待再临' : '降临中';
  $('bossfill').style.width = `${percent}%`;
}

/** 受到攻击时给 Boss 立绘一个受击抖动。 */
function flashBoss(): void {
  const bar = $('bossbar');
  if (bar.hidden) return;
  bar.classList.remove('hit');
  bar.getBoundingClientRect();
  bar.classList.add('hit');
  window.setTimeout(() => bar.classList.remove('hit'), 320);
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
    const prev = lastPositions.get(entry.name);
    let dir = facing.get(entry.name) ?? 'down';
    let moving = false;
    if (prev) {
      const dx = entry.x - prev.x;
      const dy = entry.y - prev.y;
      if (Math.abs(dx) + Math.abs(dy) > 0.003) {
        moving = true;
        if (Math.abs(dx) > Math.abs(dy) * 0.8) dir = dx < 0 ? 'left' : 'right';
        else dir = dy < 0 ? 'up' : 'down';
      }
    }
    facing.set(entry.name, dir);
    lastPositions.set(entry.name, { x: entry.x, y: entry.y });
    if (moving) {
      walking.add(entry.name);
      const timer = walkTimers.get(entry.name);
      if (timer !== undefined) window.clearTimeout(timer);
      walkTimers.set(entry.name, window.setTimeout(() => {
        walking.delete(entry.name);
        walkTimers.delete(entry.name);
        renderMarkers();
      }, 620));
    }
    const marker = document.createElement('div');
    marker.className = `marker${entry.name === state.self?.name ? ' me' : ''}${walking.has(entry.name) ? ' walking' : ''}`;
    marker.dataset.dir = dir;
    // 地图以 object-fit: contain 完整显示，光点按图片实际渲染区域定位
    marker.style.left = `${offsetX + entry.x * image.width}px`;
    marker.style.top = `${offsetY + entry.y * image.height}px`;
    const avatar = document.createElement('div');
    avatar.className = 'avatar';
    const tag = document.createElement('div');
    tag.className = 'tag';
    tag.textContent = entry.name;
    marker.append(avatar, tag);
    layer.appendChild(marker);
  }
  // 当前区域的 Boss 在地图固定点位待机（已退潮时不出现）
  const boss = currentBoss();
  if (boss && !boss.dead) {
    const spot = BOSS_SPOTS[boss.region];
    const bossMarker = document.createElement('div');
    bossMarker.className = 'bossmarker';
    bossMarker.style.left = `${offsetX + spot.x * image.width}px`;
    bossMarker.style.top = `${offsetY + spot.y * image.height}px`;
    const art = document.createElement('div');
    art.className = 'bossmap';
    art.style.backgroundImage = `url("${bossSheet(boss.region)}")`;
    const tag = document.createElement('div');
    tag.className = 'tag';
    tag.textContent = boss.name;
    bossMarker.append(art, tag);
    layer.appendChild(bossMarker);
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
