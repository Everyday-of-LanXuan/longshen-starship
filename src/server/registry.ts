import { z } from 'zod';

const ShipIdBodySchema = z.object({ shipId: z.string().max(64) });

/**
 * 全局计数对象。
 *
 * 房间分散在各个 Ship DO 里，Worker 无法遍历它们；
 * 这里只维护 { 星舰 → 在线人数 }，供 /healthz 使用。
 *
 * 计数必须落盘：DO 会被回收，内存里的 Map 撑不过一次休眠。
 */
export class Registry implements DurableObject {
  private readonly ctx: DurableObjectState;

  constructor(ctx: DurableObjectState) {
    this.ctx = ctx;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/join' || url.pathname === '/leave') {
      const body: unknown = await request.json().catch(() => null);
      const shipId = readShipId(body);
      if (shipId) {
        const counters = await this.load();
        const delta = url.pathname === '/join' ? 1 : -1;
        const next = (counters[shipId] ?? 0) + delta;
        if (next > 0) counters[shipId] = next;
        else delete counters[shipId];
        await this.ctx.storage.put('counters', counters);
      }
      return Response.json({ ok: true });
    }

    const counters = await this.load();
    let players = 0;
    for (const count of Object.values(counters)) players += count;
    return Response.json({ ok: true, rooms: Object.keys(counters).length, players });
  }

  private async load(): Promise<Record<string, number>> {
    const raw = await this.ctx.storage.get<unknown>('counters');
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw)) {
      if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
        out[key] = value;
      }
    }
    return out;
  }
}

function readShipId(body: unknown): string {
  const parsed = ShipIdBodySchema.safeParse(body);
  return parsed.success ? parsed.data.shipId : '';
}
