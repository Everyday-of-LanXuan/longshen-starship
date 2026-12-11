# 龙神星舰 · Ultimate Dragon Fan Ship

《终极斗罗》同人联机养成网页 Demo（**非官方**）。

> **版权声明**：本作品为《终极斗罗》同人创作，非官方，仅供学习交流，不含任何商业用途。
> 角色与设定版权归原作者及版权方所有。

在线玩法：以蓝轩宇同舰魂师的身份，在海神湖挂机修炼、在传灵塔承接委托、随星舰驶入龙马星系。
输入相同「星舰编号」的玩家会进入同一艘星舰，共享在线列表与通讯频道。

## 技术栈

| 层 | 选型 |
|---|---|
| 运行时 | Cloudflare Workers + Durable Objects（SQLite 存储、WebSocket Hibernation API） |
| 静态资源 | Workers Assets 直接分发，不进入 Worker |
| 后端语言 | TypeScript（strict）+ zod 校验一切入站消息 |
| 前端语言 | TypeScript，esbuild 打包为原生 ESM（zod 契约一并打进包里） |
| 样式 | 独立 `public/styles.css`，不在 HTML 内联 |
| 工具链 | Node 26 + pnpm（`.nvmrc` / `packageManager` 锁定）+ oxlint |
| 日志 | LogTape（仅服务端，默认 console sink） |

架构要点：每艘星舰是一个 Durable Object；**没有任何定时器**，进度按「固定 2 秒步长惰性回放」推进，
DO 空闲时休眠、不计时长费用。

## 快速开始

```bash
pnpm install
pnpm dev            # http://127.0.0.1:8787
```

`pnpm dev` 会先执行 `build:client` 用 esbuild 把前端打包到 `public/js/client/main.js`，
再启动 `wrangler dev`。
本地数据落在 `.wrangler/state`，重启进程不会丢。

## 常用命令

| 命令 | 作用 |
|---|---|
| `pnpm dev` | 本地启动（自动编译前端） |
| `pnpm build:client` | 只打包前端 → `public/js/client/main.js` |
| `pnpm test` | 数值对账单测（`node --test`） |
| `pnpm typecheck` | Worker / 测试 / 前端三套 tsconfig 全量检查 |
| `pnpm lint` | oxlint（any / 非空断言 / console / 前端跨界 import） |
| `pnpm check` | typecheck + lint + test 一次跑完 |
| `node test/e2e.mjs http://127.0.0.1:8787` | 端到端冒烟（**需先 `pnpm dev`**） |
| `pnpm deploy` | 部署到 Cloudflare |

VS Code 里也可以用 Agent 窗口的 **Run** 按钮触发上述命令（见 `.vscode/tasks.json`）。

## 部署

**线上只部署 `main`**：PR 只跑检查不发布，合并进 `main` 后由 GitHub Actions 自动 `wrangler deploy`。

```bash
# 本地手动部署（可选）
pnpm exec wrangler login
pnpm deploy
```

CI 需要两个仓库 Secret：`CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`。
细节见 [`docs/development.md`](docs/development.md#10-ci-与部署)。

`wrangler.jsonc` 已配置：Assets 目录、`Ship` / `Registry` 两个 DO 绑定、`new_sqlite_classes` 迁移，
以及 `build.command`（部署前自动编译前端）。

## 免费额度红线（设计约束，务必遵守）

| 项 | 免费层上限 |
|---|---|
| DO 请求（含 WS 消息，按 20:1 折算） | 100,000 / 天 |
| DO 时长 | 13,000 GB-s / 天 |
| SQLite 行读 | 5,000,000 / 天 |
| SQLite 行写 | 100,000 / 天 |
| 单对象存储 | 1 GB |
| WS 连接数 / 单对象 | 32,768 |
| WS 消息大小 | 32 MiB |

超额**直接报错**，不扣费；每日 00:00 UTC 重置。

因此：**禁止任何定时推送**。一旦引入 `setInterval` 或 alarm 做状态广播，DO 无法休眠，
单艘星舰常醒一天约 11,059 GB-s，两艘舰就会撞上日限。状态只在事件驱动时推进。

## 与原版的差异

游戏数值、任务表、掉落概率、等级表全部原样保留（`pnpm test` 用逐帧对账锁定）。
运行时相关的行为变化：

1. **关页面继续挂机**：原版断开即停止修炼；现在保留挂机状态，离线按 `lastTickAt` 补算，
   单次补算封顶 **24 小时**。
2. **不再 180 秒删档**：为支持离线挂机，玩家记录会保留；超过 30 天未登录的在下次登舰时清理。
3. **进度按事件刷新**：原版每 2 秒由服务端推送，现在只在操作、登舰与切回标签页（`sync`）时更新。
4. **加入 token 校验**：首次登舰下发随机 token，重连需携带，防止同名抢号。

## 目录

```
public/
  index.html        页面骨架（只有结构，无内联 CSS/JS）
  styles.css        全部样式
  js/               前端编译产物（gitignore，由 pnpm build:client 生成）
src/
  client/           前端 TypeScript 源码（esbuild 打包为原生 ESM）
    main.ts         入口：绑定事件 → 初始化 → 连接
    net.ts          WebSocket 连接、重连退避、join/sync 发送
    messages.ts     服务端消息分发
    render.ts       五个面板的渲染
    events.ts       事件委托、表单提交、离舰
    state.ts        UI 状态类型与常量
    app.ts          状态单例
    storage.ts      localStorage 存档
    guards.ts       入站消息 / 存档的 zod 校验
    dom.ts / ui.ts  DOM 与提示、日志小工具
  server/           Worker 端
    worker.ts       fetch 入口：/ws、/api/*、其余交给 Assets
    ship.ts         Ship Durable Object：房间状态与协议处理
    registry.ts     Registry Durable Object：/healthz 的全局计数
    game.ts         纯游戏逻辑（时钟与随机源注入，可单测）
    game-data.ts    等级表、委托表、魂骨表等原版数值
    log.ts          LogTape 配置与 appLogger
    view.ts         服务端视图（state / roster）
  contract.ts       前后端唯一契约：zod 结构 + 派生类型
scripts/
  build-client.mjs  前端打包脚本（esbuild）
test/
  game.test.ts      数值一致性与边界测试
  e2e.mjs           端到端冒烟脚本
docs/
  architecture.html 架构图：部署结构 + 惰性回放时序
  development.md    开发文档：架构、协议、扩展指南
```

架构图：[`docs/architecture.html`](docs/architecture.html)（浏览器直接打开，可导出 PNG / PDF）。
更详细的架构与扩展说明见 [`docs/development.md`](docs/development.md)。
