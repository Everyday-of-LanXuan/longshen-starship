import type { Env } from './worker.ts';

export interface HealthSnapshot {
  ok: boolean;
  rooms: number;
  players: number;
}

/**
 * 全局计数对象：只为 /healthz 提供 rooms / players。
 * 房间本身分散在每个 Ship DO 里，Worker 无法自行遍历。
 */
export class Registry implements DurableObject {
  constructor(
    private readonly ctx: DurableObjectState,
    private readonly env: Env,
  ) {}

  async fetch(_request: Request): Promise<Response> {
    void this.ctx;
    void this.env;
    const snapshot: HealthSnapshot = { ok: true, rooms: 0, players: 0 };
    return Response.json(snapshot);
  }
}
