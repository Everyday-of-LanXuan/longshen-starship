# 07 · P3 工程完善 + 天空之城改名「永恒之城」

- 分支：`feat/world-map-teleport`
- 日期：2026-12-19

## 一、命名：sky 区「天空之城」→「永恒之城」

- 只为消除与史莱克城内地标「天空之城」的重名（该地标按用户最初要求保留原名）。
- 改动：`REGIONS.sky.name`、`REGIONS.sky.spots[0]`、`BOSSES.sky.title`（`永恒之城 · 云海霸主`）、
  `tools/art/gen_region_bosses.py` 的 META/注释 → 重新生成 `public/art/bosses.html`；
  `sky.png` 烘焙标题由 `tools/map/patch_sky_title.py` 原位擦除并重绘为「永恒之城」（16px 宋体点阵 ×3 + 3px 描边，浅紫填充，与原图风格一致）→ 重新生成 `sky.webp`。
- 史莱克城的「天空之城」地标、`gen_shrek_city.py` 的标签保持不动。
- 新增断言：sky 区名/首个地标/Boss 称号为永恒之城；shrek 地标仍有天空之城。

## 二、测试覆盖（P3-1）

- 新增 `src/client/walk.ts` 纯逻辑（`stepFacing` 朝向判定、`isWalkableCell` 取格），`main.ts` 改为调用它；新增 `test/walk.test.ts`（2 项）。
- `test/game.test.ts` 新增：可行走网格（网格长度/出生点/海域岩浆阻挡/传送落点）、资源存在性（区域 webp 与传送阵 webp）、命名断言（23 项）。
- `pnpm test` = `node --test test/game.test.ts test/walk.test.ts` → **25 项全过**。
- `test/e2e.mjs` 重写为完整双客户端冒烟（队列式收消息避免漏帧）：
  登录令牌/武魂被动/十区 Boss → 第二客户端登录 + roster 广播 → 世界频道 → 移动 roster 广播 → 攻 Boss 双端 boss 广播 + notify → 传送扣费 → 错令牌 BAD_TOKEN → 带令牌重连恢复坐标。
- 另：本次对临时部署 URL 的 e2e 因本机无法直连 `*.workers.dev` 未跑通（见部署）。

## 三、文档（P3-2）

- `README.md` 重写：og-cover / 特色表 / 三张截图（`docs/screenshots/{game-forest,bosses,help}.png`）/ 快速开始 / 命令表 / 玩法速览 / 目录 / 文档 / 部署 / 说明。
- `plans/README.md`：计划归档约定 + 说明 2026-12-19 前计划里的 `experiments/douluo-world`、`registry.ts`、`wrangler.jsonc` 等是历史路径。
- `CLAUDE.md`：修正过时事实——worker 允许依赖 `ship / registry / log` → `ship / log`；`pnpm test` 描述由「9 项数值对账」改为数值/回放/走路碰撞等单测。
- `docs/development.md`：补「工程完善（P3）」与 webp 资源约定。

## 四、部署与安全头（P3-3）

- `public/_headers`（Workers Static Assets）：
  - 全局：`X-Content-Type-Options`、`X-Frame-Options: DENY`、`Referrer-Policy`、`Permissions-Policy`、`COOP`；
  - 仅主页面 `/` 与 `/index.html`：严格 CSP（无 inline；connect-src 允许同源 ws/wss）；
  - `/art/*`：放宽 inline 样式/脚本（图鉴页自包含）+ 1 天缓存；`/map/*`：1 天缓存。
- `wrangler dev` 实测响应头生效（`/`、`/art/xuanyu.html`、`/map/regions/sky.webp` 均正确；无 CSP 控制台报错）。
- `wrangler deploy --dry-run` 通过（48 assets，880.88 KiB / gzip 144.21 KiB）。
- `wrangler whoami`：本机未登录。改用 `wrangler deploy --temporary` 临时预览账号部署成功：
  - URL：`https://longshen-starship.kaput-sailfish.workers.dev`
  - Version ID：`d065b644-9951-4ed9-b2fd-1ba03ae1ff44`（上传 48 files / Worker 启动 38 ms）。
  - 本机网络解析 `*.workers.dev` 被污染（202.160.128.203）并连接超时，curl / web_fetch / e2e 均未能在本机访问线上 URL；正式部署仍需账号/Secrets。
- `public/robots.txt` 补充。

## 五、资源体积（P3-4）

- 新增 `tools/map/gen_webp.py`：地图 10 张 + 传送阵 PNG → 无损 WebP，`394,823 B → 134,362 B`（约 34%）。
  `game-data.ts` 的 `img` / `hubImage` 改指 `.webp`；PNG 作为源图/生成器输入保留。
- `#hubimg` 改 `loading="lazy" decoding="async"`，并只在第一次点开传送阵时设置 `src`（实测打开前 src=null / naturalWidth=0，打开后 `teleport-hub.webp` 2048px 成功加载）。
- 实测：`plain.webp` 1536px、`forest.webp` 1536px 正常显示；`hot` title 里出现「永恒之城 · 10 级起」。

## 验证汇总

```
pnpm typecheck → 三套 0
pnpm lint → 0 warnings 0 errors
pnpm test → 25 pass / 0 fail
pnpm build:client → 458.4kb
wrangler deploy --dry-run → 成功；wrangler deploy --temporary → 成功（URL 见上）
e2e（本地）→ welcome 10/10、roster 2、chat ok、move broadcast ok、boss hit broadcast（42 伤害）、teleport ok、BAD_TOKEN、reconnect ok
浏览器（本地）→ CSP 无报错；zoneimg=.webp；hubimg 懒加载；hot 标题含 永恒之城；teleport forest 后 forest.webp 生效
```
