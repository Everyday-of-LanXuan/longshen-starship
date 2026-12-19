/**
 * 前端入口：渲染与交互。只做契约 + 守卫，不复制业务规则。
 */
import type {
  ActionKey, BossState, RegionKey, RegionView, RosterEntry, SelfState, Soul, SoulPassive,
  StoredSession, TeleportView,
} from '../contract.ts';
import { SoulSchema, StoredSessionSchema, WALK_COLS, WALK_ROWS } from '../contract.ts';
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
  soulPassive?: SoulPassive;
  socket?: WebSocket | undefined;
};

const state: State = { regions: [], roster: [], chat: [], bosses: [] };
let soul: Soul = 'gold';

const SESSION_KEY = 'longshen.session.v1';
const HELP_KEY = 'longshen.help.seen';
type SessionInfo = { name: string; soul: Soul; token?: string };
let session: SessionInfo | null = null;
let reconnectAttempts = 0;
let reconnectTimer: number | undefined;
let reconnectStopped = false;
let socketSerial = 0;

function loadStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = StoredSessionSchema.safeParse(JSON.parse(raw) as unknown);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function saveStoredSession(value: StoredSession): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(value));
  } catch {
    return;
  }
}

function clearStoredSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    return;
  }
}

const actionButtons = new Map<ActionKey, HTMLButtonElement>();
const cooldownDeadline: Record<string, number> = {};

/** 服务端下发的是「剩余毫秒」，换算成本地到期时间做按钮倒计时。 */
function syncCooldowns(cooldowns: Record<string, number>): void {
  for (const key of Object.keys(cooldownDeadline)) delete cooldownDeadline[key];
  for (const [key, ms] of Object.entries(cooldowns)) cooldownDeadline[key] = Date.now() + ms;
}

function cooldownLeft(action: string): number {
  const deadline = cooldownDeadline[action];
  return deadline === undefined ? 0 : Math.max(0, deadline - Date.now());
}

/** 十区 Boss 在地图上的落脚点（归一化坐标：祭坛 / 擂台 / 湖心等，按地图取点）。 */
const BOSS_SPOTS: Record<RegionKey, { x: number; y: number }> = {
  plain: { x: 0.53, y: 0.76 },
  shrek: { x: 0.23, y: 0.72 },
  forest: { x: 0.25, y: 0.3 },
  ice: { x: 0.73, y: 0.42 },
  sky: { x: 0.53, y: 0.42 },
  battle: { x: 0.48, y: 0.8 },
  swamp: { x: 0.54, y: 0.22 },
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
    const picked = SoulSchema.safeParse(button.dataset.soul);
    if (picked.success) soul = picked.data;
    soulButtons.forEach((item) => {
      item.classList.toggle('on', item === button);
      item.setAttribute('aria-pressed', item === button ? 'true' : 'false');
    });
    const hint = button.dataset.hint;
    if (hint !== undefined) $('soulhint').textContent = hint;
  });
});

$('enter').addEventListener('click', () => {
  const name = ($('name') as HTMLInputElement).value.trim();
  if (!name) {
    $('tip').textContent = '请输入魂师名讳。';
    return;
  }
  ($('enter') as HTMLButtonElement).disabled = true;
  $('tip').textContent = '';
  reconnectStopped = false;
  reconnectAttempts = 0;
  connect({ name, soul });
});

function scheduleReconnect(): void {
  if (reconnectTimer !== undefined || reconnectStopped) return;
  const delay = Math.min(5000, 600 * 2 ** reconnectAttempts);
  reconnectAttempts += 1;
  reconnectTimer = window.setTimeout(() => {
    reconnectTimer = undefined;
    if (session && !reconnectStopped) connect(session);
  }, delay);
}

function connect(sess: SessionInfo): void {
  session = sess;
  const serial = ++socketSerial;
  const protocol = location.protocol === 'https:' ? 'wss' : 'ws';
  const socket = new WebSocket(`${protocol}://${location.host}/ws?ship=01`);
  state.socket = socket;

  socket.addEventListener('open', () => {
    socket.send(JSON.stringify({
      type: 'login',
      name: sess.name,
      soul: sess.soul,
      ...(sess.token === undefined ? {} : { token: sess.token }),
    }));
  });
  socket.addEventListener('message', (event) => {
    if (typeof event.data !== 'string') return;
    if (serial !== socketSerial) return;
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
  socket.addEventListener('close', () => {
    if (serial !== socketSerial) return;
    state.socket = undefined;
    if (reconnectStopped) return;
    toast('与服务器的连接已断开，正在重连…');
    scheduleReconnect();
  });
}

/* ------------------------------ 消息 ------------------------------ */

function handle(message: ReturnType<typeof parseServerMessage>): void {
  if (!message) return;
  switch (message.type) {
    case 'welcome':
      state.self = message.self;
      state.soulPassive = message.soulPassive;
      state.regions = message.regions;
      state.teleport = message.teleport;
      state.roster = message.roster;
      state.chat = message.chat;
      state.bosses = message.bosses;
      session = { name: message.self.name, soul: message.self.soul, token: message.token };
      saveStoredSession({ name: message.self.name, soul: message.self.soul, token: message.token });
      reconnectStopped = false;
      reconnectAttempts = 0;
      if (reconnectTimer !== undefined) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = undefined;
      }
      syncCooldowns(message.self.cooldowns);
      $('login').hidden = true;
      $('app').hidden = false;
      ($('enter') as HTMLButtonElement).disabled = false;
      $('tip').textContent = '';
      $('soulpassive').textContent = message.soulPassive.label;
      $('soulpassive').title = message.soulPassive.desc;
      renderChatAll();
      render();
      buildHub();
      maybeOpenHelp();
      break;
    case 'state':
      state.self = message.self;
      syncCooldowns(message.self.cooldowns);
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
      if (message.code === 'BAD_TOKEN' || message.code === 'NAME_TAKEN') {
        // 登录被拒：停掉自动重连、清掉失效凭据，回到登录界面
        reconnectStopped = true;
        if (reconnectTimer !== undefined) {
          window.clearTimeout(reconnectTimer);
          reconnectTimer = undefined;
        }
        clearStoredSession();
        session = null;
        state.socket?.close();
        state.socket = undefined;
        $('login').hidden = false;
        $('app').hidden = true;
        ($('enter') as HTMLButtonElement).disabled = false;
        $('tip').textContent = message.text;
      }
      break;
  }
}

/* ------------------------------ 渲染 ------------------------------ */

function currentRegion(): RegionView | undefined {
  return state.regions.find((region) => region.key === state.self?.region);
}

/** 与 server 的 isWalkable 同规则：地图点击落在阻挡格就不移动。 */
function isWalkableSpot(region: RegionView, x: number, y: number): boolean {
  const cx = Math.min(WALK_COLS - 1, Math.max(0, Math.floor(x * WALK_COLS)));
  const cy = Math.min(WALK_ROWS - 1, Math.max(0, Math.floor(y * WALK_ROWS)));
  return region.walkable[cy * WALK_COLS + cx] === '1';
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
  if (image.getAttribute('src') !== region.img) {
    image.src = region.img;
    image.alt = `${region.name}区域地图`;
  }
  $('zonelabel').innerHTML = `${esc(region.name)}<small>${esc(region.sub)} · ${esc(region.lv)}</small>`;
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

function actionLabel(action: ActionKey, boss: BossState | undefined): string {
  if (action === 'boss') return boss ? `挑战${boss.name}` : '挑战世界 Boss';
  return ACTION_LABELS[action];
}

/** 按本地倒计时刷新行动按钮：冷却中置灰并显示剩余秒数。 */
function updateActionButtons(): void {
  const boss = currentBoss();
  for (const [action, button] of actionButtons) {
    const base = actionLabel(action, boss);
    const left = cooldownLeft(action);
    if (left > 0) {
      button.disabled = true;
      button.textContent = `${base} · ${Math.ceil(left / 1000)}s`;
      button.title = '冷却中';
    } else {
      button.disabled = false;
      button.textContent = base;
      button.title = '';
    }
  }
}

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
  actionButtons.clear();
  const boss = currentBoss();
  for (const action of region.actions) {
    const button = document.createElement('button');
    button.textContent = actionLabel(action, boss);
    button.addEventListener('click', () => send({ type: 'action', action }));
    actionButtons.set(action, button);
    box.appendChild(button);
  }
  updateActionButtons();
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

/* ------------------------------ 玩法说明 ------------------------------ */

let helpReturnFocus: HTMLElement | null = null;

function openHelp(): void {
  helpReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  $('help').hidden = false;
  $('helpclose').focus();
}

function closeHelp(): void {
  $('help').hidden = true;
  helpReturnFocus?.focus();
  helpReturnFocus = null;
}

/** 首次登录自动弹一次玩法说明；之后点顶栏 ? 重看。 */
function maybeOpenHelp(): void {
  try {
    if (localStorage.getItem(HELP_KEY) === '1') return;
    localStorage.setItem(HELP_KEY, '1');
    openHelp();
  } catch {
    return;
  }
}

$('helpbtn').addEventListener('click', openHelp);
$('helpclose').addEventListener('click', closeHelp);
$('help').addEventListener('click', (event) => {
  if (event.target === $('help')) closeHelp();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !$('help').hidden) closeHelp();
});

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
    button.title = `${region.name} · ${region.lv}`;
    button.setAttribute('aria-label', `${region.name}（${region.lv}）`);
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
  if (!state.socket || state.socket.readyState !== WebSocket.OPEN) {
    toast('连接已断开，正在重连，请稍候…');
    return;
  }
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
  const region = currentRegion();
  if (!region || !isWalkableSpot(region, x, y)) {
    toast('那里走不过去：水域、岩浆与云海会挡住去路。');
    return;
  }
  send({ type: 'move', x, y });
});

($('zoneimg') as HTMLImageElement).addEventListener('load', renderMarkers);

window.setInterval(updateActionButtons, 500);

// 页面打开时：有上次的登录凭据就自动恢复会话，否则停在登录界面
const storedSession = loadStoredSession();
if (storedSession) {
  session = storedSession;
  ($('name') as HTMLInputElement).value = storedSession.name;
  soul = storedSession.soul;
  const picked = document.querySelector<HTMLButtonElement>(`[data-soul="${storedSession.soul}"]`);
  if (picked) {
    soulButtons.forEach((item) => item.classList.toggle('on', item === picked));
    const hint = picked.dataset.hint;
    if (hint !== undefined) $('soulhint').textContent = hint;
  }
  $('tip').textContent = '正在恢复上次的魂师身份…';
  connect(storedSession);
}
