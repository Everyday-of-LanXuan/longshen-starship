/**
 * Worker 入口：只处理 /ws 与 /api/*，其余请求交给静态资源（public/）。
 */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/healthz') {
      return Response.json({ ok: true, rooms: 0, players: 0 });
    }

    if (url.pathname === '/ws') {
      return new Response('WebSocket endpoint not ready', { status: 501 });
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;

export interface Env {
  ASSETS: Fetcher;
  SHIP: DurableObjectNamespace;
  REGISTRY: DurableObjectNamespace;
}

// 占位导出，保证 wrangler 能解析 DO 类；阶段 3 起由 src/ship.ts 与 src/registry.ts 提供实现。
export { Ship } from './ship.ts';
export { Registry } from './registry.ts';
