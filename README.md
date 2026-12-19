# 龙神星舰 · 斗罗世界

《终极斗罗》同人联机养成网页 Demo（**非官方**、非商业，仅供学习交流）。

> 角色与设定版权归原作者唐家三少及版权方所有。

![龙神星舰 · 斗罗世界](public/art/og-cover.png)

打开页面**设置账号密码**、选一位史莱克七怪本命魂师即可进入斗罗世界：十区像素大地图、万象传送阵、
十位世界 Boss、可寻路行走的像素小人、魂技与魂环被动——全部跑在 Cloudflare Workers + Durable Objects 上。
当前前端固定进入默认星舰（`/ws?ship=01`），同一艘星舰的玩家共享在线列表、世界频道与 Boss 战况；
自定义星舰编号可通过 `?ship=` 查询参数或直接连接 WebSocket 使用。

## 特色

| 模块 | 说明 |
|---|---|
| 十区地图 | 武魂平原、史莱克城（68×44 大城）、星斗大森林、极北冰原、**永恒之城**、荒古战场、幽冥沼泽、落日火山、海神海域、深渊裂隙 |
| 本命魂师 | **登录选七怪之一**：蓝轩宇 / 白秀秀 / 蓝梦琴 / 钱磊 / 刘锋 / 原恩辉辉 / 唐雨格，各有专属像素小人、被动与两个魂技；旧档金纹/银纹/双生继续有效（形象为蓝轩宇） |
| 像素魂师 | 七怪四方向走路精灵（移动自动换向 + 逐帧走路，停下回待机）、顶栏头像；地图上所有在线魂师按各自本命魂师显示 |
| 史莱克七怪图鉴 | 新一代史莱克七怪（蓝轩宇、白秀秀、蓝梦琴、钱磊、刘锋、原恩辉辉、唐雨格）的像素形象 + 原著考据魂技表：`/art/shrek-seven.html`（[设定考据](docs/characters.md)） |
| 世界 Boss · 多人 | 十区各一位专属 Boss（守擂斗罗·狂狮 / 海神投影 / 泰坦巨猿 / 冰碧帝皇蝎 / 风雷翼王 / 断剑战将 / 碧磷蛇皇 / 火龙王·赤王 / 深海魔鲸王 / 深渊圣君）；地图立绘 + 血条 + **本轮伤害榜** + **50% 狂暴阶段（伤害 +20%）** + **最后一击奖励** + 击杀/重生全舰播报 |
| 行动与成长 | 静心修炼（2 秒一步惰性回放，无任何定时器）、委托、猎杀、探索、歇脚、斗兽场、商铺淬炼；升级 + 每 10 级凝聚魂环；每 10 级解锁第二魂技 |
| 魂技 | 七怪各 2 个代表魂技（1 级 / 10 级解锁）；Boss 战里消耗魂力（exp）、独立冷却，伤害吃被动与狂暴倍率；按钮实时显示未解锁 / 魂力不足 / 冷却倒数 |
| 武魂被动 | 蓝轩宇·龙神血脉、白秀秀·冰潮（Boss 伤害 +12%）、蓝梦琴·冰雪（冷却 -12%）、钱磊·召唤金钱（魂币 +18%）、刘锋·疾风（行动魂力 +12%）、原恩辉辉·精灵亲和（修炼 +14%）、唐雨格·五行轮转（魂力/魂币 +8%）；旧档金纹/银纹/双生保留 |
| 万象传送阵 | 50 魂币 / 次、冷却 30 秒；区域有等级门槛（1–12 级），按星门传送 |
| 可行走区域 · 寻路 | 32×22 可行走网格：水域、岩浆、云海、城墙外都走不过去；点击地图用 BFS 寻路、沿格心**逐格行走**（服务端逐格校验），同格轻点可直接挪步 |
| 联机 | 同舰在线列表、位置同步、世界频道聊天、Boss 进度广播 |
| 账号与恢复 | 科幻风魂师终端登录：**账号 + 密码**（首次使用自动注册；PBKDF2-SHA256 加盐哈希，不存明文）；登录令牌防抢档、localStorage 记住会话、刷新自动登录、断线指数退避自动重连；旧式令牌存档仍可自动登录 |
| 体验 | 首次登录自动弹玩法说明（顶栏 `?` 可重看）、`prefers-reduced-motion`、键盘焦点环、aria 标注、favicon / OG 分享图 |
| 资源 | 运行时地图为无损 WebP（约省 2/3 体积）；传送阵大图懒加载 |

## 截图

| 星斗大森林 · 魂技与 Boss 伤害榜 | 十区 Boss 图鉴 | 玩法说明 |
|---|---|---|
| ![游戏画面](docs/screenshots/game-forest.png) | ![Boss 图鉴](docs/screenshots/bosses.png) | ![玩法说明](docs/screenshots/help.png) |

**登录 · 魂师终端**（科幻风界面 · 账号密码登录 + 七怪本命魂师 + 两套魂技）：

![登录选本命魂师](docs/screenshots/login.png)

**史莱克七怪像素图鉴**（`/art/shrek-seven.html`）——七位成员的走路循环、头像与原著魂技：

![史莱克七怪图鉴](docs/screenshots/shrek-seven.png)

预览页：`/art/bosses.html`（十区 Boss 图鉴）、`/art/boss.html`（深渊圣君）、`/art/xuanyu.html`（蓝轩宇走路循环）。

## 快速开始

```bash
corepack enable
pnpm install
pnpm build:client      # esbuild 打包前端 → public/js/client/main.js
pnpm dev               # wrangler dev，默认 http://127.0.0.1:8787
```

打开 `/` 即可游玩。本地数据落在 `.wrangler/state`，重启不丢。
需要 Node 26（见 `.nvmrc`）与 pnpm 12（`packageManager`）。

## 常用命令

| 命令 | 作用 |
|---|---|
| `pnpm dev` | 本地启动（wrangler dev） |
| `pnpm build:client` | 打包前端 → `public/js/client/main.js` |
| `pnpm typecheck` | Worker / 前端 / 测试 / 工具四套 tsconfig 全量检查 |
| `pnpm lint` | oxlint（any / 非空断言 / console / 前端跨界 import） |
| `pnpm test` | 单测：数值对账、结算回放、Boss 伤害榜/狂暴/最后一击、七怪被动、魂技、等级门槛、寻路/碰撞、密码哈希、资源存在性 |
| `pnpm check` | typecheck + lint + test 一次跑完 |
| `node test/e2e.mjs http://127.0.0.1:8787` | 端到端冒烟（需先 `pnpm dev`）：账号密码登录/错密码/错令牌 / 本命魂师与魂技下发 / 双客户端 roster+聊天+移动+委托 / 传送 / 普攻+魂技+伤害榜 / 带令牌重连 |
| `pnpm deploy` | 部署到 Cloudflare（需先 `wrangler login` 或 API Token） |

## 玩法速览

1. 输入**账号 + 密码**（首次使用自动注册）、选一位**本命魂师**（七怪形象 / 被动 / 魂技各不相同）登录；
2. 点地图空地：会沿可行走格**逐格寻路**走过去（水域、岩浆、云海、城墙外过不去）；同区魂师以各自像素小人显示；
3. 右侧「行动」按钮触发各类行动：有冷却的按钮会置灰并倒数（如 `接取委托 · 45s`）；
4. 魂力满级升级，每 10 级得一枚魂环；魂币用于传送与商铺淬炼；
5. 「魂技」：1 级 / 10 级各一个，Boss 战里消耗魂力施放（冷却独立）；魂力不够或没解锁时按钮会说明原因；
6. 「开启万象传送阵」选星门：50 魂币 / 次、冷却 30 秒，等级不足会被拦下；
7. 十区各有一位世界 Boss：点「挑战…」普攻或施放魂技；血量 ≤50% 狂暴（伤害 +20%），右侧显示伤害榜；最后一击有额外奖励，击杀/重生全舰播报；
8. 登录状态保存在本机浏览器：刷新自动登录，断线自动重连；换设备用「账号 + 密码」登录（旧式无密码存档需原设备令牌）。

完整规则和数值以 `src/server/game-data.ts` 为唯一来源；逻辑在 `src/server/game.ts`。

## 目录

```
public/
  index.html  styles.css  favicon.png  og-cover…(_headers / robots.txt)
  map/        区域地图（*.webp 运行时；*.png 源图）与传送阵
  art/        像素小人 / 十区 Boss / 史莱克七怪（seven/）/ 预览页 / 图鉴 / 分享封面
  js/         前端构建产物（gitignore，pnpm build:client 生成）
src/
  contract.ts  zod 唯一契约（协议 / 视图 / 记录 / 存档）
  client/      main.ts（渲染交互）、walk.ts（朝向/碰撞/寻路纯逻辑）、heroes.ts（本命魂师展示辅助）、guards.ts（入站校验）
  server/      game-data.ts（唯一数值）、game.ts（纯逻辑）、view.ts、ship.ts（DO）、worker.ts、log.ts、map-walkable.ts（生成）
test/          game.test.ts、walk.test.ts（单测）、e2e.mjs（跨进程冒烟）
tools/         lib/（纯 Node TS 像素栅格/绘制库与固定种子 RNG）、map/（史莱克城 / 可行走网格 / 天空标题补丁 / WebP）、art/（像素生成 / 品牌图）
docs/          development.md、characters.md（七怪设定与魂技考据）、architecture.html（架构与流程图）、screenshots/
plans/         各次改动的计划归档（见 plans/README.md）
```

## 文档

- 架构与流程图：[docs/architecture.html](docs/architecture.html)（浏览器打开，可导出 PNG / PDF）
- 开发说明：[docs/development.md](docs/development.md)（架构、协议、数据流、扩展步骤、排查）
- 史莱克七怪设定与魂技考据：[docs/characters.md](docs/characters.md)（含资料来源；图鉴页 `/art/shrek-seven.html`）
- 贡献指南：[CONTRIBUTING.md](CONTRIBUTING.md)
- AI 约定（硬约束）：[CLAUDE.md](CLAUDE.md)
- 计划归档：[plans/](plans/README.md)

## 部署（Cloudflare Workers）

- 仓库自带 `.github/workflows/ci.yml`（PR：typecheck / build / lint / test / wrangler dry-run）与
  `deploy.yml`（push 到 `main` 自动 `wrangler deploy`）。
- 需要在仓库 Secrets 配置 `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`；首次使用先
  `pnpm exec wrangler login` 或设置 `CLOUDFLARE_API_TOKEN` 后 `pnpm deploy`。
- `wrangler.jsonc`：`SHIP` 绑定 `Ship` DO（SQLite）、`REGISTRY` 绑定 `Registry` DO（全局计数，供 `/api/healthz`），
  `ASSETS` 绑定 `./public`，`assets.run_worker_first: ["/ws", "/api/*"]`，
  `build.command` 在部署前执行 `pnpm build:client`，`routes` 绑定自定义域名 `longshen-starship.dudu7615.top`；
  `public/_headers` 配置了 CSP 等安全响应头与静态缓存（本地 `wrangler dev` 下同样生效）。
- 已用 `wrangler deploy --temporary` 的临时预览账号走通上传/部署（`--dry-run` 亦通过）；正式账号部署
  仍需先配置账号与 Secrets。临时预览 URL 属临时账号，可能过期，请以 `wrangler deploy` 的输出为准。

## 说明

- 非商业同人作品；原著《斗罗大陆 IV 终极斗罗》版权归唐家三少及权利方。
- 运行时数值只在 `src/server/game-data.ts`，不要在前端或 handler 写死。
- 素材/地图生成脚本全部是 Node + TypeScript（`tools/**/*.ts`），不引入 Python 依赖。
- `plans/` 中 2026-12-19 之前的计划为历史归档，其中的 `experiments/douluo-world` 路径已迁至仓库根目录。
