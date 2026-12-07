# 龙神星舰 · Ultimate Dragon Fan Ship

《终极斗罗》同人联机养成网页 Demo（**非官方**）。

> **版权声明**：本作品为《终极斗罗》同人创作，非官方，仅供学习交流，不含任何商业用途。
> 角色与设定版权归原作者及版权方所有。

在线玩法：以蓝轩宇同舰魂师的身份，在海神湖挂机修炼、在传灵塔承接委托、随星舰驶入龙马星系。
输入相同「星舰编号」的玩家会进入同一艘星舰，共享在线列表与通讯频道。

## 技术栈

- **Cloudflare Workers** + **Durable Objects**（SQLite 存储，WebSocket Hibernation API）
- 静态页由 Workers Assets 直接分发，不经过 Worker 执行
- TypeScript（strict）+ zod 校验入站消息
- Node 26 + pnpm（见 `.nvmrc` 与 `packageManager`）

架构要点：每艘星舰是一个 Durable Object；没有定时器，所有进度按「固定 2 秒步长惰性回放」推进，
DO 空闲时休眠、不计时长费用。

## 本地运行

```bash
pnpm install
pnpm dev          # http://127.0.0.1:8787
pnpm test         # 数值对账单测（node --test）
pnpm typecheck    # Workers 与测试两套 tsconfig
```

端到端冒烟（需先 `pnpm dev`）：

```bash
node test/e2e.mjs http://127.0.0.1:8787
```

## 部署

```bash
pnpm exec wrangler deploy
```

`wrangler.jsonc` 已配置 Assets、`Ship` / `Registry` 两个 DO 绑定与 `new_sqlite_classes` 迁移。
首次部署前需 `pnpm exec wrangler login`。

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
2. **不再 180 秒删档**：为支持离线挂机，玩家记录会保留；超过 30 天未登录的在下次结算时清理。
3. **进度按事件刷新**：原版每 2 秒由服务端推送，现在只在操作、登舰与切回标签页（`sync`）时更新。
4. **加入 token 校验**：首次登舰下发随机 token，重连需携带，防止同名抢号。

## 目录

```
public/index.html   单页前端（原生 JS，无构建）
src/worker.ts       fetch 入口：/ws、/api/*、其余交给 Assets
src/ship.ts         Ship Durable Object：房间状态与协议处理
src/registry.ts     Registry Durable Object：/healthz 的全局计数
src/game.ts         纯游戏逻辑（时钟与随机源注入，可单测）
src/game-data.ts    等级表、委托表、魂骨表等原版数值
src/schema.ts       zod 持久化结构与入站消息协议
src/view.ts         服务端视图（state / roster）
test/game.test.ts   数值一致性与边界测试
test/e2e.mjs        端到端冒烟脚本
```
