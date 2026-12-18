import { appLogger, configureLogging } from './log.ts';
import { Registry } from './registry.ts';
import { sanitizeShipId, Ship } from './ship.ts';

configureLogging();

const logger = appLogger('worker');

export interface Env {
  ASSETS: Fetcher;
  // 不带类型参数：Ship / Registry 是 fetch 风格的 DO，不是 RPC 品牌类
  SHIP: DurableObjectNamespace;
  REGISTRY: DurableObjectNamespace;
}

const SHIP_PARAM = 'ship';

/** 从查询串取星舰编号；非法或缺失返回 null。 */
function shipIdFrom(url: URL): string | null {
  const raw = url.searchParams.get(SHIP_PARAM);
  if (!raw) return null;
  const id = sanitizeShipId(raw);
  return id || null;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/ws') {
      const shipId = shipIdFrom(url);
      if (!shipId) {
        logger.debug('拒绝 /ws：缺少或非法的星舰编号');
        return new Response('缺少星舰编号', { status: 400 });
      }
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return new Response('需要 WebSocket 升级', { status: 426 });
      }
      const stub = env.SHIP.get(env.SHIP.idFromName(shipId));
      return stub.fetch(request);
    }

    if (url.pathname.startsWith('/api/')) {
      if (url.pathname === '/api/healthz') {
        const stub = env.REGISTRY.get(env.REGISTRY.idFromName('global'));
        const res = await stub.fetch('https://registry.internal/healthz');
        return new Response(res.body, {
          status: res.status,
          headers: { 'content-type': 'application/json; charset=utf-8' },
        });
      }
      const shipId = shipIdFrom(url);
      if (!shipId) return Response.json({ ok: false, error: '缺少星舰编号' }, { status: 400 });
      const stub = env.SHIP.get(env.SHIP.idFromName(shipId));
      return stub.fetch(request);
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;

export { Registry, Ship };
