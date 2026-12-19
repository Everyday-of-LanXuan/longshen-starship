# CLAUDE.md

给 AI 助手的项目约定。人类开发者请看 [README](README.md)、[CONTRIBUTING.md](CONTRIBUTING.md)
与 [docs/development.md](docs/development.md)。

> 本文件同时是「机器可读的硬约束」：这里的每一条都应当能被 typecheck / lint / test / CI 验证。
> 如果你的改动让其中一条失效，先改约定再改代码，并在计划里写明理由。

## 项目性质

《终极斗罗》同人联机养成网页 Demo，**非官方**。Cloudflare Workers + Durable Objects + TypeScript。
每艘星舰一个 Durable Object，状态存 SQLite-backed storage。

## 铁律（违反即回滚）

1. **游戏数值一个字都不许改。** 等级表、委托表、掉落概率、Buff 时长、冷却、消耗全部在
   `src/server/game-data.ts`。要调平衡请先问，不要顺手改。
2. **禁止任何定时推送。** 不要加 `setInterval` / `setTimeout` 推进状态，不要加 alarm / `scheduled`。
   DO 一旦无法休眠，免费额度按天爆掉。状态推进只能走 `settle()` 惰性回放。
   （前端倒计时、重连退避、toast 动画里的定时器不在此列。）
3. **回放必须按整 2 秒步推进。** `addSoulExp` 升级时 `exp = 0` 丢弃溢出，导致升级非线性；
   一次性按大 dt 结算会改变结果。`test/game.test.ts` 是这条约束的守门人，改 `settle` 前先跑它。
4. **`src/` 里不能出现 Node 专有 API。** 没有 `require`、`fs`、`process.env`。
   浏览器端同样不能出现 Node 专有 API。
5. **上下文注入。** `src/server/game.ts` 不读时钟、不读随机数：`now` 与 `rng` 一律作参数传入。

## 代码分层（改代码前先想清楚改哪层）

| 层 | 文件 | 职责 | 允许的依赖 |
|---|---|---|---|
| 契约 | `src/contract.ts` | **唯一** zod 结构：持久化记录、视图、协议、存档 | zod |
| 数值 | `src/server/game-data.ts` | 等级、委托、魂骨、消耗常量 | 契约类型 |
| 纯逻辑 | `src/server/game.ts` | 结算、突破、躁动、委托、魂骨、安抚 | game-data / 契约类型 |
| 视图 | `src/server/view.ts` | `SelfState` / `RosterEntry` 组装 | 纯逻辑 / 契约类型 |
| 日志 | `src/server/log.ts` | LogTape 配置与 `appLogger()` | LogTape |
| 状态宿主 | `src/server/ship.ts` | storage、串行队列、广播、handler | 以上全部 |
| 入口 | `src/server/worker.ts` | 路由 + 日志初始化 | ship / registry / log |
| 前端 | `src/client/*.ts` | 渲染、交互、入站校验（`guards.ts`） | `src/contract.ts` |

规则：
- 业务规则只写进 `src/server/game.ts`，**不要写进 handler**。handler 只做「读 → settle → 调纯函数 → 写 → 广播」。
- 新数值进 `game-data.ts`，新规则进 `game.ts`，新结构进 `contract.ts`。
- 前后端共用结构只来自 `src/contract.ts`；禁止在别处手写平行的 `interface` / `type`。
- 前端不得 import 服务端运行时代码（含 Zod schema、DO、驱动）。

## TypeScript 与类型规范

1. **strict 必须全绿，三套 tsconfig 一套都不能漏。**
   `strict`、`noUncheckedIndexedAccess`、`exactOptionalPropertyTypes`、`noImplicitOverride`、
   `noFallthroughCasesInSwitch`、`noUnusedLocals`、`noUnusedParameters`、`verbatimModuleSyntax`、
   `isolatedModules` 在 **Worker / 前端 / 测试** 三份配置里全部开启，不得局部关闭。
   - 按运行时隔离 `types` 数组（Workers / DOM / Node），不要靠 `skipLibCheck` 掩盖冲突；
     `skipLibCheck` 不得在配置里出现。
   - 校验命令：`pnpm typecheck`（Worker / 前端 / 测试 / tools 四套 tsconfig 串联）。新增 tsconfig 时把它加进这个脚本；`tools/tsconfig.json` 关闭了 `noUncheckedIndexedAccess`（坐标数组索引过多）。
2. **所有跨边界结构必须是 zod。** 配置、消息、协议、视图、存档全在 `src/contract.ts`，
   类型一律 `z.infer` 派生。禁止手写与 schema 平行的类型；`interface` 只用于纯内部、不出边界的形状。
3. **边界必须校验，内部不重复校验。**
   - 外部输入（WebSocket 帧、HTTP body、DO attachment、DB 行、`JSON.parse`、`localStorage`）
     一律 `safeParse`，**禁止裸 `.parse()`**。
   - 前端所有入站消息经 `src/client/guards.ts` 的 `parseServerMessage()` 后再交给 `handleMessage`。
   - 环境变量在入口一次性校验；禁止 `process.env.X!`。
   - 错误必须带 `code`（前端按 code 分支、测试断言 code），文案可自由改；
     用户可见错误走消息信封，日志只做诊断。
   - 内部不变量失败应抛异常（那是 bug），不得包装成「参数错误」返回给用户。
4. **可选字段用 `.optional()`，不要用 `null` 冒充「未提供」**；字段加 `.describe(...)`。
   枚举用 `z.enum` 或 `as const` 对象，**不用 TS `enum` 关键字**。
5. **严格对象的使用范围**：
   - 入站边界（客户端消息、HTTP body、存档、attachment）用 `z.strictObject`，未知键报错。
   - 持久化记录（`PlayerRecord` / `ChatEntry`）用 `z.object`：旧档多出的字段被剥离，
     不能让整条记录失效（否则等于清档）。
6. **非必要不用 `any`。** 用 `unknown` + 收窄。需要「任意 JSON」时用
   `z.record(z.string(), z.unknown())` 或具体模型。
   - `as` 是最后手段，每处都要注释说明类型系统为何表达不了；**禁止 `as unknown as T` 双跳**。
   - 能用 `instanceof` / 类型守卫 / 判别联合收窄的，就不要断言。
7. **代码必须可擦除**：`erasableSyntaxOnly` 开启。禁用 `enum` / `namespace` / 构造函数参数属性，
   保证 Node 能直接 `--experimental-strip-types` 跑 `.ts`（单测依赖这一点）。

## 日志规范

- 只用 **LogTape**（`@logtape/logtape`）。**禁止 `console.log` / `console.*` 和任何第三方日志库**，
  禁止自定义 formatter（用默认 console sink 输出）。
- 应用入口配置一次：`configureLogging()`（`src/server/log.ts`）→ `configureSync`，
  并配置 `{ category: ['logtape', 'meta'], lowestLevel: 'warning', sinks: ['console'] }`。
- 库代码只 `appLogger('模块')` 后 `logger.info('... {x}', { x })`；用占位符，不做字符串拼接。
- 用户可见的错误信息由消息信封返回前端，日志只做诊断，不要把日志当 UI。
- 前端不接日志库：用户反馈用 toast / 修炼手记；浏览器控制台诊断不进入产品代码。

## zod 契约细节

- 双向转换（DO storage ↔ 线上、`Date` ↔ ISO）用 `z.codec`，**不要用 `.transform()`**——它单向，
  一调 `encode` 就运行时报错。
- 跨边界返回前用 `z.encode` / mapper 转成可 `JSON.stringify` 的形状。
- 前后端共用结构只能来自 `src/contract.ts`；前端只能 `import type` + 运行时守卫，
  不得把服务端代码带进浏览器包。

## 必须遵守的存储与并发约定

- 所有 handler 必须经 `Ship.enqueue()` 串行执行。`await storage` 会让出执行，绕过队列会产生
  读-改-写丢更新。
- 玩家身份存 WebSocket attachment（`{name, token, lastChat}`），**不要**存实例字段——
  DO 休眠唤醒后实例字段会被重置。attachment 读回时必须经 `ConnectionSchema` 校验。
- `lastSeenAt` 只在玩家本人登舰 / 操作 / 断开时更新。它用于 30 天陈旧清理，
  在结算里顺手刷新它会导致清理永久失效（这个 bug 犯过一次）。
- 未变化的玩家不要回写 storage，避免 join 时的写放大。

## 工具链

- **必须 Node 26**（`.nvmrc` 锁 `v26.14.0`）。Node 24 跑不了 `.ts` 单测。
- 包管理器只用 **pnpm**：`pnpm add` / `pnpm install` / `pnpm run` / `pnpm dlx`。
  **禁止 `npm install` / `yarn` / `bun install`**；仓库只允许 `pnpm-lock.yaml` 一份锁文件。
- **禁止引入 Python 依赖**：素材/地图生成脚本全部用 Node + TypeScript（`tools/**/*.ts`，依赖 `sharp` / `@napi-rs/canvas` / `gifenc`），`tools/tsconfig.json` 已接入 `pnpm typecheck`。
- 三套 tsconfig 必须分开：Worker（workers-types）/ 前端（DOM）/ 测试（Node）。
- 前端用 **esbuild** 打包 `src/client/main.ts`（含 zod 契约）→ `public/js/client/main.js`。
  `public/js/` 不入库。

### 提交前（缺一不可）

```bash
pnpm typecheck   # Worker + 前端 + 测试 + tools 四套 tsconfig
pnpm lint        # oxlint：any / 非空断言 / console / 前端跨界 import
pnpm test        # 数值对账、结算回放与走路/碰撞等单测
```

或直接 `pnpm check`（上面三条串联）。改动前端时另跑 `pnpm build:client`。

端到端需要另开 `pnpm dev`，再跑 `node test/e2e.mjs http://127.0.0.1:8787`。

### 测试规范

- 纯逻辑必须注入 `now` / `rng`；**禁止用 `sleep` 推进状态**（无明确必要不得 `sleep`）。
  单测用固定种子 LCG 与显式时间点。
- 端到端冒烟脚本里的真实等待只用于验证跨进程行为，不得作为单测手段。
- 修 bug 先写会失败的测试，再改实现。

## 前端约定

- `index.html` 只放结构，**不要写内联 `<style>` 或 `<script>` 正文**。样式进 `public/styles.css`，
  逻辑进 `src/client/*.ts`。
- 构建产物 `public/js/` 不入库，由 `pnpm build:client` 生成。
- 用户输入渲染到 HTML 时用 `esc()`；聊天记录用 `textContent` 构建 DOM。
- 前端对入站消息一律 `safeParse`（`guards.ts`）；校验失败直接丢弃，不得抛到顶层。
- 前端只做「契约 + 守卫」，不复制业务规则。

## 分支与提交

- 作者 `dudu7615`：**不得直接提交 main**。在 main 上开工时先问分支名；不在 main 上时，
  如需新分支必须先问，不得自作主张创建。
- 提交信息用 Angular 规范：`type(scope): 做了什么 + 为什么`。一次独立可验证的改动 = 一个 commit。
  禁止 `update` / `fix` 这类空话。
- PR 标题格式：`V<版本号> <简述>`，创建前需用户批准；创建前更新 `package.json` 的 `version`。
- 计划归档：`plans/<feat|fix|refactor>/<branch>/NN-<时间>-<简述>.md`。

## 文档

- 用户向：`README.md`
- 贡献与协作：`CONTRIBUTING.md`（人类开发者入口）
- 开发向：`docs/development.md`（架构、协议、扩展步骤、排查）
- 架构图：`docs/architecture.html`（架构与流程图，可直接导出 PNG/PDF）
- 计划归档：`plans/<feat|fix|refactor>/<branch>/NN-<时间>-<简述>.md`

改动了架构、协议、命令或约束时，同步更新对应的 `.md`，不要只改代码。
