# CLAUDE.md

给 AI 助手的项目约定。人类开发者请看 [README](README.md) 与 [docs/development.md](docs/development.md)。

## 项目性质

《终极斗罗》同人联机养成网页 Demo，**非官方**。Cloudflare Workers + Durable Objects + TypeScript。
每艘星舰一个 Durable Object，状态存 SQLite-backed storage。

## 铁律

1. **游戏数值一个字都不许改。** 等级表、委托表、掉落概率、Buff 时长、冷却、消耗全部在
   `src/server/game-data.ts`。要调平衡请先问，不要顺手改。
2. **禁止任何定时推送。** 不要加 `setInterval` / `setTimeout` 推进状态，不要加 alarm。
   DO 一旦无法休眠，免费额度按天爆掉。状态推进只能走 `settle()` 惰性回放。
3. **回放必须按整 2 秒步推进。** `addSoulExp` 升级时 `exp = 0` 丢弃溢出，导致升级非线性；
   一次性按大 dt 结算会改变结果。`test/game.test.ts` 是这条约束的守门人，改 `settle` 前先跑它。
4. **`src/` 里不能出现 Node 专有 API。** 没有 `require`、`fs`、`process.env`。
5. **上下文注入。** `src/server/game.ts` 不读时钟、不读随机数：`now` 与 `rng` 一律作参数传入。

## 代码分层（改代码前先想清楚改哪层）

| 层 | 文件 | 职责 | 允许的依赖 |
|---|---|---|---|
| 数值 | `src/server/game-data.ts` | 等级、委托、魂骨、消耗常量 | 无 |
| 纯逻辑 | `src/server/game.ts` | 结算、突破、躁动、委托、魂骨、安抚 | 只依赖 game-data / schema 类型 |
| 协议 | `src/server/schema.ts` | zod 校验 + 持久化结构 | zod |
| 视图 | `src/server/view.ts` | `SelfState` / `RosterEntry` 组装 | 纯逻辑 |
| 状态宿主 | `src/server/ship.ts` | storage、串行队列、广播、handler | 以上全部 |
| 入口 | `src/server/worker.ts` | 路由 | — |
| 前端 | `src/client/*.ts` | 渲染与交互 | `src/server/protocol.ts` 类型 |

规则：
- 业务规则只写进 `src/server/game.ts`，**不要写进 handler**。handler 只做「读 → settle → 调纯函数 → 写 → 广播」。
- 新数值进 `game-data.ts`，新规则进 `game.ts`。
- 前后端共用的类型放 `src/server/protocol.ts`，前端只 `import type`，不引 zod。

## 必须遵守的存储与并发约定

- 所有 handler 必须经 `Ship.enqueue()` 串行执行。`await storage` 会让出执行，绕过队列会产生
  读-改-写丢更新。
- 玩家身份存 WebSocket attachment（`{name, token, lastChat}`），**不要**存实例字段——
  DO 休眠唤醒后实例字段会被重置。
- `lastSeenAt` 只在玩家本人登舰 / 操作 / 断开时更新。它用于 30 天陈旧清理，
  在结算里顺手刷新它会导致清理永久失效（这个 bug 犯过一次）。
- 未变化的玩家不要回写 storage，避免 join 时的写放大。

## 工具链

- **必须 Node 26**（`.nvmrc`）。Node 24 跑不了 `.ts` 单测。
- 包管理器只用 `pnpm`，不用 `npm install` / `yarn`。
- 三套 tsconfig 必须分开：Worker（workers-types）/ 前端（DOM）/ 测试（Node）。

### 提交前

```bash
pnpm typecheck   # Worker + 前端 + 测试
pnpm test        # 9 项数值对账
```

端到端需要另开 `pnpm dev`，再跑 `node test/e2e.mjs http://127.0.0.1:8787`。

## 前端约定

- `index.html` 只放结构，**不要写内联 `<style>` 或 `<script>` 正文**。样式进 `public/styles.css`，
  逻辑进 `src/client/*.ts`。
- 构建产物 `public/js/` 不入库，由 `pnpm build:client` 生成。
- 用户输入渲染到 HTML 时用 `esc()`；聊天记录用 `textContent` 构建 DOM。
- 前端不做消息校验，信任服务端；校验在后端 zod 层。

## 分支与提交

- 作者 `dudu7615`：**不得直接提交 main**。
- 提交信息用 Angular 规范：`type(scope): 做了什么 + 为什么`。
- 一个独立可验证的改动 = 一个 commit。
- PR 标题格式：`V<版本号> <简述>`，创建前需用户批准。

## 文档

- 用户向：`README.md`
- 开发向：`docs/development.md`（架构、协议、扩展步骤、排查）
- 计划归档：`plans/<feat|fix|refactor>/<branch>/NN-<时间>-<简述>.md`

改动了架构、协议、命令或约束时，同步更新对应的 `.md`，不要只改代码。
