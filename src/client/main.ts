/**
 * 前端入口：渲染与交互。只做契约 + 守卫，不复制业务规则。
 */
import type {
  ActionKey, BossState, ClientMessage, RegionKey, RegionView, RosterEntry, SelfState, SkillId,
  SkillView, Soul, SoulPassive, StoredSession, TeleportView,
} from '../contract.ts';
import { AUTH_RULES, HERO_KEYS, HERO_META, SoulSchema, StoredSessionSchema } from '../contract.ts';
import { parseServerMessage } from './guards.ts';
import { heroKeyOf, heroPortrait, heroSheet } from './heroes.ts';
import { startStarfield } from './starfield.ts';
import { findWalkPath, isWalkableCell, stepFacing, type Facing, type GridPoint } from './walk.ts';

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
  skills: SkillView[];
  moveBounds?: { min: number; max: number };
  socket?: WebSocket | undefined;
};

const state: State = { regions: [], roster: [], chat: [], bosses: [], skills: [] };
let soul: Soul = 'xuanyu';

const SESSION_KEY = 'longshen.session.v1';
const HELP_KEY = 'longshen.help.seen';
type SessionInfo = { name: string; soul: Soul; token?: string; password?: string };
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
const facing = new Map<string, Facing>();
const lastPositions = new Map<string, { x: number; y: number }>();
const walking = new Set<string>();
const walkTimers = new Map<string, number>();

/* ------------------------------ 登录 ------------------------------ */

const heroBox = $('heroes');
for (const key of HERO_KEYS) {
  const meta = HERO_META[key];
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'hero';
  button.dataset.soul = key;
  button.title = meta.hint;
  button.setAttribute('aria-pressed', 'false');
  const img = document.createElement('img');
  img.src = heroPortrait(key);
  img.alt = '';
  img.loading = 'lazy';
  const name = document.createElement('span');
  name.className = 'hn';
  name.textContent = meta.name;
  const epithet = document.createElement('span');
  epithet.className = 'he';
  epithet.textContent = meta.epithet;
  button.append(img, name, epithet);
  heroBox.appendChild(button);
}
const soulButtons = heroBox.querySelectorAll<HTMLButtonElement>('[data-soul]');

function syncHeroButtons(active: HTMLButtonElement | undefined): void {
  soulButtons.forEach((item) => {
    const on = item === active;
    item.classList.toggle('on', on);
    item.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

function heroButtonFor(soulKey: Soul): HTMLButtonElement | undefined {
  const hero = heroKeyOf(soulKey);
  return [...soulButtons].find((item) => item.dataset.soul === hero);
}

function heroHint(soulKey: Soul): string {
  const meta = HERO_META[heroKeyOf(soulKey)];
  return `${meta.name} · ${meta.hint}`;
}

soulButtons.forEach((button) => {
  button.addEventListener('click', () => {
    const picked = SoulSchema.safeParse(button.dataset.soul);
    if (picked.success) soul = picked.data;
    syncHeroButtons(button);
    $('soulhint').textContent = heroHint(soul);
  });
});
syncHeroButtons(heroButtonFor(soul));
$('soulhint').textContent = heroHint(soul);

const passwordInput = $('password') as HTMLInputElement;
const eyebtn = $('eyebtn') as HTMLButtonElement;
eyebtn.addEventListener('click', () => {
  const show = passwordInput.type === 'password';
  passwordInput.type = show ? 'text' : 'password';
  eyebtn.setAttribute('aria-pressed', show ? 'true' : 'false');
  eyebtn.setAttribute('aria-label', show ? '隐藏密码' : '显示密码');
  eyebtn.textContent = show ? '◎' : '◉';
});

function resetPasswordField(): void {
  passwordInput.value = '';
  passwordInput.type = 'password';
  eyebtn.setAttribute('aria-pressed', 'false');
  eyebtn.setAttribute('aria-label', '显示密码');
  eyebtn.textContent = '◉';
}

$('enter').addEventListener('click', () => {
  const name = ($('account') as HTMLInputElement).value.trim();
  const password = passwordInput.value;
  if (!name) {
    $('tip').textContent = '请输入账号。';
    ($('account') as HTMLInputElement).focus();
    return;
  }
  if (password.length < AUTH_RULES.passwordMin) {
    $('tip').textContent = `请输入至少 ${AUTH_RULES.passwordMin} 位密码（首次登录将自动创建账号）。`;
    passwordInput.focus();
    return;
  }
  ($('enter') as HTMLButtonElement).disabled = true;
  $('tip').textContent = '';
  reconnectStopped = false;
  reconnectAttempts = 0;
  connect({ name, soul, password });
});

const pressEnter = (event: KeyboardEvent): void => {
  if (event.key === 'Enter') ($('enter') as HTMLButtonElement).click();
};
$('account').addEventListener('keydown', pressEnter);
$('password').addEventListener('keydown', pressEnter);

startStarfield($('starfield') as HTMLCanvasElement);

function scheduleReconnect(): void {
  if (reconnectTimer !== undefined || reconnectStopped) return;
  const delay = Math.min(5000, 600 * 2 ** reconnectAttempts);
  reconnectAttempts += 1;
  reconnectTimer = window.setTimeout(() => {
    reconnectTimer = undefined;
    if (session && !reconnectStopped) connect(session);
  }, delay);
}

/** 默认星舰 01；可用页面查询参数 ?ship=XXX 指定（合法字符与名称长度由服务端 sanitizeShipId 兜底）。 */
function shipIdFromLocation(): string {
  const raw = new URLSearchParams(location.search).get('ship') ?? '';
  return raw.trim().slice(0, 16) || '01';
}

function connect(sess: SessionInfo): void {
  session = sess;
  const serial = ++socketSerial;
  const protocol = location.protocol === 'https:' ? 'wss' : 'ws';
  const shipId = shipIdFromLocation();
  const socket = new WebSocket(`${protocol}://${location.host}/ws?ship=${encodeURIComponent(shipId)}`);
  state.socket = socket;

  socket.addEventListener('open', () => {
    socket.send(JSON.stringify({
      type: 'login',
      name: sess.name,
      soul: sess.soul,
      ...(sess.token === undefined ? {} : { token: sess.token }),
      ...(sess.password === undefined ? {} : { password: sess.password }),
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
    stopWalk();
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
      state.skills = message.skills;
      state.moveBounds = message.moveBounds;
      state.regions = message.regions;
      state.teleport = message.teleport;
      state.roster = message.roster;
      state.chat = message.chat;
      state.bosses = message.bosses;
      stopWalk();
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
      resetPasswordField();
      $('soulpassive').textContent = message.soulPassive.label;
      $('soulpassive').title = message.soulPassive.desc;
      {
        const heroMeta = HERO_META[message.self.hero];
        const portrait = $('hportrait') as HTMLImageElement;
        portrait.src = heroPortrait(message.self.hero);
        portrait.alt = `${heroMeta.name} 头像`;
        portrait.title = `${heroMeta.name} · ${heroMeta.epithet}`;
      }
      renderChatAll();
      render();
      buildHub();
      maybeOpenHelp();
      break;
    case 'state':
      if (state.self && state.self.region !== message.self.region) stopWalk();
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
      {
        const previous = state.bosses.find((boss) => boss.region === message.boss.region);
        if (previous?.dead && !message.boss.dead) {
          toast(`【${message.boss.name}】再度降临！`, 'success');
        } else if (previous && !previous.enraged && message.boss.enraged) {
          toast(`【${message.boss.name}】进入狂暴！对其伤害 +20%`, 'danger');
        }
      }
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
      if (message.code === 'RATE_LIMITED' && !state.self) {
        // 登录节流：只停当前重试、不清本地凭据，稍后可再试
        reconnectStopped = true;
        state.socket?.close();
        state.socket = undefined;
        ($('enter') as HTMLButtonElement).disabled = false;
        $('tip').textContent = message.text;
      } else if (message.code === 'BAD_TOKEN' || message.code === 'NAME_TAKEN' || message.code === 'BAD_CREDENTIALS') {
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
        resetPasswordField();
        if (message.code === 'BAD_CREDENTIALS') passwordInput.focus();
      } else if (!state.self && message.code === 'BAD_INPUT') {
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
  return isWalkableCell(region.walkable, x, y);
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
  renderSkills();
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

const skillButtons = new Map<SkillId, HTMLButtonElement>();

function renderSkills(): void {
  const box = $('skills');
  const sect = $('skillsect');
  const self = state.self;
  box.innerHTML = '';
  skillButtons.clear();
  if (!self || state.skills.length === 0) {
    sect.hidden = true;
    return;
  }
  sect.hidden = false;
  for (const skill of state.skills) {
    const button = document.createElement('button');
    button.type = 'button';
    button.addEventListener('click', () => send({ type: 'skill', skill: skill.id }));
    skillButtons.set(skill.id, button);
    box.appendChild(button);
  }
  updateSkillButtons();
}

/** 魂技按钮：未解锁 / 冷却 / 魂力不足 → 置灰并写明原因；可用时显示消耗。 */
function updateSkillButtons(): void {
  const self = state.self;
  if (!self) return;
  for (const skill of state.skills) {
    const button = skillButtons.get(skill.id);
    if (!button) continue;
    if (self.level < skill.unlockLevel) {
      button.disabled = true;
      button.classList.add('locked');
      button.textContent = `${skill.name} · ${skill.unlockLevel} 级解锁`;
      button.title = `${skill.desc}（${skill.unlockLevel} 级解锁）`;
      continue;
    }
    button.classList.remove('locked');
    const left = cooldownLeft(skill.id);
    if (left > 0) {
      button.disabled = true;
      button.textContent = `${skill.name} · ${Math.ceil(left / 1000)}s`;
      button.title = `${skill.desc}（冷却中）`;
      continue;
    }
    if (self.exp < skill.cost) {
      button.disabled = true;
      button.textContent = `${skill.name} · 需 ${skill.cost} 魂力`;
      button.title = `${skill.desc}（魂力不足：需要 ${skill.cost}）`;
      continue;
    }
    button.disabled = false;
    button.textContent = `${skill.name} · ${skill.cost} 魂力`;
    button.title = `${skill.desc}（冷却 ${Math.round(skill.cooldownMs / 1000)} 秒）`;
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
  teleport.addEventListener('click', () => {
    const image = $('hubimg') as HTMLImageElement;
    if (state.teleport && image.getAttribute('src') !== state.teleport.hubImage) {
      image.src = state.teleport.hubImage;
    }
    $('hub').classList.add('on');
  });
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
  bar.classList.toggle('enraged', !boss.dead && boss.enraged);
  $('bossname').textContent = boss.name;
  $('bosssub').textContent = boss.title;
  $('bosshplabel').textContent = `${boss.name} HP`;
  $('bosssprite').style.backgroundImage = `url("${bossSheet(boss.region)}")`;
  const percent = Math.max(0, Math.round((boss.hp / boss.maxHp) * 100));
  $('bosshp').textContent = boss.dead ? '已退潮' : `${percent}%`;
  $('bossstate').textContent = boss.dead
    ? (boss.killer ? `已退潮 · ${boss.killer} 击败` : '已退潮 · 等待再临')
    : boss.enraged ? '狂暴 · 伤害 +20%' : '降临中';
  $('bossfill').style.width = `${percent}%`;
  const board = $('bossboard');
  board.innerHTML = '';
  if (boss.damageBoard.length === 0) {
    board.hidden = true;
    return;
  }
  board.hidden = false;
  for (const [index, row] of boss.damageBoard.entries()) {
    const item = document.createElement('span');
    item.className = 'brow';
    item.textContent = `${index + 1}. ${row.name} · ${row.damage}`;
    board.appendChild(item);
  }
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
    const step = prev
      ? stepFacing(entry.x - prev.x, entry.y - prev.y, facing.get(entry.name) ?? 'down')
      : { facing: facing.get(entry.name) ?? 'down', moving: false };
    const dir = step.facing;
    const moving = step.moving;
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
    avatar.style.backgroundImage = `url("${heroSheet(entry.hero)}")`;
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

/* ------------------------------ 寻路行走 ------------------------------ */

const WALK_STEP_MS = 260;
let walkQueue: GridPoint[] = [];
let walkTimer: number | undefined;

function stopWalk(): void {
  if (walkTimer !== undefined) {
    window.clearTimeout(walkTimer);
    walkTimer = undefined;
  }
  walkQueue = [];
}

function myPosition(): GridPoint | null {
  const self = state.self;
  if (!self) return null;
  const me = state.roster.find((entry) => entry.name === self.name);
  return me ? { x: me.x, y: me.y } : { x: self.x, y: self.y };
}

function advanceWalk(): void {
  walkTimer = undefined;
  const next = walkQueue.shift();
  if (!next) return;
  send({ type: 'move', x: next.x, y: next.y });
  if (walkQueue.length > 0) {
    walkTimer = window.setTimeout(advanceWalk, WALK_STEP_MS);
  }
}

/** 点击地图 → 在可行走网格上寻路，沿格心逐格发 move（前端表现节奏，服务端仍逐格校验）。 */
function walkTo(target: GridPoint): void {
  const region = currentRegion();
  const me = myPosition();
  const bounds = state.moveBounds;
  if (!region || !me || !bounds) return;
  const path = findWalkPath(region.walkable, me, target, bounds);
  stopWalk();
  if (path === null) {
    toast('那里走不过去：水域、岩浆与云海会挡住去路。');
    return;
  }
  if (path.length === 0) {
    const x = Math.min(bounds.max, Math.max(bounds.min, target.x));
    const y = Math.min(bounds.max, Math.max(bounds.min, target.y));
    send({ type: 'move', x, y });
    return;
  }
  walkQueue = path;
  advanceWalk();
}

/* ------------------------------ 输入 ------------------------------ */

function send(payload: ClientMessage): void {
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
  walkTo({ x, y });
});

($('zoneimg') as HTMLImageElement).addEventListener('load', renderMarkers);

window.setInterval(() => {
  updateActionButtons();
  updateSkillButtons();
}, 500);

// 页面打开时：有上次的登录凭据就自动恢复会话，否则停在登录界面
const storedSession = loadStoredSession();
if (storedSession) {
  session = storedSession;
  ($('account') as HTMLInputElement).value = storedSession.name;
  soul = storedSession.soul;
  syncHeroButtons(heroButtonFor(storedSession.soul));
  $('soulhint').textContent = heroHint(storedSession.soul);
  $('tip').textContent = '正在恢复上次的魂师身份…';
  connect(storedSession);
}
