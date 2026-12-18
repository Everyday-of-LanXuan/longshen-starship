/**
 * 入口：路由 + 日志初始化。业务规则不写在这里。
 */
import type { ShipEnv } from './ship.ts';
import { Ship } from './ship.ts';
import { appLogger, configureLogging } from './log.ts';

export { Ship };

type Env = ShipEnv & { ASSETS: Fetcher };

let initialized = false;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (!initialized) {
      configureLogging();
      initialized = true;
    }
    const logger = appLogger('worker');
    const url = new URL(request.url);

    if (url.pathname === '/ws') {
      const shipId = (url.searchParams.get('ship') ?? '01').slice(0, 16) || '01';
      const stub = env.SHIPS.get(env.SHIPS.idFromName(shipId));
      logger.info('WebSocket 转发到星舰 {ship}', { ship: shipId });
      return stub.fetch(request);
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
