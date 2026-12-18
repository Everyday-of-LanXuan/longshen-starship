# 开发文档

面向要改这个项目的开发者。玩法背景见 [README](../README.md)，本文只讲工程。
配图：[架构图](architecture.html)（部署结构与惰性回放时序，可直接导出 PNG / PDF）。

## 1. 整体结构

```
浏览器 ──HTTP──> Worker ──> Assets（public/）
      ──WS────> Worker ──> Ship DO（每艘星舰一个）
                        └─> Registry DO（全局计数，仅 /healthz）
```

- **Worker 只是路由器**（`src/server/worker.ts`），不存任何状态。
- **Ship DO** 是唯一的状态所有者：玩家记录、聊天记录、在线连接都在里面。
- **Registry DO** 只维护「星舰 → 在线人数」，供 `/healthz` 使用。

### 请求分流

`wrangler.jsonc` 里 `assets.run_worker_first = ["/ws", "/api/*"]`：
只有这两类路径会进 Worker，其余（`/`、`/styles.css`、`/js/*`）由 Assets 直接返回。

| 路径 | 处理者 | 说明 |
|---|---|---|
| `/` | Assets | `public/index.html` |
| `/styles.css`、`/js/*` | Assets | 静态资源 |
| `/ws?ship=XXX` | Worker → Ship DO | 必须带 `ship`，否则 400 |
| `POST /api/join?ship=XXX` | Worker → Ship DO | 无连接时用于加入（调试用） |
| `GET /api/state?ship=&name=&token=` | Worker → Ship DO | 调试用，需 token |
| `GET /api/healthz` | Worker → Registry DO | `{ok, rooms, players}` |

## 2. 核心设计：惰性回放

原版是 `setInterval(2000)` 主循环。Workers 里没有常驻定时器，且定时器会让 DO 无法休眠、烧光免费额度。
所以改成**事件驱动 + 按需补算**。

每个玩家记录里有两个时间戳：

| 字段 | 含义 |
|---|---|
| `lastTickAt` | 上次结算到的**整 2 秒步边界** |
| `lastSeenAt` | 最后一次登舰 / 操作 / 断开的时刻（只用于陈旧清理） |

任何触碰玩家的操作，先调 `settle(p, now, rng)`（`src/server/game.ts`）：

```
while (now - lastTickAt >= 2000) {
  lastTickAt += 2000
  如果 cultivating: cultivateTick(dt = 2)
  checkMission()
}
```

### 为什么必须按整步回放，而不是一次算总账

`addSoulExp` 升级时执行 `exp = 0`，**溢出部分直接丢弃**。这让升级是非线性的：

- 一次给 5000 经验 → 只升 1 级，剩 0
- 分 50 次给 100 → 能连升好几级

如果按 `dt = now - lastTickAt` 一次性结算，挂机 10 分钟回来只会升 1 级，与原版行为不符。
按 2 秒整步回放才能逐帧复刻原版。**这是本项目最重要的一条约束，改之前先看 `test/game.test.ts`。**

### 余数处理

不足一步的部分（`elapsed % 2000`）**不结算，也不丢弃**：`lastTickAt` 停在步边界，
下次事件接着算。这样既不会累积漂移，也不会少算。

### 离线补算上限

单次 `settle` 最多回放 `MAX_STEPS = 43200` 步（24 小时）。超出部分直接跳过并提示玩家，
防止一次消息打爆 CPU 时间。

### 上线时结算全舰

`doJoin` 会读全舰玩家、对**所有正在挂机的玩家**跑一次 `settleAll`，只回写发生变化的记录。
效果是任何人上线后，全舰进度都刷新到同一时刻。

## 3. 存储布局

SQLite-backed DO，用 KV 风格 API（`storage.get/put/list`）。

| key | 值 | 说明 |
|---|---|---|
| `player:<name>` | `PlayerRecord` JSON | 每个玩家一条，`name` 唯一 |
| `chat:log` | `ChatEntry[]` | 最近 100 条聊天 / 系统消息 |
| `counters`（Registry） | `{shipId: count}` | 在线人数 |

写入策略：一条消息通常 1 读 1 写；只有系统消息才写 `chat:log`。
未发生状态变化的玩家不会被回写（避免 join 时的写放大）。

### 并发

DO 是单线程，但 `await storage` 会让出执行，同一玩家的两条消息可能交错成读-改-写竞态。
所以 `Ship` 里所有处理都走一条串行队列：

```ts
this.enqueue(() => this.dispatch(...))
```

新增 handler 时**务必**通过 `enqueue` 进入，否则会有丢更新的风险。

## 4. WebSocket 与休眠

- 用 `ctx.acceptWebSocket(ws)`（休眠 API），不用 `ws.accept()`。后者会让 DO 在整个连接期间计费。
- 连接身份存在 **attachment** 上（`{name, token, lastChat}`），不放实例字段——
  休眠唤醒时实例字段会被重置，attachment 会保留。
- 消息由 `webSocketMessage` / `webSocketClose` / `webSocketError` 三个类方法处理。
- 广播遍历 `ctx.getWebSockets()`，按 attachment 里的 `name` 定向或全发。
- `webSocketClose` 里对端 Close 帧要回执；`1006`（异常断开）没有帧可回。
- 断开**不停止挂机**：保留 `cultivating`，下次按 `lastTickAt` 补算。

### 不要引入的东西

| 禁止 | 原因 |
|---|---|
| `setInterval` / `setTimeout` 做状态推进 | DO 无法休眠，额度直接爆 |
| alarm | 本项目不需要主动推送，每条 alarm 计一次请求 |
| 把玩家对象缓存在实例字段 | 休眠唤醒后是脏数据 |
| 在 `constructor` 里做重活 | 每次唤醒都会重跑 |

## 5. 消息协议

全部结构定义在 `src/contract.ts`：zod schema 是唯一真相，类型由 `z.infer` 派生。
前端用 `src/client/guards.ts` 的 `parseServerMessage()` 做运行时校验。

### 客户端 → 服务端

| type | 字段 | 说明 |
|---|---|---|
| `join` | `name, shipId, bloodline?, token?` | 登舰 / 重连 |
| `chat` | `text` | 800ms 节流 |
| `cultivate` | `active` | 开始 / 停止挂机 |
| `acceptMission` | `missionId` | 接委托 |
| `claimMission` | — | 领奖 |
| `calm` | `targetId` | 安抚同舰玩家 |
| `toggleBone` | `boneId` | 融合 / 卸下魂骨 |
| `forgeBone` / `feedSpirit` | — | 锻造 / 喂养 |
| `leave` | — | 离舰（删除记录） |
| `sync` | — | 切回标签页时对账 |
| `ping` | — | 心跳（客户端目前不发） |

### 服务端 → 客户端

`hello`、`welcome`、`state`、`room`、`chat`、`system`、`notify`、`error`、`pong`。

**新增消息类型的步骤：**

1. `src/contract.ts`：入站消息加进 `InboundMessageSchema`（`z.strictObject`），出站消息加进
   `ServerMessageSchema`。类型随 `z.infer` 自动产生，不要再手写 interface。
2. `src/server/ship.ts` 的 `dispatch` 里加分支，写好纯逻辑到 `src/server/game.ts`，handler 只负责读写与广播。
3. 前端 `src/client/events.ts` 里发消息，`src/client/messages.ts` 里处理回包；
   入站校验自动由 `guards.ts` 的 `parseServerMessage()` 覆盖。

## 6. 前后端共享的类型

`src/contract.ts` 是唯一契约，zod schema 与派生类型都在这里，Worker 与浏览器共用：

- Worker：`src/server/view.ts` 的返回值直接标注为契约类型（`SelfState` / `RosterEntry`）。
- 浏览器：`src/client/*.ts` 用 `import type` 引用类型；`src/client/guards.ts` 运行时 import
  `ServerMessageSchema`，由 esbuild 打进前端包。

边界规则：

- 入站消息、HTTP body、DO attachment、`localStorage` 用 `z.strictObject` + `safeParse`。
- 持久化记录（`PlayerRecord` / `ChatEntry`）用 `z.object`：旧档多余字段被剥离，不判无效。
- 前端**不手写**任何协议类型；新增字段先改 `contract.ts`。

## 7. 前端构建

用 esbuild 打成一个原生 ESM 文件，浏览器直接加载、无需额外运行时：

```bash
pnpm build:client   # scripts/build-client.mjs → public/js/client/main.js
```

- 入口是 `src/client/main.ts`，`bundle: true`，zod 契约与守卫一并打进产物
  （约 790 KB，gzip 约 130 KB）。
- 产物 `public/js/` **不入库**，`wrangler dev` 与 `deploy` 会通过 `build.command` 自动执行。
- HTML 里只有一行 `<script type="module" src="/js/client/main.js">`。
- 类型检查由 `tsconfig.client.json` 负责（`noEmit`），与打包解耦。

### 三套 tsconfig

| 文件 | 覆盖 | 类型来源 |
|---|---|---|
| `tsconfig.json` | `src/server/**` + `src/contract.ts` | `@cloudflare/workers-types` |
| `tsconfig.client.json` | `src/client/**` + `src/contract.ts` | DOM |
| `test/tsconfig.json` | `test/**` + `src/contract.ts` + 纯逻辑 | Node |

三者必须分开：Workers 类型与 DOM 类型、Node 类型存在全局声明冲突。
三份配置都开启同一组严格项（`strict`、`noUncheckedIndexedAccess`、`exactOptionalPropertyTypes`、
`noImplicitOverride`、`noFallthroughCasesInSwitch`、`noUnused*`、`erasableSyntaxOnly`），
且不设 `skipLibCheck`。`pnpm typecheck` 会把三套都跑一遍。

## 8. 测试

### 数值对账（`test/game.test.ts`）

用固定种子的 LCG 随机源，把「惰性回放」与「原文照抄的 tick 循环」逐帧对比。
覆盖：升级溢出、连升多级、躁动降益、委托幂等、余数不丢、24 小时封顶。

```bash
pnpm test
```

新增玩法逻辑时，**先在这里加一条测试**，再改实现。

### 静态检查

`pnpm lint` 用 oxlint，规则见 `.oxlintrc.json`：禁 `any`、非空断言、`console`、`@ts-ignore`
（`@ts-expect-error` 必须带说明），并禁止前端 import 服务端运行时代码 / zod / LogTape。
`pnpm check` = typecheck + lint + test。

### 端到端（`test/e2e.mjs`）

真 WebSocket 双客户端，验证：登舰、在线同步、聊天、token 抢名、同名在线、修炼增长、安抚、`/healthz`。

```bash
pnpm dev   # 另开一个终端
node test/e2e.mjs http://127.0.0.1:8787
```

## 9. 常见任务

### 调整数值

改 `src/server/game-data.ts`（等级表、委托表、魂骨概率、消耗常量）。
**不要**把数值散落到 `game.ts` 或 `ship.ts` 里。

### 新增委托

在 `MISSIONS` 里加一条，`category` 用现有三类之一（前端按 category 分栏）。
如需新场景，前端 `src/client/render.ts` 的 `renderMissions` 里加进 `categories` 数组。

### 新增面板

1. `public/index.html` 加 `<section class="panel" id="panel-xxx">` 和对应 tab 按钮。
2. `src/client/state.ts` 的 `Tab` 联合类型加 `'xxx'`。
3. `src/client/render.ts` 写 `renderXxx()`，并在 `switchTab` / `renderAll` 里挂上。
4. `public/styles.css` 加样式。

## 10. CI 与部署

### 工作流

| 文件 | 触发 | 做什么 |
|---|---|---|
| `.github/workflows/ci.yml` | PR 到 `main` | typecheck → build:client → lint → test → `wrangler deploy --dry-run` |
| `.github/workflows/deploy.yml` | push 到 `main` | typecheck → test → `wrangler deploy` |

PR 只验证，**不部署**；只有合并进 `main` 才会真正发布。这样分支上的实验不会污染线上。

### 分支保护（已配置在 `main` ruleset）

- 必须通过 PR 合并，不能直推
- 必须通过检查 **「构建 + 类型检查 + 单测」**
- `strict_required_status_checks_policy = true`：分支落后 main 时要求先同步再验证
- 只允许 squash 合并，保留线性历史
- 启用了 merge queue（`ALLGREEN`）

### 首次部署需要做的

1. 在 Cloudflare 后台创建 API Token，权限至少包含 `Workers Scripts:Edit`。
2. 在 GitHub 仓库 `Settings → Secrets and variables → Actions` 添加：
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
3. 合并到 `main` 后，Deploy 工作流会自动执行。

### 想手动跑 CI

`Actions → CI → Run workflow`（`workflow_dispatch` 已开启）。

## 11. 排查

| 现象 | 排查方向 |
|---|---|
| `pnpm test` 报 `Cannot find module .../test` | 用了 Node 24；必须是 Node 26 |
| 页面空白、顶栏一直「连接中」 | 前端没编译，跑 `pnpm build:client`；或看浏览器控制台 |
| `/js/client/main.js` 返回 500 | 同上，产物缺失 |
| WS 连上但收不到 `welcome` | `shipId` 未通过校验（只能是汉字/字母/数字/下划线/短横线，≤12 字符） |
| 进度不涨 | 检查 `cultivating` 是否为 true，以及 DO 的 `player:` 记录是否存在 |
