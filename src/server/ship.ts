/**
 * 状态宿主：每艘星舰一个 Durable Object。
 * - 所有 handler 经 enqueue() 串行执行，避免 read-modify-write 丢更新。
 * - 禁止任何定时器 / alarm：状态推进只走 settle() 惰性回放。
 * - 身份只存 WebSocket attachment，实例字段在休眠唤醒后会重置。
 */
import type {
  ActionKey, BossRecord, ChatEntry, Connection, ErrorCode, PlayerRecord, RegionKey, ServerMessage, SkillId,
} from '../contract.ts';
import {
  BossRecordSchema, ChatEntrySchema, ClientMessageSchema, ConnectionSchema,
  LoginThrottleSchema, PlayerRecordSchema, RegionKeySchema,
} from '../contract.ts';
import { appLogger } from './log.ts';
import { hashPassword, verifyPassword } from './auth.ts';
import type { BossOutcome } from './game.ts';
import {
  clampChat, clampName, createPlayer, doAction, hitBoss, makeBoss, move, settle, settleBoss,
  teleport, useSkill,
} from './game.ts';
import { BOSSES, LIMITS, MOVE_BOUNDS, REGIONS, STALE_AFTER_MS, TELEPORT } from './game-data.ts';
import { bossState, rosterEntry, selfState, skillViews, soulPassiveView } from './view.ts';

/** 星舰编号清洗：只保留汉字 / 字母 / 数字 / 下划线 / 短横线，≤12 字符，大写。 */
export function sanitizeShipId(raw: string): string {
  return String(raw)
    .trim()
    .replace(/[^\w一-龥-]/g, '')
    .slice(0, 12)
    .toUpperCase();
}

export type ShipEnv = {
  REGISTRY: DurableObjectNamespace;
};

/** 存档损坏：按内部错误拒绝操作，不得按新档覆盖。 */
class CorruptRecordError extends Error {
  constructor(name: string) {
    super(`corrupt player record: ${name}`);
  }
}

const SHIP_ID_KEY = 'shipId';

const PLAYER_PREFIX = 'player:';
const CHAT_KEY = 'chat';
const BOSS_KEY = 'boss';
const CORRUPT_PREFIX = 'corrupt:';

export class Ship implements DurableObject {
  private readonly state: DurableObjectState;
  private readonly env: ShipEnv;
  private readonly logger = appLogger('ship');
  private queue: Promise<void> = Promise.resolve();

  constructor(state: DurableObjectState, env: ShipEnv) {
    this.state = state;
    this.env = env;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/state' && request.method === 'GET') {
      return this.enqueueResponse(() => this.httpState(url));
    }
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Not found', { status: 404 });
    }
    // 记录所属星舰编号（Registry 计数用），随 DO storage 持久化
    const shipId = sanitizeShipId(url.searchParams.get('ship') ?? '');
    if (shipId && (await this.state.storage.get<string>(SHIP_ID_KEY)) !== shipId) {
      await this.state.storage.put(SHIP_ID_KEY, shipId);
    }
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    // 休眠 API：DO 休眠唤醒后连接仍在，且不按连接时长计费
    this.state.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** HTTP 调试查询：GET /api/state?name=&token=，需 token 匹配，返回当前自身视图。 */
  private async httpState(url: URL): Promise<Response> {
    const name = clampName(url.searchParams.get('name') ?? '');
    const token = url.searchParams.get('token') ?? '';
    let record: PlayerRecord | undefined;
    try {
      record = name ? await this.loadRecord(name) : undefined;
    } catch (error: unknown) {
      if (error instanceof CorruptRecordError) {
        return Response.json({ ok: false, error: '存档损坏' }, { status: 500 });
      }
      throw error;
    }
    if (!record) return Response.json({ ok: false, error: '未登舰' }, { status: 404 });
    if (record.token === undefined || record.token !== token) {
      return Response.json({ ok: false, error: '凭证不符' }, { status: 403 });
    }
    const now = Date.now();
    const settled = settle(record, now, Math.random);
    if (settled !== record) await this.saveRecord(settled);
    return Response.json({ ok: true, state: selfState(settled, now) });
  }

  /* ============================ 休眠 WebSocket 回调 ============================ */

  async webSocketMessage(socket: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    const text = typeof raw === 'string' ? raw : new TextDecoder().decode(raw);
    // 边界：过大的帧直接丢弃（防止一次消息撑爆 DO 内存 / 解析耗时）
    if (text.length > LIMITS.maxMessageBytes) {
      this.logger.warn('丢弃超大消息 {len} 字节', { len: text.length });
      return;
    }
    await this.enqueue(() => this.onMessage(socket, text));
  }

  async webSocketClose(socket: WebSocket, code: number, reason: string): Promise<void> {
    if (code !== 1006) {
      try {
        socket.close(code, reason);
      } catch {
        /* 对端已关闭 */
      }
    }
    await this.enqueue(() => this.onClose(socket));
  }

  async webSocketError(socket: WebSocket): Promise<void> {
    try {
      socket.close(1011, 'connection error');
    } catch {
      /* 忽略 */
    }
    await this.enqueue(() => this.onClose(socket));
  }

  /** 串行队列：await storage 会让出执行，绕过队列会产生丢更新。 */
  private async enqueue(task: () => Promise<void>): Promise<void> {
    const run = this.queue.then(task, task).catch((error: unknown) => {
      this.logger.error('handler 失败: {error}', { error });
    });
    this.queue = run;
    await run;
  }

  private async enqueueResponse(task: () => Promise<Response>): Promise<Response> {
    const run = this.queue.then(task, task);
    this.queue = run.then(() => undefined, () => undefined);
    try {
      return await run;
    } catch (error: unknown) {
      this.logger.error('HTTP handler 失败: {error}', { error });
      return Response.json({ ok: false, error: '内部错误' }, { status: 500 });
    }
  }

  /** 通知全局 Registry 在线人数变化；计数失败不影响游戏。 */
  private async notifyRegistry(op: 'join' | 'leave'): Promise<void> {
    try {
      const shipId = await this.state.storage.get<string>(SHIP_ID_KEY);
      if (!shipId) return;
      const stub = this.env.REGISTRY.get(this.env.REGISTRY.idFromName('global'));
      await stub.fetch(`https://registry.internal/${op}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ shipId }),
      });
    } catch (error: unknown) {
      this.logger.warn('Registry 计数失败 {op}: {error}', { op, error });
    }
  }

  /** 在线连接：遍历 DO 的 WebSocket 列表（休眠唤醒后仍然有效），身份读 attachment。 */
  private online(): { socket: WebSocket; connection: Connection }[] {
    const result: { socket: WebSocket; connection: Connection }[] = [];
    for (const socket of this.state.getWebSockets()) {
      const connection = this.connectionOf(socket);
      if (connection) result.push({ socket, connection });
    }
    return result;
  }

  private onlineNames(exclude?: WebSocket): Set<string> {
    const names = new Set<string>();
    for (const { socket, connection } of this.online()) {
      if (socket !== exclude) names.add(connection.name);
    }
    return names;
  }

  private broadcast(message: ServerMessage): void {
    const text = JSON.stringify(message);
    for (const { socket } of this.online()) {
      try {
        socket.send(text);
      } catch (error) {
        this.logger.warn('广播失败: {error}', { error });
      }
    }
  }

  private throttleOf(socket: WebSocket): { windowStart: number; failures: number } {
    const parsed = LoginThrottleSchema.safeParse(socket.deserializeAttachment());
    return parsed.success ? parsed.data : { windowStart: 0, failures: 0 };
  }

  /** 登录失败节流：每连接每分钟最多 N 次失败，超过后直接拒绝。 */
  private loginBlocked(socket: WebSocket, now: number): boolean {
    const throttle = this.throttleOf(socket);
    if (now - throttle.windowStart >= 60_000) return false;
    return throttle.failures >= LIMITS.loginAttemptsPerMinute;
  }

  private recordLoginFailure(socket: WebSocket, now: number): void {
    const throttle = this.throttleOf(socket);
    const fresh = now - throttle.windowStart >= 60_000;
    const next = {
      windowStart: fresh ? now : throttle.windowStart,
      failures: fresh ? 1 : throttle.failures + 1,
    };
    socket.serializeAttachment(next);
  }

  private connectionOf(socket: WebSocket): Connection | undefined {
    const parsed = ConnectionSchema.safeParse(socket.deserializeAttachment());
    return parsed.success ? parsed.data : undefined;
  }

  private send(socket: WebSocket, message: ServerMessage): void {
    try {
      socket.send(JSON.stringify(message));
    } catch (error) {
      this.logger.warn('发送失败: {error}', { error });
    }
  }

  private error(socket: WebSocket, code: ErrorCode, text: string): void {
    this.send(socket, { type: 'error', code, text });
  }

  /**
   * 读取玩家存档。
   * - 不存在 / 已清理的陈旧存档 → undefined
   * - 存档损坏 → 抛错（由上层拒绝登录，绝不按新档覆盖旧数据）。
   */
  private async loadRecord(name: string): Promise<PlayerRecord | undefined> {
    const raw = await this.state.storage.get<unknown>(`${PLAYER_PREFIX}${name}`);
    if (raw === undefined) return undefined;
    const parsed = PlayerRecordSchema.safeParse(raw);
    if (!parsed.success) throw new CorruptRecordError(name);
    return parsed.data;
  }

  private async saveRecord(record: PlayerRecord): Promise<void> {
    await this.state.storage.put(`${PLAYER_PREFIX}${record.name}`, record);
  }

  private async loadAll(): Promise<PlayerRecord[]> {
    const entries = await this.state.storage.list<unknown>({ prefix: PLAYER_PREFIX });
    const records: PlayerRecord[] = [];
    for (const [key, value] of entries) {
      const parsed = PlayerRecordSchema.safeParse(value);
      if (parsed.success) {
        records.push(parsed.data);
      } else {
        this.logger.warn('跳过损坏存档: {key}', { key });
      }
    }
    return records;
  }

  /** 陈旧清理 + 容量上限：删除 30 天未登录的存档；超出 storedPlayers 时删最久未登录的。 */
  private async pruneRecords(now: number, keepName: string): Promise<void> {
    const entries = await this.state.storage.list<unknown>({ prefix: PLAYER_PREFIX });
    const stale: string[] = [];
    const alive: { key: string; lastSeenAt: number }[] = [];
    for (const [key, value] of entries) {
      const parsed = PlayerRecordSchema.safeParse(value);
      if (!parsed.success) {
        if (key === `${PLAYER_PREFIX}${keepName}`) continue; // 本人的坏档留给 login 拒绝，不归档
        // 其它坏档转存到 corrupt: 归档，避免静默丢数据
        await this.state.storage.put(`${CORRUPT_PREFIX}${key}`, value);
        stale.push(key);
        continue;
      }
      if (parsed.data.name === keepName) continue;
      if (now - parsed.data.lastSeenAt > STALE_AFTER_MS) stale.push(key);
      else alive.push({ key, lastSeenAt: parsed.data.lastSeenAt });
    }
    if (alive.length >= LIMITS.storedPlayers) {
      alive.sort((a, b) => a.lastSeenAt - b.lastSeenAt);
      const overflow = alive.length - LIMITS.storedPlayers + 1;
      for (const item of alive.slice(0, overflow)) stale.push(item.key);
    }
    if (stale.length > 0) {
      // 逐条删除：storage.delete(string[]) 在部分本地实现里把数组当键名
      for (const key of stale) await this.state.storage.delete(key);
      this.logger.info('清理陈旧存档 {count} 条', { count: stale.length });
    }
  }

  private async loadChat(): Promise<ChatEntry[]> {
    const raw = await this.state.storage.get<unknown>(CHAT_KEY);
    const parsed = ChatEntrySchema.array().safeParse(raw ?? []);
    return parsed.success ? parsed.data : [];
  }

  /** 每区一个 Boss：key 为 `boss:<region>`；`boss` 旧键仅作为深渊圣君的存档迁移来源。 */
  private async loadBoss(region: RegionKey, now: number): Promise<{ boss: BossRecord; revived: boolean }> {
    let raw = await this.state.storage.get<unknown>(`${BOSS_KEY}:${region}`);
    if (raw === undefined && region === 'abyss') {
      raw = await this.state.storage.get<unknown>(BOSS_KEY);
    }
    const parsed = BossRecordSchema.safeParse(raw);
    const boss = parsed.success ? parsed.data : makeBoss(region, now);
    const settled = settleBoss(region, boss, now);
    return { boss: settled, revived: boss.dead && !settled.dead };
  }

  /** 系统播报：写入聊天记录并广播（全舰可见）。 */
  private async pushSystemChat(text: string, now: number): Promise<void> {
    const entry: ChatEntry = { name: '系统', text, at: now };
    const history = await this.loadChat();
    history.push(entry);
    while (history.length > LIMITS.chatHistory) history.shift();
    await this.state.storage.put(CHAT_KEY, history);
    this.broadcast({ type: 'chat', entry });
  }

  private async broadcastRoster(): Promise<void> {
    const records = await this.loadAll();
    const names = this.onlineNames();
    const roster = records.map((record) => rosterEntry(record, names.has(record.name)));
    this.broadcast({ type: 'roster', roster });
  }

  private async onMessage(socket: WebSocket, raw: string): Promise<void> {
    let payload: unknown;
    try {
      payload = JSON.parse(raw);
    } catch {
      return this.error(socket, 'BAD_INPUT', '消息不是合法 JSON。');
    }

    const parsed = ClientMessageSchema.safeParse(payload);
    if (!parsed.success) {
      return this.error(socket, 'BAD_INPUT', '消息格式不正确。');
    }
    const message = parsed.data;
    const now = Date.now();
    const rng = Math.random;

    const connection = this.connectionOf(socket);
    if (!connection) {
      if (message.type !== 'login') {
        return this.error(socket, 'NOT_LOGGED_IN', '尚未登录。');
      }
      return this.login(socket, message.name, message.soul, now, rng, message.token, message.password);
    }

    switch (message.type) {
      case 'login':
        return this.error(socket, 'BAD_INPUT', '已经登录。');
      case 'move':
        return this.onMove(socket, connection.name, message.x, message.y, now, rng);
      case 'chat':
        return this.onChat(socket, connection, message.text, now);
      case 'action':
        return this.onAction(socket, connection.name, message.action, now, rng);
      case 'teleport':
        return this.onTeleport(socket, connection.name, message.region, now, rng);
      case 'skill':
        return this.onSkill(socket, connection.name, message.skill, now, rng);
    }
  }

  private async login(
    socket: WebSocket,
    rawName: string,
    soul: PlayerRecord['soul'],
    now: number,
    rng: () => number,
    token?: string,
    password?: string,
  ) {
    if (this.loginBlocked(socket, now)) {
      return this.error(socket, 'RATE_LIMITED', '登录尝试过于频繁，请稍后再试。');
    }
    const name = clampName(rawName);
    if (!name) return this.error(socket, 'BAD_INPUT', '请输入账号。');
    if (this.onlineNames().has(name)) return this.error(socket, 'NAME_TAKEN', '该账号已在线，请稍后再试。');

    await this.pruneRecords(now, name);
    let existing: PlayerRecord | undefined;
    try {
      existing = await this.loadRecord(name);
    } catch (error: unknown) {
      if (!(error instanceof CorruptRecordError)) throw error;
      this.logger.error('存档损坏，拒绝登录: {name}', { name });
      return this.error(socket, 'BAD_INPUT', '存档数据异常，请联系管理员处理。');
    }
    let record: PlayerRecord;
    if (existing) {
      const passwordSalt = existing.passwordSalt;
      const passwordHash = existing.passwordHash;
      if (passwordSalt === undefined || passwordHash === undefined) {
        // 旧式令牌存档：只能由原设备（携带令牌）自动登录，不能仅凭账号名接管。
        if (existing.token === undefined || existing.token !== token) {
          this.recordLoginFailure(socket, now);
          return this.error(
            socket,
            'BAD_TOKEN',
            '该账号是旧式存档，请使用原设备自动登录，或换一个账号名。',
          );
        }
        record = existing;
      } else if (password !== undefined) {
        const ok = await verifyPassword(password, passwordSalt, passwordHash);
        if (!ok) {
          this.recordLoginFailure(socket, now);
          return this.error(socket, 'BAD_CREDENTIALS', '账号或密码不正确。');
        }
        record = existing;
      } else if (existing.token !== undefined && existing.token === token) {
        record = existing;
      } else if (token !== undefined) {
        this.recordLoginFailure(socket, now);
        return this.error(socket, 'BAD_TOKEN', '登录令牌已失效，请使用账号密码登录。');
      } else {
        this.recordLoginFailure(socket, now);
        return this.error(socket, 'BAD_CREDENTIALS', '请输入密码登录。');
      }
    } else {
      // 新账号：首次登录即注册，必须设置密码。
      if (password === undefined) {
        return this.error(socket, 'BAD_INPUT', '首次登录请设置密码（至少 6 位）。');
      }
      if (password.length < LIMITS.passwordMin || password.length > LIMITS.passwordMax) {
        return this.error(
          socket,
          'BAD_INPUT',
          `密码长度需为 ${LIMITS.passwordMin}–${LIMITS.passwordMax} 位。`,
        );
      }
      const digest = await hashPassword(password);
      record = {
        ...createPlayer(name, soul, now),
        passwordSalt: digest.salt,
        passwordHash: digest.hash,
      };
    }
    if (existing) record = settle(record, now, rng);
    const sessionToken = existing?.token ?? crypto.randomUUID();
    record = { ...record, token: sessionToken, lastSeenAt: now };

    await this.saveRecord(record);
    socket.serializeAttachment({ name, lastChatAt: 0 } satisfies Connection);

    const loaded = await Promise.all(
      REGIONS.map(async (region) => ({ region, ...(await this.loadBoss(region.key, now)) })),
    );
    const bosses = loaded.map(({ region, boss }) => bossState(region.key, boss));
    const chat = await this.loadChat();
    const records = await this.loadAll();
    const names = this.onlineNames();
    const roster = records.map((entry) => rosterEntry(entry, names.has(entry.name)));

    this.send(socket, {
      type: 'welcome',
      self: selfState(record, now),
      token: sessionToken,
      soulPassive: soulPassiveView(record.soul),
      skills: skillViews(record.soul),
      moveBounds: { min: MOVE_BOUNDS.min, max: MOVE_BOUNDS.max },
      regions: [...REGIONS],
      teleport: TELEPORT,
      roster,
      chat,
      bosses,
    });
    await this.broadcastRoster();
    await this.notifyRegistry('join');
    this.logger.info('登舰 {name}', { name });
  }

  private async safeLoad(socket: WebSocket, name: string): Promise<PlayerRecord | undefined> {
    try {
      const record = await this.loadRecord(name);
      if (!record) this.error(socket, 'NOT_LOGGED_IN', '存档不存在。');
      return record;
    } catch (error: unknown) {
      if (error instanceof CorruptRecordError) {
        this.logger.error('存档损坏，拒绝操作: {name}', { name });
        this.error(socket, 'BAD_INPUT', '存档数据异常，请联系管理员处理。');
        return undefined;
      }
      throw error;
    }
  }

  private async onMove(
    socket: WebSocket,
    name: string,
    x: number,
    y: number,
    now: number,
    rng: () => number,
  ): Promise<void> {
    const existing = await this.safeLoad(socket, name);
    if (!existing) return;
    const next = move(settle(existing, now, rng), x, y);
    await this.saveRecord(next);
    await this.broadcastRoster();
  }

  private async onChat(
    socket: WebSocket,
    connection: { name: string; lastChatAt: number },
    rawText: string,
    now: number,
  ): Promise<void> {
    if (now - connection.lastChatAt < LIMITS.chatIntervalMs) {
      return this.error(socket, 'CHAT_TOO_FAST', '发言太快，请稍候。');
    }
    const text = clampChat(rawText);
    if (!text) return;

    socket.serializeAttachment({ name: connection.name, lastChatAt: now });
    const entry: ChatEntry = { name: connection.name, text, at: now };
    const history = await this.loadChat();
    history.push(entry);
    while (history.length > LIMITS.chatHistory) history.shift();
    await this.state.storage.put(CHAT_KEY, history);

    this.broadcast({ type: 'chat', entry });
  }

  private async onAction(
    socket: WebSocket,
    name: string,
    action: ActionKey,
    now: number,
    rng: () => number,
  ): Promise<void> {
    const existing = await this.safeLoad(socket, name);
    if (!existing) return;
    const settled = settle(existing, now, rng);

    if (action === 'boss') {
      await this.bossStrike(socket, name, settled, now, (record, boss) => hitBoss(record, boss, now, rng));
      return;
    }

    const outcome = doAction(settled, action, now, rng);
    if (outcome.code) {
      return this.error(socket, outcome.code, outcome.notice?.text ?? '行动失败。');
    }
    await this.saveRecord(outcome.record);
    this.send(socket, { type: 'state', self: selfState(outcome.record, now) });
    if (outcome.notice) this.send(socket, { type: 'notify', ...outcome.notice });
    await this.broadcastRoster();
  }

  private async onSkill(
    socket: WebSocket,
    name: string,
    skill: SkillId,
    now: number,
    rng: () => number,
  ): Promise<void> {
    const existing = await this.safeLoad(socket, name);
    if (!existing) return;
    const settled = settle(existing, now, rng);
    await this.bossStrike(socket, name, settled, now, (record, boss) => useSkill(record, skill, boss, now, rng));
  }

  /**
   * Boss 出手统一流程（普攻 / 魂技）：
   * 惰性重生播报 → 纯逻辑结算 → 存档 + state + boss 广播 + 通知 → 击杀播报/最后一击 → roster。
   */
  private async bossStrike(
    socket: WebSocket,
    name: string,
    settled: PlayerRecord,
    now: number,
    strike: (record: PlayerRecord, boss: BossRecord) => BossOutcome,
  ): Promise<void> {
    const region = settled.region;
    const { boss, revived } = await this.loadBoss(region, now);
    if (revived) {
      await this.pushSystemChat(`【全舰播报】${BOSSES[region].name} 再度降临！`, now);
    }
    const outcome = strike(settled, boss);
    if (outcome.code) {
      return this.error(socket, outcome.code, outcome.notice?.text ?? '无法攻击。');
    }
    await this.state.storage.put(`${BOSS_KEY}:${region}`, outcome.boss);
    await this.saveRecord(outcome.record);
    this.send(socket, { type: 'state', self: selfState(outcome.record, now) });
    this.broadcast({ type: 'boss', boss: bossState(region, outcome.boss) });
    if (outcome.notice) this.send(socket, { type: 'notify', ...outcome.notice });
    if (outcome.boss.dead && !boss.dead) {
      const text = `【全舰播报】${name} 击败了${BOSSES[region].name}！`;
      await this.pushSystemChat(text, now);
      for (const { socket: peer, connection: peerConnection } of this.online()) {
        if (peerConnection.name !== name) {
          this.send(peer, { type: 'notify', level: 'success', text });
        }
      }
    }
    await this.broadcastRoster();
  }

  private async onTeleport(
    socket: WebSocket,
    name: string,
    region: RegionKey,
    now: number,
    rng: () => number,
  ): Promise<void> {
    const target = RegionKeySchema.safeParse(region);
    if (!target.success) return this.error(socket, 'BAD_INPUT', '未知区域。');

    const existing = await this.safeLoad(socket, name);
    if (!existing) return;
    const settled = settle(existing, now, rng);
    const outcome = teleport(settled, target.data, now);
    if (outcome.code) {
      return this.error(socket, outcome.code, outcome.notice?.text ?? '传送失败。');
    }
    await this.saveRecord(outcome.record);
    this.send(socket, { type: 'state', self: selfState(outcome.record, now) });
    if (outcome.notice) this.send(socket, { type: 'notify', ...outcome.notice });
    await this.broadcastRoster();
    this.logger.info('传送 {name} → {region}', { name, region: target.data });
  }

  private async onClose(socket: WebSocket): Promise<void> {
    const connection = this.connectionOf(socket);
    if (!connection) return;
    // 同一账号多连接（重连窗口内新旧并存）时，仍有其它在线连接就不算离线
    if (this.onlineNames(socket).has(connection.name)) return;
    try {
      const record = await this.loadRecord(connection.name);
      if (record) {
        await this.saveRecord({ ...record, lastSeenAt: Date.now() });
      }
    } catch (error: unknown) {
      if (!(error instanceof CorruptRecordError)) throw error;
      this.logger.error('存档损坏，跳过断开回写: {name}', { name: connection.name });
    }
    await this.notifyRegistry('leave');
    await this.broadcastRoster();
  }
}
