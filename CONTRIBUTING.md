# 贡献指南 · Contributing

本文件面向人类开发者，也是 AI 助手的协作入口。玩法背景看 [README](README.md)，
架构与排查看 [docs/development.md](docs/development.md)，给 AI 的硬约束看 [CLAUDE.md](CLAUDE.md)。

《终极斗罗》同人作品，**非官方**，不含商业用途；请遵守原作版权，不要提交侵权素材。

## 1. 环境

| 项 | 要求 |
|---|---|
| Node | **26**（`.nvmrc` = `v26.14.0`）。Node 24 跑不了 `.ts` 单测 |
| 包管理器 | **pnpm**（`packageManager` 锁定版本，不要用 npm / yarn / bun） |
| 本地运行时 | Cloudflare Workers + Durable Objects（`wrangler dev`，无需 Docker） |

```bash
pnpm install
pnpm dev            # http://127.0.0.1:8787
```

`pnpm dev` 会先执行 `pnpm build:client`（esbuild 打包前端）再启动 `wrangler dev`。
本地数据在 `.wrangler/state`，重启不丢。

## 2. 提交前必须全绿

```bash
pnpm typecheck   # Worker / 前端 / 测试 / 工具（tools）四套 tsconfig，strict + 全部严格项
pnpm lint        # oxlint（src scripts test tools）
pnpm test        # 37 项单测：数值对账、结算回放、Boss、寻路/碰撞、密码哈希
```

也可以一条命令：`pnpm check`。CI 会依次跑 typecheck → build:client → test → lint →
`wrangler deploy --dry-run`，本地先跑一遍能省一轮往返。

## 3. 类型与数据约定（本项目的硬要求）

### 3.1 唯一契约：`src/contract.ts`

所有**跨函数 / 跨模块 / 跨边界**的结构都在 `src/contract.ts` 用 zod 定义，类型一律 `z.infer` 派生。
包括：持久化记录、视图、客户端/服务端消息、委托数据、浏览器存档。

- **禁止**在别处手写与 schema 平行的 `interface` / `type`。`interface` 只用于纯内部、不出边界的形状。
- 枚举用 `z.enum` 或 `as const`，**不用 TS `enum`**。
- 可选字段用 `.optional()`，不要用 `null` 冒充「未提供」；字段写 `.describe(...)`。

### 3.2 严格对象的使用范围

| 位置 | 用 | 原因 |
|---|---|---|
| 入站边界（客户端消息、HTTP body、存档、DO attachment） | `z.strictObject` | 未知键直接报错，防止协议漂移 |
| 持久化记录（`PlayerRecord`、`ChatEntry`） | `z.object` | 旧档多出的字段被剥离，而不是整条记录失效（等价清档） |

### 3.3 边界校验

- 外部输入一律 `safeParse`，**禁止裸 `.parse()`**：WebSocket 帧、HTTP body、`localStorage`、
  DO storage 读回的行、`JSON.parse` 结果。
- 前端所有入站消息先过 `src/client/guards.ts` 的 `parseServerMessage()`，再交给 `handleMessage()`。
- 环境变量在入口一次性校验，失败即退出；禁止 `process.env.X!`。
- 用户可见错误由消息信封返回（带文案），日志只做诊断。

### 3.4 类型逃逸

- 非必要不用 `any`；用 `unknown` + 类型守卫收窄。
- `as` 是最后手段，每处都要写注释说明为什么类型系统表达不了。
- **禁止 `as unknown as T` 双跳**；能用 `instanceof` / 判别联合 / 守卫的不要断言。
- `erasableSyntaxOnly` 已开启：禁用 `enum` / `namespace` / 构造函数参数属性，
  保证 Node 能直接剥离类型跑单测。

## 4. 日志

- 只用 **LogTape**（`@logtape/logtape`）；**禁止 `console.log` / 任何第三方日志库**；
  **禁止自定义 formatter**，用默认 console sink。
- 入口 `src/server/worker.ts` 调用 `configureLogging()` 一次；库代码 `appLogger('模块')` 后用
  占位符记录：`logger.info('... {x}', { x })`。
- 必须配置 `{ category: ['logtape', 'meta'], lowestLevel: 'warning', sinks: ['console'] }`，
  否则 LogTape 自身诊断日志会刷屏。
- 用户可见信息由消息信封返回前端；日志只做诊断，不要当 UI 用。
- 前端不接日志库，用 toast / 修炼手记反馈用户。

## 5. 代码分层

| 层 | 文件 | 只允许做什么 |
|---|---|---|
| 契约 | `src/contract.ts` | zod 结构与派生类型，无业务逻辑 |
| 数值 | `src/server/game-data.ts` | 常量表，**数值不得调整** |
| 纯逻辑 | `src/server/game.ts` | 结算与规则，`now` / `rng` 必须由参数注入 |
| 视图 | `src/server/view.ts` | 组装 `SelfState` / `RosterEntry` |
| 日志 | `src/server/log.ts` | LogTape 配置 |
| 状态宿主 | `src/server/ship.ts` | 读 → settle → 纯函数 → 写 → 广播 |
| 入口 | `src/server/worker.ts` | 路由与日志初始化 |
| 入口 | `src/server/worker.ts` | 路由（/ws、/api/*、Assets）+ 日志初始化 |
| 全局计数 | `src/server/registry.ts` | Registry DO：/api/healthz 在线计数 |
| 前端 | `src/client/*.ts` | 渲染、交互、入站校验 |
| 工具 | `tools/**/*.ts` | 素材/地图生成脚本（Node + TS，依赖 sharp / @napi-rs/canvas / gifenc） |

不改数值、不加定时推送、不绕过 `Ship.enqueue()`、不把玩家状态放实例字段——详见
[CLAUDE.md 的铁律](CLAUDE.md#铁律违反即回滚)。

## 6. 测试

- 单测：`test/game.test.ts`、`test/walk.test.ts`、`test/auth.test.ts`（`pnpm test`，Node 原生类型剥离，零额外依赖）。
  纯逻辑必须注入 `now` / `rng`；**禁止用 `sleep` 推进状态**，用固定种子与显式时间点。
- 端到端：另开 `pnpm dev`，再跑 `node test/e2e.mjs http://127.0.0.1:8787`。
- 修 bug 先写会失败的测试，再改实现；新增玩法先加对账测试。

## 7. 分支、提交与 PR

- 作者 `dudu7615`：**不得直接提交 main**。
- 一个独立可验证的改动 = 一个 commit，信息用 Angular 规范：
  `type(scope): 做了什么 + 为什么`（禁止 `update` / `fix` 这类空话）。
- 提交前 `pnpm check` 必须全绿。
- PR 标题：`V<版本号> <简述>`；创建前更新 `package.json` 的 `version`。
- 合并方式为 squash；`main` 受保护，必须走 PR 且通过检查「构建 + 类型检查 + 单测」。

计划文件归档在 `plans/<feat|fix|refactor>/<branch>/NN-<时间>-<简述>.md`。

## 8. 文档同步

改动架构、协议、命令或约束时，同步更新：

- `README.md`（用户向命令与玩法说明）
- `docs/development.md`（架构、协议、扩展步骤、排查）
- `docs/architecture.html`（架构与流程图；改了分层/请求分流/协议时同步）
- `CLAUDE.md` / 本文件（规则本身）

只改代码不改文档的 PR 会被要求补文档。
