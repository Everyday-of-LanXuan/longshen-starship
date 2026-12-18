# 补齐 CLAUDE.md / CONTRIBUTING.md 并落地全局 TypeScript 规范

## Context

用户要求参照全局 `~/.claude/CLAUDE.md`，把规则限制写进本项目文档。审计后发现文档背后
的代码并不满足这些规则：三处各自声明同名协议类型且已经漂移、前端对入站帧不做校验、
无 lint、无日志库、若干 tsconfig 严格项缺失。

用户批准「严格照搬全局规则」并「一并修配置」，因此本次不只改文档，而是先把代码与工具链
对齐规范，再让文档描述事实。

已确认的决策：

| 决策 | 结论 |
|---|---|
| 规则力度 | 严格照搬全局 TypeScript 规则 |
| 前端校验 | 引入 esbuild，把 zod 契约打包进前端，入站消息 safeParse |
| strictObject 范围 | 仅边界严格；持久化记录保持 `z.object`，避免旧档被判无效 |
| LogTape | 服务端接入，前端不接 |
| 分支 | `docs/contribution-rules` |
| 文件名 | `CONTRIBUTING.md`（GitHub 约定） |

## 目标结构

```
src/contract.ts        唯一契约：zod schema + z.infer 类型（持久化/视图/协议/存档）
src/server/schema.ts   删除（原 zod 结构并入 contract）
src/server/protocol.ts 删除（原手写 interface 并入 contract）
src/client/guards.ts   入站消息与存档的运行时守卫
src/server/log.ts      LogTape configureLogging + appLogger
.oxlintrc.json         any / 非空断言 / console / 前端跨界 import
CONTRIBUTING.md        人类开发者入口；CLAUDE.md 给 AI
```

## 实施步骤

1. **契约收敛**：新建 `src/contract.ts`，把 `schema.ts` 的 zod 结构与 `protocol.ts`、`view.ts`
   的手写类型合并；入站消息、HTTP body、存档、DO attachment 改 `strictObject`；
   `PlayerRecord` / `ChatEntry` 保持 `z.object`。删除 `protocol.ts`、`schema.ts`。
2. **边界校验**：`guards.ts` 提供 `parseServerMessage()` / `parseSavedIdentity()`；
   `net.ts` 与 `storage.ts` 改用守卫；`handleMessage` 接收已校验类型，删除 `as ServerMessage`
   与全部 `Array.isArray` 冗余判断。
3. **去类型断言**：`events.ts` 的 Tab/BagTab/Bloodline 收窄改为守卫函数；
   `registry.ts` / `ship.ts` 的 `as` 改为 zod `safeParse`；`ui.ts` / `render.ts` 去冗余断言。
4. **工具链**：三套 tsconfig 补齐严格项、开启 `erasableSyntaxOnly`、去掉 `skipLibCheck`；
   构造函数参数属性改显式赋值；新增 oxlint + `.oxlintrc.json`；`pnpm lint` / `pnpm check`；
   CI 与 VS Code 任务同步。
5. **日志**：新增 `log.ts`，`worker.ts` 入口 `configureLogging()`；storage 解析失败、
   Registry 计数失败、广播失败等诊断点接入；用户可见信息仍走消息信封。
6. **前端构建**：`scripts/build-client.mjs` 改为 esbuild 打包 `src/client/main.ts` →
   `public/js/client/main.js`；`tsconfig.client.json` 改 `noEmit`。
7. **文档**：重写 `CLAUDE.md`，新增 `CONTRIBUTING.md`，同步 `README.md` /
   `docs/development.md` / CI 步骤。
8. **提交**：一个独立可验证的改动一个 commit（refactor + docs）。

## 验证

```bash
pnpm check                                  # typecheck + lint + test（9 项对账）
pnpm build:client                           # esbuild 产物
pnpm dev                                    # 另开终端
node test/e2e.mjs http://127.0.0.1:8787     # 13/13
pnpm exec wrangler deploy --dry-run         # Worker 可打包
```

另用临时脚本让真实服务端下发 9 类消息并逐条 `ServerMessageSchema.safeParse`，
确认 0 条被拒（已执行，结果 0）。
