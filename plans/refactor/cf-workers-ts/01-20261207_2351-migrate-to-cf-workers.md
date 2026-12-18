# 龙神星舰：迁移到 Cloudflare Workers + Durable Objects（TypeScript）

## Context

现有实现是 Node.js + Express + ws 的单进程内存版：`server.js`（921 行游戏逻辑）跑一个
`setInterval(2000)` 主循环推进修炼并全量广播，状态全在进程内存，重启即清空。
目标是换成 Cloudflare Workers 运行时：静态页交给 Workers Assets，每艘星舰一个
Durable Object（DO），用 WebSocket Hibernation API 保持连接但不在空闲时计费。

**约束：这活是换运行时，不是重写游戏。** SOUL_RANKS / SPIRIT_RANKS / MISSIONS /
BONE_* 与所有收益公式逐字保留，任何数值差异都算失败。

已确认的决策：

| 决策 | 结论 |
|---|---|
| 原版处置 | **直接替换**：删 `server.js`，`index.html` 移入 `public/`，不保留 legacy 副本（git 历史 `127c1de` 即 baseline） |
| 类型 | `tsc --strict` + `noUncheckedIndexedAccess`；入站消息用 **zod** 校验 |
| 原版验收 | 只做静态检查，不在仓库内 `npm install` 原依赖 |
| grep 验收 | 只查 `src/` |
| 挂机刷新 | **只在事件时更新**，不做定时推送 |
| 关页面 | **继续挂机**（产品规则变更，见 §4），离线补算**封顶 24 小时** |
| 挂机结算时机 | **任何玩家上线时，结算该星舰全体玩家的挂机时长**；离开时写入最后在线时间 |
| 包管理器 / 运行时 | **pnpm**（全局已装 12.21.0，`packageManager` 字段锁定）+ **Node 26**（`.nvmrc` 锁 26.14.0） |
| 单测 | `node --test` + Node 26 原生 TS 类型剥离，零新增依赖 |
| 分支 | `refactor/cf-workers-ts`（从 `main` 切出，完成后走 PR） |

---

## 一、原计划需要修正的 5 处（已并入下文）

1. **「一次性按时间差结算」会改数值。** 原版 `server.js:428` 升级时 `p.soul.exp = 0`
   直接丢弃溢出，这是非线性的：一次大 dt 只升 1 级，逐步 tick 能连升数级。
   必须改成**固定 2000ms 步长回放**，余数不结算、留给下一次。
2. **「没有需要主动推送的需求」不成立。** 挂机修炼本身就是无人操作推进；若保 2 秒轮询，
   单舰常醒约 11,059 GB-s/天，而免费层是 13,000 GB-s/天，第二艘舰就爆。
   既然选择了「只在事件时更新」，DO 才能休眠，额度才安全。
3. **`/healthz` 的 rooms/players 在新架构里没有全局视角**（房间是分散的 DO）。
   需要一个很小的 Registry DO 维护计数（见 §3.4）。
4. **WebSocket 必须在 upgrade 时就带上 shipId** 才能 `idFromName` 路由到 DO。
   原版是「先连 `/ws` 再发 join」，前端连接时机必须调整（见 §5）。
5. **免费层额度红线**要更新：SQLite-backed DO 单对象存储 Free 为 **1 GB**（Paid 10 GB），
   不是 5 GB；`rows written` 100,000/天意味着每条消息约 2 次写 ≈ 5 万条消息/天。

---

## 二、目标结构

```
public/index.html          由原 index.html 移入；只改 JS 的连接/token 部分，CSS 与布局零改动
src/game-data.ts           SOUL_RANKS / SPIRIT_RANKS / MISSIONS / BONE_* 逐字搬运
src/game.ts                纯逻辑：settle / settleAll / cultivateStep / addSoulExp / addSpiritExp / 魂骨生成
                           —— 不 import 任何 Cloudflare 类型，rng 与 now 全部作参数注入
src/schema.ts              zod：入站消息判别联合 + PlayerRecord 等持久化结构
src/ship.ts                Ship extends DurableObject：storage、广播、各 handler
src/worker.ts              fetch 入口：/ws upgrade、/healthz、其余交给 ASSETS
src/registry.ts            Registry DO：仅维护 {rooms, players} 计数
test/game.test.ts          node --test：证明回放与原版 tick 循环逐帧一致
wrangler.jsonc             assets + DO 绑定 + migrations（new_sqlite_classes）
tsconfig.json              strict / noUncheckedIndexedAccess / bundler 解析
.nvmrc                     26.14.0
package.json               删 express、ws；devDeps: typescript@^7、wrangler、@cloudflare/workers-types；packageManager: pnpm@12.21.0
pnpm-lock.yaml             唯一 lockfile（删除/不生成 package-lock.json）
README.md                  线上地址、本地跑法、额度红线、版权声明
```

**工具链约定**：所有命令走 `pnpm`（`pnpm install` / `pnpm exec wrangler dev` / `pnpm exec tsc --noEmit` / `pnpm test`），
Node 版本由 `.nvmrc` + `engines.node: ">=26"` 锁定，根目录加 `.npmrc`（如 `engine-strict=true`）。

---

## 三、服务端设计

### 3.1 惰性回放（核心）

每个玩家存两个时间戳：

- `lastTickAt`：上次结算到的**步边界**（毫秒）
- `lastSeenAt`：最后一次上线/在线的时刻（离线补算与陈旧清理用）

任何触碰玩家的事件都先调用：

```ts
settle(p, now, rng): { p: PlayerRecord; events: NotifyEvent[] }
settleAll(players, now, rng): { changed: PlayerRecord[]; events: NotifyEvent[] }
```

- `TICK_MS = 2000`，`dt = 2`（秒），循环 `while (now - p.lastTickAt >= TICK_MS)`：
  按原版顺序执行 `cultivateTick` → `checkMission`，`p.lastTickAt += TICK_MS`。
- **余数不结算**：`lastTickAt` 停在步边界，下次接着算，避免 2 秒漂移。
- **离线封顶 24 小时**：单次 `settle` 的步数上限 `MAX_STEPS = 43200`；达到上限时把
  `lastTickAt` 直接推到 `now - ((now - lastTickAt) % TICK_MS)`，并推一条
  「离线过长，仅补算最近 24 小时」通知。
- `events` 收集所有 `notify` / `roomSystem` 文本，由 DO 层发送；`game.ts` 不碰 ws，
  只返回数据 —— 这是可测试性的关键。
- **`Math.random` 全部经注入的 `rng`**，`Date.now()` 经参数传入。

**上线时结算全舰**（本次新增决策）：`join` 处理流程为
1. 读 `player:<name>` 与该舰全部 `player:*`；
2. 对**所有 `cultivating === true` 的玩家**执行 `settleAll(..., now)`；
3. 只回写真正发生变化的记录（未修炼的玩家不产生写，避免写放大）；
4. 把上线者记为在线并广播。

效果：任一玩家上线后，全舰所有挂机进度都刷新到同一时刻，别人的经验条会随下一次广播一起前进。
开销：一次 join 约 N 读 + 变更者 1 写；N 为在册玩家数（陈旧记录在 §4 中清理）。

与 `server.js` 的对齐点（逐条核对）：

| 原版 | 新实现 |
|---|---|
| `server.js:893` `dt = clamp((now-lastTick)/1000, 0, 10)` | 固定步长 2 秒；`clamp` 不再需要 |
| `server.js:468-469` 收益公式 | 原样，`dt=2` 代入 |
| `server.js:485-489` 躁动判定 `chancePerSecond * dt` | 原样 |
| `server.js:428` 升级清空 exp | 原样（所以必须小步回放） |
| `server.js:420` 每 3 tick 广播 roster | 改为状态变更时广播（无 tick） |

### 3.2 存储布局（SQLite-backed，KV 风格 API）

| key | 内容 |
|---|---|
| `player:<name>` | 整个 `PlayerRecord`（zod 校验后 `put`） |
| `chat:log` | 最近 100 条聊天/系统消息 |
| `meta:createdAt` | 房间创建时间 |

- 每条入站消息：读 1 次 player、写 1 次 player（状态有变时）、系统消息才写 `chat:log`。
- **并发安全**：DO 是单线程但 `await storage` 会让出执行，同一玩家的两条消息可能交错。
  所有 handler 走一条 `this.queue = this.queue.then(...)` 串行链，杜绝读-改-写竞态。
- `constructor` 保持轻量（每次从休眠唤醒都会重跑），**不要把玩家对象缓存在实例字段**。

### 3.3 Hibernation

- `ctx.acceptWebSocket(ws, [name])`，attachment 只放 `{ name, token }`（上限 16 KB）。
- 实现 `webSocketMessage` / `webSocketClose` / `webSocketError` 类方法；广播遍历
  `ctx.getWebSockets()` 并按 tag 找目标。
- `webSocketClose` 里对端发来 Close 帧要 `ws.close(code, reason)` 回执；`1006` 属异常断开，不回。
- **离开时记录最后在线时间**：`webSocketClose` / `leave` 都写 `lastSeenAt = now`
  （1 次写；`leave` 额外删除玩家记录并通知 Registry）。
- 不加心跳：客户端从不发 ping（已 grep 确认），原版 `ws.ping()` 无对应物，连接保活交给边缘。
- 删除 `server.js:190` 的 `clients` Map、`server.js:867` 的 `removalTimer`。

### 3.4 Registry DO（为 `/healthz`）

`join` / `leave` 成功后向 `env.REGISTRY.idFromName('global')` 发一次 RPC：
`{op:'join'|'leave', shipId}`，内部维护 `Map<shipId, count>`，`/healthz` 读回
`{ok, rooms, players}`（与原版 `server.js:30-34` 的语义一致）。代价是每次登舰/离舰多 1 次请求。

### 3.5 鉴权

- 首次 join 用 `crypto.randomUUID()` 生成 token，随 `welcome` 下发，客户端存 localStorage。
- 重连带 token；同名但 token 不符一律拒绝。
- **老存档兼容**：若玩家记录存在但 token 为空，本次 join 直接绑定，不拒绝。

---

## 四、玩法规则的显式变更（需在 README 写明）

1. **关页面继续挂机**：原版 `server.js:861` 在 close 时置 `cultivating = false`；新版保留
   `cultivating`，玩家离线期间按 `lastTickAt` 回放收益，**单次补算封顶 24 小时**。
2. **不再 180 秒删档**：原版 `server.js:867-875` 超时移除玩家。新版保留记录以实现离线挂机，
   另加 `lastSeenAt`；超过 30 天未登录的记录在下次 sweep 时顺手清理（不引入定时任务）。

其余数值、概率、门槛、冷却全部不变。

---

## 五、前端改动（`public/index.html`）

只动 JS，不动 CSS/布局：

1. **连接时机**：`connect()` 改为 `connect(shipId)`，URL 为
   `/ws?ship=<encodeURIComponent(shipId)>`。首屏仅在 localStorage 有完整存档时自动连；
   表单提交后先连再 `join`（原版的「先连后登记」在新架构下无法路由到 DO）。
2. **join 携带 token**；`welcome` 里取回 token 存进 `state.saved`。
3. **删除 2 秒推送依赖**：`state` 只由 `welcome` / 事件 / `sync` 响应更新；
   切换回标签页（`visibilitychange`）发一次 `{type:'sync'}` 对账。
4. **顺手修复** `index.html:1364` 的重连 bug（`!state.joined` 导致断线重连不回舰）——
   新架构必须重连后重新 join，这个 bug 不修功能就是坏的。
5. 保留 `index.html:2162` 的每秒倒计时刷新（纯前端渲染，不产生请求）。

---

## 六、分阶段任务（每阶段一个 commit，Angular 规范）

**阶段 0 — 分支与工具链**
- 从 `main` 切 `refactor/cf-workers-ts`
- 加 `.nvmrc`、`tsconfig.json`、`wrangler.jsonc`、`.npmrc`、devDependencies（pnpm 安装）
- `index.html` → `public/index.html`；删 `server.js`、`package.json` 里的 express/ws 与 `start` 脚本
- commit: `refactor: 切换到 Workers + Durable Objects 工程骨架`

**阶段 1 — 数据与纯逻辑**
- `src/game-data.ts` 逐字搬迁；`src/game.ts` 抽 `settle` / `settleAll` 等纯函数
- `src/schema.ts` 定义 PlayerRecord 与入站消息 zod schema
- commit: `refactor(game): 抽出纯游戏逻辑与数据表`

**阶段 2 — 对账测试（先写测试再上 DO）**
- `test/game.test.ts`：固定 rng，对比「固定步长回放」与「逐帧 tick」结果，
  覆盖升级溢出、躁动触发、委托完成、24 小时封顶四类边界
- commit: `test(game): 锁定回放与原版 tick 的数值一致性`

**阶段 3 — DO + HTTP 打通**
- `src/ship.ts`：join（含全舰 sweep）/ state；`src/worker.ts`：`/healthz` + Assets
- 验收：`pnpm exec wrangler dev` 起得来，curl 能加入玩家并读回；重启 dev 后状态还在
- commit: `feat(ship): Durable Object 承载房间状态`

**阶段 4 — WebSocket + Hibernation**
- `/ws?ship=` upgrade 转发、`acceptWebSocket`、三个 handler、广播
- 消息协议沿用原版全部 type；新增 `sync`
- commit: `feat(ws): 用 Hibernation API 实现实时同步`

**阶段 5 — 惰性推进接入**
- 所有 handler 先 `settle`；`lastSeenAt` 写入；30 天陈旧记录清理
- commit: `feat(ship): 以惰性回放替代定时循环`

**阶段 6 — token 鉴权 + 前端联调**
- token 下发/校验、老存档兼容、前端连接时机与 `sync`
- commit: `feat(auth): 加入 token 防止抢名`

**阶段 7 — 部署与文档**
- `pnpm exec wrangler deploy`；README 补线上地址、额度红线、版权声明
- `package.json` version → `2.0.0`
- commit: `docs: 部署说明与额度红线`

> 各阶段完成后需要你批准才创建 PR，PR 标题：`V2.0.0 迁移到 Cloudflare Workers + Durable Objects`。

---

## 七、验证

**必须真跑的（本地，Node 26 + pnpm）**
1. `pnpm exec tsc --noEmit` 零错误。
2. `pnpm test`（`node --test`）全绿 —— 这是「数值没改」的硬证据。
3. `pnpm exec wrangler dev` 启动；`curl localhost:8787/` 返回页面；`curl /healthz` 返回 JSON。
4. 两个浏览器窗口同舰：互相看到在线列表、聊天、安抚、委托。
5. **全舰 sweep**：A 挂机 10 分钟，B 此时上线，A 的进度条应随 B 触发的那次广播一起前进；
   且 A 的数值与「A 一直在线」逐帧一致（误差仅最后一次不足 2 秒的余数）。
6. 离线补算：关掉 A 的页面 10 分钟后重开，补算量与在线一致；把系统时间/记录改到 48 小时前，
   只补 24 小时。
7. 关掉 `wrangler dev` 再起：进度仍在（证明 storage 生效）。
8. 同名 + 错 token 被拒；原客户端可正常重连。
9. 目录检查：`grep -r "setInterval" src/` 与 `grep -r "require(" src/` 均为空。

**只做静态检查、需在交付时声明的**
- 原版 `pnpm start` 不可运行（依赖已删），以 git 历史 `127c1de` 为 baseline 参考。

**无法本地验证、需部署后确认的**
- 真实休眠行为与 GB-s 消耗（看 CF 后台 DO 指标）。
- 免费层日限是否被触发（100k 请求 / 13k GB-s / 100k 行写）。

---

## 八、额度红线（写入 README）

| 项 | 免费层上限 |
|---|---|
| DO 请求（含 WS 消息，20:1 计费折算） | 100,000 / 天 |
| DO 时长 | 13,000 GB-s / 天 |
| SQLite 行写 | 100,000 / 天 |
| SQLite 行读 | 5,000,000 / 天 |
| 单对象存储 | 1 GB |
| WS 连接数 / 单对象 | 32,768 |
| WS 消息大小 | 32 MiB |

超额**直接报错**，不扣费；每日 00:00 UTC 重置。因此：**任何定时推送都会让 DO 无法休眠，
必须保持"仅事件驱动"**，这是本项目的设计红线。
全舰 sweep 的写放大需关注：一次 join 的写入量 = 该舰「发生了状态变化」的玩家数。

---

## 九、不做的事

不改任何数值/任务表/掉落概率；不做账号系统、付费、排行榜；不上 alarm；不引入 D1；
不改 `index.html` 的视觉与布局。
