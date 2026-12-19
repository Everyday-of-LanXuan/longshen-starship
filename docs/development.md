# 开发说明

## 架构

Cloudflare Workers + Durable Objects（SQLite-backed storage）。每艘星舰一个 `Ship` Durable Object，
WebSocket 连接、玩家状态与聊天记录都在 DO 内。

| 层 | 文件 | 职责 |
|---|---|---|
| 契约 | `src/contract.ts` | 唯一 zod 结构：持久化记录、视图、协议 |
| 数值 | `src/server/game-data.ts` | 等级、区域、传送、委托、Boss、边界常量 |
| 纯逻辑 | `src/server/game.ts` | 结算回放、升级、行动、传送、Boss；注入 now/rng |
| 视图 | `src/server/view.ts` | `SelfState` / `RosterEntry` / `BossState` |
| 日志 | `src/server/log.ts` | LogTape 配置与 `appLogger()` |
| 状态宿主 | `src/server/ship.ts` | storage、串行队列、广播、handler |
| 入口 | `src/server/worker.ts` | 路由与日志初始化 |
| 前端 | `src/client/main.ts` + `guards.ts` | 渲染、交互、入站守卫 |

## 协议

上行（客户端 → 服务端，`ClientMessageSchema` 严格对象）：

- `{ type: 'login', name, soul }`
- `{ type: 'move', x, y }`
- `{ type: 'chat', text }`
- `{ type: 'action', action }`（cultivate / mission / hunt / explore / rest / boss / arena / shop）
- `{ type: 'teleport', region }`

下行：`welcome`、`state`、`roster`、`chat`、`notify`、`boss`、`error`。
前端统一经 `parseServerMessage()` 校验，失败丢弃。

## 结算模型

- 没有定时器、没有 alarm：`settle()` 在每次交互时把 `lastSettleAt` 按整 2 秒推进到 `now`。
- 升级时 `exp = 0`（丢弃溢出），所以必须按 2 秒步回放，不能一次按大 dt 结算。
- Boss 重生同样惰性：`settleBoss()` 在交互时判断 `respawnAt`。

## 扩展一个区域

1. `src/server/game-data.ts`：在 `REGIONS` 增加条目、`TELEPORT.order` 加入 key；
2. `public/map/regions/<key>.png` 放入地图（史莱克城大图由 `tools/map/gen_shrek_city.py` 生成：68×44 格、3 倍输出 3264×2112）；
3. `src/contract.ts`：`RegionKeySchema` 增加枚举值；
4. `test/game.test.ts`：补一条区域行动或传送的数值断言。

`RegionView.spots` 是区域地标列表（如史莱克城的史莱克学院、海神阁、海神湖、唐门、传灵塔、斗兽场、商铺街、拍卖行、天空之城），
前端以标签形式展示；`actions` 里可用的行动决定右侧按钮。

## 史莱克城（shrek）

- 地图：`public/map/regions/shrek.png`（3264×2112，68×44 格）。生成脚本 `tools/map/gen_shrek_city.py`，只依赖 Python 3.12 + Pillow。
- 布局：西北史莱克学院（海神阁、教学楼、学院广场、校门）；西南海神湖（海神岛、栈桥、石桥）；北侧传灵塔；东北唐门（大殿、演武场、牌坊）；东南斗兽场；中轴商铺街与拍卖行；云端天空之城。
- 行动：`cultivate`（海神湖修炼）、`mission`（学院委托）、`arena`（斗兽场试炼：60 秒冷却，魂力 +60+10×等级，魂币 +20+2×等级）、`shop`（商铺淬炼：花 30 魂币换 120+12×等级魂力，10 秒冷却）。
- 相关数值只在 `game-data.ts` 的 `ACTIONS`；纯逻辑在 `game.ts` 的 `doAction`（统一先校验区域、冷却，再校验并扣除 `cost`）。

## 扩展一个数值

只改 `game-data.ts`，并在 `test/game.test.ts` 更新对应断言；不要在 handler 或前端写数字。

## 本地检查

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build:client
node test/e2e.mjs http://127.0.0.1:8787
```

## 排查

- WebSocket 连不上：`wrangler dev` 日志里看 `/ws` 转发是否到 DO；确认 `wrangler.toml` 的 `SHIPS` 绑定与 migration。
- 前端无反应：先跑 `pnpm build:client`，`public/js/` 不进仓库。
- 存档异常：DO storage 的 key 是 `player:<name>`，坏档会被 `PlayerRecordSchema` 拦下并按新档处理。
