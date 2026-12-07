import type { Env } from './worker.ts';

/**
 * 单艘星舰的房间状态。阶段 3 起承载玩家、聊天与惰性回放。
 */
export class Ship implements DurableObject {
  constructor(
    private readonly ctx: DurableObjectState,
    private readonly env: Env,
  ) {}

  async fetch(_request: Request): Promise<Response> {
    void this.ctx;
    void this.env;
    return new Response('Ship not ready', { status: 501 });
  }
}
