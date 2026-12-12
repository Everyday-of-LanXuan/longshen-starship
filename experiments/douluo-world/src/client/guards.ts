/**
 * 入站守卫：所有服务端消息先 safeParse，失败直接丢弃（不抛到顶层）。
 */
import type { ServerMessage } from '../contract.ts';
import { ServerMessageSchema } from '../contract.ts';

export function parseServerMessage(raw: unknown): ServerMessage | undefined {
  const parsed = ServerMessageSchema.safeParse(raw);
  return parsed.success ? parsed.data : undefined;
}
