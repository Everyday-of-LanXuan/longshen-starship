import {
  CHAT_LIMIT,
  MISSIONS,
  ROOM_CHAT_HISTORY,
  SOUL_RANKS,
  SPIRIT_RANKS,
} from './game-data.ts';
import {
  calmBlood,
  checkMissionGate,
  claimMission,
  feedSpirit,
  findMission,
  forgeBone,
  makeActiveMission,
  STALE_AFTER_MS,
  makePlayer,
  settle,
  settleAll,
  toggleBone,
} from './game.ts';
import { z } from 'zod';

import type {
  BloodlineKey,
  ChatEntry,
  GameEvent,
  InboundMessage,
  PlayerRecord,
  Rng,
  RosterEntry,
  ServerMessage,
  WelcomeMessage,
} from '../contract.ts';
import { ChatEntrySchema, InboundMessageSchema, PlayerRecordSchema } from '../contract.ts';
import { appLogger } from './log.ts';
import { newId, rosterEntry, selfState, sortRoster } from './view.ts';
import type { Env } from './worker.ts';

const logger = appLogger('ship');

const CHAT_THROTTLE_MS = 800;

const playerKey = (name: string): string => `player:${name}`;
const CHAT_KEY = 'chat:log';

/**
 * 挂在 WebSocket 附件上的连接身份；休眠后靠它恢复，不依赖内存变量。
 * attachment 会跨休眠留存，读回来时按外部输入处理。
 */
const ConnectionSchema = z.object({
  name: z.string(),
  token: z.string(),
  lastChat: z.number(),
});
type Connection = z.infer<typeof ConnectionSchema>;

/** 一条待发送的消息：要么给某个人，要么广播全房间。 */
type Outbound =
  | { readonly to: string; readonly payload: ServerMessage }
  | { readonly all: ServerMessage };

interface JoinResult {
  readonly status: number;
  readonly body: Record<string, unknown>;
  readonly conn?: Connection;
  readonly outbound: readonly Outbound[];
}

/**
 * 每艘星舰一个 Durable Object。
 *
 * 所有状态读写都经过同一条串行队列：DO 虽是单线程，但 `await storage` 会让出执行，
 * 否则同一玩家的两条消息可能交错成读-改-写竞态。
 */
export class Ship implements DurableObject {
  private readonly ctx: DurableObjectState;
  private readonly env: Env;
  private readonly rng: Rng = () => Math.random();
  private queue: Promise<void> = Promise.resolve();

  constructor(ctx: DurableObjectState, env: Env) {
    this.ctx = ctx;
    this.env = env;
  }

  /* ============================ HTTP ============================ */

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/ws') return this.acceptWebSocket();
    if (url.pathname === '/api/join' && request.method === 'POST') {
      const body: unknown = await request.json().catch(() => null);
      return this.enqueue(async () => {
        const parsed = InboundMessageSchema.safeParse(
          body !== null && typeof body === 'object' ? { ...body, type: 'join' } : null,
        );
        if (!parsed.success || parsed.data.type !== 'join') {
          return Response.json({ ok: false, error: '参数不合法' }, { status: 400 });
        }
        const result = await this.doJoin(parsed.data, false);
        this.flush(result.outbound);
        return Response.json(result.body, { status: result.status });
      });
    }
    if (url.pathname === '/api/state' && request.method === 'GET') {
      const name = url.searchParams.get('name') ?? '';
      const token = url.searchParams.get('token') ?? '';
      return this.enqueue(async () => {
        const player = await this.loadPlayer(name);
        if (!player) {
          return Response.json({ ok: false, error: '未登舰' }, { status: 404 });
        }
        if (!player.token || player.token !== token) {
          return Response.json({ ok: false, error: '凭证不符' }, { status: 403 });
        }
        const now = Date.now();
        settle(player, now, this.rng);
        player.lastSeenAt = now;
        await this.savePlayer(player);
        const online = this.onlineNames();
        return Response.json({
          ok: true,
          state: selfState(player, now, online.size || 1),
        });
      });
    }
    return new Response('Not found', { status: 404 });
  }

  /* ============================ WebSocket ============================ */

  private acceptWebSocket(): Response {
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    // 休眠 API：对象休眠时连接仍保持，且不按连接时长计费
    this.ctx.acceptWebSocket(server);
    server.send(JSON.stringify({ type: 'hello', serverTime: Date.now() }));
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    const text = typeof raw === 'string' ? raw : new TextDecoder().decode(raw);
    if (text.length > 8192) return;

    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return;
    }
    const parsed = InboundMessageSchema.safeParse(body);
    if (!parsed.success) return;
    const msg: InboundMessage = parsed.data;

    if (msg.type === 'ping') {
      ws.send(JSON.stringify({ type: 'pong', t: Date.now() }));
      return;
    }

    if (msg.type === 'join') {
      if (this.connectionOf(ws)) {
        ws.send(JSON.stringify({ type: 'error', text: '你已经登舰了。' }));
        return;
      }
      const result = await this.enqueue(() => this.doJoin(msg, true));
      if (result.conn) ws.serializeAttachment(result.conn);
      if (result.status >= 400) {
        ws.send(
          JSON.stringify({ type: 'error', text: String(result.body.error ?? '登舰失败') }),
        );
        return;
      }
      this.flush(result.outbound);
      // doJoin 内算 roster 时本连接还没挂 attachment，
      // 这里补一次广播，让同舰其他人立刻看到新上来的人
      this.flush(await this.enqueue(() => this.roomBroadcast()));
      return;
    }

    const conn = this.connectionOf(ws);
    if (!conn) {
      ws.send(JSON.stringify({ type: 'error', text: '请先登舰。' }));
      return;
    }

    const outbound = await this.enqueue(() => this.dispatch(ws, conn, msg));
    this.flush(outbound);
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    // 对端发来 Close 帧要回执；1006 是异常断开，没有帧可回
    if (code !== 1006) ws.close(code, reason);
    const conn = this.connectionOf(ws);
    if (!conn) return;
    await this.enqueue(async () => {
      const player = await this.loadPlayer(conn.name);
      if (!player) return [];
      // 关页面不停止挂机：保留 cultivating，下次按 lastTickAt 回放
      player.lastSeenAt = Date.now();
      await this.savePlayer(player);
      return this.roomBroadcast();
    }).then((outbound) => this.flush(outbound));
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    ws.close(1011, 'connection error');
  }

  /* ============================ 分发 ============================ */

  private async dispatch(
    ws: WebSocket,
    conn: Connection,
    msg: InboundMessage,
  ): Promise<Outbound[]> {
    const now = Date.now();
    const player = await this.loadPlayer(conn.name);
    if (!player) return [];
    if (!player.token || player.token !== conn.token) {
      return [{ to: conn.name, payload: { type: 'error', text: '凭证失效，请重新登舰。' } }];
    }

    switch (msg.type) {
      case 'chat': {
        if (now - conn.lastChat < CHAT_THROTTLE_MS) {
          return [{ to: conn.name, payload: { type: 'error', text: '发言太快，请稍候。' } }];
        }
        conn.lastChat = now;
        ws.serializeAttachment(conn);
        return this.doChat(player, msg.text, now);
      }
      case 'cultivate':
        return this.doCultivate(conn, player, msg.active, now);
      case 'acceptMission':
        return this.doAcceptMission(conn, player, msg.missionId, now);
      case 'claimMission':
        return this.doClaimMission(conn, player, now);
      case 'calm':
        return this.doCalm(conn, player, msg.targetId, now);
      case 'toggleBone':
        return this.doToggleBone(conn, player, msg.boneId, now);
      case 'forgeBone':
        return this.doForge(conn, player, now);
      case 'feedSpirit':
        return this.doFeed(conn, player, now);
      case 'leave':
        return this.doLeave(conn, player);
      case 'sync':
        return this.doSync(conn, player, now);
      default:
        return [];
    }
  }

  /* ============================ 登舰 ============================ */

  private async doJoin(
    msg: Extract<InboundMessage, { type: 'join' }>,
    viaWebSocket: boolean,
  ): Promise<JoinResult> {
    const now = Date.now();
    const name = sanitizeName(msg.name);
    const shipId = sanitizeShipId(msg.shipId);
    if (!name || !shipId) {
      return { status: 400, body: { ok: false, error: '魂师名讳与星舰编号不能为空。' }, outbound: [] };
    }
    const bloodline: BloodlineKey = isBloodline(msg.bloodline) ? msg.bloodline : 'balance';

    // 一次读全表：既能判重名，又能顺手把全舰挂机时长算清
    const all = await this.loadAllPlayers();
    const existing = all.find((p) => p.name === name) ?? null;
    const online = this.onlineNames();

    // 先验凭证：错 token 一律视作冒名，而不是「同名在线」
    if (existing?.token && msg.token !== undefined && msg.token !== existing.token) {
      return { status: 403, body: { ok: false, error: '该名讳已被其他魂师使用。' }, outbound: [] };
    }
    if (viaWebSocket && online.has(name)) {
      return {
        status: 409,
        body: { ok: false, error: '该星舰内已有同名魂师在线，请更换名讳。' },
        outbound: [],
      };
    }

    // 先清掉久未登录的记录，再结算：避免为已经要删除的角色白算一遍
    const stale = all.filter((p) => now - p.lastSeenAt > STALE_AFTER_MS);
    const alive = all.filter((p) => now - p.lastSeenAt <= STALE_AFTER_MS);
    if (stale.length) {
      await Promise.all(stale.map((p) => this.ctx.storage.delete(playerKey(p.name))));
    }

    const sweep = settleAll(alive, now, this.rng);
    // 只刷新变动的玩家，且不动 lastSeenAt —— 那是「最后一次上线」的语义，
    // 由本人登舰/操作/断开时写入；这里刷新它会让陈旧清理永远失效。
    await Promise.all(sweep.changed.map((p) => this.savePlayer(p)));

    let player: PlayerRecord;
    if (existing && now - existing.lastSeenAt <= STALE_AFTER_MS) {
      player = existing;
      player.lastSeenAt = now;
      if (!player.token) player.token = crypto.randomUUID();
      await this.savePlayer(player);
    } else {
      player = makePlayer({
        id: newId(this.rng, 'p'),
        name,
        shipId,
        token: crypto.randomUUID(),
        bloodline,
        now,
      });
      await this.savePlayer(player);
    }

    const chats = await this.loadChats();
    const joinSystem = await this.recordSystem(
      `【登舰】${player.name} 进入星舰 ${player.shipId}。`,
    );

    const onlineCount = online.size + (online.has(name) ? 0 : 1);
    const roster = sortRoster(
      alive
        .filter((p) => p.name !== player.name)
        .map((p) => rosterEntry(p, online.has(p.name), now))
        .concat(rosterEntry(player, true, now)),
    );

    const outbound: Outbound[] = [{ all: joinSystem }];
    // 别人的挂机结算只通知本人，避免把升级提示广播给全舰
    for (const entry of sweep.perPlayer) {
      if (entry.player.name === name) continue;
      outbound.push(...this.eventsToOutbound(entry.events, entry.player.name));
    }
    outbound.push(
      ...this.eventsToOutbound(
        sweep.perPlayer.find((e) => e.player.name === name)?.events ?? [],
        name,
      ),
      { to: name, payload: welcomeMessage(player, now, onlineCount, roster, chats) },
      ...(await this.roomBroadcast()),
    );

    await this.notifyRegistry('join', player.shipId);

    return {
      status: 200,
      body: { ok: true, state: selfState(player, now, onlineCount), token: player.token },
      ...(viaWebSocket ? { conn: { name, token: player.token, lastChat: 0 } } : {}),
      outbound,
    };
  }

  /* ============================ 各操作 ============================ */

  private async doChat(
    player: PlayerRecord,
    rawText: string,
    now: number,
  ): Promise<Outbound[]> {
    const text = sanitizeChat(rawText);
    if (!text) return [];
    const entry: ChatEntry = {
      kind: 'chat',
      id: player.id,
      name: player.name,
      text,
      ts: now,
    };
    await this.appendChat(entry);
    player.lastSeenAt = now;
    await this.savePlayer(player);
    return [{ all: { type: 'chat', ...entry } }];
  }

  private async doCultivate(
    conn: Connection,
    player: PlayerRecord,
    active: boolean,
    now: number,
  ): Promise<Outbound[]> {
    const settled = settle(player, now, this.rng);
    player.cultivating = active;
    player.lastSeenAt = now;
    await this.savePlayer(player);
    return [
      ...this.eventsToOutbound(settled.events, conn.name),
      ...this.stateOutbound(player, now, conn.name),
      {
        to: conn.name,
        payload: {
          type: 'notify',
          text: active ? '已进入海神湖修炼，每 2 秒结算一次。' : '已停止修炼。',
          kind: 'info',
        },
      },
      ...(await this.roomBroadcast()),
    ];
  }

  private async doAcceptMission(
    conn: Connection,
    player: PlayerRecord,
    missionId: string,
    now: number,
  ): Promise<Outbound[]> {
    const mission = findMission(missionId);
    if (!mission) return [];
    const settled = settle(player, now, this.rng);
    const gate = checkMissionGate(player, mission);
    if (!gate.ok) {
      return [
        ...this.eventsToOutbound(settled.events, conn.name),
        { to: conn.name, payload: { type: 'error', text: gate.text } },
      ];
    }
    player.activeMission = makeActiveMission(mission, now);
    player.lastSeenAt = now;
    await this.savePlayer(player);
    return [
      ...this.eventsToOutbound(settled.events, conn.name),
      ...this.stateOutbound(player, now, conn.name),
      {
        to: conn.name,
        payload: {
          type: 'notify',
          text: `已接下「${mission.name}」，${mission.seconds} 秒后完成。`,
          kind: 'success',
        },
      },
      ...(await this.roomBroadcast(`【接受委托】${player.name} 前往「${mission.category}」。`)),
    ];
  }

  private async doClaimMission(
    conn: Connection,
    player: PlayerRecord,
    now: number,
  ): Promise<Outbound[]> {
    const settled = settle(player, now, this.rng);
    const active = player.activeMission;
    if (!active || !active.done) {
      return [
        ...this.eventsToOutbound(settled.events, conn.name),
        { to: conn.name, payload: { type: 'error', text: '委托尚未完成。' } },
      ];
    }
    const mission = findMission(active.id);
    if (!mission) {
      player.activeMission = null;
      await this.savePlayer(player);
      return this.eventsToOutbound(settled.events, conn.name);
    }
    const result = claimMission(player, mission, this.rng, newId(this.rng, 'bone'));
    player.lastSeenAt = now;
    await this.savePlayer(player);
    return [
      ...this.eventsToOutbound(settled.events, conn.name),
      ...this.stateOutbound(player, now, conn.name),
      {
        to: conn.name,
        payload: { type: 'notify', text: `委托完成：${result.lootText}。`, kind: 'success' },
      },
      ...(await this.roomBroadcast(`【领取奖励】${player.name} 完成「${mission.name}」。`)),
    ];
  }

  private async doCalm(
    conn: Connection,
    player: PlayerRecord,
    targetId: string,
    now: number,
  ): Promise<Outbound[]> {
    const all = await this.loadAllPlayers();
    const target = all.find((p) => p.id === targetId) ?? null;
    if (!target || !this.onlineNames().has(target.name)) {
      return [{ to: conn.name, payload: { type: 'error', text: '对方不在舰上。' } }];
    }
    if (target.id === player.id) {
      return [{ to: conn.name, payload: { type: 'error', text: '无法为自己梳理血脉。' } }];
    }

    const targetSettled = settle(target, now, this.rng);
    const healerSettled = settle(player, now, this.rng);
    const events = [...targetSettled.events, ...healerSettled.events];
    const result = calmBlood(player, target, now);
    if (!result.ok) {
      return [
        ...this.eventsToOutbound(events, conn.name),
        { to: conn.name, payload: { type: 'error', text: result.text } },
      ];
    }
    player.lastSeenAt = now;
    await Promise.all([this.savePlayer(target), this.savePlayer(player)]);

    return [
      ...this.eventsToOutbound(events, conn.name),
      ...this.stateOutbound(target, now, target.name),
      {
        to: target.name,
        payload: {
          type: 'notify',
          text: `${player.name} 以龙神本源为你梳理血脉，躁动平息，获得 25 秒共鸣（修炼收益 +25%）。`,
          kind: 'success',
        },
      },
      {
        to: conn.name,
        payload: {
          type: 'notify',
          text: `你安抚了 ${target.name} 的血脉躁动，双方进入 25 秒共鸣状态。`,
          kind: 'success',
        },
      },
      ...(await this.roomBroadcast(
        `【血脉安抚】${player.name} 为 ${target.name} 平复了躁动，两脉暂归平衡。`,
      )),
    ];
  }

  private async doToggleBone(
    conn: Connection,
    player: PlayerRecord,
    boneId: string,
    now: number,
  ): Promise<Outbound[]> {
    const settled = settle(player, now, this.rng);
    const result = toggleBone(player, boneId);
    if (!result.ok) {
      return [
        ...this.eventsToOutbound(settled.events, conn.name),
        ...errorOutbound(conn, result.text),
      ];
    }
    player.lastSeenAt = now;
    await this.savePlayer(player);
    return [
      ...this.eventsToOutbound(settled.events, conn.name),
      ...this.stateOutbound(player, now, conn.name),
      { to: conn.name, payload: { type: 'notify', text: result.text, kind: result.level } },
    ];
  }

  private async doForge(
    conn: Connection,
    player: PlayerRecord,
    now: number,
  ): Promise<Outbound[]> {
    const settled = settle(player, now, this.rng);
    const result = forgeBone(player, this.rng, newId(this.rng, 'bone'));
    if (!result.ok) {
      return [
        ...this.eventsToOutbound(settled.events, conn.name),
        { to: conn.name, payload: { type: 'error', text: result.text } },
      ];
    }
    player.lastSeenAt = now;
    await this.savePlayer(player);
    return [
      ...this.eventsToOutbound(settled.events, conn.name),
      ...this.stateOutbound(player, now, conn.name),
      { to: conn.name, payload: { type: 'notify', text: result.text, kind: result.level } },
    ];
  }

  private async doFeed(
    conn: Connection,
    player: PlayerRecord,
    now: number,
  ): Promise<Outbound[]> {
    const settled = settle(player, now, this.rng);
    const events: GameEvent[] = [...settled.events];
    const result = feedSpirit(player, events);
    if (!result.ok) {
      return [
        ...this.eventsToOutbound(events, conn.name),
        ...errorOutbound(conn, result.text),
      ];
    }
    player.lastSeenAt = now;
    await this.savePlayer(player);
    return [
      ...this.eventsToOutbound(events, conn.name),
      ...this.stateOutbound(player, now, conn.name),
      { to: conn.name, payload: { type: 'notify', text: result.text, kind: result.level } },
    ];
  }

  private async doLeave(conn: Connection, player: PlayerRecord): Promise<Outbound[]> {
    await this.ctx.storage.delete(playerKey(player.name));
    for (const ws of this.ctx.getWebSockets()) {
      if (this.connectionOf(ws)?.name === player.name) {
        ws.serializeAttachment({ name: '', token: '', lastChat: 0 } satisfies Connection);
      }
    }
    const system = await this.recordSystem(`【离舰】${player.name} 离开了星舰。`);
    await this.notifyRegistry('leave', player.shipId);
    void conn;
    return [{ all: system }, ...(await this.roomBroadcast())];
  }

  private async doSync(
    conn: Connection,
    player: PlayerRecord,
    now: number,
  ): Promise<Outbound[]> {
    const settled = settle(player, now, this.rng);
    player.lastSeenAt = now;
    await this.savePlayer(player);
    return [
      ...this.eventsToOutbound(settled.events, conn.name),
      ...this.stateOutbound(player, now, conn.name),
    ];
  }

  /* ============================ 存储 ============================ */

  private async loadPlayer(name: string): Promise<PlayerRecord | null> {
    const raw = await this.ctx.storage.get<unknown>(playerKey(name));
    const parsed = PlayerRecordSchema.safeParse(raw);
    if (!parsed.success && raw !== undefined && raw !== null) {
      logger.error('玩家记录解析失败，按不存在处理 {name}', { name });
    }
    return parsed.success ? parsed.data : null;
  }

  private async loadAllPlayers(): Promise<PlayerRecord[]> {
    const map = await this.ctx.storage.list<unknown>({ prefix: 'player:' });
    const players: PlayerRecord[] = [];
    for (const [key, raw] of map) {
      const parsed = PlayerRecordSchema.safeParse(raw);
      if (parsed.success) players.push(parsed.data);
      else logger.error('玩家记录解析失败，已跳过 {key}', { key });
    }
    return players;
  }

  private async savePlayer(p: PlayerRecord): Promise<void> {
    await this.ctx.storage.put(playerKey(p.name), p);
  }

  private async loadChats(): Promise<ChatEntry[]> {
    const raw = await this.ctx.storage.get<unknown>(CHAT_KEY);
    if (!Array.isArray(raw)) return [];
    const chats: ChatEntry[] = [];
    for (const item of raw) {
      const parsed = ChatEntrySchema.safeParse(item);
      if (parsed.success) chats.push(parsed.data);
    }
    return chats;
  }

  private async appendChat(entry: ChatEntry): Promise<void> {
    const chats = await this.loadChats();
    chats.push(entry);
    while (chats.length > CHAT_LIMIT) chats.shift();
    await this.ctx.storage.put(CHAT_KEY, chats);
  }

  /** 写入系统消息，并返回可直接广播的 payload。 */
  private async recordSystem(text: string): Promise<ServerMessage> {
    const ts = Date.now();
    await this.appendChat({ kind: 'system', text, ts });
    return { type: 'system', text, ts };
  }

  /* ============================ 广播 ============================ */

  /**
   * 把结算事件转成待发消息。
   * `notify` 必须定向发给本人；`system` 广播全舰。
   */
  private eventsToOutbound(events: readonly GameEvent[], to: string): Outbound[] {
    return events.map((event): Outbound =>
      event.kind === 'notify'
        ? { to, payload: { type: 'notify', text: event.text, kind: event.level } }
        : { all: { type: 'system', text: event.text, ts: Date.now() } },
    );
  }

  private stateOutbound(p: PlayerRecord, now: number, to: string): Outbound[] {
    const online = this.onlineNames();
    return [{ to, payload: { type: 'state', state: selfState(p, now, online.size) } }];
  }

  private async roomBroadcast(systemText?: string): Promise<Outbound[]> {
    const out: Outbound[] = [];
    if (systemText) out.push({ all: await this.recordSystem(systemText) });
    const now = Date.now();
    const all = await this.loadAllPlayers();
    const online = this.onlineNames();
    const roster = sortRoster(
      all.map((p) => rosterEntry(p, online.has(p.name), now)),
    );
    out.push({
      all: {
        type: 'room',
        roster,
        onlineCount: roster.filter((r) => r.online).length,
      },
    });
    return out;
  }

  private flush(outbound: readonly Outbound[]): void {
    for (const item of outbound) {
      if ('all' in item) this.broadcast(item.all);
      else if (item.to) this.sendTo(item.to, item.payload);
    }
  }

  private broadcast(payload: ServerMessage): void {
    const text = JSON.stringify(payload);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(text);
      } catch {
        logger.warning('广播失败：连接已失效，交给 close 处理');
      }
    }
  }

  private sendTo(name: string, payload: ServerMessage): void {
    const text = JSON.stringify(payload);
    for (const ws of this.ctx.getWebSockets()) {
      if (this.connectionOf(ws)?.name !== name) continue;
      try {
        ws.send(text);
      } catch {
        /* 忽略 */
      }
    }
  }

  private onlineNames(): Set<string> {
    const names = new Set<string>();
    for (const ws of this.ctx.getWebSockets()) {
      const conn = this.connectionOf(ws);
      if (conn) names.add(conn.name);
    }
    return names;
  }

  private connectionOf(ws: WebSocket): Connection | null {
    const parsed = ConnectionSchema.safeParse(ws.deserializeAttachment());
    if (!parsed.success || !parsed.data.name) return null;
    return parsed.data;
  }

  private async notifyRegistry(op: 'join' | 'leave', shipId: string): Promise<void> {
    try {
      const stub = this.env.REGISTRY.get(this.env.REGISTRY.idFromName('global'));
      await stub.fetch(`https://registry.internal/${op}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ shipId }),
      });
    } catch (error) {
      // 计数失败不影响游戏，但需要能定位
      logger.warning('Registry 计数失败 {op} {shipId}：{error}', { op, shipId, error });
    }
  }

  /* ============================ 串行队列 ============================ */

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn, fn);
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }
}

function welcomeMessage(
  player: PlayerRecord,
  now: number,
  onlineCount: number,
  roster: RosterEntry[],
  chats: readonly ChatEntry[],
): ServerMessage {
  const message: WelcomeMessage = {
    type: 'welcome',
    state: selfState(player, now, onlineCount),
    roster,
    onlineCount,
    chats: chats.slice(-ROOM_CHAT_HISTORY),
    missions: MISSIONS.map((mission) => ({ ...mission })),
    ranks: {
      soul: SOUL_RANKS.map((r) => r.name),
      spirit: SPIRIT_RANKS.map((r) => r.name),
    },
    token: player.token,
  };
  return message;
}

/** 仅当有文案时生成一条定向错误消息。 */
function errorOutbound(conn: Connection, text: string): Outbound[] {
  return text ? [{ to: conn.name, payload: { type: 'error', text } }] : [];
}

/* ============================ 输入清洗 ============================ */

// oxlint-disable-next-line no-control-regex -- 清洗控制字符是刻意行为
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/g;

export function sanitizeName(raw: string): string {
  return String(raw)
    .trim()
    .replace(CONTROL_CHARS, '')
    .slice(0, 12);
}

export function sanitizeShipId(raw: string): string {
  return String(raw)
    .trim()
    .replace(/[^\w一-龥-]/g, '')
    .slice(0, 12)
    .toUpperCase();
}

function sanitizeChat(raw: string): string {
  return String(raw)
    .trim()
    .replace(CONTROL_CHARS, '')
    .slice(0, 120);
}

function isBloodline(value: string | undefined): value is BloodlineKey {
  return value === 'gold' || value === 'silver' || value === 'balance';
}

