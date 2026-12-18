/**
 * 前端运行时消息守卫。
 *
 * 浏览器边界：WebSocket 帧与 localStorage 都是外部输入，必须先校验再用。
 * `index.ts` 里的 `ServerMessageSchema` 由 esbuild 打包进 `public/js`，
 * 因此页面无需额外加载 zod 模块。
 */

import {
  SavedIdentitySchema,
  ServerMessageSchema,
  type SavedIdentity,
  type ServerMessage,
} from '../contract.ts';

/** 校验一条服务端消息；畸形帧返回 null，不抛异常。 */
export function parseServerMessage(value: unknown): ServerMessage | null {
  const parsed = ServerMessageSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** 校验本地存档；缺失或损坏一律返回 null。 */
export function parseSavedIdentity(value: unknown): SavedIdentity | null {
  const parsed = SavedIdentitySchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
