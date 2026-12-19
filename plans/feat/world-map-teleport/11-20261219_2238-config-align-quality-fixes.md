# 11 · 配置对齐 main + 代码质量修复

- 分支：`feat/world-map-teleport`
- 日期：2026-12-19
- 用户要求：配置 / 构建 / Cloudflare 以 main 为主；检查新分支代码质量并逐项修复，每修一项提交一次 commit。

## 一、配置对齐 main（commit `3fe927b`）

- 恢复 main 的 `wrangler.jsonc`（替换 `wrangler.toml`）：`SHIP` + `REGISTRY` 双 DO 绑定、
  `assets.run_worker_first: ["/ws", "/api/*"]`、`build.command`、`routes` 自定义域名 `longshen-starship.dudu7615.top`。
- 恢复 `src/server/worker.ts`：`/ws` 走 `sanitizeShipId` 校验（非法/缺失 400，非 Upgrade 426）、
  `/api/healthz`（转发 Registry）、其余 `/api/*` 转发 Ship DO；恢复 `src/server/registry.ts`。
- `src/server/ship.ts` 补回导出 `sanitizeShipId`，Upgrade 校验改为大小写不敏感。
- 对齐 main：`tsconfig.json`、`tsconfig.client.json`、`test/tsconfig.json`（删 `tsconfig.test.json`）、
  `scripts/build-client.mjs`、`.github/workflows/ci.yml`、`package.json` scripts 与依赖版本、`pnpm-lock.yaml`。
- 保留分支内容：版本号 `2.3.0`、`public/_headers`（安全响应头）、`docs/characters.md` 等。
- 文档同步：`CLAUDE.md`（分层表加回 registry）、`README.md`（wrangler.jsonc 说明）、`docs/development.md`（入口 + Registry、排查）。

## 二、代码质量修复（逐项 commit）

| 严重度 | 问题 | 修复 | commit |
|---|---|---|---|
| 高 | `settle()` 无离线回放上限，久未登录玩家一次交互跑百万步；未修炼也逐秒空转 | `game-data.ts` 新增 `MAX_OFFLINE_MS` / `MAX_OFFLINE_STEPS`（24h）；`settle()` 有界循环，`!cultivating` 只推进锚点；补 2 条单测 | `848b48a` |
| 高 | 服务端 `move()` 只校验落点，客户端可一步瞬移 | `MOVE_MAX_STEPS` 限制单步格距 ≤1，NaN/越界/阻挡不动；补单测，e2e 改逐格移动 | `686292a` |
| 高 | 使用 `server.accept()` + 实例 `sessions` Map，DO 休眠唤醒后丢连接与广播 | 改用 Hibernation API：`acceptWebSocket` / `getWebSockets`，`webSocketMessage/Close/Error` 经串行 `enqueue`；在线判断读 attachment；断线不再强制停挂机；同账号多连接按剩余连接判断离线 | `56a6f5a` |
| 高 | Worker 的 `/api/*` 与 Registry 计数未接通 | login / 最后连接断开通知 Registry `/join`、`/leave`；Ship 支持 `GET /api/state?name=&token=`（串行队列 + token 校验）；DO storage 记录所属 shipId | `695311d` |
| 高 | 坏档被当新档覆盖（清档）；缺 30 天陈旧清理与 `storedPlayers` 上限 | `loadRecord` 坏档抛 `CorruptRecordError` 拒绝登录/操作；其它坏档归档 `corrupt:` 前缀；登录时清理 >30 天未登录并淘汰最久未登录者；login 复用调用方 rng | `84e4aa1` |
| 中 | 无消息大小上限、登录无频率限制 | WS 帧 > `LIMITS.maxMessageBytes`(8192) 丢弃；attachment 记录登录失败次数，每分钟 > `loginAttemptsPerMinute`(10) 返回 `RATE_LIMITED`；前端 `RATE_LIMITED` 不清凭据 | `8c611ce` |
| 低 | 前端 `send(payload: unknown)`；`onTeleport` 重复校验 region | 前端 `send(payload: ClientMessage)`；移除冗余 `RegionKeySchema.safeParse` | `d3b21ac` |
| 低 | `src/server/log.ts` 带 UTF-8 BOM | 去除 BOM | `4c2aa7f` |
| 中 | 前端硬编码 `/ws?ship=01` 与 README「输入星舰编号」不符 | 读取页面 `?ship=` 参数（缺省 01）；README 同步说明 | `70af6b5` |

## 三、验证

- `pnpm typecheck`（三套 tsconfig）、`pnpm lint`、`pnpm test`（37 项）全绿。
- `pnpm build:client` 成功。
- `pnpm dev` + `node test/e2e.mjs http://127.0.0.1:8787` 全流程通过；`/api/healthz` 实测在线连接数 47→48→47。

## 四、遗留 / 待确认

- **Cloudflare migration tag**：main 的 `wrangler.jsonc` 只有 `tag: "v1"`（当时仅 `Ship`），
  现在同 tag 新增 `Registry`。若线上曾以 tag v1 部署过，需要改为 `tag: "v2", new_sqlite_classes: ["Registry"]`。
  本次按「以 main 为主」保留原样，待确认线上状态后调整。
- 移动时每次 `move` 仍会 `loadAll()` + `broadcastRoster()`（写/读放大），可后续优化为增量 roster 广播。
